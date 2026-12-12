import {
  addAction,
  getOpponent,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { ZoneType } from '../../../../shared/types/enums.js';
import { countCardsInZone } from '../../../effects/conditions.js';
import { PR_LIVE_START_MORE_HAND_DRAW_GAIN_BLADE_ABILITY_ID } from '../../ability-ids.js';
import { addBladeLiveModifierForSourceMember, drawCardsForPlayer } from '../../runtime/actions.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import {
  getAbilityEffectText,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

export interface ConditionalSourceBladeContext {
  readonly conditionMet: boolean;
  readonly conditionText: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

interface ConditionalSourceBladeConfig {
  readonly abilityId: string;
  readonly bladeBonus: number;
  readonly bladeToken?: string;
  readonly drawOneBeforeBlade?: boolean;
  readonly actionStep: string;
  readonly getContext: (
    game: GameState,
    ability: PendingAbilityState
  ) => ConditionalSourceBladeContext;
}

export function registerLiveStartMoreHandDrawGainBladeWorkflowHandlers(): void {
  registerLiveStartConditionalSourceBladeWorkflowHandlers([
    {
      abilityId: PR_LIVE_START_MORE_HAND_DRAW_GAIN_BLADE_ABILITY_ID,
      bladeBonus: 3,
      drawOneBeforeBlade: true,
      actionStep: 'MORE_HAND_DRAW_GAIN_THREE_BLADE',
      getContext: (game, ability) => {
        const opponent = getOpponent(game, ability.controllerId);
        const ownHandCount = countCardsInZone(game, ability.controllerId, ZoneType.HAND);
        const opponentHandCount = opponent ? countCardsInZone(game, opponent.id, ZoneType.HAND) : 0;
        return {
          conditionMet: ownHandCount > opponentHandCount,
          conditionText: `自己手牌${ownHandCount}张，对方手牌${opponentHandCount}张`,
          metadata: { ownHandCount, opponentHandCount },
        };
      },
    },
  ]);
}

function isOriginalMemberOnStage(game: GameState, ability: PendingAbilityState): boolean {
  return isCurrentStageMemberAbilitySource(game, {
    ...ability,
    sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
  });
}

/** A player draw is independent of whether the original source can still gain BLADE. */
export function registerLiveStartConditionalSourceBladeWorkflowHandlers(
  configs: readonly ConditionalSourceBladeConfig[]
): void {
  for (const config of configs) {
    registerManualConfirmablePendingAbilityStarterHandler(
      config.abilityId,
      (game, ability, options, runtime) => {
        const context = config.getContext(game, ability);
        const withoutPending = {
          ...game,
          pendingAbilities: game.pendingAbilities.filter((pending) => pending.id !== ability.id),
        };
        const draw =
          config.drawOneBeforeBlade && context.conditionMet
            ? drawCardsForPlayer(withoutPending, ability.controllerId, 1)
            : null;
        const state = draw?.gameState ?? withoutPending;
        const sourceValid = isOriginalMemberOnStage(state, ability);
        const reward =
          context.conditionMet && sourceValid
            ? addBladeLiveModifierForSourceMember(state, {
                playerId: ability.controllerId,
                sourceCardId: ability.sourceCardId,
                abilityId: ability.abilityId,
                amount: config.bladeBonus,
              })
            : null;
        return runtime.continuePendingCardEffects(
          addAction(reward?.gameState ?? state, 'RESOLVE_ABILITY', ability.controllerId, {
            pendingAbilityId: ability.id,
            abilityId: ability.abilityId,
            sourceCardId: ability.sourceCardId,
            ...context.metadata,
            step: draw || reward ? config.actionStep : 'CONDITION_NOT_MET',
            conditionMet: context.conditionMet && (config.drawOneBeforeBlade || sourceValid),
            ...(config.drawOneBeforeBlade ? { drawnCount: draw?.drawnCardIds.length ?? 0 } : {}),
            bladeBonus: reward?.bladeBonus ?? 0,
          }),
          options.orderedResolution === true
        );
      },
      (game, ability) => {
        const context = config.getContext(game, ability);
        const bonus =
          context.conditionMet && isOriginalMemberOnStage(game, ability) ? config.bladeBonus : 0;
        let drawText = '';
        if (config.drawOneBeforeBlade) {
          const canDraw =
            context.conditionMet &&
            (countCardsInZone(game, ability.controllerId, ZoneType.MAIN_DECK) > 0 ||
              countCardsInZone(game, ability.controllerId, ZoneType.WAITING_ROOM) > 0);
          drawText = canDraw ? '抽1张卡，' : '不抽卡，';
        }
        return {
          effectText: `${getAbilityEffectText(ability.abilityId)}（${context.conditionText}；条件${context.conditionMet ? '满足' : '未满足'}；${drawText}实际获得${bonus > 0 ? (config.bladeToken ?? '[ブレード]').repeat(bonus) : '0个BLADE'}。）`,
        };
      }
    );
  }
}
