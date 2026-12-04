-- psql -XqAt -v ON_ERROR_STOP=1 -v start_date=2026-01-01 -v end_date=2026-12-01
-- One JSON line per match. Pipe directly to summarize-matches.ts on the analysis machine.
WITH records AS (
  SELECT r.*, m.rating_status, m.season_id,
         m.first_user_id AS ranked_first, m.second_user_id AS ranked_second,
         CASE WHEN m.match_id IS NOT NULL THEN 'RANKED' ELSE r.origin_kind END AS origin
  FROM match_records r LEFT JOIN ranked_matches m USING (match_id)
  WHERE r.started_at >= (:'start_date'::date::timestamp AT TIME ZONE 'Asia/Shanghai')
    AND r.started_at < (:'end_date'::date::timestamp AT TIME ZONE 'Asia/Shanghai')
    AND r.status <> 'CORRUPTED'
    AND r.origin_kind IN ('SOLITAIRE', 'RANKED', 'ONLINE_ROOM', 'PUBLIC_TABLE')
), eligible AS (
  SELECT r.* FROM records r
  WHERE (origin = 'SOLITAIRE' AND EXISTS (
    SELECT 1 FROM match_participants p WHERE p.match_id = r.match_id AND p.participant_kind = 'USER'
  )) OR (origin <> 'SOLITAIRE' AND first_user_id <> second_user_id AND (
    (ranked_first::text = first_user_id AND ranked_second::text = second_user_id)
    OR (SELECT count(*) FROM match_participants p
        WHERE p.match_id = r.match_id AND p.participant_kind = 'USER'
          AND p.user_id = CASE p.seat WHEN 'FIRST' THEN r.first_user_id ELSE r.second_user_id END) = 2
  ))
)
SELECT json_build_object(
  'matchId', r.match_id, 'origin', origin, 'seasonId', r.season_id, 'startedAt', started_at, 'casualRuleMode', casual_rule_mode,
  'finished', CASE WHEN origin = 'RANKED' THEN rating_status = 'SETTLED' ELSE status IN ('COMPLETED', 'SURRENDERED') END,
  'checkpoint', CASE WHEN casual_rule_mode = 'UNLIMITED' THEN (
    SELECT payload FROM match_checkpoints c WHERE c.match_id = r.match_id
      AND payload->>'payloadKind' = 'AUTHORITY_GAME_STATE' ORDER BY checkpoint_seq LIMIT 1
  ) END,
  'seats', CASE
    WHEN origin = 'SOLITAIRE' THEN (
      SELECT json_agg(json_build_object('seat', d.seat, 'user', d.user_id, 'mainDeck', d.main_deck, 'summaries', d.card_summaries))
      FROM match_deck_snapshots d JOIN match_participants p USING (match_id, seat)
      WHERE d.match_id = r.match_id AND d.seat = 'FIRST' AND d.validation_state <> 'INVALID'
        AND p.participant_kind = 'USER' AND p.user_id = d.user_id AND d.user_id = r.first_user_id
    )
    WHEN origin = 'RANKED' AND rating_status = 'SETTLED' THEN (
      SELECT json_agg(json_build_object('seat', o.seat, 'user', o.user_id, 'cards', o.main_deck_cards))
      FROM ranked_deck_observations o WHERE o.match_id = r.match_id AND o.season_id = r.season_id
        AND o.user_id = CASE o.seat WHEN 'FIRST' THEN r.ranked_first ELSE r.ranked_second END
    )
    WHEN origin IN ('ONLINE_ROOM', 'PUBLIC_TABLE') AND status IN ('COMPLETED','SURRENDERED') THEN (
      SELECT json_agg(json_build_object('seat', d.seat, 'user', d.user_id, 'mainDeck', d.main_deck, 'summaries', d.card_summaries))
      FROM match_deck_snapshots d WHERE d.match_id = r.match_id AND d.validation_state <> 'INVALID'
        AND d.user_id = CASE d.seat WHEN 'FIRST' THEN r.first_user_id ELSE r.second_user_id END
    ) END
) FROM eligible r;
