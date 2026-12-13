import {
  getPhaseConfig,
  getSubPhaseConfig,
  getSubPhaseName,
} from '../shared/phase-config/index.js';
import { GamePhase, SubPhase } from '../shared/types/enums.js';
import type {
  PublicEvent,
  Seat,
  SubPhaseStartedPublicEvent,
  WindowStatusChangedPublicEvent,
} from './types.js';

interface FlowDescription {
  title: string;
  detail: string | null;
  actorSeat?: Seat;
  length: number;
}

function normalizeLive(label: string) {
  return label.replace(/Live\s*/g, 'LIVE ');
}

/** 阶段与确认宣言共用动作名。先后攻是本轮顺序，实际玩家应由各自的公开事件给出。 */
export function battleLogStepName(subPhase: string): string | null {
  if (subPhase === SubPhase.RESULT_ANIMATION) return 'LIVE 结果演出';
  if (
    subPhase === SubPhase.RESULT_FIRST_SUCCESS_EFFECTS ||
    subPhase === SubPhase.RESULT_SECOND_SUCCESS_EFFECTS
  )
    return 'LIVE 成功效果';
  const name = getSubPhaseName(subPhase as SubPhase);
  return name ? normalizeLive(name.replace(/^(先攻|后攻)/, '')) : null;
}

function stepSeat(step: SubPhaseStartedPublicEvent): Seat | undefined {
  // 换牌只切换步骤，activeSeat 仍停留在首位玩家。此时尚未发生回合间的先攻权交换。
  if (step.subPhase === SubPhase.MULLIGAN_FIRST_PLAYER) return 'FIRST';
  if (step.subPhase === SubPhase.MULLIGAN_SECOND_PLAYER) return 'SECOND';
  const config = getSubPhaseConfig(step.subPhase as SubPhase);
  if (!config || config.behavior.activePlayer === 'BOTH') return;
  return step.activeSeat ?? undefined;
}

function describeWindow(
  event: WindowStatusChangedPublicEvent,
  seat: (s: Seat) => string,
  grouped: boolean,
  stepActor?: Seat
): { text: string | null; actorSeat?: Seat } {
  const { windowType, status, waitingSeats, actingSeat } = event;
  if (status === 'CLOSED') return { text: grouped ? null : '操作窗口关闭' };
  // 共同窗口的行动席并不表示正在等待该玩家，例如得分确认和换牌。
  const single = windowType === 'SERIAL_PRIORITY' || windowType === 'INSPECTION';
  const actorSeat =
    waitingSeats.length === 1
      ? waitingSeats[0]
      : !waitingSeats.length && single
        ? (actingSeat ?? undefined)
        : undefined;
  const who = actorSeat ? seat(actorSeat) : waitingSeats.length > 1 ? '双方' : null;
  if (windowType === 'INSPECTION') {
    const action = status === 'OPENED' ? '开始检视' : '正在检视';
    return { text: (who ?? '') + action, actorSeat };
  }
  if (windowType === 'SERIAL_PRIORITY') {
    if (waitingSeats.length) return { text: `等待${who}操作`, actorSeat };
    if (grouped && actorSeat === stepActor) return { text: null, actorSeat };
    return { text: who ? `轮到${who}操作` : '依次操作', actorSeat };
  }
  if (who) return { text: `等待${who}确认`, actorSeat };
  if (windowType === 'SHARED_CONFIRM') return { text: '共同确认' };
  if (grouped) return { text: null };
  if (windowType === 'RESULT_ANIMATION') return { text: 'LIVE 结果演出' };
  if (windowType === 'SIMULTANEOUS_COMMIT') return { text: '等待提交' };
  return { text: '操作提示更新' };
}

/** 一次阶段切换最多连续发布阶段、子阶段与窗口。缺号时保留各自能独立说明的事实。 */
export function describeBattleLogFlow(
  events: readonly PublicEvent[],
  index: number,
  seat: (s: Seat) => string = (s) => (s === 'FIRST' ? '先攻' : '后攻')
): FlowDescription | null {
  const start = events[index];
  if (
    !start ||
    (start.type !== 'PhaseStarted' &&
      start.type !== 'SubPhaseStarted' &&
      start.type !== 'WindowStatusChanged')
  )
    return null;
  if (start.type === 'PhaseStarted' && (start.turnStart !== undefined || start.matchResult))
    return null;
  const adjacent = (offset: number) => {
    const e = events[index + offset];
    // 同次阶段切换的通知有相同的推进来源。不同玩家连续提交时分开显示。
    return e?.matchId === start.matchId &&
      e.seq === start.seq + offset &&
      e.source === start.source &&
      e.actorSeat === start.actorSeat
      ? e
      : undefined;
  };
  const phase = start.type === 'PhaseStarted' ? start : undefined;
  let length = phase ? 1 : 0;
  const candidate = adjacent(length);
  const step =
    candidate?.type === 'SubPhaseStarted' && (!phase || phase.activeSeat === candidate.activeSeat)
      ? candidate
      : undefined;
  if (step) length++;
  const tail = adjacent(length);

  const titles: string[] = [];
  let actorSeat: Seat | undefined;
  if (phase) {
    const config = getPhaseConfig(phase.phase as GamePhase);
    if (config && !config.behavior.isSharedPhase) actorSeat = phase.activeSeat ?? undefined;
    const name = config ? normalizeLive(config.display.fullName) : '阶段切换';
    titles.push(actorSeat ? `${seat(actorSeat)}进入${name}` : name);
  }
  if (step && step.subPhase !== SubPhase.NONE) {
    actorSeat = stepSeat(step);
    const name = battleLogStepName(step.subPhase) ?? '步骤切换';
    const prefix = actorSeat ? seat(actorSeat) : '';
    titles.push(prefix && name.startsWith('LIVE') ? `${prefix}的 ${name}` : prefix + name);
  }
  let detail: string | null = null;
  if (tail?.type === 'WindowStatusChanged') {
    length++;
    const window = describeWindow(tail, seat, !!titles.length, actorSeat);
    if (window.actorSeat || tail.waitingSeats.length > 1) actorSeat = window.actorSeat;
    if (titles.length) detail = window.text;
    else if (window.text) titles.push(window.text);
  }
  return { title: titles.join(' · ') || '步骤结束', detail, actorSeat, length };
}
