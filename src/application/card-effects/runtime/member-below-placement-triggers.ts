import { isMemberCardData } from '../../../domain/entities/card.js';
import {
  emitGameEvent,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../domain/entities/game.js';
import {
  createMemberPlacedBelowMemberEvent,
  type MemberPlacedBelowMemberEvent,
} from '../../../domain/events/game-events.js';
import { TriggerCondition } from '../../../shared/types/enums.js';
import { cardBelongsToGroup } from '../../../shared/utils/card-identity.js';
import { canUseAbilityThisTurn } from './ability-turn-limit.js';
import { capturePendingAbilitySourceLifecycles } from './ability-source-lifecycle.js';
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
  const moved = getCardById(game, placement.movedCardId);
  const slots = getPlayerById(game, placement.playerId)?.memberSlots;
  if (
    !moved ||
    !isMemberCardData(moved.data) ||
    slots?.slots[placement.targetSlot] !== placement.hostCardId ||
    !slots.memberBelow[placement.targetSlot].includes(placement.movedCardId)
  )
    return game;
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
  for (const [sourceCardId, sourceZone] of [
    [event.movedCardId, CardAbilitySourceZone.MEMBER_BELOW],
    [event.hostCardId, CardAbilitySourceZone.STAGE_MEMBER],
  ] as const) {
    const definitions = getImplementedQueuedAbilityDefinitionsForCardCode(
      getCardById(state, sourceCardId)?.data.cardCode,
      {
        category: CardAbilityCategory.AUTO,
        sourceZone,
        triggerCondition: TriggerCondition.ON_MEMBER_PLACED_BELOW_MEMBER,
        sourceSlot: event.targetSlot,
      }
    );
    for (const {
      abilityId,
      placedMemberGroupAlias,
      skipQueueWhenTurnLimitReached,
    } of definitions) {
      if (placedMemberGroupAlias && !cardBelongsToGroup(moved.data, placedMemberGroupAlias))
        continue;
      if (
        skipQueueWhenTurnLimitReached &&
        !canUseAbilityThisTurn(state, event.playerId, abilityId, sourceCardId)
      )
        continue;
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
  }
  return capturePendingAbilitySourceLifecycles(state);
}
