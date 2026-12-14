import {
  addAction,
  getCardActiveEffect,
  type ActiveEffectState,
  type GameState,
} from '../../../../domain/entities/game.js';
import { addHeartLiveModifierForTargetMember } from '../../../../domain/rules/live-modifiers.js';
import type { HeartColor } from '../../../../shared/types/enums.js';
import { queryOptionSelection } from '../../runtime/selection-query.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';

/** After paying one discard, choose one color for every matching stage member. */
export interface StageMembersHeartChoice {
  readonly abilityId: string;
  readonly stepId: string;
  readonly resultStep: string;
  readonly recipients: string;
  readonly options: readonly { readonly id: HeartColor; readonly label: string }[];
  readonly getTargetMemberIds: (game: GameState, effect: ActiveEffectState) => readonly string[];
}

export function startStageMembersHeartChoice(
  game: GameState,
  effect: ActiveEffectState,
  discardedCardId: string,
  choice: StageMembersHeartChoice
): GameState {
  const activeEffect: ActiveEffectState = {
    id: effect.id,
    abilityId: effect.abilityId,
    sourceCardId: effect.sourceCardId,
    sourceLifecycleId: effect.sourceLifecycleId,
    controllerId: effect.controllerId,
    awaitingPlayerId: effect.controllerId,
    effectText: effect.effectText,
    stepId: choice.stepId,
    stepText: '请选择1种 Heart 颜色。',
    effectChoice: {
      mode: 'SINGLE',
      options: choice.options.map(({ id, label }) => ({
        id,
        text: `${choice.recipients}获得${label}。`,
      })),
      minSelections: 1,
      maxSelections: 1,
      publicConfirmation: true,
    },
    selectionLabel: '选择 Heart 颜色',
    confirmSelectionLabel: '获得Heart',
    canSkipSelection: false,
    metadata: { orderedResolution: effect.metadata?.orderedResolution === true, discardedCardId },
  };
  return addAction({ ...game, activeEffect }, 'RESOLVE_ABILITY', effect.controllerId, {
    pendingAbilityId: effect.id,
    abilityId: effect.abilityId,
    sourceCardId: effect.sourceCardId,
    step: 'DISCARD_SELECT_HEART',
    discardedCardId,
    selectableOptionIds: choice.options.map(({ id }) => id),
  });
}

export function registerStageMembersHeartChoice(choice: StageMembersHeartChoice): void {
  registerActiveEffectStepHandler(
    choice.abilityId,
    choice.stepId,
    (game, input, context) => {
      const effect = getCardActiveEffect(game);
      const selected = choice.options.find(({ id }) => id === input.selectedOptionId);
      if (!effect || !selected) return game;

      // Re-evaluate after the public choice display, even when nobody will gain a Heart.
      const targetMemberCardIds = choice.getTargetMemberIds(game, effect);
      const hearts = [{ color: selected.id, count: 1 }];
      let state: GameState = { ...game, activeEffect: null };
      for (const targetMemberCardId of targetMemberCardIds) {
        const result = addHeartLiveModifierForTargetMember(state, {
          playerId: effect.controllerId,
          targetMemberCardId,
          sourceCardId: effect.sourceCardId,
          abilityId: effect.abilityId,
          hearts,
        });
        if (!result) return game;
        state = result.gameState;
      }
      return context.continuePendingCardEffects(
        addAction(state, 'RESOLVE_ABILITY', effect.controllerId, {
          pendingAbilityId: effect.id,
          abilityId: effect.abilityId,
          sourceCardId: effect.sourceCardId,
          step: targetMemberCardIds.length
            ? choice.resultStep
            : 'CHOOSE_HEART_NO_TARGET_AFTER_COST',
          discardedCardId: effect.metadata?.discardedCardId,
          selectedHeartColor: selected.id,
          selectedHeartLabel: selected.label,
          targetMemberCardIds,
          heartBonus: targetMemberCardIds.length ? hearts : [],
        }),
        effect.metadata?.orderedResolution === true
      );
    },
    queryOptionSelection
  );
}
