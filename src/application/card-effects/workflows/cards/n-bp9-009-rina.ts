import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type GameState,
} from '../../../../domain/entities/game.js';
import { CardType, GamePhase, ZoneType } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { hasWaitingRoomSelectionReenteredAfter } from '../../../effects/waiting-room-selection-lifecycle.js';
import { groupAliasIs } from '../../../effects/card-selectors.js';
import { N_BP9_009_ACTIVATED_MILL_PLACE_NIJIGASAKI_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getStageMemberLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { registerActivatedAbilityHandler } from '../../runtime/activated-registry.js';
import { placeFaceUpCardInLiveZoneForPlayer } from '../../runtime/actions.js';
import type { EnqueueTriggeredCardEffectsForEnterWaitingRoom } from '../../runtime/enter-waiting-room-triggers.js';
import { moveExactTopDeckCardsToWaitingRoomAsCostAndEnqueueTriggers } from '../../runtime/main-deck-waiting-room-triggers.js';
import { withPublicRevealDwell } from '../../runtime/public-reveal-dwell.js';
import { queryConfirmSelection, queryOptionSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  recordAbilityUseForContext,
  recordPayCostAction,
} from '../../runtime/workflow-helpers.js';

const MILL = 'N_BP9_009_MILL_TOP';
const PLACE = 'N_BP9_009_OPTIONAL_PLACEMENT';
const nijigasaki = groupAliasIs('虹ヶ咲');
type Continue = (game: GameState, ordered: boolean) => GameState;

function canPlace(game: GameState, playerId: string, id: string, sequence: unknown) {
  const card = getCardById(game, id);
  return (
    card?.ownerId === playerId &&
    nijigasaki(card) &&
    !hasWaitingRoomSelectionReenteredAfter(game, [id], sequence) &&
    getPlayerById(game, playerId)?.waitingRoom.cardIds.includes(id)
  );
}

export function registerNBp9009RinaWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom;
}): void {
  registerActivatedAbilityHandler(
    ABILITY,
    (game, playerId, sourceCardId) => {
      const id = globalThis.crypto.randomUUID();
      const cause = { playerId, sourceCardId, abilityId: ABILITY, pendingAbilityId: id };
      const paid = moveExactTopDeckCardsToWaitingRoomAsCostAndEnqueueTriggers(
        game,
        playerId,
        1,
        deps.enqueueTriggeredCardEffects,
        { cause: { kind: 'CARD_EFFECT', ...cause } }
      );
      if (!paid) return game;
      const sourceLifecycleId = getStageMemberLifecycleId(game, sourceCardId);
      const state = recordAbilityUseForContext(
        recordPayCostAction(paid.gameState, playerId, {
          ...cause,
          movedCardIds: paid.movedCardIds,
          refreshCount: paid.refreshCount,
        }),
        playerId,
        { ...cause, sourceLifecycleId }
      );
      const milled = addAction(state, 'RESOLVE_ABILITY', playerId, {
        ...cause,
        step: 'MILL_TOP_CARDS',
        milledCardIds: paid.movedCardIds,
        refreshCount: paid.refreshCount,
        publicEffectSummary: {
          effectKind: 'DIRECT_MILL_TOP',
          summaryStatus: 'COMPLETED',
          requestedMillCount: 1,
        },
      });
      // A refresh has shuffled the cost away. Do not expose a hidden object or offer to place it.
      if (paid.refreshCount > 0) return milled;
      return {
        ...milled,
        activeEffect: withPublicRevealDwell({
          id,
          abilityId: ABILITY,
          sourceCardId,
          sourceLifecycleId,
          controllerId: playerId,
          awaitingPlayerId: playerId,
          effectText: getAbilityEffectText(ABILITY),
          stepId: MILL,
          stepText:
            '已将卡组顶1张卡放置入休息室。展示结束后，若该卡是仍在休息室的『虹咲』卡片，可以将其正面朝上放置于LIVE卡区。',
          revealedCardIds: paid.movedCardIds,
          metadata: {
            waitingSelectionSequence: paid.gameState.eventSequence,
          },
        }),
      };
    },
    (game, playerId, sourceCardId) => {
      const card = getCardById(game, sourceCardId);
      return (
        !game.activeEffect &&
        game.currentPhase === GamePhase.MAIN_PHASE &&
        game.players[game.activePlayerIndex]?.id === playerId &&
        card?.ownerId === playerId &&
        card.data.cardType === CardType.MEMBER &&
        cardCodeMatchesBase(card.data.cardCode, 'PL!N-bp9-009') &&
        isCurrentStageMemberAbilitySource(game, { controllerId: playerId, sourceCardId }) &&
        (getPlayerById(game, playerId)?.mainDeck.cardIds.length ?? 0) > 0
      );
    }
  );
  registerActiveEffectStepHandler(
    ABILITY,
    MILL,
    (game, _input, context) => {
      const effect = getCardActiveEffect(game)!;
      const id = effect.revealedCardIds?.[0];
      if (
        !id ||
        !canPlace(game, effect.controllerId, id, effect.metadata?.waitingSelectionSequence)
      )
        return finish(game, context.continuePendingCardEffects);
      return {
        ...game,
        activeEffect: {
          ...effect,
          stepId: PLACE,
          stepText: '可以将刚放置入休息室的这张『虹咲』卡片正面朝上放置于LIVE卡区。',
          selectableOptions: [{ id: 'PLACE', label: '正面朝上放置于LIVE卡区' }],
          confirmSelectionLabel: '放置于LIVE卡区',
          canSkipSelection: true,
          skipSelectionLabel: '不放置',
        },
      };
    },
    queryConfirmSelection
  );
  registerActiveEffectStepHandler(
    ABILITY,
    PLACE,
    (game, input, context) =>
      finish(game, context.continuePendingCardEffects, input.selectedOptionId === 'PLACE'),
    queryOptionSelection
  );
}

function finish(game: GameState, next: Continue, place = false): GameState {
  const effect = getCardActiveEffect(game)!;
  const playerId = effect.controllerId;
  const id = effect.revealedCardIds?.[0];
  const moved =
    place && id && canPlace(game, playerId, id, effect.metadata?.waitingSelectionSequence)
      ? placeFaceUpCardInLiveZoneForPlayer(game, playerId, id, ZoneType.WAITING_ROOM, [id])
      : null;
  return next(
    addAction({ ...(moved?.gameState ?? game), activeEffect: null }, 'RESOLVE_ABILITY', playerId, {
      pendingAbilityId: effect.id,
      abilityId: ABILITY,
      sourceCardId: effect.sourceCardId,
      step: moved ? 'PLACE_MILLED_CARD_FACE_UP' : 'NO_PLACEMENT',
      placedLiveCardId: moved?.movedCardId,
      enterLiveZoneEventId: moved?.enterLiveZoneEvent.eventId,
    }),
    false
  );
}
