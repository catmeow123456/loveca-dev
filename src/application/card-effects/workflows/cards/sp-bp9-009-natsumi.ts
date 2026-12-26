import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type ActiveEffectState,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { getAllMemberCardIds } from '../../../../domain/entities/zone.js';
import { getCardsBelowSourceMember } from '../../../../domain/rules/member-below-queries.js';
import { GamePhase, TriggerCondition } from '../../../../shared/types/enums.js';
import { payImmediateEffectCosts } from '../../../effects/effect-costs.js';
import { getEnergySelectionCandidates } from '../../../effects/energy-selection.js';
import {
  SP_BP9_009_ACTIVATED_GATHER_CARDS_BELOW_ABILITY_ID as GATHER,
  SP_BP9_009_AUTO_LIELLA_ENTER_TRANSFER_BELOW_ABILITY_ID as TRANSFER,
} from '../../ability-ids.js';
import {
  getAbilitySourceLifecycleId,
  getPendingAbilitySourceLifecycleId,
} from '../../runtime/ability-source-lifecycle.js';
import { registerActivatedAbilityEnergyResumeValidator } from '../../runtime/activated-ability-energy-resume-validator.js';
import { registerActivatedAbilityHandler } from '../../runtime/activated-registry.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import {
  canResumeDirectOrGrantedActivation,
  isDirectOrGrantedActivatedAbilitySource,
} from '../../runtime/granted-member-below-abilities.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import {
  registerPendingAbilityStarterHandler,
  type PendingAbilityStarterContext,
} from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { transferCardsBelowMembers } from '../../runtime/transfer-cards-below-members.js';
import {
  getAbilityEffectText,
  recordAbilityUseForContext,
  recordPayCostAction,
} from '../../runtime/workflow-helpers.js';

const BASE_CODES = ['PL!SP-bp9-009'];
const SELECT_BELOW = 'SP_BP9_009_SELECT_CARDS_TO_TRANSFER';

export function registerSpBp9009NatsumiWorkflowHandlers(): void {
  registerActivatedAbilityHandler(GATHER, gather, canGather);
  registerActivatedAbilityEnergyResumeValidator(GATHER, (game, effect) =>
    canResumeDirectOrGrantedActivation(game, effect, BASE_CODES)
  );
  registerPendingAbilityStarterHandler(TRANSFER, (game, ability, options, context) => {
    const ordered = options.orderedResolution === true;
    const event = game.eventLog.find(({ event }) =>
      ability.eventIds.includes(event.eventId)
    )?.event;
    const sourceLifecycleId = getPendingAbilitySourceLifecycleId(game, ability);
    const { controllerId, sourceCardId } = ability;
    if (
      event?.eventType !== TriggerCondition.ON_ENTER_STAGE ||
      event.controllerId !== controllerId ||
      event.cardInstanceId === sourceCardId ||
      !isCurrentStageMemberAbilitySource(game, { controllerId, sourceCardId, sourceLifecycleId })
    )
      return finishTransfer(game, ability, ordered, context, 'NO_TRANSFER');
    const targetMemberCardId = event.cardInstanceId;
    const target = getCardById(game, targetMemberCardId);
    const targetLifecycleId = getAbilitySourceLifecycleId(
      game,
      TRANSFER,
      targetMemberCardId,
      ability.eventIds
    );
    const ids = getCardsBelowSourceMember(game, controllerId, sourceCardId);
    if (
      !target ||
      !ids.length ||
      !isCurrentStageMemberAbilitySource(game, {
        controllerId,
        sourceCardId: targetMemberCardId,
        sourceLifecycleId: targetLifecycleId,
      })
    )
      return finishTransfer(game, ability, ordered, context, 'NO_TRANSFER');

    return startPendingActiveEffect(game, {
      ability,
      playerId: controllerId,
      activeEffect: {
        id: ability.id,
        abilityId: TRANSFER,
        sourceCardId,
        sourceLifecycleId,
        controllerId,
        awaitingPlayerId: controllerId,
        effectText: getAbilityEffectText(TRANSFER),
        stepId: SELECT_BELOW,
        stepText: `可以将此成员下方任意张卡片移至刚登场的「${target.data.nameCn || target.data.name}」下方。`,
        selectionLabel: '选择要转移的下方卡片',
        confirmSelectionLabel: '移至登场成员下方',
        canSkipSelection: true,
        skipSelectionLabel: '不转移',
        selectableCardMode: 'ORDERED_MULTI',
        selectableCardVisibility: 'PUBLIC',
        minSelectableCards: 0,
        maxSelectableCards: ids.length,
        selectableCardIds: ids,
        metadata: { targetMemberCardId, targetLifecycleId, orderedResolution: ordered },
      },
      actionPayload: { step: SELECT_BELOW, sourceCardId, targetMemberCardId },
    });
  });
  registerActiveEffectStepHandler(
    TRANSFER,
    SELECT_BELOW,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const ordered = effect.metadata?.orderedResolution === true;
      const targetMemberCardId = effect.metadata?.targetMemberCardId;
      const targetLifecycleId = effect.metadata?.targetLifecycleId;
      const { controllerId, sourceCardId } = effect;
      const selected =
        input.selectedCardIds ?? (input.selectedCardId ? [input.selectedCardId] : []);
      if (!selected.length) return finishTransfer(game, effect, ordered, context, 'DECLINED');
      if (
        typeof targetMemberCardId !== 'string' ||
        typeof targetLifecycleId !== 'string' ||
        !isCurrentStageMemberAbilitySource(game, effect) ||
        !isCurrentStageMemberAbilitySource(game, {
          controllerId,
          sourceCardId: targetMemberCardId,
          sourceLifecycleId: targetLifecycleId,
        })
      )
        return finishTransfer(game, effect, ordered, context, 'NO_TRANSFER');
      const result = transferCardsBelowMembers(
        game,
        {
          kind: 'CARD_EFFECT',
          playerId: controllerId,
          sourceCardId,
          abilityId: TRANSFER,
          pendingAbilityId: effect.id,
        },
        targetMemberCardId,
        [{ fromMemberCardId: sourceCardId, cardIds: selected }]
      );
      if (!result) return finishTransfer(game, effect, ordered, context, 'NO_TRANSFER');
      return finishTransfer(
        result.gameState,
        effect,
        ordered,
        context,
        'TRANSFER_BELOW',
        targetMemberCardId,
        result.movedCardIds
      );
    },
    queryCardSelection
  );
}

function finishTransfer(
  game: GameState,
  ability: PendingAbilityState | ActiveEffectState,
  ordered: boolean,
  context: Pick<PendingAbilityStarterContext, 'continuePendingCardEffects'>,
  step: string,
  targetMemberCardId?: string,
  movedCardIds: readonly string[] = []
): GameState {
  return context.continuePendingCardEffects(
    addAction(
      {
        ...game,
        activeEffect: null,
        pendingAbilities: game.pendingAbilities.filter((entry) => entry.id !== ability.id),
      },
      'RESOLVE_ABILITY',
      ability.controllerId,
      {
        pendingAbilityId: ability.id,
        abilityId: TRANSFER,
        sourceCardId: ability.sourceCardId,
        step,
        targetMemberCardId,
        movedCardIds,
      }
    ),
    ordered
  );
}

function canGather(game: GameState, playerId: string, sourceCardId: string): boolean {
  return (
    !game.activeEffect &&
    game.currentPhase === GamePhase.MAIN_PHASE &&
    game.players[game.activePlayerIndex]?.id === playerId &&
    isCurrentStageMemberAbilitySource(game, { controllerId: playerId, sourceCardId }) &&
    isDirectOrGrantedActivatedAbilitySource(game, playerId, sourceCardId, GATHER, BASE_CODES) &&
    getEnergySelectionCandidates(game, playerId, 'TAP_ACTIVE_ENERGY').length >= 1
  );
}

function gather(game: GameState, playerId: string, sourceCardId: string): GameState {
  const payment = payImmediateEffectCosts(game, playerId, sourceCardId, [
    { kind: 'TAP_ACTIVE_ENERGY', count: 1 },
  ]);
  if (!payment) return game;
  const ability = { abilityId: GATHER, sourceCardId };
  const paid = recordPayCostAction(payment.gameState, playerId, {
    ...ability,
    energyCardIds: payment.paidEnergyCardIds,
    amount: payment.paidEnergyCardIds.length,
  });
  const used = recordAbilityUseForContext(paid, playerId, ability);
  const transfers = getAllMemberCardIds(getPlayerById(used, playerId)!.memberSlots)
    .filter((id) => id !== sourceCardId)
    .map((fromMemberCardId) => ({
      fromMemberCardId,
      cardIds: getCardsBelowSourceMember(used, playerId, fromMemberCardId),
    }));
  const result = transferCardsBelowMembers(
    used,
    { kind: 'CARD_EFFECT', playerId, ...ability },
    sourceCardId,
    transfers
  );
  return addAction(result?.gameState ?? used, 'RESOLVE_ABILITY', playerId, {
    ...ability,
    step: 'GATHER_CARDS_BELOW',
    targetMemberCardId: sourceCardId,
    movedCardIds: result?.movedCardIds ?? [],
  });
}
