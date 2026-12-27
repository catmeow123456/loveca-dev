import { fade, glow, pulse, stops } from '../ren/light';
import { type Stage, type Room, point, shaft } from './drape';
import { gleam } from './optics';

// Cut the house, keep the singer. Open the outer pair as the hand comes
// forward, strike the two inner pairs in time with the end of the blink.
export function solo({ w, h, map, phone, scale: u, seeded }: Room): Stage {
  const lamps = [0.055, 0.122, 0.176].flatMap((x, i) =>
    [-1, 1].map((side) => ({
      start: map(side < 0 ? x : 1 - x, [0.093, 0.121, 0.143][i]),
      tone: side < 0 ? '#53bcff' : '#ff3b86',
      side,
      i,
    }))
  );
  const floor = map(0.361, 0.794).y;
  const steps = [0.759, 0.718, 0.681, 0.655].map((y) => map(0.4, y).y);
  return (c, f, _, p, t) => {
    const hush = fade(173, 486, t) * (1 - fade(634, 814, t));
    const hit = fade(669, 833, t) * (1 - fade(1095, 1371, t));
    const strong = pulse(t, 841, 122);
    const open = fade(397, 1129, t);
    c.save();
    c.globalAlpha *= 0.056 + 0.763 * hush;
    c.fillStyle = '#130625';
    c.fillRect(0, 0, w, h);
    c.restore();
    glow(c, p.x, h * 0.427, p.w * 0.837, p.h * 0.676, '#ed116a', 0.521 * hit);
    for (const { start, side, i, tone } of lamps) {
      const x = p.x + side * w * ((0.28 - 0.12 * phone) * open - 0.182 + i * 0.158);
      const lum = i === 0 ? 0.82 - 0.554 * hush : fade(664 + 34 * i, 810 + 36 * i, t) * 0.93;
      const end = { x, y: floor + h * 0.161 };
      shaft(c, start, end, u * 7, u * (67 + 52 * hit), tone, lum * 0.783);
      shaft(c, start, end, u * 2, u * (17 + 29 * hit), '#fff4e6', lum * 0.52);
      glow(c, start.x, start.y, 71 * u, 57 * u, tone, lum);
      gleam(c, start, 18 * u, '#ffeacf', lum * (0.56 + 0.44 * hit), -side * 0.065, 1.33);
      glow(c, x, floor, w * 0.119, h * 0.027, tone, 0.446 * lum);
      glow(c, x, floor + h * 0.035, w * 0.038, h * 0.241, tone, 0.47 * lum);
    }
    for (const [i, y] of steps.entries()) {
      const line = pulse(t, 737 + i * 55, 106);
      c.save();
      c.globalAlpha *= 0.85 * line;
      c.fillStyle = stops(c.createLinearGradient(0, 0, w, 0), [
        [0, '#f74ac800'],
        [0.248, '#ffe1df'],
        [0.5, '#fff7c7'],
        [0.758, '#ffb0be'],
        [1, '#d850b100'],
      ]);
      c.fillRect(0, y - u, w, 2 * u);
      c.restore();
      glow(c, p.x, y, w * 0.536, 17 * u, '#ff315a', 0.593 * line);
    }
    for (const a of seeded.slice(0, 33)) {
      const x = (a.i % 2 === 0 ? 0.5 : -0.5) * w * (0.44 + 0.51 * a.x) + p.x;
      const y = h * (a.y * 0.749 + 0.16 - 0.09 * open);
      glow(c, x, y, u * (1.5 + 3 * a.r), u * (1.5 + 3 * a.r), '#ffeafa', (0.5 + a.f * 0.46) * hit);
    }
    const hand = point(p, 0.19, 0.342),
      mic = point(p, 0.574, 0.351);
    glow(f, hand.x, hand.y, p.w * 0.197, p.h * 0.125, '#66e4ff', 0.23 * pulse(t, 564, 163));
    glow(f, mic.x, mic.y, p.w * 0.131, p.h * 0.137, '#ff92c4', 0.246 * strong);
    gleam(f, mic, u * 14, '#ffdeaf', 0.79 * strong, -0.047, 0.814);
  };
}
