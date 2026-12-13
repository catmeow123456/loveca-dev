import { describe, expect, it } from 'vitest';
import type { AnyCardData } from '../../src/domain/entities/card';
import { CardType, GameEndReason, ZoneType } from '../../src/shared/types/enums';
import type { PublicEvent, PublicZoneRef, Seat } from '../../src/online/types';
import {
  formatPublicBattleLogEvent,
  formatPublicBattleLogEvents,
  isKeyPublicBattleLogEvent,
} from '../../client/src/lib/publicBattleLogFormatter';

const MATCH_ID = 'public-log-test';
const BASE_TIMESTAMP = Date.UTC(2026, 6, 2, 18, 30, 0);

const cardData = new Map<string, AnyCardData>();

for (const [cardCode, nameCn, cardType = CardType.MEMBER] of [
  ['PL!HS-bp5-008-R', '桂城泉'],
  ['PL!HS-sd1-006-SD', '安养寺姬芽'],
  ['PL!HS-bp1-003-SEC', '乙宗梢'],
  ['PL!HS-bp5-001-SEC', '日野下花帆'],
  ['PL!HS-bp5-019-L', '花结'],
  ['PL!-sd1-002-SD', '绚濑绘里'],
  ['PL!-sd1-001-SD', '我们的 LIVE 与你的 LIFE'],
  ['PL!SP-bp2-007-R', '米女梅'],
  ['PL!SP-test-discard', '弃置成本'],
  ['PL!SP-test-member', '加入目标'],
  ['PL!-sd1-019-SD', 'START:DASH!!', CardType.LIVE],
  ['PL!-bp3-014-N', '星空凛'],
  ['PL!N-bp1-002-R＋', '中须霞'],
  ['PL!-bp6-016-N', '东条希'],
  ['PL!HS-test-top', '回顶目标'],
  ['PL!S-cl1-001-CL', '高海千歌'],
  ['PL!N-bp7-031-L', 'Like a Treasure', CardType.LIVE],
] as const) {
  cardData.set(cardCode, {
    cardCode,
    name: nameCn,
    nameCn,
    cardType,
  } as AnyCardData);
}

function formatterOptions(viewerSeat: Seat | null = 'FIRST') {
  return {
    viewerSeat,
    getCardData: (cardCode: string) => cardData.get(cardCode),
    getSeatLabel: (seat: Seat) => (seat === 'FIRST' ? '测试管理员' : 'Test Player 1'),
  };
}

function fallbackFormatterOptions(viewerSeat: Seat | null = null) {
  return {
    viewerSeat,
    getCardData: (cardCode: string) => cardData.get(cardCode),
    getSeatLabel: (seat: Seat) => seat,
  };
}

function baseEvent(seq: number): Pick<PublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'> {
  return {
    eventId: `event-${seq}`,
    matchId: MATCH_ID,
    seq,
    timestamp: BASE_TIMESTAMP + seq * 100,
  };
}

function zone(zoneType: ZoneType, ownerSeat: Seat, index?: number): PublicZoneRef {
  return index === undefined ? { zone: zoneType, ownerSeat } : { zone: zoneType, ownerSeat, index };
}

function card(cardCode: string, publicObjectId = `obj-${cardCode}`) {
  return { cardCode, publicObjectId };
}

describe('全部日志的流程与宣言', () => {
  const resultStep = {
    ...baseEvent(545),
    type: 'SubPhaseStarted',
    source: 'PLAYER',
    subPhase: 'RESULT_SCORE_CONFIRM',
    activeSeat: 'FIRST',
  } as const;
  const scoreWindow = {
    ...baseEvent(546),
    type: 'WindowStatusChanged',
    source: 'PLAYER',
    status: 'UPDATED',
    windowType: 'SIMULTANEOUS_COMMIT',
    actingSeat: null,
    waitingSeats: ['FIRST', 'SECOND'],
    window: {
      status: 'UPDATED',
      windowType: 'SIMULTANEOUS_COMMIT',
      waitingSeats: ['FIRST', 'SECOND'],
      context: { privateCardId: 'never-show-this' },
    },
  } as const;
  const confirm = {
    ...baseEvent(547),
    type: 'PlayerDeclared',
    source: 'PLAYER',
    actorSeat: 'FIRST',
    declarationType: 'SCORE_SUBMITTED',
    publicValue: 5,
  } as const;

  it('按序合并相邻流程，保留确认记录和完整事件范围', () => {
    const events = [scoreWindow, confirm, resultStep];
    for (const viewer of ['FIRST', 'SECOND'] as const) {
      const options = formatterOptions(viewer);
      const all = formatPublicBattleLogEvents(events, { ...options, filter: 'ALL' });
      expect(all).toMatchObject([
        {
          eventIds: ['event-545', 'event-546'],
          seqLabel: '545-546',
          timestamp: resultStep.timestamp,
          keyEvent: false,
        },
        { eventIds: ['event-547'] },
      ]);
      expect(all[0]?.title).toContain('分数确认');
      expect(all[1]?.title).toContain('5 分');
      expect(JSON.stringify(all)).not.toMatch(
        /never-show-this|RESULT_SCORE_CONFIRM|SIMULTANEOUS_COMMIT/
      );
      expect(formatPublicBattleLogEvents(events, { ...options, filter: 'KEY' })).toEqual([]);
    }
  });

  it('跨对局、序号缺口和独立操作都不拼接，单条补取不依赖前一条事件', () => {
    const options = formatterOptions();
    for (const other of [
      { ...scoreWindow, ...baseEvent(547) },
      { ...scoreWindow, matchId: 'other-match' },
    ]) {
      const rows = formatPublicBattleLogEvents([resultStep, other], options);
      expect(rows).toEqual([
        formatPublicBattleLogEvent(resultStep, options),
        formatPublicBattleLogEvent(other, options),
      ]);
    }
    const declaration = {
      ...confirm,
      ...baseEvent(546),
      declarationType: 'ENERGY_STATE_TOGGLED',
      publicValue: 'never-show-this',
    };
    const rows = formatPublicBattleLogEvents(
      [resultStep, declaration, { ...scoreWindow, ...baseEvent(547) }],
      options
    );
    expect(rows.map((row) => row.seqLabel)).toEqual(['545', '546', '547']);
    expect(rows[1]?.title).toContain('测试管理员');
    expect(JSON.stringify(rows)).not.toMatch(/never-show-this|ENERGY_STATE_TOGGLED/);
  });

  it('未知区域不会把内部标识写进移动路径', () => {
    const view = formatPublicBattleLogEvent(
      {
        ...baseEvent(1),
        type: 'CardMovedPublic',
        source: 'PLAYER',
        count: 1,
        from: { zone: 'UNKNOWN_PRIVATE_VALUE', ownerSeat: 'FIRST' },
        to: zone(ZoneType.HAND, 'FIRST'),
      },
      formatterOptions()
    );
    expect(view.detail).toContain('未知区域');
    expect(JSON.stringify(view)).not.toContain('UNKNOWN_PRIVATE_VALUE');
  });

  it('海克斯宣言在两档日志保留原有主语和可见性，未知宣言不回显原始值', () => {
    const hextech = { ...confirm, declarationType: 'SELECT_HEXTECH', publicValue: 'private-id' };
    const unknown = { ...hextech, ...baseEvent(548), declarationType: 'FUTURE_COMMAND' };
    const all = formatPublicBattleLogEvents([hextech, unknown], formatterOptions());
    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({ title: '测试管理员确认海克斯选择', keyEvent: true });
    expect(JSON.stringify(all)).not.toMatch(/FUTURE_COMMAND|private-id/);
    expect(
      formatPublicBattleLogEvents([hextech, unknown], { ...formatterOptions(), filter: 'KEY' })
    ).toEqual([all[0]]);
  });
});

describe('回合与 LIVE 结算日志', () => {
  const turn = {
    ...baseEvent(10),
    type: 'PhaseStarted',
    source: 'PLAYER',
    actorSeat: 'SECOND',
    phase: 'ACTIVE_PHASE',
    activeSeat: 'FIRST',
    turnStart: 6,
  } as const;
  const firstScore = {
    ...baseEvent(547),
    type: 'PlayerDeclared',
    source: 'PLAYER',
    actorSeat: 'FIRST',
    declarationType: 'SCORE_SUBMITTED',
    publicValue: 5,
  } as const;
  const score = {
    ...firstScore,
    ...baseEvent(548),
    actorSeat: 'SECOND',
    publicValue: 2,
    liveScore: { turn: 6, scores: { FIRST: 5, SECOND: 2 } },
  } as const;
  const placement = {
    ...baseEvent(554),
    type: 'CardMovedPublic',
    source: 'PLAYER',
    actorSeat: 'SECOND',
    from: zone(ZoneType.LIVE_ZONE, 'FIRST'),
    to: zone(ZoneType.SUCCESS_ZONE, 'FIRST'),
    card: card('PL!-sd1-019-SD'),
    successLiveCount: 3,
  } as const;
  const result = {
    ...baseEvent(555),
    type: 'PhaseStarted',
    source: 'PLAYER',
    actorSeat: 'SECOND',
    phase: 'GAME_END',
    activeSeat: 'SECOND',
    matchResult: {
      turn: 6,
      winnerSeat: 'FIRST',
      reason: GameEndReason.VICTORY_CONDITION,
      successCounts: { FIRST: 3, SECOND: 0 },
    },
  } as const;
  const lastWindow = {
    ...baseEvent(556),
    type: 'WindowStatusChanged',
    source: 'PLAYER',
    windowType: 'SIMULTANEOUS_COMMIT',
    status: 'UPDATED',
    actingSeat: null,
    waitingSeats: [],
    window: null,
  } as const;

  it('区分回合、双方确认的得分、成功区张数和本局胜负，并保留终局收尾序号', () => {
    const events = [turn, firstScore, score, placement, result, lastWindow];
    expect(events.filter(isKeyPublicBattleLogEvent)).toEqual([turn, score, placement, result]);
    for (const viewer of ['FIRST', 'SECOND'] as const) {
      for (const filter of ['KEY', 'ALL'] as const) {
        const rows = formatPublicBattleLogEvents(events, {
          ...fallbackFormatterOptions(viewer),
          filter,
        });
        expect(rows.filter((row) => row.keyEvent).map((row) => row.seq)).toEqual([
          10, 548, 554, 555,
        ]);
        expect(rows[0]?.title).toContain('第 6 回合');
        const scores = rows.find((row) => row.seq === 548)!;
        expect(scores.title).toContain('LIVE 得分');
        expect(scores.detail).toBe('先攻 5 分，后攻 2 分');
        const placed = rows.find((row) => row.seq === 554)!;
        expect(placed.actorLabel).toBe('先攻');
        expect(placed.title).toContain('《START:DASH!!》放入成功 LIVE 区');
        expect(placed.detail).toContain('累计 3 张');
        expect(placed.cards).toMatchObject([placement.card]);
        const end = rows.at(-1)!;
        expect(end).toMatchObject({
          seqLabel: '555-556',
          eventIds: ['event-555', 'event-556'],
          actorLabel: '先攻',
        });
        expect(end.title).toContain('先攻赢得本局');
        expect(end.detail).toContain('先攻 3 张，后攻 0 张');
        if (filter === 'ALL') {
          expect(rows.find((row) => row.seq === 547)?.title).toContain('5 分');
          expect(placed.detail).toContain(
            viewer === 'FIRST' ? '你的成功 LIVE 区' : '对手的成功 LIVE 区'
          );
        }
      }
    }
  });

  it('成功 LIVE 入区标题和卡片共用原名，不把缺失的译名替换成卡号', () => {
    const live = cardData.get(placement.card.cardCode)!;
    const placed = formatPublicBattleLogEvent(placement, {
      ...fallbackFormatterOptions(),
      getCardData: () => ({ ...live, nameCn: live.cardCode, nameJp: 'START:DASH!!' }),
    });
    expect(placed.title).toContain('《START:DASH!!》放入成功 LIVE 区');
    expect(placed.cards[0]?.name).toBe('START:DASH!!');
  });

  it('对墙打同分或零分只公布比分，补取时无需从前文推断结果', () => {
    const tied = {
      ...score,
      declarationType: 'CONFIRM_SCORE',
      publicValue: 0,
      liveScore: { turn: 6, scores: { FIRST: 0, SECOND: 0 } },
    };
    const rows = formatPublicBattleLogEvents([tied], { ...formatterOptions(), filter: 'KEY' });
    expect(rows).toMatchObject([{ detail: '测试管理员 0 分，Test Player 1 0 分' }]);
    expect(rows[0]?.title).not.toMatch(/平局|胜/);
    const draw = {
      ...result,
      matchResult: { ...result.matchResult, reason: GameEndReason.DRAW, winnerSeat: null },
    };
    const [end] = formatPublicBattleLogEvents([draw], { ...formatterOptions(), filter: 'KEY' });
    expect(end?.title).toContain('平局');
    expect(end?.actorLabel).toBe('规则处理');
  });

  it('全部视图仅将紧邻的空步骤和已关闭窗口并入回合开始，关键视图保留原始序号', () => {
    const none = {
      ...baseEvent(11),
      type: 'SubPhaseStarted',
      source: 'PLAYER',
      actorSeat: turn.actorSeat,
      subPhase: 'NONE',
      activeSeat: 'FIRST',
    } as const;
    const closed = {
      ...lastWindow,
      ...baseEvent(12),
      actorSeat: turn.actorSeat,
      status: 'CLOSED',
      windowType: null,
    } as const;
    const events = [turn, none, closed];
    const options = formatterOptions();
    const [start] = formatPublicBattleLogEvents([turn], options);
    expect(formatPublicBattleLogEvents(events, options)).toMatchObject([
      {
        ...start,
        id: 'event-10|event-11|event-12',
        eventIds: ['event-10', 'event-11', 'event-12'],
        endSeq: 12,
        seqLabel: '10-12',
      },
    ]);
    expect(formatPublicBattleLogEvents(events, { ...options, filter: 'KEY' })).toEqual([start]);
    const separate: PublicEvent[][] = [
      [turn, none, { ...closed, ...baseEvent(13) }],
      [turn, none, { ...closed, matchId: 'another-match' }],
      [turn, { ...none, source: 'SYSTEM' }, closed],
      [turn, { ...none, actorSeat: 'FIRST' }, closed],
      [turn, none, { ...closed, source: 'SYSTEM' }],
      [turn, none, { ...closed, actorSeat: 'FIRST' }],
      [turn, none, { ...closed, status: 'OPENED', windowType: 'INSPECTION' }],
      [turn, none, { ...closed, waitingSeats: ['SECOND'] }],
      [turn, { ...none, subPhase: 'CHECK_TIMING' }, closed],
    ];
    for (const batch of separate) {
      expect(formatPublicBattleLogEvents(batch, options)[0]).toEqual(start);
    }
  });

  it('不根据单方确认、普通阶段或移动推断回合、累计和胜负，不跨缺口吞并窗口', () => {
    const ordinary = { ...turn, turnStart: undefined };
    const manual = { ...placement, successLiveCount: undefined };
    const key = formatPublicBattleLogEvents([ordinary, firstScore, manual], {
      ...formatterOptions(),
      filter: 'KEY',
    });
    expect(key.map((row) => row.seq)).toEqual([554]);
    expect(key[0]?.title + ' ' + key[0]?.detail).not.toMatch(/累计|回合|胜/);
    const hidden = { ...placement, card: undefined, count: 1 };
    const paired = formatPublicBattleLogEvents(
      [
        manual,
        { ...hidden, ...baseEvent(555) },
        { ...placement, ...baseEvent(556), successLiveCount: 4 },
      ],
      fallbackFormatterOptions()
    );
    expect(paired).toHaveLength(3);
    expect(paired[1]).toMatchObject({ cards: [], hiddenCardCount: 1 });
    expect(paired[1]?.title).not.toMatch(/START|未收录/);
    for (const other of [
      { ...lastWindow, ...baseEvent(557) },
      { ...lastWindow, matchId: 'next' },
    ]) {
      expect(formatPublicBattleLogEvents([result, other], formatterOptions())).toHaveLength(2);
    }
  });

  it('投降终局按已公布的胜者展示，不按成功区张数判定，全部保留原宣言', () => {
    const surrender = {
      ...firstScore,
      ...baseEvent(554),
      declarationType: 'SURRENDER',
      publicValue: undefined,
    };
    const won = {
      ...result,
      matchResult: {
        ...result.matchResult,
        reason: GameEndReason.OPPONENT_SURRENDER,
        winnerSeat: 'SECOND',
      },
    } as const;
    const events = [surrender, won, lastWindow];
    const key = formatPublicBattleLogEvents(events, { ...formatterOptions(), filter: 'KEY' });
    expect(key).toHaveLength(1);
    expect(key[0]?.title).toContain('Test Player 1赢得本局');
    expect(key[0]?.detail).toContain('提前结束（认输或判负）');
    const all = formatPublicBattleLogEvents(events, formatterOptions());
    expect(all.map((r) => r.seq)).toEqual([554, 555]);
    expect(all[0]?.title).toBe('测试管理员告负');
    expect(all[0]?.detail).toBe('认输或判负');
    const partial = formatPublicBattleLogEvents([surrender], {
      ...formatterOptions(),
      filter: 'KEY',
    });
    expect(partial[0]?.title).toBe('测试管理员告负');
  });
});

describe('public battle log formatter', () => {
  it('shows automatic Hextech rarity as a system event without attributing it to a player', () => {
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(1),
          type: 'HextechSelectionStarted',
          source: 'SYSTEM',
          turn: 3,
          rarity: 'GOLD',
        },
      ],
      formatterOptions()
    );
    expect(items[0]).toMatchObject({
      title: 'T3 海克斯选择',
      detail: '系统随机：金色海克斯',
      actorLabel: '规则处理',
      cards: [],
      keyEvent: true,
    });
  });
  it('formats acquired Hextech as a public source without card identities', () => {
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(1),
          type: 'HextechAcquired',
          source: 'SYSTEM',
          ownerSeat: 'FIRST',
          instanceId: 'hextech-1',
          definitionId: 'pot-of-greed',
          name: '强欲之壶',
          rulesText: '抽2张牌',
        },
      ],
      formatterOptions('SECOND')
    );
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('测试管理员 取得「强欲之壶」');
    expect(items[0].detail).toBe('抽2张牌');
    expect(items[0].cards).toEqual([]);
    expect(items[0].keyEvent).toBe(true);
  });

  it('formats actor and zone owner labels from the viewer perspective', () => {
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(1),
          type: 'CardMovedPublic',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          card: card('PL!HS-sd1-006-SD'),
          from: zone(ZoneType.HAND, 'FIRST'),
          to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
        },
      ],
      formatterOptions('FIRST')
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('测试管理员 将 1 张手牌放置入休息室');
    expect(items[0]?.detail).toBe('来源：你的手牌 -> 你的休息室');
    expect(items[0]?.title).not.toContain('FIRST');
    expect(items[0]?.detail).not.toContain('FIRST');
  });

  it('falls back to first or second seat labels instead of raw FIRST or SECOND', () => {
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(2),
          type: 'CardMovedPublic',
          source: 'SYSTEM',
          actorSeat: 'FIRST',
          count: 1,
          from: zone(ZoneType.ENERGY_DECK, 'FIRST'),
          to: zone(ZoneType.ENERGY_ZONE, 'FIRST'),
        },
      ],
      fallbackFormatterOptions(null)
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('规则处理：先攻放置 1 张能量');
    expect(items[0]?.detail).toBe('来源：先攻能量卡组 -> 先攻能量区');
    expect(items[0]?.title).not.toContain('FIRST');
    expect(items[0]?.detail).not.toContain('FIRST');
  });

  it('deduplicates adjacent revealed-and-moved plus derived public move events', () => {
    const from = zone(ZoneType.HAND, 'FIRST');
    const to = { ...zone(ZoneType.MEMBER_SLOT, 'FIRST'), slot: 'CENTER' };
    const revealedCard = card('PL!HS-bp5-008-R', 'obj-izumi');
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(18),
          type: 'CardRevealedAndMoved',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          card: revealedCard,
          from,
          to,
        },
        {
          ...baseEvent(19),
          type: 'CardMovedPublic',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          card: revealedCard,
          from,
          to,
        },
      ],
      formatterOptions('FIRST')
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.seqLabel).toBe('18');
    expect(items[0]?.title).toBe('测试管理员 登场「桂城泉」');
    expect(items[0]?.cards).toHaveLength(1);
  });

  it('folds private inspection movements and keeps interleaved public facts separate', () => {
    const inspectionMoves = [23, 25, 26, 27, 28].map((seq, index) => ({
      ...baseEvent(seq),
      type: 'CardMovedPublic' as const,
      source: 'PLAYER' as const,
      actorSeat: 'FIRST' as const,
      count: 1,
      from: zone(ZoneType.MAIN_DECK, 'FIRST', index),
      to: zone(ZoneType.INSPECTION_ZONE, 'FIRST', index),
    }));
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(22),
          type: 'CardsInspectedSummary',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          ownerSeat: 'FIRST',
          sourceZone: ZoneType.MAIN_DECK,
          count: 5,
        },
        inspectionMoves[0]!,
        {
          ...baseEvent(24),
          type: 'CardMovedPublic',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          card: card('PL!HS-sd1-006-SD', 'obj-hime'),
          from: zone(ZoneType.HAND, 'FIRST'),
          to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
        },
        ...inspectionMoves.slice(1),
      ],
      formatterOptions('FIRST')
    );

    expect(items).toHaveLength(2);
    expect(items[0]?.title).toBe('测试管理员 检视卡组顶 5 张');
    expect(items[0]?.seqLabel).toBe('22-23/25-28');
    expect(items[0]?.hiddenCardCount).toBe(5);
    expect(items[0]?.cards).toHaveLength(0);
    expect(items[1]?.title).toBe('测试管理员 将 1 张手牌放置入休息室');
  });

  it('folds inspection result moves and groups duplicate card chips by card code', () => {
    const events: PublicEvent[] = [
      {
        ...baseEvent(31),
        type: 'CardRevealedAndMoved',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        card: card('PL!HS-bp1-003-SEC', 'obj-kaho-1'),
        from: zone(ZoneType.INSPECTION_ZONE, 'FIRST', 0),
        to: zone(ZoneType.HAND, 'FIRST'),
      },
      ...[
        ['PL!HS-bp5-001-SEC', 'obj-kaho-2'],
        ['PL!HS-bp5-001-SEC', 'obj-kaho-3'],
        ['PL!HS-bp5-019-L', 'obj-hanayui'],
        ['PL!HS-bp5-008-R', 'obj-izumi'],
      ].map(([cardCode, publicObjectId], offset) => ({
        ...baseEvent(32 + offset),
        type: 'CardMovedPublic' as const,
        source: 'PLAYER' as const,
        actorSeat: 'FIRST' as const,
        card: card(cardCode!, publicObjectId!),
        from: zone(ZoneType.INSPECTION_ZONE, 'FIRST', offset + 1),
        to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
      })),
    ];

    const items = formatPublicBattleLogEvents(events, formatterOptions('FIRST'));

    expect(items).toHaveLength(1);
    expect(items[0]?.seqLabel).toBe('31-35');
    expect(items[0]?.title).toBe('测试管理员 处理检视结果');
    expect(items[0]?.detail).toBe('1 张加入手牌，4 张放置入休息室');
    expect(items[0]?.cards).toHaveLength(5);
    expect(
      items[0]?.cardGroups.find((group) => group.cardCode === 'PL!HS-bp5-001-SEC')?.count
    ).toBe(2);
  });

  it('公开登场的标题和卡片共用日文名回退，保留原标识和分组', () => {
    const member = card('PL!HS-sd1-006-SD', 'public-member');
    const event = {
      ...baseEvent(1),
      type: 'CardMovedPublic',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      card: member,
      from: zone(ZoneType.HAND, 'FIRST'),
      to: zone(ZoneType.MEMBER_SLOT, 'FIRST'),
    } as const;
    const format = (nameCn: string, nameJp: string) =>
      formatPublicBattleLogEvent(event, {
        ...fallbackFormatterOptions(),
        getCardData: () => ({ ...cardData.get(member.cardCode)!, nameCn, nameJp }),
      });
    const name = '安養寺姫芽';
    const view = { ...member, name, label: `${member.cardCode}「${name}」` };
    expect(format(' ', name)).toMatchObject({
      title: `先攻 登场「${name}」`,
      cards: [view],
      cardGroups: [{ name, count: 1, cards: [view] }],
    });
    expect(format(member.cardCode, member.publicObjectId).cards[0]?.name).toBe('未收录卡牌');
  });

  it('attributes each performance reveal to the LIVE owner when the other player advances', () => {
    const events: PublicEvent[] = [
      {
        ...baseEvent(57),
        type: 'CardRevealed',
        source: 'PLAYER',
        actorSeat: 'SECOND',
        card: card('PL!-sd1-019-SD'),
        from: zone(ZoneType.LIVE_ZONE, 'FIRST'),
        reason: 'PERFORMANCE_REVEAL',
      },
      {
        ...baseEvent(58),
        type: 'CardRevealed',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        card: card('PL!N-bp7-031-L'),
        from: zone(ZoneType.LIVE_ZONE, 'SECOND'),
        reason: 'PERFORMANCE_REVEAL',
      },
    ];
    for (const viewer of ['FIRST', 'SECOND'] as const) {
      for (const filter of ['KEY', 'ALL'] as const) {
        const items = formatPublicBattleLogEvents(events, {
          ...fallbackFormatterOptions(viewer),
          filter,
        });
        expect(items).toMatchObject([
          {
            actorLabel: '先攻',
            title: '先攻 翻开 LIVE《START:DASH!!》',
            detail: viewer === 'FIRST' ? '来源：你的LIVE 区' : '来源：对手的LIVE 区',
          },
          {
            actorLabel: '后攻',
            title: '后攻 翻开 LIVE《Like a Treasure》',
            detail: viewer === 'SECOND' ? '来源：你的LIVE 区' : '来源：对手的LIVE 区',
          },
        ]);
      }
    }
  });

  it('表演翻牌优先显示中文歌名，缺少译名时使用日文歌名，不能把标识当歌名', () => {
    const reveal = {
      ...baseEvent(1),
      type: 'CardRevealed',
      source: 'PLAYER',
      actorSeat: 'SECOND',
      card: card('PL!-sd1-019-SD'),
      from: zone(ZoneType.LIVE_ZONE, 'FIRST'),
      reason: 'PERFORMANCE_REVEAL',
    } as const;
    const live = cardData.get(reveal.card.cardCode)!;
    const title = (data?: AnyCardData) =>
      formatPublicBattleLogEvent(reveal, {
        ...fallbackFormatterOptions(),
        getCardData: () => data,
      }).title;
    expect(title({ ...live, nameJp: '日文名' })).toBe('先攻 翻开 LIVE《START:DASH!!》');
    expect(title({ ...live, nameCn: ' ', nameJp: ' 日文名 ' })).toBe('先攻 翻开 LIVE《日文名》');
    expect(title({ ...live, nameCn: ' ' })).toBe('先攻 公开 1 张卡');
    expect(
      title({ ...live, nameCn: reveal.card.cardCode, nameJp: reveal.card.publicObjectId })
    ).toBe('先攻 公开 1 张卡');
    expect(title()).toBe('先攻 公开 1 张卡');
  });

  it('表演时从 LIVE 区翻开成员仍按区主公开，不写成歌曲', () => {
    const event = {
      ...baseEvent(1),
      type: 'CardRevealed',
      source: 'PLAYER',
      actorSeat: 'SECOND',
      card: card('PL!HS-sd1-006-SD'),
      from: zone(ZoneType.LIVE_ZONE, 'FIRST'),
      reason: 'PERFORMANCE_REVEAL',
    } as const;
    expect(formatPublicBattleLogEvent(event, fallbackFormatterOptions())).toMatchObject({
      actorLabel: '先攻',
      title: '先攻 公开 1 张卡',
      cards: [{ name: '安养寺姬芽' }],
    });
  });

  it('keeps the acting player for other reveals and cross-player deck moves', () => {
    const reveal = {
      ...baseEvent(1),
      type: 'CardRevealed',
      source: 'PLAYER',
      actorSeat: 'SECOND',
      card: card('PL!-sd1-019-SD'),
      from: zone(ZoneType.LIVE_ZONE, 'FIRST'),
    } as const;
    const items = formatPublicBattleLogEvents(
      [
        reveal,
        {
          ...reveal,
          ...baseEvent(2),
          from: zone(ZoneType.MAIN_DECK, 'FIRST'),
          reason: 'PERFORMANCE_REVEAL',
        },
        {
          ...reveal,
          ...baseEvent(3),
          from: { zone: ZoneType.LIVE_ZONE },
          reason: 'PERFORMANCE_REVEAL',
        },
        {
          ...baseEvent(4),
          type: 'CardMovedPublic',
          source: 'PLAYER',
          actorSeat: 'SECOND',
          from: zone(ZoneType.MAIN_DECK, 'FIRST'),
          to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
          card: card('PL!HS-sd1-006-SD'),
        },
      ],
      fallbackFormatterOptions('FIRST')
    );
    expect(items).toHaveLength(4);
    for (const item of items) {
      expect(item.actorLabel).toBe('后攻');
      if (item.type === 'CardRevealed') expect(item.title).toBe('后攻 公开 1 张卡');
    }
  });

  it('keeps face-down live cards hidden while still showing the public count', () => {
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(59),
          type: 'CardMovedPublic',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          count: 2,
          from: zone(ZoneType.HAND, 'FIRST'),
          to: zone(ZoneType.LIVE_ZONE, 'FIRST'),
        },
      ],
      formatterOptions('FIRST')
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('测试管理员 盖放 2 张 LIVE');
    expect(items[0]?.cards).toHaveLength(0);
    expect(items[0]?.hiddenCardCount).toBe(2);
  });

  describe('draw summaries', () => {
    const result = card('PL!HS-bp5-008-R', 'result');
    const summary: Extract<PublicEvent, { type: 'CardEffectSummary' }> = {
      ...baseEvent(130),
      type: 'CardEffectSummary',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      abilityId: 'draw',
      sourceActionLabel: '登场',
      sourceCard: card('PL!S-cl1-001-CL'),
      effectKind: 'DRAW_THEN_DISCARD',
      summaryStatus: 'COMPLETED',
      summaryId: 'effect-one',
      movementBatchId: 'batch-one',
      recoveredCards: [],
      hiddenRecoveredCardCount: 0,
      noRecoveredCards: false,
      draw: {
        requestedCount: 2,
        actualCount: 2,
        discard: { requestedCount: 1, actualCount: 1, cards: [result] },
      },
    };
    const start: typeof summary = {
      ...summary,
      ...baseEvent(1),
      summaryStatus: 'STARTED',
      movementBatchId: undefined,
      draw: {
        requestedCount: 2,
        actualCount: 2,
        discard: { requestedCount: 1, actualCount: 0, cards: [] },
      },
    };
    const movement: Extract<PublicEvent, { type: 'CardMovedPublic' }> = {
      ...baseEvent(131),
      type: 'CardMovedPublic',
      source: 'SYSTEM',
      actorSeat: 'SECOND',
      from: zone(ZoneType.HAND, 'FIRST'),
      to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
      card: result,
      movementBatchId: 'batch-one',
    };
    const key = (events: PublicEvent[]) =>
      formatPublicBattleLogEvents(events, { ...formatterOptions('SECOND'), filter: 'KEY' });

    it('joins only the same resolution even with a long pause and a repeated ability', () => {
      const other = { ...start, ...baseEvent(2), summaryId: 'effect-two' };
      const rows = key([start, other, summary, movement]);
      expect(rows.map((i) => i.seq)).toEqual([2, 130]);
      expect(rows[0].detail).toContain('等待确认弃牌');
      expect(rows[1].detail).toBe('抽取 2 张卡，弃置 1 张手牌');
      expect(rows[1].cards.map((c) => c.publicObjectId)).toEqual([
        summary.sourceCard?.publicObjectId,
        'result',
      ]);
      expect(key([{ ...start, summaryId: undefined }, summary])).toHaveLength(2);
      expect(key([movement])).toHaveLength(1);
    });

    it('keeps an unrelated cost in the same batch and a repeat move in another batch', () => {
      const rows = key([
        summary,
        movement,
        { ...movement, ...baseEvent(132), card: card('PL!HS-bp5-008-R', 'cost') },
        { ...movement, ...baseEvent(133), movementBatchId: 'batch-two' },
        { ...movement, ...baseEvent(134), to: zone(ZoneType.MAIN_DECK, 'FIRST') },
      ]);
      expect(rows.map((row) => row.seq)).toEqual([130, 132, 133, 134]);
      expect(rows[1].cards[0].publicObjectId).toBe('cost');
    });

    it('omits a zero draw instruction and keeps the real discard and hidden count separate', () => {
      const [row] = key([
        {
          ...summary,
          sourceCard: undefined,
          sourceHidden: true,
          sourceActionLabel: '离场',
          draw: {
            requestedCount: 0,
            actualCount: 0,
            discard: { requestedCount: 2, actualCount: 1, cards: [] },
          },
        },
      ]);
      expect(row.title).toContain('离场效果（来源未公开）');
      expect(row.detail).toBe('弃置 1 张手牌（原定 2 张）');
      expect(row.hiddenCardCount).toBe(1);
      expect(row.cards).toEqual([]);
    });

    it('does not display a discard when only a draw was requested', () => {
      const [row] = key([
        { ...summary, effectKind: 'DRAW', draw: { requestedCount: 2, actualCount: 0 } },
      ]);
      expect(row.detail).toBe('未抽到卡（原定 2 张）');
      expect(row.cards).toHaveLength(1);
    });
  });

  describe('direct mill summaries', () => {
    const milledCards = [card('PL!HS-bp5-008-R', 'first'), card('PL!HS-bp5-008-R', 'second')];
    const summary: Extract<PublicEvent, { type: 'CardEffectSummary' }> = {
      ...baseEvent(11),
      type: 'CardEffectSummary',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      abilityId: 'direct-mill',
      effectKind: 'DIRECT_MILL_TOP',
      summaryStatus: 'COMPLETED',
      sourceCard: card('PL!S-cl1-001-CL'),
      sourceActionLabel: '登场',
      recoveredCards: [],
      hiddenRecoveredCardCount: 0,
      noRecoveredCards: false,
      requestedMillCount: 5,
      waitingRoomCardCount: 5,
      refreshCount: 2,
      movementBatchId: 'mill-1',
      milledCards,
    };
    const move: Extract<PublicEvent, { type: 'CardMovedPublic' }> = {
      ...baseEvent(12),
      type: 'CardMovedPublic',
      source: 'SYSTEM',
      card: milledCards[0],
      from: zone(ZoneType.MAIN_DECK, 'FIRST'),
      to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
      movementBatchId: 'mill-1',
    };

    it('uses the actual movement total across refreshes and keeps both public instances', () => {
      const [item] = formatPublicBattleLogEvents([summary], formatterOptions('SECOND'));
      expect(item).toMatchObject({
        title: '测试管理员 「高海千歌」登场效果',
        detail: '从卡组顶累计送入休息室 5 张卡，期间卡组刷新 2 次',
        hiddenCardCount: 0,
        effectSummary: {
          kind: 'DIRECT_MILL_TOP',
          milledCards,
          waitingRoomCardCount: 5,
          refreshCount: 2,
        },
      });
      expect(item.cards.map((c) => c.publicObjectId)).toEqual([
        summary.sourceCard?.publicObjectId,
        'first',
        'second',
      ]);
    });

    it('reports a partial LIVE success result without rounding up to the requested count', () => {
      const [item] = formatPublicBattleLogEvents(
        [
          {
            ...summary,
            source: 'SYSTEM',
            actorSeat: 'SECOND',
            sourceActionLabel: 'LIVE成功',
            sourceCard: card('PL!N-bp7-031-L'),
            requestedMillCount: 3,
            waitingRoomCardCount: 2,
            refreshCount: 0,
          },
        ],
        fallbackFormatterOptions()
      );
      expect(item.actorLabel).toBe('后攻');
      expect(item.title).toContain('「Like a Treasure」LIVE成功效果');
      expect(item.detail).toBe('将卡组顶 2 张卡送入休息室，原定 3 张');
    });

    it('does not infer hidden sources or fabricate movements on an empty deck', () => {
      const [item] = formatPublicBattleLogEvents(
        [
          {
            ...summary,
            sourceCard: undefined,
            sourceHidden: true,
            waitingRoomCardCount: 0,
            milledCards: [],
            refreshCount: 0,
          },
        ],
        formatterOptions()
      );
      expect(item.title).toContain('来源未公开');
      expect(item.detail).toBe('没有卡从卡组顶送入休息室');
      expect(item.cards).toEqual([]);
      expect(item.effectSummary?.sourceCard).toBeNull();
    });

    it('folds only the matching batch and direction, preserving other moves and rule events', () => {
      const events: PublicEvent[] = [
        summary,
        move,
        { ...move, ...baseEvent(13), to: zone(ZoneType.HAND, 'FIRST') },
        { ...move, ...baseEvent(14), from: zone(ZoneType.HAND, 'FIRST') },
        {
          ...baseEvent(15),
          type: 'DeckRefreshed',
          source: 'SYSTEM',
          ownerSeat: 'FIRST',
          movedCount: 2,
          mainDeckCountAfter: 2,
        },
        { ...move, ...baseEvent(101), type: 'CardRevealedAndMoved', card: milledCards[1] },
        { ...move, ...baseEvent(102), card: milledCards[1], movementBatchId: 'mill-2' },
        { ...move, ...baseEvent(103), movementBatchId: undefined },
      ];
      const key = formatPublicBattleLogEvents(events, { ...formatterOptions(), filter: 'KEY' });
      const all = formatPublicBattleLogEvents(events, { ...formatterOptions(), filter: 'ALL' });
      expect(key.map((item) => item.seq)).toEqual([11, 13, 14, 15, 102, 103]);
      expect(all.map((item) => item.seq)).toEqual(events.map((event) => event.seq));
    });

    it.each([undefined, '', ' '])(
      'does not fold with an invalid batch ID %s',
      (movementBatchId) => {
        const items = formatPublicBattleLogEvents(
          [
            { ...summary, movementBatchId },
            { ...move, movementBatchId },
          ],
          { ...formatterOptions(), filter: 'KEY' }
        );
        expect(items.map((item) => item.type)).toEqual(['CardEffectSummary', 'CardMovedPublic']);
      }
    );
  });

  it('folds only the recovered instance in its own batch, even if the opponent advances the reveal', () => {
    const recovered = card('PL!-sd1-001-SD', 'returned');
    const summary = {
      ...baseEvent(21),
      type: 'CardEffectSummary',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      abilityId: 'recover',
      effectKind: 'RECOVER_FROM_WAITING_ROOM',
      sourceActionLabel: '离场',
      sourceCard: card('PL!-sd1-002-SD'),
      summaryId: 'recovery:one',
      summaryStatus: 'COMPLETED',
      recoveryOutcome: 'RECOVERED',
      movementBatchId: 'batch:one',
      recoveredCards: [recovered],
      hiddenRecoveredCardCount: 0,
      noRecoveredCards: false,
    } as const;
    const move = {
      ...baseEvent(22),
      type: 'CardMovedPublic',
      source: 'PLAYER',
      actorSeat: 'SECOND',
      from: zone(ZoneType.WAITING_ROOM, 'FIRST'),
      to: zone(ZoneType.HAND, 'FIRST'),
      card: recovered,
      movementBatchId: 'batch:one',
    } as const;
    const events: PublicEvent[] = [
      summary,
      move,
      { ...move, ...baseEvent(23), card: card(recovered.cardCode, 'other-copy') },
      { ...move, ...baseEvent(24), movementBatchId: 'batch:two' },
      { ...move, ...baseEvent(25), movementBatchId: undefined },
    ];
    for (const viewer of ['FIRST', 'SECOND', null] as const) {
      const key = formatPublicBattleLogEvents(events, {
        ...formatterOptions(viewer),
        filter: 'KEY',
      });
      expect(key.flatMap((i) => i.eventIds)).toEqual([
        'event-21',
        'event-23',
        'event-24',
        'event-25',
      ]);
      expect(key[0]?.title).toContain('「绚濑绘里」离场效果');
      expect(key[0]?.detail).toBe('从休息室将 1 张卡加入手牌');
    }
  });

  it('keeps an invalidated recovery distinct from an optional skip and shows no recovered cards', () => {
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(1),
          type: 'CardEffectSummary',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          abilityId: 'RECOVER_FROM_WAITING_ROOM',
          effectKind: 'RECOVER_FROM_WAITING_ROOM',
          summaryStatus: 'COMPLETED',
          recoveryOutcome: 'TARGET_INVALID',
          sourceHidden: true,
          sourceActionLabel: '登场',
          recoveredCards: [],
          hiddenRecoveredCardCount: 0,
          noRecoveredCards: true,
        },
      ],
      { ...formatterOptions(), filter: 'KEY' }
    );
    expect(items[0]?.title).toContain('来源未公开');
    expect(items[0]?.detail).toContain('已不符合条件');
    expect(items[0]?.cards).toEqual([]);
  });

  it('prioritizes self-sacrifice recovery summaries in key mode while all mode keeps raw moves', () => {
    const source = card('PL!-sd1-002-SD', 'obj-eli');
    const recovered = card('PL!-sd1-001-SD', 'obj-live');
    const events: PublicEvent[] = [
      {
        ...baseEvent(71),
        movementBatchId: 'this-cost',
        type: 'CardMovedPublic',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        card: source,
        from: { ...zone(ZoneType.MEMBER_SLOT, 'FIRST'), slot: 'CENTER' },
        to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
      },
      {
        ...baseEvent(171),
        sourceCost: { kind: 'SEND_SOURCE_MEMBER_TO_WAITING_ROOM', movementBatchId: 'this-cost' },
        movementBatchId: 'this-recovery',
        recoveryOutcome: 'RECOVERED',
        type: 'CardEffectSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        abilityId: 'PL!-sd1-002-SD:activated-send-self-recover-member',
        effectKind: 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM',
        summaryStatus: 'COMPLETED',
        sourceCard: source,
        recoveredCards: [recovered],
        hiddenRecoveredCardCount: 0,
        noRecoveredCards: false,
      },
      {
        ...baseEvent(271),
        movementBatchId: 'this-recovery',
        type: 'CardMovedPublic',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        card: recovered,
        from: zone(ZoneType.WAITING_ROOM, 'FIRST'),
        to: zone(ZoneType.HAND, 'FIRST'),
      },
    ];

    const keyItems = formatPublicBattleLogEvents(events, {
      ...formatterOptions('FIRST'),
      filter: 'KEY',
    });
    const allItems = formatPublicBattleLogEvents(events, {
      ...formatterOptions('FIRST'),
      filter: 'ALL',
    });

    expect(keyItems).toHaveLength(1);
    expect(keyItems[0]?.type).toBe('CardEffectSummary');
    expect(keyItems[0]?.title).toBe('测试管理员 「绚濑绘里」起动效果');
    expect(keyItems[0]?.detail).toBe('将自身送入休息室支付费用，回收 1 张卡到手牌');
    expect(keyItems[0]?.effectSummary?.sourceCard?.cardCode).toBe('PL!-sd1-002-SD');
    expect(keyItems[0]?.effectSummary?.recoveredCards[0]?.cardCode).toBe('PL!-sd1-001-SD');

    expect(allItems.map((item) => item.type)).toEqual([
      'CardMovedPublic',
      'CardEffectSummary',
      'CardMovedPublic',
    ]);
    // 同一来源的另一笔费用即使紧挨着摘要，也不能误合并。
    const secondCost = { ...events[0]!, ...baseEvent(170), movementBatchId: 'other-cost' };
    const separate = formatPublicBattleLogEvents([...events, secondCost], {
      ...formatterOptions('FIRST'),
      filter: 'KEY',
    });
    expect(separate.flatMap((item) => item.eventIds)).toEqual(['event-170', 'event-171']);
  });

  it('formats self-sacrifice recovery summaries with no recovered target', () => {
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(81),
          sourceCost: { kind: 'SEND_SOURCE_MEMBER_TO_WAITING_ROOM', movementBatchId: 'paid' },
          recoveryOutcome: 'NO_TARGET',
          type: 'CardEffectSummary',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          abilityId: 'PL!-sd1-005-SD:activated-send-self-recover-live',
          effectKind: 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM',
          summaryStatus: 'COMPLETED',
          sourceCard: card('PL!-sd1-002-SD', 'obj-source'),
          recoveredCards: [],
          hiddenRecoveredCardCount: 0,
          noRecoveredCards: true,
        },
      ],
      formatterOptions('FIRST')
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('测试管理员 「绚濑绘里」起动效果');
    expect(items[0]?.detail).toBe('将自身送入休息室支付费用，休息室中没有符合条件的卡');
    expect(items[0]?.effectSummary?.noRecoveredCards).toBe(true);
    expect(items[0]?.effectSummary?.recoveredCards).toEqual([]);
  });

  it('prioritizes discard-look-top summaries in key mode while all mode keeps raw facts', () => {
    const source = card('PL!SP-bp2-007-R', 'obj-mei');
    const discardCost = card('PL!SP-test-discard', 'obj-cost');
    const selected = card('PL!SP-test-member', 'obj-selected');
    const events: PublicEvent[] = [
      {
        ...baseEvent(91),
        type: 'CardsInspectedSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        ownerSeat: 'FIRST',
        sourceZone: ZoneType.MAIN_DECK,
        count: 2,
      },
      {
        ...baseEvent(92),
        type: 'CardMovedPublic',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        count: 2,
        from: zone(ZoneType.MAIN_DECK, 'FIRST', 0),
        to: zone(ZoneType.INSPECTION_ZONE, 'FIRST', 0),
      },
      {
        ...baseEvent(93),
        type: 'CardMovedPublic',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        card: discardCost,
        from: zone(ZoneType.HAND, 'FIRST'),
        to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
      },
      {
        ...baseEvent(94),
        type: 'CardsInspectedSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        ownerSeat: 'FIRST',
        sourceZone: ZoneType.MAIN_DECK,
        count: 3,
      },
      {
        ...baseEvent(95),
        type: 'CardMovedPublic',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        count: 3,
        from: zone(ZoneType.MAIN_DECK, 'FIRST', 2),
        to: zone(ZoneType.INSPECTION_ZONE, 'FIRST', 2),
      },
      {
        ...baseEvent(96),
        type: 'CardEffectSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        abilityId: 'generic:discard-look-top-select-to-hand',
        effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
        summaryStatus: 'COMPLETED',
        sourceCard: source,
        recoveredCards: [],
        hiddenRecoveredCardCount: 0,
        noRecoveredCards: false,
        discardedCostCards: [discardCost],
        hiddenDiscardedCostCardCount: 0,
        inspectSourceZone: ZoneType.MAIN_DECK,
        requestedInspectCount: 5,
        actualInspectedCount: 5,
        selectedCards: [selected],
        hiddenSelectedCardCount: 0,
        noSelectedCards: false,
        waitingRoomCardCount: 4,
      },
      {
        ...baseEvent(97),
        type: 'CardMovedPublic',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        card: selected,
        from: zone(ZoneType.INSPECTION_ZONE, 'FIRST', 2),
        to: zone(ZoneType.HAND, 'FIRST'),
      },
      {
        ...baseEvent(98),
        type: 'CardMovedPublic',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        count: 4,
        from: zone(ZoneType.INSPECTION_ZONE, 'FIRST'),
        to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
      },
    ];

    const keyItems = formatPublicBattleLogEvents(events, {
      ...formatterOptions('FIRST'),
      filter: 'KEY',
    });
    const allItems = formatPublicBattleLogEvents(events, {
      ...formatterOptions('FIRST'),
      filter: 'ALL',
    });

    expect(keyItems).toHaveLength(1);
    expect(keyItems[0]?.type).toBe('CardEffectSummary');
    expect(keyItems[0]?.title).toBe('测试管理员 登场');
    expect(keyItems[0]?.detail).toBe('检视卡组顶 5 张，加入 1 张卡，余下 4 张放置入休息室');
    expect(keyItems[0]?.effectSummary?.sourceCard?.cardCode).toBe('PL!SP-bp2-007-R');
    expect(keyItems[0]?.effectSummary?.discardedCostCards[0]?.cardCode).toBe('PL!SP-test-discard');
    expect(keyItems[0]?.effectSummary?.selectedCards[0]?.cardCode).toBe('PL!SP-test-member');

    expect(allItems.length).toBeGreaterThan(1);
    expect(allItems.map((item) => item.type)).toContain('CardsInspectedSummary');
    expect(allItems.map((item) => item.type)).toContain('CardMovedPublic');
    expect(allItems.map((item) => item.type)).toContain('CardEffectSummary');
  });

  it('shows a discard-look-top started summary in key mode while hiding interim raw fragments', () => {
    const source = card('PL!SP-bp2-007-R', 'obj-mei-started');
    const discardCost = card('PL!SP-test-discard', 'obj-cost-started');
    const events: PublicEvent[] = [
      {
        ...baseEvent(111),
        type: 'CardEffectSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        abilityId: 'generic:discard-look-top-select-to-hand',
        effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
        summaryStatus: 'STARTED',
        sourceCard: source,
        sourceOrientationCost: 'WAITING',
        recoveredCards: [],
        hiddenRecoveredCardCount: 0,
        noRecoveredCards: false,
        discardedCostCards: [discardCost],
        hiddenDiscardedCostCardCount: 0,
        inspectSourceZone: ZoneType.MAIN_DECK,
        requestedInspectCount: 5,
        actualInspectedCount: 5,
        selectedCards: [],
        hiddenSelectedCardCount: 0,
        noSelectedCards: false,
        waitingRoomCardCount: 0,
      },
      {
        ...baseEvent(112),
        type: 'CardsInspectedSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        ownerSeat: 'FIRST',
        sourceZone: ZoneType.MAIN_DECK,
        count: 2,
      },
      {
        ...baseEvent(113),
        type: 'CardMovedPublic',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        count: 2,
        from: zone(ZoneType.MAIN_DECK, 'FIRST', 0),
        to: zone(ZoneType.INSPECTION_ZONE, 'FIRST', 0),
      },
      {
        ...baseEvent(114),
        type: 'CardMovedPublic',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        card: discardCost,
        from: zone(ZoneType.HAND, 'FIRST'),
        to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
      },
      {
        ...baseEvent(115),
        type: 'CardsInspectedSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        ownerSeat: 'FIRST',
        sourceZone: ZoneType.MAIN_DECK,
        count: 3,
      },
      {
        ...baseEvent(116),
        type: 'CardMovedPublic',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        count: 3,
        from: zone(ZoneType.MAIN_DECK, 'FIRST', 2),
        to: zone(ZoneType.INSPECTION_ZONE, 'FIRST', 2),
      },
    ];

    const keyItems = formatPublicBattleLogEvents(events, {
      ...formatterOptions('FIRST'),
      filter: 'KEY',
    });
    const allItems = formatPublicBattleLogEvents(events, {
      ...formatterOptions('FIRST'),
      filter: 'ALL',
    });

    expect(keyItems).toHaveLength(1);
    expect(keyItems[0]?.type).toBe('CardEffectSummary');
    expect(keyItems[0]?.detail).toBe('检视卡组顶 5 张，处理中');
    expect(keyItems[0]?.detail).not.toContain('未加入');
    expect(keyItems[0]?.detail).not.toContain('余下 0 张');
    expect(keyItems[0]?.effectSummary?.summaryStatus).toBe('STARTED');
    expect(keyItems[0]?.effectSummary?.sourceOrientationCost).toBe('WAITING');
    expect(allItems.length).toBeGreaterThan(1);
  });

  it('keeps only the completed discard-look-top summary in key mode when both statuses exist', () => {
    const source = card('PL!SP-bp2-007-R', 'obj-mei-both');
    const discardCost = card('PL!SP-test-discard', 'obj-cost-both');
    const selected = card('PL!SP-test-member', 'obj-selected-both');
    const startedSummary: PublicEvent = {
      ...baseEvent(121),
      type: 'CardEffectSummary',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      abilityId: 'generic:discard-look-top-select-to-hand',
      effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
      summaryStatus: 'STARTED',
      sourceCard: source,
      recoveredCards: [],
      hiddenRecoveredCardCount: 0,
      noRecoveredCards: false,
      discardedCostCards: [discardCost],
      hiddenDiscardedCostCardCount: 0,
      inspectSourceZone: ZoneType.MAIN_DECK,
      requestedInspectCount: 5,
      actualInspectedCount: 5,
      selectedCards: [],
      hiddenSelectedCardCount: 0,
      noSelectedCards: false,
    };
    const completedSummary: PublicEvent = {
      ...baseEvent(125),
      type: 'CardEffectSummary',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      abilityId: 'generic:discard-look-top-select-to-hand',
      effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
      summaryStatus: 'COMPLETED',
      sourceCard: source,
      recoveredCards: [],
      hiddenRecoveredCardCount: 0,
      noRecoveredCards: false,
      discardedCostCards: [discardCost],
      hiddenDiscardedCostCardCount: 0,
      inspectSourceZone: ZoneType.MAIN_DECK,
      requestedInspectCount: 5,
      actualInspectedCount: 5,
      selectedCards: [selected],
      hiddenSelectedCardCount: 0,
      noSelectedCards: false,
      waitingRoomCardCount: 4,
    };

    const keyItems = formatPublicBattleLogEvents(
      [
        startedSummary,
        {
          ...baseEvent(122),
          type: 'CardsInspectedSummary',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          ownerSeat: 'FIRST',
          sourceZone: ZoneType.MAIN_DECK,
          count: 5,
        },
        {
          ...baseEvent(123),
          type: 'CardMovedPublic',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          card: discardCost,
          from: zone(ZoneType.HAND, 'FIRST'),
          to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
        },
        completedSummary,
        {
          ...baseEvent(126),
          type: 'CardMovedPublic',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          card: selected,
          from: zone(ZoneType.INSPECTION_ZONE, 'FIRST'),
          to: zone(ZoneType.HAND, 'FIRST'),
        },
      ],
      { ...formatterOptions('FIRST'), filter: 'KEY' }
    );

    expect(keyItems).toHaveLength(1);
    expect(keyItems[0]?.type).toBe('CardEffectSummary');
    expect(keyItems[0]?.effectSummary?.summaryStatus).toBe('COMPLETED');
    expect(keyItems[0]?.detail).toBe('检视卡组顶 5 张，加入 1 张卡，余下 4 张放置入休息室');
  });

  it('does not hide unrelated nearby inspection facts after a started discard-look-top summary', () => {
    const source = card('PL!SP-bp2-007-R', 'obj-mei-budget');
    const discardCost = card('PL!SP-test-discard', 'obj-cost-budget');
    const events: PublicEvent[] = [
      {
        ...baseEvent(131),
        type: 'CardEffectSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        abilityId: 'generic:discard-look-top-select-to-hand',
        effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
        summaryStatus: 'STARTED',
        sourceCard: source,
        recoveredCards: [],
        hiddenRecoveredCardCount: 0,
        noRecoveredCards: false,
        discardedCostCards: [discardCost],
        hiddenDiscardedCostCardCount: 0,
        inspectSourceZone: ZoneType.MAIN_DECK,
        requestedInspectCount: 5,
        actualInspectedCount: 5,
        selectedCards: [],
        hiddenSelectedCardCount: 0,
        noSelectedCards: false,
      },
      {
        ...baseEvent(132),
        type: 'CardsInspectedSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        ownerSeat: 'FIRST',
        sourceZone: ZoneType.MAIN_DECK,
        count: 2,
      },
      {
        ...baseEvent(133),
        type: 'CardsInspectedSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        ownerSeat: 'FIRST',
        sourceZone: ZoneType.MAIN_DECK,
        count: 3,
      },
      {
        ...baseEvent(134),
        type: 'CardsInspectedSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        ownerSeat: 'FIRST',
        sourceZone: ZoneType.MAIN_DECK,
        count: 1,
      },
    ];

    const keyItems = formatPublicBattleLogEvents(events, {
      ...formatterOptions('FIRST'),
      filter: 'KEY',
    });

    expect(keyItems).toHaveLength(2);
    expect(keyItems[0]?.type).toBe('CardEffectSummary');
    expect(keyItems[1]?.type).toBe('CardsInspectedSummary');
    expect(keyItems[1]?.title).toBe('测试管理员 检视卡组顶 1 张');
  });

  it('formats discard-look-top summaries with no selected target', () => {
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(101),
          type: 'CardEffectSummary',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          abilityId: 'generic:discard-look-top-select-to-hand',
          effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
          summaryStatus: 'COMPLETED',
          sourceCard: card('PL!SP-bp2-007-R', 'obj-mei-no-select'),
          recoveredCards: [],
          hiddenRecoveredCardCount: 0,
          noRecoveredCards: false,
          discardedCostCards: [card('PL!SP-test-discard', 'obj-cost-no-select')],
          hiddenDiscardedCostCardCount: 0,
          inspectSourceZone: ZoneType.MAIN_DECK,
          requestedInspectCount: 5,
          actualInspectedCount: 5,
          selectedCards: [],
          hiddenSelectedCardCount: 0,
          noSelectedCards: true,
          waitingRoomCardCount: 5,
        },
      ],
      formatterOptions('FIRST')
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('测试管理员 登场');
    expect(items[0]?.detail).toBe('检视卡组顶 5 张，未加入，余下 5 张放置入休息室');
    expect(items[0]?.effectSummary?.selectedCards).toEqual([]);
    expect(items[0]?.effectSummary?.noSelectedCards).toBe(true);
  });

  it('hides hidden inspection-to-hand result moves covered by a completed summary in key mode', () => {
    const summary: PublicEvent = {
      ...baseEvent(141),
      type: 'CardEffectSummary',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      abilityId: 'LL-bp6-001:on-enter-look-top-six-take-two',
      effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
      summaryStatus: 'COMPLETED',
      sourceCard: card('LL-bp6-001-R＋', 'obj-ll-source'),
      sourceActionLabel: '登场',
      recoveredCards: [],
      hiddenRecoveredCardCount: 0,
      noRecoveredCards: false,
      discardedCostCards: [],
      hiddenDiscardedCostCardCount: 0,
      inspectSourceZone: ZoneType.MAIN_DECK,
      requestedInspectCount: 6,
      actualInspectedCount: 6,
      selectedCards: [],
      hiddenSelectedCardCount: 2,
      noSelectedCards: false,
      waitingRoomCardCount: 4,
    };
    const hiddenHandMoveA: PublicEvent = {
      ...baseEvent(142),
      type: 'CardMovedPublic',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      count: 1,
      from: zone(ZoneType.INSPECTION_ZONE, 'FIRST'),
      to: zone(ZoneType.HAND, 'FIRST'),
    };
    const hiddenHandMoveB: PublicEvent = {
      ...baseEvent(143),
      type: 'CardMovedPublic',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      count: 1,
      from: zone(ZoneType.INSPECTION_ZONE, 'FIRST'),
      to: zone(ZoneType.HAND, 'FIRST'),
    };

    const keyItems = formatPublicBattleLogEvents([summary, hiddenHandMoveA, hiddenHandMoveB], {
      ...formatterOptions('FIRST'),
      filter: 'KEY',
    });
    const allItems = formatPublicBattleLogEvents([summary, hiddenHandMoveA, hiddenHandMoveB], {
      ...formatterOptions('FIRST'),
      filter: 'ALL',
    });

    expect(keyItems).toHaveLength(1);
    expect(keyItems[0]?.type).toBe('CardEffectSummary');
    expect(keyItems[0]?.detail).toBe('检视卡组顶 6 张，加入 2 张卡，余下 4 张放置入休息室');
    expect(keyItems[0]?.hiddenCardCount).toBe(0);
    expect(keyItems[0]?.effectSummary?.selectedCards).toEqual([]);
    expect(keyItems[0]?.effectSummary?.hiddenSelectedCardCount).toBe(2);
    expect(allItems).toHaveLength(2);
    expect(allItems[1]?.type).toBe('PublicBattleLogGroup');
    expect(allItems[1]?.hiddenCardCount).toBe(2);
  });

  it('hides mixed public and hidden inspection-to-hand result moves by selected budget', () => {
    const selected = card('PL!SP-test-member', 'obj-selected-mixed');
    const summary: PublicEvent = {
      ...baseEvent(161),
      type: 'CardEffectSummary',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      abilityId: 'LL-bp6-001:on-enter-look-top-six-take-two',
      effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
      summaryStatus: 'COMPLETED',
      sourceCard: card('LL-bp6-001-R＋', 'obj-ll-source-mixed'),
      sourceActionLabel: '登场',
      recoveredCards: [],
      hiddenRecoveredCardCount: 0,
      noRecoveredCards: false,
      discardedCostCards: [],
      hiddenDiscardedCostCardCount: 0,
      inspectSourceZone: ZoneType.MAIN_DECK,
      requestedInspectCount: 6,
      actualInspectedCount: 6,
      selectedCards: [selected],
      hiddenSelectedCardCount: 1,
      noSelectedCards: false,
      waitingRoomCardCount: 4,
    };
    const publicHandMove: PublicEvent = {
      ...baseEvent(162),
      type: 'CardMovedPublic',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      card: selected,
      from: zone(ZoneType.INSPECTION_ZONE, 'FIRST'),
      to: zone(ZoneType.HAND, 'FIRST'),
    };
    const hiddenHandMove: PublicEvent = {
      ...baseEvent(163),
      type: 'CardMovedPublic',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      count: 1,
      from: zone(ZoneType.INSPECTION_ZONE, 'FIRST'),
      to: zone(ZoneType.HAND, 'FIRST'),
    };

    const keyItems = formatPublicBattleLogEvents([summary, publicHandMove, hiddenHandMove], {
      ...formatterOptions('FIRST'),
      filter: 'KEY',
    });

    expect(keyItems).toHaveLength(1);
    expect(keyItems[0]?.type).toBe('CardEffectSummary');
    expect(keyItems[0]?.detail).toBe('检视卡组顶 6 张，加入 2 张卡，余下 4 张放置入休息室');
    expect(keyItems[0]?.hiddenCardCount).toBe(0);
    expect(keyItems[0]?.effectSummary?.selectedCards).toEqual([
      expect.objectContaining({ publicObjectId: 'obj-selected-mixed' }),
    ]);
    expect(keyItems[0]?.effectSummary?.hiddenSelectedCardCount).toBe(1);
  });

  it('does not hide inspection-to-hand result moves beyond the selected budget', () => {
    const summary: PublicEvent = {
      ...baseEvent(171),
      type: 'CardEffectSummary',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      abilityId: 'LL-bp6-001:on-enter-look-top-six-take-two',
      effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
      summaryStatus: 'COMPLETED',
      sourceCard: card('LL-bp6-001-R＋', 'obj-ll-source-budget'),
      sourceActionLabel: '登场',
      recoveredCards: [],
      hiddenRecoveredCardCount: 0,
      noRecoveredCards: false,
      discardedCostCards: [],
      hiddenDiscardedCostCardCount: 0,
      inspectSourceZone: ZoneType.MAIN_DECK,
      requestedInspectCount: 6,
      actualInspectedCount: 6,
      selectedCards: [],
      hiddenSelectedCardCount: 1,
      noSelectedCards: false,
      waitingRoomCardCount: 5,
    };
    const coveredHandMove: PublicEvent = {
      ...baseEvent(172),
      type: 'CardMovedPublic',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      count: 1,
      from: zone(ZoneType.INSPECTION_ZONE, 'FIRST'),
      to: zone(ZoneType.HAND, 'FIRST'),
    };
    const unrelatedHandMove: PublicEvent = {
      ...baseEvent(173),
      type: 'CardMovedPublic',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      count: 1,
      from: zone(ZoneType.INSPECTION_ZONE, 'FIRST'),
      to: zone(ZoneType.HAND, 'FIRST'),
    };

    const keyItems = formatPublicBattleLogEvents([summary, coveredHandMove, unrelatedHandMove], {
      ...formatterOptions('FIRST'),
      filter: 'KEY',
    });

    expect(keyItems).toHaveLength(2);
    expect(keyItems[0]?.type).toBe('CardEffectSummary');
    expect(keyItems[1]?.type).toBe('PublicBattleLogGroup');
    expect(keyItems[1]?.title).toBe('测试管理员 从检视结果加入 1 张手牌');
  });

  it('formats no-cost look-top summaries with a source action label', () => {
    const source = card('PL!HS-bp2-013-N', 'obj-tsuzuri-leave');
    const selected = [
      card('PL!HS-test-live', 'obj-live-selected-a'),
      card('PL!HS-test-live', 'obj-live-selected-b'),
    ];
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(151),
          type: 'CardEffectSummary',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          abilityId: 'PL!HS-bp2-013-N:leave-stage-look-top-live',
          effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
          summaryStatus: 'COMPLETED',
          sourceCard: source,
          sourceActionLabel: '离场',
          recoveredCards: [],
          hiddenRecoveredCardCount: 0,
          noRecoveredCards: false,
          discardedCostCards: [],
          hiddenDiscardedCostCardCount: 0,
          inspectSourceZone: ZoneType.MAIN_DECK,
          requestedInspectCount: 5,
          actualInspectedCount: 5,
          selectedCards: selected,
          hiddenSelectedCardCount: 0,
          noSelectedCards: false,
          waitingRoomCardCount: 3,
        },
      ],
      formatterOptions('FIRST')
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('测试管理员 离场');
    expect(items[0]?.detail).toBe('检视卡组顶 5 张，加入 2 张卡，余下 3 张放置入休息室');
    expect(items[0]?.effectSummary?.sourceActionLabel).toBe('离场');
    expect(items[0]?.effectSummary?.sourceOrientationCost).toBeNull();
    expect(items[0]?.effectSummary?.discardedCostCards).toEqual([]);
    expect(items[0]?.effectSummary?.hiddenDiscardedCostCardCount).toBe(0);
    expect(items[0]?.effectSummary?.selectedCards).toHaveLength(2);
    expect(items[0]?.hiddenCardCount).toBe(0);
  });

  it('shows an arrange-inspected-deck-top started summary while hiding interim raw fragments in key mode', () => {
    const source = card('PL!-sd1-019-SD', 'obj-start-dash');
    const events: PublicEvent[] = [
      {
        ...baseEvent(201),
        type: 'CardEffectSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        abilityId: 'PL!-sd1-019-SD:live-success-start-dash',
        effectKind: 'ARRANGE_INSPECTED_DECK_TOP',
        summaryStatus: 'STARTED',
        sourceCard: source,
        sourceActionLabel: 'LIVE开始',
        recoveredCards: [],
        hiddenRecoveredCardCount: 0,
        noRecoveredCards: false,
        discardedCostCards: [],
        hiddenDiscardedCostCardCount: 0,
        inspectSourceZone: ZoneType.MAIN_DECK,
        requestedInspectCount: 3,
        actualInspectedCount: 3,
        selectedCards: [],
        hiddenSelectedCardCount: 0,
        noSelectedCards: false,
        waitingRoomCardCount: 0,
      },
      {
        ...baseEvent(202),
        type: 'CardsInspectedSummary',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        ownerSeat: 'FIRST',
        sourceZone: ZoneType.MAIN_DECK,
        count: 3,
      },
      {
        ...baseEvent(203),
        type: 'CardMovedPublic',
        source: 'PLAYER',
        actorSeat: 'FIRST',
        count: 3,
        from: zone(ZoneType.MAIN_DECK, 'FIRST', 0),
        to: zone(ZoneType.INSPECTION_ZONE, 'FIRST', 0),
      },
    ];

    const keyItems = formatPublicBattleLogEvents(events, {
      ...formatterOptions('FIRST'),
      filter: 'KEY',
    });
    const allItems = formatPublicBattleLogEvents(events, {
      ...formatterOptions('FIRST'),
      filter: 'ALL',
    });

    expect(keyItems).toHaveLength(1);
    expect(keyItems[0]?.title).toBe('测试管理员 LIVE开始');
    expect(keyItems[0]?.detail).toBe('检视卡组顶 3 张，排序中');
    expect(keyItems[0]?.effectSummary?.kind).toBe('ARRANGE_INSPECTED_DECK_TOP');
    expect(keyItems[0]?.effectSummary?.sourceActionLabel).toBe('LIVE开始');
    expect(allItems.length).toBeGreaterThan(keyItems.length);
    expect(allItems.map((item) => item.type)).toContain('CardsInspectedSummary');
  });

  it('formats a completed arrange-inspected-deck-top summary with top deck and waiting room counts', () => {
    const topCard = card('PL!HS-test-top', 'obj-arrange-top');
    const summary: PublicEvent = {
      ...baseEvent(211),
      type: 'CardEffectSummary',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      abilityId: 'PL!N-bp1-002:on-enter-look-top-three-arrange-to-top',
      effectKind: 'ARRANGE_INSPECTED_DECK_TOP',
      summaryStatus: 'COMPLETED',
      sourceCard: card('PL!-bp3-014-N', 'obj-rin-wait'),
      sourceActionLabel: '登场',
      sourceOrientationCost: 'WAITING',
      recoveredCards: [],
      hiddenRecoveredCardCount: 0,
      noRecoveredCards: false,
      discardedCostCards: [],
      hiddenDiscardedCostCardCount: 0,
      inspectSourceZone: ZoneType.MAIN_DECK,
      requestedInspectCount: 3,
      actualInspectedCount: 3,
      selectedCards: [topCard],
      hiddenSelectedCardCount: 1,
      noSelectedCards: false,
      waitingRoomCardCount: 1,
    };
    const topMove: PublicEvent = {
      ...baseEvent(212),
      type: 'CardMovedPublic',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      count: 2,
      from: zone(ZoneType.INSPECTION_ZONE, 'FIRST'),
      to: zone(ZoneType.MAIN_DECK, 'FIRST', 0),
    };
    const waitingMove: PublicEvent = {
      ...baseEvent(213),
      type: 'CardMovedPublic',
      source: 'PLAYER',
      actorSeat: 'FIRST',
      count: 1,
      from: zone(ZoneType.INSPECTION_ZONE, 'FIRST'),
      to: zone(ZoneType.WAITING_ROOM, 'FIRST'),
    };

    const keyItems = formatPublicBattleLogEvents([summary, topMove, waitingMove], {
      ...formatterOptions('FIRST'),
      filter: 'KEY',
    });
    const allItems = formatPublicBattleLogEvents([summary, topMove, waitingMove], {
      ...formatterOptions('FIRST'),
      filter: 'ALL',
    });

    expect(keyItems).toHaveLength(1);
    expect(keyItems[0]?.detail).toBe(
      '检视卡组顶 3 张，按顺序放回卡组顶 2 张，余下 1 张放置入休息室'
    );
    expect(keyItems[0]?.effectSummary?.selectedCards).toEqual([
      expect.objectContaining({ publicObjectId: 'obj-arrange-top' }),
    ]);
    expect(keyItems[0]?.effectSummary?.hiddenSelectedCardCount).toBe(1);
    expect(keyItems[0]?.effectSummary?.sourceOrientationCost).toBe('WAITING');
    expect(keyItems[0]?.hiddenCardCount).toBe(0);
    expect(allItems.length).toBeGreaterThan(1);
  });

  it('formats an all-top arrange summary without a waiting room tail', () => {
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(221),
          type: 'CardEffectSummary',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          abilityId: 'PL!-bp6-016:live-success-look-top-three-arrange-all',
          effectKind: 'ARRANGE_INSPECTED_DECK_TOP',
          summaryStatus: 'COMPLETED',
          sourceCard: card('PL!-bp6-016-N', 'obj-nozomi'),
          sourceActionLabel: 'LIVE成功',
          recoveredCards: [],
          hiddenRecoveredCardCount: 0,
          noRecoveredCards: false,
          discardedCostCards: [],
          hiddenDiscardedCostCardCount: 0,
          inspectSourceZone: ZoneType.MAIN_DECK,
          requestedInspectCount: 3,
          actualInspectedCount: 3,
          selectedCards: [],
          hiddenSelectedCardCount: 3,
          noSelectedCards: false,
          waitingRoomCardCount: 0,
        },
      ],
      formatterOptions('FIRST')
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('测试管理员 LIVE成功');
    expect(items[0]?.detail).toBe('检视卡组顶 3 张，按顺序放回卡组顶 3 张');
    expect(items[0]?.detail).not.toContain('休息室');
  });

  it('formats selecting zero cards back to deck top as all inspected cards entering waiting room', () => {
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(231),
          type: 'CardEffectSummary',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          abilityId: 'PL!-sd1-019-SD:live-success-start-dash',
          effectKind: 'ARRANGE_INSPECTED_DECK_TOP',
          summaryStatus: 'COMPLETED',
          sourceCard: card('PL!-sd1-019-SD', 'obj-start-dash-zero'),
          sourceActionLabel: 'LIVE成功',
          recoveredCards: [],
          hiddenRecoveredCardCount: 0,
          noRecoveredCards: false,
          discardedCostCards: [],
          hiddenDiscardedCostCardCount: 0,
          inspectSourceZone: ZoneType.MAIN_DECK,
          requestedInspectCount: 3,
          actualInspectedCount: 3,
          selectedCards: [],
          hiddenSelectedCardCount: 0,
          noSelectedCards: true,
          waitingRoomCardCount: 3,
        },
      ],
      formatterOptions('FIRST')
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.detail).toBe('检视卡组顶 3 张，未放回卡组顶，余下 3 张放置入休息室');
  });

  it('keeps hidden arrange-inspected-deck-top card identities concealed', () => {
    const secretCard = card('PL!HS-test-top', 'obj-secret-top');
    const items = formatPublicBattleLogEvents(
      [
        {
          ...baseEvent(241),
          type: 'CardEffectSummary',
          source: 'PLAYER',
          actorSeat: 'FIRST',
          abilityId: 'PL!HS-bp6-001:on-enter-look-stage-plus-two',
          effectKind: 'ARRANGE_INSPECTED_DECK_TOP',
          summaryStatus: 'COMPLETED',
          sourceCard: card('PL!N-bp1-002-R＋', 'obj-public-source'),
          sourceActionLabel: '登场',
          recoveredCards: [],
          hiddenRecoveredCardCount: 0,
          noRecoveredCards: false,
          discardedCostCards: [],
          hiddenDiscardedCostCardCount: 0,
          inspectSourceZone: ZoneType.MAIN_DECK,
          requestedInspectCount: 4,
          actualInspectedCount: 4,
          selectedCards: [],
          hiddenSelectedCardCount: 1,
          noSelectedCards: false,
          waitingRoomCardCount: 3,
        },
      ],
      formatterOptions('FIRST')
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.detail).toBe('检视卡组顶 4 张，按顺序放回卡组顶 1 张，余下 3 张放置入休息室');
    expect(items[0]?.cards).not.toContainEqual(expect.objectContaining(secretCard));
    expect(items[0]?.effectSummary?.selectedCards).toEqual([]);
    expect(items[0]?.effectSummary?.hiddenSelectedCardCount).toBe(1);
  });
});
