import { expect, it } from 'vitest';
import { annualLiveGroupCounter } from '../../src/server/annual-recap/live-group-distribution.js';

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
  const counter = annualLiveGroupCounter(2, (code) => groups.get(code) ?? null);
  const ranked = { origin: 'RANKED', finished: true } as const;
  counter.addMatch(0, ranked, [first, second]);
  counter.addMatch(1, ranked, [first]);
  counter.addMatch(1, ranked, [first, { cards: second.cards.slice(1) }]);
  counter.addMatch(1, ranked, [first, first]);
  counter.addMatch(0, { origin: 'RANKED', finished: false }, [first, second]);
  counter.addMatch(0, { origin: 'PUBLIC_TABLE', finished: true }, [first, second]);
  counter.addMatch(0, { origin: 'ONLINE_ROOM', finished: false }, [first, second]);
  counter.addMatch(1, { origin: 'ONLINE_ROOM', finished: true }, [first, first]);
  counter.addMatch(1, { origin: 'SOLITAIRE', finished: false }, [first]);
  counter.addMatch(1, { origin: 'SOLITAIRE', finished: true }, [first, second]);
  counter.addMatch(1, { origin: 'PUBLIC_TABLE', finished: true }, [first]);
  counter.addMatch(1, { origin: 'ONLINE_ROOM', finished: true }, [first, { cards: [] }]);
  const { rankedLiveGroups, nonRankedLiveGroups } = counter.summary();
  expect(new Map(nonRankedLiveGroups.map(({ group, byMonth }) => [group, byMonth]))).toEqual(
    new Map([
      ['虹咲', [12, 24]],
      ['莲之空', [8, 12]],
      [null, [4, 0]],
    ])
  );
  expect(new Map(rankedLiveGroups.map(({ group, byMonth }) => [group, byMonth]))).toEqual(
    new Map([
      ['虹咲', [12, 16]],
      ['莲之空', [8, 8]],
      [null, [4, 0]],
    ])
  );
});
