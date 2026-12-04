export const matchQuery = `WITH records AS (
  SELECT r.*, m.rating_status, m.season_id, m.winner_seat AS ranked_winner,
         m.first_user_id AS ranked_first, m.second_user_id AS ranked_second,
         CASE WHEN m.match_id IS NOT NULL THEN 'RANKED' ELSE r.origin_kind END AS origin
  FROM match_records r LEFT JOIN ranked_matches m USING (match_id)
  WHERE r.started_at >= $1::timestamptz
    AND r.started_at < $2::timestamptz
    AND r.status <> 'CORRUPTED'
    AND r.origin_kind IN ('SOLITAIRE', 'RANKED', 'ONLINE_ROOM', 'PUBLIC_TABLE')
), eligible AS (
  SELECT r.* FROM records r
  WHERE (origin = 'SOLITAIRE' AND EXISTS (
    SELECT 1 FROM match_participants p WHERE p.match_id = r.match_id AND p.participant_kind = 'USER' AND p.seat = 'FIRST' AND p.user_id = r.first_user_id
  )) OR (origin <> 'SOLITAIRE' AND first_user_id <> second_user_id AND (
    (ranked_first::text = first_user_id AND ranked_second::text = second_user_id)
    OR (ranked_first IS NULL AND (SELECT count(*) FROM match_participants p
        WHERE p.match_id = r.match_id AND p.participant_kind = 'USER'
          AND p.user_id = CASE p.seat WHEN 'FIRST' THEN r.first_user_id ELSE r.second_user_id END) = 2)
  ))
)
SELECT json_build_object(
  'matchId', r.match_id, 'origin', origin, 'seasonId', r.season_id, 'startedAt', started_at, 'casualRuleMode', casual_rule_mode,
  'finished', CASE WHEN origin = 'RANKED' THEN rating_status = 'SETTLED' ELSE status IN ('COMPLETED', 'SURRENDERED') END,
  'checkpoint', CASE WHEN casual_rule_mode = 'UNLIMITED' THEN (
    SELECT payload FROM match_checkpoints c WHERE c.match_id = r.match_id
      AND payload->>'payloadKind' = 'AUTHORITY_GAME_STATE' ORDER BY checkpoint_seq LIMIT 1
  ) END,
  'first', first_user_id, 'second', second_user_id, 'winner', CASE WHEN origin = 'RANKED' THEN ranked_winner ELSE winner_seat END, 'endReason', end_reason,
  'seats', CASE
    WHEN origin = 'SOLITAIRE' THEN (
      SELECT json_agg(json_build_object('seat', d.seat, 'user', d.user_id, 'source', d.source_deck_id, 'mainDeck', d.main_deck, 'summaries', d.card_summaries))
      FROM match_deck_snapshots d JOIN match_participants p USING (match_id, seat)
      WHERE d.match_id = r.match_id AND d.seat = 'FIRST' AND d.validation_state <> 'INVALID'
        AND p.participant_kind = 'USER' AND p.user_id = d.user_id AND d.user_id = r.first_user_id
    )
    WHEN origin = 'RANKED' AND rating_status = 'SETTLED' THEN (
      SELECT json_agg(json_build_object('seat', o.seat, 'user', o.user_id, 'source', (SELECT d.source_deck_id FROM match_deck_snapshots d WHERE d.match_id=o.match_id AND d.seat=o.seat AND d.user_id=o.user_id::text AND d.validation_state <> 'INVALID'), 'cards', o.main_deck_cards))
      FROM ranked_deck_observations o WHERE o.match_id = r.match_id AND o.season_id = r.season_id
        AND o.user_id = CASE o.seat WHEN 'FIRST' THEN r.ranked_first ELSE r.ranked_second END
    )
    WHEN origin IN ('ONLINE_ROOM', 'PUBLIC_TABLE') AND status IN ('COMPLETED','SURRENDERED') THEN (
      SELECT json_agg(json_build_object('seat', d.seat, 'user', d.user_id, 'source', d.source_deck_id, 'mainDeck', d.main_deck, 'summaries', d.card_summaries))
      FROM match_deck_snapshots d WHERE d.match_id = r.match_id AND d.validation_state <> 'INVALID'
        AND d.user_id = CASE d.seat WHEN 'FIRST' THEN r.first_user_id ELSE r.second_user_id END
    ) END
) AS match FROM eligible r`;

export const classifierQuery = `SELECT json_build_object(
  'snapshot', r.snapshot_json, 'hash', r.config_hash,
  'seasons', COALESCE((
    SELECT json_agg(json_build_object('id', s.id, 'name', s.name, 'start', s.starts_at,
      'end', LEAST(s.scheduled_ends_at, s.closed_at)) ORDER BY s.starts_at, s.id)
    FROM ranked_seasons s
    WHERE s.lifecycle IN ('ACTIVE', 'FINALIZING', 'CLOSED')
      AND s.starts_at < $2::timestamptz
      AND LEAST(s.scheduled_ends_at, s.closed_at) > $1::timestamptz
  ), '[]'::json),
  'overrides', COALESCE((
    SELECT json_object_agg(o.deck_fingerprint, json_build_object('status', o.target_status, 'id', o.archetype_id))
    FROM (
      SELECT DISTINCT ON (deck_fingerprint) deck_fingerprint, target_status, archetype_id
      FROM deck_classification_overrides
      WHERE revoked_at IS NULL AND (applies_to_future_releases OR release_id = r.id)
      ORDER BY deck_fingerprint, applies_to_future_releases ASC, created_at DESC
    ) o
  ), '{}'::json)
) FROM deck_classifier_releases r WHERE r.status = 'ACTIVE'`;

export const rankQuery = `WITH season_places AS (
  SELECT r.user_id,
         rank() OVER (PARTITION BY s.id ORDER BY r.rating) - 1 AS below,
         count(*) OVER (PARTITION BY s.id, r.rating) AS tied,
         count(*) OVER (PARTITION BY s.id) AS players
  FROM ranked_player_ratings r JOIN ranked_seasons s ON s.id = r.season_id
  WHERE s.lifecycle IN ('ACTIVE', 'FINALIZING', 'CLOSED')
    AND s.starts_at < $2::timestamptz
    AND least(s.scheduled_ends_at, s.closed_at) > $1::timestamptz
    AND r.rated_match_count >= s.leaderboard_minimum_match_count
), per_player AS (
  -- Use the middle of a tied group. Only seasons with peers provide a relative position.
  SELECT user_id, round(avg((below + (tied - 1) * 0.5) / (players - 1)), 12) AS performance
  FROM season_places WHERE players > 1
  GROUP BY user_id
), annual_places AS (
  SELECT user_id, rank() OVER (ORDER BY performance) - 1 AS below,
         count(*) OVER () - 1 AS peers
  FROM per_player
)
SELECT user_id, floor(100::numeric * below / nullif(peers, 0))::int AS "annualRankPercent"
FROM annual_places`;
