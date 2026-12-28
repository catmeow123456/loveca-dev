import { isLiveCardData, isMemberCardData } from '../../../domain/entities/card.js';
import {
  emitGameEvent,
  getCardById,
  getPlayerById,
  updatePlayer,
  type GameState,
} from '../../../domain/entities/game.js';
import { findMemberSlot } from '../../../domain/entities/player.js';
import {
  addCardToZone,
  addCardsToZone,
  addMemberBelowMember,
  findMemberBelowSlot,
  removeEnergyBelowMember,
  removeMemberBelowMember,
  removeCardFromZone,
} from '../../../domain/entities/zone.js';
import {
  createEnterHandEvent,
  createEnterWaitingRoomEvent,
  type CardEffectCause,
  type EnterWaitingRoomEvent,
} from '../../../domain/events/game-events.js';
import { refreshJudgedContinuousLiveScoreDrafts } from '../../../domain/rules/live-modifiers.js';
import { getCardsBelowSourceMember } from '../../../domain/rules/member-below-queries.js';
import { TriggerCondition, ZoneType } from '../../../shared/types/enums.js';
import { applyPendingRefreshForPlayer } from '../../effects/refresh.js';
import { recordMemberPlacedBelowAndEnqueueTriggers } from './member-below-placement-triggers.js';
import type { EnqueueTriggeredCardEffectsForEnterWaitingRoom } from './enter-waiting-room-triggers.js';

/** A deck-top placement is direct. Only a member creates a member-placement event. */
export function stackMainDeckTopBelowStageMember(
  game: GameState,
  playerId: string,
  hostCardId: string,
  cause?: CardEffectCause
): { readonly gameState: GameState; readonly movedCardId: string } | null {
  const player = getPlayerById(game, playerId);
  const slot = player ? findMemberSlot(player, hostCardId) : null;
  const host = getCardById(game, hostCardId);
  if (!player || slot === null || host?.ownerId !== playerId || !isMemberCardData(host.data))
    return null;

  let state = applyPendingRefreshForPlayer(game, playerId);
  const movedCardId = getPlayerById(state, playerId)?.mainDeck.cardIds[0];
  if (!movedCardId) return null;
  const card = getCardById(state, movedCardId);
  if (card?.ownerId !== playerId || findMemberBelowSlot(player.memberSlots, movedCardId) !== null)
    return null;

  const stacked = updatePlayer(state, playerId, (current) => ({
    ...current,
    mainDeck: removeCardFromZone(current.mainDeck, movedCardId),
    memberSlots: addMemberBelowMember(current.memberSlots, slot, movedCardId),
  }));
  state = refreshJudgedContinuousLiveScoreDrafts(state, stacked);
  if (isMemberCardData(card.data)) {
    state = recordMemberPlacedBelowAndEnqueueTriggers(state, {
      playerId,
      movedCardId,
      hostCardId,
      targetSlot: slot,
      sourceZone: ZoneType.MAIN_DECK,
      cause,
    });
  }
  return { gameState: applyPendingRefreshForPlayer(state, playerId), movedCardId };
}

/** A card below a host is not itself a stage member. Returning it does not trigger a stage departure. */
export function returnMemberBelowToHand(
  game: GameState,
  playerId: string,
  hostCardId: string,
  cardId: string
): GameState | null {
  const player = getPlayerById(game, playerId);
  const slot = player && findMemberSlot(player, hostCardId);
  const card = getCardById(game, cardId);
  if (
    !player ||
    !slot ||
    card?.ownerId !== playerId ||
    !isMemberCardData(card.data) ||
    !player.memberSlots.memberBelow[slot].includes(cardId)
  )
    return null;
  const returned = updatePlayer(game, playerId, (current) => ({
    ...current,
    memberSlots: removeMemberBelowMember(current.memberSlots, slot, cardId),
    hand: addCardToZone(current.hand, cardId),
  }));
  return emitGameEvent(
    refreshJudgedContinuousLiveScoreDrafts(game, returned),
    createEnterHandEvent([cardId], ZoneType.MEMBER_SLOT, playerId, playerId)
  );
}

export function stackWaitingRoomLiveBelowStageMember(
  game: GameState,
  playerId: string,
  hostCardId: string,
  cardId: string
): GameState | null {
  const player = getPlayerById(game, playerId);
  const slot = player ? findMemberSlot(player, hostCardId) : null;
  const host = getCardById(game, hostCardId);
  const card = getCardById(game, cardId);
  if (
    !player ||
    slot === null ||
    host?.ownerId !== playerId ||
    !isMemberCardData(host.data) ||
    card?.ownerId !== playerId ||
    !isLiveCardData(card.data) ||
    findMemberBelowSlot(player.memberSlots, cardId) !== null ||
    !player.waitingRoom.cardIds.includes(cardId)
  ) {
    return null;
  }

  return updatePlayer(game, playerId, (current) => ({
    ...current,
    waitingRoom: removeCardFromZone(current.waitingRoom, cardId),
    memberSlots: addMemberBelowMember(current.memberSlots, slot, cardId),
  }));
}

/** The first ID is the next card drawn from the main deck. */
export function moveLivesBelowStageMemberToDeckTop(
  game: GameState,
  playerId: string,
  hostCardId: string,
  orderedCardIds: readonly string[]
): { readonly gameState: GameState; readonly movedCardIds: readonly string[] } | null {
  const player = getPlayerById(game, playerId);
  const slot = player ? findMemberSlot(player, hostCardId) : null;
  const host = getCardById(game, hostCardId);
  const movedIds = new Set(orderedCardIds);
  if (
    !player ||
    slot === null ||
    host?.ownerId !== playerId ||
    !isMemberCardData(host.data) ||
    orderedCardIds.length === 0 ||
    movedIds.size !== orderedCardIds.length ||
    orderedCardIds.some((cardId) => {
      const card = getCardById(game, cardId);
      return (
        card?.ownerId !== playerId ||
        !isLiveCardData(card.data) ||
        !player.memberSlots.memberBelow?.[slot]?.includes(cardId)
      );
    })
  ) {
    return null;
  }

  return {
    gameState: updatePlayer(game, playerId, (current) => ({
      ...current,
      mainDeck: { ...current.mainDeck, cardIds: [...orderedCardIds, ...current.mainDeck.cardIds] },
      memberSlots: {
        ...current.memberSlots,
        memberBelow: {
          ...current.memberSlots.memberBelow,
          [slot]: current.memberSlots.memberBelow[slot].filter((cardId) => !movedIds.has(cardId)),
        },
      },
    })),
    movedCardIds: orderedCardIds,
  };
}

/** Moves selected physical cards below a host, without moving or making the host leave stage. */
export function moveCardsBelowSourceMemberToWaitingRoomAndEnqueueTriggers(
  game: GameState,
  options: {
    readonly playerId: string;
    readonly sourceCardId: string;
    readonly selectedCardIds: readonly string[];
    readonly cause: CardEffectCause;
  },
  enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom
): {
  readonly gameState: GameState;
  readonly movedCardIds: readonly string[];
  readonly enterWaitingRoomEvent: EnterWaitingRoomEvent | null;
} | null {
  const player = getPlayerById(game, options.playerId);
  const source = getCardById(game, options.sourceCardId);
  const slot = player ? findMemberSlot(player, options.sourceCardId) : null;
  const selected = options.selectedCardIds;
  const below = getCardsBelowSourceMember(game, options.playerId, options.sourceCardId);
  if (
    !player ||
    !source ||
    source.ownerId !== player.id ||
    !isMemberCardData(source.data) ||
    slot === null ||
    new Set(selected).size !== selected.length ||
    selected.some((id) => !below.includes(id) || getCardById(game, id)?.ownerId !== player.id)
  )
    return null;
  if (selected.length === 0) {
    return { gameState: game, movedCardIds: [], enterWaitingRoomEvent: null };
  }

  const movedCardIds = [...selected];
  let state = updatePlayer(game, player.id, (current) => {
    let memberSlots = current.memberSlots;
    for (const cardId of movedCardIds) {
      memberSlots = removeMemberBelowMember(memberSlots, slot, cardId);
      memberSlots = removeEnergyBelowMember(memberSlots, slot, cardId);
    }
    return {
      ...current,
      memberSlots,
      // Rule 10.5's energy replacement belongs to illegal-card rule processing,
      // not to this explicit card-effect movement while the host remains on stage.
      waitingRoom: addCardsToZone(current.waitingRoom, movedCardIds),
    };
  });
  const event = createEnterWaitingRoomEvent(
    movedCardIds,
    ZoneType.MEMBER_SLOT,
    player.id,
    player.id,
    options.cause
  );
  state = emitGameEvent(state, event);
  return {
    gameState: enqueueTriggeredCardEffects(state, [TriggerCondition.ON_ENTER_WAITING_ROOM], {
      enterWaitingRoomEvents: [event],
    }),
    movedCardIds,
    enterWaitingRoomEvent: event,
  };
}
