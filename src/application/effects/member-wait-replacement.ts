import { isLiveCardData, isMemberCardData } from '../../domain/entities/card.js';
import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type GameState,
} from '../../domain/entities/game.js';
import type { MemberStateChangeCause } from '../../domain/events/game-events.js';
import { isCardAbilitySuppressedByDarkHextech } from '../../domain/hextech/suppression.js';
import { getStageMemberLifecycleId } from '../../domain/rules/card-lifecycle.js';
import {
  addHeartLiveModifierForSourceMember,
  isLiveAbilitySuppressed,
} from '../../domain/rules/live-modifiers.js';
import { HeartColor } from '../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../shared/utils/card-code.js';
import { cardBelongsToUnit } from '../../shared/utils/card-identity.js';
import { PL_BP9_022_CONTINUOUS_BIBI_WAIT_REPLACEMENT_ABILITY_ID as REPLACEMENT } from '../card-effects/ability-ids.js';

/** Pin the member even when this effect has no per-turn limit. */
export function canReceiveMemberWaitReplacement(game: GameState, cardId: string): boolean {
  const source = getCardById(game, cardId);
  return !!source && isMemberCardData(source.data) && cardBelongsToUnit(source.data, 'BiBi');
}

/** Called once for the whole batch, after removing protected and already waiting members. */
export function replaceOpponentMemberWait(
  game: GameState,
  targetPlayerId: string,
  targetCardIds: readonly string[],
  cause?: MemberStateChangeCause
): GameState | null {
  if (cause?.kind !== 'CARD_EFFECT' || cause.playerId === targetPlayerId || !targetCardIds.length)
    return null;
  const { playerId, sourceCardId } = cause;
  const player = getPlayerById(game, playerId);
  if (
    !player ||
    !Object.values(player.memberSlots.slots).includes(sourceCardId) ||
    !canReceiveMemberWaitReplacement(game, sourceCardId) ||
    isCardAbilitySuppressedByDarkHextech(game, sourceCardId) ||
    isLiveAbilitySuppressed(game, sourceCardId, REPLACEMENT)
  )
    return null;

  const effect = getCardActiveEffect(game);
  if (
    effect?.sourceCardId === sourceCardId &&
    effect.sourceLifecycleId &&
    effect.sourceLifecycleId !== getStageMemberLifecycleId(game, sourceCardId)
  )
    return null;

  // Once replaced, there is no remaining wait for a second granted copy to replace.
  const grantingLiveCardId = player.successZone.cardIds.find((cardId) => {
    const card = getCardById(game, cardId);
    return (
      card?.ownerId === playerId &&
      isLiveCardData(card.data) &&
      cardCodeMatchesBase(card.data.cardCode, 'PL!-bp9-022') &&
      !isLiveAbilitySuppressed(game, cardId, REPLACEMENT)
    );
  });
  if (!grantingLiveCardId) return null;
  const granted = addHeartLiveModifierForSourceMember(game, {
    playerId,
    sourceCardId,
    abilityId: REPLACEMENT,
    hearts: [{ color: HeartColor.PURPLE, count: 2 }],
  });
  return granted
    ? addAction(granted.gameState, 'RESOLVE_ABILITY', playerId, {
        abilityId: REPLACEMENT,
        sourceCardId,
        grantingLiveCardId,
        replacedAbilityId: cause.abilityId,
        pendingAbilityId: cause.pendingAbilityId,
        step: 'REPLACE_OPPONENT_WAIT_WITH_PURPLE_HEARTS',
        targetPlayerId,
        replacedTargetCardIds: targetCardIds,
        hearts: granted.modifier.hearts,
      })
    : null;
}
