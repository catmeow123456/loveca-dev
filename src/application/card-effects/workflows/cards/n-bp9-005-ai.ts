import {
  getCardActiveEffect,
  getCardById,
  type GameState,
  type ActiveEffectState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import {
  addBladeLiveModifierForTargetMember,
  addMemberCostSetLiveModifierForMember,
} from '../../../../domain/rules/live-modifiers.js';
import { getCanonicalMemberNameCandidates } from '../../../../shared/utils/card-identity.js';
import { unitAliasIs } from '../../../effects/card-selectors.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import { N_BP9_005_LIVE_START_DIVERDIVA_CHOICES_ABILITY_ID as ID } from '../../ability-ids.js';
import {
  getPendingAbilitySourceLifecycleId,
  getStageMemberLifecycleId,
} from '../../runtime/ability-source-lifecycle.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import { isDirectOrGrantedTriggeredAbilitySource } from '../../runtime/granted-member-below-abilities.js';
import { queryCardSelection, queryOptionSelection } from '../../runtime/selection-query.js';
import { queryAbilitySourceMemberInformation } from '../../runtime/source-member-information.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import {
  registerActiveEffectStepHandler,
  type ActiveEffectStepHandlerContext,
} from '../../runtime/step-registry.js';
import { completeCardEffect, getAbilityEffectText } from '../../runtime/workflow-helpers.js';

const CHOOSE = 'N_BP9_005_CHOOSE';
const TARGET = 'N_BP9_005_TARGET';
const diva = unitAliasIs('DiverDiva');
const branches = [
  { id: 'COST', text: '使其他1名『DiverDiva』成员的费用与此成员相同' },
  { id: 'BLADE', text: '使1名『DiverDiva』成员获得[ブレード]' },
] as const;
type Branch = (typeof branches)[number]['id'];
type Source = PendingAbilityState | ActiveEffectState;

function valid(game: GameState, source: Source) {
  return isDirectOrGrantedTriggeredAbilitySource(game, source, ['PL!N-bp9-005']);
}

function targets(game: GameState, source: Source, branch: Branch) {
  return getStageMemberCardIdsMatching(game, source.controllerId, diva).filter(
    (id) =>
      branch === 'BLADE' ||
      id !== source.sourceCardId ||
      getStageMemberLifecycleId(game, id) !== source.sourceLifecycleId
  );
}

function choiceCount(game: GameState, source: PendingAbilityState) {
  const names = new Set(
    getCanonicalMemberNameCandidates(getCardById(game, source.sourceCardId)!.data)
  );
  return getStageMemberCardIdsMatching(game, source.controllerId, diva).some((id) => {
    const other = getCanonicalMemberNameCandidates(getCardById(game, id)!.data);
    return other.length > 0 && other.every((name) => !names.has(name));
  })
    ? 2
    : 1;
}

function choose(
  game: GameState,
  source: Source,
  total: number,
  round: number,
  orderedResolution: boolean
) {
  return startPendingActiveEffect(game, {
    ability: source,
    playerId: source.controllerId,
    activeEffect: {
      id: source.id,
      abilityId: ID,
      sourceCardId: source.sourceCardId,
      controllerId: source.controllerId,
      abilityInstanceId: source.abilityInstanceId,
      sourceLifecycleId: source.sourceLifecycleId,
      effectText: getAbilityEffectText(ID),
      awaitingPlayerId: source.controllerId,
      stepId: CHOOSE,
      stepText:
        total === 2 ? '请选择第' + round + '/2项效果。可以重复选择相同的选项。' : '请选择1项效果。',
      effectChoice: {
        mode: 'SINGLE',
        options: branches.map((option) => ({ ...option, selectable: true })),
        minSelections: 1,
        maxSelections: 1,
        publicConfirmation: true,
      },
      canSkipSelection: false,
      metadata: {
        total,
        round,
        orderedResolution,
        grantingMemberBelowCardId: source.metadata?.grantingMemberBelowCardId,
      },
    },
    actionPayload: { step: CHOOSE, sourceCardId: source.sourceCardId, total, round },
  });
}

function finishRound(
  game: GameState,
  effect: ActiveEffectState,
  branch: Branch,
  context: ActiveEffectStepHandlerContext,
  result: Record<string, unknown>
) {
  const ordered = effect.metadata?.orderedResolution === true;
  const { total, round } = effect.metadata!;
  const state = completeCardEffect(game, effect, 'RESOLVE_DIVERDIVA_CHOICE', {
    selectedOptionId: branch,
    total,
    round,
    ...result,
  });
  if (round === 1 && total === 2) return choose(state, effect, 2, 2, ordered);
  return context.continuePendingCardEffects(state, ordered);
}

export function registerNBp9005AiWorkflowHandlers(): void {
  registerPendingAbilityStarterHandler(ID, (game, ability, options, context) => {
    const ordered = options.orderedResolution === true;
    if (!valid(game, ability))
      return context.continuePendingCardEffects(
        completeCardEffect(game, ability, 'INVALID_SOURCE'),
        ordered
      );
    const source = {
      ...ability,
      sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
    };
    return choose(game, source, choiceCount(game, source), 1, ordered);
  });

  registerActiveEffectStepHandler(
    ID,
    CHOOSE,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const branch = branches.find(
        (b) => b.id === (input.selectedEffectOptionIds?.[0] ?? input.selectedOptionId)
      )?.id;
      if (!branch) return game;
      if (!valid(game, effect))
        return context.continuePendingCardEffects(
          completeCardEffect(game, effect, 'INVALID_SOURCE'),
          effect.metadata?.orderedResolution === true
        );
      const ids = targets(game, effect, branch);
      if (!ids.length) return finishRound(game, effect, branch, context, { reason: 'NO_TARGET' });
      const cost = branch === 'COST';
      return startPendingActiveEffect(game, {
        ability: effect,
        playerId: effect.controllerId,
        activeEffect: {
          ...effect,
          stepId: TARGET,
          effectChoice: undefined,
          stepText: cost
            ? '请选择自己舞台上1名其他『DiverDiva』成员，使其费用与此成员相同。'
            : '请选择自己舞台上1名『DiverDiva』成员获得[ブレード]。',
          selectableCardIds: ids,
          selectableCardVisibility: 'PUBLIC',
          selectableCardMode: 'SINGLE',
          selectionLabel: cost ? '选择要变更费用的成员' : '选择获得[ブレード]的成员',
          confirmSelectionLabel: cost ? '变更费用' : '获得[ブレード]',
          metadata: {
            total: effect.metadata?.total,
            round: effect.metadata?.round,
            orderedResolution: effect.metadata?.orderedResolution,
            grantingMemberBelowCardId: effect.metadata?.grantingMemberBelowCardId,
            branch,
            targetLifecycles: Object.fromEntries(
              ids.map((id) => [id, getStageMemberLifecycleId(game, id)])
            ),
          },
        },
        actionPayload: {
          step: TARGET,
          sourceCardId: effect.sourceCardId,
          selectedOptionId: branch,
          selectableCardIds: ids,
        },
      });
    },
    queryOptionSelection
  );

  registerActiveEffectStepHandler(
    ID,
    TARGET,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const target = input.selectedCardId;
      const branch = effect.metadata?.branch;
      if (
        !target ||
        !effect.selectableCardIds?.includes(target) ||
        (branch !== 'BLADE' && branch !== 'COST')
      )
        return game;
      const lifecycles = effect.metadata?.targetLifecycles as Record<string, string>;
      if (
        !valid(game, effect) ||
        !targets(game, effect, branch).includes(target) ||
        lifecycles[target] !== getStageMemberLifecycleId(game, target)
      )
        return finishRound(game, effect, branch, context, { reason: 'STALE_TARGET' });
      const options = {
        playerId: effect.controllerId,
        sourceCardId: effect.sourceCardId,
        abilityId: ID,
      };
      if (branch === 'BLADE') {
        const result = addBladeLiveModifierForTargetMember(game, {
          ...options,
          targetMemberCardId: target,
          countDelta: 1,
        });
        return finishRound(result?.gameState ?? game, effect, branch, context, {
          targetMemberCardId: target,
          bladeBonus: result?.bladeBonus ?? 0,
        });
      }
      const info = effect.sourceLifecycleId
        ? queryAbilitySourceMemberInformation(game, {
            ...effect,
            sourceLifecycleId: effect.sourceLifecycleId,
          })
        : null;
      if (!info)
        return finishRound(game, effect, branch, context, {
          reason: 'SOURCE_INFORMATION_UNAVAILABLE',
        });
      const result = addMemberCostSetLiveModifierForMember(game, {
        ...options,
        memberCardId: target,
        setTo: info.effectiveCost,
      });
      return finishRound(result?.gameState ?? game, effect, branch, context, {
        targetMemberCardId: target,
        setTo: result?.setTo,
      });
    },
    queryCardSelection
  );
}
