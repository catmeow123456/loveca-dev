import { isCardAbilitySuppressedByDarkHextech } from '../../domain/hextech/suppression.js';
import { getCardById, type GameState } from '../../domain/entities/game.js';
import type { RemainingHeartPreference } from '../../domain/value-objects/heart.js';
import { TriggerCondition } from '../../shared/types/enums.js';
import {
  CardAbilityCategory,
  CardAbilitySourceZone,
} from '../card-effects/ability-definition-types.js';
import { getCardAbilityDefinitionsForCardCode } from '../card-effects/definitions/lookup.js';
import { groupAliasIs } from './card-selectors.js';
import { hasStageMemberMatching } from './conditions.js';

export function collectRemainingHeartAllocationPreferences(
  game: GameState,
  playerId: string,
  liveCardIds: readonly string[]
): readonly RemainingHeartPreference[] {
  return liveCardIds.flatMap((cardId) => {
    const card = getCardById(game, cardId);
    if (!card) {
      return [];
    }

    return getCardAbilityDefinitionsForCardCode(card.data.cardCode).flatMap((definition) => {
      const preference = definition.remainingHeartAllocationPreference;
      if (
        !preference ||
        !definition.implemented ||
        definition.category !== CardAbilityCategory.LIVE_SUCCESS ||
        definition.sourceZone !== CardAbilitySourceZone.LIVE_CARD ||
        definition.triggerCondition !== TriggerCondition.ON_LIVE_SUCCESS
      ) {
        return [];
      }
      if (
        preference.requiredStageGroupAlias &&
        !hasStageMemberMatching(game, playerId, groupAliasIs(preference.requiredStageGroupAlias))
      ) {
        return [];
      }

      const thresholds = preference.minCounts ?? [preference.minCount];
      return thresholds
        .filter((minCount) => Number.isInteger(minCount) && minCount > 0)
        .map((minCount) => ({ color: preference.color, minCount }));
    });
  });
}

/** Keep a preference bound to the individual LIVE, even for two identical prints. */
export function collectPaidHeartPreferences(game: GameState, liveCardIds: readonly string[]) {
  const preferences = new Map<string, RemainingHeartPreference>();
  for (const cardId of liveCardIds) {
    const card = getCardById(game, cardId);
    if (!card || isCardAbilitySuppressedByDarkHextech(game, cardId)) continue;
    for (const definition of getCardAbilityDefinitionsForCardCode(card.data.cardCode)) {
      if (
        definition.implemented &&
        definition.category === CardAbilityCategory.LIVE_SUCCESS &&
        definition.sourceZone === CardAbilitySourceZone.LIVE_CARD &&
        definition.triggerCondition === TriggerCondition.ON_LIVE_SUCCESS &&
        definition.paidHeartPreference
      ) {
        preferences.set(cardId, definition.paidHeartPreference);
      }
    }
  }
  return preferences;
}
