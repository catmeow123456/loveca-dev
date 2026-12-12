import {
  addAction,
  getCardById,
  getPlayerById,
  type GameState,
} from '../../../../domain/entities/game.js';
import {
  collectLiveModifiers,
  getAzaleaGreenHeartTotal,
} from '../../../../domain/rules/live-modifiers.js';
import { OrientationState, TriggerCondition } from '../../../../shared/types/enums.js';
import { selectDifferentNamedCards } from '../../../../shared/utils/card-identity.js';
import { unitAliasIs } from '../../../effects/card-selectors.js';
import { placeEnergyFromDeckToZoneByCardEffect } from '../../../effects/energy.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import {
  S_PB2_012_LIVE_SUCCESS_THREE_DISTINCT_AZALEA_PLACE_ENERGY_ABILITY_ID,
  S_PB2_016_ON_ENTER_AZALEA_GREEN_PLACE_ENERGY_ABILITY_ID,
} from '../../ability-ids.js';
import type { EnqueueTriggeredCardEffectsForWaitingEnergyPlacement } from '../../runtime/waiting-energy-placement.js';
import {
  getAbilityEffectText,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

const isAzalea = unitAliasIs('AZALEA');
const conditions = [
  {
    abilityId: S_PB2_012_LIVE_SUCCESS_THREE_DISTINCT_AZALEA_PLACE_ENERGY_ABILITY_ID,
    step: 'PLACE_WAITING_ENERGY_FROM_DISTINCT_AZALEA_MEMBERS',
    evaluate(game: GameState, playerId: string) {
      const ids = getStageMemberCardIdsMatching(game, playerId, isAzalea);
      const distinctNames = selectDifferentNamedCards(ids, (id) => getCardById(game, id)?.data, {
        nameComparison: 'MEMBER_IDENTITY',
        minCount: 0,
      }).length;
      return {
        facts: { distinctNames },
        conditionMet: distinctNames >= 3,
        description: `当前自己舞台有${distinctNames}名名称各不相同的『AZALEA』成员`,
      };
    },
  },
  {
    abilityId: S_PB2_016_ON_ENTER_AZALEA_GREEN_PLACE_ENERGY_ABILITY_ID,
    step: 'PLACE_WAITING_ENERGY_FROM_AZALEA_GREEN_HEARTS',
    evaluate(game: GameState, playerId: string) {
      const greenHeartTotal = getAzaleaGreenHeartTotal(game, playerId, collectLiveModifiers(game));
      return {
        facts: { greenHeartTotal },
        conditionMet: greenHeartTotal >= 5,
        description: `当前自己舞台的『AZALEA』成员共持有${greenHeartTotal}个[緑ハート]`,
      };
    },
  },
];

export function registerConditionalPlaceWaitingEnergyWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForWaitingEnergyPlacement;
}): void {
  for (const config of conditions) {
    registerManualConfirmablePendingAbilityStarterHandler(
      config.abilityId,
      (game, ability, options, context) => {
        const player = getPlayerById(game, ability.controllerId);
        if (!player) return game;
        const { conditionMet, facts } = config.evaluate(game, player.id);
        const placement = conditionMet
          ? placeEnergyFromDeckToZoneByCardEffect(game, player.id, 1, OrientationState.WAITING, {
              kind: 'CARD_EFFECT',
              playerId: player.id,
              sourceCardId: ability.sourceCardId,
              abilityId: ability.abilityId,
              pendingAbilityId: ability.id,
            })
          : null;
        const state = placement?.gameState ?? game;
        let resolved = addAction(
          {
            ...state,
            pendingAbilities: state.pendingAbilities.filter(
              (candidate) => candidate.id !== ability.id
            ),
          },
          'RESOLVE_ABILITY',
          player.id,
          {
            pendingAbilityId: ability.id,
            abilityId: ability.abilityId,
            sourceCardId: ability.sourceCardId,
            step: config.step,
            ...facts,
            conditionMet,
            placedEnergyCardIds: placement?.placedEnergyCardIds ?? [],
          }
        );
        if (placement?.energyPlacedEvent) {
          resolved = deps.enqueueTriggeredCardEffects(
            resolved,
            [TriggerCondition.ON_ENERGY_PLACED_BY_CARD_EFFECT],
            { energyPlacedByCardEffectEvents: [placement.energyPlacedEvent] }
          );
        }
        return context.continuePendingCardEffects(resolved, options.orderedResolution === true);
      },
      (game, ability) => {
        const { conditionMet, description } = config.evaluate(game, ability.controllerId);
        const hasEnergy =
          (getPlayerById(game, ability.controllerId)?.energyDeck.cardIds.length ?? 0) > 0;
        const result = conditionMet && hasEnergy ? '放置1张待机能量' : '不放置能量';
        return {
          effectText: `${getAbilityEffectText(ability.abilityId)}（${description}，${conditionMet ? '满足条件' : '未满足条件'}，${result}。）`,
        };
      }
    );
  }
}
