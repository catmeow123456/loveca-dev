import { expect, it } from 'vitest';
import { rankedLiveGroupCounter } from '../../src/server/annual-recap/live-group-distribution.js';

const members = Array.from({ length: 12 }, (_, i) => ({
  cardType: 'MEMBER' as const,
  baseCardCode: 'PL!SP-bp1-' + String(i + 1).padStart(3, '0'),
  count: 4,
}));
const live = (cardCode: string, count = 4) => ({ cardType: 'LIVE' as const, cardCode, count });

it('weights mixed decks by LIVE copies and keeps unattributed copies in the distribution', () => {
  const groups = new Map([
    ['PL!N-bp4-029', '虹咲'],
    ['PL!N-bp4-030', '虹咲'],
    ['PL!HS-sd1-017', '莲之空'],
  ]);
  const first = {
    cards: [
      ...members,
      live('PL!N-bp4-029-L', 2),
      live('PL!N-bp4-029-L+', 2),
      live('PL!N-bp4-030-L'),
      live('PL!HS-sd1-017-SD'),
    ],
  };
  const second = {
    cards: [...members, live('PL!N-bp4-029-L'), live('PL!HS-sd1-017-SD'), live('LL-bp5-001-L')],
  };
  const counter = rankedLiveGroupCounter(2, (code) => groups.get(code) ?? null);
  counter.addMatch(0, [first, second]);
  counter.addMatch(1, [first]);
  counter.addMatch(1, [first, { cards: second.cards.slice(1) }]);
  counter.addMatch(1, [first, first]);
  expect(new Map(counter.summary().map(({ group, byMonth }) => [group, byMonth]))).toEqual(
    new Map([
      ['虹咲', [12, 16]],
      ['莲之空', [8, 8]],
      [null, [4, 0]],
    ])
  );
});
