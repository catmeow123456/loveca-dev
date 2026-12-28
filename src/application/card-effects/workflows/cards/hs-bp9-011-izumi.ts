import { isMemberCardData } from '../../../../domain/entities/card.js';
import {
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type ActiveEffectState,
  type GameState,
} from '../../../../domain/entities/game.js';
import { GamePhase, ZoneType } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { getCanonicalMemberNameCandidates } from '../../../../shared/utils/card-identity.js';
import { groupAliasIs } from '../../../effects/card-selectors.js';
import { payImmediateEffectCosts } from '../../../effects/effect-costs.js';
import { getEnergySelectionCandidates } from '../../../effects/energy-selection.js';
import {
  HS_BP9_011_ACTIVATED_STACK_RETURN_DIFFERENT_MEMBER_ABILITY_ID as ACT,
  HS_BP9_011_ON_ENTER_DRAW_STACK_MEMBER_ABILITY_ID as ENTER,
} from '../../ability-ids.js';
import {
  getPendingAbilitySourceLifecycleId,
  getStageMemberLifecycleId,
} from '../../runtime/ability-source-lifecycle.js';
import { canUseActivatedAbilityThisTurn } from '../../runtime/ability-turn-limit.js';
import { drawCardsForPlayer, stackMemberCardBelowStageMember } from '../../runtime/actions.js';
import { registerActivatedAbilityEnergyResumeValidator } from '../../runtime/activated-ability-energy-resume-validator.js';
import { registerActivatedAbilityHandler } from '../../runtime/activated-registry.js';
import { drawSummary } from '../../runtime/draw-summary.js';
import { returnMemberBelowToHand } from '../../runtime/member-below-movement.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import {
  getSourceMemberSlot,
  isCurrentStageMemberAbilitySource,
} from '../../runtime/source-member.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  completeCardEffect,
  getAbilityEffectText,
  recordAbilityUseForContext,
  recordPayCostAction,
} from '../../runtime/workflow-helpers.js';

const STACK = 'HS_BP9_011_STACK';
const RETURN = 'HS_BP9_011_RETURN';
const group = groupAliasIs('蓮ノ空');
type Source = Pick<
  ActiveEffectState,
  'id' | 'abilityId' | 'controllerId' | 'sourceCardId' | 'sourceLifecycleId' | 'onEnterInvocation'
>;

function handMembers(game: GameState, source: Source) {
  if (!isCurrentStageMemberAbilitySource(game, source)) return [];
  const player = getPlayerById(game, source.controllerId)!;
  return player.hand.cardIds.filter((id) => {
    const card = getCardById(game, id);
    return card?.ownerId === player.id && isMemberCardData(card.data) && group(card);
  });
}
function returnCandidates(game: GameState, effect: ActiveEffectState, placed: string) {
  if (!isCurrentStageMemberAbilitySource(game, effect)) return [];
  const player = getPlayerById(game, effect.controllerId)!;
  const slot = getSourceMemberSlot(game, player.id, effect.sourceCardId)!;
  const below = player.memberSlots.memberBelow[slot];
  const card = getCardById(game, placed);
  if (!card || !below.includes(placed)) return [];
  const names = new Set(getCanonicalMemberNameCandidates(card.data));
  return below.filter((id) => {
    const candidate = getCardById(game, id);
    return (
      id !== placed &&
      candidate?.ownerId === player.id &&
      isMemberCardData(candidate.data) &&
      !getCanonicalMemberNameCandidates(candidate.data).some((name) => names.has(name))
    );
  });
}

function chooseHand(game: GameState, source: Source, orderedResolution: boolean): GameState {
  const ids = handMembers(game, source);
  if (!ids.length) return game;
  return {
    ...game,
    activeEffect: {
      ...source,
      awaitingPlayerId: source.controllerId,
      effectText: getAbilityEffectText(source.abilityId),
      stepId: STACK,
      stepText: '可以将手牌中的1张『莲之空』成员卡放置于此成员下方。',
      selectableCardIds: ids,
      selectableCardVisibility: 'AWAITING_PLAYER_ONLY',
      selectionLabel: '选择要放置的成员卡',
      confirmSelectionLabel: '放置于成员下方',
      canSkipSelection: true,
      skipSelectionLabel: '不放置',
      metadata: { orderedResolution },
    },
  };
}
function canStart(game: GameState, playerId: string, id: string) {
  const card = getCardById(game, id);
  return (
    !game.activeEffect &&
    game.currentPhase === GamePhase.MAIN_PHASE &&
    game.players[game.activePlayerIndex]?.id === playerId &&
    card?.ownerId === playerId &&
    cardCodeMatchesBase(card.data.cardCode, 'PL!HS-bp9-011') &&
    getSourceMemberSlot(game, playerId, id) !== null &&
    canUseActivatedAbilityThisTurn(game, playerId, ACT, id) &&
    getEnergySelectionCandidates(game, playerId, 'TAP_ACTIVE_ENERGY').length >= 1
  );
}
export function registerHsBp9011IzumiWorkflowHandlers(): void {
  registerPendingAbilityStarterHandler(ENTER, (game, ability, options, context) => {
    const ordered = options.orderedResolution === true;
    const drawn = drawCardsForPlayer(game, ability.controllerId, 2);
    const after = completeCardEffect(drawn?.gameState ?? game, ability, 'DRAW_TWO', {
      drawnCardIds: drawn?.drawnCardIds ?? [],
      publicEffectSummary: drawSummary(game, { effectKind: 'DRAW', requestedDrawCount: 2 }),
    });
    const state = chooseHand(
      after,
      {
        id: ability.id,
        abilityId: ENTER,
        controllerId: ability.controllerId,
        sourceCardId: ability.sourceCardId,
        sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
        onEnterInvocation: ability.onEnterInvocation,
      },
      ordered
    );
    return state.activeEffect ? state : context.continuePendingCardEffects(state, ordered);
  });
  registerActivatedAbilityEnergyResumeValidator(ACT, isCurrentStageMemberAbilitySource);
  registerActivatedAbilityHandler(
    ACT,
    (game, playerId, sourceCardId) => {
      const payment = payImmediateEffectCosts(game, playerId, sourceCardId, [
        { kind: 'TAP_ACTIVE_ENERGY', count: 1 },
      ]);
      if (!payment) return game;
      const source = {
        id: `${ACT}:${sourceCardId}:${game.actionSequence + 1}`,
        abilityId: ACT,
        controllerId: playerId,
        sourceCardId,
        sourceLifecycleId: getStageMemberLifecycleId(game, sourceCardId),
      };
      const paid = recordPayCostAction(payment.gameState, playerId, {
        abilityId: ACT,
        sourceCardId,
        amount: 1,
        energyCardIds: payment.paidEnergyCardIds,
      });
      return chooseHand(recordAbilityUseForContext(paid, playerId, source), source, false);
    },
    canStart
  );

  for (const abilityId of [ENTER, ACT])
    registerActiveEffectStepHandler(
      abilityId,
      STACK,
      (game, input, context) => {
        const effect = getCardActiveEffect(game)!;
        const playerId = effect.controllerId;
        const id = input.selectedCardId;
        const targetSlot = getSourceMemberSlot(game, playerId, effect.sourceCardId);
        const result =
          id &&
          targetSlot &&
          effect.selectableCardIds?.includes(id) &&
          handMembers(game, effect).includes(id)
            ? stackMemberCardBelowStageMember(game, {
                playerId,
                movedCardId: id,
                hostCardId: effect.sourceCardId,
                targetSlot,
                sourceZone: ZoneType.HAND,
              })
            : null;
        const state = completeCardEffect(
          result?.gameState ?? game,
          effect,
          result ? 'STACK_HAND_MEMBER' : 'NO_PLACEMENT',
          result
            ? {
                stackedCardId: result.movedCardId,
                hostCardId: result.hostCardId,
                targetSlot,
                fromZone: ZoneType.HAND,
              }
            : {}
        );
        const ids =
          result && abilityId === ACT ? returnCandidates(state, effect, result.movedCardId) : [];
        if (!ids.length)
          return context.continuePendingCardEffects(
            state,
            effect.metadata?.orderedResolution === true
          );
        return {
          ...state,
          activeEffect: {
            ...effect,
            stepId: RETURN,
            stepText: '可以将下方的1张与刚放置的卡片名称不同的成员卡放回手牌。',
            selectableCardIds: ids,
            selectableCardVisibility: 'PUBLIC',
            selectionLabel: '选择不同名的成员卡',
            confirmSelectionLabel: '放回手牌',
            skipSelectionLabel: '不放回',
            metadata: { ...effect.metadata, placedCardId: id },
          },
        };
      },
      queryCardSelection
    );
  registerActiveEffectStepHandler(
    ACT,
    RETURN,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const id = input.selectedCardId;
      const placed = effect.metadata?.placedCardId;
      const returned =
        id &&
        typeof placed === 'string' &&
        effect.selectableCardIds?.includes(id) &&
        returnCandidates(game, effect, placed).includes(id)
          ? returnMemberBelowToHand(game, effect.controllerId, effect.sourceCardId, id)
          : null;
      return context.continuePendingCardEffects(
        completeCardEffect(
          returned ?? game,
          effect,
          returned ? 'RETURN_MEMBER_BELOW_TO_HAND' : 'NO_RETURN',
          returned ? { returnedCardId: id } : {}
        ),
        false
      );
    },
    queryCardSelection
  );
}
