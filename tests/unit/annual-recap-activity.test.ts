import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { serializeReplayPayload } from '../../src/server/services/replay-payload-serialization.js';
import { annualTotals } from '../../src/server/annual-recap/totals.js';
import {
  DARK_HEXTECH_RULES_VERSION,
  HEXTECH_RULES_VERSION,
} from '../../src/domain/hextech/catalog.js';

it('counts starts once in Beijing hours and combines both Hextech pools in entertainment', () => {
  const start = {
    startedAt: '2026-06-01T16:00:00Z', // Midnight on June 2 in Beijing.
    finished: false,
    seats: null,
  };
  const entertainment = { ...start, origin: 'PUBLIC_TABLE', casualRuleMode: 'UNLIMITED' };
  const records = [
    { ...start, origin: 'SOLITAIRE' },
    { ...start, origin: 'SOLITAIRE', startedAt: '2026-06-01T23:59:59+08:00' },
    { ...start, origin: 'RANKED', startedAt: '2026-06-01T13:12:00Z' },
    { ...start, origin: 'ONLINE_ROOM', startedAt: '2026-06-02T02:00:00+08:00' },
    {
      ...start,
      origin: 'PUBLIC_TABLE',
      casualRuleMode: 'NORMAL',
      startedAt: '2026-06-02T02:59:59+08:00',
    },
    ...[HEXTECH_RULES_VERSION, DARK_HEXTECH_RULES_VERSION].map((rulesVersion) => ({
      ...entertainment,
      checkpoint: serializeReplayPayload(
        { rulesetId: 'STANDARD', hextech: { rulesVersion } },
        'AUTHORITY_GAME_STATE',
        'test'
      ),
    })),
    { ...entertainment, origin: 'ONLINE_ROOM' }, // No retained checkpoint.
  ];
  const cli = fileURLToPath(
    new URL('../../docs/ui-design/prototypes/annual-recap/summarize-matches.ts', import.meta.url)
  );
  const report = JSON.parse(
    execFileSync(process.execPath, ['--import', 'tsx', cli], {
      input: records.map((r, i) => JSON.stringify({ matchId: String(i), ...r })).join('\n'),
      encoding: 'utf8',
      env: { ...process.env, TZ: 'America/Los_Angeles' },
    })
  );
  const practice = Array(24).fill(0),
    human = Array(24).fill(0);
  practice[0] = 1;
  practice[23] = 1;
  human[0] = 3;
  human[2] = 2;
  human[21] = 1;
  expect(report.activity).toEqual({
    hours: { practice, human },
    practice: 2,
    human: 6,
    entertainment: { hextech: 2, other: 1, sealed: 0, constructed: 0 },
  });
});

it('ranks five LIVE cards independently even when members occupy the entire combined top 30', () => {
  const card = (i: number, cardType: 'MEMBER' | 'LIVE', count: number) => {
    const baseCardCode = 'PL!-bp1-' + String(i).padStart(3, '0');
    return { baseCardCode, cardCode: baseCardCode + '-R', name: baseCardCode, cardType, count };
  };
  const members = Array.from({ length: 48 }, (_, i) => card(i + 1, 'MEMBER', 1));
  const records = Array.from({ length: 2 }, (_, i) => ({
    matchId: String(i),
    origin: 'RANKED',
    startedAt: '2026-10-22',
    finished: true,
    seats: ['FIRST', 'SECOND'].map((seat, s) => ({
      seat,
      user: String(s),
      cards: [...members, ...[0, 1, 2].map((n) => card(50 + n + 3 * i, 'LIVE', 4))],
    })),
  }));
  const cli = fileURLToPath(
    new URL('../../docs/ui-design/prototypes/annual-recap/summarize-matches.ts', import.meta.url)
  );
  const { usage } = JSON.parse(
    execFileSync(process.execPath, ['--import', 'tsx', cli], {
      input: records.map((r) => JSON.stringify(r)).join('\n'),
      encoding: 'utf8',
    })
  );
  expect(usage.cards).toHaveLength(10);
  expect(
    usage.cards.map((c: { cardType: string; adoptionRate: number }) => [c.cardType, c.adoptionRate])
  ).toEqual([...Array(5).fill(['MEMBER', 1]), ...Array(5).fill(['LIVE', 0.5])]);
});

it('fills the annual member ranking after excluding both types of two-cost recovery cards', async () => {
  function member(baseCardCode: string, rarity = 'SD') {
    return {
      baseCardCode,
      cardCode: baseCardCode + '-' + rarity,
      name: baseCardCode,
      cardType: 'MEMBER' as const,
      count: 4,
    };
  }
  const totals = await annualTotals(null);
  totals.add({
    origin: 'RANKED',
    matchId: 'ranked-test',
    startedAt: '2026-10-22T12:00:00Z',
    finished: true,
    seats: (['FIRST', 'SECOND'] as const).map((seat, i) => ({
      seat,
      user: seat,
      cards: [
        member('PL!-sd1-002', i ? 'SD' : 'P'),
        member('PL!-sd1-005', i ? 'SD' : 'P'),
        member('PL!HS-sd1-013'),
        ...Array.from({ length: 9 }, (_, n) =>
          member('PL!-bp1-' + String(1 + 9 * i + n).padStart(3, '0'), 'R')
        ),
        ...['PL!-sd1-019', 'PL!-sd1-020', 'PL!-sd1-021'].map((code) => ({
          ...member(code),
          cardType: 'LIVE' as const,
        })),
      ],
    })),
  });
  const { usage } = totals.summary();
  const members = usage.cards.filter((card) => card.cardType === 'MEMBER');
  expect(members).toHaveLength(5);
  expect(members[0]).toMatchObject({ cardCode: 'PL!HS-sd1-013-SD', adoptionRate: 1 });
  expect(members.slice(1).map((card) => card.adoptionRate)).toEqual([0.5, 0.5, 0.5, 0.5]);
  expect(members.map((card) => card.cardCode)).not.toContain('PL!-sd1-002-P');
  expect(members.map((card) => card.cardCode)).not.toContain('PL!-sd1-005-P');
  expect(usage.players).toBe(2);
  expect(usage.byOrigin.RANKED).toBe(1);
});
