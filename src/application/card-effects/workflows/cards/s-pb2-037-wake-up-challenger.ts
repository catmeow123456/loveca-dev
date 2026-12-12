import { addAction } from '../../../../domain/entities/game.js';
import { OrientationState } from '../../../../shared/types/enums.js';
import { getMemberEffectiveCost } from '../../../effects/conditions.js';
import { setMembersOrientation } from '../../../effects/member-state.js';
import { getStageMemberCardIdsByOrientation } from '../../../effects/stage-targets.js';
import { S_PB2_037_LIVE_START_ACTIVATE_LOW_COST_MEMBERS_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import {
  enqueueMemberStateChangedTriggersFromOrientationResult,
  type EnqueueTriggeredCardEffectsForMemberStateChanged,
} from '../../runtime/member-state-changed-triggers.js';
import { registerManualConfirmablePendingAbilityStarterHandler } from '../../runtime/workflow-helpers.js';

export function registerSPb2037WakeUpChallengerWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForMemberStateChanged;
}): void {
  registerManualConfirmablePendingAbilityStarterHandler(
    ABILITY,
    (game, ability, options, context) => {
      const playerId = ability.controllerId;
      const targets = getStageMemberCardIdsByOrientation(
        game,
        playerId,
        OrientationState.WAITING
      ).filter((id) => getMemberEffectiveCost(game, playerId, id) <= 4);
      const state = {
        ...game,
        pendingAbilities: game.pendingAbilities.filter((pending) => pending.id !== ability.id),
      };
      const source = {
        pendingAbilityId: ability.id,
        abilityId: ABILITY,
        sourceCardId: ability.sourceCardId,
      };
      const orientation = setMembersOrientation(state, playerId, targets, OrientationState.ACTIVE, {
        kind: 'CARD_EFFECT',
        playerId,
        ...source,
      });
      if (!orientation) return game;
      const resolved = enqueueMemberStateChangedTriggersFromOrientationResult(
        state,
        orientation,
        deps.enqueueTriggeredCardEffects,
        {
          prepareGameStateBeforeEnqueue: (current, result, events) =>
            addAction(current, 'RESOLVE_ABILITY', playerId, {
              ...source,
              step: 'ACTIVATE_LOW_COST_MEMBERS',
              activatedMemberCardIds: result.updatedMemberCardIds,
              memberStateChangedEventIds: events.map((event) => event.eventId),
            }),
        }
      );
      return context.continuePendingCardEffects(
        resolved.gameState,
        options.orderedResolution === true
      );
    }
  );
}
