import {
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { getMemberEffectiveCost } from '../../../../domain/rules/member-effective-cost.js';
import { GamePhase, OrientationState, ZoneType } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { groupAliasIs } from '../../../effects/card-selectors.js';
import { setMemberOrientation } from '../../../effects/member-state.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import {
  HS_BP9_009_ACTIVATED_WAIT_GIVE_BLADE_ABILITY_ID as GIVE,
  HS_BP9_009_AUTO_LEAVE_STACK_SELF_ABILITY_ID as STACK,
} from '../../ability-ids.js';
import { getStageMemberLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import {
  addBladeLiveModifierForTargetMember,
  stackMemberCardBelowStageMember,
} from '../../runtime/actions.js';
import { registerActivatedAbilityHandler } from '../../runtime/activated-registry.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import { isLeaveStageSourceStillInWaitingRoom } from '../../runtime/leave-stage-source.js';
import {
  enqueueMemberStateChangedTriggersFromOrientationResult,
  type EnqueueTriggeredCardEffectsForMemberStateChanged,
} from '../../runtime/member-state-changed-triggers.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { getSourceMemberSlot } from '../../runtime/source-member.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  completeCardEffect,
  getAbilityEffectText,
  recordAbilityUseForContext,
  recordPayCostAction,
} from '../../runtime/workflow-helpers.js';

const CHOOSE = 'HS_BP9_009_CHOOSE_MEMBER';
type Source = Pick<PendingAbilityState, 'id' | 'controllerId' | 'sourceCardId' | 'abilityId'>;
function targets(game: GameState, source: Source) {
  const playerId = source.controllerId;
  return source.abilityId === GIVE
    ? getStageMemberCardIdsMatching(
        game,
        playerId,
        (card) => card.ownerId === playerId && card.instanceId !== source.sourceCardId
      )
    : getStageMemberCardIdsMatching(
        game,
        playerId,
        groupAliasIs('蓮ノ空'),
        (state, owner, id) => getMemberEffectiveCost(state, owner, id) >= 4
      );
}

function choose(
  game: GameState,
  ability: Source,
  orderedResolution: boolean,
  eventIds?: readonly string[]
) {
  const ids = targets(game, ability);
  if (!ids.length) return completeCardEffect(game, ability, 'NO_TARGET');
  const give = ability.abilityId === GIVE;
  return startPendingActiveEffect(game, {
    ability,
    playerId: ability.controllerId,
    activeEffect: {
      id: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      controllerId: ability.controllerId,
      awaitingPlayerId: ability.controllerId,
      effectText: getAbilityEffectText(ability.abilityId),
      stepId: CHOOSE,
      stepText: give
        ? '请选择其他1名己方成员获得[ブレード]。'
        : '请选择1名费用大于等于4的己方『莲之空』成员，将此卡放置于其下方。',
      selectionLabel: give ? '选择获得[ブレード]的成员' : '选择莲之空成员',
      confirmSelectionLabel: give ? '获得[ブレード]' : '放置于成员下方',
      selectableCardIds: ids,
      selectableCardVisibility: 'PUBLIC',
      canSkipSelection: false,
      metadata: {
        orderedResolution,
        eventIds,
        lifecycles: Object.fromEntries(ids.map((id) => [id, getStageMemberLifecycleId(game, id)])),
      },
    },
    actionPayload: { sourceCardId: ability.sourceCardId, step: CHOOSE },
  });
}

function canStart(game: GameState, playerId: string, id: string) {
  const card = getCardById(game, id);
  return (
    !game.activeEffect &&
    game.currentPhase === GamePhase.MAIN_PHASE &&
    game.players[game.activePlayerIndex]?.id === playerId &&
    card?.ownerId === playerId &&
    cardCodeMatchesBase(card.data.cardCode, 'PL!HS-bp9-009') &&
    getSourceMemberSlot(game, playerId, id) !== null &&
    getPlayerById(game, playerId)?.memberSlots.cardStates.get(id)?.orientation ===
      OrientationState.ACTIVE
  );
}

export function registerHsBp9009HimeWorkflowHandlers(deps: {
  enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForMemberStateChanged;
}): void {
  registerActivatedAbilityHandler(
    GIVE,
    (game, playerId, sourceCardId) => {
      const payment = setMemberOrientation(game, playerId, sourceCardId, OrientationState.WAITING, {
        kind: 'CARD_EFFECT',
        playerId,
        sourceCardId,
        abilityId: GIVE,
      });
      if (!payment?.changed) return game;
      const source = {
        id: `${GIVE}:${sourceCardId}:${game.actionSequence + 1}`,
        abilityId: GIVE,
        controllerId: playerId,
        sourceCardId,
      };
      const paid = enqueueMemberStateChangedTriggersFromOrientationResult(
        game,
        payment,
        deps.enqueueTriggeredCardEffects,
        {
          prepareGameStateBeforeEnqueue: (state, result, events) =>
            recordPayCostAction(state, playerId, {
              abilityId: GIVE,
              sourceCardId,
              sourceSlot: getSourceMemberSlot(game, playerId, sourceCardId),
              waitedMemberCardId: sourceCardId,
              previousOrientation: result.previousOrientation,
              nextOrientation: result.nextOrientation,
              memberStateChangedEventIds: events.map((event) => event.eventId),
            }),
        }
      ).gameState;
      return choose(recordAbilityUseForContext(paid, playerId, source), source, false);
    },
    canStart
  );
  registerPendingAbilityStarterHandler(STACK, (game, ability, options, context) => {
    const ordered = options.orderedResolution === true;
    const state = isLeaveStageSourceStillInWaitingRoom(game, ability)
      ? choose(game, ability, ordered, ability.eventIds)
      : completeCardEffect(game, ability, 'STALE_LEAVE');
    return state.activeEffect ? state : context.continuePendingCardEffects(state, ordered);
  });
  for (const abilityId of [GIVE, STACK])
    registerActiveEffectStepHandler(
      abilityId,
      CHOOSE,
      (game, input, context) => {
        const effect = getCardActiveEffect(game)!;
        const id = input.selectedCardId;
        if (!id || !effect.selectableCardIds?.includes(id)) return game;
        const playerId = effect.controllerId;
        const lifecycles = effect.metadata?.lifecycles as Record<string, string>;
        const targetSlot = getSourceMemberSlot(game, playerId, id);
        const valid =
          targetSlot &&
          lifecycles[id] === getStageMemberLifecycleId(game, id) &&
          targets(game, effect).includes(id);
        const eventIds = effect.metadata?.eventIds as readonly string[] | undefined;
        const stacked =
          valid &&
          targetSlot &&
          abilityId === STACK &&
          eventIds &&
          isLeaveStageSourceStillInWaitingRoom(game, { ...effect, eventIds })
            ? stackMemberCardBelowStageMember(game, {
                playerId,
                sourceZone: ZoneType.WAITING_ROOM,
                movedCardId: effect.sourceCardId,
                hostCardId: id,
                targetSlot,
              })
            : null;
        const bonus =
          valid && abilityId === GIVE
            ? addBladeLiveModifierForTargetMember(game, {
                playerId,
                sourceCardId: effect.sourceCardId,
                targetMemberCardId: id,
                abilityId,
                amount: 1,
              })
            : null;
        return context.continuePendingCardEffects(
          completeCardEffect(
            stacked?.gameState ?? bonus?.gameState ?? game,
            effect,
            stacked ? 'STACK_SELF_BELOW_HASUNOSORA' : bonus ? 'GIVE_BLADE' : 'STALE_TARGET_NO_OP',
            stacked
              ? { stackedCardId: stacked.movedCardId, hostCardId: id, targetSlot }
              : bonus
                ? { targetMemberCardId: id, bladeBonus: 1 }
                : {}
          ),
          effect.metadata?.orderedResolution === true
        );
      },
      queryCardSelection
    );
}
