import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const db = new PGlite();
const query = readFileSync(
  new URL('../../docs/ui-design/prototypes/annual-recap/read-annual-rank.sql', import.meta.url),
  'utf8'
)
  .replaceAll(":'start_date'", '$1')
  .replaceAll(":'end_date'", '$2');

async function results() {
  const { rows } = await db.query<{ user_id: number; annualRankPercent: number }>(query, [
    '2026-01-01',
    '2026-12-01',
  ]);
  return Object.fromEntries(rows.map((r) => [r.user_id, r.annualRankPercent]));
}

beforeAll(async () => {
  await db.exec(`
    CREATE TABLE ranked_seasons (
      id integer PRIMARY KEY, leaderboard_minimum_match_count integer, lifecycle text,
      starts_at timestamptz, scheduled_ends_at timestamptz, closed_at timestamptz
    );
    CREATE TABLE ranked_player_ratings (
      season_id integer, user_id integer, rating float8, rated_match_count integer
    );
    INSERT INTO ranked_seasons VALUES
      (1, 5, 'CLOSED', '2026-04-01', '2026-07-01', '2026-07-01'),
      (2, 9, 'CLOSED', '2026-07-01', '2026-10-01', '2026-10-01'),
      (3, 10, 'ACTIVE', '2026-10-01', '2027-01-01', NULL),
      (4, 1, 'CLOSED', '2025-09-01', '2026-01-01 00:00+08', '2026-01-01 00:00+08'),
      (5, 1, 'DRAFT', '2026-10-01', '2026-11-01', NULL);
  `);
});
beforeEach(async () => {
  await db.exec('TRUNCATE ranked_player_ratings');
});
afterAll(async () => {
  await db.close();
});

it('compares distinct players by equally weighted season positions, respecting ties and missing seasons', async () => {
  await db.exec(`
    INSERT INTO ranked_player_ratings VALUES
      (1,1,100,5), (1,2,200,20), (1,3,300,5),
      (2,2,40,99), (2,4,60,9), (2,5,60,9), (2,6,80,9), (2,1,100,9),
      (2,7,120,8), (3,1,2500,10),
      (4,8,200,5), (4,9,300,5), (5,8,200,5), (5,9,300,5);
  `);
  // The viewer (1) placed last then first. One-season players (3–6) count once each.
  // Two players tied on the second board also tie annually and neither surpasses the other.
  expect(await results()).toEqual({ 1: 60, 2: 0, 3: 100, 4: 20, 5: 20, 6: 80 });
});

it('produces the recap preview percentage from the three complete demo boards', async () => {
  // Seasonal form varies around a shared strength, with different rosters every season.
  await db.exec(`
    WITH demo(season, first_peer, last_peer, viewer_rank, viewer_score, games) AS (
      VALUES (1,1,59,15,1051,7), (2,15,78,8,1077,9), (3,6,86,4,1093,12)
    ), peers AS (
      SELECT d.*, id, row_number() OVER (
        PARTITION BY season ORDER BY (id*19)%89 + (id*(season+2))%40, id
      ) AS position
      FROM demo d CROSS JOIN LATERAL generate_series(first_peer, last_peer) id
    )
    INSERT INTO ranked_player_ratings
      SELECT season, id, viewer_score + viewer_rank - position - 0.5, 15 FROM peers
      UNION ALL SELECT season, 0, viewer_score, games FROM demo;
  `);
  const annual = await results();
  expect(Object.keys(annual)).toHaveLength(87);
  expect(annual[0]).toBe(88);
});
