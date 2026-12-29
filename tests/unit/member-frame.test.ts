import { describe, expect, it, vi } from 'vitest';
import {
  cardPoint,
  rounded,
} from '../../client/src/components/game/song-animation/live-songs/paint';
import { appendCardFrame, frameTransform, type MemberFrame } from '../../client/src/lib/cardFrame';
import { flightFrame } from '../../client/src/lib/memberFlight';

const frame: MemberFrame = {
  style: {
    left: 30,
    top: 20,
    width: 100,
    height: 140,
    transform: 'rotateX(16deg)',
    borderRadius: 8,
  },
  corners: [
    { x: 0.1, y: 0 },
    { x: 1, y: 0 },
    { x: 0.9, y: 1 },
    { x: -0.1, y: 1 },
  ],
};

describe('member effect frames', () => {
  it('keeps LIVE lights on the same screen edges when a member is resting', () => {
    const box = { x: 110, y: 90, w: 200, h: 140 };
    const [tl, tr, br, bl] = frame.corners;
    const resting = { ...frame, corners: [tr, br, bl, tl] };
    for (const surface of [frame, resting]) {
      expect(cardPoint({ ...box, frame: surface }, -0.5, -0.5)).toEqual({ x: 30, y: 20 });
      expect(cardPoint({ ...box, frame: surface }, 0.5, 0.5)).toEqual({ x: 190, y: 160 });
    }
    expect(cardPoint(box, -0.5, -0.5)).toEqual({ x: 10, y: 20 });
  });

  it('uses the cropped song canvas for the glow and the original rectangle on a flat table', () => {
    const path = {
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      arcTo: vi.fn(),
      closePath: vi.fn(),
      roundRect: vi.fn(),
    };
    const ctx = path as unknown as CanvasRenderingContext2D;
    const box = { x: 110, y: 160, w: 200, h: 280 };
    rounded(ctx, { ...box, frame });
    expect(path.arcTo).toHaveBeenNthCalledWith(1, 30, 20, 210, 20, 8);
    expect(path.roundRect).not.toHaveBeenCalled();
    rounded(ctx, box, 2);
    expect(path.roundRect).toHaveBeenCalledWith(8, 18, 204, 284, 13);
  });

  it('adds a rounded hole in canvas coordinates without erasing the rest of the mask', () => {
    const path = { moveTo: vi.fn(), arcTo: vi.fn(), closePath: vi.fn(), roundRect: vi.fn() };
    const ctx = path as unknown as CanvasRenderingContext2D;
    appendCardFrame(ctx, 10, 20, 200, 280, 12, frame);
    expect(path.moveTo).toHaveBeenCalledWith(10, 160);
    expect(path.arcTo.mock.calls).toEqual([
      [30, 20, 210, 20, 8],
      [210, 20, 190, 300, 8],
      [190, 300, -10, 300, 8],
      [-10, 300, 30, 20, 8],
    ]);
    expect(path.closePath).toHaveBeenCalledOnce();
    expect(path.roundRect).not.toHaveBeenCalled();
    appendCardFrame(ctx, 10, 20, 200, 280, 12);
    expect(path.roundRect).toHaveBeenCalledWith(10, 20, 200, 280, 12);
  });

  it('retains the tabletop plane as a pulse ends', () => {
    const transform = frameTransform(frame);
    expect(transform?.({}, 'scale(1.02)')).toBe('rotateX(16deg) scale(1.02)');
    expect(transform?.({}, 'none')).toBe('rotateX(16deg)');
    expect(frameTransform(undefined)).toBeUndefined();
  });

  it('only turns a resting card once, including when the sprite is sized in a standing slot', () => {
    expect(flightFrame(frame, 0)).toBeUndefined();
    expect(flightFrame(frame, 0.5)?.corners[0]).toEqual({ x: 0.05, y: 0 });
    expect(flightFrame(frame, 1)?.corners).toEqual(frame.corners);
    const ratio = 1.4;
    const turned = flightFrame(frame, 1, true, ratio)!;
    turned.corners.forEach(({ x, y }, index) => {
      expect(0.5 - (y - 0.5) * ratio).toBeCloseTo(frame.corners[index].x);
      expect(0.5 + (x - 0.5) / ratio).toBeCloseTo(frame.corners[index].y);
    });
  });
});
