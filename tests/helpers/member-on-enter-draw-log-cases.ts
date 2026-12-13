import {
  HS_BP2_017_ON_ENTER_WAITING_ROOM_TEN_DRAW_ONE_ABILITY_ID,
  HS_BP8_014_ON_ENTER_OTHER_HASUNOSORA_DRAW_ONE_ABILITY_ID,
  MEMBER_ON_ENTER_DRAW_ONE_ABILITY_ID,
  N_BP7_013_ON_ENTER_THREE_AZUNA_DRAW_ONE_ABILITY_ID,
  N_SD2_010_ON_ENTER_DRAW_TWO_ABILITY_ID,
  PL_BP3_009_ON_ENTER_COST_THIRTEEN_DRAW_ONE_ABILITY_ID,
  PL_BP4_016_ON_ENTER_SUCCESS_SCORE_THREE_DRAW_ONE_ABILITY_ID,
  PL_BP5_015_ON_ENTER_SUCCESS_LIVE_SCORE_THREE_DRAW_ABILITY_ID,
  PL_PB1_005_ON_ENTER_HAS_SUCCESS_LIVE_DRAW_ONE_ABILITY_ID,
  S_BP7_002_ON_ENTER_AQOURS_COST_NINE_DRAW_ONE_ABILITY_ID,
  SP_BP1_008_ON_ENTER_DRAW_ONE_BONUS_IF_MEI_ABILITY_ID,
  SP_PB1_009_ON_ENTER_OTHER_FIVEYNCRISE_DRAW_ONE_ABILITY_ID,
  SP_PR_ON_ENTER_ENERGY_SEVEN_DRAW_ABILITY_ID,
  SP_SD1_001_ON_ENTER_DRAW_PER_SIX_ENERGY_ABILITY_ID,
} from '../../src/application/card-effects/ability-ids.js';
import { getCardAbilityDefinitionById } from '../../src/application/card-effects/definitions/lookup.js';

export interface EnterDrawSetup {
  readonly energy?: number;
  readonly successScore?: number;
  readonly waiting?: number;
  readonly stage?: '蓮ノ空' | '5yncri5e!' | '米女メイ' | 'Aqours' | '高费用' | 'A・ZU・NA';
}

// 按能力独立指定所需场面和预期抽数，同一能力的每个基础号都执行一次登场命令。
const scenarios: readonly [string, number, EnterDrawSetup?][] = [
  [MEMBER_ON_ENTER_DRAW_ONE_ABILITY_ID, 1],
  [N_SD2_010_ON_ENTER_DRAW_TWO_ABILITY_ID, 2],
  [HS_BP2_017_ON_ENTER_WAITING_ROOM_TEN_DRAW_ONE_ABILITY_ID, 1, { waiting: 10 }],
  [HS_BP8_014_ON_ENTER_OTHER_HASUNOSORA_DRAW_ONE_ABILITY_ID, 1, { stage: '蓮ノ空' }],
  [N_BP7_013_ON_ENTER_THREE_AZUNA_DRAW_ONE_ABILITY_ID, 1, { stage: 'A・ZU・NA' }],
  [PL_BP3_009_ON_ENTER_COST_THIRTEEN_DRAW_ONE_ABILITY_ID, 1, { stage: '高费用' }],
  [PL_BP4_016_ON_ENTER_SUCCESS_SCORE_THREE_DRAW_ONE_ABILITY_ID, 1, { successScore: 3 }],
  [PL_BP5_015_ON_ENTER_SUCCESS_LIVE_SCORE_THREE_DRAW_ABILITY_ID, 1, { successScore: 3 }],
  [PL_PB1_005_ON_ENTER_HAS_SUCCESS_LIVE_DRAW_ONE_ABILITY_ID, 1, { successScore: 1 }],
  [S_BP7_002_ON_ENTER_AQOURS_COST_NINE_DRAW_ONE_ABILITY_ID, 1, { stage: 'Aqours' }],
  [SP_BP1_008_ON_ENTER_DRAW_ONE_BONUS_IF_MEI_ABILITY_ID, 2, { stage: '米女メイ' }],
  [SP_PB1_009_ON_ENTER_OTHER_FIVEYNCRISE_DRAW_ONE_ABILITY_ID, 1, { stage: '5yncri5e!' }],
  [SP_PR_ON_ENTER_ENERGY_SEVEN_DRAW_ABILITY_ID, 1, { energy: 7 }],
  [SP_SD1_001_ON_ENTER_DRAW_PER_SIX_ENERGY_ABILITY_ID, 2, { energy: 12 }],
];

export const memberOnEnterDrawLogCases = scenarios.flatMap(([abilityId, drawCount, setup = {}]) =>
  getCardAbilityDefinitionById(abilityId).baseCardCodes.map((baseCardCode) => ({
    baseCardCode,
    abilityId,
    drawCount,
    setup,
  }))
);
