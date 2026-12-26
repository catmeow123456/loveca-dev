import { isMemberCardData } from '../../../../domain/entities/card.js';
import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getOpponent,
  getPlayerById,
  type ActiveEffectState,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { CardType } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { typeIs } from '../../../effects/card-selectors.js';
import { memberOriginalHeartLte } from '../../../effects/stage-targets.js';
import {
  PL_BP9_018_LIVE_START_DISCARD_WAIT_OPPONENT_ORIGINAL_HEART_TWO_ABILITY_ID as START,
  PL_BP9_018_ON_ENTER_DISCARD_WAIT_OPPONENT_ORIGINAL_HEART_TWO_ABILITY_ID as ENTER,
} from '../../ability-ids.js';
import {
  createOptionalDiscardHandToWaitingRoomActiveEffect,
  finishSkippedActiveEffect,
  startPendingActiveEffect,
} from '../../runtime/active-effect.js';
import {
  discardOneHandCardToWaitingRoomAndEnqueueTriggers,
  type EnqueueTriggeredCardEffectsForEnterWaitingRoom,
} from '../../runtime/enter-waiting-room-triggers.js';
import { isDirectOrGrantedTriggeredAbilitySource } from '../../runtime/granted-member-below-abilities.js';
import type { EnqueueTriggeredCardEffectsForMemberStateChanged } from '../../runtime/member-state-changed-triggers.js';
import {
  getAbilityTemplateCardCode,
  isAbilityActivationCostWaived,
} from '../../runtime/on-enter-ability-invocation.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
  recordPayCostAction,
} from '../../runtime/workflow-helpers.js';
import {
  createOpponentWaitTargetSelection,
  finishOpponentWaitTargetWorkflow,
  type OpponentWaitTargetWorkflowConfig,
} from '../shared/opponent-wait-target.js';

const DISCARD = 'PL_BP9_018_DISCARD_ONE';
const SOURCE = 'PL!-bp9-018';
type Context = PendingAbilityState | ActiveEffectState;
type Continue = (game: GameState, orderedResolution: boolean) => GameState;

function isSource(game: GameState, source: Context): boolean {
  if (source.abilityId === ENTER && source.onEnterInvocation) {
    const host = getCardById(game, source.sourceCardId);
    return (
      host?.ownerId === source.controllerId &&
      isMemberCardData(host.data) &&
      cardCodeMatchesBase(getAbilityTemplateCardCode(game, source), SOURCE)
    );
  }
  return isDirectOrGrantedTriggeredAbilitySource(game, source, [SOURCE]);
}

export function registerPlBp9018NicoWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom &
    EnqueueTriggeredCardEffectsForMemberStateChanged;
}): void {
  for (const abilityId of [ENTER, START]) {
    const target: OpponentWaitTargetWorkflowConfig = {
      abilityId,
      effectTextAbilityId: abilityId,
      stepId: 'PL_BP9_018_SELECT_OPPONENT_MEMBER',
      stepText: '请选择对方舞台上1名原本持有的HEART数量小于等于2的成员变为待机状态。',
      selectionLabel: '选择要变为待机状态的成员',
      selector: typeIs(CardType.MEMBER),
      statePredicate: memberOriginalHeartLte(2),
      startActionStep: 'SELECT_OPPONENT_MEMBER',
      trackTargetLifecycle: true,
      consumeStaleSelectionAsNoOp: true,
    };
    registerPendingAbilityStarterHandler(abilityId, (game, ability, options, context) => {
      const ordered = options.orderedResolution === true;
      const next = context.continuePendingCardEffects;
      if (!isSource(game, ability)) return finish(game, ability, 'SOURCE_INVALID', ordered, next);
      if (abilityId === ENTER && isAbilityActivationCostWaived(ability))
        return selectTarget(game, ability, target, ordered, next);
      const hand = getPlayerById(game, ability.controllerId)?.hand.cardIds ?? [];
      const effectText = getAbilityEffectText(abilityId);
      if (!hand.length) {
        return (
          maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
            effectText: effectText + '（当前没有手牌，无法支付费用，确认后不处理。）',
          }) ?? finish(game, ability, 'NO_HAND_TO_DISCARD', ordered, next)
        );
      }
      return startPendingActiveEffect(game, {
        ability,
        playerId: ability.controllerId,
        activeEffect: createOptionalDiscardHandToWaitingRoomActiveEffect({
          ability,
          playerId: ability.controllerId,
          effectText,
          stepId: DISCARD,
          selectableCardIds: hand,
          orderedResolution: ordered,
        }),
        actionPayload: { sourceCardId: ability.sourceCardId, step: 'SELECT_DISCARD_COST' },
      });
    });
    registerActiveEffectStepHandler(
      abilityId,
      DISCARD,
      (game, input, context) => {
        const effect = getCardActiveEffect(game)!;
        const next = context.continuePendingCardEffects;
        const selected = input.selectedCardId;
        if (selected == null)
          return finishSkippedActiveEffect(game, next, { step: 'DECLINE_DISCARD_COST' });
        if (!isSource(game, effect) || !effect.selectableCardIds?.includes(selected)) return game;
        const payment = discardOneHandCardToWaitingRoomAndEnqueueTriggers(
          game,
          effect.controllerId,
          selected,
          { candidateCardIds: effect.selectableCardIds },
          deps.enqueueTriggeredCardEffects
        );
        if (!payment) return finishSkippedActiveEffect(game, next, { step: 'STALE_DISCARD_COST' });
        const paid = recordPayCostAction(payment.gameState, effect.controllerId, {
          abilityId,
          pendingAbilityId: effect.id,
          sourceCardId: effect.sourceCardId,
          sourceLifecycleId: effect.sourceLifecycleId,
          abilityInstanceId: effect.abilityInstanceId,
          discardedCardIds: payment.discardedCardIds,
          enterWaitingRoomEventId: payment.enterWaitingRoomEvent?.eventId,
        });
        return selectTarget(
          paid,
          effect,
          target,
          effect.metadata?.orderedResolution === true,
          next
        );
      },
      queryCardSelection
    );
    registerActiveEffectStepHandler(
      abilityId,
      target.stepId,
      (game, input, context) => {
        const effect = getCardActiveEffect(game)!;
        if (!isSource(game, effect)) return game;
        return finishOpponentWaitTargetWorkflow(
          game,
          input.selectedCardId ?? null,
          target,
          context.continuePendingCardEffects,
          deps.enqueueTriggeredCardEffects
        );
      },
      queryCardSelection
    );
  }
}

function selectTarget(
  game: GameState,
  source: Context,
  config: OpponentWaitTargetWorkflowConfig,
  ordered: boolean,
  next: Continue
): GameState {
  const opponent = getOpponent(game, source.controllerId);
  const selection =
    opponent && createOpponentWaitTargetSelection(game, source, opponent.id, config, ordered);
  if (!opponent || !selection?.activeEffect)
    return finish(game, source, 'NO_OPPONENT_TARGET', ordered, next);
  return startPendingActiveEffect(game, {
    ability: source,
    playerId: source.controllerId,
    activeEffect: selection.activeEffect,
    actionPayload: {
      sourceCardId: source.sourceCardId,
      step: config.startActionStep,
      targetPlayerId: opponent.id,
      selectableCardIds: selection.selectableCardIds,
    },
  });
}

function finish(
  game: GameState,
  source: Context,
  step: string,
  ordered: boolean,
  next: Continue
): GameState {
  return next(
    addAction(
      {
        ...game,
        activeEffect: null,
        pendingAbilities: game.pendingAbilities.filter((pending) => pending.id !== source.id),
      },
      'RESOLVE_ABILITY',
      source.controllerId,
      {
        abilityId: source.abilityId,
        pendingAbilityId: source.id,
        sourceCardId: source.sourceCardId,
        step,
      }
    ),
    ordered
  );
}
