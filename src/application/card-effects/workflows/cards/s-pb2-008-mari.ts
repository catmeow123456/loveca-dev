import {
  addAction,
  getOpponent,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { addHeartLiveModifierForSourceMember } from '../../../../domain/rules/live-modifiers.js';
import { HeartColor, ZoneType } from '../../../../shared/types/enums.js';
import { countCardsInZone, countSuccessfulLiveCards } from '../../../effects/conditions.js';
import { S_PB2_008_ON_ENTER_BEHIND_GAIN_RED_HEARTS_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import {
  getAbilityEffectText,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

const RED_HEART_BONUS = [{ color: HeartColor.RED, count: 2 }] as const;

export function registerSPb2008MariWorkflowHandlers(): void {
  registerManualConfirmablePendingAbilityStarterHandler(
    ABILITY,
    (game, ability, options, { continuePendingCardEffects }) => {
      const { conditionMet, canGainHearts } = getCurrentResult(game, ability);
      const bonus = canGainHearts
        ? addHeartLiveModifierForSourceMember(game, {
            playerId: ability.controllerId,
            sourceCardId: ability.sourceCardId,
            abilityId: ABILITY,
            hearts: RED_HEART_BONUS,
          })
        : null;
      const state = bonus?.gameState ?? game;
      return continuePendingCardEffects(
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
            conditionMet,
            redHeartBonus: bonus ? 2 : 0,
          }
        ),
        options.orderedResolution === true
      );
    },
    (game, ability) => {
      const result = getCurrentResult(game, ability);
      const condition = result.conditionMet ? '满足条件' : '未满足条件';
      const gain = result.canGainHearts ? '获得[赤ハート][赤ハート]' : '不获得[赤ハート]';
      return {
        effectText: `${getAbilityEffectText(ABILITY)}（成功LIVE卡自己${result.ownSuccessCount}张、对方${result.opponentSuccessCount}张，手牌自己${result.ownHandCount}张、对方${result.opponentHandCount}张，${condition}，${gain}。）`,
      };
    }
  );
}

function getCurrentResult(game: GameState, ability: PendingAbilityState) {
  const playerId = ability.controllerId;
  const opponent = getOpponent(game, playerId);
  const ownSuccessCount = countSuccessfulLiveCards(game, playerId);
  const ownHandCount = countCardsInZone(game, playerId, ZoneType.HAND);
  const opponentSuccessCount = opponent ? countSuccessfulLiveCards(game, opponent.id) : 0;
  const opponentHandCount = opponent ? countCardsInZone(game, opponent.id, ZoneType.HAND) : 0;
  const conditionMet = ownSuccessCount < opponentSuccessCount || ownHandCount < opponentHandCount;
  return {
    ownSuccessCount,
    opponentSuccessCount,
    ownHandCount,
    opponentHandCount,
    conditionMet,
    canGainHearts:
      conditionMet &&
      isCurrentStageMemberAbilitySource(game, {
        ...ability,
        sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
      }),
  };
}
