import { getCardActiveEffect } from '../../../domain/entities/game.js';
import type {
  ActiveEffectState,
  GameAction,
  GameState,
  PendingAbilityState,
} from '../../../domain/entities/game.js';
import { getCardLifecycleId } from '../../../domain/rules/card-lifecycle.js';
export { getStageMemberLifecycleId } from '../../../domain/rules/card-lifecycle.js';
import { canReceiveMemberWaitReplacement } from '../../effects/member-wait-replacement.js';
import { CardAbilitySourceZone } from '../ability-definition-types.js';
import { findCardAbilityDefinitionById } from '../definitions/lookup.js';
import { preserveActiveEffectSourceDisplay } from './active-effect-source-display.js';

interface AbilityInvocationContext {
  readonly abilityId: string;
  readonly abilityInstanceId?: string;
  readonly grantingMemberBelowCardId?: string;
  readonly sourceCardId: string;
  readonly sourceLifecycleId?: string;
  readonly pendingAbilityId?: string;
  readonly eventIds?: readonly string[];
  readonly onEnterInvocation?: PendingAbilityState['onEnterInvocation'];
}

function getLifecycleEntryKind(abilityId: string): 'STAGE_MEMBER' | 'LIVE_CARD' | null {
  const sourceZone = findCardAbilityDefinitionById(abilityId)?.sourceZone;
  if (
    sourceZone === CardAbilitySourceZone.STAGE_MEMBER ||
    sourceZone === CardAbilitySourceZone.PLAYED_MEMBER
  ) {
    return 'STAGE_MEMBER';
  }
  if (sourceZone === CardAbilitySourceZone.LIVE_CARD) {
    return 'LIVE_CARD';
  }
  return null;
}

/**
 * Returns the rules-object lifecycle for a per-turn-limited ability source.
 *
 * A physical CardInstance keeps its instanceId while moving between zones. Rules
 * 4.1.4 instead treat a cross-zone card as a new card, so the latest qualifying
 * entry event identifies the current rules object. Intra-stage and intra-LIVE
 * moves deliberately do not create a new lifecycle. Test fixtures that place a
 * card directly in its source zone use a deterministic initial sentinel.
 */
export function getAbilitySourceLifecycleId(
  game: GameState,
  abilityId: string,
  sourceCardId: string,
  eventIds?: readonly string[]
): string {
  return getCardLifecycleId(game, getLifecycleEntryKind(abilityId), sourceCardId, eventIds);
}

export function getPendingAbilitySourceLifecycleId(
  game: GameState,
  ability: Pick<
    PendingAbilityState,
    'abilityId' | 'sourceCardId' | 'sourceLifecycleId' | 'eventIds'
  >
): string {
  return (
    ability.sourceLifecycleId ??
    getAbilitySourceLifecycleId(game, ability.abilityId, ability.sourceCardId, ability.eventIds)
  );
}

export function getActiveEffectSourceLifecycleId(
  game: GameState,
  effect: Pick<ActiveEffectState, 'abilityId' | 'sourceCardId' | 'sourceLifecycleId'>
): string {
  return (
    effect.sourceLifecycleId ??
    getAbilitySourceLifecycleId(game, effect.abilityId, effect.sourceCardId)
  );
}

function hasPerTurnLimit(abilityId: string): boolean {
  return findCardAbilityDefinitionById(abilityId)?.perTurnLimit !== undefined;
}

/**
 * Captures the source lifecycle when triggered abilities enter the pending pool.
 * eventIds pin the lookup to the trigger/check timing, so an old pending ability
 * cannot be reassigned to a later re-entry of the same physical card.
 */
export function capturePendingAbilitySourceLifecycles(game: GameState): GameState {
  const capturedByPendingId = new Map<string, string>();
  let pendingChanged = false;
  const pendingAbilities = game.pendingAbilities.map((ability) => {
    if (
      ability.sourceCardId === undefined ||
      (!hasPerTurnLimit(ability.abilityId) &&
        ability.abilityInstanceId === undefined &&
        !canReceiveMemberWaitReplacement(game, ability.sourceCardId))
    ) {
      return ability;
    }
    const sourceLifecycleId = getPendingAbilitySourceLifecycleId(game, ability);
    capturedByPendingId.set(ability.id, sourceLifecycleId);
    if (ability.sourceLifecycleId === sourceLifecycleId) {
      return ability;
    }
    pendingChanged = true;
    return { ...ability, sourceLifecycleId };
  });
  if (capturedByPendingId.size === 0) {
    return game;
  }

  let historyChanged = false;
  const actionHistory = game.actionHistory.map((action) => {
    if (action.type !== 'TRIGGER_ABILITY') {
      return action;
    }
    const pendingAbilityId = action.payload.pendingAbilityId;
    if (typeof pendingAbilityId !== 'string') {
      return action;
    }
    const sourceLifecycleId = capturedByPendingId.get(pendingAbilityId);
    if (!sourceLifecycleId || action.payload.sourceLifecycleId === sourceLifecycleId) {
      return action;
    }
    historyChanged = true;
    return {
      ...action,
      payload: {
        ...action.payload,
        sourceLifecycleId,
      },
    };
  });

  return pendingChanged || historyChanged
    ? {
        ...game,
        pendingAbilities,
        actionHistory,
      }
    : game;
}

function patchAbilityUseAction(
  action: GameAction,
  context: AbilityInvocationContext,
  sourceLifecycleId: string | undefined
): { readonly action: GameAction; readonly matched: boolean } {
  if (
    action.type !== 'RESOLVE_ABILITY' ||
    action.payload.abilityId !== context.abilityId ||
    action.payload.sourceCardId !== context.sourceCardId ||
    (action.payload.step !== 'ABILITY_USE' && action.payload.step !== 'ACTIVATED_ABILITY_USE')
  ) {
    return { action, matched: false };
  }
  const actionAbilityInstanceId = action.payload.abilityInstanceId;
  if (
    context.abilityInstanceId !== undefined
      ? typeof actionAbilityInstanceId === 'string' &&
        actionAbilityInstanceId !== context.abilityInstanceId
      : typeof actionAbilityInstanceId === 'string'
  ) {
    return { action, matched: false };
  }
  const actionPendingAbilityId = action.payload.pendingAbilityId;
  if (
    context.pendingAbilityId !== undefined
      ? typeof actionPendingAbilityId === 'string' &&
        actionPendingAbilityId !== context.pendingAbilityId
      : typeof actionPendingAbilityId === 'string'
  ) {
    return { action, matched: false };
  }
  return {
    matched: true,
    action: {
      ...action,
      payload: {
        ...action.payload,
        ...(sourceLifecycleId ? { sourceLifecycleId } : {}),
        ...(context.abilityInstanceId ? { abilityInstanceId: context.abilityInstanceId } : {}),
        ...(context.pendingAbilityId ? { pendingAbilityId: context.pendingAbilityId } : {}),
      },
    },
  };
}

/**
 * Propagates the selected pending/active/activated invocation identity across
 * one thin dispatch boundary. This corrects only the first matching
 * ABILITY_USE owned by the current pending (or the first unowned use for
 * active/activated dispatch) and only fills missing invocation fields on the
 * activeEffect. Nested continuation results may already belong to another
 * lifecycle or granted ability instance and must remain untouched.
 */
export function propagateAbilityInvocationContext(
  before: GameState,
  after: GameState,
  context: AbilityInvocationContext
): GameState {
  if (after === before) {
    return before;
  }

  after = preserveActiveEffectSourceDisplay(before, after);
  const tracksSourceLifecycle =
    hasPerTurnLimit(context.abilityId) ||
    context.abilityInstanceId !== undefined ||
    context.onEnterInvocation !== undefined ||
    canReceiveMemberWaitReplacement(before, context.sourceCardId);
  if (!tracksSourceLifecycle) {
    return after;
  }
  const sourceLifecycleId =
    context.sourceLifecycleId ??
    getAbilitySourceLifecycleId(before, context.abilityId, context.sourceCardId, context.eventIds);

  let activeEffect = getCardActiveEffect(after);
  const activeEffectMatchesAbilityInstance =
    activeEffect !== null &&
    (context.abilityInstanceId !== undefined
      ? activeEffect.abilityInstanceId === undefined ||
        activeEffect.abilityInstanceId === context.abilityInstanceId
      : activeEffect.abilityInstanceId === undefined);
  if (
    activeEffect &&
    activeEffect.abilityId === context.abilityId &&
    activeEffect.sourceCardId === context.sourceCardId &&
    activeEffectMatchesAbilityInstance &&
    (context.onEnterInvocation === undefined ||
      activeEffect.id === (context.pendingAbilityId ?? before.activeEffect?.id)) &&
    ((sourceLifecycleId !== undefined && activeEffect.sourceLifecycleId === undefined) ||
      (context.grantingMemberBelowCardId !== undefined &&
        activeEffect.metadata?.grantingMemberBelowCardId === undefined) ||
      (context.abilityInstanceId !== undefined && activeEffect.abilityInstanceId === undefined) ||
      (context.onEnterInvocation !== undefined && activeEffect.onEnterInvocation === undefined))
  ) {
    activeEffect = {
      ...activeEffect,
      ...(sourceLifecycleId ? { sourceLifecycleId } : {}),
      ...(context.onEnterInvocation ? { onEnterInvocation: context.onEnterInvocation } : {}),
      ...(context.abilityInstanceId ? { abilityInstanceId: context.abilityInstanceId } : {}),
      ...(context.grantingMemberBelowCardId
        ? {
            metadata: {
              ...activeEffect.metadata,
              grantingMemberBelowCardId: context.grantingMemberBelowCardId,
            },
          }
        : {}),
    };
  }

  const historyStartIndex = Math.min(before.actionHistory.length, after.actionHistory.length);
  let historyChanged = false;
  let currentUsePatched = false;
  const actionHistory = after.actionHistory.map((action, index) => {
    if (index < historyStartIndex || currentUsePatched) {
      return action;
    }
    const patched = patchAbilityUseAction(action, context, sourceLifecycleId);
    currentUsePatched = patched.matched;
    historyChanged ||= patched.action !== action;
    return patched.action;
  });

  return activeEffect !== after.activeEffect || historyChanged
    ? {
        ...after,
        activeEffect,
        actionHistory,
      }
    : after;
}
