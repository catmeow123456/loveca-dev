import { queryCardSelection } from '../../runtime/selection-query.js';
import { getCardActiveEffect, type GameState } from '../../../../domain/entities/game.js';
import { isCardAbilitySuppressedByDarkHextech } from '../../../../domain/hextech/suppression.js';
import { isLiveAbilitySuppressed } from '../../../../domain/rules/live-modifiers.js';
import {
  BP6_024_CONTINUOUS_SUCCESS_ZONE_REPLACEMENT_ABILITY_ID as CROSSROADS,
  N_PR_045_CONTINUOUS_SUCCESS_ZONE_REPLACEMENT_ABILITY_ID as SETSUNA,
} from '../../ability-ids.js';
import {
  commitLiveSuccessPlacement,
  livePlacementCandidates,
  type LiveSuccessPlacement,
} from '../../runtime/live-success-placement.js';
import type { EnqueueTriggeredCardEffectsForLeaveStage } from '../../runtime/leave-stage-triggers.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { getAbilityEffectText } from '../../runtime/workflow-helpers.js';
import {
  getBp6024ReplacementCandidateIds,
  isBp6024SuccessReplacementCard,
  registerBp6024SuccessReplacementWorkflowHandlers,
  startSuccessZoneReplacementEffect,
} from '../cards/pl-bp6-024-sakkaku-crossroads.js';
import {
  getSetsunaReplacementSources,
  registerNPr045SetsunaHandlers,
  startSetsunaReplacement,
} from '../cards/n-pr-045-setsuna.js';

const ORDER = 'SELECT_LIVE_SUCCESS_REPLACEMENT_SOURCE';

function sources(game: GameState, { playerId, cardId, applied }: LiveSuccessPlacement) {
  const ids = getSetsunaReplacementSources(game, playerId);
  if (
    isBp6024SuccessReplacementCard(game, cardId) &&
    !isCardAbilitySuppressedByDarkHextech(game, cardId) &&
    !isLiveAbilitySuppressed(game, cardId, CROSSROADS) &&
    getBp6024ReplacementCandidateIds(game, playerId).length
  )
    ids.push(cardId);
  return ids.filter((id) => !applied.includes(id));
}

function applySource(game: GameState, placement: LiveSuccessPlacement, source: string) {
  const next = { ...placement, applied: [...placement.applied, source] };
  return source === placement.cardId
    ? startSuccessZoneReplacementEffect(game, {
        controllerId: placement.playerId,
        originalCardId: source,
        origin: 'LIVE_SUCCESS',
        placement: next,
      })
    : startSetsunaReplacement(game, next, source);
}

export function resolveLiveSuccessPlacement(
  game: GameState,
  placement: LiveSuccessPlacement
): GameState {
  const ids = sources(game, placement);
  if (!ids.length) return commitLiveSuccessPlacement(game, placement);
  if (ids.length === 1) return applySource(game, placement, ids[0]!) ?? game;
  return {
    ...game,
    activeEffect: {
      id: ORDER + ':' + game.actionHistory.length + ':' + placement.applied.length,
      abilityId: SETSUNA,
      sourceCardId: ids[0]!,
      controllerId: placement.playerId,
      effectText: getAbilityEffectText(SETSUNA),
      stepId: ORDER,
      stepText: '有多个放置替代效果。选择要先处理的卡牌。',
      awaitingPlayerId: placement.playerId,
      selectableCardIds: ids,
      selectableCardVisibility: 'PUBLIC',
      selectionLabel: '选择先处理的替代效果',
      metadata: { placement },
    },
  };
}

export function registerLiveSuccessPlacementHandlers(
  enqueue: EnqueueTriggeredCardEffectsForLeaveStage
) {
  registerBp6024SuccessReplacementWorkflowHandlers(resolveLiveSuccessPlacement);
  registerNPr045SetsunaHandlers(resolveLiveSuccessPlacement, enqueue);
  registerActiveEffectStepHandler(
    SETSUNA,
    ORDER,
    (game, { selectedCardId }) => {
      const effect = getCardActiveEffect(game);
      const placement = effect?.metadata?.placement as LiveSuccessPlacement | undefined;
      if (
        !placement ||
        !selectedCardId ||
        !effect?.selectableCardIds?.includes(selectedCardId) ||
        !livePlacementCandidates(game, placement.playerId).includes(placement.cardId) ||
        !sources(game, placement).includes(selectedCardId)
      )
        return game;
      return applySource({ ...game, activeEffect: null }, placement, selectedCardId) ?? game;
    },
    queryCardSelection
  );
}
