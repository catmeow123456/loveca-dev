import {
  addAction,
  getCardActiveEffect,
  getCardById,
  type GameState,
} from '../../../../domain/entities/game.js';
import { CardType, GamePhase, ZoneType } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import { and, groupAliasIs, typeIs } from '../../../effects/card-selectors.js';
import { getCardIdsInZoneMatching } from '../../../effects/conditions.js';
import { N_BP9_003_ACTIVATED_REVEAL_PLACE_MEMBER_DRAW_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getStageMemberLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { registerActivatedAbilityHandler } from '../../runtime/activated-registry.js';
import { drawCardsForPlayer, placeFaceUpCardInLiveZoneForPlayer } from '../../runtime/actions.js';
import { revealHandCardForActiveEffect } from '../../runtime/active-effect.js';
import { getEnterHandEventsFromLog } from '../../runtime/enter-card-zone-triggers.js';
import { drawSummary } from '../../runtime/draw-summary.js';
import { queryCardSelection, queryConfirmSelection } from '../../runtime/selection-query.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  recordAbilityUseForContext,
  recordPayCostAction,
} from '../../runtime/workflow-helpers.js';

const REVEAL = 'N_BP9_003_REVEAL_MEMBER';
const PLACE = 'N_BP9_003_PLACE_AND_DRAW';
const nijigasakiMember = and(typeIs(CardType.MEMBER), groupAliasIs('虹ヶ咲'));

function candidates(game: GameState, playerId: string) {
  return getCardIdsInZoneMatching(
    game,
    playerId,
    ZoneType.HAND,
    (card) => card.ownerId === playerId && nijigasakiMember(card)
  );
}

export function registerNBp9003ShizukuWorkflowHandlers(): void {
  registerActivatedAbilityHandler(
    ABILITY,
    (game, playerId, sourceCardId) => ({
      ...game,
      activeEffect: {
        id: globalThis.crypto.randomUUID(),
        abilityId: ABILITY,
        sourceCardId,
        sourceLifecycleId: getStageMemberLifecycleId(game, sourceCardId),
        controllerId: playerId,
        awaitingPlayerId: playerId,
        effectText: getAbilityEffectText(ABILITY),
        stepId: REVEAL,
        stepText: '请选择手牌中的1张『虹咲』成员卡公开，支付发动费用。',
        selectableCardIds: candidates(game, playerId),
        selectableCardVisibility: 'AWAITING_PLAYER_ONLY',
        selectionLabel: '选择要公开的虹咲成员卡',
        confirmSelectionLabel: '公开',
        canSkipSelection: true,
        skipSelectionLabel: '不发动',
      },
    }),
    (game, playerId, sourceCardId) => {
      const card = getCardById(game, sourceCardId);
      return (
        !game.activeEffect &&
        game.currentPhase === GamePhase.MAIN_PHASE &&
        game.players[game.activePlayerIndex]?.id === playerId &&
        card?.ownerId === playerId &&
        card.data.cardType === CardType.MEMBER &&
        cardCodeMatchesBase(card.data.cardCode, 'PL!N-bp9-003') &&
        isCurrentStageMemberAbilitySource(game, { controllerId: playerId, sourceCardId }) &&
        candidates(game, playerId).length > 0
      );
    }
  );
  registerActiveEffectStepHandler(
    ABILITY,
    REVEAL,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const playerId = effect.controllerId;
      const selectedCardId = input.selectedCardId;
      if (!selectedCardId)
        return context.continuePendingCardEffects({ ...game, activeEffect: null }, false);
      if (
        !isCurrentStageMemberAbilitySource(game, effect) ||
        !candidates(game, playerId).includes(selectedCardId)
      )
        return game;
      const revealed = revealHandCardForActiveEffect(game, {
        effect,
        playerId,
        selectedCardId,
        nextStepId: PLACE,
        nextStepText: '展示结束后，将公开的成员卡正面朝上放置于LIVE卡区。此后，抽1张卡。',
        actionStep: 'REVEAL_NIJIGASAKI_MEMBER',
        canSkipSelection: false,
        metadata: { revealEventIndex: game.eventLog.length },
      });
      if (revealed === game) return game;
      return recordAbilityUseForContext(
        recordPayCostAction(revealed, playerId, {
          pendingAbilityId: effect.id,
          abilityId: ABILITY,
          sourceCardId: effect.sourceCardId,
          revealedHandCardIds: [selectedCardId],
        }),
        playerId,
        effect
      );
    },
    queryCardSelection
  );
  registerActiveEffectStepHandler(
    ABILITY,
    PLACE,
    (game, _input, context) => {
      const effect = getCardActiveEffect(game)!;
      const id = effect.revealedCardIds?.[0];
      const playerId = effect.controllerId;
      const index = effect.metadata?.revealEventIndex;
      const reentered =
        id &&
        typeof index === 'number' &&
        getEnterHandEventsFromLog(game, index).some(
          (event) =>
            event.controllerId === playerId &&
            event.fromZone !== ZoneType.HAND &&
            (event.cardInstanceIds ?? [event.cardInstanceId]).includes(id)
        );
      const moved =
        id && !reentered
          ? placeFaceUpCardInLiveZoneForPlayer(
              game,
              playerId,
              id,
              ZoneType.HAND,
              candidates(game, playerId)
            )
          : null;
      // 「その後」is independent of whether the revealed card can still move.
      const draw = drawCardsForPlayer(moved?.gameState ?? game, playerId, 1);
      return context.continuePendingCardEffects(
        addAction(
          {
            ...(draw?.gameState ?? moved?.gameState ?? game),
            activeEffect: null,
          },
          'RESOLVE_ABILITY',
          playerId,
          {
            pendingAbilityId: effect.id,
            abilityId: ABILITY,
            sourceCardId: effect.sourceCardId,
            step: 'PLACE_REVEALED_MEMBER_AND_DRAW',
            placedLiveCardId: moved?.movedCardId,
            enterLiveZoneEventId: moved?.enterLiveZoneEvent.eventId,
            drawnCardIds: draw?.drawnCardIds ?? [],
            publicEffectSummary: drawSummary(game, { effectKind: 'DRAW', requestedDrawCount: 1 }),
          }
        ),
        false
      );
    },
    queryConfirmSelection
  );
}
