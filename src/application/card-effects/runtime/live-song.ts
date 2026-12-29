import type { GameState, PendingAbilityState } from '../../../domain/entities/game.js';
import { liveSongBases, type LiveSongResult } from '../../../shared/live-song.js';
import { FaceState, HeartColor } from '../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../shared/utils/card-code.js';
import { selectRevealedCheerCardIds } from '../../effects/cheer-selection.js';
import { isCurrentLiveCardAbilitySource } from './source-live.js';

type Source = Pick<PendingAbilityState, 'controllerId' | 'sourceCardId' | 'abilityId'>;
type Continue = (state: GameState, ordered: boolean) => GameState;
type Shot = LiveSongResult & { readonly subjects?: readonly (string | null)[] };

/** Wait only between a completed, public award and the existing continuation. The
 * latter consumes resumePendingEffects once, so neither seat can pay or score again. */
export function continueAfterLiveSong(
  before: GameState,
  state: GameState,
  source: Source,
  shot: Shot | null,
  ordered: boolean,
  resume: Continue
): GameState {
  const runtime = state.entranceRuntime;
  const { sourceCardId: id, controllerId, abilityId } = source;
  const card = state.cardRegistry.get(id);
  if (
    !shot ||
    !runtime ||
    runtime.pending ||
    state.isEnded ||
    state.activeEffect ||
    !card ||
    !cardCodeMatchesBase(card.data.cardCode, liveSongBases[shot.kind]) ||
    !isCurrentLiveCardAbilitySource(state, source)
  )
    return resume(state, ordered);

  const { subjects = [], ...result } = shot;
  const isSelfScore =
    result.kind === 'dawn' ||
    result.kind === 'aquarium' ||
    result.kind === 'spectrum' ||
    result.kind === 'shutter' ||
    result.kind === 'cage';
  if (isSelfScore) {
    const score = (g: GameState) =>
      g.liveResolution.liveModifiers.reduce(
        (sum, m) =>
          m.kind === 'SCORE' &&
          m.sourceCardId === id &&
          m.liveCardId === id &&
          m.abilityId === abilityId &&
          m.playerId === controllerId
            ? sum + m.countDelta
            : sum,
        0
      );
    if (score(state) <= score(before)) return resume(state, ordered);
  }

  if (result.kind === 'train') {
    const reduction = (g: GameState) =>
      g.liveResolution.liveModifiers.reduce(
        (sum, m) =>
          m.kind === 'REQUIREMENT' &&
          m.sourceCardId === id &&
          m.liveCardId === id &&
          m.abilityId === abilityId
            ? sum +
              m.modifiers.reduce(
                (total, x) => (x.color === HeartColor.RAINBOW ? total - x.countDelta : total),
                0
              )
            : sum,
        0
      );
    if (reduction(state) <= reduction(before)) return resume(state, ordered);
  }
  if (
    result.kind === 'polarity' &&
    !subjects.every((key) =>
      state.liveResolution.liveModifiers.some(
        (m) =>
          m.kind === 'HEART' &&
          m.target === 'TARGET_MEMBER' &&
          m.targetMemberCardId === key &&
          m.abilityId === abilityId &&
          m.sourceCardId === id &&
          m.playerId === controllerId &&
          !before.liveResolution.liveModifiers.includes(m) &&
          m.hearts.some((h) => h.color === HeartColor.PINK && h.count > 0)
      )
    )
  )
    return resume(state, ordered);

  // A card can legitimately contribute after it has left the current cheer reveal.
  // Retain its colour position, never its identity or its new, potentially hidden, zone.
  const cheers =
    result.kind === 'dawn' || result.kind === 'aquarium'
      ? new Set(selectRevealedCheerCardIds(state, controllerId))
      : undefined;
  const subjectCardIds = subjects.map((key) => {
    if (!key) return null;
    if (cheers) return cheers.has(key) ? key : null;
    return state.players.some(
      ({ memberSlots }) =>
        Object.values(memberSlots.slots).includes(key) &&
        memberSlots.cardStates.get(key)?.face === FaceState.FACE_UP
    )
      ? key
      : null;
  });
  if (result.kind === 'attraction' || result.kind === 'polarity' || result.kind === 'spotlight') {
    if (!subjectCardIds.length || subjectCardIds.some((target) => !target))
      return resume(state, ordered);
  }

  const reprise =
    isSelfScore &&
    before.liveResolution.liveModifiers.some(
      (m) =>
        m.kind === 'SCORE' &&
        m.playerId === controllerId &&
        m.countDelta > 0 &&
        m.abilityId === abilityId &&
        m.liveCardId !== undefined &&
        m.liveCardId === m.sourceCardId &&
        m.sourceCardId !== id
    );
  const generation = runtime.generation + 1;
  return {
    ...state,
    entranceRuntime: {
      ...runtime,
      generation,
      seenSequence: state.eventSequence,
      resumePendingEffects: ordered,
      pending: {
        id: `live-song:${state.gameId}:${state.actionSequence}:${generation}`,
        cardIds: [id],
        waitingPlayerIds: state.players.map((p) => p.id),
        deadlineAt: 0,
        liveSong: { result, subjectCardIds, ...(reprise ? { reprise: true } : {}) },
      },
    },
  };
}
