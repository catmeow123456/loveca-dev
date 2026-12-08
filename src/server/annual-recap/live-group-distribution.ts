import type { AnnualMatch } from './totals.js';
import { normalizeDeck, type DeckCardInput } from '../services/deck-classifier-engine.js';

export function annualLiveGroupCounter(
  months: number,
  groupForLive: (baseCardCode: string) => string | null
) {
  const ranked = new Map<string | null, number[]>();
  const nonRanked = new Map<string | null, number[]>();
  const rows = (counts: typeof ranked) =>
    [...counts].map(([group, byMonth]) => ({ group, byMonth }));

  return {
    addMatch(
      month: number,
      match: Pick<AnnualMatch, 'origin' | 'finished'>,
      seats: readonly { cards: readonly DeckCardInput[] }[]
    ) {
      const practice = match.origin === 'SOLITAIRE';
      if ((!practice && !match.finished) || seats.length !== (practice ? 1 : 2)) return;
      const decks = seats.map((seat) => normalizeDeck(seat.cards));
      if (!decks.every((deck) => deck.valid)) return;
      const byGroup = match.origin === 'RANKED' ? ranked : nonRanked;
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
      return { rankedLiveGroups: rows(ranked), nonRankedLiveGroups: rows(nonRanked) };
    },
  };
}
