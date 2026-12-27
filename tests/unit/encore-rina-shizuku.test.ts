import { describe, expect, it, vi } from 'vitest';
import { OrientationState } from '../../src/shared/types/enums';
import { withRinaReturnGap } from '../../client/src/lib/rinaLiveSwap';
import { shizukuTiming } from '../../client/src/lib/shizukuRole';
import { getRoleCue } from '../../client/src/components/game/card-entrance/shizukuRoleCue';
import {
  drawRinaSignal,
  rinaScreen,
} from '../../client/src/components/game/card-entrance/rina-sec/rinaSignal';
import { rinaSecTiming } from '../../client/src/components/game/card-entrance/rina-sec/rinaSecTimeline';
import type { RinaSecLayout } from '../../client/src/components/game/card-entrance/rina-sec/rinaSecDrawing';

describe('Rina public LIVE swap', () => {
  it('holds the adjacent LIVE in its old slot until RETURN releases the public face', () => {
    const swap = {
      phase: 'RETURN',
      ownerSeat: 'FIRST',
      hostObjectId: 'rina',
      liveObjectId: 'old',
      liveCardCode: 'PL!N-bp1-025-L',
      liveIndex: 0,
    } as const;
    const held = new Set(['old']);
    const after = ['next'];
    expect(withRinaReturnGap(after, 'FIRST', swap, held)).toEqual([undefined, 'next']);
    expect(withRinaReturnGap(['left', 'right'], 'FIRST', { ...swap, liveIndex: 1 }, held)).toEqual([
      'left',
      undefined,
      'right',
    ]);
    expect(withRinaReturnGap(after, 'SECOND', swap, held)).toBe(after);
    expect(withRinaReturnGap(after, 'FIRST', swap, new Set())).toBe(after);
    expect(withRinaReturnGap(after, 'FIRST', { ...swap, phase: 'PLACE' }, held)).toBe(after);
    expect(withRinaReturnGap(after, 'FIRST', undefined, held)).toBe(after);
  });

  const seat: RinaSecLayout = {
    board: { x: 0, y: 0, width: 320, height: 680 },
    member: { x: 97, y: 173, width: 54, height: 76 },
    live: { x: 95, y: 116, width: 58, height: 41 },
    deck: { x: 252, y: 126, width: 33, height: 46 },
    waiting: { x: 252, y: 192, width: 33, height: 46 },
  };
  it.each([[], [24], [24, 166]].map((xs) => ({ xs })))(
    'keeps the same-column song and its occupied neighbours clear at 320px ($xs)',
    ({ xs }) => {
      const otherLives = xs.map((x) => ({ ...seat.live, x }));
      const { x, y, w } = rinaScreen({ ...seat, otherLives });
      expect(x - w / 2).toBeGreaterThanOrEqual(0);
      expect(x + w / 2).toBeLessThanOrEqual(seat.board.width);
      expect(y - w * 0.33).toBeGreaterThanOrEqual(0);
      expect(y + w * 0.33).toBeLessThanOrEqual(seat.board.height);
      for (const r of [seat.live, ...otherLives, seat.deck, seat.waiting]) {
        expect(
          x + w / 2 <= r.x ||
            x - w / 2 >= r.x + r.width ||
            y + w * 0.33 <= r.y ||
            y - w * 0.33 >= r.y + r.height
        ).toBe(true);
      }
    }
  );

  it('never paints a face on the deck and rebuilds only the chosen public face at the live slot', () => {
    const drawImage = vi.fn();
    const empty = () => {};
    const ctx = new Proxy(
      { drawImage, createRadialGradient: () => ({ addColorStop: empty }) },
      { get: (target, name): unknown => Reflect.get(target, name) ?? empty }
    ) as unknown as CanvasRenderingContext2D;
    const oldSong = {} as CanvasImageSource;
    const newSong = {} as CanvasImageSource;
    const { x, y, width, height } = seat.live;
    drawRinaSignal(ctx, seat, 0, oldSong);
    expect(drawImage).toHaveBeenCalledWith(oldSong, x, y, width, height);
    drawImage.mockClear();
    drawRinaSignal(ctx, seat, rinaSecTiming.oldArriveAt, oldSong);
    drawRinaSignal(ctx, seat, rinaSecTiming.newCueAt - 1, oldSong);
    expect(drawImage).not.toHaveBeenCalled();
    drawRinaSignal(ctx, seat, rinaSecTiming.newArriveAt, newSong);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(drawImage).toHaveBeenCalledWith(newSong, x, y, width, height);
  });
});

describe('Shizuku sleeve handoff', () => {
  it.each([OrientationState.ACTIVE, OrientationState.WAITING])(
    'closes the portrait before the rim reaches the %s host, then follows the real under-card',
    (orientation) => {
      const layout = {
        board: { left: 0, top: 0, width: 320, height: 680 },
        member:
          orientation === OrientationState.ACTIVE
            ? { left: 168, top: 173, width: 54, height: 76 }
            : { left: 157, top: 184, width: 76, height: 54 },
        waiting: { left: 252, top: 192, width: 33, height: 46 },
        stacked: { left: 176, top: 181, width: 54, height: 76 },
      };
      const frame = (t: number) => getRoleCue(layout, orientation, t);
      expect(frame(280)).toMatchObject({ projection: 1, shutter: 0 });
      expect(frame(680).shutter).toBe(1);
      for (const time of [1000, shizukuTiming.stackReveal + 50, shizukuTiming.role]) {
        const cue = frame(time);
        expect(cue).toMatchObject({ shutter: 1, projection: 0 });
        for (const key of ['x', 'y', 'width', 'height', 'rotation'] as const)
          expect(cue[key]).toBeCloseTo(cue.pile[key]);
      }
      expect(frame(shizukuTiming.role)).toMatchObject({ rim: 0, glow: 0, pile: { opacity: 1 } });
    }
  );
});
