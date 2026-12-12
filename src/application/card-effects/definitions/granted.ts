import { TriggerCondition } from '../../../shared/types/enums.js';
import {
  CardAbilityCategory,
  CardAbilitySourceZone,
  type CardAbilityDefinition,
} from '../ability-definition-types.js';
import { S_PB2_017_GRANTED_OPPONENT_PERFORMANCE_END_CLEAR_REMAINING_HEARTS_ABILITY_ID } from '../ability-ids.js';

/** Quoted abilities are looked up by ID only. No print inherently possesses them. */
export const GRANTED_ABILITY_DEFINITIONS: readonly CardAbilityDefinition[] = [
  {
    abilityId: S_PB2_017_GRANTED_OPPONENT_PERFORMANCE_END_CLEAR_REMAINING_HEARTS_ABILITY_ID,
    baseCardCodes: [],
    category: CardAbilityCategory.AUTO,
    sourceZone: CardAbilitySourceZone.STAGE_MEMBER,
    triggerCondition: TriggerCondition.ON_PERFORMANCE_PHASE_END,
    queued: true,
    implemented: true,
    effectText: '【自动】对方的表演阶段结束时，对方失去所有剩余HEART。',
  },
];
