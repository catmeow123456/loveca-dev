import { describe, expect, it } from 'vitest';
import {
  PB1_019_ACTIVATED_ABILITY_ID,
  RIN_ACTIVATED_ABILITY_ID,
} from '../../src/application/card-effects/ability-ids';
import { hasWaitingRoomSelectionReenteredAfter } from '../../src/application/effects/waiting-room-selection-lifecycle';
import { GameCommandType } from '../../src/application/game-commands';
import { addAction, createGameState, emitGameEvent } from '../../src/domain/entities/game';
import {
  createEnterWaitingRoomEvent,
  createLeaveStageEvent,
} from '../../src/domain/events/game-events';
import {
  GAME_STATE_SCHEMA_VERSION,
  LEGACY_GAME_STATE_SCHEMA_VERSION,
} from '../../src/server/services/replay-constants';
import { SlotPosition, ZoneType } from '../../src/shared/types/enums';
import { withLegacyWaitingSelectionSequence } from '../helpers/legacy-replay-history';

type ReplayInput = Parameters<typeof withLegacyWaitingSelectionSequence>[0];
const memberStep = 'PB1_019_SELECT_WAITING_ROOM_MEMBER';
const liveStep = 'RIN_SELECT_WAITING_ROOM_LIVE';

function sample(abilityId: string = RIN_ACTIVATED_ABILITY_ID, stepId = liveStep): ReplayInput {
  const sourceCardId = 'source';
  const sourceSlot = SlotPosition.LEFT;
  const selectableCardIds = ['target'];
  const entered = emitGameEvent(
    createGameState('legacy', 'p1', 'P1', 'p2', 'P2'),
    createEnterWaitingRoomEvent([sourceCardId], ZoneType.MEMBER_SLOT, 'p1', 'p1')
  );
  const left = emitGameEvent(
    entered,
    createLeaveStageEvent(sourceCardId, sourceSlot, ZoneType.WAITING_ROOM, 'p1', 'p1')
  );
  const paid = addAction(left, 'RESOLVE_ABILITY', 'p1', {
    abilityId,
    sourceCardId,
    step: 'PAY_COST',
    fromSlot: sourceSlot,
    selectableCardIds,
  });
  return {
    isJune2026Fixture: true,
    beforeSchemaVersion: LEGACY_GAME_STATE_SCHEMA_VERSION,
    afterSchemaVersion: LEGACY_GAME_STATE_SCHEMA_VERSION,
    decision: {
      decisionType: 'ACTIVE_EFFECT_SUBMITTED',
      abilityId,
      stepId,
      sourceCardObjectId: sourceCardId,
    },
    command: {
      type: GameCommandType.CONFIRM_EFFECT_STEP,
      effectId: 'effect',
      playerId: 'p1',
      timestamp: 10,
      selectedCardId: 'target',
    },
    before: {
      ...paid,
      activeEffect: {
        id: 'effect',
        abilityId,
        stepId,
        sourceCardId,
        controllerId: 'p1',
        awaitingPlayerId: 'p1',
        effectText: 'recorded effect',
        stepText: 'recorded selection',
        selectableCardIds,
        metadata: { sourceSlot, movedToWaitingRoomCardIds: [sourceCardId] },
      },
    },
  };
}

describe('June V1 waiting-room selection replay', () => {
  it.each([
    [RIN_ACTIVATED_ABILITY_ID, liveStep],
    [PB1_019_ACTIVATED_ABILITY_ID, memberStep],
  ])('restores only the input copy at the last leave event for %s', (ability, step) => {
    const input = sample(ability, step);
    const { before } = input;
    const copy = withLegacyWaitingSelectionSequence(input);
    expect(copy.activeEffect?.metadata).toEqual({
      ...before.activeEffect?.metadata,
      waitingSelectionSequence: before.eventSequence,
    });
    expect(before.activeEffect?.metadata).not.toHaveProperty('waitingSelectionSequence');
    expect(withLegacyWaitingSelectionSequence({ ...input, before: copy })).toBe(copy);
  });

  it.each([0, null, 'invalid'])('preserves an existing capture of %s', (sequence) => {
    const input = sample();
    const effect = input.before.activeEffect!;
    const metadata = { ...effect.metadata, waitingSelectionSequence: sequence };
    const before = { ...input.before, activeEffect: { ...effect, metadata } };
    expect(withLegacyWaitingSelectionSequence({ ...input, before })).toBe(before);
  });

  it('requires both June V1 checkpoints and the exact ability, step and source', () => {
    const input = sample();
    for (const other of [
      { ...input, isJune2026Fixture: false },
      { ...input, beforeSchemaVersion: GAME_STATE_SCHEMA_VERSION },
      { ...input, afterSchemaVersion: GAME_STATE_SCHEMA_VERSION },
      sample(RIN_ACTIVATED_ABILITY_ID, memberStep),
      sample('unrelated', liveStep),
      { ...input, decision: { ...input.decision, sourceCardObjectId: 'other' } },
    ]) {
      expect(withLegacyWaitingSelectionSequence(other)).toBe(other.before);
    }
  });

  it('requires the original payment and the matching departure to still be current', () => {
    const input = sample();
    const { before } = input;
    const payment = before.actionHistory.at(-1)!;
    const otherPayment = { ...payment, payload: { ...payment.payload, sourceCardId: 'other' } };
    for (const state of [
      { ...before, actionHistory: [otherPayment] },
      { ...before, eventSequence: before.eventSequence + 1 },
      addAction(before, 'PHASE_CHANGE', 'p1', {}),
      emitGameEvent(
        before,
        createLeaveStageEvent('other', SlotPosition.LEFT, ZoneType.WAITING_ROOM, 'p1', 'p1')
      ),
    ]) {
      expect(withLegacyWaitingSelectionSequence({ ...input, before: state })).toBe(state);
    }
  });

  it('never moves the boundary past a target re-entering the waiting room', () => {
    const input = sample();
    const restored = withLegacyWaitingSelectionSequence(input);
    const reentry = createEnterWaitingRoomEvent(['target'], ZoneType.HAND, 'p1', 'p1');
    const later = emitGameEvent(input.before, reentry);
    expect(withLegacyWaitingSelectionSequence({ ...input, before: later })).toBe(later);
    const sequence = restored.activeEffect?.metadata?.waitingSelectionSequence;
    expect(hasWaitingRoomSelectionReenteredAfter(restored, ['target'], sequence)).toBe(false);
    expect(hasWaitingRoomSelectionReenteredAfter(later, ['target'], sequence)).toBe(true);
  });
});
