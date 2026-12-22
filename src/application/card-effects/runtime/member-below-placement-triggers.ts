import {
  emitGameEvent,
  getCardActiveEffect,
  getCardById,
  type GameState,
  type PendingAbilityState,
} from '../../../domain/entities/game.js';
import {
  createMemberPlacedBelowMemberEvent,
  type MemberPlacedBelowMemberEvent,
} from '../../../domain/events/game-events.js';
import { TriggerCondition } from '../../../shared/types/enums.js';
import { CardAbilityCategory, CardAbilitySourceZone } from '../ability-definition-types.js';
import { getImplementedQueuedAbilityDefinitionsForCardCode } from '../definitions/lookup.js';
import { appendTriggeredAbility, recordTriggeredAbility } from './enqueue-pending-ability.js';

/** Called once after a successful member placement. Moving a host between slots is not a placement. */
export function recordMemberPlacedBelowAndEnqueueTriggers(
  game: GameState,
  placement: Pick<
    MemberPlacedBelowMemberEvent,
    'playerId' | 'movedCardId' | 'hostCardId' | 'targetSlot' | 'cause'
  > & {
    readonly sourceZone: MemberPlacedBelowMemberEvent['fromZone'];
  }
): GameState {
  const { sourceZone, ...details } = placement;
  const effect = getCardActiveEffect(game);
  const cause =
    placement.cause ??
    (effect
      ? {
          kind: 'CARD_EFFECT' as const,
          playerId: effect.controllerId,
          sourceCardId: effect.sourceCardId,
          abilityId: effect.abilityId,
          pendingAbilityId: effect.id,
        }
      : undefined);
  const event = createMemberPlacedBelowMemberEvent({ ...details, fromZone: sourceZone, cause });
  let state = emitGameEvent(game, event);
  const sourceCardId = event.movedCardId;
  const definitions = getImplementedQueuedAbilityDefinitionsForCardCode(
    getCardById(state, sourceCardId)?.data.cardCode,
    {
      category: CardAbilityCategory.AUTO,
      sourceZone: CardAbilitySourceZone.MEMBER_BELOW,
      triggerCondition: TriggerCondition.ON_MEMBER_PLACED_BELOW_MEMBER,
      sourceSlot: event.targetSlot,
    }
  );
  for (const { abilityId } of definitions) {
    const pending: PendingAbilityState = {
      id: `${abilityId}:${sourceCardId}:${event.eventId}`,
      abilityId,
      sourceCardId,
      controllerId: event.playerId,
      mandatory: true,
      timingId: event.eventType,
      eventIds: [event.eventId],
      sourceSlot: event.targetSlot,
    };
    state = recordTriggeredAbility(
      { ...state, pendingAbilities: appendTriggeredAbility(state, pending) },
      'TRIGGER_ABILITY',
      event.playerId,
      {
        pendingAbilityId: pending.id,
        abilityId,
        sourceCardId,
        timingId: event.eventType,
        eventId: event.eventId,
      }
    );
  }
  return state;
}
