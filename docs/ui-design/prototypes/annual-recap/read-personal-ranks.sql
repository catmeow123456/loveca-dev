-- On a database snapshot frozen at the recap cutoff, pass season_id and viewer_id to psql.
-- Only the viewer's projection leaves the analysis database. Include the entire season in the replay.
WITH season AS (
  SELECT id, leaderboard_minimum_match_count AS minimum,
         CASE WHEN lifecycle = 'CLOSED' THEN (closed_at AT TIME ZONE 'Asia/Shanghai')::date END AS closed_day
  FROM ranked_seasons WHERE id = :'season_id'::uuid
), board AS (
  SELECT r.user_id, s.closed_day,
         row_number() OVER (ORDER BY r.rating DESC, r.user_id) AS rank,
         count(*) OVER () AS total
  FROM ranked_player_ratings r JOIN season s ON r.season_id = s.id
  WHERE r.rated_match_count >= s.minimum
), effective AS (
  SELECT m.match_id, step.*,
         row_number() OVER (ORDER BY step.rated_at, m.match_id COLLATE "C") AS turn
  FROM ranked_matches m JOIN season s ON m.season_id = s.id
  LEFT JOIN LATERAL (
    SELECT p.rated_at, p.first_user_id, p.second_user_id, p.first_after_rating,
           p.second_after_rating, p.first_after_match_count, p.second_after_match_count
    FROM ranked_rating_event_steps p JOIN ranked_rating_events e ON e.id = p.event_id
    WHERE p.match_id = m.match_id AND e.season_id = s.id
    ORDER BY e.event_sequence DESC LIMIT 1
  ) step ON true
  WHERE m.rating_status = 'SETTLED'
), intervals AS (
  SELECT e.turn, lead(e.turn) OVER (PARTITION BY seat.id ORDER BY e.turn) AS next_turn, seat.*
  FROM effective e CROSS JOIN LATERAL (VALUES
    (e.first_user_id, e.first_after_rating, e.first_after_match_count),
    (e.second_user_id, e.second_after_rating, e.second_after_match_count)
  ) seat(id, rating, games)
), observations AS (
  SELECT e.match_id, e.rated_at, phase.is_after, my_place.rank, my_place.total
  FROM effective e CROSS JOIN season s
  CROSS JOIN LATERAL (VALUES (false, e.turn - 1), (true, e.turn)) phase(is_after, turn)
  LEFT JOIN LATERAL (
    SELECT ranked.rank, ranked.total FROM (
      SELECT i.id, row_number() OVER (ORDER BY i.rating DESC, i.id) AS rank,
             count(*) OVER () AS total
      FROM intervals i WHERE i.turn <= phase.turn AND (i.next_turn IS NULL OR phase.turn < i.next_turn)
        AND i.games >= s.minimum
    ) ranked WHERE ranked.id = :'viewer_id'::uuid
  ) my_place ON true
  WHERE :'viewer_id'::uuid IN (e.first_user_id, e.second_user_id)
    AND NOT EXISTS (SELECT 1 FROM effective WHERE rated_at IS NULL)
), my_matches AS (
  SELECT match_id, (rated_at AT TIME ZONE 'Asia/Shanghai')::date AS day,
         max(rank) FILTER (WHERE NOT is_after) AS before,
         max(rank) FILTER (WHERE is_after) AS after,
         max(total) FILTER (WHERE is_after) AS total
  FROM observations GROUP BY match_id, rated_at
)
SELECT json_build_object(
  'standing', (SELECT json_build_object('rank', rank, 'total', total, 'closedDay', closed_day)
               FROM board WHERE user_id = :'viewer_id'::uuid),
  'matchRanks', COALESCE((SELECT json_object_agg(match_id,
      json_build_object('date', day, 'before', before, 'after', after, 'total', total))
    FROM my_matches WHERE after IS NOT NULL), '{}'::json)
);
