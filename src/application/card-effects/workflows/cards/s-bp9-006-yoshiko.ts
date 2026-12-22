import {
  addAction,
  getCardActiveEffect,
  getCardById,
  type GameState,
} from '../../../../domain/entities/game.js';
import { addLiveModifier } from '../../../../domain/rules/live-modifiers.js';
import { CardType, GamePhase, HeartColor, ZoneType } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { and, groupAliasIs, typeIs } from '../../../effects/card-selectors.js';
import {
  selectCurrentLiveRevealedCheerCardIdsWithoutBladeHearts,
  selectRevealedCheerCardIds,
} from '../../../effects/cheer-selection.js';
import {
  getCardIdsInZoneMatching,
  getPositionMovedStageMemberIdsMatching,
} from '../../../effects/conditions.js';
import {
  S_BP9_006_ACTIVATED_DISCARD_AQOURS_SELF_POSITION_CHANGE_ABILITY_ID as ACTIVATE,
  S_BP9_006_AUTO_ON_CHEER_MOVED_AQOURS_GRANT_ALL_ABILITY_ID as CHEER,
} from '../../ability-ids.js';
import { getStageMemberLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { canUseAbilityThisTurn } from '../../runtime/ability-turn-limit.js';
import { registerActivatedAbilityHandler } from '../../runtime/activated-registry.js';
import {
  discardOneHandCardToWaitingRoomAndEnqueueTriggers,
  type EnqueueTriggeredCardEffectsForEnterWaitingRoom,
} from '../../runtime/enter-waiting-room-triggers.js';
import type { EnqueueTriggeredCardEffectsForMemberSlotMoved } from '../../runtime/member-slot-moved-triggers.js';
import { queryCardSelection, querySlotSelection } from '../../runtime/selection-query.js';
import {
  getSourceMemberSlot,
  isCurrentStageMemberAbilitySource,
} from '../../runtime/source-member.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  recordAbilityUseForContext,
  recordPayCostAction,
} from '../../runtime/workflow-helpers.js';
import {
  createMandatoryActivatedSelfPositionChangeActiveEffect,
  finishMandatoryActivatedSelfPositionChange,
} from '../shared/activated-self-position-change.js';

const BASE = 'PL!S-bp9-006';
const DISCARD = 'S_BP9_006_DISCARD_AQOURS';
const POSITION = 'S_BP9_006_POSITION_CHANGE';
const SELECT = 'S_BP9_006_GRANT_ALL';
const aqours = groupAliasIs('Aqours');

function handCosts(game: GameState, playerId: string) {
  return getCardIdsInZoneMatching(
    game,
    playerId,
    ZoneType.HAND,
    (card) => card.ownerId === playerId && aqours(card)
  );
}

function canStart(game: GameState, playerId: string, cardId: string) {
  const card = getCardById(game, cardId);
  return (
    !game.activeEffect &&
    game.currentPhase === GamePhase.MAIN_PHASE &&
    game.players[game.activePlayerIndex]?.id === playerId &&
    card?.ownerId === playerId &&
    cardCodeMatchesBase(card.data.cardCode, BASE) &&
    getSourceMemberSlot(game, playerId, cardId) !== null &&
    canUseAbilityThisTurn(game, playerId, ACTIVATE, cardId) &&
    handCosts(game, playerId).length > 0
  );
}

function cheerChoices(game: GameState, playerId: string) {
  const moved = getPositionMovedStageMemberIdsMatching(
    game,
    playerId,
    and(typeIs(CardType.MEMBER), aqours)
  );
  const eligible = new Set(
    selectCurrentLiveRevealedCheerCardIdsWithoutBladeHearts(game, playerId, {
      groupAliases: ['Aqours'],
    })
  );
  const ids = selectRevealedCheerCardIds(game, playerId, (card) => eligible.has(card.instanceId));
  return { ids, max: Math.min(ids.length, moved.length) };
}

function grantAll(
  game: GameState,
  source: { id: string; controllerId: string; sourceCardId: string },
  selected: readonly string[]
): GameState {
  let state = game;
  for (const cheerCardId of selected) {
    state = addLiveModifier(state, {
      kind: 'CHEER_CARD_BLADE_HEART_GRANT',
      playerId: source.controllerId,
      cheerCardId,
      heartColor: HeartColor.RAINBOW,
      sourceCardId: source.sourceCardId,
      abilityId: CHEER,
    });
  }
  return addAction({ ...state, activeEffect: null }, 'RESOLVE_ABILITY', source.controllerId, {
    pendingAbilityId: source.id,
    abilityId: CHEER,
    sourceCardId: source.sourceCardId,
    step: 'GRANT_ALL_TO_REVEALED_CHEER',
    targetCardIds: selected,
  });
}

export function registerSBp9006YoshikoWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom &
    EnqueueTriggeredCardEffectsForMemberSlotMoved;
}): void {
  registerActivatedAbilityHandler(
    ACTIVATE,
    (game, playerId, sourceCardId) => ({
      ...game,
      activeEffect: {
        id: globalThis.crypto.randomUUID(),
        abilityId: ACTIVATE,
        sourceCardId,
        sourceLifecycleId: getStageMemberLifecycleId(game, sourceCardId),
        controllerId: playerId,
        awaitingPlayerId: playerId,
        effectText: getAbilityEffectText(ACTIVATE),
        stepId: DISCARD,
        stepText: '请选择1张『Aqours』手牌放置入休息室。',
        selectableCardIds: handCosts(game, playerId),
        selectableCardVisibility: 'AWAITING_PLAYER_ONLY',
        selectableCardMode: 'SINGLE',
        minSelectableCards: 1,
        maxSelectableCards: 1,
        selectionLabel: '选择要作为费用放置入休息室的手牌',
        confirmSelectionLabel: '放置入休息室',
        canSkipSelection: false,
      },
    }),
    canStart
  );

  registerActiveEffectStepHandler(
    ACTIVATE,
    DISCARD,
    (game, input) => {
      const effect = getCardActiveEffect(game);
      if (!effect || !input.selectedCardId || !isCurrentStageMemberAbilitySource(game, effect))
        return game;
      const { controllerId: playerId, sourceCardId, sourceLifecycleId } = effect;
      const sourceSlot = getSourceMemberSlot(game, playerId, sourceCardId);
      if (sourceSlot === null) return game;
      const cost = discardOneHandCardToWaitingRoomAndEnqueueTriggers(
        game,
        playerId,
        input.selectedCardId,
        { candidateCardIds: handCosts(game, playerId) },
        deps.enqueueTriggeredCardEffects
      );
      if (!cost) return game;
      const context = { abilityId: ACTIVATE, sourceCardId, pendingAbilityId: effect.id };
      const paid = recordPayCostAction(cost.gameState, playerId, {
        ...context,
        costType: 'DISCARD_HAND_TO_WAITING_ROOM',
        discardedCardIds: cost.discardedCardIds,
        enterWaitingRoomEventId: cost.enterWaitingRoomEvent?.eventId,
      });
      return {
        ...recordAbilityUseForContext(paid, playerId, { ...context, sourceLifecycleId }),
        activeEffect: {
          ...createMandatoryActivatedSelfPositionChangeActiveEffect({
            id: effect.id,
            abilityId: ACTIVATE,
            controllerId: playerId,
            sourceCardId,
            sourceSlot,
            effectText: effect.effectText,
            stepId: POSITION,
          }),
          sourceLifecycleId,
        },
      };
    },
    queryCardSelection
  );
  registerActiveEffectStepHandler(
    ACTIVATE,
    POSITION,
    (game, input, runtime) =>
      finishMandatoryActivatedSelfPositionChange(
        game,
        input.selectedSlot ?? null,
        {
          abilityId: ACTIVATE,
          baseCardCodes: [BASE],
          stepId: POSITION,
        },
        runtime.continuePendingCardEffects,
        deps.enqueueTriggeredCardEffects
      ),
    querySlotSelection
  );

  registerPendingAbilityStarterHandler(CHEER, (game, ability, options, runtime) => {
    const orderedResolution = options.orderedResolution === true;
    const { controllerId, sourceCardId, sourceLifecycleId, id } = ability;
    const { ids, max } = cheerChoices(game, controllerId);
    const state = {
      ...recordAbilityUseForContext(game, controllerId, {
        abilityId: CHEER,
        sourceCardId,
        sourceLifecycleId,
        pendingAbilityId: id,
      }),
      pendingAbilities: game.pendingAbilities.filter((item) => item.id !== id),
    };
    if (!max)
      return runtime.continuePendingCardEffects(grantAll(state, ability, []), orderedResolution);
    return {
      ...state,
      activeEffect: {
        id,
        abilityId: CHEER,
        controllerId,
        sourceCardId,
        sourceLifecycleId,
        effectText: getAbilityEffectText(CHEER),
        awaitingPlayerId: controllerId,
        stepId: SELECT,
        stepText: `请选择至多${max}张『Aqours』声援卡获得[ALLブレード]。`,
        selectableCardIds: ids,
        selectableCardVisibility: 'PUBLIC',
        selectableCardMode: 'ORDERED_MULTI',
        minSelectableCards: 0,
        maxSelectableCards: max,
        canSkipSelection: true,
        selectionLabel: '选择获得[ALLブレード]的声援卡',
        confirmSelectionLabel: '获得[ALLブレード]',
        skipSelectionLabel: '不选择',
        metadata: { orderedResolution },
      },
    };
  });
  registerActiveEffectStepHandler(
    CHEER,
    SELECT,
    (game, input, runtime) => {
      const effect = getCardActiveEffect(game);
      if (!effect) return game;
      const selected =
        input.selectedCardIds ?? (input.selectedCardId ? [input.selectedCardId] : []);
      const { ids, max } = cheerChoices(game, effect.controllerId);
      if (selected.length > max || selected.some((id) => !ids.includes(id))) return game;
      return runtime.continuePendingCardEffects(
        grantAll(game, effect, selected),
        effect.metadata?.orderedResolution === true
      );
    },
    queryCardSelection
  );
}
