import { isLiveCardData } from '../entities/card.js';
import { getCardById, getPlayerById, type GameState } from '../entities/game.js';
import { HeartColor } from '../../shared/types/enums.js';
import { cardBelongsToGroup } from '../../shared/utils/card-identity.js';
import { collectLiveModifiers, getEffectiveLiveRequirement } from './live-modifiers.js';

/** Only current LIVE cards contribute. Member hearts and the success zone are excluded. */
export function sumOwnLiveZoneRequiredHearts(
  game: GameState,
  playerId: string,
  colors: readonly HeartColor[]
): number {
  const player = getPlayerById(game, playerId);
  if (!player?.liveZone.cardIds.length) return 0;
  const modifiers = collectLiveModifiers(game);
  let total = 0;
  for (const id of player.liveZone.cardIds) {
    const card = getCardById(game, id);
    if (!card || card.ownerId !== playerId || !isLiveCardData(card.data)) continue;
    const { colorRequirements } = getEffectiveLiveRequirement(
      game,
      id,
      card.data.requirements,
      modifiers
    );
    for (const color of colors) total += colorRequirements.get(color) ?? 0;
  }
  return total;
}

export interface ExactEffectiveRequiredHeartLiveQuery {
  readonly group: string;
  readonly heartColor: HeartColor;
  readonly exactCount: number;
}

export function findOwnSuccessOrCurrentLiveCardsWithExactEffectiveRequiredHeartCount(
  game: GameState,
  playerId: string,
  query: ExactEffectiveRequiredHeartLiveQuery
): readonly string[] {
  const player = getPlayerById(game, playerId);
  if (!player || !Number.isInteger(query.exactCount) || query.exactCount < 0) {
    return [];
  }

  const liveModifiers = collectLiveModifiers(game);
  return [...new Set([...player.successZone.cardIds, ...player.liveZone.cardIds])].filter(
    (liveCardId) => {
      const card = getCardById(game, liveCardId);
      if (
        !card ||
        card.ownerId !== playerId ||
        !isLiveCardData(card.data) ||
        !cardBelongsToGroup(card.data, query.group)
      ) {
        return false;
      }

      const effectiveRequirement = getEffectiveLiveRequirement(
        game,
        liveCardId,
        card.data.requirements,
        liveModifiers
      );
      return (
        (effectiveRequirement.colorRequirements.get(query.heartColor) ?? 0) === query.exactCount
      );
    }
  );
}

export function hasOwnSuccessOrCurrentLiveCardWithExactEffectiveRequiredHeartCount(
  game: GameState,
  playerId: string,
  query: ExactEffectiveRequiredHeartLiveQuery
): boolean {
  return (
    findOwnSuccessOrCurrentLiveCardsWithExactEffectiveRequiredHeartCount(game, playerId, query)
      .length > 0
  );
}
