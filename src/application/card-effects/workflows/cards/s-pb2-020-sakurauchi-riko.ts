import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type ActiveEffectState,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { addHeartLiveModifierForSourceMember } from '../../../../domain/rules/live-modifiers.js';
import { HeartColor, ZoneType } from '../../../../shared/types/enums.js';
import { getSharedCardUnitIdentity } from '../../../../shared/utils/card-identity.js';
import { S_PB2_020_ON_ENTER_MILL_FOUR_SHARED_UNIT_CHOOSE_HEART_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import type { EnqueueTriggeredCardEffectsForEnterWaitingRoom } from '../../runtime/enter-waiting-room-triggers.js';
import { moveTopDeckCardsToWaitingRoomWithRefreshAndEnqueueTriggers } from '../../runtime/main-deck-waiting-room-triggers.js';
import {
  createPublicRevealDwellBeforeNextEffect,
  withPublicRevealDwell,
} from '../../runtime/public-reveal-dwell.js';
import { queryOptionSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { getAbilityEffectText } from '../../runtime/workflow-helpers.js';

const CHOOSE_HEART = 'S_PB2_020_CHOOSE_HEART';
const NO_REWARD = 'S_PB2_020_FINISH_WITHOUT_HEART';
const HEART_OPTIONS = [
  { id: HeartColor.RED, label: '[赤ハート]' },
  { id: HeartColor.GREEN, label: '[緑ハート]' },
  { id: HeartColor.BLUE, label: '[青ハート]' },
] as const;
type Continue = (game: GameState, orderedResolution: boolean) => GameState;

export function registerSPb2020SakurauchiRikoWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom;
}): void {
  registerPendingAbilityStarterHandler(ABILITY, (game, ability, options, context) =>
    startMill(
      game,
      ability,
      options.orderedResolution === true,
      deps.enqueueTriggeredCardEffects,
      context.continuePendingCardEffects
    )
  );
  registerActiveEffectStepHandler(
    ABILITY,
    CHOOSE_HEART,
    (game, input, context) => {
      const effect = getCardActiveEffect(game);
      const choice = HEART_OPTIONS.find((option) => option.id === input.selectedOptionId);
      if (!effect || !choice) return game;

      const result = isCurrentStageMemberAbilitySource(game, effect)
        ? addHeartLiveModifierForSourceMember(game, {
            playerId: effect.controllerId,
            sourceCardId: effect.sourceCardId,
            abilityId: ABILITY,
            hearts: [{ color: choice.id, count: 1 }],
          })
        : null;
      return finish(result?.gameState ?? game, effect, context.continuePendingCardEffects, {
        heartBonus: result ? [{ color: choice.id, count: 1 }] : [],
      });
    },
    queryOptionSelection
  );
  registerActiveEffectStepHandler(ABILITY, NO_REWARD, (game, _input, context) => {
    const effect = getCardActiveEffect(game);
    return effect ? finish(game, effect, context.continuePendingCardEffects) : game;
  });
}

function startMill(
  game: GameState,
  ability: PendingAbilityState,
  orderedResolution: boolean,
  enqueue: EnqueueTriggeredCardEffectsForEnterWaitingRoom,
  continuation: Continue
): GameState {
  const sourceLifecycleId = getPendingAbilitySourceLifecycleId(game, ability);
  const mill = moveTopDeckCardsToWaitingRoomWithRefreshAndEnqueueTriggers(
    game,
    ability.controllerId,
    4,
    enqueue,
    {
      cause: {
        kind: 'CARD_EFFECT',
        playerId: ability.controllerId,
        sourceCardId: ability.sourceCardId,
        abilityId: ABILITY,
        pendingAbilityId: ability.id,
      },
    }
  );
  if (!mill) return game;

  const { gameState, movedCardIds, refreshCount } = mill;
  const cards = movedCardIds.flatMap((id) => getCardById(gameState, id)?.data ?? []);
  const [firstCard, ...otherCards] = cards;
  const sharedUnit =
    firstCard && cards.length === movedCardIds.length
      ? getSharedCardUnitIdentity(firstCard, ...otherCards)
      : null;
  const canGainHeart =
    sharedUnit !== null &&
    isCurrentStageMemberAbilitySource(gameState, { ...ability, sourceLifecycleId });
  const movedText = `已将卡组顶合计${movedCardIds.length}张放置入休息室。`;
  const unitText = sharedUnit
    ? `这些卡持有共同UNIT『${sharedUnit.name}』。`
    : '这些卡没有共同UNIT。';
  // A refresh can return a milled card to the hidden deck before this choice.
  const waitingRoomIds = new Set(
    getPlayerById(gameState, ability.controllerId)?.waitingRoom.cardIds
  );
  const revealedCardIds = [...new Set(movedCardIds)].filter((id) => waitingRoomIds.has(id));
  const effect: ActiveEffectState = {
    id: ability.id,
    abilityId: ABILITY,
    sourceCardId: ability.sourceCardId,
    sourceLifecycleId,
    controllerId: ability.controllerId,
    awaitingPlayerId: ability.controllerId,
    effectText: getAbilityEffectText(ABILITY),
    stepId: canGainHeart ? CHOOSE_HEART : NO_REWARD,
    stepText: canGainHeart ? `${unitText}请选择要获得的1个HEART。` : `${movedText}${unitText}`,
    revealedCardIds,
    ...(canGainHeart
      ? {
          selectableOptions: HEART_OPTIONS,
          selectionLabel: '选择要获得的HEART',
          confirmSelectionLabel: '获得HEART',
          canSkipSelection: false,
        }
      : {}),
    metadata: { sourceZone: ZoneType.MAIN_DECK, orderedResolution },
  };

  const actionPayload = {
    sourceCardId: ability.sourceCardId,
    step: 'MILL_TOP_FOUR_CHECK_SHARED_UNIT',
    milledCardIds: movedCardIds,
    refreshCount,
    sharedUnit: sharedUnit?.key ?? null,
  };
  if (!canGainHeart && revealedCardIds.length === 0)
    return finish(gameState, effect, continuation, actionPayload);

  const state = startPendingActiveEffect(gameState, {
    ability,
    playerId: ability.controllerId,
    activeEffect: canGainHeart ? effect : withPublicRevealDwell(effect),
    actionPayload,
  });
  return canGainHeart
    ? createPublicRevealDwellBeforeNextEffect(state, getCardActiveEffect(state) ?? effect, {
        revealedCardIds,
        stepText: `${movedText}${unitText}展示结束后选择要获得的1个HEART。`,
      })
    : state;
}

function finish(
  game: GameState,
  effect: ActiveEffectState,
  continuation: Continue,
  payload: Readonly<Record<string, unknown>> = {}
): GameState {
  return continuation(
    addAction(
      {
        ...game,
        activeEffect: null,
        pendingAbilities: game.pendingAbilities.filter((pending) => pending.id !== effect.id),
      },
      'RESOLVE_ABILITY',
      effect.controllerId,
      {
        pendingAbilityId: effect.id,
        abilityId: ABILITY,
        sourceCardId: effect.sourceCardId,
        step: effect.stepId,
        ...payload,
      }
    ),
    effect.metadata?.orderedResolution === true
  );
}
