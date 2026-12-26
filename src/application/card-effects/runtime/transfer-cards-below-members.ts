import { isMemberCardData } from '../../../domain/entities/card.js';
import {
  getCardById,
  getPlayerById,
  updatePlayer,
  type GameState,
} from '../../../domain/entities/game.js';
import { findMemberSlot } from '../../../domain/entities/player.js';
import {
  addEnergyBelowMember,
  addMemberBelowMember,
  removeEnergyBelowMember,
  removeMemberBelowMember,
} from '../../../domain/entities/zone.js';
import type { CardEffectCause } from '../../../domain/events/game-events.js';
import { refreshJudgedContinuousLiveScoreDrafts } from '../../../domain/rules/live-modifiers.js';
import { ZoneType } from '../../../shared/types/enums.js';
import { recordMemberPlacedBelowAndEnqueueTriggers } from './member-below-placement-triggers.js';

/** Apply the whole transfer before observing any member placement. No host leaves the stage. */
export function transferCardsBelowMembers(
  game: GameState,
  cause: CardEffectCause,
  targetMemberCardId: string,
  transfers: readonly { readonly fromMemberCardId: string; readonly cardIds: readonly string[] }[]
): { gameState: GameState; movedCardIds: readonly string[] } | null {
  const { playerId } = cause;
  const player = getPlayerById(game, playerId);
  if (!player) return null;
  const targetSlot = findMemberSlot(player, targetMemberCardId);
  if (targetSlot === null) return null;

  let slots = player.memberSlots;
  const moved = new Set<string>();
  const placedMembers: string[] = [];
  for (const { fromMemberCardId, cardIds } of transfers) {
    const from = findMemberSlot(player, fromMemberCardId);
    if (from === null || from === targetSlot) return null;
    for (const id of cardIds) {
      const card = getCardById(game, id);
      if (!card || card.ownerId !== playerId || moved.has(id)) return null;
      if (slots.energyBelow[from].includes(id)) {
        slots = addEnergyBelowMember(removeEnergyBelowMember(slots, from, id), targetSlot, id);
      } else if (slots.memberBelow[from].includes(id)) {
        slots = addMemberBelowMember(removeMemberBelowMember(slots, from, id), targetSlot, id);
        if (isMemberCardData(card.data)) placedMembers.push(id);
      } else {
        return null;
      }
      moved.add(id);
    }
  }
  if (!moved.size) return { gameState: game, movedCardIds: [] };
  let state = refreshJudgedContinuousLiveScoreDrafts(
    game,
    updatePlayer(game, playerId, (current) => ({ ...current, memberSlots: slots }))
  );
  // Energy that was already below a member did not come from the energy zone.
  for (const movedCardId of placedMembers) {
    state = recordMemberPlacedBelowAndEnqueueTriggers(state, {
      playerId,
      movedCardId,
      hostCardId: targetMemberCardId,
      targetSlot,
      sourceZone: ZoneType.MEMBER_SLOT,
      cause,
    });
  }
  return { gameState: state, movedCardIds: [...moved] };
}
