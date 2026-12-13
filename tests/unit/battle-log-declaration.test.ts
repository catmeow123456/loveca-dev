import { describe, expect, it } from 'vitest';
import { GameActionType } from '../../src/application/actions';
import {
  describeBattleLogDeclaration,
  describeHextechDeclaration,
} from '../../src/online/battle-log-declaration';
import type { PlayerDeclaredPublicEvent } from '../../src/online/types';

function event(
  declarationType: string,
  publicValue?: PlayerDeclaredPublicEvent['publicValue']
): PlayerDeclaredPublicEvent {
  return {
    type: 'PlayerDeclared',
    matchId: 'match',
    eventId: 'event',
    seq: 1,
    timestamp: 1,
    actorSeat: 'SECOND',
    source: 'PLAYER',
    declarationType,
    publicValue,
  };
}

describe('公开宣言的中文说明', () => {
  it('只用已知的数量、位置、朝向和区域说明动作', () => {
    const title = (type: string, value: string | number) =>
      describeBattleLogDeclaration(event(type, value))!.title;
    expect(title('MULLIGAN', 3)).toContain('3 张');
    expect(title('MULLIGAN', 0)).toContain('保留');
    expect(title('PLAY_MEMBER_TO_SLOT', 'LEFT')).toContain('左侧');
    expect(title('SPECIAL_MEMBER_PLAY_CONFIRMED', 'CENTER')).toContain('中央');
    expect(title('SET_LIVE_CARD', 'FACE_DOWN')).toContain('盖放');
    expect(title('SET_LIVE_CARD', 'FACE_DOWN')).not.toMatch(/成员|歌曲|LIVE 卡/);
    expect(title('SET_LIVE_CARD', 'FACE_UP')).toContain('明置');
    expect(title('MEMBER_MOVED_TO_SLOT', 'CENTER->RIGHT')).toMatch(/中央.*右侧/);
    expect(title('TABLE_CARD_MOVED', 'HAND->WAITING_ROOM')).toMatch(/手牌.*休息室/);
    expect(title('MOVE_OWNED_CARD_TO_ZONE', 'MAIN_DECK->HAND')).toMatch(/主卡组.*手牌/);
  });

  it('按实际确认者写步骤，不能将本回合的先后次序当成固定席位', () => {
    const step = event('STEP_CONFIRMED', 'LIVE_SET_FIRST_PLAYER');
    const result = describeBattleLogDeclaration(step);
    expect(result?.actorSeat).toBe('SECOND');
    expect(result?.title).toMatch(/^后攻 .*盖牌/);
    expect(result?.title).not.toContain('先攻');
    expect(describeBattleLogDeclaration(step, () => '小明')?.title).toMatch(/^小明 .*盖牌/);
    expect(
      describeBattleLogDeclaration(event('STEP_CONFIRMED', 'RESULT_ANIMATION'))?.title
    ).toContain('确认 LIVE 结果演出完成');
    expect(describeBattleLogDeclaration(event('INSPECTION_FINISHED', 0))?.title).toBe(
      '后攻 结束检视'
    );
    expect(describeBattleLogDeclaration(event('JUDGMENT_CONFIRMED', 0))?.title).not.toMatch(
      /0|成功|失败/
    );
  });

  it('支持无附加参数的对墙打动作，区分系统推进与玩家操作', () => {
    for (const type of Object.values(GameActionType)) {
      if (type === GameActionType.CONFIRM_SCORE) continue;
      const result = describeBattleLogDeclaration({ ...event(type), source: 'SYSTEM' });
      expect(result?.title).toMatch(/^规则处理：后攻/);
      expect(result?.title).not.toMatch(/执行对局操作|undefined|[A-Z]+_[A-Z]+/);
    }
    expect(describeBattleLogDeclaration(event('EFFECT_STEP_CONFIRMED'))?.title).toBe(
      '后攻 确认卡效步骤'
    );
    expect(describeBattleLogDeclaration(event('ACTIVATE_ABILITY'))?.title).toBe(
      '后攻 发动起动效果'
    );
  });

  it('不拼接实例编号、能力编号、未知宣言或格式异常的值', () => {
    const secret = 'SECRET_TEST_VALUE';
    for (const item of [
      event('ENERGY_STATE_TOGGLED', secret),
      event('ACTIVATE_ABILITY', secret),
      event('STEP_CONFIRMED', secret),
      event('TABLE_CARD_MOVED', 'HAND->WAITING_ROOM->' + secret),
      event('PLAY_MEMBER_TO_SLOT', secret),
      event(secret, secret),
      event('constructor', '__proto__'),
      event('MULLIGAN', -3),
    ]) {
      const result = describeBattleLogDeclaration(item);
      expect(result?.actorSeat).toBe('SECOND');
      expect(JSON.stringify(result)).not.toMatch(/SECRET|WAITING_ROOM|constructor|__proto__|-3/);
    }
  });

  it('保留专门的比分、赛果和海克斯展示入口', () => {
    for (const type of ['SCORE_SUBMITTED', 'CONFIRM_SCORE', 'SURRENDER']) {
      expect(describeBattleLogDeclaration(event(type))).toBeNull();
    }
    const choice = event('SELECT_HEXTECH', 'SECRET');
    expect(describeBattleLogDeclaration(choice)).toBeNull();
    expect(describeHextechDeclaration(choice, () => '小明')?.title).toBe('小明确认海克斯选择');
    expect(describeHextechDeclaration(event('END_PHASE'))).toBeNull();
  });
});
