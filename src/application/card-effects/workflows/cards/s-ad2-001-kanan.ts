import { isMemberCardData } from '../../../../domain/entities/card.js';
import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { HeartColor } from '../../../../shared/types/enums.js';
import { groupAliasIs } from '../../../effects/card-selectors.js';
import { REDUCE_NEXT_HAND_MEMBER_PLAY_COST } from '../../../effects/play-member-cost.js';
import { getStageMemberEntryAtTriggerThisTurn } from '../../../effects/relay-entry-provenance.js';
import { parseRelayReplacements } from '../../../effects/relay-replacements.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import {
  S_AD2_001_LIVE_START_DISCARD_OTHER_MEMBERS_GAIN_HEART_ABILITY_ID as LIVE_START,
  S_AD2_001_ON_ENTER_NEXT_HAND_MEMBER_COST_REDUCTION_ABILITY_ID as ON_ENTER,
} from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import {
  createOptionalDiscardHandToWaitingRoomActiveEffect,
  finishSkippedActiveEffect,
  startPendingActiveEffect,
} from '../../runtime/active-effect.js';
import {
  discardOneHandCardToWaitingRoomAndEnqueueTriggers,
  type EnqueueTriggeredCardEffectsForEnterWaitingRoom,
} from '../../runtime/enter-waiting-room-triggers.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  recordPayCostAction,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';
import {
  registerStageMembersHeartChoice,
  startStageMembersHeartChoice,
  type StageMembersHeartChoice,
} from '../shared/choose-heart-for-stage-members.js';

const DISCARD_STEP = 'S_AD2_001_SELECT_DISCARD';
const isAqours = groupAliasIs('Aqours');
const HEART_CHOICE: StageMembersHeartChoice = {
  abilityId: LIVE_START,
  stepId: 'S_AD2_001_SELECT_HEART',
  resultStep: 'CHOOSE_HEART_APPLY_OTHER_STAGE_MEMBERS',
  recipients: '自己舞台上的其他所有成员各',
  options: [
    { id: HeartColor.GREEN, label: '[緑ハート]' },
    { id: HeartColor.BLUE, label: '[青ハート]' },
  ],
  getTargetMemberIds: (game, effect) =>
    getStageMemberCardIdsMatching(
      game,
      effect.controllerId,
      (card) =>
        card.ownerId === effect.controllerId &&
        (card.instanceId !== effect.sourceCardId ||
          !isCurrentStageMemberAbilitySource(game, effect))
    ),
};

function qualifyingReplacement(game: GameState, ability: PendingAbilityState) {
  // Re-using an ON_ENTER ability does not repeat its source's earlier relay.
  if (ability.onEnterInvocation) return undefined;
  return parseRelayReplacements(ability.metadata?.relayReplacements).find(
    ({ cardId, effectiveCost }) => {
      const card = getCardById(game, cardId);
      return (
        effectiveCost >= 13 &&
        card?.ownerId === ability.controllerId &&
        isMemberCardData(card.data) &&
        isAqours(card)
      );
    }
  );
}

function finishPending(
  game: GameState,
  ability: PendingAbilityState,
  payload: Record<string, unknown>
): GameState {
  return addAction(
    { ...game, pendingAbilities: game.pendingAbilities.filter((item) => item.id !== ability.id) },
    'RESOLVE_ABILITY',
    ability.controllerId,
    {
      abilityId: ability.abilityId,
      pendingAbilityId: ability.id,
      sourceCardId: ability.sourceCardId,
      ...payload,
    }
  );
}

export function registerSAd2001KananWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForEnterWaitingRoom;
}): void {
  registerManualConfirmablePendingAbilityStarterHandler(
    ON_ENTER,
    (game, ability, options, context) => {
      const replacement = qualifyingReplacement(game, ability);
      const resolved = finishPending(game, ability, {
        step: replacement ? REDUCE_NEXT_HAND_MEMBER_PLAY_COST : 'NO_QUALIFYING_RELAY',
        turnCount: game.turnCount,
        amount: replacement ? 2 : 0,
        replacement,
      });
      return context.continuePendingCardEffects(resolved, options.orderedResolution === true);
    },
    (game, ability) => ({
      effectText: `${getAbilityEffectText(ON_ENTER)}\n${
        qualifyingReplacement(game, ability)
          ? '满足换手条件，本回合下次从手牌打出成员卡的费用减少2。'
          : '未满足换手条件，费用不变。'
      }`,
    })
  );

  registerPendingAbilityStarterHandler(LIVE_START, (game, ability, options, context) => {
    const player = getPlayerById(game, ability.controllerId);
    const orderedResolution = options.orderedResolution === true;
    if (!player?.hand.cardIds.length) {
      return context.continuePendingCardEffects(
        finishPending(game, ability, { step: 'NO_HAND' }),
        orderedResolution
      );
    }
    return startPendingActiveEffect(game, {
      ability,
      playerId: player.id,
      activeEffect: {
        ...createOptionalDiscardHandToWaitingRoomActiveEffect({
          ability,
          playerId: player.id,
          effectText: getAbilityEffectText(LIVE_START),
          stepId: DISCARD_STEP,
          selectableCardIds: player.hand.cardIds,
          orderedResolution,
          confirmSelectionLabel: '支付费用',
          skipSelectionLabel: '不发动',
          metadata: { liveStartEventId: ability.eventIds[0] },
        }),
        sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
      },
      actionPayload: { step: 'START_SELECT_DISCARD_FOR_HEART', sourceCardId: ability.sourceCardId },
    });
  });

  registerActiveEffectStepHandler(
    LIVE_START,
    DISCARD_STEP,
    (game, input, context) => {
      const effect = getCardActiveEffect(game);
      if (!effect?.selectableCardIds) return game;
      if (!input.selectedCardId)
        return finishSkippedActiveEffect(game, context.continuePendingCardEffects);
      const discard = discardOneHandCardToWaitingRoomAndEnqueueTriggers(
        game,
        effect.controllerId,
        input.selectedCardId,
        { candidateCardIds: effect.selectableCardIds },
        deps.enqueueTriggeredCardEffects
      );
      if (!discard) return game;
      const paid = recordPayCostAction(discard.gameState, effect.controllerId, {
        pendingAbilityId: effect.id,
        abilityId: effect.abilityId,
        sourceCardId: effect.sourceCardId,
        discardedHandCardIds: discard.discardedCardIds,
      });
      // Only the object at LIVE start can satisfy the entry condition. A later
      // re-entry is a different stage member, even with the same physical card ID.
      const liveStartEventId = effect.metadata?.liveStartEventId;
      const sourceEntry = getStageMemberEntryAtTriggerThisTurn(
        paid,
        effect.sourceCardId,
        effect.controllerId,
        typeof liveStartEventId === 'string' ? [liveStartEventId] : undefined
      );
      if (!sourceEntry) {
        return finishSkippedActiveEffect(paid, context.continuePendingCardEffects, {
          step: 'DISCARD_SOURCE_NOT_ENTERED_THIS_TURN',
        });
      }
      return startStageMembersHeartChoice(paid, effect, input.selectedCardId, HEART_CHOICE);
    },
    queryCardSelection
  );
  registerStageMembersHeartChoice(HEART_CHOICE);
}
