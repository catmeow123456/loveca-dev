import {
  addAction,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { getMemberCount } from '../../../../domain/entities/player.js';
import { PR_ON_ENTER_FEWER_THAN_THREE_RETURN_SELF_ABILITY_ID } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import {
  returnStageMemberToHandAndEnqueueTriggers,
  type EnqueueStageMemberReturnTriggers,
} from '../../runtime/return-stage-member-to-hand.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import {
  getAbilityEffectText,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

function getReturnContext(game: GameState, ability: PendingAbilityState) {
  const player = getPlayerById(game, ability.controllerId);
  const memberCount = player ? getMemberCount(player) : 0;
  const shouldReturn =
    memberCount < 3 &&
    isCurrentStageMemberAbilitySource(game, {
      ...ability,
      sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
    });
  return { memberCount, shouldReturn };
}

export function registerOnEnterFewerThanThreeReturnSelfWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueStageMemberReturnTriggers;
}): void {
  registerManualConfirmablePendingAbilityStarterHandler(
    PR_ON_ENTER_FEWER_THAN_THREE_RETURN_SELF_ABILITY_ID,
    (game, ability, options, { continuePendingCardEffects }) => {
      const { memberCount, shouldReturn } = getReturnContext(game, ability);
      const state = {
        ...game,
        pendingAbilities: game.pendingAbilities.filter((pending) => pending.id !== ability.id),
      };
      const returned = shouldReturn
        ? returnStageMemberToHandAndEnqueueTriggers(
            state,
            ability.controllerId,
            ability.sourceCardId,
            deps.enqueueTriggeredCardEffects
          )
        : null;
      return continuePendingCardEffects(
        addAction(returned?.gameState ?? state, 'RESOLVE_ABILITY', ability.controllerId, {
          pendingAbilityId: ability.id,
          abilityId: ability.abilityId,
          sourceCardId: ability.sourceCardId,
          memberCount,
          returnedToHand: returned !== null,
        }),
        options.orderedResolution === true
      );
    },
    (game, ability) => {
      const { memberCount, shouldReturn } = getReturnContext(game, ability);
      return {
        effectText: `${getAbilityEffectText(ability.abilityId)}（自己舞台上有${memberCount}名成员，条件${memberCount < 3 ? '满足' : '未满足'}，${shouldReturn ? '将此成员放回手牌' : '不放回手牌'}。）`,
      };
    }
  );
}
