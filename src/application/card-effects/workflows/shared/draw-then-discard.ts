import { getCardActiveEffect } from '../../../../domain/entities/game.js';
import { addAction, getPlayerById, type GameState } from '../../../../domain/entities/game.js';
import { findMemberSlot } from '../../../../domain/entities/player.js';
import { SlotPosition, ZoneType } from '../../../../shared/types/enums.js';
import {
  PL_BP8_015_LIVE_SUCCESS_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
  HS_BP2_015_LEAVE_STAGE_DRAW_TWO_DISCARD_ONE_ABILITY_ID,
  HS_BP8_014_LEAVE_STAGE_DISCARD_TWO_ABILITY_ID,
  HS_BP1_006_ON_ENTER_DRAW_DISCARD_ABILITY_ID,
  HS_BP1_006_ON_ENTER_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
  HS_BP6_030_LIVE_START_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
  HS_BP6_019_LEAVE_STAGE_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
  HS_SD1_017_LIVE_SUCCESS_HASUNOSORA_STAGE_DRAW_DISCARD_ABILITY_ID,
  MEMBER_LIVE_SUCCESS_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
  MEMBER_ON_ENTER_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
  N_BP4_018_MAIN_PHASE_ACTIVE_TO_WAITING_DRAW_DISCARD_ABILITY_ID,
  BP6_011_LIVE_SUCCESS_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
  PL_S_PB1_024_LIVE_SUCCESS_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
  HS_SD1_008_ON_ENTER_DRAW_TWO_DISCARD_ONE_ABILITY_ID,
  SHIKI_ON_ENTER_LEFT_DRAW_DISCARD_ABILITY_ID,
  SP_BP4_003_ON_ENTER_SIDE_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
  SP_PB2_036_ON_ENTER_RIGHT_SIDE_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
  SP_PB2_037_ON_ENTER_LEFT_SIDE_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
  S_PB2_000_ON_ENTER_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
  N_BP8_011_DECK_REFRESH_DRAW_TWO_DISCARD_ONE_ABILITY_ID,
} from '../../ability-ids.js';
import {
  drawSummary,
  completeDrawDiscardSummary,
  type DrawSummaryCosts,
} from '../../runtime/draw-summary.js';
import { drawCardsForPlayer } from '../../runtime/actions.js';
import { groupAliasIs } from '../../../effects/card-selectors.js';
import { hasStageMemberMatching } from '../../../effects/conditions.js';
import {
  discardHandCardsToWaitingRoomAndEnqueueTriggers,
  type EnqueueTriggeredCardEffectsForEnterWaitingRoom,
} from '../../runtime/enter-waiting-room-triggers.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  recordAbilityUseForContext,
} from '../../runtime/workflow-helpers.js';
import { registerDrawOnePlaceHandBottomWorkflowHandlers } from './draw-one-place-hand-bottom.js';

const SHIKI_LEFT_SELECT_DISCARD_STEP_ID = 'SHIKI_LEFT_SELECT_DISCARD_AFTER_DRAW';
const HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID = 'HS_BP1_006_ON_ENTER_SELECT_DISCARD';
const N_BP4_018_SELECT_DISCARD_STEP_ID = 'N_BP4_018_SELECT_DISCARD';

type ContinuePendingCardEffects = (game: GameState, orderedResolution: boolean) => GameState;

export interface DrawThenDiscardCardsWorkflowConfig extends DrawSummaryCosts {
  readonly ability: DrawThenDiscardAbilityContext;
  readonly effectText: string;
  readonly drawCount: number;
  readonly discardCount: number;
  readonly stepId: string;
  readonly orderedResolution: boolean;
  readonly continuePendingCardEffects?: ContinuePendingCardEffects;
  readonly recordAbilityUseOnStart?: boolean;
  readonly requiredSourceSlot?: SlotPosition;
  readonly requiredSourceSlots?: readonly SlotPosition[];
  readonly requiresLeaveStageToWaitingRoom?: boolean;
  readonly requiredStageMemberGroup?: string;
  readonly selectionLabel?: string;
  readonly confirmSelectionLabel?: string;
}

export interface DrawThenDiscardAbilityContext {
  readonly id: string;
  readonly abilityId: string;
  readonly sourceCardId: string;
  readonly sourceLifecycleId?: string;
  readonly controllerId: string;
  readonly sourceSlot?: SlotPosition;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

const DRAW_THEN_DISCARD_WORKFLOWS: readonly {
  readonly abilityId: string;
  readonly drawCount: number;
  readonly discardCount: number;
  readonly stepId: string;
  readonly recordAbilityUseOnStart?: boolean;
  readonly requiredSourceSlot?: SlotPosition;
  readonly requiredSourceSlots?: readonly SlotPosition[];
  readonly requiresLeaveStageToWaitingRoom?: boolean;
  readonly requiredStageMemberGroup?: string;
  readonly confirmSelectionLabel?: string;
}[] = [
  {
    abilityId: PL_BP8_015_LIVE_SUCCESS_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
    drawCount: 1,
    discardCount: 1,
    stepId: 'PL_BP8_015_LIVE_SUCCESS_SELECT_DISCARD',
    confirmSelectionLabel: '放置入休息室',
  },
  {
    abilityId: HS_BP8_014_LEAVE_STAGE_DISCARD_TWO_ABILITY_ID,
    drawCount: 0,
    discardCount: 2,
    stepId: 'HS_BP8_014_LEAVE_STAGE_SELECT_DISCARD_TWO',
    requiresLeaveStageToWaitingRoom: true,
    confirmSelectionLabel: '放置入休息室',
  },
  {
    abilityId: N_BP8_011_DECK_REFRESH_DRAW_TWO_DISCARD_ONE_ABILITY_ID,
    drawCount: 2,
    discardCount: 1,
    stepId: 'N_BP8_011_REFRESH_SELECT_DISCARD',
    recordAbilityUseOnStart: true,
    confirmSelectionLabel: '放置入休息室',
  },
  {
    abilityId: SHIKI_ON_ENTER_LEFT_DRAW_DISCARD_ABILITY_ID,
    drawCount: 2,
    discardCount: 1,
    stepId: SHIKI_LEFT_SELECT_DISCARD_STEP_ID,
  },
  {
    abilityId: HS_BP1_006_ON_ENTER_DRAW_DISCARD_ABILITY_ID,
    drawCount: 2,
    discardCount: 1,
    stepId: HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID,
  },
  {
    abilityId: HS_SD1_008_ON_ENTER_DRAW_TWO_DISCARD_ONE_ABILITY_ID,
    drawCount: 2,
    discardCount: 1,
    stepId: 'HS_SD1_008_ON_ENTER_SELECT_DISCARD',
  },
  {
    abilityId: HS_BP1_006_ON_ENTER_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
    drawCount: 1,
    discardCount: 1,
    stepId: HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID,
  },
  {
    abilityId: HS_BP6_030_LIVE_START_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
    drawCount: 1,
    discardCount: 1,
    stepId: 'HS_BP6_030_LIVE_START_SELECT_DISCARD',
  },
  {
    abilityId: MEMBER_ON_ENTER_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
    drawCount: 2,
    discardCount: 2,
    stepId: HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID,
  },
  {
    abilityId: S_PB2_000_ON_ENTER_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
    drawCount: 2,
    discardCount: 2,
    stepId: 'S_PB2_000_ON_ENTER_SELECT_DISCARD',
  },
  {
    abilityId: BP6_011_LIVE_SUCCESS_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
    drawCount: 2,
    discardCount: 2,
    stepId: HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID,
  },
  {
    abilityId: PL_S_PB1_024_LIVE_SUCCESS_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
    drawCount: 2,
    discardCount: 2,
    stepId: HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID,
  },
  {
    abilityId: MEMBER_LIVE_SUCCESS_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
    drawCount: 1,
    discardCount: 1,
    stepId: HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID,
  },
  {
    abilityId: HS_SD1_017_LIVE_SUCCESS_HASUNOSORA_STAGE_DRAW_DISCARD_ABILITY_ID,
    drawCount: 1,
    discardCount: 1,
    stepId: 'HS_SD1_017_LIVE_SUCCESS_SELECT_DISCARD',
    requiredStageMemberGroup: '蓮ノ空',
  },
  {
    abilityId: SP_PB2_036_ON_ENTER_RIGHT_SIDE_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
    drawCount: 2,
    discardCount: 2,
    stepId: HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID,
    requiredSourceSlot: SlotPosition.RIGHT,
  },
  {
    abilityId: SP_BP4_003_ON_ENTER_SIDE_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
    drawCount: 2,
    discardCount: 2,
    stepId: HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID,
    requiredSourceSlots: [SlotPosition.LEFT, SlotPosition.RIGHT],
  },
  {
    abilityId: SP_PB2_037_ON_ENTER_LEFT_SIDE_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
    drawCount: 2,
    discardCount: 2,
    stepId: HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID,
    requiredSourceSlot: SlotPosition.LEFT,
  },
  {
    abilityId: HS_BP6_019_LEAVE_STAGE_DRAW_TWO_DISCARD_TWO_ABILITY_ID,
    drawCount: 2,
    discardCount: 2,
    stepId: HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID,
    requiresLeaveStageToWaitingRoom: true,
  },
  {
    abilityId: HS_BP2_015_LEAVE_STAGE_DRAW_TWO_DISCARD_ONE_ABILITY_ID,
    drawCount: 2,
    discardCount: 1,
    stepId: HS_BP1_006_ON_ENTER_SELECT_DISCARD_STEP_ID,
    requiresLeaveStageToWaitingRoom: true,
  },
  {
    abilityId: N_BP4_018_MAIN_PHASE_ACTIVE_TO_WAITING_DRAW_DISCARD_ABILITY_ID,
    drawCount: 1,
    discardCount: 1,
    stepId: N_BP4_018_SELECT_DISCARD_STEP_ID,
    recordAbilityUseOnStart: true,
  },
];

export function registerDrawThenDiscardWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom;
}): void {
  registerDrawOnePlaceHandBottomWorkflowHandlers();

  for (const config of DRAW_THEN_DISCARD_WORKFLOWS) {
    registerPendingAbilityStarterHandler(config.abilityId, (game, ability, options, context) =>
      startDrawThenDiscardCardsWorkflow(game, {
        ability,
        effectText: getAbilityEffectText(config.abilityId),
        drawCount: config.drawCount,
        discardCount: config.discardCount,
        stepId: config.stepId,
        orderedResolution: options.orderedResolution === true,
        continuePendingCardEffects: context.continuePendingCardEffects,
        recordAbilityUseOnStart: config.recordAbilityUseOnStart,
        requiredSourceSlot: config.requiredSourceSlot,
        requiredSourceSlots: config.requiredSourceSlots,
        requiresLeaveStageToWaitingRoom: config.requiresLeaveStageToWaitingRoom,
        requiredStageMemberGroup: config.requiredStageMemberGroup,
        confirmSelectionLabel: config.confirmSelectionLabel,
      })
    );
    registerActiveEffectStepHandler(config.abilityId, config.stepId, (game, input, context) =>
      finishDrawThenDiscardCardsWorkflow(
        game,
        input.selectedCardId ?? null,
        input.selectedCardIds,
        context.continuePendingCardEffects,
        deps.enqueueTriggeredCardEffects
      )
    );
  }
}

export function startDrawThenDiscardCardsWorkflow(
  game: GameState,
  config: DrawThenDiscardCardsWorkflowConfig
): GameState {
  const player = getPlayerById(game, config.ability.controllerId);
  if (!player) {
    return game;
  }

  if (
    config.requiredStageMemberGroup &&
    !hasStageMemberMatching(game, player.id, groupAliasIs(config.requiredStageMemberGroup))
  ) {
    const state = {
      ...game,
      pendingAbilities: game.pendingAbilities.filter(
        (candidate) => candidate.id !== config.ability.id
      ),
    };
    const stateWithAction = addAction(state, 'RESOLVE_ABILITY', player.id, {
      pendingAbilityId: config.ability.id,
      abilityId: config.ability.abilityId,
      sourceCardId: config.ability.sourceCardId,
      step: 'DRAW_DISCARD_CONDITION_NOT_MET',
      conditionMet: false,
      requiredStageMemberGroup: config.requiredStageMemberGroup,
    });
    return config.continuePendingCardEffects
      ? config.continuePendingCardEffects(stateWithAction, config.orderedResolution)
      : stateWithAction;
  }

  const sourceSlot =
    config.ability.sourceSlot ?? findMemberSlot(player, config.ability.sourceCardId);
  const allowedSourceSlots =
    config.requiredSourceSlots ?? (config.requiredSourceSlot ? [config.requiredSourceSlot] : []);
  if (allowedSourceSlots.length > 0 && !allowedSourceSlots.includes(sourceSlot as SlotPosition)) {
    const state = {
      ...game,
      pendingAbilities: game.pendingAbilities.filter(
        (candidate) => candidate.id !== config.ability.id
      ),
    };
    const stateWithAction = addAction(state, 'RESOLVE_ABILITY', player.id, {
      pendingAbilityId: config.ability.id,
      abilityId: config.ability.abilityId,
      sourceCardId: config.ability.sourceCardId,
      step: 'DRAW_DISCARD_SOURCE_SLOT_CONDITION_NOT_MET',
      sourceSlot,
      requiredSourceSlot: config.requiredSourceSlot,
      requiredSourceSlots: config.requiredSourceSlots,
    });
    return config.continuePendingCardEffects
      ? config.continuePendingCardEffects(stateWithAction, config.orderedResolution)
      : stateWithAction;
  }

  if (config.requiresLeaveStageToWaitingRoom && !('toZone' in (config.ability.metadata ?? {}))) {
    throw new Error(
      `DrawThenDiscard leave-stage workflow requires metadata.toZone for ${config.ability.abilityId}`
    );
  }

  if (
    config.requiresLeaveStageToWaitingRoom &&
    config.ability.metadata?.toZone !== ZoneType.WAITING_ROOM
  ) {
    const state = {
      ...game,
      pendingAbilities: game.pendingAbilities.filter(
        (candidate) => candidate.id !== config.ability.id
      ),
    };
    const stateWithAction = addAction(state, 'RESOLVE_ABILITY', player.id, {
      pendingAbilityId: config.ability.id,
      abilityId: config.ability.abilityId,
      sourceCardId: config.ability.sourceCardId,
      step: 'LEAVE_STAGE_NOT_TO_WAITING_ROOM',
      sourceSlot,
      toZone: config.ability.metadata?.toZone ?? null,
    });
    return config.continuePendingCardEffects
      ? config.continuePendingCardEffects(stateWithAction, config.orderedResolution)
      : stateWithAction;
  }

  const stateBeforeDraw =
    config.recordAbilityUseOnStart === true
      ? recordAbilityUseForContext(game, player.id, {
          abilityId: config.ability.abilityId,
          sourceCardId: config.ability.sourceCardId,
          sourceLifecycleId: config.ability.sourceLifecycleId,
          pendingAbilityId: config.ability.id,
        })
      : game;
  const drawResult =
    config.drawCount === 0
      ? { gameState: stateBeforeDraw, drawnCardIds: [] as readonly string[] }
      : drawCardsForPlayer(stateBeforeDraw, player.id, config.drawCount);
  if (!drawResult) {
    return game;
  }

  const playerAfterDraw = getPlayerById(drawResult.gameState, player.id);
  if (!playerAfterDraw) {
    return game;
  }

  const selectableCardIds = [...playerAfterDraw.hand.cardIds];
  const requiredSelectableCount = Math.min(config.discardCount, selectableCardIds.length);
  const discardCountText = requiredSelectableCount === 1 ? '1张' : `${requiredSelectableCount}张`;
  const publicEffectSummaryContext = drawSummary(drawResult.gameState, {
    effectKind: 'DRAW_THEN_DISCARD',
    requestedDrawCount: config.drawCount,
    requestedDiscardCount: config.discardCount,
    triggerOrientation: config.ability.metadata?.nextOrientation,
    sourceOrientationCost: config.sourceOrientationCost,
    energyCost: config.energyCost,
  });
  return addAction(
    {
      ...drawResult.gameState,
      pendingAbilities: drawResult.gameState.pendingAbilities.filter(
        (candidate) => candidate.id !== config.ability.id
      ),
      activeEffect: {
        id: config.ability.id,
        abilityId: config.ability.abilityId,
        sourceCardId: config.ability.sourceCardId,
        controllerId: config.ability.controllerId,
        effectText: config.effectText,
        stepId: config.stepId,
        stepText:
          selectableCardIds.length > 0
            ? `请选择${discardCountText}手牌放置入休息室。`
            : '没有可放置入休息室的手牌。确认后继续。',
        awaitingPlayerId: player.id,
        selectableCardIds,
        selectableCardMode: config.discardCount > 1 ? 'ORDERED_MULTI' : undefined,
        minSelectableCards: config.discardCount > 1 ? requiredSelectableCount : undefined,
        maxSelectableCards: config.discardCount > 1 ? requiredSelectableCount : undefined,
        selectableCardVisibility: 'AWAITING_PLAYER_ONLY',
        selectionLabel: config.selectionLabel ?? '请选择要放置入休息室的手牌',
        confirmSelectionLabel: config.confirmSelectionLabel,
        canSkipSelection: selectableCardIds.length === 0,
        skipSelectionLabel: '确认',
        metadata: {
          publicEffectSummaryContext,
          orderedResolution: config.orderedResolution,
          sourceSlot,
          requiredSourceSlot: config.requiredSourceSlot,
          requiredSourceSlots: config.requiredSourceSlots,
          requiredStageMemberGroup: config.requiredStageMemberGroup,
          drawCount: config.drawCount,
          discardCount: config.discardCount,
          drawnCardIds: drawResult.drawnCardIds,
        },
      },
    },
    'RESOLVE_ABILITY',
    player.id,
    {
      pendingAbilityId: config.ability.id,
      abilityId: config.ability.abilityId,
      sourceCardId: config.ability.sourceCardId,
      step: 'DRAW_CARDS_START_DISCARD',
      publicEffectSummary: publicEffectSummaryContext,
      sourceSlot,
      requiredSourceSlot: config.requiredSourceSlot,
      requiredSourceSlots: config.requiredSourceSlots,
      requiredStageMemberGroup: config.requiredStageMemberGroup,
      drawCount: config.drawCount,
      discardCount: config.discardCount,
      drawnCardIds: drawResult.drawnCardIds,
      selectableCardIds,
    }
  );
}

export function finishDrawThenDiscardCardsWorkflow(
  game: GameState,
  selectedCardId: string | null,
  selectedCardIds: readonly string[] | undefined,
  continuePendingCardEffects: ContinuePendingCardEffects,
  enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom
): GameState {
  const effect = getCardActiveEffect(game);
  if (!effect) {
    return game;
  }

  const player = getPlayerById(game, effect.controllerId);
  if (!player) {
    return game;
  }

  const selectableCardIds = effect.selectableCardIds ?? [];
  const requiredDiscardCount =
    typeof effect.metadata?.discardCount === 'number' && effect.metadata.discardCount > 0
      ? Math.min(Math.floor(effect.metadata.discardCount), selectableCardIds.length)
      : 1;
  const selectedCardIdsList =
    selectedCardIds && selectedCardIds.length > 0
      ? selectedCardIds
      : selectedCardId
        ? [selectedCardId]
        : [];

  if (selectedCardIdsList.length === 0) {
    if (selectableCardIds.length > 0) {
      return game;
    }
    const state = { ...game, activeEffect: null };
    return continuePendingCardEffects(
      addAction(state, 'RESOLVE_ABILITY', player.id, {
        pendingAbilityId: effect.id,
        abilityId: effect.abilityId,
        sourceCardId: effect.sourceCardId,
        step: 'FINISH',
        sourceSlot: effect.metadata?.sourceSlot,
        drawnCardIds: effect.metadata?.drawnCardIds,
        discardedCardId: null,
        discardedCardIds: [],
        ...completeDrawDiscardSummary(effect.metadata),
      }),
      effect.metadata?.orderedResolution === true
    );
  }

  const uniqueSelectedCardIds = [...new Set(selectedCardIdsList)];
  if (
    uniqueSelectedCardIds.length !== requiredDiscardCount ||
    uniqueSelectedCardIds.length !== selectedCardIdsList.length ||
    uniqueSelectedCardIds.some(
      (cardId) => !selectableCardIds.includes(cardId) || !player.hand.cardIds.includes(cardId)
    )
  ) {
    return game;
  }

  const discardResult = discardHandCardsToWaitingRoomAndEnqueueTriggers(
    game,
    player.id,
    uniqueSelectedCardIds,
    {
      count: requiredDiscardCount,
      candidateCardIds: selectableCardIds,
    },
    enqueueTriggeredCardEffects
  );
  if (!discardResult) {
    return game;
  }

  const state = {
    ...discardResult.gameState,
    activeEffect: null,
  };

  return continuePendingCardEffects(
    addAction(state, 'RESOLVE_ABILITY', player.id, {
      pendingAbilityId: effect.id,
      abilityId: effect.abilityId,
      sourceCardId: effect.sourceCardId,
      step: 'DISCARD_HAND_CARD',
      sourceSlot: effect.metadata?.sourceSlot,
      drawnCardIds: effect.metadata?.drawnCardIds,
      discardedCardId: discardResult.discardedCardIds[0],
      discardedCardIds: discardResult.discardedCardIds,
      ...completeDrawDiscardSummary(effect.metadata),
    }),
    effect.metadata?.orderedResolution === true
  );
}
