import { isMemberCardData } from '../../../../domain/entities/card.js';
import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getOpponent,
  getPlayerById,
  type GameState,
} from '../../../../domain/entities/game.js';
import { getMemberEffectiveCost } from '../../../../domain/rules/member-effective-cost.js';
import { CardType, GamePhase, OrientationState } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { typeIs } from '../../../effects/card-selectors.js';
import { payImmediateEffectCosts } from '../../../effects/effect-costs.js';
import { getEnergySelectionCandidates } from '../../../effects/energy-selection.js';
import {
  createStageMemberOrientationTargetSelection,
  resolveStageMemberOrientationTargetSelection,
} from '../../../effects/stage-member-target-selection.js';
import { HS_BP9_005_ACTIVATED_WAIT_LOW_COST_OPPONENT_GAIN_BLADE_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getStageMemberLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { canUseActivatedAbilityThisTurn } from '../../runtime/ability-turn-limit.js';
import { addBladeLiveModifierForSourceMember } from '../../runtime/actions.js';
import { registerActivatedAbilityEnergyResumeValidator } from '../../runtime/activated-ability-energy-resume-validator.js';
import { registerActivatedAbilityHandler } from '../../runtime/activated-registry.js';
import {
  enqueueMemberStateChangedTriggersFromOrientationResult,
  type EnqueueTriggeredCardEffectsForMemberStateChanged,
} from '../../runtime/member-state-changed-triggers.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  recordAbilityUseForContext,
  recordPayCostAction,
} from '../../runtime/workflow-helpers.js';

const WAIT = 'HS_BP9_005_WAIT_OPPONENT_MEMBER';

export function registerHsBp9005RurinoWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForMemberStateChanged;
}): void {
  registerActivatedAbilityHandler(ABILITY, start, canStart);
  registerActivatedAbilityEnergyResumeValidator(ABILITY, isCurrentStageMemberAbilitySource);
  registerActiveEffectStepHandler(
    ABILITY,
    WAIT,
    (game, input, context) => {
      const effect = getCardActiveEffect(game);
      const targetCardId = input.selectedCardId;
      if (!effect || !targetCardId || !effect.selectableCardIds?.includes(targetCardId))
        return game;
      const opponent = getOpponent(game, effect.controllerId);
      const lifecycles = effect.metadata?.targetLifecycles as Record<string, string>;
      const change =
        opponent &&
        opponent.id === effect.metadata?.targetPlayerId &&
        lifecycles[targetCardId] === getStageMemberLifecycleId(game, targetCardId) &&
        eligibleTarget(game, opponent.id, targetCardId)
          ? resolveStageMemberOrientationTargetSelection(game, effect, targetCardId)
          : null;
      const state = change?.changed
        ? enqueueMemberStateChangedTriggersFromOrientationResult(
            game,
            change,
            deps.enqueueTriggeredCardEffects
          ).gameState
        : game;
      const bonus =
        change?.changed && isCurrentStageMemberAbilitySource(state, effect)
          ? addBladeLiveModifierForSourceMember(state, {
              playerId: effect.controllerId,
              sourceCardId: effect.sourceCardId,
              abilityId: ABILITY,
              amount: 2,
            })
          : null;
      return context.continuePendingCardEffects(
        addAction(
          { ...(bonus?.gameState ?? state), activeEffect: null },
          'RESOLVE_ABILITY',
          effect.controllerId,
          {
            abilityId: ABILITY,
            sourceCardId: effect.sourceCardId,
            pendingAbilityId: effect.id,
            step: change?.changed ? 'WAIT_OPPONENT_MEMBER' : 'STALE_TARGET_NO_OP',
            targetPlayerId: opponent?.id,
            targetCardId: change?.changed ? targetCardId : null,
            bladeBonus: bonus?.bladeBonus ?? 0,
          }
        ),
        false
      );
    },
    queryCardSelection
  );
}

function canStart(game: GameState, playerId: string, sourceCardId: string): boolean {
  const card = getCardById(game, sourceCardId);
  return (
    !game.activeEffect &&
    game.currentPhase === GamePhase.MAIN_PHASE &&
    game.players[game.activePlayerIndex]?.id === playerId &&
    card?.ownerId === playerId &&
    isMemberCardData(card.data) &&
    cardCodeMatchesBase(card.data.cardCode, 'PL!HS-bp9-005') &&
    isCurrentStageMemberAbilitySource(game, { controllerId: playerId, sourceCardId }) &&
    canUseActivatedAbilityThisTurn(game, playerId, ABILITY, sourceCardId) &&
    getEnergySelectionCandidates(game, playerId, 'TAP_ACTIVE_ENERGY').length >= 1
  );
}

function eligibleTarget(game: GameState, playerId: string, cardId: string): boolean {
  const player = getPlayerById(game, playerId);
  return (
    player?.memberSlots.cardStates.get(cardId)?.orientation === OrientationState.ACTIVE &&
    getMemberEffectiveCost(game, playerId, cardId) <= 2
  );
}

function start(game: GameState, playerId: string, sourceCardId: string): GameState {
  const opponent = getOpponent(game, playerId);
  if (!opponent) return game;
  const payment = payImmediateEffectCosts(game, playerId, sourceCardId, [
    { kind: 'TAP_ACTIVE_ENERGY', count: 1 },
  ]);
  if (!payment) return game;
  const ability = {
    id: `${ABILITY}:${sourceCardId}:${game.actionSequence + 1}`,
    abilityId: ABILITY,
    sourceCardId,
    controllerId: playerId,
  };
  const paid = recordPayCostAction(payment.gameState, playerId, {
    abilityId: ABILITY,
    sourceCardId,
    amount: 1,
    energyCardIds: payment.paidEnergyCardIds,
  });
  const state = recordAbilityUseForContext(paid, playerId, ability);
  const { activeEffect, selectableCardIds } = createStageMemberOrientationTargetSelection(state, {
    ability,
    effectText: getAbilityEffectText(ABILITY),
    stepId: WAIT,
    stepText: '请选择对方舞台上1名活跃状态且费用小于等于2的成员变为待机状态。',
    awaitingPlayerId: playerId,
    targetPlayerId: opponent.id,
    selector: typeIs(CardType.MEMBER),
    statePredicate: eligibleTarget,
    targetOrientation: OrientationState.WAITING,
    selectionLabel: '选择要变为待机状态的成员',
    confirmSelectionLabel: '变为待机状态',
    orderedResolution: false,
  });
  if (!activeEffect)
    return addAction(state, 'RESOLVE_ABILITY', playerId, {
      abilityId: ABILITY,
      sourceCardId,
      step: 'NO_TARGET',
      bladeBonus: 0,
    });
  return {
    ...state,
    activeEffect: {
      ...activeEffect,
      metadata: {
        ...activeEffect.metadata,
        targetLifecycles: Object.fromEntries(
          selectableCardIds.map((id) => [id, getStageMemberLifecycleId(state, id)])
        ),
      },
    },
  };
}
