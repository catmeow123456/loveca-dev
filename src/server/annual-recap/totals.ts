import { annualArchetypeCounter, type AnnualClassifier } from './archetype-ranking.js';
import { findCardPartners } from './card-partners.js';
import { annualCardUsageExclusions } from './card-usage-exclusions.js';
import type { ReplaySerializedPayloadEnvelope } from '../../online/replay-types.js';
import {
  rankMainDeckCardUsage,
  readMainDeckUsageCards,
  RankedEnvironmentServiceError,
} from '../services/ranked-environment-service.js';
import {
  buildRankedDeckObservation,
  RankedDeckObservationServiceError,
  type RankedDeckObservationCard,
} from '../services/ranked-deck-observation-service.js';
import {
  rehydrateReplayPayload,
  ReplayPayloadSerializationError,
} from '../services/replay-payload-serialization.js';
import { HEXTECH_RULES_VERSION, DARK_HEXTECH_RULES_VERSION } from '../../domain/hextech/catalog.js';

type Seat = 'FIRST' | 'SECOND';
type Origin = 'RANKED' | 'ONLINE_ROOM' | 'PUBLIC_TABLE';
type Observation = Parameters<typeof rankMainDeckCardUsage>[0][number];
export interface AnnualMatch {
  matchId: string;
  origin: Origin | 'SOLITAIRE';
  startedAt: string;
  seasonId?: string | null;
  casualRuleMode?: string;
  finished: boolean;
  checkpoint?: ReplaySerializedPayloadEnvelope;
  seats:
    | {
        seat: Seat;
        user: string;
        source?: string | null;
        cards?: RankedDeckObservationCard[];
        mainDeck?: string[];
        summaries?: unknown;
      }[]
    | null;
}

function entertainmentFormat(checkpoint?: ReplaySerializedPayloadEnvelope) {
  if (checkpoint) {
    try {
      const state = rehydrateReplayPayload<{
        rulesetId?: string;
        hextech?: { rulesVersion: string };
      }>(checkpoint, 'AUTHORITY_GAME_STATE');
      if (!state || typeof state !== 'object') return 'other';
      if (
        state.hextech?.rulesVersion === HEXTECH_RULES_VERSION ||
        state.hextech?.rulesVersion === DARK_HEXTECH_RULES_VERSION
      )
        return 'hextech';
      if (state.rulesetId === 'SEALED_HALF_GRAY_V1') return 'sealed';
      if (state.rulesetId === 'STANDARD' && !state.hextech) return 'constructed';
    } catch (error) {
      if (!(error instanceof ReplayPayloadSerializationError)) throw error;
    }
  }
  return 'other';
}

export function deckObservations(match: AnnualMatch): Observation[] {
  const { seats } = match;
  if (!seats) return [];
  if (match.origin === 'SOLITAIRE') {
    if (seats.length !== 1 || seats[0].seat !== 'FIRST') return [];
  } else if (
    seats.length > 2 ||
    (seats.length === 2 && (seats[0].user === seats[1].user || seats[0].seat === seats[1].seat))
  )
    return [];
  return seats.flatMap((s) => {
    try {
      const cards =
        match.origin === 'RANKED'
          ? s.cards
          : buildRankedDeckObservation({
              seasonId: 'annual',
              matchId: match.matchId,
              seat: s.seat,
              userId: s.user,
              mainDeck: s.mainDeck,
              cardSummaries: s.summaries,
              observedAt: match.startedAt,
            }).mainDeckCards;
      const row = { user_id: s.user, cards: readMainDeckUsageCards(cards, match.matchId) };
      return row.cards.reduce((sum, c) => sum + c.count, 0) === 60 ? [row] : [];
    } catch (error) {
      if (
        error instanceof RankedDeckObservationServiceError ||
        error instanceof RankedEnvironmentServiceError
      )
        return [];
      throw error;
    }
  });
}

const beijingHour = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai',
  hour: '2-digit',
  hourCycle: 'h23',
});

export async function annualTotals(config: AnnualClassifier | null) {
  const archetypes = config ? await annualArchetypeCounter(config) : null;
  const hours = { practice: Array<number>(24).fill(0), human: Array<number>(24).fill(0) };
  const entertainment = { constructed: 0, sealed: 0, hextech: 0, other: 0 };
  const byOrigin = { RANKED: 0, ONLINE_ROOM: 0, PUBLIC_TABLE: 0 };
  const observations: Observation[] = [];
  function add(match: AnnualMatch, decks = deckObservations(match)) {
    const mode = match.origin === 'SOLITAIRE' ? 'practice' : 'human';
    hours[mode][Number(beijingHour.format(new Date(match.startedAt)))]++;
    if (match.origin === 'SOLITAIRE') {
      if (archetypes) archetypes.addMatch(decks, match);
      return;
    }
    if (match.casualRuleMode === 'UNLIMITED')
      entertainment[entertainmentFormat(match.checkpoint)]++;
    if (!match.finished) return;
    const rows = decks;
    if (rows.length !== 2) return;
    byOrigin[match.origin]++;
    observations.push(...rows);
    archetypes?.addMatch(rows, match);
  }

  function summary() {
    const activity = {
      practice: hours.practice.reduce((sum, count) => sum + count, 0),
      human: hours.human.reduce((sum, count) => sum + count, 0),
      hours,
      entertainment,
    };
    const usage = {
      byOrigin,
      players: new Set(observations.map((row) => row.user_id)).size,
      cards: (['MEMBER', 'LIVE'] as const).flatMap((type) => {
        // Keep every observed seat in the player denominator while limiting the ranking candidates.
        const cohort = observations.map(({ user_id, cards }) => ({
          user_id,
          cards: cards.filter(
            (c) => c.cardType === type && !annualCardUsageExclusions.has(c.baseCardCode)
          ),
        }));
        return rankMainDeckCardUsage(cohort, 'PLAYER_EQUAL')
          .slice(0, 5)
          .map(({ cardCode, name, cardType, adoptionRate }) => ({
            cardCode,
            name,
            cardType,
            adoptionRate,
          }));
      }),
    };
    return {
      activity,
      usage,
      archetypes: archetypes?.summary() ?? null,
      partners: findCardPartners(observations),
    };
  }
  return { add, summary, deckClassification: archetypes?.deckClassification };
}
