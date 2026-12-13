import * as ids from '../../src/application/card-effects/ability-ids.js';
import { getCardAbilityDefinitionById } from '../../src/application/card-effects/definitions/lookup.js';

interface Scenario {
  count: number;
  privateTake?: boolean;
  live?: boolean;
  group?: string;
  unit?: string;
  take?: number;
}

// 同一能力的检视张数和公开规则因基础号而异，期望值不从工作流配置反推。
const generic: Record<string, Scenario> = {
  'PL!N-pb1-028': { count: 2, privateTake: true },
  'PL!N-pb1-035': { count: 2, privateTake: true },
  'PL!-bp6-004': { count: 5, group: "μ's" },
  'PL!-pb1-016': { count: 4, unit: 'lilywhite' },
  'PL!-sd1-015': { count: 5 },
  'PL!HS-bp2-010': { count: 5 },
  'PL!HS-bp1-009': { count: 5, unit: 'みらくらぱーく！' },
  'PL!HS-pb1-018': { count: 5, unit: 'DOLLCHESTRA' },
  'PL!S-bp2-005': { count: 7, take: 3 },
  'PL!S-bp3-004': { count: 4 },
  'PL!S-bp3-009': { count: 6, group: 'Aqours' },
  'PL!S-pb1-013': { count: 4 },
  'PL!S-pb1-014': { count: 4 },
  'PL!S-pb1-015': { count: 4 },
  'PL!SP-bp1-005': { count: 5, group: 'Liella!' },
  'PL!SP-bp2-007': { count: 5, group: 'Liella!' },
  'PL!SP-pb2-017': { count: 5, group: 'Liella!' },
  'PL!SP-pb1-015': { count: 5, unit: 'CatChu!' },
  'PL!SP-pb1-016': { count: 5, unit: 'KALEIDOSCORE' },
  'PL!SP-pb1-017': { count: 5, unit: '5yncri5e!' },
};
const niji = '虹ヶ咲';
const expectations: [string, Scenario][] = [
  [ids.GENERIC_DISCARD_LOOK_TOP_ABILITY_ID, { count: 3, privateTake: true }],
  [ids.BP3_010_ON_ENTER_LOOK_LIVE_EFFECT_ID, { count: 5, live: true }],
  [ids.PR_ON_ENTER_DISCARD_LOOK_FIVE_MEMBER_ABILITY_ID, { count: 5 }],
  [
    ids.N_BP8_006_ON_ENTER_DISCARD_LOOK_TOP_FIVE_NIJIGASAKI_MEMBER_ABILITY_ID,
    { count: 5, group: niji },
  ],
  [
    ids.PL_PB2_032_ON_ENTER_DISCARD_LOOK_TOP_FIVE_NO_BLADE_MUSE_MEMBER_ABILITY_ID,
    { count: 5, group: "μ's" },
  ],
  [
    ids.N_BP7_018_ON_ENTER_DISCARD_LOOK_TOP_FIVE_NO_BLADE_NIJIGASAKI_MEMBER_ABILITY_ID,
    { count: 5, group: niji },
  ],
  [
    ids.N_SD2_012_ON_ENTER_DISCARD_LOOK_TOP_THREE_NIJIGASAKI_CARD_ABILITY_ID,
    { count: 3, group: niji },
  ],
  [
    ids.N_SD2_014_ON_ENTER_DISCARD_LOOK_TOP_THREE_NIJIGASAKI_CARD_ABILITY_ID,
    { count: 3, group: niji },
  ],
  [
    ids.PL_N_BP3_012_ON_ENTER_DISCARD_LOOK_TOP_NIJIGASAKI_CARD_ABILITY_ID,
    { count: 4, group: niji },
  ],
  [ids.PL_BP5_014_ON_ENTER_DISCARD_LOOK_TOP_BLUE_OR_PURPLE_HEART_MEMBER_ABILITY_ID, { count: 4 }],
  [
    ids.S_PB2_024_ON_ENTER_DISCARD_LOOK_TOP_GUILTY_KISS_ABILITY_ID,
    { count: 4, unit: 'Guilty Kiss' },
  ],
  [ids.S_PB2_025_ON_ENTER_DISCARD_LOOK_TOP_AZALEA_ABILITY_ID, { count: 5, unit: 'AZALEA' }],
  [ids.S_PB2_027_ON_ENTER_DISCARD_LOOK_TOP_CYARON_ABILITY_ID, { count: 3, unit: 'CYaRon！' }],
  [ids.S_PB2_031_ON_ENTER_DISCARD_LOOK_TOP_GREEN_LIVE_ABILITY_ID, { count: 5, live: true }],
  [ids.S_PB2_032_ON_ENTER_DISCARD_LOOK_TOP_AQOURS_MEMBER_ABILITY_ID, { count: 5, group: 'Aqours' }],
  [
    ids.SP_BP7_018_ON_ENTER_DISCARD_LIVE_LOOK_TOP_FIVE_TAKE_ONE_ABILITY_ID,
    { count: 5, privateTake: true },
  ],
];

export const discardLookTopLogCases = expectations.flatMap(([abilityId, fallback]) =>
  getCardAbilityDefinitionById(abilityId).baseCardCodes.map((baseCardCode) => ({
    abilityId,
    baseCardCode,
    ...(generic[baseCardCode] ?? fallback),
  }))
);
