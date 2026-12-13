import { getCardActiveEffect } from '../../../../domain/entities/game.js';
import { hasWaitingRoomSelectionReenteredAfter } from '../../../effects/waiting-room-selection-lifecycle.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import {
  completeRecoverySummary,
  paidSourceMemberCost,
  startSelectionSummary,
} from '../../runtime/selection-summary.js';
import type { EnergyActivationBasis } from '../../../../online/types.js';
import {
  isLiveCardData,
  isMemberCardData,
  type CardInstance,
} from '../../../../domain/entities/card.js';
import {
  addAction,
  getCardById,
  getPlayerById,
  type GameState,
} from '../../../../domain/entities/game.js';
import { findMemberSlot } from '../../../../domain/entities/player.js';
import { countSuccessZoneCardsForCardEffect } from '../../../../domain/rules/success-zone-card-queries.js';
import { CardType, GamePhase, OrientationState, ZoneType } from '../../../../shared/types/enums.js';
import {
  BP4_003_ACTIVATED_ABILITY_ID,
  ELI_ACTIVATED_ABILITY_ID,
  HS_CL1_008_ACTIVATED_SELF_SACRIFICE_RECOVER_HASUNOSORA_CARD_ABILITY_ID,
  N_BP7_015_ACTIVATED_SELF_SACRIFICE_RECOVER_MEMBER_ABILITY_ID,
  N_BP7_021_ACTIVATED_SELF_SACRIFICE_RECOVER_LIVE_ABILITY_ID,
  N_BP8_017_ACTIVATED_SELF_TO_WAITING_RECOVER_LIVE_ABILITY_ID,
  PB1_019_ACTIVATED_ABILITY_ID,
  PL_PB2_007_ACTIVATED_SELF_SACRIFICE_RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_ABILITY_ID,
  PR_017_ACTIVATED_RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_ABILITY_ID,
  RIN_ACTIVATED_ABILITY_ID,
  S_BP3_008_ACTIVATED_SELF_SACRIFICE_RECOVER_AQOURS_LIVE_ACTIVATE_ENERGY_ABILITY_ID,
  S_CL1_003_ACTIVATED_SELF_SACRIFICE_RECOVER_AQOURS_CARD_ABILITY_ID,
  S_CL1_009_ACTIVATED_SELF_SACRIFICE_RECOVER_MEMBER_ABILITY_ID,
  SP_BP4_018_ACTIVATED_SELF_SACRIFICE_RECOVER_LIELLA_CARD_ABILITY_ID,
} from '../../ability-ids.js';
import { findCardAbilityDefinitionById } from '../../definitions/lookup.js';
import {
  activateWaitingEnergyCardsForPlayer,
  recoverCardsFromWaitingRoomToHandForPlayer,
} from '../../runtime/actions.js';
import { registerActivatedAbilityHandler } from '../../runtime/activated-registry.js';
import {
  registerActivatedAbilityResourceQuery,
  selectWaitingRoomTargetsAfterSourceCost,
} from '../../runtime/ability-resource-query.js';
import { isDirectOrGrantedActivatedAbilitySource } from '../../runtime/granted-member-below-abilities.js';
import { wasRestoredAfterPublicCardSelectionConfirmation } from '../../runtime/public-card-selection-confirmation.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  recordAbilityUseForContext,
} from '../../runtime/workflow-helpers.js';
import {
  getSourceMemberToWaitingRoomCosts,
  paySourceMemberToWaitingRoomAndEnqueueLeaveStageTriggers,
  type EnqueueTriggeredCardEffectsForLeaveStage,
} from '../../runtime/leave-stage-triggers.js';
import { and, groupAliasIs, typeIs } from '../../../effects/card-selectors.js';
import {
  getCardIdsInZoneMatching,
  successLiveScoreForCardEffectAtLeast,
  sumSuccessfulLiveScoreForCardEffect,
} from '../../../effects/conditions.js';
import { getEnergyCardIdsByOrientation } from '../../../effects/energy.js';
import { clearPreviousStageMemberInstanceState } from '../../../effects/member-state.js';
import {
  createWaitingRoomToHandEffectState,
  createWaitingRoomToHandSelectionConfig,
  getZoneSelectionConfig,
  selectWaitingRoomCardIds,
} from '../../../effects/zone-selection.js';

const ELI_SELECT_WAITING_ROOM_MEMBER_STEP_ID = 'ELI_SELECT_WAITING_ROOM_MEMBER';
const RIN_SELECT_WAITING_ROOM_LIVE_STEP_ID = 'RIN_SELECT_WAITING_ROOM_LIVE';
const BP4_003_SELECT_WAITING_ROOM_LIVE_STEP_ID = 'BP4_003_SELECT_WAITING_ROOM_LIVE';
const PB1_019_SELECT_WAITING_ROOM_MEMBER_STEP_ID = 'PB1_019_SELECT_WAITING_ROOM_MEMBER';
const HS_CL1_008_SELECT_WAITING_ROOM_HASUNOSORA_CARD_STEP_ID =
  'HS_CL1_008_SELECT_WAITING_ROOM_HASUNOSORA_CARD';
const SP_BP4_018_SELECT_WAITING_ROOM_LIELLA_CARD_STEP_ID =
  'SP_BP4_018_SELECT_WAITING_ROOM_LIELLA_CARD';
const N_BP7_015_SELECT_WAITING_ROOM_MEMBER_STEP_ID = 'N_BP7_015_SELECT_WAITING_ROOM_MEMBER';
const N_BP7_021_SELECT_WAITING_ROOM_LIVE_STEP_ID = 'N_BP7_021_SELECT_WAITING_ROOM_LIVE';

type ContinuePendingCardEffects = (game: GameState, orderedResolution: boolean) => GameState;
type EnqueueTriggeredCardEffects = EnqueueTriggeredCardEffectsForLeaveStage;

export interface SelfSacrificeWaitingRoomToHandWorkflowDependencies {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffects;
}

interface SelfSacrificeWaitingRoomToHandWorkflowConfig {
  readonly abilityId: string;
  /** Canonical definition used for player-visible text by legacy resolver-only ability IDs. */
  readonly effectTextAbilityId?: string;
  readonly expectedBaseCardCodes: readonly string[];
  readonly stepId: string;
  readonly selectablePredicate: (card: CardInstance) => boolean;
  readonly selectionRequiredWhenHasTargets?: boolean;
  readonly stepText?: string;
  readonly selectionLabel?: string;
  readonly confirmSelectionLabel?: string;
  readonly postRecovery?:
    | {
        readonly kind: 'SUCCESS_LIVE_EFFECTIVE_SCORE_AT_LEAST';
        readonly threshold: number;
        readonly activateCount: number;
        readonly finishStep: string;
      }
    | {
        readonly kind: 'RECOVERED_AQOURS_LIVE_PRINTED_SCORE_AT_LEAST';
        readonly threshold: number;
        readonly activateCount: number;
        readonly finishStep: string;
      }
    | {
        readonly kind: 'OWN_SUCCESS_ZONE_OWNED_GROUP_CARD_COUNT';
        readonly groupAlias: string;
        readonly finishStep: string;
      };
}

const SELF_SACRIFICE_WAITING_ROOM_TO_HAND_WORKFLOWS: readonly SelfSacrificeWaitingRoomToHandWorkflowConfig[] =
  [
    {
      abilityId: N_BP8_017_ACTIVATED_SELF_TO_WAITING_RECOVER_LIVE_ABILITY_ID,
      expectedBaseCardCodes: getCardAbilityBaseCardCodes(
        N_BP8_017_ACTIVATED_SELF_TO_WAITING_RECOVER_LIVE_ABILITY_ID
      ),
      stepId: 'N_BP8_017_SELECT_WAITING_ROOM_LIVE',
      selectablePredicate: typeIs(CardType.LIVE),
      selectionRequiredWhenHasTargets: true,
      stepText: '请选择自己的休息室中1张LIVE卡加入手牌。',
      selectionLabel: '选择要加入手牌的LIVE卡',
      confirmSelectionLabel: '加入手牌',
    },
    {
      abilityId: S_CL1_009_ACTIVATED_SELF_SACRIFICE_RECOVER_MEMBER_ABILITY_ID,
      expectedBaseCardCodes: getCardAbilityBaseCardCodes(
        S_CL1_009_ACTIVATED_SELF_SACRIFICE_RECOVER_MEMBER_ABILITY_ID
      ),
      stepId: 'S_CL1_009_SELECT_WAITING_ROOM_MEMBER',
      selectablePredicate: typeIs(CardType.MEMBER),
      selectionRequiredWhenHasTargets: true,
      stepText: '请选择自己的休息室中1张成员卡加入手牌。',
      selectionLabel: '选择要加入手牌的成员卡',
      confirmSelectionLabel: '加入手牌',
    },
    {
      abilityId: S_CL1_003_ACTIVATED_SELF_SACRIFICE_RECOVER_AQOURS_CARD_ABILITY_ID,
      expectedBaseCardCodes: ['PL!S-cl1-003'],
      stepId: 'S_CL1_003_SELECT_WAITING_ROOM_AQOURS_CARD',
      selectablePredicate: groupAliasIs('Aqours'),
      selectionRequiredWhenHasTargets: true,
      stepText: '请选择自己的休息室中1张『Aqours』卡片加入手牌。',
      selectionLabel: '选择要加入手牌的Aqours卡',
      confirmSelectionLabel: '加入手牌',
    },
    {
      abilityId: PR_017_ACTIVATED_RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_ABILITY_ID,
      expectedBaseCardCodes: ['PL!-PR-017'],
      stepId: 'PR_017_SELECT_WAITING_ROOM_MUSE_LIVE',
      selectablePredicate: and(typeIs(CardType.LIVE), groupAliasIs("μ's")),
      selectionRequiredWhenHasTargets: true,
      postRecovery: {
        kind: 'SUCCESS_LIVE_EFFECTIVE_SCORE_AT_LEAST',
        threshold: 9,
        activateCount: 2,
        finishStep: 'RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_IF_SUCCESS_SCORE',
      },
    },
    {
      abilityId: S_BP3_008_ACTIVATED_SELF_SACRIFICE_RECOVER_AQOURS_LIVE_ACTIVATE_ENERGY_ABILITY_ID,
      expectedBaseCardCodes: ['PL!S-bp3-008'],
      stepId: 'S_BP3_008_SELECT_WAITING_ROOM_LIVE',
      selectablePredicate: typeIs(CardType.LIVE),
      selectionRequiredWhenHasTargets: true,
      stepText: '请选择1张LIVE卡加入手牌。',
      selectionLabel: '选择要加入手牌的LIVE卡',
      confirmSelectionLabel: '加入手牌',
      postRecovery: {
        kind: 'RECOVERED_AQOURS_LIVE_PRINTED_SCORE_AT_LEAST',
        threshold: 6,
        activateCount: 4,
        finishStep: 'RECOVER_LIVE_ACTIVATE_ENERGY_IF_AQOURS_SCORE',
      },
    },
    {
      abilityId: PL_PB2_007_ACTIVATED_SELF_SACRIFICE_RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_ABILITY_ID,
      expectedBaseCardCodes: ['PL!-pb2-007'],
      stepId: 'PL_PB2_007_SELECT_WAITING_ROOM_MUSE_LIVE',
      selectablePredicate: and(typeIs(CardType.LIVE), groupAliasIs("μ's")),
      selectionRequiredWhenHasTargets: true,
      stepText: '请选择自己的休息室中1张『μ’s』LIVE卡加入手牌。',
      selectionLabel: '选择要加入手牌的『μ’s』LIVE卡',
      confirmSelectionLabel: '加入手牌',
      postRecovery: {
        kind: 'OWN_SUCCESS_ZONE_OWNED_GROUP_CARD_COUNT',
        groupAlias: "μ's",
        finishStep: 'RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_PER_SUCCESS_MUSE_CARD',
      },
    },
    {
      // Legacy resolver/step compatibility only; PL!-sd1-002 is defined by the PB1_019 family.
      abilityId: ELI_ACTIVATED_ABILITY_ID,
      effectTextAbilityId: PB1_019_ACTIVATED_ABILITY_ID,
      expectedBaseCardCodes: ['PL!-sd1-002'],
      stepId: ELI_SELECT_WAITING_ROOM_MEMBER_STEP_ID,
      selectablePredicate: typeIs(CardType.MEMBER),
      selectionRequiredWhenHasTargets: true,
    },
    {
      abilityId: RIN_ACTIVATED_ABILITY_ID,
      expectedBaseCardCodes: getCardAbilityBaseCardCodes(RIN_ACTIVATED_ABILITY_ID),
      stepId: RIN_SELECT_WAITING_ROOM_LIVE_STEP_ID,
      selectablePredicate: typeIs(CardType.LIVE),
      selectionRequiredWhenHasTargets: true,
    },
    {
      abilityId: PB1_019_ACTIVATED_ABILITY_ID,
      expectedBaseCardCodes: getCardAbilityBaseCardCodes(PB1_019_ACTIVATED_ABILITY_ID),
      stepId: PB1_019_SELECT_WAITING_ROOM_MEMBER_STEP_ID,
      selectablePredicate: typeIs(CardType.MEMBER),
      selectionRequiredWhenHasTargets: true,
    },
    {
      // Legacy resolver/step compatibility only; PL!-bp4-003 is defined by the RIN family.
      abilityId: BP4_003_ACTIVATED_ABILITY_ID,
      effectTextAbilityId: RIN_ACTIVATED_ABILITY_ID,
      expectedBaseCardCodes: ['PL!-bp4-003'],
      stepId: BP4_003_SELECT_WAITING_ROOM_LIVE_STEP_ID,
      selectablePredicate: typeIs(CardType.LIVE),
      selectionRequiredWhenHasTargets: true,
    },
    {
      abilityId: HS_CL1_008_ACTIVATED_SELF_SACRIFICE_RECOVER_HASUNOSORA_CARD_ABILITY_ID,
      expectedBaseCardCodes: getCardAbilityBaseCardCodes(
        HS_CL1_008_ACTIVATED_SELF_SACRIFICE_RECOVER_HASUNOSORA_CARD_ABILITY_ID
      ),
      stepId: HS_CL1_008_SELECT_WAITING_ROOM_HASUNOSORA_CARD_STEP_ID,
      selectablePredicate: groupAliasIs('蓮ノ空'),
      selectionRequiredWhenHasTargets: true,
    },
    {
      abilityId: SP_BP4_018_ACTIVATED_SELF_SACRIFICE_RECOVER_LIELLA_CARD_ABILITY_ID,
      expectedBaseCardCodes: getCardAbilityBaseCardCodes(
        SP_BP4_018_ACTIVATED_SELF_SACRIFICE_RECOVER_LIELLA_CARD_ABILITY_ID
      ),
      stepId: SP_BP4_018_SELECT_WAITING_ROOM_LIELLA_CARD_STEP_ID,
      selectablePredicate: groupAliasIs('Liella!'),
      selectionRequiredWhenHasTargets: true,
    },
    {
      abilityId: N_BP7_015_ACTIVATED_SELF_SACRIFICE_RECOVER_MEMBER_ABILITY_ID,
      expectedBaseCardCodes: ['PL!N-bp7-015'],
      stepId: N_BP7_015_SELECT_WAITING_ROOM_MEMBER_STEP_ID,
      selectablePredicate: typeIs(CardType.MEMBER),
      selectionRequiredWhenHasTargets: true,
      stepText: '请选择自己的休息室中1张成员卡加入手牌。',
      selectionLabel: '选择要加入手牌的成员卡',
      confirmSelectionLabel: '加入手牌',
    },
    {
      abilityId: N_BP7_021_ACTIVATED_SELF_SACRIFICE_RECOVER_LIVE_ABILITY_ID,
      expectedBaseCardCodes: ['PL!N-bp7-021'],
      stepId: N_BP7_021_SELECT_WAITING_ROOM_LIVE_STEP_ID,
      selectablePredicate: typeIs(CardType.LIVE),
      selectionRequiredWhenHasTargets: true,
      stepText: '请选择自己的休息室中1张LIVE卡加入手牌。',
      selectionLabel: '选择要加入手牌的LIVE卡',
      confirmSelectionLabel: '加入手牌',
    },
  ];

export function registerSelfSacrificeWaitingRoomToHandWorkflowHandlers(
  dependencies: SelfSacrificeWaitingRoomToHandWorkflowDependencies
): void {
  for (const config of SELF_SACRIFICE_WAITING_ROOM_TO_HAND_WORKFLOWS) {
    registerActivatedAbilityHandler(
      config.abilityId,
      (game, playerId, cardId) =>
        startSelfSacrificeWaitingRoomToHandWorkflow(game, playerId, cardId, config, dependencies),
      (game, playerId, cardId) => {
        const player = getPlayerById(game, playerId);
        return player !== null && findMemberSlot(player, cardId) !== null;
      }
    );
    registerActivatedAbilityResourceQuery(config.abilityId, (game, playerId, cardId) => {
      const targetCardIds = selectWaitingRoomTargetsAfterSourceCost(
        game,
        playerId,
        cardId,
        config.selectablePredicate
      );
      const required = config.selectionRequiredWhenHasTargets === true && targetCardIds.length > 0;
      return {
        costs: getSourceMemberToWaitingRoomCosts(),
        targetCardIds,
        destination: 'HAND',
        immediateSelection: {
          stepId: config.stepId,
          // The SINGLE input contract selects one card; optional skipping is separate.
          min: 1,
          max: 1,
          canSkip: !required,
        },
      };
    });
    registerActiveEffectStepHandler(
      config.abilityId,
      config.stepId,
      (game, input, context) =>
        finishSelfSacrificeWaitingRoomToHandWorkflow(
          game,
          input.selectedCardId ?? null,
          input.selectedCardIds,
          context.continuePendingCardEffects
        ),
      queryCardSelection
    );
  }
}

function startSelfSacrificeWaitingRoomToHandWorkflow(
  game: GameState,
  playerId: string,
  cardId: string,
  config: SelfSacrificeWaitingRoomToHandWorkflowConfig,
  dependencies: SelfSacrificeWaitingRoomToHandWorkflowDependencies
): GameState {
  if (game.activeEffect || game.currentPhase !== GamePhase.MAIN_PHASE) {
    return game;
  }
  const activePlayerId = game.players[game.activePlayerIndex]?.id ?? null;
  if (activePlayerId !== playerId) {
    return game;
  }
  const player = getPlayerById(game, playerId);
  const sourceCard = getCardById(game, cardId);
  if (
    !player ||
    !sourceCard ||
    sourceCard.ownerId !== playerId ||
    !isDirectOrGrantedActivatedAbilitySource(
      game,
      playerId,
      cardId,
      config.abilityId,
      config.expectedBaseCardCodes
    ) ||
    !isMemberCardData(sourceCard.data)
  ) {
    return game;
  }
  const sourceSlot = findMemberSlot(player, cardId);
  if (!sourceSlot) {
    return game;
  }

  let state = recordAbilityUseForContext(game, player.id, {
    abilityId: config.abilityId,
    sourceCardId: cardId,
  });
  const costPayment = paySourceMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
    state,
    player.id,
    cardId,
    dependencies.enqueueTriggeredCardEffects
  );
  if (!costPayment) {
    return game;
  }
  state = costPayment.gameState;
  state = clearPreviousStageMemberInstanceState(state, player.id, cardId);
  const movedToWaitingRoomCardIds = costPayment.movedToWaitingRoomCardIds;

  const selectableCardIds = selectWaitingRoomCardIds(state, player.id, config.selectablePredicate);
  const selectionRequired =
    config.selectionRequiredWhenHasTargets === true && selectableCardIds.length > 0;
  const zoneSelection = createWaitingRoomToHandSelectionConfig({
    minCount: selectionRequired ? 1 : 0,
    optional: !selectionRequired,
  });
  const publicEffectSummaryContext = {
    ...startSelectionSummary(state, 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM'),
    ...paidSourceMemberCost(cardId, movedToWaitingRoomCardIds),
  } as const;

  state = {
    ...state,
    activeEffect: createWaitingRoomToHandEffectState({
      id: `${config.abilityId}:${cardId}:turn-${state.turnCount}:action-${state.actionHistory.length}`,
      abilityId: config.abilityId,
      sourceCardId: cardId,
      controllerId: player.id,
      effectText: getAbilityEffectText(config.effectTextAbilityId ?? config.abilityId),
      stepId: config.stepId,
      stepText: config.stepText,
      awaitingPlayerId: player.id,
      selectableCardIds,
      selectionLabel: config.selectionLabel,
      confirmSelectionLabel: config.confirmSelectionLabel,
      metadata: {
        sourceSlot,
        publicEffectSummaryContext,
        movedToWaitingRoomCardIds,
        waitingSelectionSequence: state.eventSequence,
      },
      zoneSelection,
    }),
  };

  return addAction(state, 'RESOLVE_ABILITY', player.id, {
    abilityId: config.abilityId,
    sourceCardId: cardId,
    step: 'PAY_COST',
    publicEffectSummary: publicEffectSummaryContext,
    fromSlot: sourceSlot,
    movedToWaitingRoomCardIds,
    selectableCardIds,
  });
}

function finishSelfSacrificeWaitingRoomToHandWorkflow(
  game: GameState,
  selectedCardId: string | null,
  selectedCardIds: readonly string[] | undefined,
  continuePendingCardEffects: ContinuePendingCardEffects
): GameState {
  const effect = getCardActiveEffect(game);
  if (!effect) {
    return game;
  }
  const player = getPlayerById(game, effect.controllerId);
  if (!player) {
    return game;
  }
  const config = SELF_SACRIFICE_WAITING_ROOM_TO_HAND_WORKFLOWS.find(
    (item) => item.abilityId === effect.abilityId
  );

  const orderedSelections =
    Array.isArray(selectedCardIds) && selectedCardIds.length > 0 ? selectedCardIds : [];
  const selectedCardIdsToMove =
    orderedSelections.length > 0
      ? orderedSelections
      : selectedCardId !== null
        ? [selectedCardId]
        : [];
  const zoneSelection = getZoneSelectionConfig(effect);
  const currentCandidates = config
    ? selectWaitingRoomCardIds(game, player.id, config.selectablePredicate)
    : [];
  const selectionReentered =
    selectedCardIdsToMove.length > 0 &&
    hasWaitingRoomSelectionReenteredAfter(
      game,
      selectedCardIdsToMove,
      effect.metadata?.waitingSelectionSequence
    );
  const recoveryResult = selectionReentered
    ? null
    : recoverCardsFromWaitingRoomToHandForPlayer(game, player.id, selectedCardIdsToMove, {
        candidateCardIds: (effect.selectableCardIds ?? []).filter((cardId) =>
          currentCandidates.includes(cardId)
        ),
        minCount: zoneSelection.minCount,
        maxCount: zoneSelection.maxCount,
      });
  if (!recoveryResult) {
    if (!wasRestoredAfterPublicCardSelectionConfirmation(effect)) return game;
    if (
      config?.postRecovery?.kind === 'OWN_SUCCESS_ZONE_OWNED_GROUP_CARD_COUNT' ||
      config?.postRecovery?.kind === 'SUCCESS_LIVE_EFFECTIVE_SCORE_AT_LEAST'
    ) {
      return finishPostRecovery(
        game,
        player.id,
        effect,
        config,
        [],
        'TARGET_INVALID',
        continuePendingCardEffects
      );
    }
    return continuePendingCardEffects(
      addAction({ ...game, activeEffect: null }, 'RESOLVE_ABILITY', player.id, {
        pendingAbilityId: effect.id,
        abilityId: effect.abilityId,
        sourceCardId: effect.sourceCardId,
        step: 'SELECTED_CARD_LEFT_WAITING_ROOM',
        ...completeRecoverySummary(
          effect.metadata,
          'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM',
          [],
          'TARGET_INVALID'
        ),
        selectedCardId: selectedCardIdsToMove[0] ?? null,
        selectedCardIds: selectedCardIdsToMove,
        movedCardIds: [],
        activatedEnergyCardIds: [],
      }),
      effect.metadata?.orderedResolution === true
    );
  }

  return finishPostRecovery(
    recoveryResult.gameState,
    player.id,
    effect,
    config,
    recoveryResult.movedCardIds,
    'NO_TARGET',
    continuePendingCardEffects
  );
}

function finishPostRecovery(
  game: GameState,
  playerId: string,
  effect: NonNullable<ReturnType<typeof getCardActiveEffect>>,
  config: SelfSacrificeWaitingRoomToHandWorkflowConfig | undefined,
  recoveredCardIds: readonly string[],
  emptyOutcome: 'NO_TARGET' | 'TARGET_INVALID',
  continuePendingCardEffects: ContinuePendingCardEffects
): GameState {
  const recoveredCard =
    recoveredCardIds.length === 1 ? getCardById(game, recoveredCardIds[0]) : null;
  let conditionMet = false;
  let conditionValue: number | null = null;
  let requestedActivationCount = 0;
  let basis: EnergyActivationBasis | undefined;
  if (config?.postRecovery?.kind === 'SUCCESS_LIVE_EFFECTIVE_SCORE_AT_LEAST') {
    conditionValue = sumSuccessfulLiveScoreForCardEffect(game, playerId, effect.sourceCardId, [
      playerId,
    ]);
    conditionMet = successLiveScoreForCardEffectAtLeast(
      game,
      playerId,
      effect.sourceCardId,
      [playerId],
      config.postRecovery.threshold
    );
    requestedActivationCount = config.postRecovery.activateCount;
    basis = {
      kind: 'SUCCESS_SCORE',
      score: conditionValue,
      threshold: config.postRecovery.threshold,
    };
  } else if (config?.postRecovery?.kind === 'RECOVERED_AQOURS_LIVE_PRINTED_SCORE_AT_LEAST') {
    conditionValue =
      recoveredCard && isLiveCardData(recoveredCard.data) ? recoveredCard.data.score : null;
    const matchesGroup =
      recoveredCard !== null &&
      isLiveCardData(recoveredCard.data) &&
      groupAliasIs('Aqours')(recoveredCard);
    conditionMet = matchesGroup && (conditionValue ?? 0) >= config.postRecovery.threshold;
    requestedActivationCount = config.postRecovery.activateCount;
    basis = {
      kind: 'RECOVERED_LIVE_SCORE',
      group: 'Aqours',
      matchesGroup,
      score: conditionValue,
      threshold: config.postRecovery.threshold,
    };
  } else if (config?.postRecovery?.kind === 'OWN_SUCCESS_ZONE_OWNED_GROUP_CARD_COUNT') {
    const groupSelector = groupAliasIs(config.postRecovery.groupAlias);
    conditionValue = countSuccessZoneCardsForCardEffect(
      game,
      playerId,
      effect.sourceCardId,
      getCardIdsInZoneMatching(game, playerId, ZoneType.SUCCESS_ZONE, groupSelector)
    );
    conditionMet = conditionValue > 0;
    requestedActivationCount = conditionValue;
    basis = {
      kind: 'SUCCESS_GROUP_COUNT',
      group: config.postRecovery.groupAlias,
      count: conditionValue,
    };
  }
  const waitingEnergyCount = getEnergyCardIdsByOrientation(
    game,
    playerId,
    OrientationState.WAITING
  ).length;
  const activationCount =
    conditionMet && config?.postRecovery
      ? Math.min(requestedActivationCount, waitingEnergyCount)
      : 0;
  const orientationChange =
    conditionMet && activationCount > 0
      ? activateWaitingEnergyCardsForPlayer(game, playerId, activationCount)
      : null;
  if (conditionMet && activationCount > 0 && !orientationChange) {
    return game;
  }
  const stateAfterEnergy = orientationChange?.gameState ?? game;

  const state = {
    ...stateAfterEnergy,
    activeEffect: null,
  };

  return continuePendingCardEffects(
    addAction(state, 'RESOLVE_ABILITY', playerId, {
      pendingAbilityId: effect.id,
      abilityId: effect.abilityId,
      sourceCardId: effect.sourceCardId,
      step: config?.postRecovery?.finishStep ?? 'FINISH',
      selectedCardId: recoveredCardIds[0] ?? null,
      selectedCardIds: recoveredCardIds,
      ...completeRecoverySummary(
        effect.metadata,
        'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM',
        recoveredCardIds,
        emptyOutcome,
        basis ? { basis, requestedCount: conditionMet ? requestedActivationCount : 0 } : undefined
      ),
      conditionValue,
      ...(config?.postRecovery?.kind === 'SUCCESS_LIVE_EFFECTIVE_SCORE_AT_LEAST'
        ? { successLiveScore: conditionValue }
        : {}),
      ...(config?.postRecovery?.kind === 'OWN_SUCCESS_ZONE_OWNED_GROUP_CARD_COUNT'
        ? { successGroupCardCount: conditionValue }
        : {}),
      conditionMet,
      activatedEnergyCardIds: orientationChange?.activatedEnergyCardIds ?? [],
      previousOrientations: orientationChange?.previousOrientations ?? [],
      nextOrientation: orientationChange?.nextOrientation ?? OrientationState.ACTIVE,
    }),
    effect.metadata?.orderedResolution === true
  );
}

function getCardAbilityBaseCardCodes(abilityId: string): readonly string[] {
  return findCardAbilityDefinitionById(abilityId)?.baseCardCodes ?? [];
}
