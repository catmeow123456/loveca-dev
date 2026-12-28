import { ZoneType } from '../../../../shared/types/enums.js';
import { SP_BP9_011_ON_ENTER_STACK_DECK_TOP_ABILITY_ID as ENTER } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { stackMainDeckTopBelowStageMember } from '../../runtime/member-below-movement.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import {
  completeCardEffect,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

export function registerSpBp9011TomariWorkflowHandlers(): void {
  registerManualConfirmablePendingAbilityStarterHandler(
    ENTER,
    (game, ability, options, context) => {
      const current = isCurrentStageMemberAbilitySource(game, {
        ...ability,
        sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
      });
      const result = current
        ? stackMainDeckTopBelowStageMember(game, ability.controllerId, ability.sourceCardId, {
            kind: 'CARD_EFFECT',
            playerId: ability.controllerId,
            sourceCardId: ability.sourceCardId,
            abilityId: ability.abilityId,
            pendingAbilityId: ability.id,
          })
        : null;
      return context.continuePendingCardEffects(
        completeCardEffect(
          result?.gameState ?? game,
          ability,
          result ? 'STACK_DECK_TOP_BELOW_MEMBER' : 'NO_PLACEMENT',
          result
            ? {
                hostCardId: ability.sourceCardId,
                stackedCardId: result.movedCardId,
                fromZone: ZoneType.MAIN_DECK,
              }
            : {}
        ),
        options.orderedResolution === true
      );
    }
  );
}
