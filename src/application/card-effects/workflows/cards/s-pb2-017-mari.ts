import {
  addAction,
  getCardActiveEffect,
  getOpponent,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import {
  addHeartLiveModifierForSourceMember,
  addLiveModifier,
} from '../../../../domain/rules/live-modifiers.js';
import { CardType, HeartColor } from '../../../../shared/types/enums.js';
import { and, typeIs, unitAliasIs } from '../../../effects/card-selectors.js';
import { hasStageMemberMatching } from '../../../effects/conditions.js';
import {
  S_PB2_017_GRANTED_OPPONENT_PERFORMANCE_END_CLEAR_REMAINING_HEARTS_ABILITY_ID as GRANTED,
  S_PB2_017_ON_ENTER_DRAW_OR_GAIN_BLUE_HEART_ABILITY_ID as ON_ENTER,
} from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { clearRemainingHeartsForPlayer, drawCardsForPlayer } from '../../runtime/actions.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import { queryOptionSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

const CHOOSE = 'S_PB2_017_CHOOSE_EFFECT';
const DRAW = 'draw-one';
const GAIN = 'gain-blue-heart-and-auto';
const guiltyKissMember = and(typeIs(CardType.MEMBER), unitAliasIs('Guilty Kiss'));

export function registerSPb2017MariWorkflowHandlers(): void {
  registerPendingAbilityStarterHandler(ON_ENTER, (game, ability, options, runtime) => {
    const { controllerId, sourceCardId } = ability;
    const orderedResolution = options.orderedResolution === true;
    if (
      !hasStageMemberMatching(game, controllerId, guiltyKissMember, { excludeCardId: sourceCardId })
    ) {
      return runtime.continuePendingCardEffects(
        finish(game, ability, { step: 'NO_OTHER_GUILTY_KISS_MEMBER' }),
        orderedResolution
      );
    }
    const sourceLifecycleId = getPendingAbilitySourceLifecycleId(game, ability);
    const canGain = isCurrentStageMemberAbilitySource(game, { ...ability, sourceLifecycleId });
    const choices = [
      { id: DRAW, text: '抽１张卡。', selectable: true },
      {
        id: GAIN,
        text: `LIVE结束时为止，获得[青ハート]和，「${getAbilityEffectText(GRANTED)}」。`,
        selectable: canGain,
      },
    ];
    return startPendingActiveEffect(game, {
      ability,
      playerId: controllerId,
      activeEffect: {
        id: ability.id,
        abilityId: ON_ENTER,
        sourceCardId,
        sourceLifecycleId,
        controllerId,
        awaitingPlayerId: controllerId,
        effectText: getAbilityEffectText(ON_ENTER),
        stepId: CHOOSE,
        stepText: '请选择要结算的1项效果。',
        selectableOptions: choices
          .filter((choice) => choice.selectable)
          .map(({ id, text }) => ({ id, label: text })),
        effectChoice: {
          mode: 'SINGLE',
          minSelections: 1,
          maxSelections: 1,
          options: choices,
          publicConfirmation: true,
        },
        canSkipSelection: false,
        metadata: { orderedResolution },
      },
      actionPayload: { sourceCardId, step: 'CHOOSE_EFFECT' },
    });
  });

  registerActiveEffectStepHandler(
    ON_ENTER,
    CHOOSE,
    (game, input, runtime) => {
      const effect = getCardActiveEffect(game);
      const choice = input.selectedOptionId;
      if (!effect || !effect.selectableOptions?.some(({ id }) => id === choice)) return game;
      const { controllerId, sourceCardId, sourceLifecycleId } = effect;
      const ordered = effect.metadata?.orderedResolution === true;
      if (choice === DRAW) {
        const draw = drawCardsForPlayer(game, controllerId, 1);
        return runtime.continuePendingCardEffects(
          finish(draw?.gameState ?? game, effect, {
            step: 'DRAW_ONE',
            drawnCount: draw?.drawnCardIds.length ?? 0,
          }),
          ordered
        );
      }
      const heart =
        sourceLifecycleId && isCurrentStageMemberAbilitySource(game, effect)
          ? addHeartLiveModifierForSourceMember(game, {
              playerId: controllerId,
              sourceCardId,
              abilityId: ON_ENTER,
              hearts: [{ color: HeartColor.BLUE, count: 1 }],
            })
          : null;
      if (!heart || !sourceLifecycleId) {
        return runtime.continuePendingCardEffects(
          finish(game, effect, { step: 'NO_GAIN' }),
          ordered
        );
      }
      // Each invocation grants another copy, including a repeated ON_ENTER on the same host.
      const abilityInstanceId = `performance-end:${game.actionSequence}`;
      const granted = addLiveModifier(heart.gameState, {
        kind: 'OPPONENT_PERFORMANCE_END_ABILITY_GRANT',
        playerId: controllerId,
        memberCardId: sourceCardId,
        sourceLifecycleId,
        abilityId: GRANTED,
        abilityInstanceId,
      });
      return runtime.continuePendingCardEffects(
        finish(granted, effect, {
          step: 'GAIN_BLUE_HEART_AND_AUTO',
          grantedAbilityInstanceId: abilityInstanceId,
        }),
        ordered
      );
    },
    queryOptionSelection
  );

  registerManualConfirmablePendingAbilityStarterHandler(
    GRANTED,
    (game, ability, options, runtime) => {
      // Once triggered the loss is independent of the host, even if it later leaves the stage.
      const opponent = getOpponent(game, ability.controllerId);
      const cleared = opponent && clearRemainingHeartsForPlayer(game, opponent.id);
      return runtime.continuePendingCardEffects(
        finish(cleared?.gameState ?? game, ability, {
          step: 'CLEAR_OPPONENT_REMAINING_HEARTS',
          abilityInstanceId: ability.abilityInstanceId,
          opponentId: opponent?.id,
          lostHearts: cleared?.lostHearts,
          lostTotalCount: cleared?.lostTotalCount,
        }),
        options.orderedResolution === true
      );
    }
  );
}

function finish(
  game: GameState,
  ability: Pick<PendingAbilityState, 'id' | 'abilityId' | 'sourceCardId' | 'controllerId'>,
  result: Record<string, unknown>
): GameState {
  return addAction(
    {
      ...game,
      activeEffect: null,
      pendingAbilities: game.pendingAbilities.filter(({ id }) => id !== ability.id),
    },
    'RESOLVE_ABILITY',
    ability.controllerId,
    {
      pendingAbilityId: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      ...result,
    }
  );
}
