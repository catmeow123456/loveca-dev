import {
  addAction,
  getCardById,
  getStageMemberObservations,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { TriggerCondition } from '../../../../shared/types/enums.js';
import { getMemberEffectiveCost } from '../../../effects/conditions.js';
import { CardAbilityCategory, CardAbilitySourceZone } from '../../ability-definition-types.js';
import { SP_AD1_002_AUTO_HIGH_COST_MEMBER_MOVED_GAIN_TWO_BLADE_ABILITY_ID as ABILITY_ID } from '../../ability-ids.js';
import { getImplementedQueuedAbilityDefinitionsForCardCode } from '../../definitions/lookup.js';
import { hasAbilityInstance } from '../../runtime/ability-instance.js';
import { canUseAbilityThisTurn } from '../../runtime/ability-turn-limit.js';
import { addBladeLiveModifierForSourceMember } from '../../runtime/actions.js';
import {
  appendTriggeredAbility,
  recordTriggeredAbility,
} from '../../runtime/enqueue-pending-ability.js';
import {
  registerMemberSlotMovedObserver,
  type MemberSlotMovedObserverContext,
} from '../../runtime/member-slot-moved-observers.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import {
  recordAbilityUseForContext,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

export function registerSpAd1002ShikiWorkflowHandlers(): void {
  registerMemberSlotMovedObserver(enqueueShikiOnMove);
  registerManualConfirmablePendingAbilityStarterHandler(
    ABILITY_ID,
    (game, ability, options, context) => {
      // The moving member qualified at trigger time. Only Shiki's own instance must remain.
      const reward = isCurrentStageMemberAbilitySource(game, ability)
        ? addBladeLiveModifierForSourceMember(game, {
            playerId: ability.controllerId,
            sourceCardId: ability.sourceCardId,
            abilityId: ABILITY_ID,
            amount: 2,
          })
        : null;
      const state = recordAbilityUseForContext(reward?.gameState ?? game, ability.controllerId, {
        ...ability,
        pendingAbilityId: ability.id,
      });
      return context.continuePendingCardEffects(
        addAction(
          {
            ...state,
            pendingAbilities: state.pendingAbilities.filter((pending) => pending.id !== ability.id),
          },
          'RESOLVE_ABILITY',
          ability.controllerId,
          {
            pendingAbilityId: ability.id,
            abilityId: ABILITY_ID,
            sourceCardId: ability.sourceCardId,
            step: reward ? 'HIGH_COST_MEMBER_MOVED_GAIN_TWO_BLADE' : 'SOURCE_OBJECT_NOT_ON_STAGE',
            moveEventId: ability.eventIds[0],
            movedCardId: ability.metadata?.movedCardId,
            bladeBonus: reward?.bladeBonus ?? 0,
          }
        ),
        options.orderedResolution === true
      );
    }
  );
}

function enqueueShikiOnMove(
  game: GameState,
  { events }: MemberSlotMovedObserverContext
): GameState {
  if (!events.length) return game;
  const stage = getStageMemberObservations(game);
  const observers = stage.filter(({ sourceCardId, sourceSlot }) =>
    getImplementedQueuedAbilityDefinitionsForCardCode(
      getCardById(game, sourceCardId)?.data.cardCode,
      {
        category: CardAbilityCategory.AUTO,
        sourceZone: CardAbilitySourceZone.STAGE_MEMBER,
        triggerCondition: TriggerCondition.ON_MEMBER_SLOT_MOVED,
        sourceSlot,
      }
    ).some((definition) => definition.abilityId === ABILITY_ID)
  );
  if (!observers.length) return game;

  let state = game;
  for (const event of events) {
    const { controllerId, cardInstanceId, fromSlot, toSlot } = event;
    if (
      fromSlot === toSlot ||
      !stage.some(
        (entry) => entry.playerId === controllerId && entry.sourceCardId === cardInstanceId
      ) ||
      getMemberEffectiveCost(game, controllerId, cardInstanceId) < 15
    )
      continue;

    for (const { playerId, sourceCardId, sourceSlot } of observers) {
      if (playerId !== controllerId) continue;
      const id = `${ABILITY_ID}:${sourceCardId}:${event.eventId}`;
      if (
        !canUseAbilityThisTurn(state, playerId, ABILITY_ID, sourceCardId) ||
        hasAbilityInstance(state, id)
      )
        continue;

      const pending: PendingAbilityState = {
        id,
        abilityId: ABILITY_ID,
        controllerId,
        sourceCardId,
        sourceSlot,
        mandatory: true,
        timingId: TriggerCondition.ON_MEMBER_SLOT_MOVED,
        eventIds: [event.eventId],
        metadata: { movedCardId: cardInstanceId, fromSlot, toSlot },
      };
      state = recordTriggeredAbility(
        { ...state, pendingAbilities: appendTriggeredAbility(state, pending) },
        'TRIGGER_ABILITY',
        controllerId,
        {
          pendingAbilityId: id,
          abilityId: ABILITY_ID,
          sourceCardId,
          sourceSlot,
          timingId: pending.timingId,
          eventIds: pending.eventIds,
          ...pending.metadata,
        }
      );
    }
  }
  return state;
}
