import { describe, expect, it } from 'vitest';
import { formatPublicBattleLogEvents } from '../../client/src/lib/publicBattleLogFormatter';
import { projectEnergyPlacementMoves } from '../../src/application/public-energy-placement';
import { SP_SD1_011_ACTIVATED_PAY_TWO_ENERGY_PLACE_WAITING_ENERGY_ABILITY_ID as TOMARI } from '../../src/application/card-effects/ability-ids';
import { createActivateAbilityCommand } from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { createCardInstance } from '../../src/domain/entities/card';
import { addAction, emitGameEvent, updatePlayer } from '../../src/domain/entities/game';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import { createEnergyPlacedByCardEffectEvent } from '../../src/domain/events/game-events';
import { createPublicObjectId } from '../../src/online/projector';
import type { PublicEvent, Seat } from '../../src/online/types';
import { CardType, GamePhase, OrientationState, ZoneType } from '../../src/shared/types/enums';
import { hanamaru, playEnergyPlacement, you } from '../helpers/energy-placement-log';
import { gameWith, member, stage, P1, P2 } from '../helpers/modifier-workflow-fixtures';

function play(data: typeof you, own: boolean, other: boolean, eligible = true) {
  const session = playEnergyPlacement(data, own, other, eligible);
  const events = session.getPublicEventsSince(0);
  const moves = events.filter(
    (e) => e.type === 'CardMovedPublic' && e.to?.zone === ZoneType.ENERGY_ZONE
  );
  const format = (viewerSeat: Seat, filter: 'KEY' | 'ALL') =>
    formatPublicBattleLogEvents(events, {
      getCardData: (code) => (code === data.cardCode ? data : undefined),
      getSeatLabel: (seat) => (seat === viewerSeat ? '我方' : '对方'),
      viewerSeat,
      filter,
    }).filter((row) => row.eventIds.some((id) => moves.some((m) => m.eventId === id)));
  return { session, events, moves, format };
}

describe('能量放置的公开移牌归因', () => {
  it('费用 7「鬼塚冬毬」直接起动时只记录新放置的能量，不计入支付费用的两张', () => {
    const source = member('PL!SP-sd1-011-SD', 'tomari', P1, { cost: 7 });
    const energies = ['cost1', 'cost2', 'placed'].map((id) =>
      createCardInstance({ cardType: CardType.ENERGY, cardCode: id, name: id }, P1, id)
    );
    const game = stage(gameWith([source, ...energies]), [source]);
    const state = updatePlayer(game, P1, (p) => ({
      ...p,
      energyDeck: { ...p.energyDeck, cardIds: ['placed'] },
      energyZone: addCardToStatefulZone(addCardToStatefulZone(p.energyZone, 'cost1'), 'cost2'),
    }));
    const session = createGameSession();
    session.restoreRuntimeState({
      authorityState: {
        ...state,
        isStarted: true,
        currentPhase: GamePhase.MAIN_PHASE,
        turnCount: 2,
      },
      currentPublicSeq: 0,
    });
    const result = session.executeCommand(
      createActivateAbilityCommand(P1, source.instanceId, TOMARI)
    );
    expect(result.success, result.error).toBe(true);
    const moves = session
      .getPublicEventsSince(0)
      .filter((e) => e.type === 'CardMovedPublic' && e.energyPlacement);
    expect(moves).toMatchObject([
      {
        card: { cardCode: 'placed' },
        energyPlacement: {
          sourceCard: { cardCode: source.data.cardCode },
          sourceActionLabel: '起动',
          orientation: OrientationState.WAITING,
        },
      },
    ]);
  });
  it.each([
    [true, true, '双方各放置 1 张待机能量', '双方各放置 1 张待机能量'],
    [false, true, '对方放置 1 张待机能量', '我方放置 1 张待机能量'],
    [true, false, '我方放置 1 张待机能量', '对方放置 1 张待机能量'],
  ] as const)(
    '费用 5「渡边曜」按实际获得能量的一方展示（己方 %s、对方 %s）',
    (own, other, first, second) => {
      const { session, events, moves, format } = play(you, own, other);
      expect(moves).toHaveLength(Number(own) + Number(other));
      for (const move of moves) {
        expect(move).toMatchObject({
          energyPlacement: {
            sourceCard: { publicObjectId: createPublicObjectId('source'), cardCode: you.cardCode },
            controllerSeat: 'FIRST',
            sourceActionLabel: '登场',
            orientation: OrientationState.WAITING,
          },
          movementBatchId: expect.any(String),
        });
      }
      expect(JSON.stringify(events)).not.toMatch(
        /hidden-|pendingAbilityId|ON_ENERGY_PLACED_BY_CARD_EFFECT/
      );
      for (const player of [P1, P2])
        expect(session.getPlayerRecoveryFrame(player, 0)!.publicEvents).toEqual(events);
      for (const [seat, detail] of [
        ['FIRST', first],
        ['SECOND', second],
      ] as const) {
        const key = format(seat, 'KEY');
        expect(key).toHaveLength(1);
        expect(key[0]).toMatchObject({
          actorLabel: seat === 'FIRST' ? '我方' : '对方',
          title: expect.stringContaining(`「${you.nameCn}」登场效果`),
          detail,
          eventIds: moves.map((m) => m.eventId),
          cards: [{ cardCode: you.cardCode }],
        });
        const all = format(seat, 'ALL');
        expect(all).toHaveLength(moves.length);
        expect(
          all.every((item) => item.detail?.includes('能量卡组') && item.detail.includes('能量区'))
        ).toBe(true);
        expect(all.flatMap((row) => row.cards.map((c) => c.cardCode)).sort()).toEqual(
          [...(own ? ['own'] : []), ...(other ? ['other'] : [])].sort()
        );
      }
    }
  );
  it('费用 5「国木田花丸」复用同一说明，未达到条件或卡组空时不生成放置记录', () => {
    const { format } = play(hanamaru, true, true);
    expect(format('FIRST', 'KEY')).toMatchObject([
      { detail: '我方放置 1 张待机能量', cards: [{ cardCode: hanamaru.cardCode }] },
    ]);
    for (const test of [
      play(you, false, false),
      play(you, true, true, false),
      play(hanamaru, true, true, false),
      play(hanamaru, false, true),
    ]) {
      expect(test.moves).toHaveLength(0);
      expect(test.format('FIRST', 'KEY')).toHaveLength(0);
    }
  });
});

describe('能量放置只关联证据完整的批次', () => {
  const before = gameWith([]);
  const sourceCard = { publicObjectId: createPublicObjectId('source'), cardCode: you.cardCode };
  function place(
    state: typeof before,
    pendingAbilityId: string,
    id: string,
    orientation = OrientationState.WAITING
  ) {
    const cause = {
      kind: 'CARD_EFFECT' as const,
      sourceCardId: 'source',
      playerId: P1,
      abilityId: 'test-auto',
      pendingAbilityId,
    };
    const event = createEnergyPlacedByCardEffectEvent(P1, [id], orientation, cause);
    return addAction(emitGameEvent(state, event), 'RESOLVE_ABILITY', P1, { ...cause });
  }
  function move(id: string, seq: number): Extract<PublicEvent, { type: 'CardMovedPublic' }> {
    return {
      type: 'CardMovedPublic',
      actorSeat: 'SECOND',
      source: 'SYSTEM',
      seq,
      timestamp: seq,
      eventId: `event-${seq}`,
      matchId: before.gameId,
      from: { zone: ZoneType.ENERGY_DECK, ownerSeat: 'FIRST' },
      to: { zone: ZoneType.ENERGY_ZONE, ownerSeat: 'FIRST' },
      card: { publicObjectId: createPublicObjectId(id), cardCode: 'energy' },
    };
  }
  const first = place(before, 'private-pending', 'a');
  const both = place(first, 'private-pending', 'b');
  const a = move('a', 1),
    b = move('b', 2);

  it('不合并不同结算、不同横竖或无来源的相邻移动，视图截断时只数可见部分', () => {
    const next = place(
      place(both, 'other-pending', 'c'),
      'other-pending',
      'd',
      OrientationState.ACTIVE
    );
    const raw = [a, move('manual', 3), b, move('c', 4), move('d', 5)];
    const projected = projectEnergyPlacementMoves(before, next, raw, 10, () => sourceCard);
    expect(projected.size).toBe(4);
    const events = raw.map((m) => ({ ...m, ...projected.get(m) }) as PublicEvent);
    expect(JSON.stringify(events)).not.toMatch(/pending|test-auto/);
    const options = {
      filter: 'KEY' as const,
      getCardData: () => you,
      getSeatLabel: (s: Seat) => s,
    };
    const rows = formatPublicBattleLogEvents(events, options);
    expect(rows.map((row) => row.eventIds)).toEqual([
      ['event-1', 'event-2'],
      ['event-3'],
      ['event-4'],
      ['event-5'],
    ]);
    expect(rows.map((row) => row.detail)).toEqual([
      '先攻放置 2 张待机能量',
      expect.stringContaining('能量卡组'),
      '先攻放置 1 张待机能量',
      '先攻放置 1 张活跃能量',
    ]);
    expect(rows[0]?.actorLabel).toBe('先攻');
    expect(formatPublicBattleLogEvents(events.slice(0, 1), options)[0]?.detail).toBe(
      '先攻放置 1 张待机能量'
    );
  });

  it('没有待结算编号时必须唯一匹配实际放置清单', () => {
    const cause = {
      kind: 'CARD_EFFECT' as const,
      playerId: P1,
      sourceCardId: 'source',
      abilityId: TOMARI,
    };
    const state = emitGameEvent(
      before,
      createEnergyPlacedByCardEffectEvent(P1, ['a'], OrientationState.WAITING, cause)
    );
    const action = (ids?: string[]) => ({ ...cause, placedEnergyCardIds: ids });
    const exact = addAction(state, 'RESOLVE_ABILITY', P1, action(['a']));
    const count = (next: typeof state) =>
      projectEnergyPlacementMoves(before, next, [a], 1, () => sourceCard).size;
    expect(count(exact)).toBe(1);
    expect(count(addAction(exact, 'RESOLVE_ABILITY', P1, action(['a'])))).toBe(0);
    for (const ids of [undefined, ['b'], ['a', 'b']])
      expect(count(addAction(state, 'RESOLVE_ABILITY', P1, action(ids)))).toBe(0);
  });

  it('来源不可见、证据缺失、实例重复、目标不符或已有专用摘要时均保留原移动', () => {
    const visible = () => sourceCard;
    const resolve = first.actionHistory[0]!;
    const withSummary = {
      ...first,
      actionHistory: [{ ...resolve, payload: { ...resolve.payload, publicEffectSummary: {} } }],
    };
    const wrongTarget = {
      ...a,
      from: { ...a.from!, ownerSeat: 'SECOND' as const },
      to: { ...a.to!, ownerSeat: 'SECOND' as const },
    };
    expect(projectEnergyPlacementMoves(before, first, [a], 1, () => undefined).size).toBe(0);
    expect(projectEnergyPlacementMoves(before, both, [a], 1, visible).size).toBe(0);
    expect(projectEnergyPlacementMoves(before, first, [a, a], 1, visible).size).toBe(0);
    expect(
      projectEnergyPlacementMoves(before, place(first, 'other', 'a'), [a], 1, visible).size
    ).toBe(0);
    expect(projectEnergyPlacementMoves(before, first, [wrongTarget], 1, visible).size).toBe(0);
    expect(projectEnergyPlacementMoves(before, withSummary, [a], 1, visible).size).toBe(0);
    expect(
      projectEnergyPlacementMoves(before, { ...first, actionHistory: [] }, [a], 1, visible).size
    ).toBe(0);
    expect(projectEnergyPlacementMoves(first, first, [a], 1, visible).size).toBe(0);
  });
});
