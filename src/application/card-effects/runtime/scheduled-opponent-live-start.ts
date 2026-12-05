import {
  addAction,
  type GameState,
  type PendingAbilityState,
} from '../../../domain/entities/game.js';
import type { LiveStartEvent } from '../../../domain/events/game-events.js';
import { TriggerCondition } from '../../../shared/types/enums.js';
import { getPendingAbilitySourceLifecycleId } from './ability-source-lifecycle.js';
import { hasAbilityInstance } from './ability-instance.js';

export function scheduleOpponentLiveStartEffect(
  game: GameState,
  ability: PendingAbilityState
): GameState {
  const scheduled = game.scheduledOpponentLiveStartEffects ?? [];
  const id = `${ability.id}:opponent-live-start`;
  if (scheduled.some((effect) => effect.id === id) || hasAbilityInstance(game, id)) return game;

  return {
    ...game,
    scheduledOpponentLiveStartEffects: [
      ...scheduled,
      {
        id,
        abilityId: ability.abilityId,
        controllerId: ability.controllerId,
        sourceCardId: ability.sourceCardId,
        sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
        afterEventSequence: game.eventSequence,
      },
    ],
  };
}

/** An established delayed effect has already passed its original source's trigger checks. */
export function enqueueScheduledOpponentLiveStartEffects(
  game: GameState,
  events: readonly LiveStartEvent[]
): GameState {
  const scheduled = game.scheduledOpponentLiveStartEffects ?? [];
  if (scheduled.length === 0 || events.length === 0) return game;
  const eventIds = new Set(events.map((event) => event.eventId));
  const starts = game.eventLog.flatMap(({ sequence, event }) =>
    event.eventType === TriggerCondition.ON_LIVE_START &&
    eventIds.has(event.eventId) &&
    'performerId' in event &&
    'liveCardIds' in event &&
    event.liveCardIds.length > 0
      ? [{ sequence, performerId: event.performerId, eventId: event.eventId }]
      : []
  );
  const consumed = new Set<string>();
  let state = game;
  for (const schedule of scheduled) {
    const start = starts.find(
      ({ sequence, performerId }) =>
        sequence > schedule.afterEventSequence && performerId !== schedule.controllerId
    );
    if (!start) continue;
    consumed.add(schedule.id);

    const { id, abilityId, sourceCardId, sourceLifecycleId, controllerId } = schedule;
    const pending: PendingAbilityState = {
      id,
      abilityId,
      sourceCardId,
      sourceLifecycleId,
      controllerId,
      mandatory: true,
      timingId: TriggerCondition.ON_LIVE_START,
      eventIds: [start.eventId],
    };
    state = addAction(
      { ...state, pendingAbilities: [...state.pendingAbilities, pending] },
      'TRIGGER_ABILITY',
      controllerId,
      {
        pendingAbilityId: id,
        abilityId,
        sourceCardId,
        sourceLifecycleId,
        timingId: pending.timingId,
      }
    );
  }
  return consumed.size === 0
    ? state
    : {
        ...state,
        scheduledOpponentLiveStartEffects: scheduled.filter((effect) => !consumed.has(effect.id)),
      };
}
