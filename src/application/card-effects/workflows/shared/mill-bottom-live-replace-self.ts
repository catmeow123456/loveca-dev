import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type GameState,
} from '../../../../domain/entities/game.js';
import { canPlayMemberInStageSlotThisTurn } from '../../../../domain/rules/member-turn-state.js';
import {
  CardType,
  OrientationState,
  SlotPosition,
  type TriggerCondition,
  ZoneType,
} from '../../../../shared/types/enums.js';
import { getHandMemberEffectiveCost } from '../../../effects/play-member-cost.js';
import { PR_LIVE_START_MILL_BOTTOM_LIVE_REPLACE_SELF_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import {
  finishSkippedActiveEffect,
  startPendingActiveEffect,
} from '../../runtime/active-effect.js';
import { moveBottomDeckCardsToWaitingRoomWithRefreshAndEnqueueTriggers } from '../../runtime/main-deck-waiting-room-triggers.js';
import {
  enqueueCardEffectPlacementTriggersWithStageSnapshot,
  playMemberFromZoneToStageSlotWithReplacement,
  type EnqueueCardEffectPlacementTriggers,
} from '../../runtime/play-member-to-stage.js';
import { withPublicRevealDwell } from '../../runtime/public-reveal-dwell.js';
import { returnStageMemberToDeckBottomAndEnqueueTriggers } from '../../runtime/return-stage-member-to-hand.js';
import { queryCardSelection, querySlotSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { getAbilityEffectText } from '../../runtime/workflow-helpers.js';

const REVEAL = 'MILL_BOTTOM_REVEAL_CARD';
const HAND = 'MILL_BOTTOM_SELECT_HAND_MEMBER';
const SLOT = 'MILL_BOTTOM_SELECT_STAGE_SLOT';
type Continue = (game: GameState, orderedResolution: boolean) => GameState;
type Enqueue = (
  game: GameState,
  triggers: readonly TriggerCondition[],
  options?: Parameters<EnqueueCardEffectPlacementTriggers>[2] & {
    readonly onEnterSources?: readonly [];
  }
) => GameState;

export function registerMillBottomLiveReplaceSelfWorkflowHandlers({
  enqueueTriggeredCardEffects: enqueue,
}: {
  readonly enqueueTriggeredCardEffects: Enqueue;
}): void {
  registerPendingAbilityStarterHandler(ABILITY, (game, ability, options, context) => {
    const { controllerId: playerId, sourceCardId } = ability;
    const moved = moveBottomDeckCardsToWaitingRoomWithRefreshAndEnqueueTriggers(
      game,
      playerId,
      1,
      enqueue,
      {
        cause: {
          kind: 'CARD_EFFECT',
          playerId,
          sourceCardId,
          abilityId: ABILITY,
          pendingAbilityId: ability.id,
        },
      }
    );
    if (!moved) return game;
    const [cardId] = moved.movedCardIds;
    const card = cardId ? getCardById(moved.gameState, cardId) : null;
    const hit = card?.ownerId === playerId && card.data.cardType === CardType.LIVE;
    // The mill remains a fact after refresh, but the card in the shuffled deck is private again.
    const visible =
      card?.ownerId === playerId &&
      getPlayerById(moved.gameState, playerId)?.waitingRoom.cardIds.includes(cardId);
    const state = startPendingActiveEffect(moved.gameState, {
      ability,
      playerId,
      actionPayload: {
        sourceCardId,
        step: 'MILL_BOTTOM_ONE',
        movedCardIds: moved.movedCardIds,
        refreshCount: moved.refreshCount,
      },
      activeEffect: withPublicRevealDwell({
        id: ability.id,
        abilityId: ABILITY,
        sourceCardId,
        sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
        controllerId: playerId,
        awaitingPlayerId: playerId,
        effectText: getAbilityEffectText(ABILITY),
        stepId: REVEAL,
        stepText: hit
          ? '从卡组底放置入休息室的是LIVE卡。展示结束后，将此成员放置于卡组底。如此做时，可以从手牌登场成员。'
          : '从卡组底放置入休息室的不是LIVE卡。展示结束后，此效果结束。',
        revealedCardIds: visible ? [cardId] : [],
        metadata: { orderedResolution: options.orderedResolution === true, hit },
      }),
    });
    return visible ? state : resolveMill(state, enqueue, context.continuePendingCardEffects);
  });
  registerActiveEffectStepHandler(ABILITY, REVEAL, (game, _input, context) =>
    resolveMill(game, enqueue, context.continuePendingCardEffects)
  );
  registerActiveEffectStepHandler(
    ABILITY,
    HAND,
    (game, { selectedCardId }, context) => {
      const effect = getCardActiveEffect(game)!;
      const next = context.continuePendingCardEffects;
      if (selectedCardId == null)
        return finishSkippedActiveEffect(game, next, { step: 'DECLINE_PLAY' });
      const slots = legalSlots(game, effect.controllerId);
      if (!canPlayHandMember(game, effect.controllerId, selectedCardId) || slots.length === 0) {
        return chooseHandMember(game, next);
      }
      return {
        ...game,
        activeEffect: {
          ...effect,
          stepId: SLOT,
          stepText: '请选择该成员以待机状态登场的区域。已有成员的区域将按重复成员规则处理。',
          selectableCardIds: undefined,
          selectableCardVisibility: undefined,
          selectableSlots: slots,
          selectionLabel: '选择登场区域',
          confirmSelectionLabel: '以待机状态登场',
          canSkipSelection: false,
          skipSelectionLabel: undefined,
          metadata: { ...effect.metadata, selectedCardId },
        },
      };
    },
    queryCardSelection
  );
  registerActiveEffectStepHandler(
    ABILITY,
    SLOT,
    (game, { selectedSlot }, context) => {
      const effect = getCardActiveEffect(game)!;
      const playerId = effect.controllerId;
      const cardId = effect.metadata?.selectedCardId;
      if (typeof cardId !== 'string' || selectedSlot == null) return game;
      const slots = legalSlots(game, playerId);
      if (!canPlayHandMember(game, playerId, cardId) || slots.length === 0) {
        return chooseHandMember(game, context.continuePendingCardEffects);
      }
      if (!slots.includes(selectedSlot)) {
        return { ...game, activeEffect: { ...effect, selectableSlots: slots } };
      }
      const played = playMemberFromZoneToStageSlotWithReplacement(game, playerId, {
        cardId,
        sourceZone: ZoneType.HAND,
        toSlot: selectedSlot,
        orientation: OrientationState.WAITING,
      });
      if (!played) return game;
      const state = addAction(
        { ...played.gameState, activeEffect: null },
        'RESOLVE_ABILITY',
        playerId,
        {
          pendingAbilityId: effect.id,
          abilityId: ABILITY,
          sourceCardId: effect.sourceCardId,
          step: 'PLAY_WAITING_HAND_MEMBER',
          playedCardId: cardId,
          toSlot: selectedSlot,
        }
      );
      // Suppress only the entering member's ON_ENTER. Both stage snapshots still see the event.
      const triggered = enqueueCardEffectPlacementTriggersWithStageSnapshot(
        game,
        state,
        played,
        (current, triggers, events) => enqueue(current, triggers, { ...events, onEnterSources: [] })
      );
      return context.continuePendingCardEffects(
        triggered,
        effect.metadata?.orderedResolution === true
      );
    },
    querySlotSelection
  );
}

function resolveMill(game: GameState, enqueue: Enqueue, next: Continue): GameState {
  const effect = getCardActiveEffect(game)!;
  const { controllerId: playerId, sourceCardId } = effect;
  if (effect.metadata?.hit !== true || !isCurrentStageMemberAbilitySource(game, effect)) {
    return next({ ...game, activeEffect: null }, effect.metadata?.orderedResolution === true);
  }
  const returned = returnStageMemberToDeckBottomAndEnqueueTriggers(
    game,
    playerId,
    sourceCardId,
    enqueue
  );
  if (
    !returned ||
    getPlayerById(returned.gameState, playerId)?.mainDeck.cardIds.at(-1) !== sourceCardId
  ) {
    return next(
      { ...(returned?.gameState ?? game), activeEffect: null },
      effect.metadata?.orderedResolution === true
    );
  }
  const state = addAction(returned.gameState, 'RESOLVE_ABILITY', playerId, {
    pendingAbilityId: effect.id,
    abilityId: ABILITY,
    sourceCardId,
    step: 'RETURN_SOURCE_TO_DECK_BOTTOM',
  });
  return chooseHandMember(state, next);
}

function chooseHandMember(game: GameState, next: Continue): GameState {
  const effect = getCardActiveEffect(game)!;
  const player = getPlayerById(game, effect.controllerId);
  if (!player || legalSlots(game, effect.controllerId).length === 0) {
    return finishSkippedActiveEffect(game, next, { step: 'NO_LEGAL_SLOT' });
  }
  // Show the same private decision even with no eligible hand card.
  return {
    ...game,
    activeEffect: {
      ...effect,
      stepId: HAND,
      stepText:
        '可以从手牌选择１张费用小于等于４的成员卡以待机状态登场。该成员的【登场】能力不会发动。',
      revealedCardIds: undefined,
      selectableSlots: undefined,
      selectableCardIds: player.hand.cardIds.filter((id) =>
        canPlayHandMember(game, effect.controllerId, id)
      ),
      selectableCardVisibility: 'AWAITING_PLAYER_ONLY',
      selectionLabel: '选择要登场的手牌成员',
      confirmSelectionLabel: '选择登场区域',
      canSkipSelection: true,
      skipSelectionLabel: '不登场',
      metadata: { orderedResolution: effect.metadata?.orderedResolution === true },
    },
  };
}

function canPlayHandMember(game: GameState, playerId: string, cardId: string): boolean {
  const cost = getHandMemberEffectiveCost(game, playerId, cardId);
  return cost !== null && cost <= 4;
}

function legalSlots(game: GameState, playerId: string): readonly SlotPosition[] {
  return [SlotPosition.LEFT, SlotPosition.CENTER, SlotPosition.RIGHT].filter((slot) =>
    canPlayMemberInStageSlotThisTurn(game, playerId, slot)
  );
}
