import { describe, expect, it } from 'vitest';
import type { CardMovedPublicEvent, PublicEvent, Seat } from '../../src/online/types';
import { ZoneType } from '../../src/shared/types/enums';
import { formatPublicBattleLogEvents } from '../../client/src/lib/publicBattleLogFormatter';

const deck = { zone: ZoneType.MAIN_DECK, ownerSeat: 'FIRST', index: 0 } as const;
const resolution = { zone: ZoneType.RESOLUTION_ZONE } as const;

function move(seq: number, fields: Partial<CardMovedPublicEvent> = {}): CardMovedPublicEvent {
  return {
    type: 'CardMovedPublic',
    matchId: 'public-moves',
    eventId: `move-${seq}`,
    seq,
    timestamp: seq,
    source: 'PLAYER',
    actorSeat: 'FIRST',
    from: deck,
    to: resolution,
    ...fields,
  };
}

const card = { cardCode: 'sample', publicObjectId: 'public-1' };

function rows(events: PublicEvent[], viewerSeat: Seat = 'FIRST', filter: 'KEY' | 'ALL' = 'KEY') {
  return formatPublicBattleLogEvents(events, {
    viewerSeat,
    filter,
    getCardData: () => undefined,
    getSeatLabel: (seat) => seat,
  });
}

describe('公开移牌的来源和去向', () => {
  it('公开批次按实际来源说明，休息室移牌不推断为翻牌或应援', () => {
    const events = [
      move(1, { card }),
      move(2, { card: { ...card, publicObjectId: 'public-2' } }),
      move(3, { card, from: { zone: ZoneType.WAITING_ROOM, ownerSeat: 'FIRST' } }),
      move(4, { card, to: { zone: ZoneType.INSPECTION_ZONE, ownerSeat: 'FIRST' } }),
    ];
    expect(rows(events)).toMatchObject([
      { eventIds: ['move-1', 'move-2'], title: '先攻 从主卡组公开 2 张卡并移至解决区' },
      { eventIds: ['move-3'], title: '先攻 将 1 张卡从休息室移至解决区' },
      { eventIds: ['move-4'], title: '先攻 将 1 张卡从主卡组移至检视区' },
    ]);
  });

  it('跨玩家回库区分操作人和卡组主人，双方均不能从下标推断置顶', () => {
    const events = [
      move(1, { card, from: resolution, to: deck }),
      move(2, { card, from: resolution, to: { ...deck, ownerSeat: 'SECOND' } }),
    ];
    for (const viewer of ['FIRST', 'SECOND'] as const) {
      for (const filter of ['KEY', 'ALL'] as const) {
        expect(rows(events, viewer, filter)).toMatchObject([
          { title: '先攻 将 1 张卡从解决区移至主卡组' },
          {
            actorLabel: '先攻',
            title: '先攻 将 1 张卡从解决区移至后攻的主卡组',
            detail:
              viewer === 'SECOND' ? '来源：解决区 -> 你的主卡组' : '来源：解决区 -> 对手的主卡组',
          },
        ]);
      }
    }
  });

  it('混合公开和隐藏移动只陈述路径，保留卡牌与匿名数量', () => {
    const events = [move(1, { card }), move(2, { count: 2 })];
    expect(rows(events)).toMatchObject([
      {
        title: '先攻 将 3 张卡从主卡组移至解决区',
        hiddenCardCount: 2,
        cards: [card],
      },
    ]);
  });

  it('移入 LIVE 区时区分明置、盖放和混合批次', () => {
    const from = { zone: ZoneType.HAND, ownerSeat: 'FIRST' } as const;
    const to = { zone: ZoneType.LIVE_ZONE, ownerSeat: 'FIRST' } as const;
    const visible = move(1, { from, to, card });
    const hidden = move(2, { from, to, count: 2 });
    expect(rows([visible])[0]?.title).toBe('先攻 明置 1 张 LIVE');
    expect(rows([hidden])[0]?.title).toBe('先攻 盖放 2 张 LIVE');
    expect(rows([visible, hidden], 'SECOND')).toMatchObject([
      { title: '先攻 将 3 张卡从手牌移至 LIVE 区', cards: [card], hiddenCardCount: 2 },
    ]);
  });

  it('从手牌明确公开并移动时说明路径，缺少去向时只保留公开动作', () => {
    const from = { zone: ZoneType.HAND, ownerSeat: 'SECOND' } as const;
    const reveal = { ...move(1, { from }), type: 'CardRevealedAndMoved' as const, card };
    expect(rows([reveal])[0]?.title).toBe('先攻 从后攻的手牌公开 1 张卡并移至解决区');
    expect(rows([{ ...reveal, to: undefined }])[0]?.title).toBe('先攻 公开并移动 1 张卡');
    expect(rows([{ ...reveal, from: undefined }])[0]?.title).toBe('先攻 公开 1 张卡');
  });

  it('显式公开移动后紧接匿名移动时，不按第一条事件推断整批公开', () => {
    const from = { zone: ZoneType.HAND, ownerSeat: 'FIRST' } as const;
    const reveal = { ...move(1, { from }), type: 'CardRevealedAndMoved' as const, card };
    const hidden = move(2, { from, count: 1 });
    expect(rows([reveal, hidden])).toMatchObject([
      { title: '先攻 将 2 张卡从手牌移至解决区', cards: [card], hiddenCardCount: 1 },
    ]);
    const noDestination = [reveal, hidden].map((event) => ({ ...event, to: undefined }));
    expect(rows(noDestination)[0]?.title).toBe('先攻 移动 2 张卡');
  });

  it('缺少路径或收到未知区域时不把内部字段写进标题', () => {
    const events = [
      move(1, { from: { zone: 'UNKNOWN_SOURCE' }, count: 1 }),
      move(2, { to: undefined, count: 2 }),
    ];
    expect(rows(events).map((row) => row.title)).toEqual(['先攻 移动 1 张卡', '先攻 移动 2 张卡']);
  });
});
