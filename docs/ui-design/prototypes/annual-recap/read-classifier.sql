-- Use the same start_date, exclusive end_date and frozen analysis database as read-matches.sql.
-- One line of JSON. No row means there was no active classification release.
SELECT json_build_object(
  'snapshot', r.snapshot_json, 'hash', r.config_hash,
  'seasons', COALESCE((
    SELECT json_agg(json_build_object('id', s.id, 'name', s.name, 'start', s.starts_at,
      'end', LEAST(s.scheduled_ends_at, s.closed_at)) ORDER BY s.starts_at, s.id)
    FROM ranked_seasons s
    WHERE s.lifecycle IN ('ACTIVE', 'FINALIZING', 'CLOSED')
      AND s.starts_at < (:'end_date'::date::timestamp AT TIME ZONE 'Asia/Shanghai')
      AND LEAST(s.scheduled_ends_at, s.closed_at) > (:'start_date'::date::timestamp AT TIME ZONE 'Asia/Shanghai')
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
) FROM deck_classifier_releases r WHERE r.status = 'ACTIVE';
