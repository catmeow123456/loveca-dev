import { describe, expect, it } from 'vitest';
import { createHeartRequirement } from '../../src/domain/entities/card';
import { liveResolver } from '../../src/domain/rules/live-resolver';
import { HeartPool } from '../../src/domain/value-objects/heart';
import { CardType, HeartColor as H } from '../../src/shared/types/enums';

function song(cardId: string, required: Record<string, number>) {
  return {
    cardId,
    data: {
      cardCode: cardId,
      name: cardId,
      score: 1,
      cardType: CardType.LIVE as const,
      groupNames: [],
      requirements: createHeartRequirement(required),
    },
  };
}
const options = { paidHeartPreferences: new Map([['a', { color: H.PURPLE, minCount: 2 }]]) };
describe('逐首 LIVE 的实际用心', () => {
  it.each([false, true])(
    '另一首歌可用 ALL 补紫色需求，分配结果保留 ALL 身份，倒序 %s',
    (reverse) => {
      const songs = [song('a', { RAINBOW: 2 }), song('b', { PURPLE: 1, ORANGE: 1 })];
      const pool = new HeartPool(
        new Map([
          [H.PURPLE, 2],
          [H.ORANGE, 1],
          [H.RAINBOW, 1],
          [H.GREEN, 1],
        ])
      );
      const { judgments, remainingPool } = liveResolver.judgeMultipleLives(
        reverse ? songs.reverse() : songs,
        pool,
        { ...options, remainingHeartPreferences: [{ color: H.GREEN, minCount: 1 }] }
      );
      const paid = (id: string) => judgments.find((j) => j.liveCardId === id)!.heartAllocation!;
      expect(paid('a').get(H.PURPLE)).toEqual({ normal: 2, rainbow: 0 });
      expect(paid('b').get(H.PURPLE)).toEqual({ normal: 0, rainbow: 1 });
      expect(paid('b').get(H.ORANGE)).toEqual({ normal: 1, rainbow: 0 });
      expect(remainingPool.toArray()).toEqual([{ color: H.GREEN, count: 1 }]);
    }
  );
  it('ALL 不能补橙色需求，整组失败且不消费', () => {
    const pool = new HeartPool(
      new Map([
        [H.PURPLE, 2],
        [H.RAINBOW, 1],
      ])
    );
    const { judgments, remainingPool } = liveResolver.judgeMultipleLives(
      [song('a', { GRAY: 2 }), song('b', { ORANGE: 1 })],
      pool,
      options
    );
    expect(judgments.every((j) => !j.isSuccess && j.heartAllocation === null)).toBe(true);
    expect(remainingPool).toBe(pool);
  });
  it('无色需求只剩一个时，不能用多付的紫心触发加分', () => {
    const pool = new HeartPool(
      new Map([
        [H.PURPLE, 2],
        [H.GREEN, 1],
      ])
    );
    const { judgments, remainingPool } = liveResolver.judgeMultipleLives(
      [song('a', { GRAY: 1, GREEN: 1 })],
      pool,
      options
    );
    expect(judgments[0]!.heartAllocation?.get(H.PURPLE)).toEqual({ normal: 1, rainbow: 0 });
    expect(remainingPool.getColorCount(H.PURPLE)).toBe(1);
  });
});
