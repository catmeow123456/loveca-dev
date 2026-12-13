import * as ids from '../../src/application/card-effects/ability-ids.js';
import { getCardAbilityDefinitionById } from '../../src/application/card-effects/definitions/lookup.js';

// 独立列出应能回收的类型、所属团体和预期能量数。同能力新增基础卡号随定义展开。
const scenarios = [
  [ids.RIN_ACTIVATED_ABILITY_ID, 'LIVE'],
  [ids.PB1_019_ACTIVATED_ABILITY_ID, 'MEMBER'],
  [ids.N_BP7_015_ACTIVATED_SELF_SACRIFICE_RECOVER_MEMBER_ABILITY_ID, 'MEMBER'],
  [ids.N_BP7_021_ACTIVATED_SELF_SACRIFICE_RECOVER_LIVE_ABILITY_ID, 'LIVE'],
  [ids.N_BP8_017_ACTIVATED_SELF_TO_WAITING_RECOVER_LIVE_ABILITY_ID, 'LIVE'],
  [ids.S_CL1_009_ACTIVATED_SELF_SACRIFICE_RECOVER_MEMBER_ABILITY_ID, 'MEMBER'],
  [ids.HS_CL1_008_ACTIVATED_SELF_SACRIFICE_RECOVER_HASUNOSORA_CARD_ABILITY_ID, 'LIVE', '蓮ノ空'],
  [ids.SP_BP4_018_ACTIVATED_SELF_SACRIFICE_RECOVER_LIELLA_CARD_ABILITY_ID, 'MEMBER', 'Liella!'],
  [ids.S_CL1_003_ACTIVATED_SELF_SACRIFICE_RECOVER_AQOURS_CARD_ABILITY_ID, 'LIVE', 'Aqours'],
  [ids.PR_017_ACTIVATED_RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_ABILITY_ID, 'LIVE', "μ's", 2],
  [
    ids.PL_PB2_007_ACTIVATED_SELF_SACRIFICE_RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_ABILITY_ID,
    'LIVE',
    "μ's",
    2,
  ],
  [
    ids.S_BP3_008_ACTIVATED_SELF_SACRIFICE_RECOVER_AQOURS_LIVE_ACTIVATE_ENERGY_ABILITY_ID,
    'LIVE',
    'Aqours',
    4,
  ],
] as const;

export const selfSacrificeRecoveryLogCases = scenarios.flatMap(
  ([abilityId, target, group, activated]) =>
    getCardAbilityDefinitionById(abilityId).baseCardCodes.map((baseCardCode) => ({
      baseCardCode,
      abilityId,
      target,
      group,
      activated,
    }))
);

export type SelfRecoveryCase = (typeof selfSacrificeRecoveryLogCases)[number];
