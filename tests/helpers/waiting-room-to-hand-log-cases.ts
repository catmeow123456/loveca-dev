import * as ids from '../../src/application/card-effects/ability-ids.js';
import { getCardAbilityDefinitionById } from '../../src/application/card-effects/definitions/lookup.js';

// 用例独立指定时机与回收对象。同一基础号的不同触发分别验证。
const cases = [
  [ids.SP_BP9_004_AUTO_LIELLA_BELOW_RECOVER_LIVE_ABILITY_ID, '自动', 'live'],
  [ids.HS_BP9_007_AUTO_RECOVER_HIGH_SCORE_HASUNOSORA_LIVE_ABILITY_ID, '自动', '蓮ノ空'],
  [ids.HS_BP8_022_LIVE_SUCCESS_RECOVER_HASUNOSORA_LIVE_ABILITY_ID, 'LIVE成功', '蓮ノ空'],
  [ids.LL_BP7_001_ON_ENTER_RECOVER_LIVE_ABILITY_ID, '登场', 'live'],
  [ids.LL_BP7_001_LIVE_SUCCESS_RECOVER_MEMBER_ABILITY_ID, 'LIVE成功', 'member'],
  [ids.HONOKA_ON_ENTER_ABILITY_ID, '登场', 'live'],
  [ids.KOTORI_ON_ENTER_ABILITY_ID, '登场', 'member'],
  [ids.LL_BP1_001_ON_ENTER_RECOVER_MEMBER_ABILITY_ID, '登场', 'member'],
  [ids.S_PB2_012_ON_ENTER_RECOVER_LOW_COST_MEMBER_ABILITY_ID, '登场', 'member'],
  [ids.HS_BP2_002_ON_ENTER_RECOVER_LOW_COST_MEMBER_ABILITY_ID, '登场', 'twoMembers'],
  [ids.PR_018_ON_ENTER_RECOVER_HIGH_SCORE_LIVE_ABILITY_ID, '登场', 'live'],
  [ids.PL_PR_027_ON_ENTER_RECOVER_CARD_IF_SUCCESS_SCORE_ELEVEN_ABILITY_ID, '登场', 'member'],
  [ids.PL_S_PB1_001_ON_ENTER_OPPONENT_HAND_TWO_MORE_RECOVER_LIVE_ABILITY_ID, '登场', 'live'],
  [ids.SP_BP1_007_ON_ENTER_ENERGY_ELEVEN_RECOVER_LIVE_ABILITY_ID, '登场', 'live'],
  [ids.HS_PB1_025_LIVE_SUCCESS_HAND_SIX_RECOVER_MEMBER_ABILITY_ID, 'LIVE成功', 'member'],
  [ids.N_BP7_002_ON_ENTER_THREE_QU4RTZ_RECOVER_CARD_ABILITY_ID, '登场', 'member', 'QU4RTZ'],
  [ids.N_BP7_014_AUTO_LEAVE_STAGE_RECOVER_NIJIGASAKI_LIVE_ABILITY_ID, '离场', '虹ヶ咲'],
  [ids.SP_BP7_019_ON_ENTER_THREE_FIVEYNCRISE_RECOVER_LIVE_ABILITY_ID, '登场', 'live', '5yncri5e!'],
] as const;

export const waitingRoomToHandLogCases = cases.flatMap(
  ([abilityId, sourceActionLabel, target, unitName]) =>
    getCardAbilityDefinitionById(abilityId).baseCardCodes.map((baseCardCode) => ({
      baseCardCode,
      abilityId,
      sourceActionLabel,
      target,
      unitName,
    }))
);

export type RecoveryLogCase = (typeof waitingRoomToHandLogCases)[number];
