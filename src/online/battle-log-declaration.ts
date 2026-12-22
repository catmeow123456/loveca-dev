import { SlotPosition, SubPhase, ZoneType } from '../shared/types/enums.js';
import { battleLogStepName } from './battle-log-flow.js';
import type { PlayerDeclaredPublicEvent, Seat } from './types.js';

const zones = new Map<string, string>([
  [ZoneType.HAND, '手牌'],
  [ZoneType.MAIN_DECK, '主卡组'],
  [ZoneType.ENERGY_DECK, '能量卡组'],
  [ZoneType.MEMBER_SLOT, '成员区'],
  [ZoneType.ENERGY_ZONE, '能量区'],
  [ZoneType.LIVE_ZONE, 'LIVE 区'],
  [ZoneType.SUCCESS_ZONE, '成功 LIVE 区'],
  [ZoneType.WAITING_ROOM, '休息室'],
  [ZoneType.EXILE_ZONE, '移除区'],
  [ZoneType.RESOLUTION_ZONE, '解决区'],
  [ZoneType.INSPECTION_ZONE, '检视区'],
]);

export function getBattleLogZoneName(zone: string): string | undefined {
  return zones.get(zone);
}

const slots = new Map<string, string>([
  [SlotPosition.LEFT, '左侧'],
  [SlotPosition.CENTER, '中央'],
  [SlotPosition.RIGHT, '右侧'],
]);

const hextech = new Map<string, string>([
  ['REROLL_HEXTECH', '重抽一项海克斯'],
  ['SELECT_HEXTECH', '确认海克斯选择'],
  ['ACTIVATE_HEXTECH', '发动海克斯'],
  ['RESOLVE_HEXTECH_SEARCH', '完成海克斯检索'],
]);

const actions = new Map<string, string>([
  ['SET_SOLITAIRE_MEMBER_BONUS', '调整成员加成'],
  ['EFFECT_STEP_CONFIRMED', '确认卡效步骤'],
  ['ACTIVATE_ABILITY', '发动起动效果'],
  ['END_PHASE', '结束当前阶段'],
  ['UNSET_LIVE_CARD', '收回盖放的卡'],
  ['ENERGY_STATE_TOGGLED', '切换能量卡状态'],
  ['TAP_ENERGY', '切换能量卡状态'],
  ['INSPECTED_CARD_REVEALED', '公开检视中的卡'],
  ['INSPECTION_FINISHED', '结束检视'],
  ['PERFORMANCE_SUCCEEDED', '确认 LIVE 成功'],
  ['PERFORMANCE_FAILED', '确认 LIVE 失败'],
  ['CONFIRM_JUDGMENT', '确认 LIVE 判定结果'],
  ['DRAW_TO_HAND', '抽 1 张卡'],
  ['DRAW_ENERGY_TO_ZONE', '从能量卡组放置 1 张能量'],
  ['RETURN_HAND_CARD_TO_TOP', '将 1 张手牌放回主卡组顶'],
  ['SELECT_CARDS', '选择卡牌'],
  ['CONFIRM_OPTIONAL', '确认可选效果'],
  ['RELAY', '进行换手'],
  ['SELECT_SLOT', '选择成员位置'],
  ['MANUAL_MOVE_CARD', '手动移动卡牌'],
  ['SELECT_SUCCESS_CARD', '选择放入成功区的 LIVE'],
  ['UNDO_OPERATION', '撤销操作'],
  ['PERFORM_CHEER', '进行应援'],
]);

function defaultSeat(seat: Seat) {
  return seat === 'FIRST' ? '先攻' : '后攻';
}

export function describeHextechDeclaration(
  event: PlayerDeclaredPublicEvent,
  seat: (seat: Seat) => string = defaultSeat
) {
  const label = hextech.get(event.declarationType);
  if (!label) return null;
  const subject = event.actorSeat ? seat(event.actorSeat) : '玩家';
  return { title: subject + label, detail: null, actorSeat: event.actorSeat };
}

// publicValue 还可能是能量实例、能力编号等。只解释已知格式，不直接回显。
function describeAction({ declarationType, publicValue }: PlayerDeclaredPublicEvent): string {
  const value = typeof publicValue === 'string' ? publicValue : '';
  const count =
    typeof publicValue === 'number' && Number.isSafeInteger(publicValue) && publicValue >= 0
      ? publicValue
      : undefined;
  switch (declarationType) {
    case 'SETSUSHIZU_CANNON':
      return (
        '宣言「雪雫加农炮！！！」' + (count ? '，向对方展示 ' + count + ' 张能量和能量卡' : '')
      );
    case 'MULLIGAN':
      if (count === undefined) return '完成起手换牌';
      return count === 0 ? '保留全部起手牌' : `换掉 ${count} 张起手牌`;
    case 'SET_LIVE_CARD':
      if (value === 'FACE_DOWN') return '在 LIVE 区盖放手牌';
      if (value === 'FACE_UP') return '在 LIVE 区明置手牌';
      return '将手牌放入 LIVE 区';
    case 'PLAY_MEMBER':
    case 'PLAY_MEMBER_TO_SLOT':
    case 'SPECIAL_MEMBER_PLAY_CONFIRMED': {
      const slot = slots.get(value);
      const play = declarationType === 'SPECIAL_MEMBER_PLAY_CONFIRMED' ? '特殊登场' : '登场';
      return slot ? `确认在${slot}${play}` : `确认成员${play}`;
    }
    case 'TAP_MEMBER':
      return `切换${slots.get(value) ?? ''}成员状态`;
    case 'ENERGY_ATTACHED_TO_MEMBER':
      return `将能量放到${slots.get(value) ?? ''}成员下方`;
    case 'STEP_CONFIRMED':
    case 'CONFIRM_SUB_PHASE': {
      const step = battleLogStepName(value) ?? '当前步骤';
      if (value === SubPhase.RESULT_SETTLEMENT) return `确认${step}完成`;
      return step.startsWith('LIVE ') ? `确认 ${step}完成` : `完成${step}`;
    }
    case 'CHEER_REVEALED':
      if (count === 0) return '没有翻开应援牌';
      return count ? `翻开 ${count} 张应援牌` : '翻开应援牌';
    case 'JUDGMENT_CONFIRMED':
      // 数量是手动提交的判定项数。规则模式使用自动结果，提交项可能为零。
      return count ? `确认 ${count} 张卡的 LIVE 判定结果` : '确认 LIVE 判定结果';
    case 'TABLE_CARD_MOVED':
    case 'MOVE_OWNED_CARD_TO_ZONE':
    case 'MEMBER_MOVED_TO_SLOT': {
      const member = declarationType === 'MEMBER_MOVED_TO_SLOT';
      const labels = member ? slots : zones;
      const [source, destination, extra] = value.split('->');
      const from = source && labels.get(source);
      const to = destination && labels.get(destination);
      const target = member ? '成员' : '卡牌';
      return extra === undefined && from && to ? `将${target}从${from}移到${to}` : `移动${target}`;
    }
    case 'MOVE_PUBLIC_CARD_TO_WAITING_ROOM':
    case 'MOVE_PUBLIC_CARD_TO_HAND':
    case 'MOVE_PUBLIC_CARD_TO_ENERGY_DECK': {
      const from = zones.get(value);
      const card = from ? `将${from}的卡` : '将卡牌';
      if (declarationType === 'MOVE_PUBLIC_CARD_TO_HAND') return card + '加入手牌';
      if (declarationType === 'MOVE_PUBLIC_CARD_TO_ENERGY_DECK') return card + '放入能量卡组';
      return card + '送入休息室';
    }
    default:
      return actions.get(declarationType) ?? '执行对局操作';
  }
}

export function describeBattleLogDeclaration(
  event: PlayerDeclaredPublicEvent,
  seat: (seat: Seat) => string = defaultSeat
): { title: string; detail: string | null; actorSeat?: Seat } | null {
  const { actorSeat, declarationType } = event;
  if (
    event.liveScore ||
    declarationType === 'SCORE_SUBMITTED' ||
    declarationType === 'CONFIRM_SCORE' ||
    declarationType === 'SURRENDER' ||
    hextech.has(declarationType)
  )
    return null;
  const action = event.paidEnergyCount
    ? (declarationType === 'ACTIVATE_ABILITY' ? '发动起动效果，' : '') +
      `支付 ${event.paidEnergyCount} 张能量`
    : describeAction(event);
  const subject = actorSeat ? seat(actorSeat) : '';
  const title =
    event.source === 'SYSTEM'
      ? `规则处理：${subject}${action}`
      : `${subject || '未知玩家'} ${action}`;
  return { title, detail: null, actorSeat };
}
