import { describe, expect, it } from 'vitest';
import { findCardPartners } from '../../docs/ui-design/prototypes/annual-recap/card-partners.js';

function observation(index: number, codes: string[], user = String(index)) {
  // Each fixture build carries different filler. Each tested core is shared across builds.
  const fill = Array.from({ length: 15 }, (_, i) => `filler-${index}-${i}`);
  const cards = [...codes, ...fill].map((code, i) => ({
    baseCardCode: code,
    cardCode: code,
    name: code,
    cardType: 'MEMBER' as const,
    count: i < codes.length ? 1 : i < codes.length * 2 ? 3 : 4,
    imageFilename: null,
  }));
  return { user_id: user, cards };
}

describe('annual card partners', () => {
  it('keeps the full recurring package and ignores repeated matches, rarities and reordering', () => {
    const rows = Array.from({ length: 48 }, (_, i) =>
      observation(i, i < 24 ? ['A', 'B', 'C', 'D'] : [])
    );
    const expected = [
      {
        cardCodes: ['A', 'B', 'C', 'D'],
        buildCount: 24,
        totalBuilds: 48,
        playerCount: 24,
        lift: 2,
      },
    ];
    expect(findCardPartners(rows)).toEqual(expected);
    const reprints = rows.slice(0, 24).map((row) => ({
      ...row,
      cards: [...row.cards].reverse().map((c) => ({ ...c, cardCode: c.cardCode + '-R' })),
    }));
    expect(findCardPartners([...reprints, ...rows, ...rows])).toEqual(expected);
  });

  it('rejects a popular independent extra card and two independently occurring pairs', () => {
    const rows = Array.from({ length: 80 }, (_, i) =>
      observation(i, [
        ...(i % 2 === 0 ? ['A', 'B'] : []),
        ...(i % 4 < 2 ? ['C', 'D'] : []),
        ...(i % 8 < 4 ? ['E'] : []),
      ])
    );
    const result = findCardPartners(rows);
    expect(result).toHaveLength(1);
    expect(result[0].cardCodes).toEqual(['A', 'B']);
    expect(result[0].lift).toBe(2);
  });

  it('requires support from multiple builds and multiple players', () => {
    const rows = Array.from({ length: 48 }, (_, i) =>
      observation(i, i < 24 ? ['A', 'B'] : [], String(i % 5))
    );
    expect(findCardPartners(rows)).toEqual([]);
    const oneDeck = observation(0, ['A', 'B']);
    expect(
      findCardPartners(Array.from({ length: 30 }, (_, i) => ({ ...oneDeck, user_id: String(i) })))
    ).toEqual([]);
    expect(findCardPartners([])).toEqual([]);
  });
});
