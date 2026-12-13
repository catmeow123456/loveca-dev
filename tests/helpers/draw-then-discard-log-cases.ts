import * as ids from '../../src/application/card-effects/ability-ids.js';
import { getCardAbilityDefinitionById } from '../../src/application/card-effects/definitions/lookup.js';

// 抽弃数量和时机独立于工作流的实现配置，只有共用同一能力的基础号随定义展开。
const expectations = [
  [ids.SHIKI_ON_ENTER_LEFT_DRAW_DISCARD_ABILITY_ID, 2, 1, '登场'],
  [ids.HS_BP1_006_ON_ENTER_DRAW_DISCARD_ABILITY_ID, 2, 1, '登场'],
  [ids.HS_SD1_008_ON_ENTER_DRAW_TWO_DISCARD_ONE_ABILITY_ID, 2, 1, '登场'],
  [ids.HS_BP1_006_ON_ENTER_DRAW_ONE_DISCARD_ONE_ABILITY_ID, 1, 1, '登场'],
  [ids.MEMBER_ON_ENTER_DRAW_TWO_DISCARD_TWO_ABILITY_ID, 2, 2, '登场'],
  [ids.S_PB2_000_ON_ENTER_DRAW_TWO_DISCARD_TWO_ABILITY_ID, 2, 2, '登场'],
  [ids.SP_PB2_036_ON_ENTER_RIGHT_SIDE_DRAW_TWO_DISCARD_TWO_ABILITY_ID, 2, 2, '登场'],
  [ids.SP_BP4_003_ON_ENTER_SIDE_DRAW_TWO_DISCARD_TWO_ABILITY_ID, 2, 2, '登场'],
  [ids.SP_PB2_037_ON_ENTER_LEFT_SIDE_DRAW_TWO_DISCARD_TWO_ABILITY_ID, 2, 2, '登场'],
  [ids.HS_BP6_019_LEAVE_STAGE_DRAW_TWO_DISCARD_TWO_ABILITY_ID, 2, 2, '离场'],
  [ids.HS_BP2_015_LEAVE_STAGE_DRAW_TWO_DISCARD_ONE_ABILITY_ID, 2, 1, '离场'],
  [ids.HS_BP8_014_LEAVE_STAGE_DISCARD_TWO_ABILITY_ID, 0, 2, '离场'],
  [ids.HS_BP6_030_LIVE_START_DRAW_ONE_DISCARD_ONE_ABILITY_ID, 1, 1, 'LIVE开始'],
  [ids.PL_BP8_015_LIVE_SUCCESS_DRAW_ONE_DISCARD_ONE_ABILITY_ID, 1, 1, 'LIVE成功'],
  [ids.BP6_011_LIVE_SUCCESS_DRAW_TWO_DISCARD_TWO_ABILITY_ID, 2, 2, 'LIVE成功'],
  [ids.PL_S_PB1_024_LIVE_SUCCESS_DRAW_TWO_DISCARD_TWO_ABILITY_ID, 2, 2, 'LIVE成功'],
  [ids.MEMBER_LIVE_SUCCESS_DRAW_ONE_DISCARD_ONE_ABILITY_ID, 1, 1, 'LIVE成功'],
  [ids.HS_SD1_017_LIVE_SUCCESS_HASUNOSORA_STAGE_DRAW_DISCARD_ABILITY_ID, 1, 1, 'LIVE成功'],
  [ids.N_BP8_011_DECK_REFRESH_DRAW_TWO_DISCARD_ONE_ABILITY_ID, 2, 1, '卡组刷新'],
  [ids.N_BP4_018_MAIN_PHASE_ACTIVE_TO_WAITING_DRAW_DISCARD_ABILITY_ID, 1, 1, '转为待机'],
] as const;

export const drawThenDiscardLogCases = expectations.flatMap(
  ([abilityId, drawCount, discardCount, sourceActionLabel]) =>
    getCardAbilityDefinitionById(abilityId).baseCardCodes.map((baseCardCode) => ({
      baseCardCode,
      abilityId,
      drawCount,
      discardCount,
      sourceActionLabel,
    }))
);
