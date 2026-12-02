import {
  addAction,
  getCardActiveEffect,
  getOpponent,
  type ActiveEffectState,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import {
  collectLiveModifiers,
  getMemberEffectiveBladeCount,
} from '../../../../domain/rules/live-modifiers.js';
import { CardType, OrientationState } from '../../../../shared/types/enums.js';
import { typeIs } from '../../../effects/card-selectors.js';
import {
  createStageMemberOrientationTargetSelection,
  resolveStageMemberOrientationTargetSelection,
} from '../../../effects/stage-member-target-selection.js';
import { S_PB2_011_ON_ENTER_WAIT_LOWER_BLADE_OPPONENT_ABILITY_ID as ABILITY_ID } from '../../ability-ids.js';
import {
  getActiveEffectSourceLifecycleId,
  getPendingAbilitySourceLifecycleId,
  getStageMemberLifecycleId,
} from '../../runtime/ability-source-lifecycle.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import {
  enqueueMemberStateChangedTriggersFromOrientationResult,
  type EnqueueTriggeredCardEffectsForMemberStateChanged,
} from '../../runtime/member-state-changed-triggers.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { queryAbilitySourceMemberInformation } from '../../runtime/source-member-information.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { getAbilityEffectText } from '../../runtime/workflow-helpers.js';

const STEP_ID = 'S_PB2_011_SELECT_LOWER_BLADE_MEMBER';
const isMember = typeIs(CardType.MEMBER);

function getWaitSelection(
  game: GameState,
  ability: PendingAbilityState | ActiveEffectState,
  sourceLifecycleId: string,
  orderedResolution: boolean
): ActiveEffectState | null {
  const opponent = getOpponent(game, ability.controllerId);
  const source = queryAbilitySourceMemberInformation(game, { ...ability, sourceLifecycleId });
  if (!opponent || !source) return null;

  const liveModifiers = collectLiveModifiers(game);
  const selection = createStageMemberOrientationTargetSelection(game, {
    ability,
    effectText: getAbilityEffectText(ABILITY_ID),
    stepId: STEP_ID,
    stepText: '请选择对方舞台上1名持有的[ブレード]数量比此成员少的成员变为待机状态。',
    awaitingPlayerId: ability.controllerId,
    targetPlayerId: opponent.id,
    selector: isMember,
    statePredicate: (state, playerId, cardId) =>
      getMemberEffectiveBladeCount(state, playerId, cardId, liveModifiers) < source.effectiveBlade,
    targetOrientation: OrientationState.WAITING,
    selectionLabel: '选择要变为待机状态的成员',
    confirmSelectionLabel: '变为待机状态',
    orderedResolution,
    metadata: {
      targetLifecycles: Object.fromEntries(
        Object.values(opponent.memberSlots.slots)
          .filter((id): id is string => id !== null)
          .map((id) => [id, getStageMemberLifecycleId(game, id)])
      ),
    },
  });
  return selection.activeEffect ? { ...selection.activeEffect, sourceLifecycleId } : null;
}

export function registerSPb2011SakurauchiRikoWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForMemberStateChanged;
}): void {
  registerPendingAbilityStarterHandler(ABILITY_ID, (game, ability, options, context) => {
    const orderedResolution = options.orderedResolution === true;
    const lifecycleId = getPendingAbilitySourceLifecycleId(game, ability);
    const activeEffect = getWaitSelection(game, ability, lifecycleId, orderedResolution);
    if (!activeEffect) {
      const resolved = addAction(
        {
          ...game,
          pendingAbilities: game.pendingAbilities.filter((entry) => entry.id !== ability.id),
        },
        'RESOLVE_ABILITY',
        ability.controllerId,
        {
          pendingAbilityId: ability.id,
          abilityId: ABILITY_ID,
          sourceCardId: ability.sourceCardId,
          step: 'NO_LOWER_BLADE_TARGET',
        }
      );
      return context.continuePendingCardEffects(resolved, orderedResolution);
    }

    return startPendingActiveEffect(game, {
      ability,
      playerId: ability.controllerId,
      activeEffect,
      actionPayload: {
        sourceCardId: ability.sourceCardId,
        step: 'START_SELECT_LOWER_BLADE_MEMBER',
      },
    });
  });

  registerActiveEffectStepHandler(
    ABILITY_ID,
    STEP_ID,
    (game, input, context) => {
      const effect = getCardActiveEffect(game);
      const targetId = input.selectedCardId;
      if (!effect || !targetId || !effect.selectableCardIds?.includes(targetId)) return game;

      const orderedResolution = effect.metadata?.orderedResolution === true;
      const current = getWaitSelection(
        game,
        effect,
        getActiveEffectSourceLifecycleId(game, effect),
        orderedResolution
      );
      const targetLifecycles = effect.metadata?.targetLifecycles as
        Readonly<Record<string, string>> | undefined;
      const change =
        current && targetLifecycles?.[targetId] === getStageMemberLifecycleId(game, targetId)
          ? resolveStageMemberOrientationTargetSelection(game, current, targetId)
          : null;

      if (!change?.changed && current) {
        return { ...game, activeEffect: { ...effect, ...current } };
      }

      const recordResolution = (state: GameState) =>
        addAction({ ...state, activeEffect: null }, 'RESOLVE_ABILITY', effect.controllerId, {
          pendingAbilityId: effect.id,
          abilityId: ABILITY_ID,
          sourceCardId: effect.sourceCardId,
          step: change?.changed ? 'WAIT_LOWER_BLADE_OPPONENT' : 'NO_LOWER_BLADE_TARGET',
          ...(change?.changed ? { targetCardId: targetId } : {}),
        });
      const resolved = change?.changed
        ? enqueueMemberStateChangedTriggersFromOrientationResult(
            game,
            change,
            deps.enqueueTriggeredCardEffects,
            { prepareGameStateBeforeEnqueue: recordResolution }
          ).gameState
        : recordResolution(game);
      return context.continuePendingCardEffects(resolved, orderedResolution);
    },
    queryCardSelection
  );
}
