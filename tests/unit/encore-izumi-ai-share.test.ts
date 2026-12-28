import { describe, expect, it } from 'vitest';
import {
  advanceShares,
  queueShare,
  receiptCount,
  type Share,
} from '../../client/src/components/game/ai-effects/aiShareQueue';

const grant: Share = {
  key: 'ai:rina:1',
  sourceId: 'ai',
  targetId: 'rina',
  afterSeq: 10,
  throughSeq: 12,
};
const board = { viewerSeat: 'FIRST' } as const;
const entrance = {
  id: 'stage',
  objectIds: ['rina'],
  waitingSeats: ['FIRST', 'SECOND'],
  deadlineAt: 16000,
} as const;
const stage = { ...board, entrance };
const cover = { eventId: 'entrance:stage:rina:rina', objectId: 'rina' };
const move = { eventId: 'timeline:move', objectId: 'rina' };

describe('Ai only shares after the actual card reaches its slot', () => {
  it('survives the long entrance and releases once on impact, before the other ACK', () => {
    const pending = [queueShare(grant, stage, 0)];
    const mounting = advanceShares(pending, stage, [], 520, 10520);
    expect(mounting.ready).toHaveLength(0);
    const covered = advanceShares(mounting.waiting, stage, [cover], 2940, 12940);
    expect(covered.ready).toHaveLength(0);
    const impact = advanceShares(covered.waiting, stage, [], 3000, 13000);
    expect(impact.ready.map((l) => l.key)).toEqual([grant.key]);
    expect(advanceShares(impact.waiting, board, [], 3500, 13500).ready).toHaveLength(0);
  });

  it('waits for a matching public entrance even if the player has not yet mounted', () => {
    const pending = [queueShare(grant, stage, 0)];
    const loading = advanceShares(pending, stage, [], 2700, 12700);
    expect(loading.waiting).toHaveLength(1);
    const acknowledged = { ...board, entrance: { ...entrance, waitingSeats: ['SECOND'] as const } };
    expect(advanceShares(loading.waiting, acknowledged, [], 2900, 12900).ready).toHaveLength(1);
    expect(advanceShares(loading.waiting, board, [], 2900, 12900).ready).toHaveLength(1);
  });

  it('keeps only a real source or target entrance cover beyond the ordinary 2s budget', () => {
    const pending = [queueShare(grant, board, 0)];
    expect(advanceShares(pending, board, [move], 2459, 12459).waiting).toHaveLength(1);
    expect(advanceShares(pending, board, [move], 2460, 12460).waiting).toHaveLength(0);
    const local = { ...cover, objectId: 'ai' };
    const held = advanceShares(pending, board, [local], 2980, 12980);
    expect(advanceShares(held.waiting, board, [], 3010, 13010).ready).toHaveLength(1);
    expect(advanceShares(held.waiting, board, [local], 8000, 18000).waiting).toHaveLength(0);
    const unrelated = { ...board, entrance: { ...entrance, objectIds: ['other'] } };
    const ignored = [queueShare(grant, unrelated, 0)];
    expect(
      advanceShares(ignored, unrelated, [{ ...cover, objectId: 'other' }], 460, 10460).ready
    ).toHaveLength(1);
  });

  it('drops stale grants on timeout or replacement without a late receipt', () => {
    const pending = [queueShare(grant, stage, 0)];
    const replaced = { ...board, entrance: { ...entrance, id: 'later' } };
    expect(advanceShares(pending, replaced, [cover], 3000, 13000)).toEqual({
      waiting: [],
      ready: [],
    });
    expect(advanceShares(pending, stage, [cover], 6000, 16000)).toEqual({ waiting: [], ready: [] });
    expect(advanceShares(pending, board, [], 6001, 16001)).toEqual({ waiting: [], ready: [] });
  });

  it('preserves both sources but shows one combined receipt only for the same target and batch', () => {
    const second = { ...grant, sourceId: 'other-ai', key: 'other-ai:rina:1' };
    const later = { ...grant, key: 'ai:rina:2', afterSeq: 12, throughSeq: 14 };
    const ally = { ...grant, key: 'ai:ally:1', targetId: 'ally' };
    const both = [grant, second].map((link) => queueShare(link, board, 0));
    const { ready } = advanceShares(both, board, [], 460, 10460);
    expect(ready.map((l) => l.sourceId)).toEqual(['ai', 'other-ai']);
    expect(receiptCount(grant, [grant])).toBe(1);
    const flights = [...ready, later, ally];
    expect(flights.map((l) => receiptCount(l, flights))).toEqual([2, 0, 1, 1]);
    expect(receiptCount(second, [second])).toBe(1);
  });
});
