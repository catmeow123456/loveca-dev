import { addAction, getOpponent } from '../../../../domain/entities/game.js';
import {
  S_PB2_009_ON_ENTER_OPPONENT_DRAW_TWO_ABILITY_ID,
  S_PB2_010_ON_ENTER_OPPONENT_DRAW_ONE_ABILITY_ID,
} from '../../ability-ids.js';
import { drawCardsForPlayer } from '../../runtime/actions.js';
import { registerManualConfirmablePendingAbilityStarterHandler } from '../../runtime/workflow-helpers.js';

const OPPONENT_DRAW_CONFIGS = [
  { abilityId: S_PB2_009_ON_ENTER_OPPONENT_DRAW_TWO_ABILITY_ID, count: 2 },
  { abilityId: S_PB2_010_ON_ENTER_OPPONENT_DRAW_ONE_ABILITY_ID, count: 1 },
] as const;

export function registerOnEnterOpponentDrawWorkflowHandlers(): void {
  for (const { abilityId, count } of OPPONENT_DRAW_CONFIGS) {
    registerManualConfirmablePendingAbilityStarterHandler(
      abilityId,
      (game, ability, options, { continuePendingCardEffects }) => {
        const opponent = getOpponent(game, ability.controllerId);
        if (!opponent) return game;

        const draw = drawCardsForPlayer(game, opponent.id, count);
        if (!draw) return game;

        return continuePendingCardEffects(
          addAction(
            {
              ...draw.gameState,
              pendingAbilities: draw.gameState.pendingAbilities.filter(
                (pending) => pending.id !== ability.id
              ),
            },
            'RESOLVE_ABILITY',
            ability.controllerId,
            {
              pendingAbilityId: ability.id,
              abilityId,
              sourceCardId: ability.sourceCardId,
              opponentId: opponent.id,
              drawnCount: draw.drawnCardIds.length,
            }
          ),
          options.orderedResolution === true
        );
      }
    );
  }
}
