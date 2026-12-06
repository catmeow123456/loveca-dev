import { expect, it } from 'vitest';
import { annualArchetypeCounter } from '../../docs/ui-design/prototypes/annual-recap/archetype-ranking.js';
import {
  buildDeckClassifierSnapshot,
  hashDeckClassifierSnapshot,
} from '../../src/server/services/deck-classifier-release.js';
import { classifyDeck } from '../../src/server/services/deck-classifier-engine.js';

function cardsFor(id: number) {
  return Array.from({ length: 15 }, (_, i) => ({
    baseCardCode: `PL!-bp${id}-${String(i + 1).padStart(3, '0')}`,
    count: 4,
    cardType: i < 12 ? ('MEMBER' as const) : ('LIVE' as const),
  }));
}
it('counts the solo player and both online seats with the frozen release, preserves ties and applies manual exclusions', async () => {
  const ids = [1, 2, 3, 4, 5, 6, 7];
  const snapshot = buildDeckClassifierSnapshot({
    releaseVersion: 2,
    archetypes: ids.map((i) => ({
      id: String(i),
      archetype_key: 'deck' + i,
      name: '分类' + i,
      group_name: '样本',
      description: '',
      sort_order: i,
    })),
    templates: ids.map((i) => ({ id: String(i), archetype_id: String(i), cards: cardsFor(i) })),
    rules: [],
  });
  const fingerprint = (n: number) => classifyDeck(cardsFor(n), snapshot).deckFingerprint!;
  const report = await annualArchetypeCounter({
    snapshot,
    hash: hashDeckClassifierSnapshot(snapshot),
    seasons: [
      {
        id: 'late',
        name: '末季',
        start: '2026-04-01T00:00:00+08:00',
        end: '2026-06-01T00:00:00+08:00',
      },
      {
        id: 'early',
        name: '首季',
        start: '2026-01-01T00:00:00+08:00',
        end: '2026-03-01T00:00:00+08:00',
      },
      {
        id: 'empty',
        name: '缺样本',
        start: '2026-03-10T00:00:00+08:00',
        end: '2026-04-01T00:00:00+08:00',
      },
    ],
    overrides: {
      [fingerprint(7)]: { status: 'EXCLUDED', id: null },
      [fingerprint(8)]: { status: 'CLASSIFIED', id: '1' },
    },
  });
  const seat = (n: number) => ({ cards: cardsFor(n) });
  const solo = { origin: 'SOLITAIRE', startedAt: '2026-02-20T02:16:00+08:00' };
  const ranked = { origin: 'RANKED', seasonId: 'early', startedAt: '2026-04-03T18:00:00+08:00' };
  const boundary = '2026-04-01T00:00:00+08:00';
  report.addMatch([seat(1), seat(1)], ranked); // Actual ranked season wins over calendar attribution.
  report.addMatch([seat(8)], { ...solo, startedAt: boundary });
  for (const i of [2, 3, 4, 5]) report.addMatch([seat(i)], solo);
  report.addMatch([seat(6)], { ...solo, startedAt: '2026-03-01T00:00:00+08:00' }); // Between seasons.
  report.addMatch([seat(1), seat(9)], { origin: 'PUBLIC_TABLE', startedAt: boundary });
  report.addMatch([seat(1), seat(7)], ranked);
  report.addMatch([seat(1)], ranked);
  expect(report.deckClassification(cardsFor(1))).toEqual({
    status: 'CLASSIFIED',
    id: '1',
    name: '分类1',
  });
  expect(report.deckClassification(cardsFor(8))).toEqual(report.deckClassification(cardsFor(1)));
  expect(report.deckClassification(cardsFor(9))).toEqual({ status: 'UNKNOWN' });
  expect(report.deckClassification(cardsFor(7))).toBeUndefined();
  expect(report.deckClassification(cardsFor(1).slice(0, 12))).toBeUndefined();
  expect(report.summary()).toEqual({
    releaseVersion: 2,
    eligibleSeats: 10,
    unknownSeats: 1,
    ambiguousSeats: 0,
    tiedOutside: 1,
    seasons: [
      { name: '首季', eligibleSeats: 6, uses: [2, 1, 1, 1, 1] },
      { name: '缺样本', eligibleSeats: 0, uses: [0, 0, 0, 0, 0] },
      { name: '末季', eligibleSeats: 3, uses: [2, 0, 0, 0, 0] },
    ],
    top: [
      { name: '分类1', rank: 1, uses: 4 },
      ...['2', '3', '4', '5'].map((i) => ({ name: '分类' + i, rank: 2, uses: 1 })),
    ],
  });
});
