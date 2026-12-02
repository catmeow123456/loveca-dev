import {
  addAction,
  getCardActiveEffect,
  getOpponent,
  type ActiveEffectState,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { CardType } from '../../../../shared/types/enums.js';
import { and, typeIs, unitAliasIs } from '../../../effects/card-selectors.js';
import { hasWaitingRoomSelectionReenteredAfter } from '../../../effects/waiting-room-selection-lifecycle.js';
import {
  createWaitingRoomToHandEffectState,
  createWaitingRoomToHandSelectionConfig,
  selectWaitingRoomCardIds,
} from '../../../effects/zone-selection.js';
import { S_PB2_018_ON_ENTER_BOTH_RECOVER_LIVES_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { recoverCardsFromWaitingRoomToHandForPlayer } from '../../runtime/actions.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import { enqueueEnterHandCardEffects } from '../../runtime/enter-card-zone-triggers.js';
import { wasRestoredAfterPublicCardSelectionConfirmation } from '../../runtime/public-card-selection-confirmation.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { getAbilityEffectText } from '../../runtime/workflow-helpers.js';

const SELECT_OWN = 'S_PB2_018_SELECT_OWN_CYARON_LIVES';
const SELECT_OPPONENT = 'S_PB2_018_SELECT_OPPONENT_LIVES';
const LIVE = typeIs(CardType.LIVE);
const CYARON_LIVE = and(LIVE, unitAliasIs('CYaRon!'));
const SELECTION = createWaitingRoomToHandSelectionConfig({ maxCount: 2 });
type Continue = (game: GameState, orderedResolution: boolean) => GameState;
type Source = Pick<
  PendingAbilityState,
  'id' | 'abilityId' | 'sourceCardId' | 'controllerId' | 'onEnterInvocation' | 'sourceLifecycleId'
>;
type SelectionStep = typeof SELECT_OWN | typeof SELECT_OPPONENT;

export function registerSPb2018RubyWorkflowHandlers(): void {
  registerPendingAbilityStarterHandler(
    ABILITY,
    (game, ability, options, { continuePendingCardEffects }) => {
      const orderedResolution = options.orderedResolution === true;
      const opponent = getOpponent(game, ability.controllerId);
      const selection =
        createSelection(game, ability, ability.controllerId, SELECT_OWN, orderedResolution) ??
        (opponent
          ? createSelection(game, ability, opponent.id, SELECT_OPPONENT, orderedResolution)
          : null);
      if (selection) {
        return startPendingActiveEffect(game, {
          ability,
          playerId: ability.controllerId,
          activeEffect: selection,
          actionPayload: {
            sourceCardId: ability.sourceCardId,
            recoveringPlayerId: selection.awaitingPlayerId,
          },
        });
      }
      const cleared = {
        ...game,
        pendingAbilities: game.pendingAbilities.filter((pending) => pending.id !== ability.id),
      };
      return continuePendingCardEffects(
        recordRecovery(cleared, ability, ability.controllerId, []),
        orderedResolution
      );
    }
  );

  for (const step of [SELECT_OWN, SELECT_OPPONENT] as const) {
    registerActiveEffectStepHandler(
      ABILITY,
      step,
      (game, input, { continuePendingCardEffects }) =>
        finishSelection(
          game,
          step,
          input.selectedCardIds ?? (input.selectedCardId ? [input.selectedCardId] : []),
          continuePendingCardEffects
        ),
      queryCardSelection
    );
  }
}

function getCandidates(game: GameState, playerId: string, step: SelectionStep) {
  return selectWaitingRoomCardIds(game, playerId, step === SELECT_OWN ? CYARON_LIVE : LIVE);
}

function createSelection(
  game: GameState,
  source: Source,
  playerId: string,
  step: SelectionStep,
  orderedResolution: boolean
): ActiveEffectState | null {
  const selectableCardIds = getCandidates(game, playerId, step);
  if (selectableCardIds.length === 0) return null;

  const live = step === SELECT_OWN ? '『CYaRon！』的LIVE卡' : 'LIVE卡';
  const selection = createWaitingRoomToHandEffectState({
    id: source.id,
    abilityId: ABILITY,
    sourceCardId: source.sourceCardId,
    controllerId: source.controllerId,
    effectText: getAbilityEffectText(ABILITY),
    stepId: step,
    stepText: `可以从自己的休息室将至多2张${live}加入手牌。`,
    awaitingPlayerId: playerId,
    selectableCardIds,
    selectionLabel: `选择要加入手牌的${live}`,
    confirmSelectionLabel: '加入手牌',
    zoneSelection: SELECTION,
    publiclyConfirmSelection: false,
    metadata: {
      orderedResolution,
      waitingSelectionSequence: game.eventSequence,
      publicCardSelectionConfirmation: { destination: 'HAND', sourcePlayerId: playerId },
    },
  });
  return {
    ...selection,
    skipSelectionLabel: '不加入',
    onEnterInvocation: source.onEnterInvocation,
    sourceLifecycleId: source.sourceLifecycleId,
  };
}

function finishSelection(
  game: GameState,
  step: SelectionStep,
  selectedCardIds: readonly string[],
  continuePendingCardEffects: Continue
): GameState {
  const effect = getCardActiveEffect(game);
  const chooserId = effect?.awaitingPlayerId;
  if (!effect || !chooserId) return game;

  const restored = wasRestoredAfterPublicCardSelectionConfirmation(effect);
  if (selectedCardIds.length > 0 && !restored) return game;

  const candidates = getCandidates(game, chooserId, step);
  const selectionReentered = hasWaitingRoomSelectionReenteredAfter(
    game,
    selectedCardIds,
    effect.metadata?.waitingSelectionSequence
  );
  const recovery = selectionReentered
    ? null
    : recoverCardsFromWaitingRoomToHandForPlayer(game, chooserId, selectedCardIds, {
        minCount: SELECTION.minCount,
        maxCount: SELECTION.maxCount,
        candidateCardIds: candidates.filter((cardId) => effect.selectableCardIds?.includes(cardId)),
      });
  const recoveredCardIds = recovery?.movedCardIds ?? [];
  const state = recordRecovery(recovery?.gameState ?? game, effect, chooserId, recoveredCardIds);
  const queued = enqueueEnterHandCardEffects(state, recovery?.enterHandEvents ?? []);
  const orderedResolution = effect.metadata?.orderedResolution === true;
  const opponent = step === SELECT_OWN ? getOpponent(queued, effect.controllerId) : null;
  const next = opponent
    ? createSelection(queued, effect, opponent.id, SELECT_OPPONENT, orderedResolution)
    : null;
  return next
    ? { ...queued, activeEffect: next }
    : continuePendingCardEffects(queued, orderedResolution);
}

function recordRecovery(
  game: GameState,
  source: Source,
  recoveringPlayerId: string,
  recoveredCardIds: readonly string[]
): GameState {
  return addAction({ ...game, activeEffect: null }, 'RESOLVE_ABILITY', source.controllerId, {
    pendingAbilityId: source.id,
    abilityId: ABILITY,
    sourceCardId: source.sourceCardId,
    recoveringPlayerId,
    recoveredCardIds,
  });
}
