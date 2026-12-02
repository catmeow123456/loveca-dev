import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type ActiveEffectState,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { isCardAbilitySuppressedByDarkHextech } from '../../../../domain/hextech/suppression.js';
import { addLiveModifier } from '../../../../domain/rules/live-modifiers.js';
import { OrientationState } from '../../../../shared/types/enums.js';
import { hasAtLeastDifferentNamedCards } from '../../../../shared/utils/card-identity.js';
import { unitAliasIs } from '../../../effects/card-selectors.js';
import { setMembersOrientation } from '../../../effects/member-state.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import { S_PB2_042_LIVE_START_WAIT_TWO_GUILTY_KISS_GAIN_SCORE_DELEGATE_ON_ENTER_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import {
  getPendingAbilitySourceLifecycleId,
  getStageMemberLifecycleId,
} from '../../runtime/ability-source-lifecycle.js';
import {
  finishSkippedActiveEffect,
  startPendingActiveEffect,
} from '../../runtime/active-effect.js';
import {
  createDelegatedStageOnEnterAbility,
  startDelegatedAbilitySequence,
} from '../../runtime/delegated-ability-sequence.js';
import { getStageMemberDelegatableOnEnterDefinitions } from '../../runtime/delegatable-definitions.js';
import {
  enqueueMemberStateChangedTriggersFromOrientationResult,
  type EnqueueTriggeredCardEffectsForMemberStateChanged,
} from '../../runtime/member-state-changed-triggers.js';
import { queryCardSelection, queryOptionSelection } from '../../runtime/selection-query.js';
import { isCurrentLiveCardAbilitySource } from '../../runtime/source-live.js';
import { getSourceMemberSlot } from '../../runtime/source-member.js';
import {
  hasPendingAbilityStarterHandler,
  registerPendingAbilityStarterHandler,
  type PendingAbilityStarterOptions,
} from '../../runtime/starter-registry.js';
import {
  registerActiveEffectStepHandler,
  type ActiveEffectStepHandlerContext,
} from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
  recordPayCostAction,
} from '../../runtime/workflow-helpers.js';

const PAY_WAIT = 'S_PB2_042_WAIT_TWO_GUILTY_KISS';
const SELECT_MEMBER = 'S_PB2_042_SELECT_GUILTY_KISS_MEMBER_FOR_ON_ENTER';
const SELECT_ABILITY = 'S_PB2_042_SELECT_GUILTY_KISS_ON_ENTER';
const COST_COUNT = 2;
const guiltyKiss = unitAliasIs('Guilty Kiss');
type Continue = (game: GameState, orderedResolution: boolean) => GameState;

export function registerSPb2042NewRomanticSailorsWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForMemberStateChanged;
}): void {
  registerPendingAbilityStarterHandler(ABILITY, (game, ability, options, context) =>
    start(game, ability, options, context.continuePendingCardEffects)
  );
  registerActiveEffectStepHandler(
    ABILITY,
    PAY_WAIT,
    (game, input, context) =>
      payWait(
        game,
        input.selectedCardIds ?? [],
        context.continuePendingCardEffects,
        deps.enqueueTriggeredCardEffects
      ),
    queryCardSelection
  );
  registerActiveEffectStepHandler(
    ABILITY,
    SELECT_MEMBER,
    (game, input, context) => selectMember(game, input.selectedCardId ?? null, context),
    queryCardSelection
  );
  registerActiveEffectStepHandler(
    ABILITY,
    SELECT_ABILITY,
    (game, input, context) => selectAbility(game, input.selectedOptionId ?? null, context),
    queryOptionSelection
  );
}

function getGuiltyKissStageMembers(game: GameState, playerId: string): readonly string[] {
  return getStageMemberCardIdsMatching(
    game,
    playerId,
    (card) => card.ownerId === playerId && guiltyKiss(card)
  );
}

function getWaitCandidates(game: GameState, playerId: string): readonly string[] {
  const player = getPlayerById(game, playerId);
  return getGuiltyKissStageMembers(game, playerId).filter(
    (id) => player?.memberSlots.cardStates.get(id)?.orientation === OrientationState.ACTIVE
  );
}

function canPayWait(game: GameState, ids: readonly string[]): boolean {
  return hasAtLeastDifferentNamedCards(ids, COST_COUNT, (id) => getCardById(game, id)?.data, {
    nameComparison: 'MEMBER_IDENTITY',
  });
}

function captureLifecycles(game: GameState, ids: readonly string[]) {
  return Object.fromEntries(ids.map((id) => [id, getStageMemberLifecycleId(game, id)]));
}

function isSameStageMember(game: GameState, effect: ActiveEffectState, id: string): boolean {
  const lifecycles = effect.metadata?.memberLifecycles as
    Readonly<Record<string, string>> | undefined;
  return lifecycles?.[id] === getStageMemberLifecycleId(game, id);
}

function start(
  game: GameState,
  ability: PendingAbilityState,
  options: PendingAbilityStarterOptions,
  continuation: Continue
): GameState {
  const ids = getWaitCandidates(game, ability.controllerId);
  const orderedResolution = options.orderedResolution === true;
  const effectText = getAbilityEffectText(ABILITY);
  if (!canPayWait(game, ids)) {
    return (
      maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
        effectText: `${effectText}\n当前自己舞台上没有2名不同名的活跃状态『Guilty Kiss』成员，无法支付费用。`,
      }) ??
      continuation(
        addAction(
          {
            ...game,
            pendingAbilities: game.pendingAbilities.filter((entry) => entry.id !== ability.id),
          },
          'RESOLVE_ABILITY',
          ability.controllerId,
          {
            pendingAbilityId: ability.id,
            abilityId: ABILITY,
            sourceCardId: ability.sourceCardId,
            step: 'NO_TWO_DIFFERENT_ACTIVE_GUILTY_KISS_MEMBERS',
          }
        ),
        orderedResolution
      )
    );
  }

  return startPendingActiveEffect(game, {
    ability,
    playerId: ability.controllerId,
    activeEffect: {
      id: ability.id,
      abilityId: ABILITY,
      controllerId: ability.controllerId,
      sourceCardId: ability.sourceCardId,
      sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
      awaitingPlayerId: ability.controllerId,
      effectText,
      stepId: PAY_WAIT,
      stepText: '可以将自己舞台上2名不同名的活跃状态『Guilty Kiss』成员变为待机状态。',
      selectableCardIds: ids,
      selectableCardMode: 'ORDERED_MULTI',
      selectableCardVisibility: 'PUBLIC',
      minSelectableCards: COST_COUNT,
      maxSelectableCards: COST_COUNT,
      selectionLabel: '选择要变为待机状态的2名不同名成员',
      confirmSelectionLabel: '变为待机状态',
      canSkipSelection: true,
      skipSelectionLabel: '不发动',
      metadata: { orderedResolution, memberLifecycles: captureLifecycles(game, ids) },
    },
    actionPayload: { sourceCardId: ability.sourceCardId, step: PAY_WAIT },
  });
}

function payWait(
  game: GameState,
  ids: readonly string[],
  continuation: Continue,
  enqueue: EnqueueTriggeredCardEffectsForMemberStateChanged
): GameState {
  const effect = getCardActiveEffect(game);
  if (effect?.stepId !== PAY_WAIT) return game;
  if (ids.length === 0) return finishSkippedActiveEffect(game, continuation);
  const candidates = getWaitCandidates(game, effect.controllerId);
  if (
    ids.length !== COST_COUNT ||
    !canPayWait(game, ids) ||
    ids.some(
      (id) =>
        !candidates.includes(id) ||
        !effect.selectableCardIds?.includes(id) ||
        !isSameStageMember(game, effect, id)
    )
  )
    return game;

  const waited = setMembersOrientation(game, effect.controllerId, ids, OrientationState.WAITING, {
    kind: 'CARD_EFFECT',
    playerId: effect.controllerId,
    sourceCardId: effect.sourceCardId,
    abilityId: ABILITY,
    pendingAbilityId: effect.id,
  });
  if (waited?.updatedMemberCardIds.length !== COST_COUNT) return game;
  const scoreBonus = isCurrentLiveCardAbilitySource(waited.gameState, effect) ? 1 : 0;
  let state = scoreBonus
    ? addLiveModifier(waited.gameState, {
        kind: 'SCORE',
        playerId: effect.controllerId,
        liveCardId: effect.sourceCardId,
        sourceCardId: effect.sourceCardId,
        abilityId: ABILITY,
        countDelta: scoreBonus,
      })
    : waited.gameState;
  state = recordPayCostAction(state, effect.controllerId, {
    pendingAbilityId: effect.id,
    abilityId: ABILITY,
    sourceCardId: effect.sourceCardId,
    waitedMemberCardIds: waited.updatedMemberCardIds,
  });
  state = enqueueMemberStateChangedTriggersFromOrientationResult(
    game,
    { ...waited, gameState: state },
    enqueue
  ).gameState;
  state = addAction(state, 'RESOLVE_ABILITY', effect.controllerId, {
    pendingAbilityId: effect.id,
    abilityId: ABILITY,
    sourceCardId: effect.sourceCardId,
    step: 'SCORE_AFTER_WAIT_COST',
    scoreBonus,
  });

  const members = getGuiltyKissStageMembers(state, effect.controllerId).filter(
    (id) => getOnEnterOptions(state, effect.controllerId, id).length > 0
  );
  if (members.length === 0) {
    return finishSkippedActiveEffect(state, continuation, { step: 'NO_ON_ENTER_AFTER_WAIT_COST' });
  }
  return {
    ...state,
    activeEffect: {
      ...effect,
      stepId: SELECT_MEMBER,
      stepText:
        '可以发动自己舞台上1名『Guilty Kiss』成员持有的1个【登场】能力。若有发动费用，须支付。',
      selectableCardIds: members,
      selectableCardMode: 'SINGLE',
      minSelectableCards: 1,
      maxSelectableCards: 1,
      selectionLabel: '选择要发动【登场】能力的成员',
      confirmSelectionLabel: '选择能力',
      canSkipSelection: true,
      skipSelectionLabel: '不发动',
      metadata: {
        orderedResolution: effect.metadata?.orderedResolution,
        memberLifecycles: captureLifecycles(state, members),
      },
    },
  };
}

function getOnEnterOptions(game: GameState, controllerId: string, cardId: string) {
  const card = getCardById(game, cardId);
  const slot = getSourceMemberSlot(game, controllerId, cardId);
  if (
    slot === null ||
    card?.ownerId !== controllerId ||
    !guiltyKiss(card) ||
    isCardAbilitySuppressedByDarkHextech(game, cardId)
  )
    return [];

  return getStageMemberDelegatableOnEnterDefinitions(card.data.cardCode, slot, {
    game,
    controllerId,
    sourceCardId: cardId,
  }).filter((definition) => hasPendingAbilityStarterHandler(definition.abilityId));
}

function selectMember(
  game: GameState,
  id: string | null,
  context: ActiveEffectStepHandlerContext
): GameState {
  const effect = getCardActiveEffect(game);
  if (effect?.stepId !== SELECT_MEMBER) return game;
  if (id === null) return finishSkippedActiveEffect(game, context.continuePendingCardEffects);
  if (!effect.selectableCardIds?.includes(id)) return game;

  const options = isSameStageMember(game, effect, id)
    ? getOnEnterOptions(game, effect.controllerId, id)
    : [];
  if (options.length === 0) return finishNoLongerAvailable(game, context);
  if (options.length === 1) return invoke(game, effect, id, options[0].abilityId, context);

  return {
    ...game,
    activeEffect: {
      ...effect,
      stepId: SELECT_ABILITY,
      stepText: '可以发动所选成员的1个【登场】能力。若有发动费用，须支付。',
      selectableCardIds: undefined,
      selectableCardVisibility: undefined,
      selectableCardMode: undefined,
      minSelectableCards: undefined,
      maxSelectableCards: undefined,
      selectionLabel: '选择要发动的【登场】能力',
      confirmSelectionLabel: '发动',
      selectableOptions: options.map((option) => ({
        id: option.abilityId,
        label: option.effectText,
      })),
      metadata: { ...effect.metadata, selectedMemberId: id },
    },
  };
}

function selectAbility(
  game: GameState,
  abilityId: string | null,
  context: ActiveEffectStepHandlerContext
): GameState {
  const effect = getCardActiveEffect(game);
  if (effect?.stepId !== SELECT_ABILITY) return game;
  if (abilityId === null)
    return finishSkippedActiveEffect(game, context.continuePendingCardEffects);
  const memberId = effect.metadata?.selectedMemberId;
  if (
    typeof memberId !== 'string' ||
    !isSameStageMember(game, effect, memberId) ||
    !getOnEnterOptions(game, effect.controllerId, memberId).some(
      (option) => option.abilityId === abilityId
    )
  )
    return finishNoLongerAvailable(game, context);
  return invoke(game, effect, memberId, abilityId, context);
}

function invoke(
  game: GameState,
  effect: ActiveEffectState,
  memberId: string,
  abilityId: string,
  context: ActiveEffectStepHandlerContext
): GameState {
  const slot = getSourceMemberSlot(game, effect.controllerId, memberId);
  if (slot === null) return finishNoLongerAvailable(game, context);
  const child = createDelegatedStageOnEnterAbility(game, effect, {
    id: `new-romantic-sailors:${effect.id}:${memberId}:${abilityId}`,
    sourceCardId: memberId,
    sourceSlot: slot,
    abilityId,
  });
  const state = addAction({ ...game, activeEffect: null }, 'RESOLVE_ABILITY', effect.controllerId, {
    pendingAbilityId: effect.id,
    abilityId: ABILITY,
    sourceCardId: effect.sourceCardId,
    step: 'START_DELEGATED_ON_ENTER_SEQUENCE',
    delegatedSourceCardIds: [memberId],
    delegatedAbilityIds: [abilityId],
  });
  return startDelegatedAbilitySequence(
    state,
    {
      id: `new-romantic-sailors-on-enter:${effect.id}`,
      controllerId: effect.controllerId,
      parentAbilityId: ABILITY,
      parentSourceCardId: effect.sourceCardId,
      parentEffectId: effect.id,
      orderedResolution: effect.metadata?.orderedResolution === true,
      abilities: [child],
    },
    context.delegatePendingAbility
  );
}

function finishNoLongerAvailable(
  game: GameState,
  context: ActiveEffectStepHandlerContext
): GameState {
  return finishSkippedActiveEffect(game, context.continuePendingCardEffects, {
    step: 'ON_ENTER_NO_LONGER_AVAILABLE_AFTER_WAIT_COST',
  });
}
