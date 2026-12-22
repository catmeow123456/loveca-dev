import { isMemberCardData, type CardInstance } from '../entities/card.js';
import type { GameState } from '../entities/game.js';
import { getCardById, getPlayerById } from '../entities/game.js';
import {
  OrientationState,
  SlotPosition,
  TriggerCondition,
  ZoneType,
} from '../../shared/types/enums.js';
import { isMemberStateChangeByOwnCardEffect } from './member-state-change-queries.js';

type CardInstanceSelector = (card: CardInstance) => boolean;

function getCurrentTurnEventEntries(game: GameState) {
  for (let index = game.eventLog.length - 1; index >= 0; index -= 1) {
    const type = game.eventLog[index]?.event.eventType;
    if (type === TriggerCondition.ON_TURN_START || type === TriggerCondition.ON_TURN_END) {
      return game.eventLog.slice(index + 1);
    }
  }
  return game.eventLog;
}

export function countMemberEntriesThisTurn(game: GameState, playerId: string): number {
  return getCurrentTurnEventEntries(game).filter(
    ({ event }) =>
      event.eventType === TriggerCondition.ON_ENTER_STAGE && event.controllerId === playerId
  ).length;
}

/** Current stage rules objects activated this turn by an own matching card effect. */
export function getStageMemberIdsActivatedByOwnCardEffectThisTurn(
  game: GameState,
  playerId: string,
  sourceSelector: CardInstanceSelector
): readonly string[] {
  const activated = new Set<string>();
  for (const { event } of getCurrentTurnEventEntries(game)) {
    if (
      (event.eventType === TriggerCondition.ON_ENTER_STAGE &&
        event.fromZone !== ZoneType.MEMBER_SLOT) ||
      event.eventType === TriggerCondition.ON_LEAVE_STAGE
    ) {
      // Cross-zone movement starts a new rules object even for the same physical card.
      activated.delete(event.cardInstanceId);
    } else if (
      event.eventType === TriggerCondition.ON_MEMBER_STATE_CHANGED &&
      'previousOrientation' in event &&
      event.controllerId === playerId &&
      event.previousOrientation === OrientationState.WAITING &&
      event.nextOrientation === OrientationState.ACTIVE &&
      isMemberStateChangeByOwnCardEffect(game, event, playerId, sourceSelector)
    ) {
      activated.add(event.cardInstanceId);
    }
  }
  const player = getPlayerById(game, playerId);
  return Object.values(player?.memberSlots.slots ?? {}).filter((cardId): cardId is string => {
    if (cardId === null || !activated.has(cardId)) return false;
    const card = getCardById(game, cardId);
    return card?.ownerId === playerId && isMemberCardData(card.data);
  });
}

export function hasMemberEnteredStageThisTurnMatching(
  game: GameState,
  playerId: string,
  selector: CardInstanceSelector
): boolean {
  return getCurrentTurnEventEntries(game).some(({ event }) => {
    if (event.eventType !== TriggerCondition.ON_ENTER_STAGE || event.controllerId !== playerId) {
      return false;
    }
    const card = getCardById(game, event.cardInstanceId);
    return card !== null && isMemberCardData(card.data) && selector(card);
  });
}

export function getMemberEntryOrdinalForEvent(
  game: GameState,
  playerId: string,
  enterStageEventId: string
): number | null {
  let ordinal = 0;
  for (const { event } of getCurrentTurnEventEntries(game)) {
    if (event.eventType !== TriggerCondition.ON_ENTER_STAGE || event.controllerId !== playerId)
      continue;
    ordinal += 1;
    if (event.eventId === enterStageEventId) return ordinal;
  }
  return null;
}

export function hasMemberPositionMovedThisTurn(
  game: GameState,
  playerId: string,
  memberCardId: string
): boolean {
  const player = getPlayerById(game, playerId);
  return player?.positionMovedThisTurn.includes(memberCardId) === true;
}

export function hasMemberMovedToStageThisTurn(
  game: GameState,
  playerId: string,
  memberCardId: string
): boolean {
  const player = getPlayerById(game, playerId);
  return player?.movedToStageThisTurn.includes(memberCardId) === true;
}

/**
 * 规则 9.6.2.1.2.1：不能指定当前存在“本回合从非舞台进入舞台”
 * 成员的成员区。限制跟随成员实例，而不是锁定某个固定槽位。
 */
export function canPlayMemberInStageSlotThisTurn(
  game: GameState,
  playerId: string,
  targetSlot: SlotPosition
): boolean {
  const player = getPlayerById(game, playerId);
  if (!player) {
    return false;
  }
  const occupantId = player.memberSlots.slots[targetSlot];
  return occupantId === null || !player.movedToStageThisTurn.includes(occupantId);
}

export function getPositionMovedStageMemberIdsMatching(
  game: GameState,
  playerId: string,
  selector: CardInstanceSelector
): readonly string[] {
  const player = getPlayerById(game, playerId);
  if (!player) {
    return [];
  }

  return Object.values(player.memberSlots.slots).filter((cardId): cardId is string => {
    if (cardId === null || !player.positionMovedThisTurn.includes(cardId)) {
      return false;
    }
    const card = getCardById(game, cardId);
    return card !== null && selector(card);
  });
}

export function getMovedToStageThisTurnStageMemberIdsMatching(
  game: GameState,
  playerId: string,
  selector: CardInstanceSelector
): readonly string[] {
  const player = getPlayerById(game, playerId);
  if (!player) {
    return [];
  }

  return Object.values(player.memberSlots.slots).filter((cardId): cardId is string => {
    if (cardId === null || !player.movedToStageThisTurn.includes(cardId)) {
      return false;
    }
    const card = getCardById(game, cardId);
    return card !== null && selector(card);
  });
}

export function getMovedToStageOrPositionMovedStageMemberIdsMatching(
  game: GameState,
  playerId: string,
  selector: CardInstanceSelector
): readonly string[] {
  const player = getPlayerById(game, playerId);
  if (!player) {
    return [];
  }

  return Object.values(player.memberSlots.slots).filter((cardId): cardId is string => {
    if (
      cardId === null ||
      (!player.movedToStageThisTurn.includes(cardId) &&
        !player.positionMovedThisTurn.includes(cardId))
    ) {
      return false;
    }
    const card = getCardById(game, cardId);
    return card !== null && selector(card);
  });
}

export function selectNoBladeHeartMemberCardIdsMovedFromLiveZoneToWaitingThisTurn(
  game: GameState,
  playerId: string
): readonly string[] {
  const moved = selectCardIdsMovedFromLiveZoneToWaitingThisTurn(
    game,
    playerId,
    (card) => isMemberCardData(card.data) && (card.data.bladeHearts?.length ?? 0) === 0
  );
  return [...new Set(moved)];
}

/** Counts each LIVE-zone rules object once. Recovery and refresh do not erase past moves. */
export function selectCardIdsMovedFromLiveZoneToWaitingThisTurn(
  game: GameState,
  playerId: string,
  selector: CardInstanceSelector
): readonly string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const { event } of getCurrentTurnEventEntries(game)) {
    if (
      event.eventType === TriggerCondition.ON_ENTER_LIVE_ZONE &&
      event.controllerId === playerId &&
      event.fromZone !== ZoneType.LIVE_ZONE
    ) {
      // 4.1.4: the same instance may enter the LIVE zone again as a new rules object.
      seen.delete(event.cardInstanceId);
    }
    if (
      event.eventType !== TriggerCondition.ON_ENTER_WAITING_ROOM ||
      event.fromZone !== ZoneType.LIVE_ZONE ||
      event.toZone !== ZoneType.WAITING_ROOM ||
      event.controllerId !== playerId
    ) {
      continue;
    }

    const movedCardIds =
      'cardInstanceIds' in event && event.cardInstanceIds
        ? event.cardInstanceIds
        : [event.cardInstanceId];
    for (const cardId of movedCardIds) {
      if (seen.has(cardId)) {
        continue;
      }
      const card = getCardById(game, cardId);
      if (!card || card.ownerId !== playerId || !selector(card)) {
        continue;
      }
      seen.add(cardId);
      result.push(cardId);
    }
  }

  return result;
}
