import { describe, expect, it } from 'vitest';
import { battleLogStepName, describeBattleLogFlow } from '../../src/online/battle-log-flow';
import type {
  PhaseStartedPublicEvent,
  Seat,
  SubPhaseStartedPublicEvent,
  WindowStatusChangedPublicEvent,
} from '../../src/online/types';
import { GameEndReason, GamePhase, SubPhase } from '../../src/shared/types/enums';

const base = { matchId: 'm', timestamp: 0, source: 'PLAYER', actorSeat: 'FIRST' } as const;
const phase: PhaseStartedPublicEvent = {
  ...base,
  seq: 10,
  eventId: 'p',
  type: 'PhaseStarted',
  phase: GamePhase.LIVE_SET_PHASE,
  activeSeat: 'SECOND',
};
const step: SubPhaseStartedPublicEvent = {
  ...base,
  seq: 11,
  eventId: 's',
  type: 'SubPhaseStarted',
  subPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
  activeSeat: 'SECOND',
};
const window: WindowStatusChangedPublicEvent = {
  ...base,
  seq: 12,
  eventId: 'w',
  type: 'WindowStatusChanged',
  windowType: 'SIMULTANEOUS_COMMIT',
  status: 'OPENED',
  actingSeat: 'SECOND',
  waitingSeats: [],
  window: null,
};
const seat = (s: Seat) => (s === 'FIRST' ? '甲' : '乙');

describe('全部日志的流程说明', () => {
  it('先攻权轮换后按实际席位处理盖牌和成功效果，换牌则按换牌步骤', () => {
    const start = describeBattleLogFlow([phase, step, window], 0, seat)!;
    expect(start).toMatchObject({ length: 3, actorSeat: 'SECOND' });
    expect(start.title).toContain('乙盖牌');
    expect(start.detail).not.toBe('等待双方确认');
    const next = describeBattleLogFlow(
      [{ ...step, subPhase: SubPhase.RESULT_SECOND_SUCCESS_EFFECTS, activeSeat: 'FIRST' }],
      0,
      seat
    )!;
    expect(next.title).toContain('甲');
    expect(next.title).not.toContain('后攻');
    const second = describeBattleLogFlow(
      [{ ...step, subPhase: SubPhase.MULLIGAN_SECOND_PLAYER, activeSeat: 'FIRST' }],
      0,
      seat
    )!;
    expect(second).toMatchObject({ actorSeat: 'SECOND', title: '乙换牌' });
  });

  it('分数确认和结果演出都不把行动席位说成胜者或唯一等待者', () => {
    const score = { ...step, subPhase: SubPhase.RESULT_SCORE_CONFIRM };
    const result = describeBattleLogFlow(
      [{ ...phase, phase: GamePhase.LIVE_RESULT_PHASE }, score, window],
      0,
      seat
    )!;
    expect(result.length).toBe(3);
    expect(result.title).toContain('LIVE 结算阶段');
    expect(result.title).toContain('分数确认');
    expect(result.actorSeat).toBeUndefined();
    expect(result.title + result.detail).not.toMatch(/甲|乙|等待双方/);
    const animation = describeBattleLogFlow(
      [
        { ...step, subPhase: SubPhase.RESULT_ANIMATION },
        { ...window, windowType: 'RESULT_ANIMATION' },
      ],
      0
    )!;
    expect(animation.title).toContain('演出');
    expect(animation.title).not.toMatch(/胜|赢/);
    expect(battleLogStepName(SubPhase.RESULT_ANIMATION)).toBe(animation.title);
  });

  it('按窗口标出的玩家显示等待信息，保留双人确认，忽略窗口上下文', () => {
    const waiting = {
      ...window,
      windowType: 'SERIAL_PRIORITY',
      actingSeat: 'FIRST',
      waitingSeats: ['FIRST'],
    } as const;
    const single = describeBattleLogFlow(
      [{ ...step, subPhase: SubPhase.RESULT_SETTLEMENT }, waiting],
      0,
      seat
    )!;
    expect(single).toMatchObject({ length: 2, actorSeat: 'FIRST' });
    expect(single.detail).toContain('甲');
    const both = describeBattleLogFlow([{ ...window, waitingSeats: ['FIRST', 'SECOND'] }], 0)!;
    expect(both.title).toContain('双方');
    expect(both.actorSeat).toBeUndefined();
    const inspect = describeBattleLogFlow(
      [
        {
          ...window,
          windowType: 'INSPECTION',
          waitingSeats: ['SECOND'],
          window: {
            windowType: 'INSPECTION',
            status: 'OPENED',
            waitingSeats: ['SECOND'],
            context: { activeEffectId: 'secret-card' },
          },
        },
      ],
      0,
      seat
    )!;
    expect(inspect.title).toContain('检视');
    expect(JSON.stringify(inspect)).not.toContain('secret-card');
  });

  it('检视并入阶段后仍保留检视者，操作权切换不生成重复详情', () => {
    const merged = describeBattleLogFlow(
      [
        { ...step, subPhase: SubPhase.RESULT_FIRST_SUCCESS_EFFECTS },
        { ...window, windowType: 'INSPECTION', actingSeat: 'FIRST', waitingSeats: ['FIRST'] },
      ],
      0,
      seat
    )!;
    expect(merged.title).toContain('乙的 LIVE 成功效果');
    expect(merged.detail).toContain('甲开始检视');
    const serial = describeBattleLogFlow([{ ...window, windowType: 'SERIAL_PRIORITY' }], 0, seat);
    expect(serial).toMatchObject({ title: '轮到乙操作', detail: null });
  });

  it('只合并同局连续的阶段、步骤和窗口，保留独立窗口和边界', () => {
    expect(describeBattleLogFlow([phase, { ...window, seq: 11 }], 0)?.length).toBe(2);
    expect(describeBattleLogFlow([phase, window], 0)?.length).toBe(1);
    expect(describeBattleLogFlow([phase, { ...step, matchId: 'other' }], 0)?.length).toBe(1);
    expect(describeBattleLogFlow([step, { ...window, seq: 13 }], 0)?.length).toBe(1);
    expect(describeBattleLogFlow([step, { ...window, actorSeat: 'SECOND' }], 0)?.length).toBe(1);
    expect(describeBattleLogFlow([step, { ...window, source: 'SYSTEM' }], 0)?.length).toBe(1);
    expect(describeBattleLogFlow([window, { ...window, seq: 13 }], 0)?.length).toBe(1);
    expect(describeBattleLogFlow([{ ...phase, turnStart: 2 }], 0)).toBeNull();
    expect(
      describeBattleLogFlow(
        [
          {
            ...phase,
            matchResult: {
              turn: 6,
              reason: GameEndReason.DRAW,
              winnerSeat: null,
              successCounts: { FIRST: 3, SECOND: 3 },
            },
          },
        ],
        0
      )
    ).toBeNull();
  });

  it('没有步骤、关闭窗口和未识别的流程值都不直接显示内部标识', () => {
    const none = { ...step, subPhase: SubPhase.NONE };
    const closed = { ...window, windowType: null, status: 'CLOSED', actingSeat: null } as const;
    expect(describeBattleLogFlow([none, closed], 0)?.length).toBe(2);
    for (const event of [
      none,
      closed,
      { ...phase, phase: 'NEW_PHASE' },
      { ...step, subPhase: 'FUTURE_STEP' },
    ]) {
      const row = describeBattleLogFlow([event], 0)!;
      expect(row.title).toBeTruthy();
      expect(row.title + row.detail).not.toMatch(/NEW_PHASE|FUTURE_STEP|NONE|CLOSED/);
    }
  });
});
