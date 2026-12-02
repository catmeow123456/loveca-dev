import { isMemberCardData } from '../../../../domain/entities/card.js';
import { addAction, getCardById, type GameState } from '../../../../domain/entities/game.js';
import { addHeartLiveModifierForSourceMember } from '../../../../domain/rules/live-modifiers.js';
import { GamePhase, HeartColor } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { payImmediateEffectCosts } from '../../../effects/effect-costs.js';
import { getEnergySelectionCandidates } from '../../../effects/energy-selection.js';
import { S_PB2_030_ACTIVATED_PAY_ENERGY_GAIN_GREEN_HEARTS_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { registerActivatedAbilityEnergyResumeValidator } from '../../runtime/activated-ability-energy-resume-validator.js';
import { registerActivatedAbilityHandler } from '../../runtime/activated-registry.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { recordAbilityUseForContext, recordPayCostAction } from '../../runtime/workflow-helpers.js';

const ENERGY_COST = 1;
const GREEN_HEART_BONUS = [{ color: HeartColor.GREEN, count: 2 }] as const;

export function registerSPb2030KananWorkflowHandlers(): void {
  registerActivatedAbilityHandler(ABILITY, activate, canStart);
  registerActivatedAbilityEnergyResumeValidator(ABILITY, isCurrentStageMemberAbilitySource);
}

function canStart(game: GameState, playerId: string, sourceCardId: string): boolean {
  const source = getCardById(game, sourceCardId);
  return (
    game.activeEffect === null &&
    game.currentPhase === GamePhase.MAIN_PHASE &&
    game.players[game.activePlayerIndex]?.id === playerId &&
    source !== null &&
    source.ownerId === playerId &&
    isMemberCardData(source.data) &&
    cardCodeMatchesBase(source.data.cardCode, 'PL!S-pb2-030') &&
    isCurrentStageMemberAbilitySource(game, { controllerId: playerId, sourceCardId }) &&
    getEnergySelectionCandidates(game, playerId, 'TAP_ACTIVE_ENERGY').length >= ENERGY_COST
  );
}

function activate(game: GameState, playerId: string, sourceCardId: string): GameState {
  const payment = payImmediateEffectCosts(game, playerId, sourceCardId, [
    { kind: 'TAP_ACTIVE_ENERGY', count: ENERGY_COST },
  ]);
  if (!payment) return game;

  const paid = recordPayCostAction(payment.gameState, playerId, {
    abilityId: ABILITY,
    sourceCardId,
    energyCardIds: payment.paidEnergyCardIds,
    amount: ENERGY_COST,
  });
  const used = recordAbilityUseForContext(paid, playerId, { abilityId: ABILITY, sourceCardId });
  const bonus = addHeartLiveModifierForSourceMember(used, {
    playerId,
    sourceCardId,
    abilityId: ABILITY,
    hearts: GREEN_HEART_BONUS,
  });
  return addAction(bonus?.gameState ?? used, 'RESOLVE_ABILITY', playerId, {
    abilityId: ABILITY,
    sourceCardId,
    gainedHearts: bonus?.heartBonus ?? [],
  });
}
