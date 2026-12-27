import { describe, expect, it } from 'vitest';
import { ENTRANCE_WAIT_LIMIT_MS } from '../../src/shared/card-entrance';
import { ENTRANCE_LOAD_TIMEOUT_MS } from '../../client/src/lib/cardEntranceAssets';
import { flowerLayout } from '../../client/src/components/game/song-animation/bokuhika/layout';
import {
  BOKUHIKA_STILL_MS,
  bokuhikaTiming,
  lightOrder,
} from '../../client/src/components/game/song-animation/bokuhika/timing';

describe('Bokuhika inlaid petals', () => {
  it('keeps the cast in fixed seats, with a compact light sequence for only the contributing names', () => {
    expect(lightOrder({ members: ['maki', 'eli', 'rin'], scoreBonus: 3 })).toEqual([
      -1, 0, -1, -1, 1, 2, -1, -1, -1,
    ]);
    expect(lightOrder({ members: [], scoreBonus: 0 })).toEqual(Array(9).fill(-1));
  });

  it('holds the final arrival before revealing the card and fits the existing barrier even on a cold load', () => {
    for (let count = 0; count <= 9; count++) {
      const timing = bokuhikaTiming(count);
      if (count) {
        expect(timing.release).toBeGreaterThan(
          timing.first + timing.stagger * (count - 1) + timing.fly
        );
      }
      expect(timing.duration).toBeGreaterThan(timing.release);
      expect(timing.all).toBe(count === 9);
      expect(ENTRANCE_LOAD_TIMEOUT_MS + timing.duration).toBeLessThan(ENTRANCE_WAIT_LIMIT_MS);
    }
    expect(bokuhikaTiming(9).duration).toBeGreaterThan(bokuhikaTiming(8).duration);
    expect(BOKUHIKA_STILL_MS).toBeLessThan(bokuhikaTiming(0).duration);
  });

  it.each([
    [320, 568],
    [390, 844],
    [430, 932],
    [768, 1024],
  ])('separates the lower portraits without changing their order in a %i × %i viewport', (w, h) => {
    const { bearings, rx, radius } = flowerLayout(w, h, 2);
    const angle = Array.from(bearings);
    expect(angle).toEqual([...angle].sort((a, b) => a - b));
    const x = (i: number) => Math.cos(angle[i]) * rx * 0.737;
    // The two bottom inlays need room for their complete square prints and a visible gap.
    expect(x(4) - x(5)).toBeGreaterThan(0.48 * radius);
    expect(x(4)).toBeCloseTo(-x(5), 3);
  });
  it('bounds the drawing buffer on a high-density screen without moving the physical card', () => {
    const normal = flowerLayout(1728, 994, 1);
    const retina = flowerLayout(1728, 994, 2);
    expect(retina.width * retina.height).toBeLessThan(2_770_000);
    expect(retina.cardW).toBe(normal.cardW);
    expect(retina.bearings).toEqual(normal.bearings);
  });
});
