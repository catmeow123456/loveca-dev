import {
  BP6_002_ON_ENTER_LOOK_NO_ABILITY_OR_CONTINUOUS_MUSE_CARD_ABILITY_ID,
  GENERIC_DISCARD_LOOK_TOP_ABILITY_ID,
  HS_SD1_002_LIVE_START_DISCARD_TWO_LOOK_TOP_MEMBER_HAND_GAIN_HEART_BLADE_ABILITY_ID,
  HS_BP2_011_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  HS_PR_046_ON_ENTER_MILL_FIVE_TO_TEN_ABILITY_ID,
  N_BP9_003_ACTIVATED_REVEAL_PLACE_MEMBER_DRAW_ABILITY_ID,
  N_BP9_009_ACTIVATED_MILL_PLACE_NIJIGASAKI_ABILITY_ID,
  S_BP9_019_LIVE_SUCCESS_SIXTEEN_CHEER_SCORE_DRAW_ABILITY_ID,
  HS_BP6_011_ACTIVATED_WAIT_SELF_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
  SP_BP1_009_ACTIVATED_PAY_ONE_ENERGY_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
  SP_BP7_026_LIVE_START_RETURN_ONE_ENERGY_REN_DRAW_TWO_DISCARD_ONE_ABILITY_ID,
  PL_PB1_017_ON_ENTER_WAIT_SELF_DRAW_DISCARD_UNLESS_PRINTEMPS_RELAY_ABILITY_ID,
  HS_PB1_027_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FOUR_IF_CERISE_MEMBER_ABILITY_ID,
  N_BP7_031_LIVE_SUCCESS_MILL_TOP_THREE_ABILITY_ID,
  N_BP8_011_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FIVE_ABILITY_ID,
  S_BP5_015_ON_ENTER_MILL_TOP_TEN_ABILITY_ID,
  S_BP6_012_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  S_BP6_017_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  S_SD1_013_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  HS_BP2_003_LIVE_START_DISCARD_HAND_ARRANGE_TOP_THREE_ABILITY_ID,
  HS_BP2_013_LEAVE_STAGE_LOOK_TOP_LIVE_ABILITY_ID,
  HS_BP5_008_ON_ENTER_WAIT_DISCARD_LOOK_TOP_ABILITY_ID,
  PB1_019_ACTIVATED_ABILITY_ID,
  PR_017_ACTIVATED_RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_ABILITY_ID,
  RIN_ACTIVATED_ABILITY_ID,
  S_BP5_006_ON_ENTER_WAIT_DISCARD_LOOK_TOP_ABILITY_ID,
  SP_BP2_002_ON_ENTER_LOOK_HIGH_COST_CARD_ABILITY_ID,
  SP_BP5_008_ON_ENTER_WAIT_DISCARD_LOOK_TOP_ABILITY_ID,
  UMI_ON_ENTER_ABILITY_ID,
} from '../../src/application/card-effects/ability-ids.js';
import type { CardEffectSummaryKind } from '../../src/online/types.js';
import type { TriggerCondition } from '../../src/shared/types/enums.js';
import { discardLookTopLogCases } from '../../tests/helpers/discard-look-top-log-cases.js';
import { drawThenDiscardLogCases } from '../../tests/helpers/draw-then-discard-log-cases.js';
import { memberOnEnterDrawLogCases } from '../../tests/helpers/member-on-enter-draw-log-cases.js';
import { waitingRoomToHandLogCases } from '../../tests/helpers/waiting-room-to-hand-log-cases.js';
import { selfSacrificeRecoveryLogCases } from '../../tests/helpers/self-sacrifice-recovery-log-cases.js';

// 只在核对过共享流程的实际执行路径后登记。加入摘要时撤销这条判断，单独登记已验证的分支。
export const rawOnlyWorkflows = new Set<string>([
  'cards/hs-bp9-005-rurino.ts',
  'cards/hs-bp9-007-ginko.ts',
  'cards/s-bp9-006-yoshiko.ts',
]);

// 这两个参数化场景只收录经公开事件断言的入口。新注册的能力不会自动继承覆盖。
const directMillExamples = [
  [
    'PL!S-cl1-001',
    S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
    '普通 5 张、空堆、刷新、重复实例和关键日志折叠',
  ],
  ['PL!S-bp5-015', S_BP5_015_ON_ENTER_MILL_TOP_TEN_ABILITY_ID, '累计 10 张，牌堆用尽后刷新'],
  ['PL!S-bp6-012', S_BP6_012_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID, '累计 5 张，保留进休息室衍生触发'],
  ['PL!S-bp6-017', S_BP6_017_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID, '累计 5 张，牌堆用尽后刷新'],
  ['PL!HS-bp2-011', HS_BP2_011_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID, '累计 5 张，保留双方公开展示'],
  [
    'PL!S-sd1-013',
    S_SD1_013_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
    '跨刷新累计 5 张，只展示实际移动的实例',
  ],
].map(([baseCardCode, abilityId, branch]) => ({
  abilityId,
  baseCardCode,
  kind: 'DIRECT_MILL_TOP' as const,
  testFile: 'tests/integration/direct-mill-top.test.ts',
  branch: '登场时从卡组顶送入休息室，' + branch,
}));
const liveMillExamples = [
  [
    'PL!HS-pb1-027',
    HS_PB1_027_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FOUR_IF_CERISE_MEMBER_ABILITY_ID,
    '满足条件后可选 4 张，放弃或条件不满足时不发摘要',
  ],
  [
    'PL!N-bp7-031',
    N_BP7_031_LIVE_SUCCESS_MILL_TOP_THREE_ABILITY_ID,
    '固定 3 张，来源失效时不发摘要，与下一次堆顶分批',
  ],
  [
    'PL!N-bp8-011',
    N_BP8_011_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FIVE_ABILITY_ID,
    '可选 5 张，4 个实例循环移动 5 次，放弃时不发摘要',
  ],
].map(([baseCardCode, abilityId, branch]) => ({
  abilityId,
  baseCardCode,
  kind: 'DIRECT_MILL_TOP' as const,
  testFile: 'tests/integration/direct-mill-top-live-log.test.ts',
  branch: 'LIVE 成功时从卡组顶送入休息室，' + branch,
}));

// 只记录测试通过 getPublicEventsSince 断言的代表分支，不扩展到共用该能力的其他卡牌。
export const summaryExamples: readonly {
  abilityId: string;
  baseCardCode: string;
  triggerCondition?: TriggerCondition;
  caseList?: string;
  kind: CardEffectSummaryKind;
  testFile: string;
  branch: string;
}[] = [
  ...discardLookTopLogCases.map(({ abilityId, baseCardCode, count, privateTake, take }) => ({
    abilityId,
    baseCardCode,
    kind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND' as const,
    testFile: 'tests/integration/discard-look-top-log.test.ts',
    caseList: 'discardLookTopLogCases',
    branch: `登场弃牌后检视 ${count} 张，${privateTake ? '不公开' : '公开'}入手 ${take ?? 1} 张，核对双方视图及关键与全部日志`,
  })),
  {
    abilityId: HS_SD1_002_LIVE_START_DISCARD_TWO_LOOK_TOP_MEMBER_HAND_GAIN_HEART_BLADE_ABILITY_ID,
    baseCardCode: 'PL!HS-sd1-002',
    kind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
    testFile: 'tests/integration/discard-look-top-log.test.ts',
    branch: 'LIVE开始弃置 2 张，检视 5 张，公开 1 张后从专用加成分支完成同一次检视',
  },
  ...drawThenDiscardLogCases.map(
    ({ abilityId, baseCardCode, sourceActionLabel, drawCount, discardCount }) => ({
      abilityId,
      baseCardCode,
      kind: 'DRAW_THEN_DISCARD' as const,
      testFile: 'tests/integration/draw-then-discard-log.test.ts',
      caseList: 'drawThenDiscardLogCases',
      branch: `${sourceActionLabel}，从待确认窗口验证${drawCount ? '抽 ' + drawCount + ' 张后' : ''}弃置 ${discardCount} 张手牌，开始与完成按同一次结算关联`,
    })
  ),
  ...memberOnEnterDrawLogCases.map(({ abilityId, baseCardCode, drawCount }) => ({
    abilityId,
    baseCardCode,
    kind: 'DRAW' as const,
    testFile: 'tests/integration/member-on-enter-draw-log.test.ts',
    caseList: 'memberOnEnterDrawLogCases',
    branch: `通过登场命令验证样例场面实际抽取 ${drawCount} 张，公开结果仅含抽牌数量`,
  })),
  ...directMillExamples,
  {
    abilityId: N_BP9_003_ACTIVATED_REVEAL_PLACE_MEMBER_DRAW_ABILITY_ID,
    baseCardCode: 'PL!N-bp9-003',
    kind: 'DRAW',
    testFile: 'tests/integration/n-bp9-live-zone.test.ts',
    branch: '公开虹咲成员并放入 LIVE 区后抽一张，双方核对两段公开移动和实际抽数',
  },
  {
    abilityId: N_BP9_009_ACTIVATED_MILL_PLACE_NIJIGASAKI_ABILITY_ID,
    baseCardCode: 'PL!N-bp9-009',
    kind: 'DIRECT_MILL_TOP',
    testFile: 'tests/integration/n-bp9-live-zone.test.ts',
    branch: '将卡组顶一张送入休息室支付，区分后续正面放置与规则清场',
  },
  {
    abilityId: S_BP9_019_LIVE_SUCCESS_SIXTEEN_CHEER_SCORE_DRAW_ABILITY_ID,
    baseCardCode: 'PL!S-bp9-019',
    kind: 'DRAW',
    testFile: 'tests/integration/s-bp9-019-daydream-warrior.test.ts',
    branch: '分别验证声援公开 15、16、17 张，只有恰好 16 张时双方日志记录实际抽一张',
  },
  {
    abilityId: HS_PR_046_ON_ENTER_MILL_FIVE_TO_TEN_ABILITY_ID,
    baseCardCode: 'PL!HS-PR-046',
    kind: 'DIRECT_MILL_TOP',
    testFile: 'tests/integration/december-22-hasunosora.test.ts',
    branch: '选择 6 张和跨刷新 7 张，核对实际移动批次、双方可见范围及关键和全部日志',
  },
  ...selfSacrificeRecoveryLogCases.map(({ abilityId, baseCardCode, target, activated }) => ({
    abilityId,
    baseCardCode,
    kind: 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM' as const,
    testFile: 'tests/integration/self-sacrifice-recovery-log.test.ts',
    caseList: 'selfSacrificeRecoveryLogCases',
    branch: `起动时将自身送入休息室，公开展示后回收 1 张${target === 'MEMBER' ? '成员卡' : ' LIVE'}${activated ? '，满足条件后实际激活 ' + activated + ' 张能量' : ''}`,
  })),
  ...waitingRoomToHandLogCases.map(({ abilityId, baseCardCode, sourceActionLabel, target }) => ({
    abilityId,
    baseCardCode,
    kind: 'RECOVER_FROM_WAITING_ROOM' as const,
    testFile: 'tests/integration/waiting-room-to-hand-log.test.ts',
    caseList: 'waitingRoomToHandLogCases',
    branch: `${sourceActionLabel}，从待确认窗口选择休息室中的 ${target === 'twoMembers' ? 2 : 1} 张卡，公开展示结束后验证实际回手与关键日志合并`,
  })),
  ...liveMillExamples,
  {
    abilityId: SP_BP1_009_ACTIVATED_PAY_ONE_ENERGY_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
    baseCardCode: 'PL!SP-bp1-009',
    kind: 'DRAW_THEN_DISCARD',
    testFile: 'tests/integration/draw-then-discard-log.test.ts',
    branch: '起动时支付 1 点能量，抽 1 张后弃置 1 张手牌',
  },
  {
    abilityId: SP_BP7_026_LIVE_START_RETURN_ONE_ENERGY_REN_DRAW_TWO_DISCARD_ONE_ABILITY_ID,
    baseCardCode: 'PL!SP-bp7-026',
    kind: 'DRAW_THEN_DISCARD',
    testFile: 'tests/integration/draw-then-discard-log.test.ts',
    branch: 'LIVE 开始时选定放回 1 张能量，满足条件后抽 2 张弃 1 张',
  },
  {
    abilityId: PL_PB1_017_ON_ENTER_WAIT_SELF_DRAW_DISCARD_UNLESS_PRINTEMPS_RELAY_ABILITY_ID,
    baseCardCode: 'PL!-pb1-017',
    kind: 'DRAW',
    testFile: 'tests/integration/draw-then-discard-log.test.ts',
    branch: 'Printemps 接力分支，支付自身待机费用后只抽 1 张',
  },
  {
    abilityId: PL_PB1_017_ON_ENTER_WAIT_SELF_DRAW_DISCARD_UNLESS_PRINTEMPS_RELAY_ABILITY_ID,
    baseCardCode: 'PL!-pb1-017',
    kind: 'DRAW_THEN_DISCARD',
    testFile: 'tests/integration/draw-then-discard-log.test.ts',
    branch: '无牌可抽也无手牌可弃，自动完成后仅保留一条关键摘要',
  },
  {
    abilityId: HS_BP6_011_ACTIVATED_WAIT_SELF_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
    baseCardCode: 'PL!HS-bp6-011',
    kind: 'DRAW_THEN_DISCARD',
    testFile: 'tests/integration/draw-then-discard-log.test.ts',
    branch: '起动时以自身待机为费用，抽取 1 张后弃置 1 张，弃牌与费用分开显示',
  },
  {
    abilityId: PB1_019_ACTIVATED_ABILITY_ID,
    baseCardCode: 'PL!-pb2-022',
    kind: 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM',
    testFile: 'tests/integration/pl-pb2-022-umi.test.ts',
    branch: '起动时将自身送入休息室，再将自身回收到手牌',
  },
  {
    abilityId: RIN_ACTIVATED_ABILITY_ID,
    baseCardCode: 'PL!N-PR-019',
    kind: 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM',
    testFile: 'tests/integration/n-self-sacrifice-waiting-room-to-hand.test.ts',
    branch: '起动时将自身送入休息室，分别验证回收 1 张 LIVE 和没有合法目标的结果',
  },
  {
    abilityId: PR_017_ACTIVATED_RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_ABILITY_ID,
    baseCardCode: 'PL!-PR-017',
    kind: 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM',
    testFile: 'tests/integration/sample-card-effect-runner.test.ts',
    branch: '分别验证回收 1 张 μ’s LIVE 和无目标时的回收结果及实际能量变化',
  },
  {
    abilityId: UMI_ON_ENTER_ABILITY_ID,
    baseCardCode: 'PL!-sd1-004',
    kind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
    testFile: 'tests/integration/sample-card-effect-runner.test.ts',
    branch: '登场时无须弃牌，检视牌顶 5 张，选取 1 张 μ’s LIVE 入手，其余 4 张进休息室',
  },
  {
    abilityId: SP_BP2_002_ON_ENTER_LOOK_HIGH_COST_CARD_ABILITY_ID,
    baseCardCode: 'PL!SP-bp2-002',
    kind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
    testFile: 'tests/integration/sample-card-effect-runner.test.ts',
    branch: '登场时检视牌顶 3 张，公开 1 张费用至少为 11 的卡并加入手牌',
  },
  {
    abilityId: BP6_002_ON_ENTER_LOOK_NO_ABILITY_OR_CONTINUOUS_MUSE_CARD_ABILITY_ID,
    baseCardCode: 'PL!-bp6-002',
    kind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
    testFile: 'tests/integration/sample-card-effect-runner.test.ts',
    branch: '登场时检视牌顶 2 张，公开 1 张无能力的 μ’s 卡并加入手牌',
  },
  {
    abilityId: HS_BP2_013_LEAVE_STAGE_LOOK_TOP_LIVE_ABILITY_ID,
    baseCardCode: 'PL!HS-bp2-013',
    kind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
    testFile: 'tests/integration/look-top-select-to-hand.test.ts',
    branch: '离场时检视牌顶 5 张，公开 1 张 LIVE 入手，其余 4 张进休息室',
  },
  {
    abilityId: GENERIC_DISCARD_LOOK_TOP_ABILITY_ID,
    baseCardCode: 'PL!SP-bp2-007',
    kind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
    testFile: 'tests/integration/discard-look-top-select-to-hand.test.ts',
    branch: '支付弃牌费用后检视牌顶 5 张，公开 1 张 Liella! 成员并加入手牌',
  },
  {
    abilityId: SP_BP5_008_ON_ENTER_WAIT_DISCARD_LOOK_TOP_ABILITY_ID,
    baseCardCode: 'PL!SP-bp5-008',
    kind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
    testFile: 'tests/integration/sp-bp5-look-top-batch1.test.ts',
    branch: '登场后待机并弃 1 张，要求检视 5 张，实际检视 4 张，选取 1 张入手',
  },
  {
    abilityId: S_BP5_006_ON_ENTER_WAIT_DISCARD_LOOK_TOP_ABILITY_ID,
    baseCardCode: 'PL!S-bp5-006',
    kind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
    testFile: 'tests/integration/s-future-water-batch1.test.ts',
    branch: '登场后待机并弃 1 张，要求检视 5 张，实际检视 3 张，选取 1 张入手',
  },
  {
    abilityId: HS_BP5_008_ON_ENTER_WAIT_DISCARD_LOOK_TOP_ABILITY_ID,
    baseCardCode: 'PL!HS-bp5-008',
    kind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
    testFile: 'tests/integration/hand-discard-enter-waiting-room-trigger-coverage.test.ts',
    branch: '登场后待机并弃 1 张，检视后未选取卡牌，5 张全部进休息室',
  },
  {
    abilityId: HS_BP2_003_LIVE_START_DISCARD_HAND_ARRANGE_TOP_THREE_ABILITY_ID,
    baseCardCode: 'PL!HS-bp2-003',
    kind: 'ARRANGE_INSPECTED_DECK_TOP',
    testFile: 'tests/integration/hs-bp2-003-kozue.test.ts',
    branch: 'LIVE 开始时弃 1 张并整理牌顶 3 张，开始和完成摘要均计入 1 张弃牌费用',
  },
];
