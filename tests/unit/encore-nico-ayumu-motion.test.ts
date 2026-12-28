import { describe, expect, it } from 'vitest';
import { NICO_EVIDENCE_MS } from '../../client/src/lib/nicoEvidence';
import {
  evidenceLayout,
  evidenceMotion,
} from '../../client/src/components/game/nico-effects/evidenceMotion';
import { giftPose } from '../../client/src/components/game/kotori-ayumu-effects/ayumuGift';

describe('Nico’s evidence folder', () => {
  it.each([
    [1440, 900, 637, 552, 124, 173],
    [1440, 900, 686, 174, 173, 124],
    [390, 844, 222, 194, 66, 93],
    [320, 660, 5, 156, 79, 57],
  ])(
    'keeps the printed cost in the clear centre at %i × %i, left %i',
    (w, h, left, top, width, height) => {
      const layout = evidenceLayout({ left, top, width, height }, w, h);
      const { point, lens, scale, angle } = evidenceMotion(layout, layout.edge, 600, true);
      expect(lens.zoom).toBeGreaterThan(2);
      expect(lens.alpha).toBe(1);
      const dx = -51 + 102 * 0.9 - lens.x;
      const dy = -73 + 142.8 * 0.073 - lens.y;
      expect(Math.hypot(dx, dy) * lens.zoom).toBeLessThan(6);
      const x = point.x + scale * (lens.x * Math.cos(angle) - lens.y * Math.sin(angle));
      const y = point.y + scale * (lens.y * Math.cos(angle) + lens.x * Math.sin(angle));
      expect(Math.min(x, w - x, y, h - y)).toBeGreaterThan(40 * scale);
      expect(layout.below ? point.y > top + height : point.y < top).toBe(true);
    }
  );

  it('emphasizes a new kind only, but files both results within one cue', () => {
    const layout = evidenceLayout({ left: 100, top: 590, width: 125, height: 175 }, 1280, 900);
    const sample = (t: number, fresh: boolean) => evidenceMotion(layout, layout.edge, t, fresh);
    expect(sample(650, true).lens.discovery).toBeGreaterThan(0.95);
    expect(sample(1140, true).latch).toBeGreaterThan(0.95);
    expect(sample(900, false).fold).toBeGreaterThan(sample(900, true).fold);
    for (let t = 0; t <= NICO_EVIDENCE_MS; t += 16) {
      const m = sample(t, false);
      expect([m.lens.discovery, m.latch]).toEqual([0, 0]);
    }
    for (const fresh of [true, false]) {
      const m = sample(NICO_EVIDENCE_MS, fresh);
      expect([m.file, m.folder, m.receipt, m.light, m.lens.alpha]).toEqual([1, 0, 0, 0, 0]);
    }
  });
});

describe('Ayumu’s actual energy movement', () => {
  it.each([0, 90])(
    'finishes on the original %i° energy footprint and unwraps before landing',
    (rotation) => {
      const energy = { x: 232, y: 802, width: 36, rotation };
      const under = { x: 790, y: 637, width: 123, rotation: 0 };
      for (const returning of [true, false]) {
        const [from, to] = returning ? [under, energy] : [energy, under];
        const sample = (p: number) => giftPose(from, to, returning, p, 1440);
        for (const [p, target] of [
          [0, from],
          [1, to],
        ] as const) {
          const m = sample(p);
          expect(m.x).toBeCloseTo(target.x);
          expect(m.y).toBeCloseTo(target.y);
          expect(m.width).toBeCloseTo(target.width);
          expect(m.angle).toBeCloseTo(target.rotation);
          expect([m.alpha, m.contact]).toEqual([0, 0]);
        }
        expect(sample(0.4).fold).toBe(1);
        expect(sample(0.8).tie).toBe(returning ? 0 : 1);
        expect(sample(0.8).fold).toBe(returning ? 0 : 1);
      }
    }
  );

  it.each([
    [390, 158, 452, 152, 250, 70, 100],
    [1440, 50, 803, 708, 661, 127, 200],
  ])('separates both gifts before the tuck on a %ipx board', (w, x, y, tx, ty, width, gap) => {
    const sample = (i: number) =>
      giftPose(
        { x: x + i * 16, y, width: 36, rotation: 90 },
        { x: tx + i * gap, y: ty, width, rotation: 0 },
        false,
        0.5,
        w
      );
    const a = sample(0),
      b = sample(1);
    expect(Math.abs(a.x - b.x)).toBeGreaterThan((a.width + b.width) / 2);
  });
});
