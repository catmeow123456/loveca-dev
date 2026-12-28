import type { GameState, PendingAbilityState } from '../../../../domain/entities/game.js';
import { HeartColor } from '../../../../shared/types/enums.js';
import { HS_BP9_024_LIVE_SUCCESS_PURPLE_PAYMENT_SCORE_ABILITY_ID as SUCCESS } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { replaceSourceLiveCardScoreModifierAndRefresh } from '../../runtime/live-card-score.js';
import { isCurrentLiveCardAbilitySource } from '../../runtime/source-live.js';
import {
  completeCardEffect,
  getAbilityEffectText,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

function paidPurple(game: GameState, ability: PendingAbilityState) {
  const sourceLifecycleId = getPendingAbilitySourceLifecycleId(game, ability);
  const payment = game.liveResolution.liveHeartPayments?.get(ability.sourceCardId);
  if (
    payment?.sourceLifecycleId !== sourceLifecycleId ||
    !game.liveResolution.liveResults.get(ability.sourceCardId) ||
    !isCurrentLiveCardAbilitySource(game, { ...ability, sourceLifecycleId })
  )
    return 0;
  return payment.hearts.find((h) => h.color === HeartColor.PURPLE)?.count ?? 0;
}

export function registerHsBp9024HajiWorkflowHandlers(): void {
  registerManualConfirmablePendingAbilityStarterHandler(
    SUCCESS,
    (game, ability, options, context) => {
      const count = paidPurple(game, ability);
      const scoreBonus = count >= 2 ? 1 : 0;
      const state = scoreBonus
        ? replaceSourceLiveCardScoreModifierAndRefresh(game, ability, scoreBonus)
        : game;
      return context.continuePendingCardEffects(
        completeCardEffect(state, ability, 'SCORE_FOR_PAID_PURPLE', {
          paidPurple: count,
          scoreBonus,
        }),
        options.orderedResolution === true
      );
    },
    (game, ability) => {
      const count = paidPurple(game, ability);
      return {
        effectText:
          getAbilityEffectText(SUCCESS) +
          `（此卡使用了${count}个[紫ハート]，${count >= 2 ? '分数+1' : '分数不变'}。）`,
      };
    }
  );
}
