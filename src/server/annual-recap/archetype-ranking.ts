import {
  prepareDeckClassifierAsync,
  normalizeDeck,
  fingerprintNormalizedDeck,
  type DeckClassificationDecision,
  type DeckCardInput,
} from '../services/deck-classifier-engine.js';
import {
  hashDeckClassifierSnapshot,
  readDeckClassifierSnapshot,
} from '../services/deck-classifier-release.js';

export interface AnnualClassifier {
  snapshot: unknown;
  hash: string;
  seasons: readonly { id: string; name: string; start: string; end: string }[];
  overrides: Record<string, { status: 'CLASSIFIED' | 'UNKNOWN' | 'EXCLUDED'; id: string | null }>;
}

export type AnnualDeckClassification =
  { status: 'CLASSIFIED'; id: string; name: string } | { status: 'UNKNOWN' | 'AMBIGUOUS' };

export async function annualArchetypeCounter(config: AnnualClassifier) {
  const release = readDeckClassifierSnapshot(config.snapshot);
  if (hashDeckClassifierSnapshot(release) !== config.hash) throw new Error('分类快照校验失败');
  const classify = await prepareDeckClassifierAsync(release);
  const names = new Map(release.archetypes.map((a) => [a.id, a]));
  const counts = new Map<string, number>();
  const periods = config.seasons
    .map((s) => ({
      id: s.id,
      name: s.name,
      start: Date.parse(s.start),
      end: Date.parse(s.end),
      eligibleSeats: 0,
      counts: new Map<string, number>(),
    }))
    .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  let eligibleSeats = 0,
    unknownSeats = 0,
    ambiguousSeats = 0;
  const byDeck = new Map<
    string,
    { status: DeckClassificationDecision | 'EXCLUDED'; id: string | null }
  >();

  function decision(cards: readonly DeckCardInput[]) {
    const normalized = normalizeDeck(cards);
    if (!normalized.valid) return { status: 'INVALID', id: null } as const;
    const key = fingerprintNormalizedDeck(normalized.deck);
    const existing = config.overrides[key] ?? byDeck.get(key);
    if (existing) return existing;
    const result = classify(cards);
    const value = { status: result.decision, id: result.archetypeId };
    byDeck.set(key, value);
    return value;
  }
  return {
    deckClassification: (cards: readonly DeckCardInput[]): AnnualDeckClassification | undefined => {
      const result = decision(cards);
      if (result.status === 'UNKNOWN' || result.status === 'AMBIGUOUS')
        return { status: result.status };
      if (result.status === 'CLASSIFIED' && result.id) {
        const archetype = names.get(result.id);
        if (archetype) return { status: 'CLASSIFIED', id: archetype.id, name: archetype.name };
      }
      return undefined;
    },
    addMatch(
      seats: readonly { cards: readonly DeckCardInput[] }[],
      match: { origin: string; startedAt: string; seasonId?: string | null }
    ) {
      if (seats.length !== (match.origin === 'SOLITAIRE' ? 1 : 2)) return;
      const decisions = seats.map((seat) => decision(seat.cards));
      if (
        decisions.some(
          (d) =>
            !['CLASSIFIED', 'UNKNOWN', 'AMBIGUOUS'].includes(d.status) ||
            (d.status === 'CLASSIFIED' && (!d.id || !names.has(d.id)))
        )
      )
        return;
      const start = Date.parse(match.startedAt);
      const matchingPeriods =
        match.origin === 'RANKED'
          ? periods.filter((p) => p.id === match.seasonId)
          : periods.filter((p) => p.start <= start && start < p.end);
      const period = matchingPeriods.length === 1 ? matchingPeriods[0] : undefined;
      if (period) period.eligibleSeats += decisions.length;
      for (const d of decisions) {
        eligibleSeats++;
        if (d.status === 'UNKNOWN') unknownSeats++;
        else if (d.status === 'AMBIGUOUS') ambiguousSeats++;
        else if (d.id) {
          counts.set(d.id, (counts.get(d.id) ?? 0) + 1);
          if (period) period.counts.set(d.id, (period.counts.get(d.id) ?? 0) + 1);
        }
      }
    },
    summary() {
      const ranked = release.archetypes
        .filter((a) => counts.has(a.id))
        .map((a) => ({ ...a, uses: counts.get(a.id) ?? 0 }))
        .sort(
          (a, b) =>
            b.uses - a.uses ||
            a.sortOrder - b.sortOrder ||
            a.archetypeKey.localeCompare(b.archetypeKey)
        );
      const leaders = ranked.slice(0, 5);
      const top = leaders.map(({ name, uses }) => ({
        name,
        uses,
        rank: ranked.findIndex((row) => row.uses === uses) + 1,
      }));
      return {
        releaseVersion: release.releaseVersion,
        eligibleSeats,
        unknownSeats,
        ambiguousSeats,
        top,
        seasons: periods.map((p) => ({
          name: p.name,
          eligibleSeats: p.eligibleSeats,
          uses: leaders.map((a) => p.counts.get(a.id) ?? 0),
        })),
        tiedOutside: ranked.slice(5).filter((row) => row.uses === top.at(-1)?.uses).length,
      };
    },
  };
}
