import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type GameState,
} from '../../../../domain/entities/game.js';
import { CardType } from '../../../../shared/types/enums.js';
import { cardNameAliasIs } from '../../../effects/card-selectors.js';
import { hasWaitingRoomSelectionReenteredAfter } from '../../../effects/waiting-room-selection-lifecycle.js';
import { S_PB2_003_LIVE_START_CHOOSE_NAME_RECOVER_GAIN_BLADE_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import {
  addBladeLiveModifierForSourceMember,
  recoverCardsFromWaitingRoomToHandForPlayer,
} from '../../runtime/actions.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import type { EnqueueTriggeredCardEffectsForEnterWaitingRoom } from '../../runtime/enter-waiting-room-triggers.js';
import { moveBottomDeckCardsToWaitingRoomWithRefreshAndEnqueueTriggers } from '../../runtime/main-deck-waiting-room-triggers.js';
import { withPublicRevealDwell } from '../../runtime/public-reveal-dwell.js';
import { queryOptionSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import {
  registerActiveEffectStepHandler,
  type ActiveEffectStepHandler,
  type ActiveEffectStepHandlerContext,
} from '../../runtime/step-registry.js';
import { getAbilityEffectText } from '../../runtime/workflow-helpers.js';

const CHOOSE_NAME = 'S_PB2_003_CHOOSE_AQOURS_NAME';
const REVEAL_BOTTOM = 'S_PB2_003_REVEAL_BOTTOM';
const NAME_OPTIONS = [
  '高海千歌',
  '樱内梨子',
  '松浦果南',
  '黑泽黛雅',
  '渡边曜',
  '津岛善子',
  '国木田花丸',
  '小原鞠莉',
  '黑泽露比',
].map((name) => ({ id: name, label: name }));

function matchesName(game: GameState, playerId: string, cardId: string, name: string) {
  const card = getCardById(game, cardId);
  return (
    card?.ownerId === playerId &&
    card.data.cardType === CardType.MEMBER &&
    cardNameAliasIs(name)(card)
  );
}

export function registerSPb2003KananWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom;
}): void {
  registerPendingAbilityStarterHandler(ABILITY, (game, ability, options) =>
    startPendingActiveEffect(game, {
      ability,
      playerId: ability.controllerId,
      actionPayload: { step: 'CHOOSE_AQOURS_NAME', sourceCardId: ability.sourceCardId },
      activeEffect: {
        id: ability.id,
        abilityId: ABILITY,
        sourceCardId: ability.sourceCardId,
        sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
        controllerId: ability.controllerId,
        awaitingPlayerId: ability.controllerId,
        effectText: getAbilityEffectText(ABILITY),
        stepId: CHOOSE_NAME,
        stepText: '请选择1个『Aqours』成员的名字，然后将自己的卡组底1张卡放置入休息室。',
        selectableOptions: NAME_OPTIONS,
        canSkipSelection: false,
        selectionLabel: '选择成员名',
        confirmSelectionLabel: '将卡组底1张卡放置入休息室',
        metadata: { orderedResolution: options.orderedResolution === true },
      },
    })
  );
  registerActiveEffectStepHandler(
    ABILITY,
    CHOOSE_NAME,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const name = NAME_OPTIONS.find(({ id }) => id === input.selectedOptionId)?.id;
      if (!name) return game;
      const playerId = effect.controllerId;
      const source = {
        sourceCardId: effect.sourceCardId,
        abilityId: ABILITY,
        pendingAbilityId: effect.id,
      };
      const moved = moveBottomDeckCardsToWaitingRoomWithRefreshAndEnqueueTriggers(
        game,
        playerId,
        1,
        deps.enqueueTriggeredCardEffects,
        { cause: { kind: 'CARD_EFFECT', playerId, ...source } }
      );
      if (!moved) return game;
      const state = addAction(moved.gameState, 'RESOLVE_ABILITY', playerId, {
        ...source,
        step: 'MILL_BOTTOM_ONE',
        selectedMemberName: name,
        movedCardIds: moved.movedCardIds,
        refreshCount: moved.refreshCount,
      });
      const [cardId] = moved.movedCardIds;
      if (!cardId) {
        return context.continuePendingCardEffects(
          { ...state, activeEffect: null },
          effect.metadata?.orderedResolution === true
        );
      }
      const matched = matchesName(state, playerId, cardId, name);
      // Refresh can already have shuffled this public card back into the hidden deck.
      // The actual move still counts for BLADE, but there is no object to show or recover.
      if (!getPlayerById(state, playerId)?.waitingRoom.cardIds.includes(cardId)) {
        return finish(state, context, name, matched, []);
      }
      const resultText = matched
        ? '展示结束后，若该卡仍在休息室，将其加入手牌。此成员获得[ブレード][ブレード][ブレード]。'
        : '展示结束后不加入手牌，此成员不获得[ブレード]。';
      return {
        ...state,
        activeEffect: withPublicRevealDwell({
          ...effect,
          stepId: REVEAL_BOTTOM,
          stepText: `选择了「${name}」，已将卡组底1张卡放置入休息室。${resultText}`,
          selectableOptions: undefined,
          selectionLabel: undefined,
          confirmSelectionLabel: undefined,
          revealedCardIds: [cardId],
          metadata: {
            ...effect.metadata,
            selectedMemberName: name,
            matched,
            waitingSelectionSequence: state.eventSequence,
          },
        }),
      };
    },
    queryOptionSelection
  );
  registerActiveEffectStepHandler(ABILITY, REVEAL_BOTTOM, finishReveal);
}

const finishReveal: ActiveEffectStepHandler = (game, _input, context) => {
  const effect = getCardActiveEffect(game)!;
  const playerId = effect.controllerId;
  const name = effect.metadata?.selectedMemberName;
  const cardId = effect.revealedCardIds?.[0];
  if (!cardId || typeof name !== 'string') return game;

  const matched = effect.metadata?.matched === true;
  const recovery =
    matched &&
    matchesName(game, playerId, cardId, name) &&
    !hasWaitingRoomSelectionReenteredAfter(
      game,
      [cardId],
      effect.metadata?.waitingSelectionSequence
    )
      ? recoverCardsFromWaitingRoomToHandForPlayer(game, playerId, [cardId], {
          candidateCardIds: [cardId],
          exactCount: 1,
        })
      : null;
  return finish(recovery?.gameState ?? game, context, name, matched, recovery?.movedCardIds ?? []);
};

function finish(
  state: GameState,
  context: ActiveEffectStepHandlerContext,
  name: string,
  matched: boolean,
  recoveredCardIds: readonly string[]
): GameState {
  const effect = getCardActiveEffect(state)!;
  const playerId = effect.controllerId;
  const bonus =
    matched && isCurrentStageMemberAbilitySource(state, effect)
      ? addBladeLiveModifierForSourceMember(state, {
          playerId,
          sourceCardId: effect.sourceCardId,
          abilityId: ABILITY,
          amount: 3,
        })
      : null;
  return context.continuePendingCardEffects(
    addAction({ ...(bonus?.gameState ?? state), activeEffect: null }, 'RESOLVE_ABILITY', playerId, {
      pendingAbilityId: effect.id,
      abilityId: ABILITY,
      sourceCardId: effect.sourceCardId,
      step: 'RECOVER_NAMED_MEMBER_GAIN_BLADE',
      selectedMemberName: name,
      recoveredCardIds,
      bladeBonus: bonus?.bladeBonus ?? 0,
    }),
    effect.metadata?.orderedResolution === true
  );
}
