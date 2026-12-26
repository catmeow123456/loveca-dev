import {
  addAction,
  getCardById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { addLiveModifier } from '../../../../domain/rules/live-modifiers.js';
import { HeartColor } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { PL_BP8_023_LIVE_START_LOW_COST_NO_BLADE_HEART_GAIN_ORANGE_ABILITY_ID } from '../../ability-ids.js';
import { registerManualConfirmablePendingAbilityStarterHandler } from '../../runtime/workflow-helpers.js';

const ABILITY_ID = PL_BP8_023_LIVE_START_LOW_COST_NO_BLADE_HEART_GAIN_ORANGE_ABILITY_ID;

export function registerPlBp8023SnowHalationWorkflowHandlers(): void {
  registerManualConfirmablePendingAbilityStarterHandler(
    ABILITY_ID,
    (game, ability, options, runtime) => {
      const source = getCardById(game, ability.sourceCardId);
      // This creates a player rule until LIVE end, rather than a self-reward.
      // An already triggered ability does not need its source to remain in play.
      const applied =
        source?.ownerId === ability.controllerId &&
        cardCodeMatchesBase(source.data.cardCode, 'PL!-bp8-023');
      let state: GameState = {
        ...game,
        pendingAbilities: game.pendingAbilities.filter((pending) => pending.id !== ability.id),
      };
      if (applied) {
        state = addLiveModifier(state, {
          kind: 'CHEER_CARD_BLADE_HEART_GRANT',
          playerId: ability.controllerId,
          maxMemberCost: 4,
          heartColor: HeartColor.ORANGE,
          sourceCardId: ability.sourceCardId,
          abilityId: ability.abilityId,
        });
      }
      return runtime.continuePendingCardEffects(
        addAction(state, 'RESOLVE_ABILITY', ability.controllerId, {
          pendingAbilityId: ability.id,
          abilityId: ability.abilityId,
          sourceCardId: ability.sourceCardId,
          step: 'LOW_COST_NO_BLADE_HEART_CHEER_GAIN_ORANGE',
          applied,
        }),
        options.orderedResolution === true
      );
    }
  );
}

/** Only pauses continuation after a real score increase; ACK never reapplies the ability. */
export function presentSnowHalationScore(
  game: GameState,
  ability: PendingAbilityState,
  scoreBonus: number,
  ordered: boolean,
  resume: (state: GameState, ordered: boolean) => GameState
): GameState {
  // Let the normal runner score each copy. Only consecutive, confirmed copies in the
  // same ordered batch may share a window. Never infer a second award from the hand.
  const batch = ability.metadata?.orderedResolutionBatchId;
  const grouped =
    ordered &&
    typeof batch === 'string' &&
    game.pendingAbilities.length > 0 &&
    game.pendingAbilities.every(
      (next) =>
        next.controllerId === ability.controllerId &&
        next.abilityId === ability.abilityId &&
        next.metadata?.orderedResolutionBatchId === batch
    );
  const state = grouped ? resume(game, true) : game;
  const runtime = state.entranceRuntime;
  if (!runtime || state.isEnded) return state;
  const wait = runtime.pending;
  if (wait) {
    if (
      wait.snowHalationSuccess?.scoreBonus !== scoreBonus ||
      wait.cardIds.includes(ability.sourceCardId)
    )
      return state;
    return {
      ...state,
      entranceRuntime: {
        ...runtime,
        pending: { ...wait, cardIds: [ability.sourceCardId, ...wait.cardIds] },
      },
    };
  }
  // This LIVE's self-score modifiers survive intervening effects and are cleared
  // at settlement. An unconfirmed copy or a different player's song cannot count.
  const afterglow =
    !ordered &&
    game.liveResolution.liveModifiers.some(
      (m) =>
        m.kind === 'SCORE' &&
        m.playerId === ability.controllerId &&
        m.abilityId === ability.abilityId &&
        m.countDelta > 0 &&
        m.liveCardId !== undefined &&
        m.liveCardId === m.sourceCardId &&
        m.sourceCardId !== ability.sourceCardId
    );
  const generation = runtime.generation + 1;
  return {
    ...state,
    entranceRuntime: {
      ...runtime,
      generation,
      seenSequence: state.eventSequence,
      ...(grouped ? {} : { resumePendingEffects: ordered }),
      pending: {
        id: `snow-halation:${game.gameId}:${game.actionSequence}:${generation}`,
        cardIds: [ability.sourceCardId],
        waitingPlayerIds: game.players.map((player) => player.id),
        deadlineAt: 0,
        snowHalationSuccess: afterglow ? { scoreBonus, afterglow: true } : { scoreBonus },
      },
    },
  };
}
