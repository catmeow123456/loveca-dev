import type {
  GameState,
  LiveModifierState,
  PendingAbilityState,
} from '../../../domain/entities/game.js';
import { TriggerCondition } from '../../../shared/types/enums.js';
import { hasAbilityInstance } from './ability-instance.js';
import { appendTriggeredAbility, recordTriggeredAbility } from './enqueue-pending-ability.js';
import { isCurrentStageMemberAbilitySource } from './source-member.js';

type Grant = Extract<LiveModifierState, { kind: 'OPPONENT_PERFORMANCE_END_ABILITY_GRANT' }>;

function isCurrentOpponentGrant(
  game: GameState,
  performerId: string,
  grant: LiveModifierState
): grant is Grant {
  return (
    grant.kind === 'OPPONENT_PERFORMANCE_END_ABILITY_GRANT' &&
    grant.playerId !== performerId &&
    isCurrentStageMemberAbilitySource(game, {
      controllerId: grant.playerId,
      sourceCardId: grant.memberCardId,
      sourceLifecycleId: grant.sourceLifecycleId,
    })
  );
}

export function hasGrantedPerformanceEndAbility(game: GameState, performerId: string): boolean {
  return game.liveResolution.liveModifiers.some((grant) =>
    isCurrentOpponentGrant(game, performerId, grant)
  );
}

/** Only the just-completed performance can trigger the copies currently on stage. */
export function enqueueGrantedPerformanceEndAbilities(
  game: GameState,
  triggerEventLogStartIndex: number | undefined
): GameState {
  if (triggerEventLogStartIndex === undefined) return game;
  let state = game;
  for (const { event } of game.eventLog.slice(triggerEventLogStartIndex)) {
    if (event.eventType !== TriggerCondition.ON_PERFORMANCE_PHASE_END || !('performerId' in event))
      continue;
    for (const grant of game.liveResolution.liveModifiers) {
      if (!isCurrentOpponentGrant(game, event.performerId, grant)) continue;
      const {
        abilityId,
        abilityInstanceId,
        memberCardId: sourceCardId,
        sourceLifecycleId,
        playerId,
      } = grant;
      const id = `${abilityInstanceId}:${event.eventId}`;
      if (hasAbilityInstance(state, id)) continue;
      const pending: PendingAbilityState = {
        id,
        abilityId,
        abilityInstanceId,
        sourceCardId,
        sourceLifecycleId,
        controllerId: playerId,
        mandatory: true,
        timingId: event.eventType,
        eventIds: [event.eventId],
      };
      state = recordTriggeredAbility(
        { ...state, pendingAbilities: appendTriggeredAbility(state, pending) },
        'TRIGGER_ABILITY',
        playerId,
        {
          pendingAbilityId: id,
          abilityId,
          abilityInstanceId,
          sourceCardId,
          sourceLifecycleId,
          timingId: event.eventType,
        }
      );
    }
  }
  return state;
}
