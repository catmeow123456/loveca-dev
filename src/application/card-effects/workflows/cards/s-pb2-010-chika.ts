import { unitAliasIs } from '../../../effects/card-selectors.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import { S_PB2_010_LIVE_SUCCESS_OTHER_CYARON_DRAW_DISCARD_ABILITY_ID as LIVE_SUCCESS } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import type { EnqueueTriggeredCardEffectsForEnterWaitingRoom } from '../../runtime/enter-waiting-room-triggers.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { getAbilityEffectText } from '../../runtime/workflow-helpers.js';
import {
  finishDrawThenDiscardCardsWorkflow,
  startDrawThenDiscardCardsWorkflow,
} from '../shared/draw-then-discard.js';

const DISCARD_STEP = 'S_PB2_010_LIVE_SUCCESS_SELECT_DISCARD';
const isCyaron = unitAliasIs('CYaRon!');

export function registerSPb2010ChikaWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom;
}): void {
  registerPendingAbilityStarterHandler(
    LIVE_SUCCESS,
    (game, ability, options, { continuePendingCardEffects }) => {
      const sourceIsCurrent = isCurrentStageMemberAbilitySource(game, {
        ...ability,
        sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
      });
      const drawCount = getStageMemberCardIdsMatching(
        game,
        ability.controllerId,
        (card) => (!sourceIsCurrent || card.instanceId !== ability.sourceCardId) && isCyaron(card)
      ).length;
      return startDrawThenDiscardCardsWorkflow(game, {
        ability,
        effectText: getAbilityEffectText(LIVE_SUCCESS),
        drawCount,
        discardCount: 1,
        stepId: DISCARD_STEP,
        orderedResolution: options.orderedResolution === true,
        continuePendingCardEffects,
        confirmSelectionLabel: '放置入休息室',
      });
    }
  );
  registerActiveEffectStepHandler(
    LIVE_SUCCESS,
    DISCARD_STEP,
    (game, input, { continuePendingCardEffects }) =>
      finishDrawThenDiscardCardsWorkflow(
        game,
        input.selectedCardId ?? null,
        input.selectedCardIds,
        continuePendingCardEffects,
        deps.enqueueTriggeredCardEffects
      ),
    queryCardSelection
  );
}
