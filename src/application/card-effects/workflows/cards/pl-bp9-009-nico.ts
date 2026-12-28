import {
  getCardActiveEffect,
  getOpponent,
  type GameState,
  type PendingAbilityState,
  type ActiveEffectState,
} from '../../../../domain/entities/game.js';
import { CardType } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { typeIs } from '../../../effects/card-selectors.js';
import { memberOriginalBladeLte, memberOriginalHeartLte } from '../../../effects/stage-targets.js';
import {
  PL_BP9_009_ON_ENTER_CHOOSE_ORIGINAL_WAIT_ABILITY_ID as ENTER,
  PL_BP9_009_LIVE_START_CHOOSE_ORIGINAL_WAIT_ABILITY_ID as START,
} from '../../ability-ids.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import { isDirectOrGrantedTriggeredAbilitySource } from '../../runtime/granted-member-below-abilities.js';
import type { EnqueueTriggeredCardEffectsForMemberStateChanged } from '../../runtime/member-state-changed-triggers.js';
import { getAbilityTemplateCardCode } from '../../runtime/on-enter-ability-invocation.js';
import { queryCardSelection, queryOptionSelection } from '../../runtime/selection-query.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { completeCardEffect, getAbilityEffectText } from '../../runtime/workflow-helpers.js';
import {
  createOpponentWaitTargetSelection,
  finishOpponentWaitTargetWorkflow,
  type OpponentWaitTargetWorkflowConfig,
} from '../shared/opponent-wait-target.js';

const CHOOSE = 'PL_BP9_009_CHOOSE';
const SOURCE = 'PL!-bp9-009';
function valid(game: GameState, source: PendingAbilityState | ActiveEffectState) {
  return source.abilityId === ENTER && source.onEnterInvocation
    ? cardCodeMatchesBase(getAbilityTemplateCardCode(game, source), SOURCE)
    : isDirectOrGrantedTriggeredAbilitySource(game, source, [SOURCE]);
}

export function registerPlBp9009NicoWorkflowHandlers(deps: {
  enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForMemberStateChanged;
}): void {
  for (const abilityId of [ENTER, START]) {
    const branches = [
      { id: 'BLADE', label: '[ブレード]', predicate: memberOriginalBladeLte(2) },
      { id: 'HEART', label: 'HEART', predicate: memberOriginalHeartLte(2) },
    ].map(({ id, label, predicate }) => ({
      id,
      text: `将对方原本持有的${label}数量小于等于2的1名成员变为待机状态`,
      target: {
        abilityId,
        effectTextAbilityId: abilityId,
        stepId: 'PL_BP9_009_WAIT_' + id,
        stepText: `请选择对方舞台上1名原本持有的${label}数量小于等于2的成员变为待机状态。`,
        selectionLabel: '选择要变为待机状态的成员',
        selector: typeIs(CardType.MEMBER),
        statePredicate: predicate,
        startActionStep: 'SELECT_OPPONENT_MEMBER',
        trackTargetLifecycle: true,
        consumeStaleSelectionAsNoOp: true,
      } satisfies OpponentWaitTargetWorkflowConfig,
    }));
    registerPendingAbilityStarterHandler(abilityId, (game, ability, options, context) => {
      const orderedResolution = options.orderedResolution === true;
      if (!valid(game, ability))
        return context.continuePendingCardEffects(
          completeCardEffect(game, ability, 'INVALID_SOURCE'),
          orderedResolution
        );
      return startPendingActiveEffect(game, {
        ability,
        playerId: ability.controllerId,
        activeEffect: {
          id: ability.id,
          abilityId,
          sourceCardId: ability.sourceCardId,
          controllerId: ability.controllerId,
          awaitingPlayerId: ability.controllerId,
          effectText: getAbilityEffectText(abilityId),
          stepId: CHOOSE,
          stepText: '请选择1项效果。',
          effectChoice: {
            mode: 'SINGLE',
            options: branches.map(({ id, text }) => ({ id, text, selectable: true })),
            minSelections: 1,
            maxSelections: 1,
            publicConfirmation: true,
          },
          canSkipSelection: false,
          metadata: { orderedResolution, sourceSlot: ability.sourceSlot },
        },
        actionPayload: { sourceCardId: ability.sourceCardId, step: CHOOSE },
      });
    });
    registerActiveEffectStepHandler(
      abilityId,
      CHOOSE,
      (game, input, context) => {
        const effect = getCardActiveEffect(game)!;
        const ordered = effect.metadata?.orderedResolution === true;
        const choice = input.selectedEffectOptionIds?.[0] ?? input.selectedOptionId;
        const branch = branches.find((b) => b.id === choice);
        const opponent = getOpponent(game, effect.controllerId);
        if (!branch || !opponent) return game;
        if (!valid(game, effect))
          return context.continuePendingCardEffects(
            completeCardEffect(game, effect, 'INVALID_SOURCE'),
            ordered
          );
        const selection = createOpponentWaitTargetSelection(
          game,
          {
            ...effect,
            sourceSlot: effect.metadata?.sourceSlot as PendingAbilityState['sourceSlot'],
          },
          opponent.id,
          branch.target,
          ordered
        );
        if (!selection.activeEffect)
          return context.continuePendingCardEffects(
            completeCardEffect(game, effect, 'NO_OPPONENT_TARGET', { selectedOptionId: choice }),
            ordered
          );
        return startPendingActiveEffect(game, {
          ability: effect,
          playerId: effect.controllerId,
          activeEffect: selection.activeEffect,
          actionPayload: {
            sourceCardId: effect.sourceCardId,
            step: branch.target.startActionStep,
            selectedOptionId: choice,
            targetPlayerId: opponent.id,
          },
        });
      },
      queryOptionSelection
    );
    for (const { target } of branches) {
      registerActiveEffectStepHandler(
        abilityId,
        target.stepId,
        (game, input, context) => {
          const effect = getCardActiveEffect(game)!;
          if (!valid(game, effect))
            return context.continuePendingCardEffects(
              completeCardEffect(game, effect, 'INVALID_SOURCE'),
              effect.metadata?.orderedResolution === true
            );
          return finishOpponentWaitTargetWorkflow(
            game,
            input.selectedCardId ?? null,
            target,
            context.continuePendingCardEffects,
            deps.enqueueTriggeredCardEffects
          );
        },
        queryCardSelection
      );
    }
  }
}
