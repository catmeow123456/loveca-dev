import { isLiveCardData } from '../../../../domain/entities/card.js';
import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getOpponent,
  type ActiveEffectState,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { getCardLifecycleId } from '../../../../domain/rules/card-lifecycle.js';
import {
  addLiveModifier,
  collectLiveModifiers,
  countEffectiveStageHeartColor,
} from '../../../../domain/rules/live-modifiers.js';
import { FaceState, HeartColor, TriggerCondition } from '../../../../shared/types/enums.js';
import { PL_S_BP5_011_ON_ENTER_BLUE_HEART_FIVE_OPPONENT_LIVE_REQUIREMENT_PLUS_ONE_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import { scheduleOpponentLiveStartEffect } from '../../runtime/scheduled-opponent-live-start.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import {
  registerPendingAbilityStarterHandler,
  type PendingAbilityStarterOptions,
} from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
} from '../../runtime/workflow-helpers.js';

const SELECT_LIVE = 'S_BP5_011_SELECT_OPPONENT_LIVE';
type Continue = (game: GameState, orderedResolution: boolean) => GameState;
type Source = Pick<
  PendingAbilityState,
  'id' | 'sourceCardId' | 'sourceLifecycleId' | 'controllerId'
>;

export function registerSBp5011SakurauchiRikoWorkflowHandlers(): void {
  registerPendingAbilityStarterHandler(ABILITY, (game, ability, options, context) => {
    const orderedResolution = options.orderedResolution === true;
    if (ability.timingId === TriggerCondition.ON_ENTER_STAGE) {
      return resolveOnEnter(game, ability, options, context.continuePendingCardEffects);
    }
    if (ability.timingId !== TriggerCondition.ON_LIVE_START) return game;

    const candidates = getOpponentFaceUpLiveIds(game, ability.controllerId);
    if (candidates.length === 0) {
      return (
        maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
          stepText: '对方LIVE卡区没有可以选择的表侧LIVE卡。',
        }) ??
        complete(
          game,
          ability,
          orderedResolution,
          context.continuePendingCardEffects,
          'NO_OPPONENT_LIVE'
        )
      );
    }
    return startPendingActiveEffect(game, {
      ability,
      playerId: ability.controllerId,
      activeEffect: buildSelection(game, ability, candidates, orderedResolution),
      actionPayload: { sourceCardId: ability.sourceCardId, step: SELECT_LIVE },
    });
  });
  registerActiveEffectStepHandler(
    ABILITY,
    SELECT_LIVE,
    (game, input, context) =>
      selectLive(game, input.selectedCardId ?? null, context.continuePendingCardEffects),
    queryCardSelection
  );
}

function resolveOnEnter(
  game: GameState,
  ability: PendingAbilityState,
  options: PendingAbilityStarterOptions,
  continuation: Continue
): GameState {
  const blueHeartCount = countEffectiveStageHeartColor(
    game,
    ability.controllerId,
    HeartColor.BLUE,
    collectLiveModifiers(game)
  );
  const conditionMet = blueHeartCount >= 5;
  const confirmation = maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
    effectText: `${getAbilityEffectText(ABILITY)}\n当前自己舞台上的成员共持有${blueHeartCount}个[青ハート]。${conditionMet ? '满足条件，确认后此能力将在对方下次开始LIVE时结算。' : '未满足条件，确认后结束此能力。'}`,
  });
  if (confirmation) return confirmation;
  return complete(
    conditionMet ? scheduleOpponentLiveStartEffect(game, ability) : game,
    ability,
    options.orderedResolution === true,
    continuation,
    conditionMet ? 'SCHEDULE_OPPONENT_LIVE_START' : 'STAGE_BLUE_HEARTS_BELOW_FIVE',
    { blueHeartCount }
  );
}

function getOpponentFaceUpLiveIds(game: GameState, controllerId: string): readonly string[] {
  const opponent = getOpponent(game, controllerId);
  if (!opponent) return [];
  return opponent.liveZone.cardIds.filter((id) => {
    if (opponent.liveZone.cardStates.get(id)?.face !== FaceState.FACE_UP) return false;
    const card = getCardById(game, id);
    return card?.ownerId === opponent.id && isLiveCardData(card.data);
  });
}

function buildSelection(
  game: GameState,
  source: Source,
  candidates: readonly string[],
  orderedResolution: boolean
): ActiveEffectState {
  return {
    id: source.id,
    abilityId: ABILITY,
    sourceCardId: source.sourceCardId,
    sourceLifecycleId: source.sourceLifecycleId,
    controllerId: source.controllerId,
    awaitingPlayerId: source.controllerId,
    effectText: getAbilityEffectText(ABILITY),
    stepId: SELECT_LIVE,
    stepText: '选择对方LIVE卡区的1张表侧LIVE卡，使其必要HEART增加[無ハート]。',
    selectableCardIds: candidates,
    selectableCardVisibility: 'PUBLIC',
    selectableCardMode: 'SINGLE',
    selectionLabel: '选择要增加必要HEART的LIVE卡',
    confirmSelectionLabel: '增加[無ハート]需求',
    canSkipSelection: false,
    metadata: {
      orderedResolution,
      targetLifecycleIds: Object.fromEntries(
        candidates.map((id) => [id, getCardLifecycleId(game, 'LIVE_CARD', id)])
      ),
    },
  };
}

function selectLive(game: GameState, id: string | null, continuation: Continue): GameState {
  const effect = getCardActiveEffect(game);
  if (effect?.stepId !== SELECT_LIVE || id === null || !effect.selectableCardIds?.includes(id)) {
    return game;
  }
  const orderedResolution = effect.metadata?.orderedResolution === true;
  const candidates = getOpponentFaceUpLiveIds(game, effect.controllerId);
  const targetLifecycleIds = effect.metadata?.targetLifecycleIds as
    Readonly<Record<string, string>> | undefined;
  if (
    !candidates.includes(id) ||
    targetLifecycleIds?.[id] !== getCardLifecycleId(game, 'LIVE_CARD', id)
  ) {
    return candidates.length > 0
      ? { ...game, activeEffect: buildSelection(game, effect, candidates, orderedResolution) }
      : complete(game, effect, orderedResolution, continuation, 'NO_OPPONENT_LIVE');
  }
  return complete(
    addLiveModifier(game, {
      kind: 'REQUIREMENT',
      liveCardId: id,
      modifiers: [{ color: HeartColor.RAINBOW, countDelta: 1 }],
      sourceCardId: effect.sourceCardId,
      abilityId: ABILITY,
    }),
    effect,
    orderedResolution,
    continuation,
    'ADD_OPPONENT_LIVE_COLORLESS_REQUIREMENT',
    { targetLiveCardId: id }
  );
}

function complete(
  game: GameState,
  source: Source,
  orderedResolution: boolean,
  continuation: Continue,
  step: string,
  payload: Readonly<Record<string, unknown>> = {}
): GameState {
  return continuation(
    addAction(
      {
        ...game,
        activeEffect: game.activeEffect?.id === source.id ? null : game.activeEffect,
        pendingAbilities: game.pendingAbilities.filter((ability) => ability.id !== source.id),
      },
      'RESOLVE_ABILITY',
      source.controllerId,
      {
        pendingAbilityId: source.id,
        sourceCardId: source.sourceCardId,
        abilityId: ABILITY,
        step,
        ...payload,
      }
    ),
    orderedResolution
  );
}
