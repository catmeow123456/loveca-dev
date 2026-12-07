import type { PoolClient } from 'pg';
import { createHash } from 'node:crypto';
import {
  cardBelongsToGroup,
  KNOWN_GROUP_IDENTITY_NAMES,
} from '../../shared/utils/card-identity.js';
import { annualTotals, deckObservations, type AnnualMatch } from './totals.js';
import { classifierQuery, matchQuery, rankQuery } from './queries.js';
import type { AnnualDeckClassification } from './archetype-ranking.js';
import { getBaseCardCode } from '../../shared/utils/card-code.js';
import { rankedLiveGroupCounter } from './live-group-distribution.js';

export function beijingDay(date: Date) {
  return new Date(date.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}

type SourceMatch = AnnualMatch & {
  first: string;
  second: string;
  winner: string | null;
  endReason: string | null;
};
type LedgerStep = {
  match_id: string;
  season_id: string;
  rated_at: Date | null;
  first_user_id: string;
  second_user_id: string;
  first_after_match_count: number;
  second_after_match_count: number;
  first_before_rating: number;
  second_before_rating: number;
  first_after_rating: number;
  second_after_rating: number;
};
interface Face {
  code: string;
  name: string;
  cardType: 'MEMBER' | 'LIVE';
  value: number | null;
  image: string;
  groups: string[];
  group: string;
  text: string;
}
type PublishedCardRow = {
  card_code: string;
  name: string;
  card_type: Face['cardType'];
  group_names: string[] | null;
  work_names: string[] | null;
  cost: number | null;
  score: number | null;
  image_filename: string | null;
  card_text_cn: string | null;
};
interface Player {
  logs: Record<string, unknown>[];
  saved: { id: string; name: string; createdThisYear: boolean }[];
  standings: Record<string, unknown>;
  seasonCovers: Record<string, unknown>;
  badges: unknown[];
  wallpaperPublishDays: string[];
  annualRankPercent?: number;
  builds: Record<
    string,
    {
      label: string;
      groups: string[];
      image: string;
      slots: { code: string; count: number }[];
      classification?: AnnualDeckClassification;
    }
  >;
  cards: Record<string, Face>;
  matchRanks: Record<string, unknown>;
}
function newPlayer(): Player {
  return {
    logs: [],
    saved: [],
    standings: {},
    seasonCovers: {},
    badges: [],
    wallpaperPublishDays: [],
    builds: {},
    cards: {},
    matchRanks: {},
  };
}
const texts: Record<string, string> = {
  蓮ノ空: '莲之空',
  虹ヶ咲: '虹咲',
  "μ's": 'μ’s',
  SunnyPassion: 'Sunny Passion',
  SaintSnow: 'Saint Snow',
};
const groupLabel = (name: string) => texts[name] ?? name;
const imageUrl = (file: string) =>
  '/images/medium/' +
  encodeURIComponent(file.replace(/^.*\//, '').replace(/\.(?:png|webp|jpe?g)$/i, '')).replaceAll(
    "'",
    '%27'
  ) +
  '.webp';

export async function generateReports(db: PoolClient, year: number, cutoff: Date) {
  const bounds = [year + '-01-01T00:00:00+08:00', cutoff.toISOString()];
  const players = new Map<string, Player>();
  const names = new Map<string, string>(
    (
      await db.query("SELECT id, coalesce(nullif(display_name,''),username) AS name FROM profiles")
    ).rows.map((r) => [r.id, r.name])
  );
  function player(id: string) {
    let p = players.get(id);
    if (!p) {
      p = newPlayer();
      players.set(id, p);
    }
    return p;
  }
  const config = (await db.query(classifierQuery, bounds)).rows[0]?.json_build_object;
  const totals = await annualTotals(config ?? null);
  const catalog = new Map<string, Face>();
  const liveGroupsByCode = new Map<string, Set<string>>();
  for (const c of (
    await db.query<PublishedCardRow>(`SELECT card_code,coalesce(name_cn,name_jp,card_code) AS name,card_type,group_names,work_names,
      cost,score,image_filename,card_text_cn FROM cards WHERE status='PUBLISHED' AND card_type IN ('MEMBER','LIVE')`)
  ).rows) {
    if (c.card_type === 'LIVE') {
      const code = getBaseCardCode(c.card_code);
      const liveGroups = liveGroupsByCode.get(code) ?? new Set<string>();
      for (const group of KNOWN_GROUP_IDENTITY_NAMES) {
        if (cardBelongsToGroup({ groupNames: c.group_names ?? undefined }, group))
          liveGroups.add(groupLabel(group));
      }
      liveGroupsByCode.set(code, liveGroups);
    }
    const identities = KNOWN_GROUP_IDENTITY_NAMES.filter((g) =>
      cardBelongsToGroup(
        {
          cardCode: c.card_code,
          groupNames: c.group_names ?? undefined,
          workNames: c.work_names ?? undefined,
        },
        g
      )
    ).map(groupLabel);
    catalog.set(c.card_code, {
      code: c.card_code,
      name: c.name,
      cardType: c.card_type,
      value: c.card_type === 'LIVE' ? c.score : c.cost,
      image: imageUrl(c.image_filename || c.card_code),
      groups: identities,
      group: identities.join(' × '),
      text: c.card_text_cn ?? '',
    });
  }
  const seasons = new Map(
    (
      await db.query(
        `SELECT s.id, CASE WHEN count(*) OVER(PARTITION BY s.name)>1 THEN s.name||' · '||s.season_key ELSE s.name END AS name, s.leaderboard_minimum_match_count AS minimum,
    CASE WHEN s.lifecycle='CLOSED' THEN to_char(s.closed_at AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD') END AS closed,
    CASE WHEN c.mode='CUSTOM' THEN json_build_object('mode',c.mode,'maskLevel',c.mask_level,
      'compact',json_build_object('url','/images/'||c.compact_object_key,'focus',c.compact_focus),
      'wide',json_build_object('url','/images/'||c.wide_object_key,'focus',c.wide_focus)) END AS cover
    FROM ranked_seasons s LEFT JOIN activity_cover_configs c ON c.activity_type='RANKED' AND c.activity_id=s.id
    WHERE s.starts_at < $2 AND least(s.scheduled_ends_at,s.closed_at)>$1 ORDER BY s.starts_at,s.id`,
        bounds
      )
    ).rows.map((r) => [r.id, r])
  );
  const steps = new Map<string, LedgerStep>();
  for (const r of (
    await db.query<LedgerStep>(
      `SELECT m.match_id,m.season_id, p.* FROM ranked_matches m LEFT JOIN LATERAL (
    SELECT t.first_user_id,t.second_user_id,t.first_before_rating,t.first_after_rating,t.second_before_rating,t.second_after_rating,
     t.first_after_match_count,t.second_after_match_count,t.rated_at FROM ranked_rating_event_steps t
     JOIN ranked_rating_events e ON e.id=t.event_id WHERE t.match_id=m.match_id AND e.season_id=m.season_id
     ORDER BY e.event_sequence DESC LIMIT 1) p ON true
    WHERE m.season_id=ANY($1::uuid[]) AND m.rating_status='SETTLED' ORDER BY p.rated_at,m.match_id COLLATE "C"`,
      [[...seasons.keys()]]
    )
  ).rows)
    steps.set(r.match_id, r);
  // Only replay complete ledgers; missing historical steps cannot substantiate a position.
  const incomplete = new Set(
    [...steps.values()].filter((r) => !r.rated_at).map((r) => r.season_id)
  );
  const boards = new Map<string, Map<string, number>>();
  for (const [matchId, r] of steps) {
    const ratedAt = r.rated_at;
    if (!ratedAt || incomplete.has(r.season_id)) continue;
    const board = boards.get(r.season_id) ?? new Map<string, number>();
    boards.set(r.season_id, board);
    const rank = (id: string) => {
      const own = board.get(id);
      if (own === undefined) return null;
      let place = 1;
      for (const [other, score] of board) if (score > own || (score === own && other < id)) place++;
      return place;
    };
    const ids = [r.first_user_id, r.second_user_id];
    const before = ids.map(rank);
    for (const key of ['first', 'second'] as const)
      if (r[`${key}_after_match_count`] >= seasons.get(r.season_id)!.minimum)
        board.set(r[`${key}_user_id`], r[`${key}_after_rating`]);
    ids.forEach((id, i) => {
      const after = rank(id);
      if (after && after <= 12 && board.size > 10 && names.has(id))
        player(id).matchRanks[matchId] = {
          date: beijingDay(ratedAt),
          before: before[i],
          after,
          total: board.size,
        };
    });
  }
  for (const r of (
    await db.query(
      `SELECT r.user_id,r.season_id,row_number() OVER(PARTITION BY r.season_id ORDER BY r.rating DESC,r.user_id)::int AS rank,
    count(*) OVER(PARTITION BY r.season_id)::int AS total FROM ranked_player_ratings r JOIN ranked_seasons s ON s.id=r.season_id
    WHERE r.season_id=ANY($1::uuid[]) AND r.rated_match_count>=s.leaderboard_minimum_match_count`,
      [[...seasons.keys()]]
    )
  ).rows) {
    const s = seasons.get(r.season_id)!;
    player(r.user_id).standings[s.name] = { rank: r.rank, total: r.total, closedDay: s.closed };
  }
  for (const r of (await db.query(rankQuery, bounds)).rows)
    player(r.user_id).annualRankPercent = r.annualRankPercent;
  for (const r of (
    await db.query('SELECT id,user_id,name,created_at FROM decks WHERE created_at < $1', [cutoff])
  ).rows)
    player(r.user_id).saved.push({
      id: r.id,
      name: r.name,
      createdThisYear: beijingDay(r.created_at) >= year + '-01-01',
    });
  for (const r of (
    await db.query(
      'SELECT user_id,publish_day FROM player_wallpaper_publication_days WHERE publish_day BETWEEN $1 AND $2',
      [year + '-01-01', beijingDay(cutoff)]
    )
  ).rows)
    player(r.user_id).wallpaperPublishDays.push(r.publish_day);
  for (const r of (
    await db.query(
      `SELECT b.user_id,s.name,s.id AS season_id,b.awarded_at,k.image_object_key FROM player_badges b JOIN ranked_seasons s ON s.id=b.source_season_id
    JOIN player_badge_rules k USING(badge_key) WHERE b.awarded_at >= $1 AND b.awarded_at < $2 ORDER BY b.awarded_at`,
      bounds
    )
  ).rows)
    player(r.user_id).badges.push({
      season: seasons.get(r.season_id)?.name ?? r.name,
      awardedDay: beijingDay(r.awarded_at),
      image: '/images/' + r.image_object_key,
    });
  const lineups = new Map<string, { groups: string[]; byMonth: number[] }>();
  const months = Number(beijingDay(cutoff).slice(5, 7));
  const liveGroups = rankedLiveGroupCounter(months, (code) => {
    const groups = liveGroupsByCode.get(code);
    return groups?.size === 1 ? [...groups][0] : null;
  });
  await db.query('DECLARE recap_matches NO SCROLL CURSOR FOR ' + matchQuery, bounds);
  for (;;) {
    const batch = await db.query<{ match: SourceMatch }>('FETCH FORWARD 64 FROM recap_matches');
    if (!batch.rows.length) break;
    for (const { match: m } of batch.rows) {
      const decks = deckObservations(m);
      const local = new Date(Date.parse(m.startedAt) + 8 * 3600_000).toISOString();
      const month = Number(local.slice(5, 7)) - 1;
      if (m.origin === 'RANKED' && m.finished) liveGroups.addMatch(month, decks);
      for (const { cards } of decks) {
        for (const c of cards)
          if (!catalog.has(c.cardCode)) {
            catalog.set(c.cardCode, {
              code: c.cardCode,
              name: c.name,
              cardType: c.cardType,
              value: null,
              image: imageUrl(c.imageFilename || c.cardCode),
              groups: [],
              group: '',
              text: '',
            });
          }
      }
      totals.add(m, decks);
      for (const seat of m.origin === 'SOLITAIRE' ? ['FIRST'] : ['FIRST', 'SECOND']) {
        const first = seat === 'FIRST',
          uid = first ? m.first : m.second,
          peer = first ? m.second : m.first;
        if (!names.has(uid)) continue;
        const p = player(uid),
          online = m.origin !== 'SOLITAIRE';
        const season = seasons.get(m.seasonId);
        const recordedStep = steps.get(m.matchId);
        const prefix = first ? 'first' : 'second';
        const step = recordedStep?.[`${prefix}_user_id`] === uid ? recordedStep : undefined;
        const source = m.seats?.find((s) => s.seat === seat && s.user === uid)?.source;
        const log: Record<string, unknown> = {
          matchId: m.matchId,
          date: local.slice(0, 10),
          time: local.slice(11, 16),
          viewerSeat: seat,
          mode:
            m.origin === 'RANKED'
              ? '排位'
              : !online
                ? '对墙打'
                : m.casualRuleMode === 'UNLIMITED'
                  ? '娱乐模式'
                  : m.origin === 'PUBLIC_TABLE'
                    ? '公共桌匹配'
                    : '房间约战',
          ...(online && {
            opponentUserId: peer,
            opponentDisplayName: names.get(peer),
            winnerSeat: m.winner,
            endReason: m.endReason,
            finished: m.finished,
          }),
          ...(m.origin === 'RANKED' && {
            settled: m.finished,
            season: season?.name,
            before: step?.[`${prefix}_before_rating`],
            after: step?.[`${prefix}_after_rating`],
            ratedOrder: step?.rated_at?.getTime(),
          }),
          ...(source && { sourceDeckId: source }),
        };
        if (season?.cover) p.seasonCovers[season.name] = season.cover;
        const cards = decks.find((s) => s.user_id === uid)?.cards;
        if (cards?.length) {
          const slots = cards
            .map((c) => ({ code: c.baseCardCode, count: c.count }))
            .sort((a, b) => a.code.localeCompare(b.code));
          const id = createHash('sha256').update(JSON.stringify(slots)).digest('hex');
          const groupSet = new Set<string>();
          for (const c of cards) {
            const face = catalog.get(c.cardCode)!;
            p.cards[c.baseCardCode] = face;
            face.groups.forEach((g) => groupSet.add(g));
          }
          const groups = [...groupSet].sort();
          if (!p.builds[id]) {
            const main =
              cards
                .filter((c) => c.cardType === 'MEMBER')
                .sort((a, b) => b.count - a.count || a.cardCode.localeCompare(b.cardCode))[0] ??
              cards[0];
            const classification = totals.deckClassification?.(cards);
            p.builds[id] = {
              label:
                classification?.status === 'CLASSIFIED' ? classification.name : main.name + '构筑',
              image: p.cards[main.baseCardCode].image,
              groups,
              slots,
              classification,
            };
          }
          log.deck = id;
          if (m.origin === 'RANKED' && decks.length === 2 && groups.length) {
            const key = JSON.stringify(groups),
              row = lineups.get(key) ?? { groups, byMonth: Array<number>(months).fill(0) };
            row.byMonth[month]++;
            lineups.set(key, row);
          }
        }
        p.logs.push(log);
      }
    }
  }
  await db.query('CLOSE recap_matches');
  const { activity, usage, partners, archetypes } = totals.summary();
  const codes = new Set([
    ...usage.cards.map((c) => c.cardCode),
    ...partners.flatMap((c) => c.cardCodes),
  ]);
  const platform = {
    activity,
    cardUsage: usage.cards.map((c) => ({ code: c.cardCode, rate: c.adoptionRate })),
    cardPartners: partners,
    annualArchetypes: archetypes,
    recapCards: Object.fromEntries([...codes].map((code) => [code, catalog.get(code)])),
    groups: KNOWN_GROUP_IDENTITY_NAMES.map(groupLabel),
    rankedLineups: [...lineups.values()],
    rankedLiveGroups: liveGroups.summary(),
  };
  await db.query(
    `INSERT INTO annual_recap_platforms VALUES($1,$2,$3) ON CONFLICT(year) DO UPDATE SET calculated_at=excluded.calculated_at,report=excluded.report`,
    [year, cutoff, platform]
  );
  await db.query('DELETE FROM annual_recap_players WHERE year=$1', [year]);
  const items = [...players].filter(([id, p]) => names.has(id) && p.logs.length);
  for (let i = 0; i < items.length; i += 100) {
    const batch = items.slice(i, i + 100);
    for (const [, p] of batch) {
      const playedSources = new Set(p.logs.map((log) => log.sourceDeckId));
      p.saved = p.saved.filter((deck) => deck.createdThisYear || playedSources.has(deck.id));
    }
    await db.query(
      `INSERT INTO annual_recap_players SELECT $1,id,report FROM jsonb_to_recordset($2::jsonb) AS r(id uuid,report jsonb)`,
      [year, JSON.stringify(batch.map(([id, p]) => ({ id, report: p })))]
    );
  }
}
