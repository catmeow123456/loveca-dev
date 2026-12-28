import {
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type GameState,
} from '../../../../domain/entities/game.js';
import { SlotPosition, TriggerCondition, ZoneType } from '../../../../shared/types/enums.js';
import { and, costLte, unitAliasIs } from '../../../effects/card-selectors.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import { PL_BP9_006_LIVE_START_REPLACE_SELF_BIBI_ABILITY_ID as START } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import {
  sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers,
  type EnqueueTriggeredCardEffectsForLeaveStage,
} from '../../runtime/leave-stage-triggers.js';
import {
  playMemberFromZoneToEmptySlot,
  type EnqueueCardEffectPlacementTriggers,
} from '../../runtime/play-member-to-stage.js';
import { queryCardSelection, queryOptionSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  completeCardEffect,
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
} from '../../runtime/workflow-helpers.js';

const LEAVE = 'PL_BP9_006_LEAVE';
const PLAY = 'PL_BP9_006_PLAY';
const bibi = unitAliasIs('BiBi');
const eligible = and(costLte(4), bibi);
function handMembers(game: GameState, playerId: string) {
  return (
    getPlayerById(game, playerId)?.hand.cardIds.filter((id) => {
      const card = getCardById(game, id);
      return card?.ownerId === playerId && eligible(card);
    }) ?? []
  );
}

export function registerPlBp9006MakiWorkflowHandlers(deps: {
  enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForLeaveStage &
    EnqueueCardEffectPlacementTriggers;
}): void {
  registerPendingAbilityStarterHandler(START, (game, ability, options, context) => {
    const playerId = ability.controllerId;
    const orderedResolution = options.orderedResolution === true;
    const count = getStageMemberCardIdsMatching(game, playerId, bibi).length;
    const sourceLifecycleId = getPendingAbilitySourceLifecycleId(game, ability);
    const effectText = getAbilityEffectText(START);
    if (
      count !== 3 ||
      !isCurrentStageMemberAbilitySource(game, { ...ability, sourceLifecycleId })
    ) {
      return (
        maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
          effectText: effectText + `（舞台上有${count}名『BiBi』成员，本次不处理。）`,
        }) ??
        context.continuePendingCardEffects(
          completeCardEffect(game, ability, 'NO_PLACEMENT'),
          orderedResolution
        )
      );
    }
    return startPendingActiveEffect(game, {
      ability,
      playerId,
      activeEffect: {
        id: ability.id,
        abilityId: START,
        sourceCardId: ability.sourceCardId,
        controllerId: playerId,
        sourceLifecycleId,
        awaitingPlayerId: playerId,
        effectText,
        stepId: LEAVE,
        stepText: '可以将此成员放置入休息室。此后可以选择手牌中的成员登场。',
        selectableOptions: [{ id: 'LEAVE', label: '放置入休息室' }],
        canSkipSelection: true,
        skipSelectionLabel: '不发动',
        metadata: { orderedResolution },
      },
      actionPayload: { sourceCardId: ability.sourceCardId, step: LEAVE },
    });
  });
  registerActiveEffectStepHandler(
    START,
    LEAVE,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const playerId = effect.controllerId;
      const ordered = effect.metadata?.orderedResolution === true;
      const moved =
        input.selectedOptionId === 'LEAVE' &&
        isCurrentStageMemberAbilitySource(game, effect) &&
        getStageMemberCardIdsMatching(game, playerId, bibi).length === 3
          ? sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
              game,
              playerId,
              effect.sourceCardId,
              deps.enqueueTriggeredCardEffects
            )
          : null;
      if (!moved)
        return context.continuePendingCardEffects(
          completeCardEffect(game, effect, 'NO_LEAVE'),
          ordered
        );
      const ids = handMembers(moved.gameState, playerId);
      const left = completeCardEffect(moved.gameState, effect, 'SEND_SELF_TO_WAITING_ROOM', {
        sourceSlot: moved.sourceSlot,
        movedToWaitingRoomCardIds: moved.movedToWaitingRoomCardIds,
      });
      if (!ids.length) return context.continuePendingCardEffects(left, ordered);
      return {
        ...left,
        activeEffect: {
          id: effect.id,
          abilityId: START,
          controllerId: playerId,
          sourceCardId: effect.sourceCardId,
          sourceLifecycleId: effect.sourceLifecycleId,
          awaitingPlayerId: playerId,
          effectText: effect.effectText,
          stepId: PLAY,
          stepText: '可以从手牌选择1张费用小于等于4的『BiBi』成员卡，登场至原区域。',
          selectableCardIds: ids,
          selectableCardVisibility: 'AWAITING_PLAYER_ONLY',
          selectionLabel: '选择要登场的成员卡',
          confirmSelectionLabel: '登场',
          canSkipSelection: true,
          skipSelectionLabel: '不登场',
          metadata: { orderedResolution: ordered, originalSlot: moved.sourceSlot },
        },
      };
    },
    queryOptionSelection
  );
  registerActiveEffectStepHandler(
    START,
    PLAY,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const id = input.selectedCardId;
      const toSlot = effect.metadata?.originalSlot as SlotPosition;
      const played =
        id &&
        effect.selectableCardIds?.includes(id) &&
        handMembers(game, effect.controllerId).includes(id)
          ? playMemberFromZoneToEmptySlot(game, effect.controllerId, {
              cardId: id,
              sourceZone: ZoneType.HAND,
              toSlot,
            })
          : null;
      const state = completeCardEffect(
        played?.gameState ?? game,
        effect,
        played ? 'PLAY_HAND_MEMBER_TO_ORIGINAL_SLOT' : 'NO_PLACEMENT',
        played ? { selectedCardId: played.playedCardId, toSlot } : {}
      );
      return context.continuePendingCardEffects(
        played
          ? deps.enqueueTriggeredCardEffects(state, [TriggerCondition.ON_ENTER_STAGE], {
              enterStageEvents: [played.enterStageEvent],
            })
          : state,
        effect.metadata?.orderedResolution === true
      );
    },
    queryCardSelection
  );
}
