import {
  addAction,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { getZoneCardCount } from '../../../../domain/entities/zone.js';
import { replaceLiveModifier } from '../../../../domain/rules/live-modifiers.js';
import { HeartColor } from '../../../../shared/types/enums.js';
import { unitAliasIs } from '../../../effects/card-selectors.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import { S_PB2_040_LIVE_START_CYARON_HAND_ENERGY_SCORE_AND_RED_REQUIREMENT_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { replaceSourceLiveCardScoreModifierAndRefresh } from '../../runtime/live-card-score.js';
import { isCurrentLiveCardAbilitySource } from '../../runtime/source-live.js';
import {
  getAbilityEffectText,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

const isCyaron = unitAliasIs('CYaRon!');
const MIN_CYARON_MEMBERS = 2;
const MIN_COMBINED_HAND_CARDS = 12;
const MIN_COMBINED_ENERGY_CARDS = 15;

function evaluate(game: GameState, ability: PendingAbilityState) {
  const { controllerId } = ability;
  const stageMemberCount = getStageMemberCardIdsMatching(game, controllerId, isCyaron).length;
  if (stageMemberCount < MIN_CYARON_MEMBERS) {
    return { stageMemberCount, stageConditionMet: false as const, scoreAndRedIncrease: 0 };
  }
  const handCount = game.players.reduce(
    (count, player) => count + getZoneCardCount(player.hand),
    0
  );
  const energyCount = game.players.reduce(
    (count, player) => count + getZoneCardCount(player.energyZone),
    0
  );
  const sourceCurrent = isCurrentLiveCardAbilitySource(game, {
    ...ability,
    sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
  });
  const scoreAndRedIncrease = sourceCurrent
    ? Number(handCount >= MIN_COMBINED_HAND_CARDS) +
      Number(energyCount >= MIN_COMBINED_ENERGY_CARDS)
    : 0;
  return {
    stageMemberCount,
    stageConditionMet: true as const,
    handCount,
    energyCount,
    scoreAndRedIncrease,
  };
}

export function registerSPb2040BraveheartCoasterWorkflowHandlers(): void {
  registerManualConfirmablePendingAbilityStarterHandler(
    ABILITY,
    (game, ability, options, context) => {
      const evaluation = evaluate(game, ability);
      const bonus = evaluation.scoreAndRedIncrease;
      let state = game;
      if (bonus > 0) {
        state = replaceSourceLiveCardScoreModifierAndRefresh(state, ability, bonus, {
          refreshPlayerScore: false,
        });
        const requirement = {
          kind: 'REQUIREMENT',
          liveCardId: ability.sourceCardId,
          sourceCardId: ability.sourceCardId,
          abilityId: ABILITY,
        } as const;
        state = replaceLiveModifier(state, requirement, {
          ...requirement,
          modifiers: [{ color: HeartColor.RED, countDelta: bonus }],
        });
      }
      return context.continuePendingCardEffects(
        addAction(
          {
            ...state,
            pendingAbilities: state.pendingAbilities.filter((pending) => pending.id !== ability.id),
          },
          'RESOLVE_ABILITY',
          ability.controllerId,
          {
            pendingAbilityId: ability.id,
            abilityId: ABILITY,
            sourceCardId: ability.sourceCardId,
            step: 'APPLY_COMBINED_HAND_AND_ENERGY_THRESHOLDS',
            ...evaluation,
          }
        ),
        options.orderedResolution === true
      );
    },
    (game, ability) => {
      const evaluation = evaluate(game, ability);
      const { stageMemberCount, scoreAndRedIncrease } = evaluation;
      const conditionSummary = evaluation.stageConditionMet
        ? `双方手牌合计${evaluation.handCount}张，能量合计${evaluation.energyCount}张`
        : '未达到舞台人数条件';
      return {
        effectText: `${getAbilityEffectText(ABILITY)}（当前自己舞台有${stageMemberCount}名『CYaRon！』成员，${conditionSummary}。本曲实际分数＋${scoreAndRedIncrease}，必要[赤ハート]增加${scoreAndRedIncrease}个。）`,
      };
    }
  );
}
