import { isDeepStrictEqual } from 'node:util';
import { GameCommandType, type GameCommand } from '../../src/application/game-commands';
import {
  GENERIC_DISCARD_LOOK_TOP_ABILITY_ID,
  HS_BP5_002_ACTIVATED_PAY_TWO_ENERGY_PLAY_LOW_COST_MEMBER_ABILITY_ID as SAYAKA_PLAY,
  HS_BP6_001_LIVE_SUCCESS_CHEER_TO_TOP_ABILITY_ID,
  HS_BP6_005_LIVE_SUCCESS_DOLLCHESTRA_MEMBER_REVEALED_CHEER_TO_HAND_ABILITY_ID,
  HS_PB1_002_ACTIVATED_REVEAL_SAYAKA_MEMBER_STACK_BELOW_ABILITY_ID as SAYAKA_STACK,
  PB1_019_ACTIVATED_ABILITY_ID,
  PL_PB1_018_ON_ENTER_BOTH_PLAY_LOW_COST_MEMBERS_WAITING_ABILITY_ID as NICO_PLAY,
  RIN_ACTIVATED_ABILITY_ID,
  S_BP6_021_ON_CHEER_SEND_NO_BLADE_AQOURS_MEMBER_ADDITIONAL_CHEER_ABILITY_ID,
} from '../../src/application/card-effects/ability-ids';
import { getCardActiveEffect, type GameState } from '../../src/domain/entities/game';
import { findMemberSlot } from '../../src/domain/entities/player';
import { LEGACY_GAME_STATE_SCHEMA_VERSION } from '../../src/server/services/replay-constants';
import { CardType, TriggerCondition, ZoneType } from '../../src/shared/types/enums';
import { cardCodeMatchesBase } from '../../src/shared/utils/card-code';

const SAYAKA_PLACEMENT_EVENT_ID = 'legacy-comparison:sayaka-member-below';

interface LegacyReplayInput {
  readonly isJune2026Fixture: boolean;
  readonly beforeSchemaVersion: string;
  readonly afterSchemaVersion: string;
  readonly decision: {
    readonly decisionType: string;
    readonly abilityId: string | null;
    readonly stepId: string | null;
    readonly sourceCardObjectId: string | null;
  };
  readonly command: GameCommand;
  readonly before: GameState;
}

interface LegacyHistoryComparison extends LegacyReplayInput {
  readonly expected: GameState;
}

function isJuneV1Replay(input: LegacyReplayInput): boolean {
  return (
    input.isJune2026Fixture &&
    input.beforeSchemaVersion === LEGACY_GAME_STATE_SCHEMA_VERSION &&
    input.afterSchemaVersion === LEGACY_GAME_STATE_SCHEMA_VERSION
  );
}

/** Only the comparison copy needs the ID. Use the recorded sequence after cost alignment. */
export function withLegacyInspectionSummaryId(
  input: LegacyHistoryComparison,
  actual: GameState
): GameState {
  const { expected } = input;
  const context = expected.inspectionContext;
  if (
    !isJuneV1Replay(input) ||
    context?.sourceZone !== ZoneType.MAIN_DECK ||
    'selectionSummaryId' in context
  )
    return expected;

  // Check the live selection independently. The replayed inspectionContext is still compared in full.
  const selectionSummaryId = `${expected.gameId}:inspect:${expected.actionSequence}`;
  const summary = getCardActiveEffect(actual)?.metadata?.publicEffectSummaryContext;
  if (
    !summary ||
    typeof summary !== 'object' ||
    !('effectKind' in summary) ||
    summary.effectKind !== 'DISCARD_LOOK_TOP_SELECT_TO_HAND' ||
    !('summaryStatus' in summary) ||
    summary.summaryStatus !== 'STARTED' ||
    !('summaryId' in summary) ||
    summary.summaryId !== selectionSummaryId
  )
    return expected;

  return { ...expected, inspectionContext: { ...context, selectionSummaryId } };
}

const legacyRecoverySteps = new Map([
  [PB1_019_ACTIVATED_ABILITY_ID, 'PB1_019_SELECT_WAITING_ROOM_MEMBER'],
  [RIN_ACTIVATED_ABILITY_ID, 'RIN_SELECT_WAITING_ROOM_LIVE'],
]);

/** Restore the missing selection boundary only on the June V1 replay input copy. */
export function withLegacyWaitingSelectionSequence(input: LegacyReplayInput): GameState {
  const { before, command, decision } = input;
  const effect = getCardActiveEffect(before);
  if (
    !isJuneV1Replay(input) ||
    command.type !== GameCommandType.CONFIRM_EFFECT_STEP ||
    decision.decisionType !== 'ACTIVE_EFFECT_SUBMITTED' ||
    !effect?.metadata ||
    'waitingSelectionSequence' in effect.metadata ||
    legacyRecoverySteps.get(effect.abilityId) !== effect.stepId ||
    decision.abilityId !== effect.abilityId ||
    decision.stepId !== effect.stepId ||
    decision.sourceCardObjectId !== effect.sourceCardId ||
    command.effectId !== effect.id ||
    command.playerId !== effect.controllerId ||
    command.playerId !== effect.awaitingPlayerId
  )
    return before;

  // The selector opened immediately after the source left the stage. A later
  // action or event could hide a re-entry, so never infer the boundary then.
  const payment = before.actionHistory.at(-1);
  const leave = before.eventLog.at(-1);
  if (
    payment?.type !== 'RESOLVE_ABILITY' ||
    payment.sequence !== before.actionSequence ||
    payment.playerId !== command.playerId ||
    payment.payload.step !== 'PAY_COST' ||
    payment.payload.abilityId !== effect.abilityId ||
    payment.payload.sourceCardId !== effect.sourceCardId ||
    !isDeepStrictEqual(payment.payload.selectableCardIds, effect.selectableCardIds) ||
    leave?.event.eventType !== TriggerCondition.ON_LEAVE_STAGE ||
    leave.sequence !== before.eventSequence ||
    leave.event.cardInstanceId !== effect.sourceCardId ||
    leave.event.toZone !== ZoneType.WAITING_ROOM ||
    leave.event.fromSlot !== payment.payload.fromSlot
  )
    return before;

  return {
    ...before,
    activeEffect: {
      ...effect,
      metadata: { ...effect.metadata, waitingSelectionSequence: leave.sequence },
    },
  };
}

/**
 * The June V1 fixture predates these history records. Construct their full
 * expected facts from the recorded command and movement, never from replay output.
 * Only this comparison copy changes; normalizing and comparing the entire actual
 * state still checks every added/old record and every unrelated state field.
 */
export function withLegacyReplayHistory(input: LegacyHistoryComparison): GameState {
  const { before, expected, command, decision } = input;
  if (!isJuneV1Replay(input)) return expected;

  const entryHistory = withLegacyEffectEntryController(input);
  if (entryHistory !== expected) return entryHistory;

  const cheerHistory = withLegacyRevealedCheerMovement(input);
  if (cheerHistory !== expected) return cheerHistory;

  const player = before.players.find((candidate) => candidate.id === command.playerId);
  const afterPlayer = expected.players.find((candidate) => candidate.id === command.playerId);
  const oldActions = before.actionHistory.length;
  const resolve = expected.actionHistory[oldActions];
  if (
    !player ||
    !afterPlayer ||
    expected.actionHistory.length !== oldActions + 1 ||
    !isDeepStrictEqual(expected.actionHistory.slice(0, oldActions), before.actionHistory) ||
    expected.actionSequence !== before.actionSequence + 1 ||
    resolve?.sequence !== expected.actionSequence ||
    resolve.playerId !== command.playerId
  )
    return expected;

  if (
    command.type === GameCommandType.SELECT_SUCCESS_LIVE &&
    decision.decisionType === 'SELECT_SUCCESS_LIVE_SUBMITTED'
  ) {
    const { cardId } = command;
    if (
      before.cardRegistry.get(cardId)?.ownerId !== command.playerId ||
      player.liveZone.cardIds.filter((id) => id === cardId).length !== 1 ||
      player.successZone.cardIds.includes(cardId) ||
      !isDeepStrictEqual(
        afterPlayer.liveZone.cardIds,
        player.liveZone.cardIds.filter((id) => id !== cardId)
      ) ||
      !isDeepStrictEqual(afterPlayer.successZone.cardIds, [
        ...player.successZone.cardIds,
        cardId,
      ]) ||
      expected.eventSequence !== before.eventSequence ||
      !isDeepStrictEqual(expected.eventLog, before.eventLog) ||
      resolve.type !== 'MOVE_CARD' ||
      !isDeepStrictEqual(resolve.payload, {
        cardId,
        fromZone: ZoneType.LIVE_ZONE,
        toZone: ZoneType.SUCCESS_ZONE,
        action: 'SELECT_SUCCESS_CARD',
      })
    )
      return expected;
    return {
      ...expected,
      eventSequence: before.eventSequence + 1,
      eventLog: [
        ...expected.eventLog,
        {
          sequence: before.eventSequence + 1,
          event: {
            eventId: 'legacy-comparison:success-entry',
            timestamp: 0,
            eventType: TriggerCondition.ON_ENTER_SUCCESS_ZONE,
            cardInstanceId: cardId,
            fromZone: ZoneType.LIVE_ZONE,
            toZone: ZoneType.SUCCESS_ZONE,
            ownerId: command.playerId,
            controllerId: command.playerId,
            triggerPlayerId: command.playerId,
            successZoneCardCountAfter: afterPlayer.successZone.cardIds.length,
          },
        },
      ],
    };
  }

  const effect = getCardActiveEffect(before);
  if (
    command.type !== GameCommandType.CONFIRM_EFFECT_STEP ||
    decision.decisionType !== 'ACTIVE_EFFECT_SUBMITTED' ||
    !effect ||
    effect.abilityId !== decision.abilityId ||
    effect.stepId !== decision.stepId ||
    effect.id !== command.effectId ||
    effect.controllerId !== command.playerId ||
    effect.awaitingPlayerId !== command.playerId ||
    effect.sourceCardId !== decision.sourceCardObjectId
  )
    return expected;

  // The old confirmation has no card choice. The preceding reveal identifies the moved card.
  if (
    effect.abilityId === SAYAKA_STACK &&
    effect.stepId === 'HS_PB1_002_CONFIRM_STACK_REVEALED_MEMBER'
  ) {
    const hostCardId = effect.sourceCardId;
    const host = before.cardRegistry.get(hostCardId);
    const targetSlot = findMemberSlot(player, hostCardId);
    const cardId = effect.metadata?.revealedCardId;
    const moved = typeof cardId === 'string' ? before.cardRegistry.get(cardId) : undefined;
    const below = player.memberSlots.memberBelow;
    if (
      command.selectedCardId != null ||
      command.selectedCardIds?.length ||
      command.selectedSlot != null ||
      typeof cardId !== 'string' ||
      cardId === hostCardId ||
      !isDeepStrictEqual(effect.revealedCardIds, [cardId]) ||
      host?.ownerId !== player.id ||
      host.data.cardType !== CardType.MEMBER ||
      !cardCodeMatchesBase(host.data.cardCode, 'PL!HS-pb1-002') ||
      moved?.ownerId !== player.id ||
      moved.data.cardType !== CardType.MEMBER ||
      !targetSlot ||
      effect.metadata?.sourceSlot !== targetSlot ||
      expected.activeEffect !== null ||
      expected.eventSequence !== before.eventSequence ||
      !isDeepStrictEqual(expected.eventLog, before.eventLog) ||
      player.hand.cardIds.filter((id) => id === cardId).length !== 1 ||
      !isDeepStrictEqual(
        afterPlayer.hand.cardIds,
        player.hand.cardIds.filter((id) => id !== cardId)
      ) ||
      !isDeepStrictEqual(afterPlayer.memberSlots.slots, player.memberSlots.slots) ||
      Object.values(below).some((ids) => ids.includes(cardId)) ||
      !isDeepStrictEqual(afterPlayer.memberSlots.memberBelow, {
        ...below,
        [targetSlot]: [...below[targetSlot], cardId],
      }) ||
      resolve.type !== 'RESOLVE_ABILITY' ||
      !isDeepStrictEqual(resolve.payload, {
        pendingAbilityId: effect.id,
        abilityId: SAYAKA_STACK,
        sourceCardId: hostCardId,
        step: 'STACK_REVEALED_SAYAKA_MEMBER_BELOW_SOURCE',
        revealedCardId: cardId,
        stackedCardId: cardId,
        sourceZone: ZoneType.HAND,
        sourceSlot: targetSlot,
        targetSlot,
        hostCardId,
      })
    )
      return expected;

    const sequence = before.eventSequence + 1;
    return {
      ...expected,
      eventSequence: sequence,
      eventLog: [
        ...expected.eventLog,
        {
          sequence,
          event: {
            eventId: SAYAKA_PLACEMENT_EVENT_ID,
            timestamp: 0,
            eventType: TriggerCondition.ON_MEMBER_PLACED_BELOW_MEMBER,
            playerId: player.id,
            triggerPlayerId: player.id,
            movedCardId: cardId,
            hostCardId,
            targetSlot,
            fromZone: ZoneType.HAND,
            toZone: ZoneType.MEMBER_SLOT,
            cause: {
              kind: 'CARD_EFFECT',
              playerId: player.id,
              sourceCardId: hostCardId,
              abilityId: SAYAKA_STACK,
              pendingAbilityId: effect.id,
            },
          },
        },
      ],
    };
  }

  if (
    decision.abilityId !== GENERIC_DISCARD_LOOK_TOP_ABILITY_ID ||
    decision.stepId !== 'DISCARD_LOOK_SELECT_DISCARD' ||
    !command.selectedCardId
  )
    return expected;

  const cardId = command.selectedCardId;
  const nextEffect = expected.activeEffect;
  const newEvent = expected.eventLog[before.eventLog.length];
  const { eventId: _eventId, timestamp: _timestamp, ...discardFacts } = newEvent?.event ?? {};
  if (
    before.cardRegistry.get(cardId)?.ownerId !== command.playerId ||
    before.cardRegistry.get(effect.sourceCardId)?.ownerId !== command.playerId ||
    !Object.values(player.memberSlots.slots).includes(effect.sourceCardId) ||
    !effect.selectableCardIds?.includes(cardId) ||
    player.hand.cardIds.filter((id) => id === cardId).length !== 1 ||
    player.waitingRoom.cardIds.includes(cardId) ||
    !isDeepStrictEqual(
      afterPlayer.hand.cardIds,
      player.hand.cardIds.filter((id) => id !== cardId)
    ) ||
    !isDeepStrictEqual(afterPlayer.waitingRoom.cardIds, [...player.waitingRoom.cardIds, cardId]) ||
    before.inspectionZone.cardIds.length !== 0 ||
    !isDeepStrictEqual(
      expected.inspectionZone.cardIds,
      player.mainDeck.cardIds.slice(0, expected.inspectionZone.cardIds.length)
    ) ||
    !isDeepStrictEqual(
      afterPlayer.mainDeck.cardIds,
      player.mainDeck.cardIds.slice(expected.inspectionZone.cardIds.length)
    ) ||
    nextEffect?.abilityId !== effect.abilityId ||
    nextEffect.sourceCardId !== effect.sourceCardId ||
    nextEffect.controllerId !== command.playerId ||
    nextEffect.stepId !== 'DISCARD_LOOK_SELECT_TAKE' ||
    expected.eventLog.length !== before.eventLog.length + 1 ||
    !isDeepStrictEqual(expected.eventLog.slice(0, before.eventLog.length), before.eventLog) ||
    expected.eventSequence !== before.eventSequence + 1 ||
    newEvent?.sequence !== expected.eventSequence ||
    !isDeepStrictEqual(discardFacts, {
      eventType: TriggerCondition.ON_ENTER_WAITING_ROOM,
      cardInstanceId: cardId,
      cardInstanceIds: [cardId],
      fromZone: ZoneType.HAND,
      toZone: ZoneType.WAITING_ROOM,
      ownerId: command.playerId,
      controllerId: command.playerId,
      triggerPlayerId: command.playerId,
    }) ||
    resolve.type !== 'RESOLVE_ABILITY' ||
    !isDeepStrictEqual(resolve.payload, {
      pendingAbilityId: effect.id,
      abilityId: effect.abilityId,
      sourceCardId: effect.sourceCardId,
      step: 'START_INSPECTION',
      discardCardId: cardId,
      inspectedCardIds: expected.inspectionZone.cardIds,
      selectableCardIds: nextEffect.selectableCardIds,
    })
  )
    return expected;

  return {
    ...expected,
    actionSequence: expected.actionSequence + 1,
    actionHistory: [
      ...before.actionHistory,
      {
        id: 'legacy-comparison:discard-cost',
        timestamp: 0,
        sequence: before.actionSequence + 1,
        type: 'PAY_COST',
        playerId: command.playerId,
        payload: {
          abilityId: effect.abilityId,
          sourceCardId: effect.sourceCardId,
          discardedHandCardIds: [cardId],
        },
      },
      { ...resolve, sequence: resolve.sequence + 1 },
    ],
  };
}

const legacyEntrySteps = new Map([
  [SAYAKA_PLAY, 'HS_BP5_002_SELECT_EMPTY_STAGE_SLOT'],
  [NICO_PLAY, 'PL_PB1_018_SELECT_EMPTY_STAGE_SLOT'],
]);

/** Nico lets each player choose a slot, but the original effect controller places both members. */
function withLegacyEffectEntryController(input: LegacyHistoryComparison): GameState {
  const { before, expected, command, decision } = input;
  const effect = getCardActiveEffect(before);
  if (
    command.type !== GameCommandType.CONFIRM_EFFECT_STEP ||
    decision.decisionType !== 'ACTIVE_EFFECT_SUBMITTED' ||
    !effect ||
    legacyEntrySteps.get(effect.abilityId) !== effect.stepId ||
    decision.abilityId !== effect.abilityId ||
    decision.stepId !== effect.stepId ||
    decision.sourceCardObjectId !== effect.sourceCardId ||
    command.effectId !== effect.id ||
    command.playerId !== effect.awaitingPlayerId ||
    (effect.abilityId === SAYAKA_PLAY && command.playerId !== effect.controllerId) ||
    before.cardRegistry.get(effect.sourceCardId)?.ownerId !== effect.controllerId
  )
    return expected;

  const slot = command.selectedSlot;
  const cardId = effect.metadata?.selectedWaitingRoomCardId;
  const player = before.players.find((p) => p.id === command.playerId);
  const after = expected.players.find((p) => p.id === command.playerId);
  const resolve = expected.actionHistory[before.actionHistory.length];
  const entry = expected.eventLog[before.eventLog.length];
  const event = entry?.event;
  if (
    !slot ||
    !effect.selectableSlots?.includes(slot) ||
    typeof cardId !== 'string' ||
    player?.memberSlots.slots[slot] !== null ||
    !player.waitingRoom.cardIds.includes(cardId) ||
    after?.memberSlots.slots[slot] !== cardId ||
    after.waitingRoom.cardIds.includes(cardId) ||
    resolve?.type !== 'RESOLVE_ABILITY' ||
    resolve.playerId !== command.playerId ||
    resolve.payload.abilityId !== effect.abilityId ||
    resolve.payload.sourceCardId !== effect.sourceCardId ||
    resolve.payload.step !== 'PLAY_LOW_COST_MEMBER_FROM_WAITING_ROOM' ||
    resolve.payload.playedCardId !== cardId ||
    resolve.payload.toSlot !== slot ||
    entry?.sequence !== before.eventSequence + 1 ||
    event?.eventType !== TriggerCondition.ON_ENTER_STAGE ||
    event.fromZone !== ZoneType.WAITING_ROOM ||
    event.toZone !== ZoneType.MEMBER_SLOT ||
    event.cardInstanceId !== cardId ||
    event.toSlot !== slot ||
    event.controllerId !== command.playerId ||
    event.ownerId !== command.playerId ||
    'cardEffectControllerId' in event
  )
    return expected;

  const eventLog = [...expected.eventLog];
  eventLog[before.eventLog.length] = {
    ...entry,
    event: { ...event, cardEffectControllerId: effect.controllerId },
  };
  return { ...expected, eventLog };
}

const CHEER_MOVEMENT_EVENT_ID = 'legacy-comparison:revealed-cheer-movement';
const CHEER_MOVEMENT_DISPATCH_ID = 'legacy-comparison:dispatch-cheer-movement';
const CHEER_MOVEMENT_TIMING = TriggerCondition.ON_REVEALED_CHEER_CARDS_MOVED;
const LEGACY_CHEER_MOVEMENTS = [
  [
    HS_BP6_005_LIVE_SUCCESS_DOLLCHESTRA_MEMBER_REVEALED_CHEER_TO_HAND_ABILITY_ID,
    'HS_BP6_005_SELECT_REVEALED_CHEER_DOLLCHESTRA_MEMBER_TO_HAND',
    'HAND',
    ZoneType.HAND,
  ],
  [
    HS_BP6_001_LIVE_SUCCESS_CHEER_TO_TOP_ABILITY_ID,
    'HS_BP6_001_SELECT_REVEALED_CHEER_TO_TOP',
    'MAIN_DECK_TOP',
    ZoneType.MAIN_DECK,
  ],
  [
    S_BP6_021_ON_CHEER_SEND_NO_BLADE_AQOURS_MEMBER_ADDITIONAL_CHEER_ABILITY_ID,
    'S_BP6_021_SELECT_REVEALED_CHEER_TO_WAITING_ROOM',
    'WAITING_ROOM',
    ZoneType.WAITING_ROOM,
  ],
] as const;

/** Independently add the missing pair before the recorded follow-up effects. */
function withLegacyRevealedCheerMovement(input: LegacyHistoryComparison): GameState {
  const { before, expected, command, decision } = input;
  const effect = before.activeEffect;
  const config = LEGACY_CHEER_MOVEMENTS.find(
    ([ability, step]) => ability === decision.abilityId && step === decision.stepId
  );
  if (
    !config ||
    command.type !== GameCommandType.CONFIRM_EFFECT_STEP ||
    decision.decisionType !== 'ACTIVE_EFFECT_SUBMITTED' ||
    !effect ||
    effect.id !== command.effectId ||
    effect.abilityId !== config[0] ||
    effect.stepId !== config[1] ||
    effect.controllerId !== command.playerId ||
    effect.awaitingPlayerId !== command.playerId ||
    effect.sourceCardId !== decision.sourceCardObjectId ||
    effect.metadata?.cheerRevealedCardSelection !== true ||
    effect.metadata.destination !== config[2] ||
    expected.activeEffect !== null
  )
    return expected;
  const ids = command.selectedCardIds ?? (command.selectedCardId ? [command.selectedCardId] : []);
  const cardId = ids[0];
  const player = before.players.find((candidate) => candidate.id === command.playerId);
  const after = expected.players.find((candidate) => candidate.id === command.playerId);
  const firstPlayer = before.players[before.firstPlayerIndex];
  const cheerKey =
    firstPlayer?.id === command.playerId ? 'firstPlayerCheerCardIds' : 'secondPlayerCheerCardIds';
  if (
    ids.length !== 1 ||
    !cardId ||
    !player ||
    !after ||
    (command.selectedCardId && command.selectedCardIds !== undefined) ||
    !effect.selectableCardIds?.includes(cardId) ||
    before.cardRegistry.get(cardId)?.ownerId !== command.playerId ||
    before.cardRegistry.get(effect.sourceCardId)?.ownerId !== command.playerId ||
    !before.liveResolution[cheerKey].includes(cardId) ||
    before.resolutionZone.cardIds.filter((id) => id === cardId).length !== 1 ||
    !before.resolutionZone.revealedCardIds.includes(cardId) ||
    [player.hand, player.waitingRoom, player.mainDeck].some((zone) =>
      zone.cardIds.includes(cardId)
    ) ||
    !isDeepStrictEqual(
      expected.actionHistory.slice(0, before.actionHistory.length),
      before.actionHistory
    ) ||
    !isDeepStrictEqual(expected.eventLog.slice(0, before.eventLog.length), before.eventLog)
  )
    return expected;

  const actions = expected.actionHistory.slice(before.actionHistory.length);
  const events = expected.eventLog.slice(before.eventLog.length);
  const resolve = actions.at(-1);
  const extra = resolve?.payload.additionalCheerCardIds;
  const count = resolve?.payload.additionalCheerCount;
  const additional = config[2] === 'WAITING_ROOM';
  if (
    !resolve ||
    !Array.isArray(extra) ||
    !extra.every((id) => typeof id === 'string') ||
    typeof count !== 'number' ||
    !Number.isInteger(count) ||
    count < 0 ||
    count > 4 ||
    (!additional && (count !== 0 || extra.length !== 0)) ||
    (additional && (count === 0 || extra.length !== count)) ||
    actions.length !== (additional ? 3 : 1) ||
    events.length !== (additional ? 1 : 0) ||
    expected.actionSequence !== before.actionSequence + actions.length ||
    expected.eventSequence !== before.eventSequence + events.length ||
    actions.some((action, index) => action.sequence !== before.actionSequence + index + 1) ||
    events.some((entry, index) => entry.sequence !== before.eventSequence + index + 1) ||
    resolve.type !== 'RESOLVE_ABILITY' ||
    resolve.playerId !== player.id ||
    !isDeepStrictEqual(resolve.payload, {
      pendingAbilityId: effect.id,
      abilityId: effect.abilityId,
      sourceCardId: effect.sourceCardId,
      step: 'MOVE_REVEALED_CHEER_CARD',
      movedCardIds: [cardId],
      additionalCheerCardIds: extra,
      additionalCheerCount: count,
      destination: config[2],
    })
  )
    return expected;
  if (additional) {
    const use = actions[0];
    const cheer = actions[1];
    const event = events[0]?.event;
    if (
      use.type !== 'RESOLVE_ABILITY' ||
      use.playerId !== player.id ||
      !isDeepStrictEqual(use.payload, {
        abilityId: effect.abilityId,
        sourceCardId: effect.sourceCardId,
        step: 'ABILITY_USE',
        turnCount: before.turnCount,
      }) ||
      cheer.type !== 'CHEER' ||
      cheer.playerId !== player.id ||
      !isDeepStrictEqual(cheer.payload, {
        additional: true,
        automated: true,
        cheerCardIds: extra,
        cheerCount: count,
      }) ||
      event?.eventType !== TriggerCondition.ON_CHEER ||
      !('playerId' in event) ||
      event.playerId !== player.id ||
      event.triggerPlayerId !== player.id ||
      event.additional !== true ||
      event.automated !== true ||
      event.totalBlade !== count ||
      !isDeepStrictEqual(event.revealedCardIds, extra) ||
      (events[0].causedByActionId !== undefined && events[0].causedByActionId !== cheer.id)
    )
      return expected;
  }
  const removed = (values: readonly string[]) => values.filter((id) => id !== cardId);
  if (
    !isDeepStrictEqual(
      after.hand.cardIds,
      config[2] === 'HAND' ? [...player.hand.cardIds, cardId] : player.hand.cardIds
    ) ||
    !isDeepStrictEqual(
      after.waitingRoom.cardIds,
      additional ? [...player.waitingRoom.cardIds, cardId] : player.waitingRoom.cardIds
    ) ||
    !isDeepStrictEqual(extra, additional ? player.mainDeck.cardIds.slice(0, count) : []) ||
    !isDeepStrictEqual(
      after.mainDeck.cardIds,
      config[2] === 'MAIN_DECK_TOP'
        ? [cardId, ...player.mainDeck.cardIds]
        : additional
          ? player.mainDeck.cardIds.slice(count)
          : player.mainDeck.cardIds
    ) ||
    !isDeepStrictEqual(expected.resolutionZone.cardIds, [
      ...removed(before.resolutionZone.cardIds),
      ...extra,
    ]) ||
    !isDeepStrictEqual(expected.resolutionZone.revealedCardIds, [
      ...removed(before.resolutionZone.revealedCardIds),
      ...extra,
    ]) ||
    !isDeepStrictEqual(expected.liveResolution[cheerKey], [
      ...before.liveResolution[cheerKey],
      ...extra,
    ])
  )
    return expected;

  const shiftedActions = actions.map((action) => ({
    ...action,
    sequence: action.sequence + 1,
    id: `${expected.gameId}-${action.sequence + 1}`,
  }));
  const actionIds = new Map(actions.map((action, index) => [action.id, shiftedActions[index].id]));
  return {
    ...expected,
    actionSequence: expected.actionSequence + 1,
    actionHistory: [
      ...before.actionHistory,
      {
        id: CHEER_MOVEMENT_DISPATCH_ID,
        timestamp: 0,
        sequence: before.actionSequence + 1,
        type: 'DISPATCH_TRIGGER_EVENT',
        playerId: player.id,
        payload: { eventId: CHEER_MOVEMENT_EVENT_ID, triggerCondition: CHEER_MOVEMENT_TIMING },
      },
      ...shiftedActions,
    ],
    eventSequence: expected.eventSequence + 1,
    eventLog: [
      ...before.eventLog,
      {
        sequence: before.eventSequence + 1,
        event: {
          eventId: CHEER_MOVEMENT_EVENT_ID,
          timestamp: 0,
          eventType: CHEER_MOVEMENT_TIMING,
          playerId: player.id,
          controllerId: player.id,
          triggerPlayerId: player.id,
          movedCardIds: [cardId],
          fromZone: ZoneType.RESOLUTION_ZONE,
          toZone: config[3],
          destination: config[2],
          cause: {
            kind: 'CARD_EFFECT',
            playerId: player.id,
            sourceCardId: effect.sourceCardId,
            abilityId: effect.abilityId,
            pendingAbilityId: effect.id,
          },
        },
      },
      ...events.map((entry) => ({
        ...entry,
        sequence: entry.sequence + 1,
        ...(entry.causedByActionId
          ? { causedByActionId: actionIds.get(entry.causedByActionId) ?? entry.causedByActionId }
          : {}),
      })),
    ],
  };
}

/** Validate event identities and links before the harness removes volatile IDs. */
export function getLegacyReplayHistoryLinkIssues(expected: GameState, actual: GameState): string[] {
  const placement = expected.eventLog.at(-1);
  if (placement?.event.eventId === SAYAKA_PLACEMENT_EVENT_ID) {
    const entry = actual.eventLog.at(-1);
    if (
      !entry ||
      actual.eventLog.length !== expected.eventLog.length ||
      actual.eventSequence !== expected.eventSequence ||
      entry.sequence !== placement.sequence ||
      !entry.event.eventId ||
      actual.eventLog.filter(({ event }) => event.eventId === entry.event.eventId).length !== 1
    )
      return ['missing or duplicate Sayaka placement event'];
    // In particular, pendingAbilityId must still link the placement to this reveal.
    const facts = { ...entry.event, eventId: SAYAKA_PLACEMENT_EVENT_ID, timestamp: 0 };
    return isDeepStrictEqual(facts, placement.event)
      ? []
      : ['Sayaka placement facts/cause mismatch'];
  }
  const marker = expected.eventLog.find((entry) => entry.event.eventId === CHEER_MOVEMENT_EVENT_ID);
  if (!marker) return [];
  const issues: string[] = [];
  const wanted = marker.event;
  const entry = actual.eventLog.find((candidate) => candidate.sequence === marker.sequence);
  const event = entry?.event;
  const dispatch = expected.actionHistory.find(
    (action) => action.id === CHEER_MOVEMENT_DISPATCH_ID
  );
  if (
    wanted.eventType !== CHEER_MOVEMENT_TIMING ||
    event?.eventType !== CHEER_MOVEMENT_TIMING ||
    !dispatch
  ) {
    return ['missing revealed-cheer movement event/dispatch pair'];
  }
  const { eventId: ignoredExpectedId, timestamp: ignoredExpectedTime, ...expectedFacts } = wanted;
  const { eventId: ignoredActualId, timestamp: ignoredActualTime, ...actualFacts } = event;
  if (!isDeepStrictEqual(actualFacts, expectedFacts))
    issues.push('revealed-cheer movement facts/cause mismatch');
  if (
    !event.eventId ||
    actual.eventLog.filter((candidate) => candidate.event.eventId === event.eventId).length !== 1
  )
    issues.push('revealed-cheer movement event ID is missing or duplicated');
  const linked = actual.actionHistory.filter(
    (action) => action.type === 'DISPATCH_TRIGGER_EVENT' && action.payload.eventId === event.eventId
  );
  if (
    linked.length !== 1 ||
    linked[0].sequence !== dispatch.sequence ||
    linked[0].playerId !== dispatch.playerId ||
    !isDeepStrictEqual(linked[0].payload, {
      eventId: event.eventId,
      triggerCondition: CHEER_MOVEMENT_TIMING,
    })
  )
    issues.push('revealed-cheer movement dispatch link mismatch');
  return issues;
}
