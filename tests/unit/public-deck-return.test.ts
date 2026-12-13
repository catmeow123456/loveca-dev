import { describe, expect, it } from 'vitest';
import { projectDeckReturns } from '../../src/application/public-deck-return';
import { addAction, emitGameEvent, type GameState } from '../../src/domain/entities/game';
import { createWaitingRoomCardsMovedToMainDeckEvent as returned } from '../../src/domain/events/game-events';
import { describeEffectMoves, groupEffectMoves } from '../../src/online/effect-moves';
import { createPublicObjectId } from '../../src/online/projector';
import type { CardMovedPublicEvent } from '../../src/online/types';
import { ZoneType } from '../../src/shared/types/enums';
import { gameWith, P1, P2 } from '../helpers/modifier-workflow-fixtures';

const before = gameWith([]);
const cause = {
  kind: 'CARD_EFFECT' as const,
  playerId: P1,
  abilityId: 'internal-ability',
  sourceCardId: 'source',
  pendingAbilityId: 'internal-pending',
};
const source = { publicObjectId: createPublicObjectId('source'), cardCode: 'visible' };
const ids = ['b', 'a'];
const event = returned(P1, P1, ids, { kind: 'BOTTOM' }, cause);
const moved = emitGameEvent(before, event);
const resolved = addAction(moved, 'RESOLVE_ABILITY', P1, { ...cause, movedCardIds: ids });
function move(id: string, seq: number): CardMovedPublicEvent {
  return {
    type: 'CardMovedPublic',
    seq,
    timestamp: seq,
    eventId: 'move-' + seq,
    matchId: before.gameId,
    actorSeat: 'SECOND',
    source: 'PLAYER',
    from: { zone: ZoneType.WAITING_ROOM, ownerSeat: 'FIRST' },
    to: { zone: ZoneType.MAIN_DECK, ownerSeat: 'FIRST' },
    card: { publicObjectId: createPublicObjectId(id), cardCode: 'card-' + id },
  };
}
const a = move('a', 2);
const b = move('b', 3);
const raw = [a, b];
function project(state: GameState, events = raw, previous = before) {
  const projected = projectDeckReturns(previous, state, events, 2, () => source);
  return events.map((e) => ({ ...e, ...projected.get(e) }) as CardMovedPublicEvent);
}
describe('公开的休息室回库移动', () => {
  it('按规则事件分批，保留原公开顺序和未关联的手动移牌，不补齐被截断的记录', () => {
    const other = returned(P1, P1, ['c'], { kind: 'TOP' }, { ...cause, pendingAbilityId: 'other' });
    const next = addAction(emitGameEvent(resolved, other), 'RESOLVE_ABILITY', P1, {
      ...other.cause,
      movedCardId: 'c',
    });
    const events = project(next, [a, move('manual', 3), move('b', 4), move('c', 5)]);
    expect(events[1]!.deckReturn).toBeUndefined();
    const groups = groupEffectMoves(events);
    expect(groups.map((g) => g.map((e) => e.card.cardCode))).toEqual([
      ['card-a', 'card-b'],
      ['card-c'],
    ]);
    expect(describeEffectMoves(groups[0]!).detail).toBe('将休息室的 2 张卡放到主卡组底');
    expect(describeEffectMoves(groups[1]!).detail).toBe('将休息室的 1 张卡放到主卡组顶');
    expect(describeEffectMoves(groups[0]!.slice(1)).detail).toContain('1 张');
    expect(JSON.stringify(events)).not.toMatch(/internal-|movedCardIds|insertIndex/);
  });
  it('无关的能量费用不改变移牌性质，费用和结算描述同一次回库时只认一次费用', () => {
    const pay = (extra: Record<string, unknown>) =>
      addAction(resolved, 'PAY_COST', P1, { ...cause, ...extra });
    expect(project(pay({ energyCardIds: ['cost'] }))[0]?.deckReturn?.role).toBe('EFFECT');
    const paid = pay({ waitingRoomCardsMovedToMainDeckEventId: event.eventId, movedCardIds: ids });
    expect(project(paid).map((e) => e.deckReturn?.role)).toEqual(['COST', 'COST']);
    expect(
      project(pay({ waitingRoomCardsMovedToMainDeckEventId: 'different', movedCardIds: ids }))
    ).toEqual(raw);
  });
  it('直接起动只在确认窗口和移动清单同时吻合时关联', () => {
    const state = addAction(moved, 'RESOLVE_ABILITY', P1, {
      ...cause,
      pendingAbilityId: undefined,
      movedCardIds: ids,
    });
    const activeEffect = {
      ...cause,
      id: cause.pendingAbilityId,
      controllerId: P1,
      stepId: 'select',
      effectText: '',
      stepText: '',
      awaitingPlayerId: P1,
    };
    expect(project(state)).toEqual(raw);
    expect(project(state, raw, { ...before, activeEffect })[0]?.deckReturn?.role).toBe('EFFECT');
    expect(
      project(state, raw, { ...before, activeEffect: { ...activeEffect, id: 'different' } })
    ).toEqual(raw);
  });
  it('特殊登场核对事件编号。规则刷新、残缺、重复或不可见来源都不归因', () => {
    const shuffled = returned(P1, P1, ids, { kind: 'SHUFFLED_BOTTOM' }, cause);
    const played = addAction(emitGameEvent(before, shuffled), 'SPECIAL_MEMBER_PLAY', P1, {
      sourceCardId: cause.sourceCardId,
      waitingRoomToMainDeckEventId: shuffled.eventId,
      movedCardIds: ids,
    });
    const groups = groupEffectMoves(project(played));
    expect(describeEffectMoves(groups[0]!)).toMatchObject({
      label: '特殊登场',
      detail: '将休息室的 2 张卡混洗后放到主卡组底',
    });
    const refresh = returned(
      P1,
      P1,
      ids,
      { kind: 'SHUFFLED_BOTTOM' },
      { kind: 'RULE_ACTION', playerId: P1, ruleAction: 'REFRESH' }
    );
    expect(project(emitGameEvent(before, refresh))).toEqual(raw);
    expect(project(emitGameEvent(resolved, refresh))).toEqual(raw);
    expect(project(moved)).toEqual(raw);
    expect(project(resolved, [a])).toEqual([a]);
    expect(project(resolved, [a, b, b])).toEqual([a, b, b]);
    expect(project(addAction(moved, 'RESOLVE_ABILITY', P2, cause))).toEqual(raw);
    expect(
      project(addAction(moved, 'RESOLVE_ABILITY', P1, { ...cause, publicEffectSummary: {} }))
    ).toEqual(raw);
    expect(projectDeckReturns(before, resolved, raw, 2, () => undefined).size).toBe(0);
  });
  it('指定位置不公开实际插入下标或牌库长度', () => {
    const pos = returned(
      P1,
      P1,
      ['a'],
      { kind: 'POSITION', positionFromTop: 7, insertIndex: 2 },
      cause
    );
    const state = addAction(emitGameEvent(before, pos), 'RESOLVE_ABILITY', P1, {
      ...cause,
      movedCardId: 'a',
      insertIndex: 2,
      positionFromTop: 7,
    });
    const moves = project(state, [a]);
    expect(moves[0]?.deckReturn?.destination).toBe('POSITION');
    expect(JSON.stringify(moves)).not.toMatch(/insertIndex|positionFromTop/);
  });
});
