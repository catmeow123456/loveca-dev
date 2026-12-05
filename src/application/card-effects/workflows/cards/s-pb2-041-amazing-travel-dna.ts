import { isMemberCardData } from '../../../../domain/entities/card.js';
import {
  addAction,
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { addLiveModifier } from '../../../../domain/rules/live-modifiers.js';
import { HeartColor } from '../../../../shared/types/enums.js';
import { costLte, unitAliasIs } from '../../../effects/card-selectors.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import { hasWaitingRoomSelectionReenteredAfter } from '../../../effects/waiting-room-selection-lifecycle.js';
import { S_PB2_041_LIVE_START_BOTTOM_AZALEA_MEMBER_REDUCE_GREEN_REQUIREMENT_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import {
  startPendingActiveEffect,
  finishSkippedActiveEffect,
} from '../../runtime/active-effect.js';
import { wasRestoredAfterPublicCardSelectionConfirmation } from '../../runtime/public-card-selection-confirmation.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { isCurrentLiveCardAbilitySource } from '../../runtime/source-live.js';
import {
  registerPendingAbilityStarterHandler,
  type PendingAbilityStarterOptions,
} from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { moveWaitingRoomCardsToDeckBottomAndEnqueueTriggers } from '../../runtime/waiting-room-main-deck-triggers.js';
import {
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
} from '../../runtime/workflow-helpers.js';

const SELECT_MEMBER = 'S_PB2_041_SELECT_AZALEA_MEMBER_TO_DECK_BOTTOM';
const azalea = unitAliasIs('AZALEA');
const costAtMostTwenty = costLte(20);
type Continue = (game: GameState, orderedResolution: boolean) => GameState;

export function registerSPb2041AmazingTravelDnaWorkflowHandlers(): void {
  registerPendingAbilityStarterHandler(ABILITY, (game, ability, options, context) =>
    start(game, ability, options, context.continuePendingCardEffects)
  );
  registerActiveEffectStepHandler(
    ABILITY,
    SELECT_MEMBER,
    (game, input, context) =>
      finish(game, input.selectedCardId ?? null, context.continuePendingCardEffects),
    queryCardSelection
  );
}

function hasOnlyAzaleaOnStage(game: GameState, playerId: string): boolean {
  const stage = getStageMemberCardIdsMatching(game, playerId, () => true);
  return (
    stage.length > 0 &&
    stage.every((id) => {
      const card = getCardById(game, id);
      return card !== null && azalea(card);
    })
  );
}

function getCandidates(game: GameState, playerId: string): readonly string[] {
  return (
    getPlayerById(game, playerId)?.waitingRoom.cardIds.filter((id) => {
      const card = getCardById(game, id);
      return card?.ownerId === playerId && azalea(card) && costAtMostTwenty(card);
    }) ?? []
  );
}

function start(
  game: GameState,
  ability: PendingAbilityState,
  options: PendingAbilityStarterOptions,
  continuation: Continue
): GameState {
  const onlyAzalea = hasOnlyAzaleaOnStage(game, ability.controllerId);
  const candidates = onlyAzalea ? getCandidates(game, ability.controllerId) : [];
  const orderedResolution = options.orderedResolution === true;
  const effectText = getAbilityEffectText(ABILITY);
  if (candidates.length === 0) {
    const stepText = onlyAzalea
      ? '自己舞台上的成员仅为『AZALEA』。休息室没有符合条件的成员卡，必要HEART不变。'
      : '自己舞台上的成员未满足仅为『AZALEA』的条件，必要HEART不变。';
    return (
      maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
        effectText: `${effectText}\n${stepText}`,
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
            step: onlyAzalea ? 'NO_AZALEA_MEMBER_IN_WAITING_ROOM' : 'STAGE_NOT_AZALEA_ONLY',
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
      stepId: SELECT_MEMBER,
      stepText: '可以从自己的休息室选择1张费用小于等于20的『AZALEA』成员卡放置于卡组底。',
      selectableCardIds: candidates,
      selectableCardMode: 'SINGLE',
      selectableCardVisibility: 'PUBLIC',
      selectionLabel: '选择要放置于卡组底的成员卡',
      confirmSelectionLabel: '放置于卡组底',
      canSkipSelection: true,
      skipSelectionLabel: '不放置',
      metadata: {
        orderedResolution,
        waitingSelectionSequence: game.eventLog.at(-1)?.sequence ?? 0,
        publicCardSelectionConfirmation: {
          source: 'WAITING_ROOM',
          destination: 'MAIN_DECK_BOTTOM',
          sourcePlayerId: ability.controllerId,
        },
      },
    },
    actionPayload: { sourceCardId: ability.sourceCardId, step: SELECT_MEMBER },
  });
}

function finish(game: GameState, selectedCardId: string | null, continuation: Continue): GameState {
  const effect = getCardActiveEffect(game);
  if (effect?.stepId !== SELECT_MEMBER) return game;
  if (selectedCardId === null) return finishSkippedActiveEffect(game, continuation);

  const selected = getCardById(game, selectedCardId);
  if (
    !selected ||
    !isMemberCardData(selected.data) ||
    !hasOnlyAzaleaOnStage(game, effect.controllerId) ||
    !effect.selectableCardIds?.includes(selectedCardId) ||
    !getCandidates(game, effect.controllerId).includes(selectedCardId) ||
    hasWaitingRoomSelectionReenteredAfter(
      game,
      [selectedCardId],
      effect.metadata?.waitingSelectionSequence
    )
  ) {
    return wasRestoredAfterPublicCardSelectionConfirmation(effect)
      ? finishSkippedActiveEffect(game, continuation, { step: 'NO_VALID_AZALEA_MEMBER_SELECTION' })
      : game;
  }

  const moved = moveWaitingRoomCardsToDeckBottomAndEnqueueTriggers(
    game,
    effect.controllerId,
    [selectedCardId],
    {
      candidateCardIds: effect.selectableCardIds,
      minCount: 1,
      maxCount: 1,
      cause: {
        kind: 'CARD_EFFECT',
        playerId: effect.controllerId,
        sourceCardId: effect.sourceCardId,
        abilityId: ABILITY,
        pendingAbilityId: effect.id,
      },
    }
  );
  if (!moved) return game;

  const greenHeartCount = selected.data.hearts.reduce(
    (count, heart) => count + (heart.color === HeartColor.GREEN ? heart.count : 0),
    0
  );
  const reduceBy = isCurrentLiveCardAbilitySource(moved.gameState, effect) ? greenHeartCount : 0;
  const state =
    reduceBy > 0
      ? addLiveModifier(moved.gameState, {
          kind: 'REQUIREMENT',
          liveCardId: effect.sourceCardId,
          modifiers: [{ color: HeartColor.GREEN, countDelta: -reduceBy }],
          sourceCardId: effect.sourceCardId,
          abilityId: ABILITY,
        })
      : moved.gameState;
  return continuation(
    addAction({ ...state, activeEffect: null }, 'RESOLVE_ABILITY', effect.controllerId, {
      pendingAbilityId: effect.id,
      abilityId: ABILITY,
      sourceCardId: effect.sourceCardId,
      step: 'BOTTOM_AZALEA_MEMBER_REDUCE_GREEN_REQUIREMENT',
      movedCardId: selectedCardId,
      greenReduction: reduceBy,
    }),
    effect.metadata?.orderedResolution === true
  );
}
