import { normalizeDeck, type DeckCardInput } from '../services/deck-classifier-engine.js';

export function rankedLiveGroupCounter(
  months: number,
  groupForLive: (baseCardCode: string) => string | null
) {
  const byGroup = new Map<string | null, number[]>();

  return {
    addMatch(month: number, seats: readonly { cards: readonly DeckCardInput[] }[]) {
      if (seats.length !== 2) return;
      const decks = seats.map((seat) => normalizeDeck(seat.cards));
      if (!decks.every((deck) => deck.valid)) return;
      for (const { deck } of decks) {
        for (const { baseCardCode, count } of deck.lives) {
          const group = groupForLive(baseCardCode);
          const byMonth = byGroup.get(group) ?? Array<number>(months).fill(0);
          byMonth[month] += count;
          byGroup.set(group, byMonth);
        }
      }
    },
    summary() {
      return [...byGroup].map(([group, byMonth]) => ({ group, byMonth }));
    },
  };
}
