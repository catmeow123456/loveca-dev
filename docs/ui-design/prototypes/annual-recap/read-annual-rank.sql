-- Private batch on the same frozen snapshot as read-personal-ranks.sql.
-- Use the recap's Beijing start_date and exclusive end_date. Project only the viewer's result.
WITH season_places AS (
  SELECT r.user_id,
         rank() OVER (PARTITION BY s.id ORDER BY r.rating) - 1 AS below,
         count(*) OVER (PARTITION BY s.id, r.rating) AS tied,
         count(*) OVER (PARTITION BY s.id) AS players
  FROM ranked_player_ratings r JOIN ranked_seasons s ON s.id = r.season_id
  WHERE s.lifecycle IN ('ACTIVE', 'FINALIZING', 'CLOSED')
    AND s.starts_at < (:'end_date'::date::timestamp AT TIME ZONE 'Asia/Shanghai')
    AND least(s.scheduled_ends_at, s.closed_at) > (:'start_date'::date::timestamp AT TIME ZONE 'Asia/Shanghai')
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
FROM annual_places;
