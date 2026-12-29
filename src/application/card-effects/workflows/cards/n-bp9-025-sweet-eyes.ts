import { isMemberCardData } from '../../../../domain/entities/card.js';
import {
  getCardActiveEffect,
  type GameState,
  type ActiveEffectState,
} from '../../../../domain/entities/game.js';
import { getMemberEffectiveHeartIcons } from '../../../../domain/rules/live-modifiers.js';
import { BladeHeartEffect, HeartColor } from '../../../../shared/types/enums.js';
import { groupAliasIs } from '../../../effects/card-selectors.js';
import {
  selectCurrentLiveRevealedCheerCardsWithEffectiveBladeHearts,
  selectRevealedCheerCardIds,
} from '../../../effects/cheer-selection.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import { N_BP9_025_LIVE_SUCCESS_MATCHING_CHEER_TO_HAND_ABILITY_ID as ID } from '../../ability-ids.js';
import { getStageMemberLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import { readExclusiveCardSelectionInput } from '../../runtime/grouped-selection.js';
import { moveRevealedCheerCardsAndEnqueueTriggers } from '../../runtime/revealed-cheer-movement-triggers.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  completeCardEffect,
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
} from '../../runtime/workflow-helpers.js';

const MEMBER = 'N_BP9_025_SELECT_NIJIGASAKI_MEMBER';
const CHEER = 'N_BP9_025_SELECT_MATCHING_CHEER';
const niji = groupAliasIs('虹ヶ咲');

function eligible(game: GameState, effect: ActiveEffectState, memberId: string) {
  const playerId = effect.controllerId;
  const lifecycles = effect.metadata?.targetLifecycles as Record<string, string>;
  if (
    !getStageMemberCardIdsMatching(game, playerId, niji).includes(memberId) ||
    lifecycles[memberId] !== getStageMemberLifecycleId(game, memberId)
  )
    return { ids: [], limit: 0 };
  const colors = new Set(
    getMemberEffectiveHeartIcons(game, playerId, memberId)
      .filter((h) => h.count > 0)
      .map((h) => h.color)
  );
  // All revealed cards count for orange, including a LIVE or a card already moved.
  // A physical member can only be taken once, while still revealed in resolution.
  const matching = new Set<string>();
  let limit = 1;
  for (const {
    cardId,
    card,
    effectiveBladeHearts,
  } of selectCurrentLiveRevealedCheerCardsWithEffectiveBladeHearts(game, playerId)) {
    for (const heart of effectiveBladeHearts) {
      if (heart.effect !== BladeHeartEffect.HEART || !heart.heartColor) continue;
      if (heart.heartColor === HeartColor.ORANGE) limit = 2;
      if (isMemberCardData(card.data) && colors.has(heart.heartColor)) matching.add(cardId);
    }
  }
  return {
    ids: selectRevealedCheerCardIds(game, playerId, (card) => matching.has(card.instanceId)),
    limit,
  };
}

export function registerNBp9025SweetEyesWorkflowHandlers(): void {
  registerPendingAbilityStarterHandler(ID, (game, ability, options, context) => {
    const orderedResolution = options.orderedResolution === true;
    const ids = getStageMemberCardIdsMatching(game, ability.controllerId, niji);
    if (!ids.length) {
      const confirmation = maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
        stepText: '自己的舞台没有『虹咲』成员，无法选择成员。',
      });
      return (
        confirmation ??
        context.continuePendingCardEffects(
          completeCardEffect(game, ability, 'NO_NIJIGASAKI_MEMBER'),
          orderedResolution
        )
      );
    }
    return startPendingActiveEffect(game, {
      ability,
      playerId: ability.controllerId,
      activeEffect: {
        id: ability.id,
        abilityId: ID,
        controllerId: ability.controllerId,
        sourceCardId: ability.sourceCardId,
        effectText: getAbilityEffectText(ID),
        awaitingPlayerId: ability.controllerId,
        stepId: MEMBER,
        stepText: '请选择自己舞台上1名『虹咲』成员，按其持有的HEART颜色选择声援卡。',
        selectableCardIds: ids,
        selectableCardVisibility: 'PUBLIC',
        selectableCardMode: 'SINGLE',
        selectionLabel: '选择『虹咲』成员',
        confirmSelectionLabel: '确定成员',
        canSkipSelection: false,
        metadata: {
          orderedResolution,
          targetLifecycles: Object.fromEntries(
            ids.map((id) => [id, getStageMemberLifecycleId(game, id)])
          ),
        },
      },
      actionPayload: { step: MEMBER, sourceCardId: ability.sourceCardId, selectableCardIds: ids },
    });
  });
  registerActiveEffectStepHandler(
    ID,
    MEMBER,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const memberId = input.selectedCardId;
      if (!memberId || !effect.selectableCardIds?.includes(memberId)) return game;
      const { ids, limit } = eligible(game, effect, memberId);
      if (!ids.length)
        return context.continuePendingCardEffects(
          completeCardEffect(
            game,
            effect,
            limit ? 'NO_MATCHING_CHEER_MEMBER' : 'STALE_STAGE_MEMBER',
            { targetMemberCardId: memberId }
          ),
          effect.metadata?.orderedResolution === true
        );
      const max = Math.min(limit, ids.length);
      return startPendingActiveEffect(game, {
        ability: effect,
        playerId: effect.controllerId,
        activeEffect: {
          ...effect,
          stepId: CHEER,
          stepText: '请从声援公开卡中选择至多' + max + '张持有同色BLADE HEART的成员卡加入手牌。',
          selectableCardIds: ids,
          selectableCardMode: 'ORDERED_MULTI',
          minSelectableCards: 0,
          maxSelectableCards: max,
          canSkipSelection: true,
          skipSelectionLabel: '不加入手牌',
          selectionLabel: '选择要加入手牌的声援成员卡',
          confirmSelectionLabel: '加入手牌',
          metadata: {
            ...effect.metadata,
            memberId,
            cheerRevealedCardSelection: true,
            destination: 'HAND',
            publicCardSelectionConfirmation: { source: 'REVEALED_CHEER', destination: 'HAND' },
          },
        },
        actionPayload: {
          step: CHEER,
          sourceCardId: effect.sourceCardId,
          targetMemberCardId: memberId,
          selectableCardIds: ids,
          limit,
        },
      });
    },
    queryCardSelection
  );
  registerActiveEffectStepHandler(
    ID,
    CHEER,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const selected = readExclusiveCardSelectionInput(input);
      const memberId = effect.metadata?.memberId;
      if (
        !selected ||
        typeof memberId !== 'string' ||
        selected.length > (effect.maxSelectableCards ?? 0) ||
        new Set(selected).size !== selected.length ||
        !selected.every((id) => effect.selectableCardIds?.includes(id))
      )
        return game;
      const finish = (state: GameState, step: string, movedCardIds: readonly string[] = []) =>
        context.continuePendingCardEffects(
          completeCardEffect(state, effect, step, {
            targetMemberCardId: memberId,
            movedCardIds,
            destination: 'HAND',
          }),
          effect.metadata?.orderedResolution === true
        );
      if (!selected.length) return finish(game, 'SKIP_REVEALED_CHEER_CARD_SELECTION');
      const { ids, limit } = eligible(game, effect, memberId);
      if (selected.length > limit || !selected.every((id) => ids.includes(id)))
        return finish(game, 'STALE_REVEALED_CHEER_SELECTION');
      const result = moveRevealedCheerCardsAndEnqueueTriggers(
        game,
        effect.controllerId,
        selected,
        'HAND',
        effect
      );
      return result
        ? finish(result.gameState, 'MOVE_REVEALED_CHEER_CARD', result.movedCardIds)
        : finish(game, 'STALE_REVEALED_CHEER_SELECTION');
    },
    queryCardSelection
  );
}
