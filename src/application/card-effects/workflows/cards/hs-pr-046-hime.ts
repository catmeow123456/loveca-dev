import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type ActiveEffectState,
  type GameState,
} from '../../../../domain/entities/game.js';
import { addHeartLiveModifierForSourceMember } from '../../../../domain/rules/live-modifiers.js';
import { CardType, HeartColor, ZoneType } from '../../../../shared/types/enums.js';
import { HS_PR_046_ON_ENTER_MILL_FIVE_TO_TEN_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { addBladeLiveModifierForSourceMember } from '../../runtime/actions.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import {
  discardOneHandCardToWaitingRoomAndEnqueueTriggers,
  type EnqueueTriggeredCardEffectsForEnterWaitingRoom,
} from '../../runtime/enter-waiting-room-triggers.js';
import { moveTopDeckCardsToWaitingRoomWithRefreshAndEnqueueTriggers } from '../../runtime/main-deck-waiting-room-triggers.js';
import { withPublicRevealDwell } from '../../runtime/public-reveal-dwell.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { getAbilityEffectText } from '../../runtime/workflow-helpers.js';

const CHOOSE = 'HS_PR_046_CHOOSE_MILL_COUNT';
const CHECK = 'HS_PR_046_CHECK_MILLED_CARDS';
const DISCARD = 'HS_PR_046_DISCARD_HAND';
type Continue = (game: GameState, orderedResolution: boolean) => GameState;

export function registerHsPr046HimeWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom;
}): void {
  registerPendingAbilityStarterHandler(ABILITY, (game, ability, options) =>
    startPendingActiveEffect(game, {
      ability,
      playerId: ability.controllerId,
      activeEffect: {
        id: ability.id,
        abilityId: ABILITY,
        sourceCardId: ability.sourceCardId,
        sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
        controllerId: ability.controllerId,
        awaitingPlayerId: ability.controllerId,
        effectText: getAbilityEffectText(ABILITY),
        stepId: CHOOSE,
        stepText: '请选择5至10之间的整数，将等量的卡从卡组顶放置入休息室。',
        numericInput: {
          min: 5,
          max: 10,
          integerOnly: true,
          label: '选择放置入休息室的张数',
          placeholder: '5至10',
          confirmLabel: '放置入休息室',
        },
        metadata: { orderedResolution: options.orderedResolution === true },
      },
      actionPayload: { sourceCardId: ability.sourceCardId, step: 'CHOOSE_MILL_COUNT' },
    })
  );
  registerActiveEffectStepHandler(ABILITY, CHOOSE, (game, input, context) => {
    const effect = getCardActiveEffect(game)!;
    const count = input.selectedNumber;
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 5 || count > 10)
      return game;
    const { controllerId: playerId, sourceCardId, id: pendingAbilityId } = effect;
    const mill = moveTopDeckCardsToWaitingRoomWithRefreshAndEnqueueTriggers(
      game,
      playerId,
      count,
      deps.enqueueTriggeredCardEffects,
      {
        cause: {
          kind: 'CARD_EFFECT',
          playerId,
          sourceCardId,
          abilityId: ABILITY,
          pendingAbilityId,
        },
      }
    );
    if (!mill) return game;
    const { gameState, movedCardIds, refreshCount } = mill;
    // Count each actual movement, even across refresh. Only cards still visible can be shown.
    const types = movedCardIds.map((id) => getCardById(gameState, id)?.data.cardType);
    const waitingRoom = new Set(getPlayerById(gameState, playerId)?.waitingRoom.cardIds);
    const revealedCardIds = [...new Set(movedCardIds)].filter((id) => waitingRoom.has(id));
    const checked: ActiveEffectState = {
      ...effect,
      stepId: CHECK,
      stepText: `已将卡组顶合计${movedCardIds.length}张卡放置入休息室。`,
      numericInput: undefined,
      revealedCardIds,
      metadata: {
        ...effect.metadata,
        sourceZone: ZoneType.MAIN_DECK,
        memberCount: types.filter((type) => type === CardType.MEMBER).length,
        liveCount: types.filter((type) => type === CardType.LIVE).length,
      },
    };
    const state = addAction(
      { ...gameState, activeEffect: withPublicRevealDwell(checked) },
      'RESOLVE_ABILITY',
      playerId,
      {
        pendingAbilityId,
        abilityId: ABILITY,
        sourceCardId,
        step: 'MILL_TOP_CARDS',
        milledCardIds: movedCardIds,
        refreshCount,
        publicEffectSummary: {
          effectKind: 'DIRECT_MILL_TOP',
          summaryStatus: 'COMPLETED',
          requestedMillCount: count,
        },
      }
    );
    return revealedCardIds.length > 0
      ? state
      : resolveBatch(state, checked, context.continuePendingCardEffects);
  });
  registerActiveEffectStepHandler(ABILITY, CHECK, (game, _input, context) =>
    resolveBatch(game, getCardActiveEffect(game)!, context.continuePendingCardEffects)
  );
  registerActiveEffectStepHandler(
    ABILITY,
    DISCARD,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const selectedCardId = input.selectedCardId;
      if (!selectedCardId || !effect.selectableCardIds?.includes(selectedCardId)) return game;
      const discarded = discardOneHandCardToWaitingRoomAndEnqueueTriggers(
        game,
        effect.controllerId,
        selectedCardId,
        { candidateCardIds: effect.selectableCardIds },
        deps.enqueueTriggeredCardEffects
      );
      if (!discarded) return game;
      return context.continuePendingCardEffects(
        addAction(
          { ...discarded.gameState, activeEffect: null },
          'RESOLVE_ABILITY',
          effect.controllerId,
          {
            pendingAbilityId: effect.id,
            abilityId: ABILITY,
            sourceCardId: effect.sourceCardId,
            step: DISCARD,
            discardedCardIds: discarded.discardedCardIds,
          }
        ),
        effect.metadata?.orderedResolution === true
      );
    },
    queryCardSelection
  );
}

function resolveBatch(
  game: GameState,
  effect: ActiveEffectState,
  continuation: Continue
): GameState {
  const { controllerId: playerId, sourceCardId } = effect;
  const { memberCount, liveCount } = effect.metadata ?? {};
  const reward =
    typeof memberCount === 'number' &&
    memberCount >= 5 &&
    isCurrentStageMemberAbilitySource(game, effect);
  const source = { playerId, sourceCardId, abilityId: ABILITY };
  const hearts = reward
    ? addHeartLiveModifierForSourceMember(game, {
        ...source,
        hearts: [{ color: HeartColor.PINK, count: 2 }],
      })
    : null;
  const blade = reward
    ? addBladeLiveModifierForSourceMember(hearts?.gameState ?? game, { ...source, amount: 1 })
    : null;
  const state = addAction(
    { ...(blade?.gameState ?? hearts?.gameState ?? game), activeEffect: null },
    'RESOLVE_ABILITY',
    playerId,
    {
      pendingAbilityId: effect.id,
      abilityId: ABILITY,
      sourceCardId,
      step: CHECK,
      memberCount,
      liveCount,
      heartBonus: hearts?.heartBonus ?? [],
      bladeBonus: blade?.bladeBonus ?? 0,
    }
  );
  const hand = getPlayerById(state, playerId)?.hand.cardIds ?? [];
  if (typeof liveCount !== 'number' || liveCount < 1 || !hand.length)
    return continuation(state, effect.metadata?.orderedResolution === true);
  return {
    ...state,
    activeEffect: {
      ...effect,
      stepId: DISCARD,
      stepText: '请选择1张手牌放置入休息室。',
      selectableCardIds: hand,
      selectableCardVisibility: 'AWAITING_PLAYER_ONLY',
      selectionLabel: '选择要放置入休息室的手牌',
      confirmSelectionLabel: '放置入休息室',
      canSkipSelection: false,
      revealedCardIds: undefined,
      metadata: {
        orderedResolution: effect.metadata?.orderedResolution === true,
        sourceZone: ZoneType.HAND,
      },
    },
  };
}
