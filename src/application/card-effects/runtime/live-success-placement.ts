import {
  addAction,
  getPlayerById,
  updatePlayer,
  type GameState,
} from '../../../domain/entities/game.js';
import {
  addCardToZone,
  removeCardFromStatefulZone,
  removeCardFromZone,
} from '../../../domain/entities/zone.js';
import type { CardEffectCause } from '../../../domain/events/game-events.js';
import {
  canLiveCardEnterSuccessZone,
  getCurrentSuccessLiveSettlementPlayerId,
  getSuccessLiveSelectionCandidateIds,
} from '../../../domain/rules/success-live-placement.js';
import { SubPhase, ZoneType } from '../../../shared/types/enums.js';
import { recordSuccessZoneEntry } from './success-zone-entry-triggers.js';

/** One replacement chain for one proposed LIVE placement (rule 9.10.2.3). */
export interface LiveSuccessPlacement {
  readonly playerId: string;
  readonly cardId: string;
  readonly applied: readonly string[];
  readonly cause?: CardEffectCause;
}

export type ResolveLiveSuccessPlacement = (
  game: GameState,
  placement: LiveSuccessPlacement
) => GameState;

export function livePlacementCandidates(game: GameState, playerId: string): readonly string[] {
  if (game.liveResolution.successCardMovedBy.includes(playerId)) return [];
  if (game.currentSubPhase === SubPhase.RESULT_SETTLEMENT) {
    return getCurrentSuccessLiveSettlementPlayerId(game) === playerId
      ? getSuccessLiveSelectionCandidateIds(game, playerId)
      : [];
  }
  if (
    game.players[game.activePlayerIndex]?.id !== playerId ||
    (game.currentSubPhase !== SubPhase.PERFORMANCE_JUDGMENT &&
      game.currentSubPhase !== SubPhase.RESULT_FIRST_SUCCESS_EFFECTS &&
      game.currentSubPhase !== SubPhase.RESULT_SECOND_SUCCESS_EFFECTS)
  )
    return [];
  return (
    getPlayerById(game, playerId)?.liveZone.cardIds.filter((id) =>
      canLiveCardEnterSuccessZone(game, playerId, id)
    ) ?? []
  );
}

/** Terminal move only. No new replacement check or premature winner calculation here. */
export function commitLiveSuccessPlacement(
  game: GameState,
  { playerId, cardId, cause }: LiveSuccessPlacement,
  fromWaitingRoom?: string
): GameState {
  const moved = fromWaitingRoom ?? cardId;
  const fromZone = fromWaitingRoom ? ZoneType.WAITING_ROOM : ZoneType.LIVE_ZONE;
  let state = updatePlayer(game, playerId, (player) => ({
    ...player,
    ...(fromWaitingRoom
      ? { waitingRoom: removeCardFromZone(player.waitingRoom, moved) }
      : { liveZone: removeCardFromStatefulZone(player.liveZone, moved) }),
    successZone: addCardToZone(player.successZone, moved),
  }));
  state = recordSuccessZoneEntry(game, state, playerId, moved, fromZone, cause);
  const live = state.liveResolution;
  return addAction(
    {
      ...state,
      liveResolution: {
        ...live,
        liveResults: new Map(live.liveResults).set(cardId, true),
        successCardMovedBy: [...live.successCardMovedBy, playerId],
        settlementConfirmedBy:
          game.currentSubPhase === SubPhase.RESULT_SETTLEMENT &&
          !live.settlementConfirmedBy.includes(playerId)
            ? [...live.settlementConfirmedBy, playerId]
            : live.settlementConfirmedBy,
      },
    },
    'MOVE_CARD',
    playerId,
    {
      cardId: moved,
      fromZone,
      toZone: ZoneType.SUCCESS_ZONE,
      action: 'SELECT_SUCCESS_CARD',
    }
  );
}
