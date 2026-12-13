import { isCardAbilitySuppressedByDarkHextech } from '../../domain/hextech/suppression.js';
import { isLiveCardData, isMemberCardData } from '../../domain/entities/card.js';
import { getCardById, getPlayerById, type GameState } from '../../domain/entities/game.js';
import { getActiveEnergyIds } from '../../domain/entities/zone.js';
import {
  costCalculator,
  S_PB2_013_DIA_BASE_CARD_CODE,
  type AvailableResources,
  type PlayCostModifierApplication,
  type StageMemberInfo,
  type SuccessLiveCardInfo,
} from '../../domain/rules/cost-calculator.js';
import {
  collectLiveModifiers,
  getAzaleaGreenHeartTotal,
} from '../../domain/rules/live-modifiers.js';
import { OrientationState, SlotPosition } from '../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../shared/utils/card-code.js';
import { getMemberEffectiveCost } from './conditions.js';

export const REDUCE_NEXT_HAND_MEMBER_PLAY_COST = 'REDUCE_NEXT_HAND_MEMBER_PLAY_COST';

/** PLAY_MEMBER records a completed hand play, including a free one. A preview,
 * failed payment or direct placement by an effect does not consume a reduction. */
function getNextHandMemberPlayReductions(
  game: GameState,
  playerId: string
): PlayCostModifierApplication[] {
  const reductions: PlayCostModifierApplication[] = [];
  for (let index = game.actionHistory.length - 1; index >= 0; index--) {
    const action = game.actionHistory[index];
    if (!action || action.playerId !== playerId) continue;
    if (action.type === 'PLAY_MEMBER') break;
    const { step, turnCount, abilityId, sourceCardId, amount } = action.payload;
    if (
      action.type === 'RESOLVE_ABILITY' &&
      step === REDUCE_NEXT_HAND_MEMBER_PLAY_COST &&
      turnCount === game.turnCount &&
      typeof abilityId === 'string' &&
      typeof sourceCardId === 'string' &&
      typeof amount === 'number' &&
      Number.isInteger(amount) &&
      amount > 0
    ) {
      reductions.push({
        id: abilityId,
        sourceCardId,
        amount,
        label: `本回合下次从手牌打出成员卡的费用减少${amount}`,
      });
    }
  }
  return reductions;
}

/**
 * Builds the authoritative resources used to evaluate a member card's current
 * play cost from one complete hand snapshot.
 */
export function buildPlayMemberCostResources(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  handCardIds: readonly string[] = getPlayerById(game, playerId)?.hand.cardIds ?? []
): AvailableResources | null {
  const player = getPlayerById(game, playerId);
  const sourceCard = getCardById(game, sourceCardId);
  if (
    !player ||
    !sourceCard ||
    sourceCard.ownerId !== playerId ||
    !isMemberCardData(sourceCard.data) ||
    !handCardIds.includes(sourceCardId)
  ) {
    return null;
  }

  const stageMembers: StageMemberInfo[] = [];
  for (const position of [SlotPosition.LEFT, SlotPosition.CENTER, SlotPosition.RIGHT]) {
    const cardId = player.memberSlots.slots[position];
    if (!cardId) continue;
    const card = getCardById(game, cardId);
    if (!card || !isMemberCardData(card.data)) continue;
    stageMembers.push({
      cardId,
      data: card.data,
      abilitiesSuppressed: isCardAbilitySuppressedByDarkHextech(game, cardId),
      effectiveCost: getMemberEffectiveCost(game, playerId, cardId),
      position,
      orientation:
        player.memberSlots.cardStates.get(cardId)?.orientation ?? OrientationState.ACTIVE,
      positionMovedThisTurn: player.positionMovedThisTurn.includes(cardId),
    });
  }

  const successLiveCards: SuccessLiveCardInfo[] = [];
  for (const cardId of player.successZone.cardIds) {
    const card = getCardById(game, cardId);
    if (card && isLiveCardData(card.data)) {
      successLiveCards.push({ cardId, data: card.data });
    }
  }

  return {
    activeEnergyIds: getActiveEnergyIds(player.energyZone),
    stageMembers,
    sourceCardId,
    handCardIds: [...handCardIds],
    nextHandMemberPlayReductions: getNextHandMemberPlayReductions(game, playerId),
    successLiveCards,
    energyDeckCardCount: player.energyDeck.cardIds.length,
    ...(cardCodeMatchesBase(sourceCard.data.cardCode, S_PB2_013_DIA_BASE_CARD_CODE)
      ? {
          azaleaGreenHeartTotal: getAzaleaGreenHeartTotal(
            game,
            playerId,
            collectLiveModifiers(game)
          ),
        }
      : {}),
  };
}

/**
 * Returns one member card's current cost while it is in hand.
 * This excludes reductions that apply only when paying to play that card from hand.
 */
export function getHandMemberEffectiveCost(
  game: GameState,
  playerId: string,
  memberCardId: string,
  handCardIds: readonly string[] = getPlayerById(game, playerId)?.hand.cardIds ?? []
): number | null {
  const member = getCardById(game, memberCardId);
  const resources = buildPlayMemberCostResources(game, playerId, memberCardId, handCardIds);
  if (!member || !isMemberCardData(member.data) || !resources) return null;
  return costCalculator.calculateCurrentHandCardCost(member.data, resources).currentCost;
}

/** Returns the energy-payment cost to play one hand member from a fixed hand snapshot. */
export function getHandMemberEffectivePlayCost(
  game: GameState,
  playerId: string,
  memberCardId: string,
  handCardIds: readonly string[] = getPlayerById(game, playerId)?.hand.cardIds ?? []
): number | null {
  const member = getCardById(game, memberCardId);
  const resources = buildPlayMemberCostResources(game, playerId, memberCardId, handCardIds);
  if (!member || !isMemberCardData(member.data) || !resources) return null;
  return costCalculator.calculateModifiedPlayCost(member.data, resources).modifiedCost;
}
