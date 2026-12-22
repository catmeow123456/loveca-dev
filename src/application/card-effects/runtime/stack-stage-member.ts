import { isMemberCardData } from '../../../domain/entities/card.js';
import {
  emitGameEvent,
  getCardById,
  getPlayerById,
  updatePlayer,
  type GameState,
} from '../../../domain/entities/game.js';
import { findMemberSlot } from '../../../domain/entities/player.js';
import {
  addCardsToZone,
  addMemberBelowMember,
  popMemberBelowMember,
  removeCardFromSlot,
} from '../../../domain/entities/zone.js';
import {
  createEnterWaitingRoomEvent,
  createLeaveStageEvent,
  type CardEffectCause,
} from '../../../domain/events/game-events.js';
import { captureMemberLastKnownInformation } from '../../../domain/rules/member-last-known-information.js';
import { TriggerCondition, ZoneType } from '../../../shared/types/enums.js';
import { returnEnergyBelowMemberToEnergyDeckForPlayer } from '../../effects/energy-below.js';
import { clearPreviousStageMemberInstanceState } from '../../effects/member-state.js';
import type { EnqueueTriggeredCardEffectsForLeaveStage } from './leave-stage-triggers.js';
import { recordMemberPlacedBelowAndEnqueueTriggers } from './member-below-placement-triggers.js';

/** Only the former top member is stacked. Its previous attachments leave normally. */
export function stackStageMemberBelowMember(
  game: GameState,
  movedCardId: string,
  hostCardId: string,
  cause: CardEffectCause,
  enqueue: EnqueueTriggeredCardEffectsForLeaveStage
): GameState | null {
  const { playerId } = cause;
  const player = getPlayerById(game, playerId);
  if (!player || movedCardId === hostCardId) return null;
  for (const id of [movedCardId, hostCardId]) {
    const card = getCardById(game, id);
    if (card?.ownerId !== playerId || !isMemberCardData(card.data)) return null;
  }
  const slot = findMemberSlot(player, movedCardId);
  const targetSlot = findMemberSlot(player, hostCardId);
  const lki = captureMemberLastKnownInformation(game, playerId, movedCardId);
  if (!slot || !targetSlot || !lki) return null;

  const { playerState } = returnEnergyBelowMemberToEnergyDeckForPlayer(player, slot);
  const [slots, below] = popMemberBelowMember(playerState.memberSlots, slot);
  let state = updatePlayer(game, playerId, () => ({
    ...playerState,
    memberSlots: addMemberBelowMember(removeCardFromSlot(slots, slot), targetSlot, movedCardId),
    waitingRoom: addCardsToZone(playerState.waitingRoom, below),
  }));
  const leave = createLeaveStageEvent(
    movedCardId,
    slot,
    ZoneType.MEMBER_SLOT,
    playerId,
    playerId,
    undefined,
    lki
  );
  state = emitGameEvent(state, leave);
  const triggers = [TriggerCondition.ON_LEAVE_STAGE];
  const enterWaitingRoomEvents = [];
  if (below.length) {
    const event = createEnterWaitingRoomEvent(
      below,
      ZoneType.MEMBER_SLOT,
      playerId,
      playerId,
      cause
    );
    state = emitGameEvent(state, event);
    enterWaitingRoomEvents.push(event);
    triggers.push(TriggerCondition.ON_ENTER_WAITING_ROOM);
  }
  state = enqueue(state, triggers, { leaveStageEvents: [leave], enterWaitingRoomEvents });
  state = clearPreviousStageMemberInstanceState(state, playerId, movedCardId);
  return recordMemberPlacedBelowAndEnqueueTriggers(state, {
    playerId,
    movedCardId,
    hostCardId,
    targetSlot,
    sourceZone: ZoneType.MEMBER_SLOT,
    cause,
  });
}
