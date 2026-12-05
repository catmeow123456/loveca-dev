import {
  addAction,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { FaceState } from '../../../../shared/types/enums.js';
import { unitAliasIs } from '../../../effects/card-selectors.js';
import { hasCardIdsMatchingSelector } from '../../../effects/conditions.js';
import { S_PB2_023_LIVE_START_CYARON_LIVE_ZONE_GAIN_THREE_BLADE_ABILITY_ID as ABILITY } from '../../ability-ids.js';
import { getPendingAbilitySourceLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import { addBladeLiveModifierForSourceMember } from '../../runtime/actions.js';
import { isCurrentStageMemberAbilitySource } from '../../runtime/source-member.js';
import {
  getAbilityEffectText,
  registerManualConfirmablePendingAbilityStarterHandler,
} from '../../runtime/workflow-helpers.js';

const isCyaron = unitAliasIs('CYaRon!');
const BLADE_BONUS = 3;

function evaluate(game: GameState, ability: PendingAbilityState) {
  const liveZone = getPlayerById(game, ability.controllerId)?.liveZone;
  const publicLiveZoneCardIds =
    liveZone?.cardIds.filter(
      (cardId) => liveZone.cardStates.get(cardId)?.face === FaceState.FACE_UP
    ) ?? [];
  const hasCyaronLiveZoneCard = hasCardIdsMatchingSelector(game, publicLiveZoneCardIds, isCyaron);
  const sourceCurrent = isCurrentStageMemberAbilitySource(game, {
    ...ability,
    sourceLifecycleId: getPendingAbilitySourceLifecycleId(game, ability),
  });
  return {
    hasCyaronLiveZoneCard,
    bladeBonus: hasCyaronLiveZoneCard && sourceCurrent ? BLADE_BONUS : 0,
  };
}

export function registerSPb2023WatanabeYouWorkflowHandlers(): void {
  registerManualConfirmablePendingAbilityStarterHandler(
    ABILITY,
    (game, ability, options, context) => {
      const evaluation = evaluate(game, ability);
      const bonus =
        evaluation.bladeBonus > 0
          ? addBladeLiveModifierForSourceMember(game, {
              playerId: ability.controllerId,
              sourceCardId: ability.sourceCardId,
              abilityId: ABILITY,
              amount: evaluation.bladeBonus,
            })
          : null;
      const state = bonus?.gameState ?? game;
      return context.continuePendingCardEffects(
        addAction(
          {
            ...state,
            pendingAbilities: state.pendingAbilities.filter((pending) => pending.id !== ability.id),
          },
          'RESOLVE_ABILITY',
          ability.controllerId,
          {
            pendingAbilityId: ability.id,
            abilityId: ABILITY,
            sourceCardId: ability.sourceCardId,
            step: 'GAIN_BLADE_IF_CYARON_IN_LIVE_ZONE',
            hasCyaronLiveZoneCard: evaluation.hasCyaronLiveZoneCard,
            bladeBonus: bonus?.bladeBonus ?? 0,
          }
        ),
        options.orderedResolution === true
      );
    },
    (game, ability) => {
      const { hasCyaronLiveZoneCard, bladeBonus } = evaluate(game, ability);
      return {
        effectText: `${getAbilityEffectText(ABILITY)}（当前自己LIVE卡区${hasCyaronLiveZoneCard ? '有' : '没有'}『CYaRon！』卡片，此成员实际获得${bladeBonus}个[ブレード]。）`,
      };
    }
  );
}
