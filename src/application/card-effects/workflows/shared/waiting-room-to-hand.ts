import { getCardActiveEffect } from '../../../../domain/entities/game.js';
import { hasWaitingRoomSelectionReenteredAfter } from '../../../effects/waiting-room-selection-lifecycle.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { completeRecoverySummary, startSelectionSummary } from '../../runtime/selection-summary.js';
import { isLiveCardData, type CardInstance } from '../../../../domain/entities/card.js';
import {
  addAction,
  getOpponent,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { CardType } from '../../../../shared/types/enums.js';
import {
  SP_BP9_004_AUTO_LIELLA_BELOW_RECOVER_LIVE_ABILITY_ID,
  HS_BP9_007_AUTO_RECOVER_HIGH_SCORE_HASUNOSORA_LIVE_ABILITY_ID,
  HS_BP8_022_LIVE_SUCCESS_RECOVER_HASUNOSORA_LIVE_ABILITY_ID,
  HONOKA_ON_ENTER_ABILITY_ID,
  HS_BP2_002_ON_ENTER_RECOVER_LOW_COST_MEMBER_ABILITY_ID,
  HS_PB1_025_LIVE_SUCCESS_HAND_SIX_RECOVER_MEMBER_ABILITY_ID,
  KOTORI_ON_ENTER_ABILITY_ID,
  LL_BP7_001_LIVE_SUCCESS_RECOVER_MEMBER_ABILITY_ID,
  LL_BP7_001_ON_ENTER_RECOVER_LIVE_ABILITY_ID,
  LL_BP1_001_ON_ENTER_RECOVER_MEMBER_ABILITY_ID,
  N_BP7_002_ON_ENTER_THREE_QU4RTZ_RECOVER_CARD_ABILITY_ID,
  N_BP7_014_AUTO_LEAVE_STAGE_RECOVER_NIJIGASAKI_LIVE_ABILITY_ID,
  PL_PR_027_ON_ENTER_RECOVER_CARD_IF_SUCCESS_SCORE_ELEVEN_ABILITY_ID,
  PL_S_PB1_001_ON_ENTER_OPPONENT_HAND_TWO_MORE_RECOVER_LIVE_ABILITY_ID,
  PR_018_ON_ENTER_RECOVER_HIGH_SCORE_LIVE_ABILITY_ID,
  S_PB2_012_ON_ENTER_RECOVER_LOW_COST_MEMBER_ABILITY_ID,
  SP_BP1_007_ON_ENTER_ENERGY_ELEVEN_RECOVER_LIVE_ABILITY_ID,
  SP_BP7_019_ON_ENTER_THREE_FIVEYNCRISE_RECOVER_LIVE_ABILITY_ID,
} from '../../ability-ids.js';
import { findCardAbilityDefinitionById } from '../../definitions/lookup.js';
import { recoverCardsFromWaitingRoomToHandForPlayer } from '../../runtime/actions.js';
import { wasRestoredAfterPublicCardSelectionConfirmation } from '../../runtime/public-card-selection-confirmation.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  recordAbilityUseForContext,
  maybeStartConfirmablePendingAbilityConfirmation,
} from '../../runtime/workflow-helpers.js';
import {
  and,
  costLte,
  groupAliasIs,
  groupIs,
  typeIs,
  unitAliasIs,
} from '../../../effects/card-selectors.js';
import {
  countSuccessfulLiveCards,
  successLiveScoreForCardEffectAtLeast,
} from '../../../effects/conditions.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import {
  createWaitingRoomToHandEffectState,
  createWaitingRoomToHandSelectionConfig,
  getZoneSelectionConfig,
  selectWaitingRoomCardIds,
} from '../../../effects/zone-selection.js';

const SELECT_WAITING_ROOM_CARD_STEP_ID = 'SELECT_WAITING_ROOM_CARD';
const PL_S_PB1_001_SELECT_WAITING_ROOM_LIVE_STEP_ID = 'PL_S_PB1_001_SELECT_WAITING_ROOM_LIVE';
const PR_018_SELECT_HIGH_SCORE_LIVE_STEP_ID = 'PR_018_SELECT_HIGH_SCORE_LIVE_FROM_WAITING_ROOM';

type ContinuePendingCardEffects = (game: GameState, orderedResolution: boolean) => GameState;

export type WaitingRoomToHandCountRule =
  | {
      readonly exactCount: number;
      readonly minCount?: never;
      readonly maxCount?: never;
    }
  | {
      readonly exactCount?: never;
      readonly minCount: number;
      readonly maxCount: number;
    };

export interface WaitingRoomToHandAbilityContext {
  readonly id: string;
  readonly abilityId: string;
  readonly sourceCardId: string;
  readonly controllerId: string;
}

export interface WaitingRoomToHandWorkflowConfig {
  readonly reportRecovery?: boolean;
  readonly ability: WaitingRoomToHandAbilityContext;
  readonly effectText: string;
  readonly stepId: string;
  readonly candidateBuilder: (game: GameState, playerId: string) => readonly string[];
  readonly countRule: WaitingRoomToHandCountRule;
  readonly optional: boolean;
  readonly orderedResolution: boolean;
  readonly stepText?: string;
  readonly selectionLabel?: string;
  readonly confirmSelectionLabel?: string;
  readonly selectionRequiredWhenHasTargets?: boolean;
  readonly canStart?: (game: GameState, playerId: string, sourceCardId: string) => boolean;
  readonly conditionNotMetActionStep?: string;
  readonly noCandidatesActionStep?: string;
  readonly confirmNoCandidates?: boolean;
  readonly trackWaitingRoomTargetLifecycle?: boolean;
}

interface RegisteredWaitingRoomToHandWorkflowConfig extends Omit<
  WaitingRoomToHandWorkflowConfig,
  'ability' | 'effectText' | 'orderedResolution' | 'reportRecovery' | 'candidateBuilder'
> {
  readonly abilityId: string;
  /** null 表示条件未满足但仍保留原有的可跳过窗口，区别于满足条件却没有目标。 */
  readonly candidateBuilder: (game: GameState, playerId: string) => readonly string[] | null;
}

const WAITING_ROOM_TO_HAND_WORKFLOWS: readonly RegisteredWaitingRoomToHandWorkflowConfig[] = [
  {
    abilityId: SP_BP9_004_AUTO_LIELLA_BELOW_RECOVER_LIVE_ABILITY_ID,
    stepId: 'SP_BP9_004_SELECT_WAITING_ROOM_LIVE',
    stepText: '请选择自己的休息室中1张LIVE卡加入手牌。',
    selectionLabel: '选择要加入手牌的LIVE卡',
    confirmSelectionLabel: '加入手牌',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, typeIs(CardType.LIVE)),
    countRule: { exactCount: 1 },
    optional: false,
    noCandidatesActionStep: 'NO_WAITING_ROOM_LIVE_TARGET',
    trackWaitingRoomTargetLifecycle: true,
  },
  {
    abilityId: HS_BP9_007_AUTO_RECOVER_HIGH_SCORE_HASUNOSORA_LIVE_ABILITY_ID,
    stepId: 'HS_BP9_007_SELECT_HASUNOSORA_LIVE',
    stepText: '请选择自己的休息室中1张分数大于等于4的『莲之空』LIVE卡加入手牌。',
    selectionLabel: '选择要加入手牌的莲之空LIVE卡',
    confirmSelectionLabel: '加入手牌',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(
        game,
        playerId,
        and(groupAliasIs('蓮ノ空'), (card) => isLiveCardData(card.data) && card.data.score >= 4)
      ),
    countRule: { exactCount: 1 },
    optional: false,
    noCandidatesActionStep: 'NO_WAITING_ROOM_HIGH_SCORE_HASUNOSORA_LIVE_TARGET',
    trackWaitingRoomTargetLifecycle: true,
  },
  {
    abilityId: HS_BP8_022_LIVE_SUCCESS_RECOVER_HASUNOSORA_LIVE_ABILITY_ID,
    stepId: 'HS_BP8_022_SELECT_HASUNOSORA_LIVE',
    stepText: '请选择自己的休息室中1张『莲之空』LIVE卡加入手牌。',
    selectionLabel: '选择要加入手牌的莲之空LIVE卡',
    confirmSelectionLabel: '加入手牌',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, and(typeIs(CardType.LIVE), groupAliasIs('蓮ノ空'))),
    countRule: { exactCount: 1 },
    optional: false,
    noCandidatesActionStep: 'NO_WAITING_ROOM_HASUNOSORA_LIVE_TARGET',
    confirmNoCandidates: true,
    trackWaitingRoomTargetLifecycle: true,
  },
  {
    abilityId: LL_BP7_001_ON_ENTER_RECOVER_LIVE_ABILITY_ID,
    stepId: 'LL_BP7_001_SELECT_WAITING_ROOM_LIVE',
    stepText: '请选择自己的休息室中1张LIVE卡加入手牌。',
    selectionLabel: '选择要加入手牌的LIVE卡',
    confirmSelectionLabel: '加入手牌',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, typeIs(CardType.LIVE)),
    countRule: { exactCount: 1 },
    optional: false,
    noCandidatesActionStep: 'NO_WAITING_ROOM_LIVE_TARGET',
  },
  {
    abilityId: LL_BP7_001_LIVE_SUCCESS_RECOVER_MEMBER_ABILITY_ID,
    stepId: 'LL_BP7_001_SELECT_WAITING_ROOM_MEMBER',
    stepText: '请选择自己的休息室中1张成员卡加入手牌。',
    selectionLabel: '选择要加入手牌的成员卡',
    confirmSelectionLabel: '加入手牌',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, typeIs(CardType.MEMBER)),
    countRule: { exactCount: 1 },
    optional: false,
    noCandidatesActionStep: 'NO_WAITING_ROOM_MEMBER_TARGET',
  },
  {
    abilityId: HONOKA_ON_ENTER_ABILITY_ID,
    stepId: SELECT_WAITING_ROOM_CARD_STEP_ID,
    candidateBuilder: (game, playerId) =>
      countSuccessfulLiveCards(game, playerId) >= 2
        ? selectWaitingRoomCardIds(game, playerId, typeIs(CardType.LIVE))
        : null,
    countRule: { minCount: 0, maxCount: 1 },
    optional: true,
  },
  {
    abilityId: KOTORI_ON_ENTER_ABILITY_ID,
    stepId: SELECT_WAITING_ROOM_CARD_STEP_ID,
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(
        game,
        playerId,
        and(typeIs(CardType.MEMBER), costLte(4), groupIs("μ's"))
      ),
    countRule: { minCount: 0, maxCount: 1 },
    optional: true,
  },
  {
    abilityId: LL_BP1_001_ON_ENTER_RECOVER_MEMBER_ABILITY_ID,
    stepId: SELECT_WAITING_ROOM_CARD_STEP_ID,
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, typeIs(CardType.MEMBER)),
    countRule: { minCount: 0, maxCount: 1 },
    optional: true,
  },
  {
    abilityId: S_PB2_012_ON_ENTER_RECOVER_LOW_COST_MEMBER_ABILITY_ID,
    stepId: SELECT_WAITING_ROOM_CARD_STEP_ID,
    stepText: '请选择自己休息室中1张费用小于等于2的成员卡加入手牌。',
    selectionLabel: '选择要加入手牌的成员卡',
    confirmSelectionLabel: '加入手牌',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, and(typeIs(CardType.MEMBER), costLte(2))),
    countRule: { exactCount: 1 },
    optional: false,
    noCandidatesActionStep: 'NO_WAITING_ROOM_MEMBER_TARGET',
    trackWaitingRoomTargetLifecycle: true,
  },
  {
    abilityId: HS_BP2_002_ON_ENTER_RECOVER_LOW_COST_MEMBER_ABILITY_ID,
    stepId: SELECT_WAITING_ROOM_CARD_STEP_ID,
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, and(typeIs(CardType.MEMBER), costLte(2))),
    countRule: { minCount: 0, maxCount: 2 },
    optional: true,
  },
  {
    abilityId: PR_018_ON_ENTER_RECOVER_HIGH_SCORE_LIVE_ABILITY_ID,
    stepId: PR_018_SELECT_HIGH_SCORE_LIVE_STEP_ID,
    stepText: '请选择自己的休息室中1张分数大于等于6的LIVE卡加入手牌。',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, highScoreLiveCard),
    countRule: { minCount: 0, maxCount: 1 },
    optional: true,
    selectionRequiredWhenHasTargets: true,
  },
  {
    abilityId: PL_PR_027_ON_ENTER_RECOVER_CARD_IF_SUCCESS_SCORE_ELEVEN_ABILITY_ID,
    stepId: 'PL_PR_027_SELECT_WAITING_ROOM_CARD',
    stepText: '请选择自己的休息室中1张卡片加入手牌。',
    selectionLabel: '选择要加入手牌的卡',
    confirmSelectionLabel: '加入手牌',
    canStart: (game, playerId, sourceCardId) =>
      successLiveScoreForCardEffectAtLeast(game, playerId, sourceCardId, [playerId], 11),
    conditionNotMetActionStep: 'SUCCESS_SCORE_BELOW_ELEVEN',
    noCandidatesActionStep: 'NO_WAITING_ROOM_CARD_TARGET',
    candidateBuilder: (game, playerId) => selectWaitingRoomCardIds(game, playerId, () => true),
    countRule: { exactCount: 1 },
    optional: false,
    trackWaitingRoomTargetLifecycle: true,
  },
  {
    abilityId: PL_S_PB1_001_ON_ENTER_OPPONENT_HAND_TWO_MORE_RECOVER_LIVE_ABILITY_ID,
    stepId: PL_S_PB1_001_SELECT_WAITING_ROOM_LIVE_STEP_ID,
    stepText: '请选择自己休息室中1张LIVE卡加入手牌。',
    canStart: opponentHasAtLeastTwoMoreHandCards,
    conditionNotMetActionStep: 'SKIP_OPPONENT_HAND_NOT_TWO_MORE',
    noCandidatesActionStep: 'NO_WAITING_ROOM_LIVE_TARGET',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, typeIs(CardType.LIVE)),
    countRule: { minCount: 0, maxCount: 1 },
    optional: true,
    selectionRequiredWhenHasTargets: true,
  },
  {
    abilityId: SP_BP1_007_ON_ENTER_ENERGY_ELEVEN_RECOVER_LIVE_ABILITY_ID,
    stepId: 'SP_BP1_007_SELECT_WAITING_ROOM_LIVE',
    stepText: '请选择自己休息室中1张LIVE卡加入手牌。',
    canStart: (game, playerId) => {
      const player = getPlayerById(game, playerId);
      return player !== null && player.energyZone.cardIds.length >= 11;
    },
    conditionNotMetActionStep: 'ENERGY_COUNT_BELOW_ELEVEN',
    noCandidatesActionStep: 'NO_WAITING_ROOM_LIVE_TARGET',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, typeIs(CardType.LIVE)),
    countRule: { exactCount: 1 },
    optional: false,
  },
  {
    abilityId: HS_PB1_025_LIVE_SUCCESS_HAND_SIX_RECOVER_MEMBER_ABILITY_ID,
    stepId: 'HS_PB1_025_SELECT_WAITING_ROOM_MEMBER',
    stepText: '请选择自己休息室中1张成员卡加入手牌。',
    canStart: (game, playerId) => {
      const player = getPlayerById(game, playerId);
      return player !== null && player.hand.cardIds.length <= 6;
    },
    conditionNotMetActionStep: 'SKIP_HAND_MORE_THAN_SIX',
    noCandidatesActionStep: 'NO_WAITING_ROOM_MEMBER_TARGET',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, typeIs(CardType.MEMBER)),
    countRule: { minCount: 0, maxCount: 1 },
    optional: true,
    selectionRequiredWhenHasTargets: true,
  },
  {
    abilityId: N_BP7_002_ON_ENTER_THREE_QU4RTZ_RECOVER_CARD_ABILITY_ID,
    stepId: 'N_BP7_002_SELECT_WAITING_ROOM_CARD',
    stepText: '请选择自己的休息室中1张卡片加入手牌。',
    selectionLabel: '选择要加入手牌的卡',
    confirmSelectionLabel: '加入手牌',
    canStart: (game, playerId) =>
      getStageMemberCardIdsMatching(game, playerId, unitAliasIs('QU4RTZ')).length >= 3,
    conditionNotMetActionStep: 'QU4RTZ_STAGE_MEMBER_COUNT_BELOW_THREE',
    noCandidatesActionStep: 'NO_WAITING_ROOM_CARD_TARGET',
    candidateBuilder: (game, playerId) => selectWaitingRoomCardIds(game, playerId, () => true),
    countRule: { exactCount: 1 },
    optional: false,
  },
  {
    abilityId: N_BP7_014_AUTO_LEAVE_STAGE_RECOVER_NIJIGASAKI_LIVE_ABILITY_ID,
    stepId: 'N_BP7_014_SELECT_WAITING_ROOM_NIJIGASAKI_LIVE',
    stepText: '请选择自己的休息室中1张『虹咲』LIVE卡加入手牌。',
    selectionLabel: '选择要加入手牌的虹咲LIVE卡',
    confirmSelectionLabel: '加入手牌',
    noCandidatesActionStep: 'NO_WAITING_ROOM_NIJIGASAKI_LIVE_TARGET',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, and(typeIs(CardType.LIVE), groupAliasIs('虹ヶ咲'))),
    countRule: { exactCount: 1 },
    optional: false,
  },
  {
    abilityId: SP_BP7_019_ON_ENTER_THREE_FIVEYNCRISE_RECOVER_LIVE_ABILITY_ID,
    stepId: 'SP_BP7_019_SELECT_WAITING_ROOM_LIVE',
    stepText: '请选择自己的休息室中1张LIVE卡加入手牌。',
    selectionLabel: '选择要加入手牌的LIVE卡',
    confirmSelectionLabel: '加入手牌',
    canStart: (game, playerId) =>
      getStageMemberCardIdsMatching(game, playerId, unitAliasIs('5yncri5e!')).length >= 3,
    conditionNotMetActionStep: 'FIVEYNCRISE_STAGE_MEMBER_COUNT_BELOW_THREE',
    noCandidatesActionStep: 'NO_WAITING_ROOM_LIVE_TARGET',
    candidateBuilder: (game, playerId) =>
      selectWaitingRoomCardIds(game, playerId, typeIs(CardType.LIVE)),
    countRule: { exactCount: 1 },
    optional: false,
  },
];

export function registerWaitingRoomToHandWorkflowHandlers(): void {
  for (const config of WAITING_ROOM_TO_HAND_WORKFLOWS) {
    registerPendingAbilityStarterHandler(config.abilityId, (game, ability, options, context) => {
      const player = getPlayerById(game, ability.controllerId);
      if (!player) {
        return game;
      }
      const orderedResolution = options.orderedResolution === true;
      if (config.canStart && !config.canStart(game, player.id, ability.sourceCardId)) {
        return consumeWaitingRoomToHandPending(
          game,
          ability,
          player.id,
          orderedResolution,
          context.continuePendingCardEffects,
          config.conditionNotMetActionStep ?? 'SKIP_CONDITION_NOT_MET'
        );
      }
      const candidates = config.candidateBuilder(game, player.id);
      const selectableCardIds = candidates ?? [];
      const noCandidatesStep = selectableCardIds.length === 0 && config.noCandidatesActionStep;
      if (noCandidatesStep && config.confirmNoCandidates) {
        const confirmation = maybeStartConfirmablePendingAbilityConfirmation(
          game,
          ability,
          options,
          {
            effectText: `${getAbilityEffectText(config.abilityId)}（当前休息室中没有可选择的『莲之空』LIVE卡，实际不加入手牌。）`,
          }
        );
        if (confirmation) return confirmation;
      }
      // Mandatory recovery spends its turn use even when no target remains.
      const state =
        findCardAbilityDefinitionById(ability.abilityId)?.perTurnLimit !== undefined
          ? recordAbilityUseForContext(game, player.id, {
              ...ability,
              pendingAbilityId: ability.id,
            })
          : game;
      if (noCandidatesStep) {
        return consumeWaitingRoomToHandPending(
          state,
          ability,
          player.id,
          orderedResolution,
          context.continuePendingCardEffects,
          noCandidatesStep,
          {
            selectableCardIds,
            publicEffectSummary: {
              effectKind: 'RECOVER_FROM_WAITING_ROOM',
              summaryStatus: 'COMPLETED',
              recoveryOutcome: 'NO_TARGET',
            },
          }
        );
      }

      return startWaitingRoomToHandWorkflow(state, {
        reportRecovery: candidates !== null,
        ability,
        effectText: getAbilityEffectText(config.abilityId),
        stepId: config.stepId,
        stepText: config.stepText,
        selectionLabel: config.selectionLabel,
        confirmSelectionLabel: config.confirmSelectionLabel,
        candidateBuilder: () => selectableCardIds,
        countRule: config.countRule,
        optional: config.optional,
        selectionRequiredWhenHasTargets: config.selectionRequiredWhenHasTargets,
        trackWaitingRoomTargetLifecycle: config.trackWaitingRoomTargetLifecycle,
        orderedResolution,
      });
    });
    registerActiveEffectStepHandler(
      config.abilityId,
      config.stepId,
      (game, input, context) => {
        const effect = getCardActiveEffect(game);
        const currentCandidateCardIds = effect
          ? (config.candidateBuilder(game, effect.controllerId) ?? [])
          : [];
        return finishWaitingRoomToHandWorkflow(
          game,
          input.selectedCardId ?? null,
          input.selectedCardIds,
          context.continuePendingCardEffects,
          {
            currentCandidateCardIds,
            trackWaitingRoomTargetLifecycle: config.trackWaitingRoomTargetLifecycle,
          }
        );
      },
      queryCardSelection
    );
  }
}

export interface FinishWaitingRoomToHandWorkflowOptions {
  readonly currentCandidateCardIds?: readonly string[];
  readonly trackWaitingRoomTargetLifecycle?: boolean;
}

export function startWaitingRoomToHandWorkflow(
  game: GameState,
  config: WaitingRoomToHandWorkflowConfig
): GameState {
  const player = getPlayerById(game, config.ability.controllerId);
  if (!player) {
    return game;
  }

  const selectableCardIds = config.candidateBuilder(game, player.id);
  const countRule = resolveEffectiveCountRule(
    config.countRule,
    config.selectionRequiredWhenHasTargets === true && selectableCardIds.length > 0
  );
  const summary = config.reportRecovery
    ? startSelectionSummary(game, 'RECOVER_FROM_WAITING_ROOM')
    : undefined;

  return addAction(
    {
      ...game,
      pendingAbilities: game.pendingAbilities.filter(
        (candidate) => candidate.id !== config.ability.id
      ),
      activeEffect: createWaitingRoomToHandEffectState({
        id: config.ability.id,
        abilityId: config.ability.abilityId,
        sourceCardId: config.ability.sourceCardId,
        controllerId: config.ability.controllerId,
        effectText: config.effectText,
        stepId: config.stepId,
        stepText: config.stepText,
        selectionLabel: config.selectionLabel,
        confirmSelectionLabel: config.confirmSelectionLabel,
        awaitingPlayerId: player.id,
        selectableCardIds,
        metadata: {
          orderedResolution: config.orderedResolution,
          ...(summary ? { publicEffectSummaryContext: summary } : {}),
          ...(config.trackWaitingRoomTargetLifecycle
            ? { waitingSelectionSequence: game.eventSequence }
            : {}),
        },
        zoneSelection: createWaitingRoomToHandSelectionConfig({
          minCount: getMinCount(countRule),
          maxCount: getMaxCount(countRule),
          optional: getMinCount(countRule) === 0 && config.optional,
        }),
      }),
    },
    'RESOLVE_ABILITY',
    player.id,
    {
      pendingAbilityId: config.ability.id,
      abilityId: config.ability.abilityId,
      sourceCardId: config.ability.sourceCardId,
      step: 'START_SELECT_WAITING_ROOM_CARD',
      ...(summary ? { publicEffectSummary: summary } : {}),
      selectableCardIds,
    }
  );
}

function consumeWaitingRoomToHandPending(
  game: GameState,
  ability: PendingAbilityState,
  playerId: string,
  orderedResolution: boolean,
  continuePendingCardEffects: ContinuePendingCardEffects,
  step: string,
  payload: Readonly<Record<string, unknown>> = {}
): GameState {
  const state = {
    ...game,
    pendingAbilities: game.pendingAbilities.filter((candidate) => candidate.id !== ability.id),
  };
  return continuePendingCardEffects(
    addAction(state, 'RESOLVE_ABILITY', playerId, {
      pendingAbilityId: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      step,
      ...payload,
    }),
    orderedResolution
  );
}

export function finishWaitingRoomToHandWorkflow(
  game: GameState,
  selectedCardId: string | null,
  selectedCardIds: readonly string[] | undefined,
  continuePendingCardEffects: ContinuePendingCardEffects,
  options: FinishWaitingRoomToHandWorkflowOptions = {}
): GameState {
  const effect = getCardActiveEffect(game);
  if (!effect) {
    return game;
  }

  const player = getPlayerById(game, effect.controllerId);
  if (!player) {
    return game;
  }

  const orderedSelections =
    Array.isArray(selectedCardIds) && selectedCardIds.length > 0 ? selectedCardIds : [];
  const selectedCardIdsToMove =
    orderedSelections.length > 0
      ? orderedSelections
      : selectedCardId !== null
        ? [selectedCardId]
        : [];
  const zoneSelection = getZoneSelectionConfig(effect);
  const originalCandidateCardIds = effect.selectableCardIds ?? [];
  const currentCandidateCardIdSet = new Set(
    options.currentCandidateCardIds ?? originalCandidateCardIds
  );
  const currentlyEligibleOriginalCandidateCardIds = originalCandidateCardIds.filter(
    (cardId) =>
      currentCandidateCardIdSet.has(cardId) &&
      (options.trackWaitingRoomTargetLifecycle !== true ||
        !hasWaitingRoomSelectionReenteredAfter(
          game,
          [cardId],
          effect.metadata?.waitingSelectionSequence
        ))
  );
  if (
    wasRestoredAfterPublicCardSelectionConfirmation(effect) &&
    selectedCardIdsToMove.some(
      (cardId) => !currentlyEligibleOriginalCandidateCardIds.includes(cardId)
    )
  ) {
    const state = { ...game, activeEffect: null };
    return continuePendingCardEffects(
      addAction(state, 'RESOLVE_ABILITY', player.id, {
        pendingAbilityId: effect.id,
        abilityId: effect.abilityId,
        sourceCardId: effect.sourceCardId,
        step: 'STALE_SELECTION_NO_LONGER_ELIGIBLE',
        ...completeRecoverySummary(
          effect.metadata,
          'RECOVER_FROM_WAITING_ROOM',
          [],
          'TARGET_INVALID'
        ),
        selectedCardIds: selectedCardIdsToMove,
        currentCandidateCardIds: currentlyEligibleOriginalCandidateCardIds,
      }),
      effect.metadata?.orderedResolution === true
    );
  }
  const recoveryResult = recoverCardsFromWaitingRoomToHandForPlayer(
    game,
    player.id,
    selectedCardIdsToMove,
    {
      candidateCardIds: currentlyEligibleOriginalCandidateCardIds,
      minCount: zoneSelection.minCount,
      maxCount: zoneSelection.maxCount,
    }
  );
  if (!recoveryResult) {
    return game;
  }

  const state = {
    ...recoveryResult.gameState,
    activeEffect: null,
  };

  return continuePendingCardEffects(
    addAction(state, 'RESOLVE_ABILITY', player.id, {
      pendingAbilityId: effect.id,
      abilityId: effect.abilityId,
      sourceCardId: effect.sourceCardId,
      step: 'FINISH',
      selectedCardId: recoveryResult.movedCardIds[0] ?? null,
      selectedCardIds: recoveryResult.movedCardIds,
      ...completeRecoverySummary(
        effect.metadata,
        'RECOVER_FROM_WAITING_ROOM',
        recoveryResult.movedCardIds,
        currentlyEligibleOriginalCandidateCardIds.length > 0 ? 'DECLINED' : 'NO_TARGET'
      ),
    }),
    effect.metadata?.orderedResolution === true
  );
}

function resolveEffectiveCountRule(
  countRule: WaitingRoomToHandCountRule,
  selectionRequiredWhenHasTargets: boolean
): WaitingRoomToHandCountRule {
  if (!selectionRequiredWhenHasTargets || countRule.exactCount !== undefined) {
    return countRule;
  }
  return {
    minCount: Math.max(1, countRule.minCount),
    maxCount: countRule.maxCount,
  };
}

function getMinCount(countRule: WaitingRoomToHandCountRule): number {
  return countRule.exactCount ?? countRule.minCount;
}

function getMaxCount(countRule: WaitingRoomToHandCountRule): number {
  return countRule.exactCount ?? countRule.maxCount;
}

function highScoreLiveCard(card: CardInstance): boolean {
  const score = (card.data as { readonly score?: unknown }).score;
  return typeIs(CardType.LIVE)(card) && typeof score === 'number' && score >= 6;
}

function opponentHasAtLeastTwoMoreHandCards(game: GameState, playerId: string): boolean {
  const player = getPlayerById(game, playerId);
  const opponent = getOpponent(game, playerId);
  return !!player && !!opponent && opponent.hand.cardIds.length >= player.hand.cardIds.length + 2;
}
