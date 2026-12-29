import { continueAfterLiveSong } from '../../runtime/live-song.js';
import {
  getCardActiveEffect,
  getCardById,
  getPlayerById,
  type GameState,
} from '../../../../domain/entities/game.js';
import { addHeartLiveModifierForTargetMember } from '../../../../domain/rules/live-modifiers.js';
import { HeartColor, SlotPosition } from '../../../../shared/types/enums.js';
import {
  assignCardsToRequiredNames,
  cardNameMatchesAnyAlias,
} from '../../../../shared/utils/card-identity.js';
import {
  PL_BP9_019_LIVE_START_SIDE_PAIR_GAIN_HEART_ABILITY_ID as START,
  PL_BP9_019_LIVE_SUCCESS_MOVE_TO_CENTER_ABILITY_ID as SUCCESS,
} from '../../ability-ids.js';
import { getStageMemberLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import {
  moveMemberBetweenSlotsAndEnqueueTriggers,
  type EnqueueTriggeredCardEffectsForMemberSlotMoved,
} from '../../runtime/member-slot-moved-triggers.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  completeCardEffect,
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

const MOVE = 'PL_BP9_019_MOVE_CENTER';
const names = ['西木野真姫', '矢澤にこ'];
function sides(game: GameState, playerId: string) {
  const slots = getPlayerById(game, playerId)?.memberSlots.slots;
  return [slots?.[SlotPosition.LEFT], slots?.[SlotPosition.RIGHT]].filter((id): id is string => {
    const card = id && getCardById(game, id);
    return !!card && card.ownerId === playerId && cardNameMatchesAnyAlias(card.data, names);
  });
}
function pair(game: GameState, playerId: string) {
  const ids = sides(game, playerId);
  return assignCardsToRequiredNames(ids, names, (id) => getCardById(game, id)?.data).length === 2
    ? ids
    : [];
}

export function registerPlBp9019MagneticTodayWorkflowHandlers(deps: {
  enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForMemberSlotMoved;
}): void {
  registerManualConfirmablePendingAbilityStarterHandler(
    START,
    (game, ability, options, context) => {
      const playerId = ability.controllerId;
      const targets = pair(game, playerId);
      const hearts = [{ color: HeartColor.PINK, count: 1 }];
      let state = game;
      for (const targetMemberCardId of targets) {
        state =
          addHeartLiveModifierForTargetMember(state, {
            playerId,
            sourceCardId: ability.sourceCardId,
            abilityId: START,
            targetMemberCardId,
            hearts,
          })?.gameState ?? state;
      }
      return continueAfterLiveSong(
        game,
        completeCardEffect(state, ability, 'SIDE_PAIR_HEART', {
          targetMemberCardIds: targets,
          hearts: targets.length ? hearts : [],
        }),
        ability,
        targets.length === 2 ? { kind: 'polarity', subjects: targets } : null,
        options.orderedResolution === true,
        context.continuePendingCardEffects
      );
    },
    (game, ability) => ({
      effectText:
        getAbilityEffectText(START) +
        (pair(game, ability.controllerId).length
          ? '（两侧成员各获得[桃ハート]。）'
          : '（两侧未满足姓名条件，不获得HEART。）'),
    })
  );
  registerPendingAbilityStarterHandler(SUCCESS, (game, ability, options, context) => {
    const playerId = ability.controllerId;
    const ids = sides(game, playerId);
    const orderedResolution = options.orderedResolution === true;
    const effectText = getAbilityEffectText(SUCCESS);
    if (!ids.length)
      return (
        maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
          effectText: effectText + '（两侧没有可移动的成员。）',
        }) ??
        context.continuePendingCardEffects(
          completeCardEffect(game, ability, 'NO_TARGET'),
          orderedResolution
        )
      );
    return startPendingActiveEffect(game, {
      ability,
      playerId,
      activeEffect: {
        id: ability.id,
        abilityId: SUCCESS,
        sourceCardId: ability.sourceCardId,
        controllerId: playerId,
        awaitingPlayerId: playerId,
        effectText,
        stepId: MOVE,
        stepText: '请选择1名侧区成员移动至中央区域。',
        selectableCardIds: ids,
        selectableCardVisibility: 'PUBLIC',
        selectionLabel: '选择要移动至中央区域的成员',
        confirmSelectionLabel: '站位变换',
        canSkipSelection: false,
        metadata: {
          orderedResolution,
          lifecycles: Object.fromEntries(
            ids.map((id) => [id, getStageMemberLifecycleId(game, id)])
          ),
        },
      },
      actionPayload: { sourceCardId: ability.sourceCardId, step: MOVE },
    });
  });
  registerActiveEffectStepHandler(
    SUCCESS,
    MOVE,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const id = input.selectedCardId;
      if (!id || !effect.selectableCardIds?.includes(id)) return game;
      const playerId = effect.controllerId;
      const lifecycles = effect.metadata?.lifecycles as Record<string, string>;
      const move =
        sides(game, playerId).includes(id) && lifecycles[id] === getStageMemberLifecycleId(game, id)
          ? moveMemberBetweenSlotsAndEnqueueTriggers(
              game,
              playerId,
              id,
              SlotPosition.CENTER,
              deps.enqueueTriggeredCardEffects,
              {
                cause: {
                  kind: 'CARD_EFFECT',
                  playerId,
                  sourceCardId: effect.sourceCardId,
                  abilityId: SUCCESS,
                  pendingAbilityId: effect.id,
                },
              }
            )
          : null;
      return continueAfterLiveSong(
        game,
        completeCardEffect(
          move?.gameState ?? game,
          effect,
          move ? 'MOVE_TO_CENTER' : 'STALE_TARGET_NO_OP',
          move
            ? {
                movedCardId: id,
                fromSlot: move.fromSlot,
                toSlot: move.toSlot,
                swappedCardId: move.swappedCardId,
              }
            : {}
        ),
        effect,
        move
          ? {
              kind: 'attraction',
              from: move.fromSlot,
              subjects: move.swappedCardId ? [id, move.swappedCardId] : [id],
            }
          : null,
        effect.metadata?.orderedResolution === true,
        context.continuePendingCardEffects
      );
    },
    queryCardSelection
  );
}
