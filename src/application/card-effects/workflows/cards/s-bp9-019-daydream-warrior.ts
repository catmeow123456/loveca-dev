import { continueAfterLiveSong } from '../../runtime/live-song.js';
import {
  addAction,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { CardType } from '../../../../shared/types/enums.js';
import { and, groupAliasIs, typeIs } from '../../../effects/card-selectors.js';
import { selectCurrentLiveRevealedCheerCardIds } from '../../../effects/cheer-selection.js';
import { getMovedToStageOrPositionMovedStageMemberIdsMatching } from '../../../effects/conditions.js';
import {
  S_BP9_019_LIVE_START_ENTERED_OR_MOVED_AQOURS_GAIN_BLADE_ABILITY_ID as START,
  S_BP9_019_LIVE_SUCCESS_SIXTEEN_CHEER_SCORE_DRAW_ABILITY_ID as SUCCESS,
} from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import {
  addBladeLiveModifiersForTargetMembers,
  drawCardsForPlayer,
} from '../../runtime/actions.js';
import { drawSummary } from '../../runtime/draw-summary.js';
import { replaceSourceLiveCardScoreModifierAndRefresh } from '../../runtime/live-card-score.js';
import { isCurrentLiveCardAbilitySource } from '../../runtime/source-live.js';
import {
  getAbilityEffectText,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

function targets(game: GameState, playerId: string) {
  return getMovedToStageOrPositionMovedStageMemberIdsMatching(
    game,
    playerId,
    and(typeIs(CardType.MEMBER), groupAliasIs('Aqours'))
  );
}

function rewards(game: GameState, ability: PendingAbilityState) {
  const cheerCount = selectCurrentLiveRevealedCheerCardIds(game, ability.controllerId).length;
  const current = isCurrentLiveCardAbilitySource(game, {
    ...ability,
    sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
  });
  return { cheerCount, scoreBonus: current && cheerCount >= 16 ? 1 : 0, draw: cheerCount === 16 };
}

function finish(game: GameState, ability: PendingAbilityState, payload: Record<string, unknown>) {
  return addAction(
    {
      ...game,
      pendingAbilities: game.pendingAbilities.filter((item) => item.id !== ability.id),
    },
    'RESOLVE_ABILITY',
    ability.controllerId,
    {
      pendingAbilityId: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      ...payload,
    }
  );
}

export function registerSBp9019DaydreamWarriorWorkflowHandlers(): void {
  registerManualConfirmablePendingAbilityStarterHandler(
    START,
    (game, ability, options, runtime) => {
      const playerId = ability.controllerId;
      const applied = addBladeLiveModifiersForTargetMembers(game, {
        sourceCardId: ability.sourceCardId,
        abilityId: START,
        targets: targets(game, playerId).map((targetMemberCardId) => ({
          playerId,
          targetMemberCardId,
        })),
        amount: 1,
      });
      return runtime.continuePendingCardEffects(
        finish(applied?.gameState ?? game, ability, {
          step: 'ENTERED_OR_MOVED_AQOURS_GAIN_BLADE',
          targetMemberCardIds: applied?.targetMemberCardIds ?? [],
          bladeBonusPerMember: applied?.bladeBonusPerMember ?? 0,
        }),
        options.orderedResolution === true
      );
    },
    (game, ability) => {
      const count = targets(game, ability.controllerId).length;
      return {
        effectText: `${getAbilityEffectText(START)}（${count ? `${count}名成员各获得[ブレード]` : '没有符合条件的成员'}）`,
      };
    }
  );
  registerManualConfirmablePendingAbilityStarterHandler(
    SUCCESS,
    (game, ability, options, runtime) => {
      const { cheerCount, scoreBonus, draw } = rewards(game, ability);
      const state = scoreBonus
        ? replaceSourceLiveCardScoreModifierAndRefresh(game, ability, scoreBonus)
        : game;
      const drawn = draw ? drawCardsForPlayer(state, ability.controllerId, 1) : null;
      return continueAfterLiveSong(
        game,
        finish(drawn?.gameState ?? state, ability, {
          step: 'SIXTEEN_CHEER_SCORE_DRAW',
          cheerCount,
          scoreBonus,
          ...(draw
            ? {
                publicEffectSummary: drawSummary(state, {
                  effectKind: 'DRAW',
                  requestedDrawCount: 1,
                }),
              }
            : {}),
          drawnCardIds: drawn?.drawnCardIds ?? [],
        }),
        ability,
        scoreBonus
          ? { kind: 'shutter', count: cheerCount, drew: !!drawn?.drawnCardIds.length }
          : null,
        options.orderedResolution === true,
        runtime.continuePendingCardEffects
      );
    },
    (game, ability) => {
      const { cheerCount, scoreBonus, draw } = rewards(game, ability);
      return {
        effectText: `${getAbilityEffectText(SUCCESS)}（本次声援公开${cheerCount}张，${scoreBonus ? '分数+1' : '分数不变'}${draw ? '，抽1张卡' : '，不抽卡'}）`,
      };
    }
  );
}
