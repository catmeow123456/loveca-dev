import {
  queryCardSelection,
  queryOptionSelection,
  queryConfirmSelection,
} from '../../runtime/selection-query.js';
import { isMemberCardData, type MemberCardData } from '../../../../domain/entities/card.js';
import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type ActiveEffectState,
  type GameState,
} from '../../../../domain/entities/game.js';
import { getAllMemberCardIds } from '../../../../domain/entities/zone.js';
import type { CardEffectCause } from '../../../../domain/events/game-events.js';
import { isCardAbilitySuppressedByDarkHextech } from '../../../../domain/hextech/suppression.js';
import { getStageMemberLifecycleId } from '../../../../domain/rules/card-lifecycle.js';
import { isLiveAbilitySuppressed } from '../../../../domain/rules/live-modifiers.js';
import { CardType } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { cardNameAliasMatches } from '../../../../shared/utils/card-identity.js';
import { N_PR_045_CONTINUOUS_SUCCESS_ZONE_REPLACEMENT_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import type { EnqueueTriggeredCardEffectsForLeaveStage } from '../../runtime/leave-stage-triggers.js';
import {
  livePlacementCandidates,
  type LiveSuccessPlacement,
  type ResolveLiveSuccessPlacement,
} from '../../runtime/live-success-placement.js';
import { withPublicRevealDwell } from '../../runtime/public-reveal-dwell.js';
import { stackStageMemberBelowMember } from '../../runtime/stack-stage-member.js';
import {
  registerActiveEffectStepHandler,
  type ActiveEffectStepHandlerContext,
} from '../../runtime/step-registry.js';
import { getAbilityEffectText } from '../../runtime/workflow-helpers.js';

const SHIZUKU = 'N_PR_045_STACK_SHIZUKU';
const DECLARE = 'N_PR_045_DECLARE';
const SHOW = 'N_PR_045_SHOW_ENERGY';
const SELECT = 'N_PR_045_SELECT_LIVE';

function members(game: GameState, playerId: string, predicate: (data: MemberCardData) => boolean) {
  const player = getPlayerById(game, playerId);
  if (player?.successZone.cardIds.length !== 2) return [];
  return getAllMemberCardIds(player.memberSlots).filter((id) => {
    const card = getCardById(game, id);
    return card?.ownerId === playerId && isMemberCardData(card.data) && predicate(card.data);
  });
}

export function getSetsunaReplacementSources(game: GameState, playerId: string) {
  return members(game, playerId, (card) =>
    cardCodeMatchesBase(card.cardCode, 'PL!N-PR-045')
  ).filter(
    (id) =>
      !isCardAbilitySuppressedByDarkHextech(game, id) && !isLiveAbilitySuppressed(game, id, ABILITY)
  );
}

function shizukuIds(game: GameState, playerId: string) {
  return members(game, playerId, (card) => cardNameAliasMatches(card, '桜坂しずく'));
}

function step(
  game: GameState,
  placement: LiveSuccessPlacement,
  sourceCardId: string,
  stepId: string,
  stepText: string
): ActiveEffectState {
  return {
    id: stepId + ':' + game.actionHistory.length + ':' + placement.applied.length,
    abilityId: ABILITY,
    sourceCardId,
    controllerId: placement.playerId,
    sourceLifecycleId: getStageMemberLifecycleId(game, sourceCardId),
    effectText: getAbilityEffectText(ABILITY),
    stepId,
    stepText,
    awaitingPlayerId: placement.playerId,
    metadata: { placement },
  };
}

function declaration(
  game: GameState,
  placement: LiveSuccessPlacement,
  source: string,
  shizukuCode?: string
): GameState {
  return {
    ...game,
    activeEffect: {
      ...step(game, placement, source, DECLARE, '向对方宣言「雪雫加农炮！！！」。'),
      metadata: { placement, ...(shizukuCode ? { shizukuCode } : {}) },
      selectableOptions: [{ id: 'DECLARE', label: '雪雫加农炮！！！' }],
      confirmSelectionLabel: '向对方宣言',
    },
  };
}

export function startSetsunaReplacement(
  game: GameState,
  placement: LiveSuccessPlacement,
  source: string
): GameState {
  const ids = shizukuIds(game, placement.playerId);
  if (!ids.length) return declaration(game, placement, source);
  return {
    ...game,
    activeEffect: {
      ...step(
        game,
        placement,
        source,
        SHIZUKU,
        '选择自己舞台上的１名「樱坂雫」，放置于优木雪菜的下方。'
      ),
      metadata: {
        placement,
        lifecycles: Object.fromEntries(ids.map((id) => [id, getStageMemberLifecycleId(game, id)])),
      },
      selectableCardIds: ids,
      selectableCardVisibility: 'PUBLIC',
      selectionLabel: '选择樱坂雫',
      confirmSelectionLabel: '放置于下方',
    },
  };
}

// Rule 4.7.4: all energy-zone objects, plus ENERGY cards in any actual owned zone.
function energyCards(game: GameState, playerId: string) {
  const player = getPlayerById(game, playerId)!;
  const ids = new Set(player.energyZone.cardIds);
  for (const id of [
    ...player.energyDeck.cardIds,
    ...player.mainDeck.cardIds,
    ...player.hand.cardIds,
    ...player.liveZone.cardIds,
    ...player.waitingRoom.cardIds,
    ...player.successZone.cardIds,
    ...player.exileZone.cardIds,
    ...getAllMemberCardIds(player.memberSlots),
    ...Object.values(player.memberSlots.energyBelow).flat(),
    ...Object.values(player.memberSlots.memberBelow).flat(),
    ...game.resolutionZone.cardIds,
    ...game.inspectionZone.cardIds,
  ]) {
    const card = getCardById(game, id);
    if (card?.ownerId === playerId && card.data.cardType === CardType.ENERGY) ids.add(id);
  }
  return [...ids].filter((id) => getCardById(game, id)?.ownerId === playerId);
}

function cause(effect: ActiveEffectState): CardEffectCause {
  return {
    kind: 'CARD_EFFECT',
    playerId: effect.controllerId,
    sourceCardId: effect.sourceCardId,
    abilityId: ABILITY,
    pendingAbilityId: effect.id,
  };
}

export function registerNPr045SetsunaHandlers(
  resume: ResolveLiveSuccessPlacement,
  enqueue: EnqueueTriggeredCardEffectsForLeaveStage
) {
  function place(
    game: GameState,
    placement: LiveSuccessPlacement,
    effect: ActiveEffectState,
    cardId: string,
    context: ActiveEffectStepHandlerContext
  ) {
    const ready = addAction(
      { ...game, activeEffect: null },
      'RESOLVE_ABILITY',
      effect.controllerId,
      { ...cause(effect), step: 'FINISH', selectedLiveCardId: cardId }
    );
    const next = resume(ready, { ...placement, cardId, cause: cause(effect) });
    return next.activeEffect ? next : context.continuePendingCardEffects(next, false);
  }
  for (const id of [SHIZUKU, DECLARE, SHOW, SELECT]) {
    registerActiveEffectStepHandler(
      ABILITY,
      id,
      (game, input, context) => {
        const effect = getCardActiveEffect(game);
        const placement = effect?.metadata?.placement as LiveSuccessPlacement | undefined;
        if (!effect || !placement) return game;
        const { sourceCardId: source, controllerId: playerId } = effect;
        const candidates = livePlacementCandidates(game, playerId);
        if (
          !candidates.includes(placement.cardId) ||
          !getSetsunaReplacementSources(game, playerId).includes(source) ||
          getStageMemberLifecycleId(game, source) !== effect.sourceLifecycleId
        )
          return game;
        const selected = input.selectedCardId;
        if (id === SHIZUKU) {
          if (
            !selected ||
            !effect.selectableCardIds?.includes(selected) ||
            (effect.metadata?.lifecycles as Record<string, string>)[selected] !==
              getStageMemberLifecycleId(game, selected) ||
            !shizukuIds(game, playerId).includes(selected)
          )
            return game;
          const state = stackStageMemberBelowMember(game, selected, source, cause(effect), enqueue);
          return state
            ? declaration(state, placement, source, getCardById(game, selected)?.data.cardCode)
            : game;
        }
        if (id === SELECT) {
          return selected &&
            effect.selectableCardIds?.includes(selected) &&
            candidates.includes(selected)
            ? place(game, placement, effect, selected, context)
            : game;
        }
        let state = game;
        if (id === DECLARE) {
          if (input.selectedOptionId !== 'DECLARE') return game;
          const ids = energyCards(game, playerId);
          state = addAction(game, 'RESOLVE_ABILITY', playerId, {
            ...cause(effect),
            step: 'DECLARE',
            publicDeclaration: 'SETSUSHIZU_CANNON',
            energyCount: ids.length,
          });
          if (ids.length) {
            const show = step(
              state,
              placement,
              source,
              SHOW,
              '「雪雫加农炮！！！」正在向对方展示' +
                ids.length +
                '张能量和能量卡。展示结束后放置１张成功LIVE。'
            );
            const showing: GameState = {
              ...state,
              activeEffect: { ...withPublicRevealDwell(show, ids), revealToOpponentOnly: true },
            };
            const runtime = state.entranceRuntime;
            if (!runtime || runtime.pending || state.isEnded) return showing;
            const generation = runtime.generation + 1;
            const shizukuCode = effect.metadata?.shizukuCode;
            return {
              ...showing,
              entranceRuntime: {
                ...runtime,
                generation,
                seenSequence: state.eventSequence,
                pending: {
                  id: `setsushizu:${state.gameId}:${state.eventSequence}:${generation}`,
                  cardIds: [source],
                  waitingPlayerIds: state.players.map((p) => p.id),
                  deadlineAt: 0,
                  setsushizuCannon: {
                    sourceCardId: source,
                    energyCount: ids.length,
                    ...(typeof shizukuCode === 'string' ? { shizukuCode } : {}),
                  },
                },
              },
            };
          }
        }
        if (candidates.length === 1)
          return place(state, placement, effect, placement.cardId, context);
        return {
          ...state,
          activeEffect: {
            ...step(
              state,
              placement,
              source,
              SELECT,
              '从自己的LIVE卡区选择１张卡放置入成功LIVE卡区。'
            ),
            selectableCardIds: candidates,
            selectableCardVisibility: 'PUBLIC',
            selectionLabel: '选择成功LIVE',
            confirmSelectionLabel: '放置入成功LIVE卡区',
          },
        };
      },
      id === DECLARE
        ? queryOptionSelection
        : id === SHOW
          ? queryConfirmSelection
          : queryCardSelection
    );
  }
}
