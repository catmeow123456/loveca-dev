import {
  addAction,
  getCardActiveEffect,
  getPlayerById,
  type GameState,
} from '../../../../domain/entities/game.js';
import { ZoneType } from '../../../../shared/types/enums.js';
import { getMemberEffectiveCost } from '../../../effects/conditions.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import { SP_BP9_026_LIVE_SUCCESS_STACK_DECK_TOP_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getStageMemberLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { startPendingActiveEffect } from '../../runtime/active-effect.js';
import { stackMainDeckTopBelowStageMember } from '../../runtime/member-below-movement.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import {
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
} from '../../runtime/workflow-helpers.js';

const CHOOSE_HOST = 'SP_BP9_026_CHOOSE_HOST';

function getHosts(game: GameState, playerId: string) {
  return getStageMemberCardIdsMatching(
    game,
    playerId,
    (card) => card.ownerId === playerId,
    (state, owner, id) => getMemberEffectiveCost(state, owner, id) <= 9
  );
}

export function registerSpBp9026SeishunHoppersWorkflowHandlers(): void {
  registerPendingAbilityStarterHandler(ABILITY, (game, ability, options, context) => {
    const playerId = ability.controllerId;
    const player = getPlayerById(game, playerId);
    if (!player) return game;
    const hosts = getHosts(game, playerId);
    const effectText = getAbilityEffectText(ABILITY);
    const orderedResolution = options.orderedResolution === true;
    if (!hosts.length || (!player.mainDeck.cardIds.length && !player.waitingRoom.cardIds.length)) {
      const reason = hosts.length ? '卡组和休息室均没有卡片' : '舞台上没有费用小于等于9的成员';
      const confirmation = maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
        effectText: `${effectText}（当前${reason}，不放置卡片。）`,
      });
      if (confirmation) return confirmation;
      return context.continuePendingCardEffects(
        addAction(
          { ...game, pendingAbilities: game.pendingAbilities.filter((p) => p.id !== ability.id) },
          'RESOLVE_ABILITY',
          playerId,
          {
            abilityId: ABILITY,
            pendingAbilityId: ability.id,
            sourceCardId: ability.sourceCardId,
            step: hosts.length ? 'NO_DECK_CARD' : 'NO_ELIGIBLE_HOST',
          }
        ),
        orderedResolution
      );
    }
    return startPendingActiveEffect(game, {
      ability,
      playerId,
      activeEffect: {
        id: ability.id,
        abilityId: ABILITY,
        sourceCardId: ability.sourceCardId,
        controllerId: playerId,
        awaitingPlayerId: playerId,
        effectText,
        stepId: CHOOSE_HOST,
        stepText: '请选择自己舞台上1名费用小于等于9的成员，将卡组顶的1张卡片放置于其下方。',
        selectableCardIds: hosts,
        selectableCardMode: 'SINGLE',
        selectableCardVisibility: 'PUBLIC',
        canSkipSelection: false,
        selectionLabel: '选择要在下方放置卡片的成员',
        confirmSelectionLabel: '放置于成员下方',
        metadata: {
          orderedResolution,
          hostLifecycles: Object.fromEntries(
            hosts.map((id) => [id, getStageMemberLifecycleId(game, id)])
          ),
        },
      },
      actionPayload: { sourceCardId: ability.sourceCardId, step: CHOOSE_HOST },
    });
  });

  registerActiveEffectStepHandler(
    ABILITY,
    CHOOSE_HOST,
    (game, input, context) => {
      const effect = getCardActiveEffect(game)!;
      const id = input.selectedCardId;
      if (!id || !effect.selectableCardIds?.includes(id)) return game;
      const playerId = effect.controllerId;
      const lifecycles = effect.metadata?.hostLifecycles as Readonly<Record<string, string>>;
      const result =
        getHosts(game, playerId).includes(id) &&
        lifecycles[id] === getStageMemberLifecycleId(game, id)
          ? stackMainDeckTopBelowStageMember(game, playerId, id)
          : null;
      return context.continuePendingCardEffects(
        addAction(
          { ...(result?.gameState ?? game), activeEffect: null },
          'RESOLVE_ABILITY',
          playerId,
          {
            abilityId: ABILITY,
            pendingAbilityId: effect.id,
            sourceCardId: effect.sourceCardId,
            step: result ? 'STACK_DECK_TOP_BELOW_MEMBER' : 'STALE_PLACEMENT',
            hostCardId: result ? id : null,
            stackedCardId: result?.movedCardId ?? null,
            fromZone: result ? ZoneType.MAIN_DECK : null,
          }
        ),
        effect.metadata?.orderedResolution === true
      );
    },
    queryCardSelection
  );
}
