import { getCardActiveEffect } from '../../../../domain/entities/game.js';
import {
  addAction,
  getCardById,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { ZoneType } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import {
  S_BP5_015_ON_ENTER_MILL_TOP_TEN_ABILITY_ID,
  S_BP6_012_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  S_BP6_017_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  S_SD1_013_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  HS_BP2_011_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  HS_PB1_027_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FOUR_IF_CERISE_MEMBER_ABILITY_ID,
  N_BP7_031_LIVE_SUCCESS_MILL_TOP_THREE_ABILITY_ID,
  N_BP8_011_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FIVE_ABILITY_ID,
} from '../../ability-ids.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import type { EnqueueTriggeredCardEffectsForEnterWaitingRoom } from '../../runtime/enter-waiting-room-triggers.js';
import { moveTopDeckCardsToWaitingRoomWithRefreshAndEnqueueTriggers } from '../../runtime/main-deck-waiting-room-triggers.js';
import { withPublicRevealDwell } from '../../runtime/public-reveal-dwell.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { getAbilityEffectText } from '../../runtime/workflow-helpers.js';
import { hasStageMemberMatching } from '../../../effects/conditions.js';
import { unitAliasIs } from '../../../effects/card-selectors.js';

type ContinuePendingCardEffects = (game: GameState, orderedResolution: boolean) => GameState;
type DirectMillTopAbilityContext = Pick<
  PendingAbilityState,
  'id' | 'abilityId' | 'sourceCardId' | 'controllerId'
>;

interface DirectMillTopConfig {
  readonly abilityId: string;
  readonly stepId: string;
  readonly topCount: number;
  readonly finishStep: string;
  readonly optionalDecisionStepId?: string;
  readonly canStart?: (game: GameState, playerId: string) => boolean;
  readonly conditionNotMetStep?: string;
  readonly requiresSourceInLiveZone?: boolean;
  readonly sourceBaseCardCode?: string;
}

const DIRECT_MILL_TOP_CONFIGS: readonly DirectMillTopConfig[] = [
  {
    abilityId: S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
    stepId: 'S_CL1_001_REVEAL_MILLED_TOP_FIVE',
    topCount: 5,
    finishStep: 'FINISH_MILL_TOP_FIVE',
  },
  {
    abilityId: N_BP8_011_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FIVE_ABILITY_ID,
    stepId: 'N_BP8_011_REVEAL_MILLED_TOP_FIVE',
    optionalDecisionStepId: 'N_BP8_011_DECIDE_MILL_TOP_FIVE',
    topCount: 5,
    finishStep: 'FINISH_OPTIONAL_MILL_TOP_FIVE',
  },
  {
    abilityId: S_BP5_015_ON_ENTER_MILL_TOP_TEN_ABILITY_ID,
    stepId: 'S_BP5_015_REVEAL_MILLED_TOP_TEN',
    topCount: 10,
    finishStep: 'FINISH_MILL_TOP_TEN',
  },
  {
    abilityId: S_SD1_013_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
    stepId: 'S_SD1_013_REVEAL_MILLED_TOP_FIVE',
    topCount: 5,
    finishStep: 'FINISH_MILL_TOP_FIVE',
  },
  {
    abilityId: S_BP6_012_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
    stepId: 'S_BP6_012_REVEAL_MILLED_TOP_FIVE',
    topCount: 5,
    finishStep: 'FINISH_MILL_TOP_FIVE',
  },
  {
    abilityId: S_BP6_017_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
    stepId: 'S_BP6_017_REVEAL_MILLED_TOP_FIVE',
    topCount: 5,
    finishStep: 'FINISH_MILL_TOP_FIVE',
  },
  {
    abilityId: HS_BP2_011_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
    stepId: 'HS_BP2_011_REVEAL_MILLED_TOP_FIVE',
    topCount: 5,
    finishStep: 'FINISH_HS_BP2_011_MILL_TOP_FIVE',
  },
  {
    abilityId: HS_PB1_027_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FOUR_IF_CERISE_MEMBER_ABILITY_ID,
    stepId: 'HS_PB1_027_REVEAL_MILLED_TOP_FOUR',
    optionalDecisionStepId: 'HS_PB1_027_DECIDE_MILL_TOP_FOUR',
    topCount: 4,
    finishStep: 'FINISH_OPTIONAL_MILL_TOP_FOUR',
    conditionNotMetStep: 'SKIP_NO_CERISE_MEMBER_ON_STAGE',
    canStart: (game, playerId) =>
      hasStageMemberMatching(game, playerId, unitAliasIs('Cerise Bouquet')),
    requiresSourceInLiveZone: true,
  },
  {
    abilityId: N_BP7_031_LIVE_SUCCESS_MILL_TOP_THREE_ABILITY_ID,
    stepId: 'N_BP7_031_REVEAL_MILLED_TOP_THREE',
    topCount: 3,
    finishStep: 'FINISH_MILL_TOP_THREE',
    requiresSourceInLiveZone: true,
    sourceBaseCardCode: 'PL!N-bp7-031',
  },
];

export function registerDirectMillTopWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom;
}): void {
  for (const config of DIRECT_MILL_TOP_CONFIGS) {
    registerPendingAbilityStarterHandler(config.abilityId, (game, ability, options, context) =>
      startDirectMillTopWorkflow(
        game,
        ability,
        options.orderedResolution === true,
        config,
        context.continuePendingCardEffects,
        deps.enqueueTriggeredCardEffects
      )
    );
    registerActiveEffectStepHandler(config.abilityId, config.stepId, (game, _input, context) =>
      finishDirectMillTopWorkflow(game, context.continuePendingCardEffects, config)
    );
    if (config.optionalDecisionStepId) {
      registerActiveEffectStepHandler(
        config.abilityId,
        config.optionalDecisionStepId,
        (game, input, context) =>
          finishDirectMillTopDecision(
            game,
            input.selectedOptionId ?? null,
            context.continuePendingCardEffects,
            config,
            deps.enqueueTriggeredCardEffects
          )
      );
    }
  }
}

function startDirectMillTopWorkflow(
  game: GameState,
  ability: PendingAbilityState,
  orderedResolution: boolean,
  config: DirectMillTopConfig,
  continuePendingCardEffects: ContinuePendingCardEffects,
  enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom
): GameState {
  const player = getPlayerById(game, ability.controllerId);
  if (!player) {
    return game;
  }
  const sourceCard = getCardById(game, ability.sourceCardId);

  if (
    config.requiresSourceInLiveZone === true &&
    (!player.liveZone.cardIds.includes(ability.sourceCardId) ||
      sourceCard?.ownerId !== player.id ||
      (config.sourceBaseCardCode !== undefined &&
        !cardCodeMatchesBase(sourceCard.data.cardCode, config.sourceBaseCardCode)))
  ) {
    return continuePendingCardEffects(
      addAction(
        {
          ...game,
          pendingAbilities: game.pendingAbilities.filter(
            (candidate) => candidate.id !== ability.id
          ),
        },
        'RESOLVE_ABILITY',
        player.id,
        {
          pendingAbilityId: ability.id,
          abilityId: ability.abilityId,
          sourceCardId: ability.sourceCardId,
          step: 'SOURCE_INVALID_OR_NOT_IN_LIVE_ZONE',
        }
      ),
      orderedResolution
    );
  }

  if (config.canStart && !config.canStart(game, player.id)) {
    return continuePendingCardEffects(
      addAction(
        {
          ...game,
          pendingAbilities: game.pendingAbilities.filter(
            (candidate) => candidate.id !== ability.id
          ),
        },
        'RESOLVE_ABILITY',
        player.id,
        {
          pendingAbilityId: ability.id,
          abilityId: ability.abilityId,
          sourceCardId: ability.sourceCardId,
          step: config.conditionNotMetStep ?? 'CONDITION_NOT_MET',
        }
      ),
      orderedResolution
    );
  }

  if (config.optionalDecisionStepId) {
    return startPendingActiveEffect(game, {
      ability,
      playerId: player.id,
      activeEffect: {
        id: ability.id,
        abilityId: ability.abilityId,
        sourceCardId: ability.sourceCardId,
        controllerId: ability.controllerId,
        effectText: getAbilityEffectText(config.abilityId),
        stepId: config.optionalDecisionStepId,
        stepText: `可以将卡组顶${config.topCount}张放置入休息室。`,
        awaitingPlayerId: player.id,
        selectableOptions: [{ id: 'activate', label: '发动' }],
        canSkipSelection: true,
        skipSelectionLabel: '不发动',
        metadata: {
          orderedResolution,
          directMillTopDecision: true,
        },
      },
      actionPayload: {
        sourceCardId: ability.sourceCardId,
        step: 'START_OPTIONAL_MILL_TOP_DECISION',
        topCount: config.topCount,
      },
    });
  }

  return executeDirectMillTopWorkflow(
    game,
    ability,
    orderedResolution,
    config,
    enqueueTriggeredCardEffects
  );
}

function executeDirectMillTopWorkflow(
  game: GameState,
  ability: DirectMillTopAbilityContext,
  orderedResolution: boolean,
  config: DirectMillTopConfig,
  enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom
): GameState {
  const player = getPlayerById(game, ability.controllerId);
  if (!player) {
    return game;
  }

  const millResult = moveTopDeckCardsToWaitingRoomWithRefreshAndEnqueueTriggers(
    game,
    player.id,
    config.topCount,
    enqueueTriggeredCardEffects,
    {
      cause: {
        kind: 'CARD_EFFECT',
        playerId: player.id,
        sourceCardId: ability.sourceCardId,
        abilityId: ability.abilityId,
        pendingAbilityId: ability.id,
      },
    }
  );
  if (!millResult) {
    return game;
  }

  const milledCardIds = millResult.movedCardIds;
  const refreshText = millResult.refreshCount > 0 ? '期间发生卡组更新。' : '';

  return startPendingActiveEffect(millResult.gameState, {
    ability,
    playerId: player.id,
    activeEffect: withPublicRevealDwell({
      id: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      controllerId: ability.controllerId,
      effectText: getAbilityEffectText(config.abilityId),
      stepId: config.stepId,
      stepText: `已将卡组顶合计${milledCardIds.length}张放置入休息室。${refreshText}`,
      awaitingPlayerId: player.id,
      revealedCardIds: [...new Set(milledCardIds)],
      metadata: {
        sourceZone: ZoneType.MAIN_DECK,
        orderedResolution,
        milledCardIds,
        refreshCount: millResult.refreshCount,
      },
    }),
    actionPayload: {
      sourceCardId: ability.sourceCardId,
      step: 'MILL_TOP_CARDS',
      milledCardIds,
      refreshCount: millResult.refreshCount,
      // 牌已经移动。稍后结束公开展示时只推进结算，不再生成第二份摘要。
      publicEffectSummary: {
        effectKind: 'DIRECT_MILL_TOP',
        summaryStatus: 'COMPLETED',
        requestedMillCount: config.topCount,
      },
    },
  });
}

function finishDirectMillTopDecision(
  game: GameState,
  selectedOptionId: string | null,
  continuePendingCardEffects: ContinuePendingCardEffects,
  config: DirectMillTopConfig,
  enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom
): GameState {
  const effect = getCardActiveEffect(game);
  const player = effect ? getPlayerById(game, effect.controllerId) : null;
  if (
    !effect ||
    !player ||
    !config.optionalDecisionStepId ||
    effect.abilityId !== config.abilityId ||
    effect.stepId !== config.optionalDecisionStepId ||
    effect.metadata?.directMillTopDecision !== true
  ) {
    return game;
  }

  if (selectedOptionId !== null && selectedOptionId !== 'activate') {
    return game;
  }

  if (selectedOptionId !== 'activate') {
    return continuePendingCardEffects(
      addAction({ ...game, activeEffect: null }, 'RESOLVE_ABILITY', player.id, {
        pendingAbilityId: effect.id,
        abilityId: effect.abilityId,
        sourceCardId: effect.sourceCardId,
        step: 'DECLINE_MILL_TOP_CARDS',
      }),
      effect.metadata?.orderedResolution === true
    );
  }

  return executeDirectMillTopWorkflow(
    { ...game, activeEffect: null },
    {
      id: effect.id,
      abilityId: effect.abilityId,
      sourceCardId: effect.sourceCardId,
      controllerId: effect.controllerId,
    },
    effect.metadata?.orderedResolution === true,
    config,
    enqueueTriggeredCardEffects
  );
}

function finishDirectMillTopWorkflow(
  game: GameState,
  continuePendingCardEffects: ContinuePendingCardEffects,
  config: DirectMillTopConfig
): GameState {
  const effect = getCardActiveEffect(game);
  if (!effect || effect.abilityId !== config.abilityId || effect.stepId !== config.stepId) {
    return game;
  }

  const player = getPlayerById(game, effect.controllerId);
  if (!player) {
    return game;
  }

  const milledCardIds = getStringArrayMetadata(effect.metadata?.milledCardIds);
  const refreshCount =
    typeof effect.metadata?.refreshCount === 'number' ? effect.metadata.refreshCount : 0;

  return continuePendingCardEffects(
    addAction(
      {
        ...game,
        activeEffect: null,
      },
      'RESOLVE_ABILITY',
      player.id,
      {
        pendingAbilityId: effect.id,
        abilityId: effect.abilityId,
        sourceCardId: effect.sourceCardId,
        step: config.finishStep,
        milledCardIds,
        refreshCount,
      }
    ),
    effect.metadata?.orderedResolution === true
  );
}

function getStringArrayMetadata(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}
