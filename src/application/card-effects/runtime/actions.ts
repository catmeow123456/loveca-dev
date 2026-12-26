import { isLiveCardData, isMemberCardData, type HeartIcon } from '../../../domain/entities/card.js';
import {
  emitGameEvent,
  getCardById,
  getPlayerById,
  updateLiveResolution,
  updatePlayer,
  type GameState,
  type LiveModifierState,
} from '../../../domain/entities/game.js';
import {
  createEnterHandEvent,
  createEnterLiveZoneEvent,
  createEnterWaitingRoomEvent,
  createWaitingRoomCardsMovedToMainDeckEvent,
  type CardEffectCause,
  type EnterHandEvent,
  type EnterLiveZoneEvent,
  type EnterWaitingRoomEvent,
  type WaitingRoomCardsMovedToMainDeckEvent,
} from '../../../domain/events/game-events.js';
import {
  addBladeLiveModifierForPlayer as addBladeLiveModifierForPlayerRule,
  addBladeLiveModifierForSourceMember as addBladeLiveModifierForSourceMemberRule,
  addBladeLiveModifierForTargetMember as addBladeLiveModifierForTargetMemberRule,
  collectLiveModifiers,
  getPlayerLiveScoreModifier,
  removeLiveCardBoundLiveModifiers,
} from '../../../domain/rules/live-modifiers.js';
import { CardType, FaceState, OrientationState, ZoneType } from '../../../shared/types/enums.js';
import { paySelectedDiscardHandCost } from '../../effects/effect-costs.js';
import { drawCardsFromMainDeckToHand, type DrawCardsResult } from '../../effects/draw.js';
import { shuffleZone } from '../../../domain/entities/zone.js';
import { setEnergyOrientation, type EnergyOrientationChange } from '../../effects/energy.js';
import { resolveEnergySelectionForOperation } from '../../effects/energy-selection.js';
import {
  addCardToZone,
  addCardToStatefulZone,
  addMemberBelowMember,
  removeCardFromZone,
  removeCardFromStatefulZone,
} from '../../../domain/entities/zone.js';
import { recordMemberPlacedBelowAndEnqueueTriggers } from './member-below-placement-triggers.js';
import { openCheckTimingContext } from './check-timing-scheduler.js';
import type { SlotPosition } from '../../../shared/types/enums.js';

export interface DrawCardsForEachPlayerResult {
  readonly gameState: GameState;
  readonly drawnCardIdsByPlayer: Readonly<Record<string, readonly string[]>>;
}

export interface DiscardHandCardsToWaitingRoomOptions {
  readonly count: number;
  readonly candidateCardIds?: readonly string[];
}

export interface DiscardOneHandCardToWaitingRoomOptions {
  readonly candidateCardIds?: readonly string[];
}

export interface DiscardHandCardsToWaitingRoomResult {
  readonly gameState: GameState;
  readonly discardedCardIds: readonly string[];
  readonly enterWaitingRoomEvent?: EnterWaitingRoomEvent;
}

export type RecoverCardsFromWaitingRoomToHandOptions =
  | {
      readonly candidateCardIds: readonly string[];
      readonly exactCount: number;
      readonly minCount?: never;
      readonly maxCount?: never;
    }
  | {
      readonly candidateCardIds: readonly string[];
      readonly exactCount?: never;
      readonly minCount: number;
      readonly maxCount: number;
    };

export interface RecoverCardsFromWaitingRoomToHandResult {
  readonly gameState: GameState;
  readonly movedCardIds: readonly string[];
  readonly selectedCardIds: readonly string[];
  readonly remainingCandidateIds: readonly string[];
  readonly enterHandEvents: readonly EnterHandEvent[];
}

export interface PlaceHandLiveCardInLiveZoneOptions {
  readonly candidateCardIds: readonly string[];
  readonly face: FaceState;
}

export interface PlaceHandLiveCardInLiveZoneResult {
  readonly gameState: GameState;
  readonly movedCardId: string;
  readonly remainingCandidateIds: readonly string[];
  readonly enterLiveZoneEvent: EnterLiveZoneEvent;
}

export interface PlaceWaitingRoomLiveCardInLiveZoneOptions {
  readonly candidateCardIds: readonly string[];
  readonly face: FaceState;
}

export interface PlaceWaitingRoomLiveCardInLiveZoneResult {
  readonly gameState: GameState;
  readonly movedCardId: string;
  readonly remainingCandidateIds: readonly string[];
  readonly enterLiveZoneEvent: EnterLiveZoneEvent;
}

export interface ReturnLiveZoneCardToHandForPlayerResult {
  readonly gameState: GameState;
  readonly movedCardId: string;
  readonly enterHandEvent: EnterHandEvent;
}

export interface ActivateWaitingEnergyCardsForPlayerResult {
  readonly gameState: GameState;
  readonly activatedEnergyCardIds: readonly string[];
  readonly previousOrientations: readonly EnergyOrientationChange[];
  readonly nextOrientation: OrientationState;
}

export interface ClearRemainingHeartsForPlayerResult {
  readonly gameState: GameState;
  readonly lostHearts: readonly HeartIcon[];
  readonly lostTotalCount: number;
}

export interface AddBladeLiveModifierForSourceMemberOptions {
  readonly playerId: string;
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly amount: number;
}

export interface AddBladeLiveModifierForSourceMemberResult {
  readonly gameState: GameState;
  readonly modifier: Extract<LiveModifierState, { readonly kind: 'BLADE' }>;
  readonly bladeBonus: number;
}

export interface AddBladeLiveModifierForTargetMemberOptions {
  readonly playerId: string;
  readonly sourceCardId: string;
  readonly targetMemberCardId: string;
  readonly abilityId: string;
  readonly amount: number;
}

export type AddBladeLiveModifierForTargetMemberResult = AddBladeLiveModifierForSourceMemberResult;

export interface AddBladeLiveModifiersForTargetMembersOptions {
  readonly targets: readonly {
    readonly playerId: string;
    readonly targetMemberCardId: string;
  }[];
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly amount: number;
}

export interface AddBladeLiveModifiersForTargetMembersResult {
  readonly gameState: GameState;
  readonly targetMemberCardIds: readonly string[];
  readonly bladeBonusPerMember: number;
}

export interface AddBladeLiveModifierForPlayerOptions {
  readonly playerId: string;
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly amount: number;
}

export type AddBladeLiveModifierForPlayerResult = AddBladeLiveModifierForSourceMemberResult;

export interface ShuffleWaitingRoomCardsToDeckBottomForPlayerResult {
  readonly gameState: GameState;
  readonly movedCardIds: readonly string[];
  readonly originalCardIds: readonly string[];
  readonly waitingRoomCardsMovedToMainDeckEvent?: WaitingRoomCardsMovedToMainDeckEvent;
}

export interface ShuffleHandCardsToDeckBottomForPlayerResult {
  readonly gameState: GameState;
  readonly movedCardIds: readonly string[];
  readonly originalCardIds: readonly string[];
}

export interface MoveWaitingRoomCardsToDeckBottomForPlayerOptions {
  readonly candidateCardIds: readonly string[];
  readonly minCount: number;
  readonly maxCount: number;
  readonly cause: CardEffectCause;
}

export interface MoveWaitingRoomCardsToDeckBottomForPlayerResult {
  readonly gameState: GameState;
  readonly movedCardIds: readonly string[];
  readonly selectedCardIds: readonly string[];
  readonly remainingCandidateIds: readonly string[];
  readonly waitingRoomCardsMovedToMainDeckEvent?: WaitingRoomCardsMovedToMainDeckEvent;
}

export interface MoveWaitingRoomCardsToDeckTopForPlayerOptions {
  readonly candidateCardIds: readonly string[];
  readonly minCount: number;
  readonly maxCount: number;
  readonly cause: CardEffectCause;
}

export interface MoveWaitingRoomCardsToDeckTopForPlayerResult {
  readonly gameState: GameState;
  readonly movedCardIds: readonly string[];
  readonly selectedCardIds: readonly string[];
  readonly remainingCandidateIds: readonly string[];
  readonly waitingRoomCardsMovedToMainDeckEvent?: WaitingRoomCardsMovedToMainDeckEvent;
}

export interface MoveWaitingRoomCardToDeckPositionForPlayerOptions {
  readonly candidateCardIds: readonly string[];
  readonly positionFromTop: number;
  readonly cause: CardEffectCause;
}

export interface MoveWaitingRoomCardToDeckPositionForPlayerResult {
  readonly gameState: GameState;
  readonly movedCardId: string;
  readonly insertIndex: number;
  readonly positionFromTop: number;
  readonly remainingCandidateIds: readonly string[];
  readonly waitingRoomCardsMovedToMainDeckEvent: WaitingRoomCardsMovedToMainDeckEvent;
}

export interface MoveHandCardToDeckTopForPlayerOptions {
  readonly candidateCardIds: readonly string[];
}

export interface MoveHandCardToDeckTopForPlayerResult {
  readonly gameState: GameState;
  readonly movedCardId: string;
  readonly remainingCandidateIds: readonly string[];
}

export interface MoveHandCardToDeckBottomForPlayerOptions {
  readonly candidateCardIds: readonly string[];
}

export interface MoveHandCardToDeckBottomForPlayerResult {
  readonly gameState: GameState;
  readonly movedCardId: string;
  readonly remainingCandidateIds: readonly string[];
}

export interface MoveHandCardsToDeckTopForPlayerOptions {
  readonly candidateCardIds: readonly string[];
  readonly exactCount: number;
}

export interface MoveHandCardsToDeckTopForPlayerResult {
  readonly gameState: GameState;
  readonly movedCardIds: readonly string[];
  readonly selectedCardIds: readonly string[];
  readonly remainingCandidateIds: readonly string[];
}

export interface StackMemberCardBelowStageMemberOptions {
  readonly playerId: string;
  readonly cause?: CardEffectCause;
  readonly sourceZone: ZoneType.HAND | ZoneType.WAITING_ROOM;
  readonly movedCardId: string;
  readonly hostCardId: string;
  readonly targetSlot: SlotPosition;
}

export interface StackMemberCardBelowStageMemberResult {
  readonly gameState: GameState;
  readonly movedCardId: string;
  readonly sourceZone: ZoneType.HAND | ZoneType.WAITING_ROOM;
  readonly hostCardId: string;
  readonly targetSlot: SlotPosition;
}

export function drawCardsForPlayer(
  game: GameState,
  playerId: string,
  count: number
): DrawCardsResult | null {
  return drawCardsFromMainDeckToHand(game, playerId, count);
}

export function moveHandCardToDeckBottomForPlayer(
  game: GameState,
  playerId: string,
  selectedCardId: string,
  options: MoveHandCardToDeckBottomForPlayerOptions
): MoveHandCardToDeckBottomForPlayerResult | null {
  if (!options.candidateCardIds.includes(selectedCardId)) {
    return null;
  }

  const player = getPlayerById(game, playerId);
  if (!player || !player.hand.cardIds.includes(selectedCardId)) {
    return null;
  }

  return {
    gameState: updatePlayer(game, playerId, (currentPlayer) => ({
      ...currentPlayer,
      hand: removeCardFromZone(currentPlayer.hand, selectedCardId),
      mainDeck: {
        ...currentPlayer.mainDeck,
        cardIds: [...currentPlayer.mainDeck.cardIds, selectedCardId],
      },
    })),
    movedCardId: selectedCardId,
    remainingCandidateIds: options.candidateCardIds.filter((cardId) => cardId !== selectedCardId),
  };
}

export function drawCardsForEachPlayer(
  game: GameState,
  playerIds: readonly string[],
  count: number
): DrawCardsForEachPlayerResult | null {
  let state = game;
  const drawnCardIdsByPlayer: Record<string, readonly string[]> = {};

  for (const playerId of playerIds) {
    const drawResult = drawCardsForPlayer(state, playerId, count);
    if (!drawResult) {
      return null;
    }
    state = drawResult.gameState;
    drawnCardIdsByPlayer[playerId] = drawResult.drawnCardIds;
  }

  return {
    gameState: state,
    drawnCardIdsByPlayer,
  };
}

export function clearRemainingHeartsForPlayer(
  game: GameState,
  playerId: string
): ClearRemainingHeartsForPlayerResult {
  const lostHearts = game.liveResolution.playerRemainingHearts.get(playerId) ?? [];
  const playerRemainingHearts = new Map(game.liveResolution.playerRemainingHearts);
  playerRemainingHearts.set(playerId, []);
  let state = updateLiveResolution(game, (liveResolution) => ({
    ...liveResolution,
    playerRemainingHearts,
  }));
  const lostTotalCount = lostHearts.reduce((total, heart) => total + heart.count, 0);
  if (lostTotalCount > 0) {
    // Continuous SCORE may depend on either player's current surplus. Adjust only
    // already-judged successful players, preserving other rewards/manual drafts.
    const judgedPlayers = game.players.filter((player) =>
      game.liveResolution.playerScores.has(player.id) &&
      [...game.liveResolution.liveResults].some(([cardId, success]) => {
        const card = getCardById(game, cardId);
        return success && card?.ownerId === player.id && isLiveCardData(card.data);
      })
    );
    if (judgedPlayers.length > 0) {
      const beforeModifiers = collectLiveModifiers(game);
      const afterModifiers = collectLiveModifiers(state);
      const playerScores = new Map(state.liveResolution.playerScores);
      for (const player of judgedPlayers) {
        const delta = getPlayerLiveScoreModifier(state.liveResolution, player.id, afterModifiers) -
          getPlayerLiveScoreModifier(game.liveResolution, player.id, beforeModifiers);
        if (delta !== 0) playerScores.set(player.id, Math.max(0, playerScores.get(player.id)! + delta));
      }
      state = updateLiveResolution(state, (liveResolution) => ({ ...liveResolution, playerScores }));
    }
  }

  return {
    gameState: state,
    lostHearts,
    lostTotalCount,
  };
}

// Raw action helper: only moves hand cards to waiting room and records EnterWaitingRoomEvent.
// Workflows must use discardHandCardsToWaitingRoomAndEnqueueTriggers; bare low-level calls need a comment explaining why trigger enqueue is skipped.
export function discardHandCardsToWaitingRoomForPlayer(
  game: GameState,
  playerId: string,
  selectedCardIds: readonly string[],
  options: DiscardHandCardsToWaitingRoomOptions
): DiscardHandCardsToWaitingRoomResult | null {
  const exactCount = Math.floor(options.count);
  if (exactCount < 0) {
    return null;
  }

  const uniqueSelectedCardIds = [...new Set(selectedCardIds)];
  const candidateCardIds = options.candidateCardIds;
  if (
    selectedCardIds.length !== exactCount ||
    uniqueSelectedCardIds.length !== selectedCardIds.length ||
    (candidateCardIds && uniqueSelectedCardIds.some((cardId) => !candidateCardIds.includes(cardId)))
  ) {
    return null;
  }

  if (exactCount === 0) {
    return {
      gameState: game,
      discardedCardIds: [],
    };
  }

  const discardResult = paySelectedDiscardHandCost(game, playerId, uniqueSelectedCardIds);
  if (!discardResult) {
    return null;
  }
  const enterWaitingRoomEvent = createEnterWaitingRoomEvent(
    discardResult.discardedHandCardIds,
    ZoneType.HAND,
    playerId,
    playerId
  );

  return {
    gameState: emitGameEvent(discardResult.gameState, enterWaitingRoomEvent),
    discardedCardIds: discardResult.discardedHandCardIds,
    enterWaitingRoomEvent,
  };
}

// Raw action helper: single-card convenience path, still only records EnterWaitingRoomEvent.
// Workflows must use discardOneHandCardToWaitingRoomAndEnqueueTriggers; bare low-level calls need a comment explaining why trigger enqueue is skipped.
export function discardOneHandCardToWaitingRoomForPlayer(
  game: GameState,
  playerId: string,
  selectedCardId: string,
  options: DiscardOneHandCardToWaitingRoomOptions = {}
): DiscardHandCardsToWaitingRoomResult | null {
  return discardHandCardsToWaitingRoomForPlayer(game, playerId, [selectedCardId], {
    count: 1,
    candidateCardIds: options.candidateCardIds,
  });
}

export function recoverCardsFromWaitingRoomToHandForPlayer(
  game: GameState,
  playerId: string,
  selectedCardIds: readonly string[],
  options: RecoverCardsFromWaitingRoomToHandOptions
): RecoverCardsFromWaitingRoomToHandResult | null {
  const hasExactCount = options.exactCount !== undefined;
  const hasRangeCount = options.minCount !== undefined || options.maxCount !== undefined;
  if (hasExactCount === hasRangeCount) {
    return null;
  }

  const minCount = hasExactCount ? options.exactCount : options.minCount;
  const maxCount = hasExactCount ? options.exactCount : options.maxCount;
  if (
    !Number.isInteger(minCount) ||
    !Number.isInteger(maxCount) ||
    minCount < 0 ||
    maxCount < minCount
  ) {
    return null;
  }

  const uniqueSelectedCardIds = [...new Set(selectedCardIds)];
  if (
    uniqueSelectedCardIds.length !== selectedCardIds.length ||
    selectedCardIds.length < minCount ||
    selectedCardIds.length > maxCount ||
    selectedCardIds.some((cardId) => !options.candidateCardIds.includes(cardId))
  ) {
    return null;
  }

  const player = getPlayerById(game, playerId);
  if (!player || selectedCardIds.some((cardId) => !player.waitingRoom.cardIds.includes(cardId))) {
    return null;
  }

  const remainingCandidateIds = options.candidateCardIds.filter(
    (cardId) => !selectedCardIds.includes(cardId)
  );
  if (selectedCardIds.length === 0) {
    return {
      gameState: game,
      movedCardIds: [],
      selectedCardIds,
      remainingCandidateIds,
      enterHandEvents: [],
    };
  }

  const gameStateBeforeEvent = updatePlayer(game, playerId, (currentPlayer) => ({
    ...currentPlayer,
    waitingRoom: {
      ...currentPlayer.waitingRoom,
      cardIds: currentPlayer.waitingRoom.cardIds.filter(
        (cardId) => !selectedCardIds.includes(cardId)
      ),
    },
    hand: {
      ...currentPlayer.hand,
      cardIds: [...currentPlayer.hand.cardIds, ...selectedCardIds],
    },
  }));
  const enterHandEvents = selectedCardIds.map((cardId) =>
    createEnterHandEvent([cardId], ZoneType.WAITING_ROOM, playerId, playerId)
  );
  const gameState = enterHandEvents.reduce(
    (state, event) => emitGameEvent(state, event),
    gameStateBeforeEvent
  );

  return {
    gameState,
    movedCardIds: selectedCardIds,
    selectedCardIds,
    remainingCandidateIds,
    enterHandEvents,
  };
}

export function returnLiveZoneCardToHandForPlayer(
  game: GameState,
  playerId: string,
  cardId: string
): ReturnLiveZoneCardToHandForPlayerResult | null {
  const player = getPlayerById(game, playerId);
  const card = getCardById(game, cardId);
  if (
    !player ||
    !card ||
    card.ownerId !== playerId ||
    !isLiveCardData(card.data) ||
    !player.liveZone.cardIds.includes(cardId)
  ) {
    return null;
  }

  const enterHandEvent = createEnterHandEvent([cardId], ZoneType.LIVE_ZONE, playerId, playerId);
  const moved = updatePlayer(
    removeLiveCardBoundLiveModifiers(game, [cardId]),
    playerId,
    (currentPlayer) => ({
      ...currentPlayer,
      liveZone: removeCardFromStatefulZone(currentPlayer.liveZone, cardId),
      hand: addCardToZone(currentPlayer.hand, cardId),
    })
  );

  return {
    gameState: emitGameEvent(moved, enterHandEvent),
    movedCardId: cardId,
    enterHandEvent,
  };
}

export function placeHandLiveCardInLiveZoneForPlayer(
  game: GameState,
  playerId: string,
  selectedCardId: string,
  options: PlaceHandLiveCardInLiveZoneOptions
): PlaceHandLiveCardInLiveZoneResult | null {
  return placeOwnedCardInLiveZoneForPlayer(
    game,
    playerId,
    selectedCardId,
    ZoneType.HAND,
    options
  );
}

export function placeWaitingRoomLiveCardInLiveZoneForPlayer(
  game: GameState,
  playerId: string,
  selectedCardId: string,
  options: PlaceWaitingRoomLiveCardInLiveZoneOptions
): PlaceWaitingRoomLiveCardInLiveZoneResult | null {
  return placeOwnedCardInLiveZoneForPlayer(
    game,
    playerId,
    selectedCardId,
    ZoneType.WAITING_ROOM,
    options
  );
}

/** A face-up member is cleared by 10.5 at the next check timing, after this ability. */
export function placeFaceUpCardInLiveZoneForPlayer(
  game: GameState,
  playerId: string,
  selectedCardId: string,
  sourceZone: ZoneType.HAND | ZoneType.WAITING_ROOM,
  candidateCardIds: readonly string[]
): PlaceHandLiveCardInLiveZoneResult | null {
  const placed = placeOwnedCardInLiveZoneForPlayer(
    game,
    playerId,
    selectedCardId,
    sourceZone,
    { candidateCardIds, face: FaceState.FACE_UP },
    [CardType.MEMBER, CardType.LIVE]
  );
  // An activated ability can finish without any pending abilities to open a check timing.
  return placed && { ...placed, gameState: openCheckTimingContext(placed.gameState) };
}

function placeOwnedCardInLiveZoneForPlayer(
  game: GameState,
  playerId: string,
  selectedCardId: string,
  sourceZone: ZoneType.HAND | ZoneType.WAITING_ROOM,
  options: PlaceHandLiveCardInLiveZoneOptions | PlaceWaitingRoomLiveCardInLiveZoneOptions,
  allowedTypes: readonly CardType[] = [CardType.LIVE]
): PlaceHandLiveCardInLiveZoneResult | PlaceWaitingRoomLiveCardInLiveZoneResult | null {
  if (!options.candidateCardIds.includes(selectedCardId)) {
    return null;
  }

  const player = getPlayerById(game, playerId);
  const card = getCardById(game, selectedCardId);
  const sourceCardIds =
    sourceZone === ZoneType.HAND ? player?.hand.cardIds : player?.waitingRoom.cardIds;
  if (
    !player ||
    !card ||
    card.ownerId !== playerId ||
    !allowedTypes.includes(card.data.cardType) ||
    sourceCardIds?.includes(selectedCardId) !== true
  ) {
    return null;
  }

  const remainingCandidateIds = options.candidateCardIds.filter(
    (cardId) => cardId !== selectedCardId
  );
  const gameStateBeforeEvent = updatePlayer(
    removeLiveCardBoundLiveModifiers(game, [selectedCardId]),
    playerId,
    (currentPlayer) => ({
      ...currentPlayer,
      ...(sourceZone === ZoneType.HAND
        ? { hand: removeCardFromZone(currentPlayer.hand, selectedCardId) }
        : { waitingRoom: removeCardFromZone(currentPlayer.waitingRoom, selectedCardId) }),
      liveZone: addCardToStatefulZone(currentPlayer.liveZone, selectedCardId, {
        orientation: OrientationState.ACTIVE,
        face: options.face,
      }),
    })
  );
  const enterLiveZoneEvent = createEnterLiveZoneEvent(
    selectedCardId,
    sourceZone,
    playerId,
    playerId,
    options.face
  );

  return {
    gameState: emitGameEvent(gameStateBeforeEvent, enterLiveZoneEvent),
    movedCardId: selectedCardId,
    remainingCandidateIds,
    enterLiveZoneEvent,
  };
}

export function activateWaitingEnergyCardsForPlayer(
  game: GameState,
  playerId: string,
  count: number
): ActivateWaitingEnergyCardsForPlayerResult | null {
  if (!Number.isInteger(count) || count < 0) {
    return null;
  }

  if (count === 0) {
    const player = getPlayerById(game, playerId);
    return player
      ? {
          gameState: game,
          activatedEnergyCardIds: [],
          previousOrientations: [],
          nextOrientation: OrientationState.ACTIVE,
        }
      : null;
  }

  const selection = resolveEnergySelectionForOperation(
    game,
    playerId,
    'ACTIVATE_WAITING_ENERGY',
    count
  );
  if (!selection) return null;
  const orientationResult = setEnergyOrientation(
    selection.gameState,
    playerId,
    selection.selectedEnergyCardIds,
    OrientationState.ACTIVE
  );
  if (!orientationResult || orientationResult.updatedEnergyCardIds.length !== count) {
    return null;
  }

  return {
    gameState: orientationResult.gameState,
    activatedEnergyCardIds: orientationResult.updatedEnergyCardIds,
    previousOrientations: orientationResult.previousOrientations,
    nextOrientation: orientationResult.nextOrientation,
  };
}

export function addBladeLiveModifierForSourceMember(
  game: GameState,
  options: AddBladeLiveModifierForSourceMemberOptions
): AddBladeLiveModifierForSourceMemberResult | null {
  return addBladeLiveModifierForSourceMemberRule(game, {
    playerId: options.playerId,
    sourceCardId: options.sourceCardId,
    abilityId: options.abilityId,
    countDelta: options.amount,
  });
}

export function addBladeLiveModifierForTargetMember(
  game: GameState,
  options: AddBladeLiveModifierForTargetMemberOptions
): AddBladeLiveModifierForTargetMemberResult | null {
  return addBladeLiveModifierForTargetMemberRule(game, {
    playerId: options.playerId,
    sourceCardId: options.sourceCardId,
    targetMemberCardId: options.targetMemberCardId,
    abilityId: options.abilityId,
    countDelta: options.amount,
  });
}

export function addBladeLiveModifiersForTargetMembers(
  game: GameState,
  options: AddBladeLiveModifiersForTargetMembersOptions
): AddBladeLiveModifiersForTargetMembersResult | null {
  if (!Number.isInteger(options.amount) || options.amount <= 0) {
    return null;
  }
  const targetKeys = options.targets.map(
    ({ playerId, targetMemberCardId }) => `${playerId}\u0000${targetMemberCardId}`
  );
  if (new Set(targetKeys).size !== targetKeys.length) {
    return null;
  }

  let state = game;
  for (const target of options.targets) {
    const result = addBladeLiveModifierForTargetMember(state, {
      playerId: target.playerId,
      targetMemberCardId: target.targetMemberCardId,
      sourceCardId: options.sourceCardId,
      abilityId: options.abilityId,
      amount: options.amount,
    });
    if (!result) {
      return null;
    }
    state = result.gameState;
  }

  return {
    gameState: state,
    targetMemberCardIds: options.targets.map(({ targetMemberCardId }) => targetMemberCardId),
    bladeBonusPerMember: options.amount,
  };
}

export function addBladeLiveModifierForPlayer(
  game: GameState,
  options: AddBladeLiveModifierForPlayerOptions
): AddBladeLiveModifierForPlayerResult | null {
  return addBladeLiveModifierForPlayerRule(game, {
    playerId: options.playerId,
    sourceCardId: options.sourceCardId,
    abilityId: options.abilityId,
    countDelta: options.amount,
  });
}

export function shuffleHandCardsToDeckBottomForPlayer(
  game: GameState,
  playerId: string,
  cardIds: readonly string[]
): ShuffleHandCardsToDeckBottomForPlayerResult | null {
  const player = getPlayerById(game, playerId);
  const uniqueCardIds = new Set(cardIds);
  if (!player || uniqueCardIds.size !== cardIds.length) {
    return null;
  }

  if (cardIds.some((cardId) => !player.hand.cardIds.includes(cardId))) {
    return null;
  }

  if (cardIds.length === 0) {
    return {
      gameState: game,
      movedCardIds: [],
      originalCardIds: [],
    };
  }

  const shuffledCardIds = shuffleZone({
    ...player.hand,
    cardIds: [...cardIds],
  }).cardIds;
  const selectedCardIdSet = new Set(cardIds);
  const gameState = updatePlayer(game, playerId, (currentPlayer) => ({
    ...currentPlayer,
    hand: {
      ...currentPlayer.hand,
      cardIds: currentPlayer.hand.cardIds.filter((cardId) => !selectedCardIdSet.has(cardId)),
    },
    mainDeck: {
      ...currentPlayer.mainDeck,
      cardIds: [...currentPlayer.mainDeck.cardIds, ...shuffledCardIds],
    },
  }));

  return {
    gameState,
    movedCardIds: shuffledCardIds,
    originalCardIds: cardIds,
  };
}

export function shuffleWaitingRoomCardsToDeckBottomForPlayer(
  game: GameState,
  playerId: string,
  cardIds: readonly string[],
  cause: CardEffectCause
): ShuffleWaitingRoomCardsToDeckBottomForPlayerResult | null {
  const player = getPlayerById(game, playerId);
  const uniqueCardIds = new Set(cardIds);
  if (!player || uniqueCardIds.size !== cardIds.length) {
    return null;
  }

  if (cardIds.some((cardId) => !player.waitingRoom.cardIds.includes(cardId))) {
    return null;
  }

  if (cardIds.length === 0) {
    return {
      gameState: game,
      movedCardIds: [],
      originalCardIds: [],
    };
  }

  const shuffledCardIds = shuffleZone({
    ...player.waitingRoom,
    cardIds: [...cardIds],
  }).cardIds;
  const selectedCardIdSet = new Set(cardIds);
  const gameState = updatePlayer(game, playerId, (currentPlayer) => ({
    ...currentPlayer,
    waitingRoom: {
      ...currentPlayer.waitingRoom,
      cardIds: currentPlayer.waitingRoom.cardIds.filter((cardId) => !selectedCardIdSet.has(cardId)),
    },
    mainDeck: {
      ...currentPlayer.mainDeck,
      cardIds: [...currentPlayer.mainDeck.cardIds, ...shuffledCardIds],
    },
  }));
  const waitingRoomCardsMovedToMainDeckEvent = createWaitingRoomCardsMovedToMainDeckEvent(
    playerId,
    cause.playerId,
    shuffledCardIds,
    { kind: 'SHUFFLED_BOTTOM' },
    cause
  );

  return {
    gameState: emitGameEvent(gameState, waitingRoomCardsMovedToMainDeckEvent),
    movedCardIds: shuffledCardIds,
    originalCardIds: cardIds,
    waitingRoomCardsMovedToMainDeckEvent,
  };
}

export function moveWaitingRoomCardsToDeckBottomForPlayer(
  game: GameState,
  playerId: string,
  selectedCardIds: readonly string[],
  options: MoveWaitingRoomCardsToDeckBottomForPlayerOptions
): MoveWaitingRoomCardsToDeckBottomForPlayerResult | null {
  const player = getPlayerById(game, playerId);
  const minCount = Math.floor(options.minCount);
  const maxCount = Math.floor(options.maxCount);
  const uniqueSelectedCardIds = new Set(selectedCardIds);
  const candidateCardIdSet = new Set(options.candidateCardIds);

  if (
    !player ||
    !Number.isInteger(options.minCount) ||
    !Number.isInteger(options.maxCount) ||
    minCount < 0 ||
    maxCount < minCount ||
    uniqueSelectedCardIds.size !== selectedCardIds.length ||
    selectedCardIds.length < minCount ||
    selectedCardIds.length > maxCount
  ) {
    return null;
  }

  if (
    selectedCardIds.some(
      (cardId) => !candidateCardIdSet.has(cardId) || !player.waitingRoom.cardIds.includes(cardId)
    )
  ) {
    return null;
  }

  if (selectedCardIds.length === 0) {
    return {
      gameState: game,
      movedCardIds: [],
      selectedCardIds: [],
      remainingCandidateIds: options.candidateCardIds,
    };
  }

  const gameState = updatePlayer(game, playerId, (currentPlayer) => ({
    ...currentPlayer,
    waitingRoom: {
      ...currentPlayer.waitingRoom,
      cardIds: currentPlayer.waitingRoom.cardIds.filter(
        (cardId) => !uniqueSelectedCardIds.has(cardId)
      ),
    },
    mainDeck: {
      ...currentPlayer.mainDeck,
      cardIds: [...currentPlayer.mainDeck.cardIds, ...selectedCardIds],
    },
  }));
  const waitingRoomCardsMovedToMainDeckEvent = createWaitingRoomCardsMovedToMainDeckEvent(
    playerId,
    options.cause.playerId,
    selectedCardIds,
    { kind: 'BOTTOM' },
    options.cause
  );

  return {
    gameState: emitGameEvent(gameState, waitingRoomCardsMovedToMainDeckEvent),
    movedCardIds: selectedCardIds,
    selectedCardIds,
    remainingCandidateIds: options.candidateCardIds.filter(
      (cardId) => !uniqueSelectedCardIds.has(cardId)
    ),
    waitingRoomCardsMovedToMainDeckEvent,
  };
}

export function moveWaitingRoomCardsToDeckTopForPlayer(
  game: GameState,
  playerId: string,
  selectedCardIds: readonly string[],
  options: MoveWaitingRoomCardsToDeckTopForPlayerOptions
): MoveWaitingRoomCardsToDeckTopForPlayerResult | null {
  const player = getPlayerById(game, playerId);
  const minCount = Math.floor(options.minCount);
  const maxCount = Math.floor(options.maxCount);
  const uniqueSelectedCardIds = new Set(selectedCardIds);
  const candidateCardIdSet = new Set(options.candidateCardIds);

  if (
    !player ||
    !Number.isInteger(options.minCount) ||
    !Number.isInteger(options.maxCount) ||
    minCount < 0 ||
    maxCount < minCount ||
    uniqueSelectedCardIds.size !== selectedCardIds.length ||
    selectedCardIds.length < minCount ||
    selectedCardIds.length > maxCount
  ) {
    return null;
  }

  if (
    selectedCardIds.some(
      (cardId) => !candidateCardIdSet.has(cardId) || !player.waitingRoom.cardIds.includes(cardId)
    )
  ) {
    return null;
  }

  if (selectedCardIds.length === 0) {
    return {
      gameState: game,
      movedCardIds: [],
      selectedCardIds: [],
      remainingCandidateIds: options.candidateCardIds,
    };
  }

  const gameState = updatePlayer(game, playerId, (currentPlayer) => ({
    ...currentPlayer,
    waitingRoom: {
      ...currentPlayer.waitingRoom,
      cardIds: currentPlayer.waitingRoom.cardIds.filter(
        (cardId) => !uniqueSelectedCardIds.has(cardId)
      ),
    },
    mainDeck: {
      ...currentPlayer.mainDeck,
      cardIds: [...selectedCardIds, ...currentPlayer.mainDeck.cardIds],
    },
  }));
  const waitingRoomCardsMovedToMainDeckEvent = createWaitingRoomCardsMovedToMainDeckEvent(
    playerId,
    options.cause.playerId,
    selectedCardIds,
    { kind: 'TOP' },
    options.cause
  );

  return {
    gameState: emitGameEvent(gameState, waitingRoomCardsMovedToMainDeckEvent),
    movedCardIds: selectedCardIds,
    selectedCardIds,
    remainingCandidateIds: options.candidateCardIds.filter(
      (cardId) => !uniqueSelectedCardIds.has(cardId)
    ),
    waitingRoomCardsMovedToMainDeckEvent,
  };
}

export function moveWaitingRoomCardToDeckPositionForPlayer(
  game: GameState,
  playerId: string,
  selectedCardId: string,
  options: MoveWaitingRoomCardToDeckPositionForPlayerOptions
): MoveWaitingRoomCardToDeckPositionForPlayerResult | null {
  const player = getPlayerById(game, playerId);
  const positionFromTop = Math.floor(options.positionFromTop);
  const candidateCardIdSet = new Set(options.candidateCardIds);
  if (
    !player ||
    !Number.isInteger(options.positionFromTop) ||
    positionFromTop <= 0 ||
    !candidateCardIdSet.has(selectedCardId) ||
    !player.waitingRoom.cardIds.includes(selectedCardId)
  ) {
    return null;
  }

  const insertIndex = Math.min(positionFromTop - 1, player.mainDeck.cardIds.length);
  const gameState = updatePlayer(game, playerId, (currentPlayer) => ({
    ...currentPlayer,
    waitingRoom: {
      ...currentPlayer.waitingRoom,
      cardIds: currentPlayer.waitingRoom.cardIds.filter((cardId) => cardId !== selectedCardId),
    },
    mainDeck: {
      ...currentPlayer.mainDeck,
      cardIds: [
        ...currentPlayer.mainDeck.cardIds.slice(0, insertIndex),
        selectedCardId,
        ...currentPlayer.mainDeck.cardIds.slice(insertIndex),
      ],
    },
  }));
  const waitingRoomCardsMovedToMainDeckEvent = createWaitingRoomCardsMovedToMainDeckEvent(
    playerId,
    options.cause.playerId,
    [selectedCardId],
    { kind: 'POSITION', positionFromTop, insertIndex },
    options.cause
  );

  return {
    gameState: emitGameEvent(gameState, waitingRoomCardsMovedToMainDeckEvent),
    movedCardId: selectedCardId,
    insertIndex,
    positionFromTop,
    remainingCandidateIds: options.candidateCardIds.filter((cardId) => cardId !== selectedCardId),
    waitingRoomCardsMovedToMainDeckEvent,
  };
}

export function moveHandCardToDeckTopForPlayer(
  game: GameState,
  playerId: string,
  selectedCardId: string,
  options: MoveHandCardToDeckTopForPlayerOptions
): MoveHandCardToDeckTopForPlayerResult | null {
  const player = getPlayerById(game, playerId);
  const candidateCardIdSet = new Set(options.candidateCardIds);
  if (
    !player ||
    !candidateCardIdSet.has(selectedCardId) ||
    !player.hand.cardIds.includes(selectedCardId)
  ) {
    return null;
  }

  const gameState = updatePlayer(game, playerId, (currentPlayer) => ({
    ...currentPlayer,
    hand: {
      ...currentPlayer.hand,
      cardIds: currentPlayer.hand.cardIds.filter((cardId) => cardId !== selectedCardId),
    },
    mainDeck: {
      ...currentPlayer.mainDeck,
      cardIds: [selectedCardId, ...currentPlayer.mainDeck.cardIds],
    },
  }));

  return {
    gameState,
    movedCardId: selectedCardId,
    remainingCandidateIds: options.candidateCardIds.filter((cardId) => cardId !== selectedCardId),
  };
}

export function moveHandCardsToDeckTopForPlayer(
  game: GameState,
  playerId: string,
  selectedCardIds: readonly string[],
  options: MoveHandCardsToDeckTopForPlayerOptions
): MoveHandCardsToDeckTopForPlayerResult | null {
  return moveHandCardsToDeckEdgeForPlayer(game, playerId, selectedCardIds, {
    ...options,
    position: 'TOP',
  });
}

export function moveHandCardsToDeckEdgeForPlayer(
  game: GameState,
  playerId: string,
  selectedCardIds: readonly string[],
  options: MoveHandCardsToDeckTopForPlayerOptions & { readonly position: 'TOP' | 'BOTTOM' }
): MoveHandCardsToDeckTopForPlayerResult | null {
  const player = getPlayerById(game, playerId);
  const exactCount = Math.floor(options.exactCount);
  const uniqueSelectedCardIds = new Set(selectedCardIds);
  const candidateCardIdSet = new Set(options.candidateCardIds);
  if (
    !player ||
    !Number.isInteger(options.exactCount) ||
    exactCount < 0 ||
    selectedCardIds.length !== exactCount ||
    uniqueSelectedCardIds.size !== selectedCardIds.length ||
    selectedCardIds.some(
      (cardId) => !candidateCardIdSet.has(cardId) || !player.hand.cardIds.includes(cardId)
    )
  ) {
    return null;
  }

  if (selectedCardIds.length === 0) {
    return {
      gameState: game,
      movedCardIds: [],
      selectedCardIds: [],
      remainingCandidateIds: options.candidateCardIds,
    };
  }

  const gameState = updatePlayer(game, playerId, (currentPlayer) => ({
    ...currentPlayer,
    hand: {
      ...currentPlayer.hand,
      cardIds: currentPlayer.hand.cardIds.filter((cardId) => !uniqueSelectedCardIds.has(cardId)),
    },
    mainDeck: {
      ...currentPlayer.mainDeck,
      cardIds:
        options.position === 'TOP'
          ? [...selectedCardIds, ...currentPlayer.mainDeck.cardIds]
          : [...currentPlayer.mainDeck.cardIds, ...selectedCardIds],
    },
  }));

  return {
    gameState,
    movedCardIds: selectedCardIds,
    selectedCardIds,
    remainingCandidateIds: options.candidateCardIds.filter(
      (cardId) => !uniqueSelectedCardIds.has(cardId)
    ),
  };
}

export function stackMemberCardBelowStageMember(
  game: GameState,
  options: StackMemberCardBelowStageMemberOptions
): StackMemberCardBelowStageMemberResult | null {
  const { playerId, sourceZone, movedCardId, hostCardId, targetSlot } = options;
  const player = getPlayerById(game, playerId);
  const movedCard = getCardById(game, movedCardId);
  const hostCard = getCardById(game, hostCardId);
  if (
    !player ||
    !movedCard ||
    !hostCard ||
    movedCard.ownerId !== playerId ||
    hostCard.ownerId !== playerId ||
    !isMemberCardData(movedCard.data) ||
    !isMemberCardData(hostCard.data) ||
    player.memberSlots.slots[targetSlot] !== hostCardId
  ) {
    return null;
  }

  const sourceCardIds =
    sourceZone === ZoneType.HAND ? player.hand.cardIds : player.waitingRoom.cardIds;
  if (!sourceCardIds.includes(movedCardId)) {
    return null;
  }

  const existingBelowIds = Object.values(player.memberSlots.memberBelow).flat();
  if (existingBelowIds.includes(movedCardId)) {
    return null;
  }

  const gameState = updatePlayer(game, playerId, (currentPlayer) => {
    const nextPlayer =
      sourceZone === ZoneType.HAND
        ? {
            ...currentPlayer,
            hand: removeCardFromZone(currentPlayer.hand, movedCardId),
          }
        : {
            ...currentPlayer,
            waitingRoom: removeCardFromZone(currentPlayer.waitingRoom, movedCardId),
          };
    return {
      ...nextPlayer,
      memberSlots: addMemberBelowMember(nextPlayer.memberSlots, targetSlot, movedCardId),
    };
  });

  return {
    gameState: recordMemberPlacedBelowAndEnqueueTriggers(gameState, options),
    movedCardId,
    sourceZone,
    hostCardId,
    targetSlot,
  };
}
