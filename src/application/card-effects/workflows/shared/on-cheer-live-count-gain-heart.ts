import { isLiveCardData } from '../../../../domain/entities/card.js';
import {
  addAction,
  getCardById,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { addHeartLiveModifierForSourceMember } from '../../../../domain/rules/live-modifiers.js';
import { CardType, HeartColor } from '../../../../shared/types/enums.js';
import { selectCurrentLiveRevealedCheerCardIds } from '../../../effects/cheer-selection.js';
import {
  S_BP2_003_AUTO_ON_CHEER_LIVE_GAIN_GREEN_HEART_ABILITY_ID,
  S_PB2_033_AUTO_ON_CHEER_LIVE_GAIN_TWO_BLUE_HEARTS_ABILITY_ID,
  S_SD1_001_AUTO_ON_CHEER_LIVE_COUNT_GAIN_RED_HEART_ABILITY_ID,
} from '../../ability-ids.js';
import {
  getPendingAbilitySourceLifecycleId,
  getStageMemberLifecycleId,
} from '../../runtime/ability-source-lifecycle.js';
import { getLatestOwnNormalCheerEventByIds } from '../../runtime/cheer-events.js';
import { getSourceMemberSlot } from '../../runtime/source-member.js';
import {
  registerPendingAbilityStarterHandler,
  type PendingAbilityStarterOptions,
} from '../../runtime/starter-registry.js';
import {
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
  recordAbilityUseForContext,
} from '../../runtime/workflow-helpers.js';

interface OnCheerLiveCountGainHeartWorkflowConfig {
  readonly abilityId: string;
  readonly heartColor: HeartColor;
  readonly reward: { readonly perLiveCap: number } | { readonly fixed: number };
  readonly scope: 'TRIGGER_EVENT' | 'CURRENT_LIVE';
  readonly confirmationHeartToken?: string;
  readonly minimumMatchingLiveCount: number;
  readonly conditionFailedConsumesTurnUse: boolean;
  readonly actionStep: string;
}

const ON_CHEER_LIVE_COUNT_GAIN_HEART_WORKFLOW_CONFIGS: readonly OnCheerLiveCountGainHeartWorkflowConfig[] =
  [
    {
      abilityId: S_SD1_001_AUTO_ON_CHEER_LIVE_COUNT_GAIN_RED_HEART_ABILITY_ID,
      heartColor: HeartColor.RED,
      reward: { perLiveCap: 3 },
      scope: 'TRIGGER_EVENT',
      minimumMatchingLiveCount: 0,
      conditionFailedConsumesTurnUse: true,
      actionStep: 'COUNT_OWN_CHEER_LIVE_CARDS_GAIN_RED_HEART',
    },
    {
      abilityId: S_BP2_003_AUTO_ON_CHEER_LIVE_GAIN_GREEN_HEART_ABILITY_ID,
      heartColor: HeartColor.GREEN,
      reward: { fixed: 1 },
      scope: 'TRIGGER_EVENT',
      minimumMatchingLiveCount: 1,
      conditionFailedConsumesTurnUse: false,
      actionStep: 'OWN_CHEER_LIVE_CONDITION_GAIN_GREEN_HEART',
    },
    {
      abilityId: S_PB2_033_AUTO_ON_CHEER_LIVE_GAIN_TWO_BLUE_HEARTS_ABILITY_ID,
      heartColor: HeartColor.BLUE,
      reward: { fixed: 2 },
      scope: 'CURRENT_LIVE',
      confirmationHeartToken: '[青ハート]',
      minimumMatchingLiveCount: 1,
      conditionFailedConsumesTurnUse: true,
      actionStep: 'OWN_CHEER_LIVE_CONDITION_GAIN_BLUE_HEARTS',
    },
  ];

type ContinuePendingCardEffects = (game: GameState, orderedResolution: boolean) => GameState;

export function registerOnCheerLiveCountGainHeartWorkflowHandlers(): void {
  for (const config of ON_CHEER_LIVE_COUNT_GAIN_HEART_WORKFLOW_CONFIGS) {
    registerPendingAbilityStarterHandler(config.abilityId, (game, ability, options, context) =>
      resolveOnCheerLiveCountGainHeart(
        game,
        ability,
        config,
        options,
        context.continuePendingCardEffects
      )
    );
  }
}

function resolveOnCheerLiveCountGainHeart(
  game: GameState,
  ability: PendingAbilityState,
  config: OnCheerLiveCountGainHeartWorkflowConfig,
  options: PendingAbilityStarterOptions,
  continuePendingCardEffects: ContinuePendingCardEffects
): GameState {
  const orderedResolution = options.orderedResolution === true;
  const player = getPlayerById(game, ability.controllerId);
  const sourceLifecycleId = getPendingAbilitySourceLifecycleId(game, ability);
  const sourceSlot = player ? getSourceMemberSlot(game, player.id, ability.sourceCardId) : null;
  if (
    !player ||
    sourceSlot === null ||
    getStageMemberLifecycleId(game, ability.sourceCardId) !== sourceLifecycleId
  ) {
    return finishPendingAbility(
      game,
      ability,
      ability.controllerId,
      orderedResolution,
      continuePendingCardEffects,
      {
        step: 'SOURCE_NOT_ON_STAGE',
        sourceSlot,
      }
    );
  }

  const cheerEvent = getLatestOwnNormalCheerEventByIds(game, player.id, ability.eventIds);
  if (!cheerEvent) {
    return finishPendingAbility(
      game,
      ability,
      player.id,
      orderedResolution,
      continuePendingCardEffects,
      {
        step: 'NO_MATCHING_OWN_NORMAL_CHEER_EVENT',
        sourceSlot,
      }
    );
  }

  // The normal event triggers the ability. Earlier effects may already have added more cheers.
  const matchingLiveCardIds =
    config.scope === 'CURRENT_LIVE'
      ? selectCurrentLiveRevealedCheerCardIds(game, player.id, { cardTypes: CardType.LIVE })
      : cheerEvent.revealedCardIds.filter((cardId) => {
          const card = getCardById(game, cardId);
          return card !== null && card.ownerId === player.id && isLiveCardData(card.data);
        });
  const conditionMet = matchingLiveCardIds.length >= config.minimumMatchingLiveCount;
  const gainedHeartCount = conditionMet
    ? 'fixed' in config.reward
      ? config.reward.fixed
      : Math.min(matchingLiveCardIds.length, config.reward.perLiveCap)
    : 0;

  if (config.confirmationHeartToken) {
    const captured = { ...ability, sourceLifecycleId };
    const outcome = conditionMet
      ? `满足条件，获得${config.confirmationHeartToken.repeat(gainedHeartCount)}`
      : '未满足条件，不获得HEART';
    const confirmation = maybeStartConfirmablePendingAbilityConfirmation(
      game,
      captured,
      {
        ...options,
        confirmBeforeResolution: options.confirmBeforeResolution === true || !orderedResolution,
      },
      {
        effectText: `${getAbilityEffectText(ability.abilityId)}（本次声援已公开${matchingLiveCardIds.length}张自己的LIVE卡，${outcome}。）`,
      }
    );
    if (confirmation) return confirmation;
  }

  let state = removePendingAbility(game, ability.id);
  if (conditionMet || config.conditionFailedConsumesTurnUse) {
    state = recordAbilityUseForContext(state, player.id, {
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      sourceLifecycleId,
      pendingAbilityId: ability.id,
    });
  }

  if (gainedHeartCount > 0) {
    const heartResult = addHeartLiveModifierForSourceMember(state, {
      playerId: player.id,
      sourceCardId: ability.sourceCardId,
      abilityId: ability.abilityId,
      hearts: [{ color: config.heartColor, count: gainedHeartCount }],
    });
    if (heartResult) {
      state = heartResult.gameState;
    }
  }

  return continuePendingCardEffects(
    addAction(state, 'RESOLVE_ABILITY', player.id, {
      pendingAbilityId: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      sourceSlot,
      step: config.actionStep,
      cheerEventId: cheerEvent.eventId,
      revealedCardIds: cheerEvent.revealedCardIds,
      matchingLiveCardIds,
      conditionMet,
      gainedHearts:
        gainedHeartCount > 0 ? [{ color: config.heartColor, count: gainedHeartCount }] : [],
    }),
    orderedResolution
  );
}

function finishPendingAbility(
  game: GameState,
  ability: PendingAbilityState,
  playerId: string,
  orderedResolution: boolean,
  continuePendingCardEffects: ContinuePendingCardEffects,
  payload: Readonly<Record<string, unknown>>
): GameState {
  return continuePendingCardEffects(
    addAction(removePendingAbility(game, ability.id), 'RESOLVE_ABILITY', playerId, {
      pendingAbilityId: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      ...payload,
    }),
    orderedResolution
  );
}

function removePendingAbility(game: GameState, pendingAbilityId: string): GameState {
  return {
    ...game,
    pendingAbilities: game.pendingAbilities.filter(
      (candidate) => candidate.id !== pendingAbilityId
    ),
  };
}
