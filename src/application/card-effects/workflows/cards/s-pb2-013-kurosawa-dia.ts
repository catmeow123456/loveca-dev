import {
  addAction,
  getCardActiveEffect,
  type GameState,
} from '../../../../domain/entities/game.js';
import {
  collectLiveModifiers,
  getAzaleaGreenHeartTotal,
} from '../../../../domain/rules/live-modifiers.js';
import { CardType } from '../../../../shared/types/enums.js';
import { and, typeIs, unitAliasIs } from '../../../effects/card-selectors.js';
import { selectWaitingRoomCardIds } from '../../../effects/zone-selection.js';
import { S_PB2_013_ON_ENTER_AZALEA_GREEN_TEN_RECOVER_LIVE_ABILITY_ID as ABILITY_ID } from '../../ability-ids.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
} from '../../runtime/workflow-helpers.js';
import {
  finishWaitingRoomToHandWorkflow,
  startWaitingRoomToHandWorkflow,
} from '../shared/waiting-room-to-hand.js';

const STEP_ID = 'S_PB2_013_SELECT_AZALEA_LIVE';
const GREEN_HEART_THRESHOLD = 10;
const isAzaleaLive = and(typeIs(CardType.LIVE), unitAliasIs('AZALEA'));

function getRecoveryTargets(game: GameState, playerId: string): readonly string[] {
  return selectWaitingRoomCardIds(game, playerId, isAzaleaLive);
}

export function registerSPb2013KurosawaDiaWorkflowHandlers(): void {
  registerPendingAbilityStarterHandler(ABILITY_ID, (game, ability, options, context) => {
    const playerId = ability.controllerId;
    const greenHeartTotal = getAzaleaGreenHeartTotal(game, playerId, collectLiveModifiers(game));
    const conditionMet = greenHeartTotal >= GREEN_HEART_THRESHOLD;
    const recoveryTargets = conditionMet ? getRecoveryTargets(game, playerId) : [];
    const effectText = getAbilityEffectText(ABILITY_ID);
    const orderedResolution = options.orderedResolution === true;

    if (recoveryTargets.length === 0) {
      const result = conditionMet ? '满足条件，休息室中没有可选的『AZALEA』LIVE卡' : '未满足条件';
      const confirmation = maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
        effectText: `${effectText}（当前自己舞台的『AZALEA』成员共持有${greenHeartTotal}个[緑ハート]，${result}，不加入手牌。）`,
      });
      if (confirmation) return confirmation;
      const resolved = addAction(
        {
          ...game,
          pendingAbilities: game.pendingAbilities.filter((entry) => entry.id !== ability.id),
        },
        'RESOLVE_ABILITY',
        playerId,
        {
          pendingAbilityId: ability.id,
          abilityId: ABILITY_ID,
          sourceCardId: ability.sourceCardId,
          step: conditionMet ? 'NO_AZALEA_LIVE_TARGET' : 'SKIP_CONDITION_NOT_MET',
          greenHeartTotal,
        }
      );
      return context.continuePendingCardEffects(resolved, orderedResolution);
    }

    return startWaitingRoomToHandWorkflow(game, {
      ability,
      effectText,
      stepId: STEP_ID,
      stepText: '请选择自己的休息室中1张『AZALEA』的LIVE卡加入手牌。',
      selectionLabel: '选择要加入手牌的LIVE卡',
      confirmSelectionLabel: '加入手牌',
      candidateBuilder: () => recoveryTargets,
      countRule: { exactCount: 1 },
      optional: false,
      trackWaitingRoomTargetLifecycle: true,
      orderedResolution,
    });
  });

  registerActiveEffectStepHandler(
    ABILITY_ID,
    STEP_ID,
    (game, input, context) => {
      const effect = getCardActiveEffect(game);
      if (!effect) return game;
      const greenHeartTotal = getAzaleaGreenHeartTotal(
        game,
        effect.controllerId,
        collectLiveModifiers(game)
      );
      return finishWaitingRoomToHandWorkflow(
        game,
        input.selectedCardId ?? null,
        input.selectedCardIds,
        context.continuePendingCardEffects,
        {
          currentCandidateCardIds:
            greenHeartTotal >= GREEN_HEART_THRESHOLD
              ? getRecoveryTargets(game, effect.controllerId)
              : [],
          trackWaitingRoomTargetLifecycle: true,
        }
      );
    },
    queryCardSelection
  );
}
