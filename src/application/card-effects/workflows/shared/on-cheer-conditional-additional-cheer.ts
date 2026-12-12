import { isLiveCardData, isMemberCardData } from '../../../../domain/entities/card.js';
import {
  addAction,
  getCardById,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import {
  doesCardAbilityDefinitionMatchCardCode,
  getCardAbilityDefinitionById,
} from '../../definitions/lookup.js';
import { BladeHeartEffect, CardType, HeartColor } from '../../../../shared/types/enums.js';
import {
  selectCurrentLiveRevealedCheerCardIds,
  selectCurrentLiveRevealedCheerCardsWithEffectiveBladeHearts,
  selectCurrentLiveRevealedCheerCardIdsWithoutBladeHearts,
} from '../../../effects/cheer-selection.js';
import { revealCheerCardsFromMainDeck } from '../../../effects/cheer.js';
import {
  HS_AD2_001_AUTO_ON_CHEER_TWO_NO_BLADE_HEART_ADDITIONAL_CHEER_ABILITY_ID,
  S_PB2_005_AUTO_ON_CHEER_AQOURS_LIVE_ADDITIONAL_CHEER_ABILITY_ID,
  SP_AD1_001_AUTO_ON_CHEER_ORANGE_ADDITIONAL_CHEER_ABILITY_ID,
  SP_AD1_003_AUTO_ON_CHEER_ALL_BLADE_HEART_ADDITIONAL_CHEER_ABILITY_ID,
} from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { getLatestOwnNormalCheerEventByIds } from '../../runtime/cheer-events.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import {
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
  recordAbilityUseForContext,
} from '../../runtime/workflow-helpers.js';

const CONFIGS = [
  {
    abilityId: HS_AD2_001_AUTO_ON_CHEER_TWO_NO_BLADE_HEART_ADDITIONAL_CHEER_ABILITY_ID,
    sourceKind: 'MEMBER',
    additionalCount: 1,
    minimum: 2,
    kind: 'NO_BLADE_HEART',
    resolutionStep: 'NO_BLADE_HEART_ADDITIONAL_CHEER',
    label: '不持有BLADE HEART的卡片',
  },
  {
    abilityId: SP_AD1_003_AUTO_ON_CHEER_ALL_BLADE_HEART_ADDITIONAL_CHEER_ABILITY_ID,
    sourceKind: 'LIVE',
    additionalCount: 1,
    minimum: 1,
    kind: 'HEART_COLOR',
    heartColor: HeartColor.RAINBOW,
    resolutionStep: 'ALL_BLADE_HEART_ADDITIONAL_CHEER',
    label: '持有[ALLブレード]的卡片',
  },
  {
    abilityId: SP_AD1_001_AUTO_ON_CHEER_ORANGE_ADDITIONAL_CHEER_ABILITY_ID,
    sourceKind: 'MEMBER',
    additionalCount: 2,
    minimum: 1,
    kind: 'HEART_COLOR',
    heartColor: HeartColor.ORANGE,
    resolutionStep: 'ORANGE_BLADE_HEART_ADDITIONAL_CHEER',
    label: '持有[オレンジブレード]的卡片',
  },
  {
    abilityId: S_PB2_005_AUTO_ON_CHEER_AQOURS_LIVE_ADDITIONAL_CHEER_ABILITY_ID,
    sourceKind: 'MEMBER',
    additionalCount: 2,
    minimum: 1,
    kind: 'GROUP_LIVE',
    groupAlias: 'Aqours',
    resolutionStep: 'AQOURS_LIVE_ADDITIONAL_CHEER',
    label: '『Aqours』LIVE卡',
  },
] as const;

function selectMatchingCheerCardIds(
  game: GameState,
  playerId: string,
  config: (typeof CONFIGS)[number]
): readonly string[] {
  if (config.kind === 'NO_BLADE_HEART') {
    return selectCurrentLiveRevealedCheerCardIdsWithoutBladeHearts(game, playerId);
  }
  if (config.kind === 'GROUP_LIVE') {
    return selectCurrentLiveRevealedCheerCardIds(game, playerId, {
      cardTypes: CardType.LIVE,
      groupAliases: [config.groupAlias],
    });
  }
  return selectCurrentLiveRevealedCheerCardsWithEffectiveBladeHearts(game, playerId)
    .filter(({ effectiveBladeHearts }) =>
      effectiveBladeHearts.some(
        (heart) => heart.effect === BladeHeartEffect.HEART && heart.heartColor === config.heartColor
      )
    )
    .map(({ cardId }) => cardId);
}

export function registerOnCheerConditionalAdditionalCheerWorkflowHandlers(): void {
  for (const config of CONFIGS) {
    registerPendingAbilityStarterHandler(config.abilityId, (game, pending, options, context) => {
      const ordered = options.orderedResolution === true;
      const player = getPlayerById(game, pending.controllerId);
      const source = getCardById(game, pending.sourceCardId);
      const cheerEvent = getLatestOwnNormalCheerEventByIds(
        game,
        pending.controllerId,
        pending.eventIds
      );
      if (
        !player ||
        !source ||
        source.ownerId !== pending.controllerId ||
        !(config.sourceKind === 'MEMBER'
          ? isMemberCardData(source.data)
          : isLiveCardData(source.data)) ||
        !doesCardAbilityDefinitionMatchCardCode(
          getCardAbilityDefinitionById(config.abilityId),
          source.data.cardCode
        ) ||
        !cheerEvent
      ) {
        return context.continuePendingCardEffects(
          finish(game, pending, 'INVALID_SOURCE_OR_CHEER_EVENT'),
          ordered
        );
      }

      const ability = {
        ...pending,
        sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, pending),
      };
      const matchingCardIds = selectMatchingCheerCardIds(game, ability.controllerId, config);
      const conditionMet = matchingCardIds.length >= config.minimum;
      const additionalCheerCount = conditionMet
        ? Math.min(
            config.additionalCount,
            player.mainDeck.cardIds.length + player.waitingRoom.cardIds.length
          )
        : 0;
      const confirmation = maybeStartConfirmablePendingAbilityConfirmation(
        game,
        ability,
        {
          ...options,
          confirmBeforeResolution: options.confirmBeforeResolution === true || !ordered,
        },
        {
          effectText: `${getAbilityEffectText(config.abilityId)}（当前自己声援公开的${config.label}有${matchingCardIds.length}张，${conditionMet ? `满足条件，实际追加进行${additionalCheerCount}张卡片的声援` : '未满足条件，本次不追加声援'}。）`,
          stepText: '确认后结算此效果。',
        }
      );
      if (confirmation) return confirmation;

      const stateWithUse = recordAbilityUseForContext(game, ability.controllerId, {
        abilityId: config.abilityId,
        sourceCardId: ability.sourceCardId,
        sourceLifecycleId: ability.sourceLifecycleId,
        pendingAbilityId: ability.id,
      });
      const withoutPending = {
        ...stateWithUse,
        pendingAbilities: stateWithUse.pendingAbilities.filter((entry) => entry.id !== ability.id),
      };
      const result = conditionMet
        ? revealCheerCardsFromMainDeck(
            withoutPending,
            ability.controllerId,
            config.additionalCount,
            {
              automated: true,
              additional: true,
            }
          )
        : { gameState: withoutPending, cheerCardIds: [] as readonly string[] };
      return context.continuePendingCardEffects(
        addAction(result.gameState, 'RESOLVE_ABILITY', ability.controllerId, {
          pendingAbilityId: ability.id,
          abilityId: config.abilityId,
          sourceCardId: ability.sourceCardId,
          sourceLifecycleId: ability.sourceLifecycleId,
          step: conditionMet ? config.resolutionStep : 'CONDITION_NOT_MET',
          cheerEventId: cheerEvent.eventId,
          matchingCardIds,
          conditionMet,
          requestedAdditionalCheerCount: conditionMet ? config.additionalCount : 0,
          additionalCheerCardIds: result.cheerCardIds,
          actualAdditionalCheerCount: result.cheerCardIds.length,
        }),
        ordered
      );
    });
  }
}

function finish(game: GameState, ability: PendingAbilityState, step: string): GameState {
  return addAction(
    { ...game, pendingAbilities: game.pendingAbilities.filter((entry) => entry.id !== ability.id) },
    'RESOLVE_ABILITY',
    ability.controllerId,
    {
      pendingAbilityId: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      step,
    }
  );
}
