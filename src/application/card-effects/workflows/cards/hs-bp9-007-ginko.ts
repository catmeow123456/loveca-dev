import { isMemberCardData } from '../../../../domain/entities/card.js';
import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type ActiveEffectState,
  type GameState,
} from '../../../../domain/entities/game.js';
import { findMemberSlot } from '../../../../domain/entities/player.js';
import { GamePhase, ZoneType } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { groupAliasIs } from '../../../effects/card-selectors.js';
import { payImmediateEffectCosts } from '../../../effects/effect-costs.js';
import {
  EnergySelectionRequiredError,
  getEnergySelectionCandidates,
} from '../../../effects/energy-selection.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import { hasWaitingRoomSelectionReenteredAfter } from '../../../effects/waiting-room-selection-lifecycle.js';
import { HS_BP9_007_ACTIVATED_STACK_SELF_BELOW_HASUNOSORA_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getStageMemberLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { stackMemberCardBelowStageMember } from '../../runtime/actions.js';
import { registerActivatedAbilityHandler } from '../../runtime/activated-registry.js';
import { createActiveEffectEnergySelectionWindow } from '../../runtime/energy-operation-selection.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  recordAbilityUseForContext,
  recordPayCostAction,
} from '../../runtime/workflow-helpers.js';

const PAY = 'HS_BP9_007_PAY_THREE_ENERGY';
const STACK = 'HS_BP9_007_CHOOSE_HASUNOSORA_HOST';
const hasunosora = groupAliasIs('蓮ノ空');

export function registerHsBp9007GinkoWorkflowHandlers(): void {
  registerActivatedAbilityHandler(ABILITY, start, canStart);
  registerActiveEffectStepHandler(ABILITY, PAY, (game, _input, context) => {
    const effect = getCardActiveEffect(game)!;
    const state = isCurrentSource(game, effect)
      ? payAndChoose(game, effect)
      : { ...game, activeEffect: null };
    return state.activeEffect ? state : context.continuePendingCardEffects(state, false);
  });
  registerActiveEffectStepHandler(
    ABILITY,
    STACK,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const hostCardId = input.selectedCardId;
      if (!hostCardId || !effect.selectableCardIds?.includes(hostCardId)) return game;
      const playerId = effect.controllerId;
      const player = getPlayerById(game, playerId);
      const targetSlot = player ? findMemberSlot(player, hostCardId) : null;
      const host = getCardById(game, hostCardId);
      const lifecycles = effect.metadata?.hostLifecycles as Record<string, string>;
      const result =
        targetSlot &&
        host &&
        hasunosora(host) &&
        isCurrentSource(game, effect) &&
        lifecycles[hostCardId] === getStageMemberLifecycleId(game, hostCardId)
          ? stackMemberCardBelowStageMember(game, {
              playerId,
              sourceZone: ZoneType.WAITING_ROOM,
              movedCardId: effect.sourceCardId,
              hostCardId,
              targetSlot,
            })
          : null;
      return context.continuePendingCardEffects(
        addAction(
          { ...(result?.gameState ?? game), activeEffect: null },
          'RESOLVE_ABILITY',
          playerId,
          {
            abilityId: ABILITY,
            pendingAbilityId: effect.id,
            sourceCardId: effect.sourceCardId,
            step: result ? 'STACK_SELF_BELOW_HASUNOSORA' : 'STALE_PLACEMENT',
            stackedCardId: result?.movedCardId ?? null,
            hostCardId: result?.hostCardId ?? null,
            targetSlot: result?.targetSlot ?? null,
          }
        ),
        false
      );
    },
    queryCardSelection
  );
}

function canStart(game: GameState, playerId: string, sourceCardId: string): boolean {
  const source = getCardById(game, sourceCardId);
  return (
    !game.activeEffect &&
    game.currentPhase === GamePhase.MAIN_PHASE &&
    game.players[game.activePlayerIndex]?.id === playerId &&
    source?.ownerId === playerId &&
    isMemberCardData(source.data) &&
    cardCodeMatchesBase(source.data.cardCode, 'PL!HS-bp9-007') &&
    getPlayerById(game, playerId)?.waitingRoom.cardIds.includes(sourceCardId) === true &&
    getEnergySelectionCandidates(game, playerId, 'TAP_ACTIVE_ENERGY').length >= 3
  );
}

function isCurrentSource(game: GameState, effect: ActiveEffectState): boolean {
  return (
    getPlayerById(game, effect.controllerId)?.waitingRoom.cardIds.includes(effect.sourceCardId) ===
      true &&
    !hasWaitingRoomSelectionReenteredAfter(
      game,
      [effect.sourceCardId],
      effect.metadata?.waitingSelectionSequence
    )
  );
}

function start(game: GameState, playerId: string, sourceCardId: string): GameState {
  const effect: ActiveEffectState = {
    id: `${ABILITY}:${sourceCardId}:${game.actionSequence + 1}`,
    abilityId: ABILITY,
    sourceCardId,
    controllerId: playerId,
    awaitingPlayerId: playerId,
    effectText: getAbilityEffectText(ABILITY),
    stepId: PAY,
    stepText: '支付[E][E][E]。',
    metadata: { waitingSelectionSequence: game.eventSequence },
  };
  // Keep the original waiting-room object across a special-energy selection.
  try {
    return payAndChoose(game, effect);
  } catch (error) {
    if (!(error instanceof EnergySelectionRequiredError)) throw error;
    return createActiveEffectEnergySelectionWindow(game, effect, {}, error);
  }
}

function payAndChoose(game: GameState, effect: ActiveEffectState): GameState {
  const { controllerId: playerId, sourceCardId } = effect;
  const payment = payImmediateEffectCosts(game, playerId, sourceCardId, [
    { kind: 'TAP_ACTIVE_ENERGY', count: 3 },
  ]);
  if (!payment) return game;
  const paid = recordPayCostAction(payment.gameState, playerId, {
    abilityId: ABILITY,
    sourceCardId,
    amount: 3,
    energyCardIds: payment.paidEnergyCardIds,
  });
  const state = recordAbilityUseForContext(paid, playerId, effect);
  const hosts = getStageMemberCardIdsMatching(state, playerId, hasunosora);
  if (hosts.length === 0)
    return addAction({ ...state, activeEffect: null }, 'RESOLVE_ABILITY', playerId, {
      abilityId: ABILITY,
      sourceCardId,
      step: 'NO_HASUNOSORA_HOST',
    });
  return {
    ...state,
    activeEffect: {
      ...effect,
      stepId: STACK,
      stepText: '请选择自己舞台上的1名『莲之空』成员，将此卡放置于其下方。',
      selectableCardIds: hosts,
      selectionLabel: '选择莲之空成员',
      confirmSelectionLabel: '放置于成员下方',
      canSkipSelection: false,
      metadata: {
        ...effect.metadata,
        hostLifecycles: Object.fromEntries(
          hosts.map((id) => [id, getStageMemberLifecycleId(state, id)])
        ),
      },
    },
  };
}
