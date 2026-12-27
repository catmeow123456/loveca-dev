import { drawRinaConnection } from '../rina-sec/rinaSecDrawing';
import { rinaSecTiming } from '../rina-sec/rinaSecTimeline';
import { glow, fade, pulse } from '../ren/light';
import { type Stage, type Room, point } from './drape';
import { gleam } from './optics';

// The old 640 ms connection and this stage use the same public start.
// The expanding dots are still behind the stage character as she arrives.
export function terminal(room: Room): Stage {
  const { w, h, map, scale: u, seeded } = room;
  const board = { x: 0, y: 0, width: w, height: h };
  const pixels = seeded.slice(0, 57).map((d) => ({
    x: Math.floor(d.x * 9),
    y: Math.floor(d.y * 22),
    side: d.i % 2 ? -1 : 1,
    delay: d.speed * 0.573,
    z: d.r,
  }));
  return (c, f, _, p, t) => {
    const age = t + rinaSecTiming.portraitAt;
    if (t < 339) {
      c.save();
      c.globalAlpha = 1 - fade(53, 203, t);
      drawRinaConnection(c, board, Math.max(0, age));
      c.restore();
    }
    if (t < 0) return;
    const opening = fade(0, 492, t);
    const smile = pulse(t, 869, 156);
    const col = ['#ff96da', '#85ffef'];
    c.save();
    c.globalAlpha *= 0.384 - 0.188 * opening;
    c.fillStyle = '#1e0f62';
    c.fillRect(0, 0, w, h);
    c.restore();
    for (const side of [-1, 1]) {
      const tint = col[side === 1 ? 1 : 0];
      const source = map(side < 0 ? 0.135 : 0.866, 0.621);
      const hit = pulse(t, side < 0 ? 486 : 861, 219);
      glow(c, source.x, source.y, w * 0.292, h * 0.442, tint, 0.371 + 0.498 * hit);
      const lamp = map(side < 0 ? 0.235 : 0.766, 0.266);
      gleam(c, lamp, 19 * u, tint, 0.95 * hit, -0.06, 0.443);
      glow(c, p.x + side * p.w * 0.33, p.y, p.w * 0.49, p.h * 0.618, tint, 0.23 + 0.33 * hit);
    }
    const unit = Math.min(w * 0.0178, 18 * u);
    for (const d of pixels) {
      const x = p.x + d.side * (Math.min(p.w * 0.411, w * 0.362) + unit * (d.x + d.z * 0.4));
      const y = p.y + (d.y - 11) * unit * 1.369;
      const q = pulse(t, 221 + d.delay * 846 + d.x * 49, 118 + 49 * d.z);
      const size = unit * (0.224 + 0.68 * d.z);
      const color = d.side > 0 ? '#a9fffb' : '#ffd5e5';
      if (q < 0.012) continue;
      glow(c, x, y, size * 1.85, size * 1.85, color, q * 0.64);
      c.save();
      c.globalAlpha *= q * 0.92;
      c.fillStyle = color;
      c.fillRect(x - size * 0.5, y - size * 0.5, size, size);
      c.restore();
    }
    // Two rows of reflected pixels travel along the cuffs. No extra face.
    const a = point(p, 0.263, 0.309),
      b = point(p, 0.765, 0.417);
    for (const [at, color, time] of [
      [a, col[0], 537],
      [b, col[1], 878],
    ] as const) {
      const q = pulse(t, time, 107);
      glow(f, at.x, at.y, p.w * 0.13, p.h * 0.091, color, 0.376 * q);
      gleam(f, at, u * 17, color, 0.841 * q, -0.146, 0.613);
    }
    const hat = point(p, 0.458, 0.076);
    gleam(f, hat, p.h * 0.032, '#b9ffff', smile * 0.84, -0.333, 0.723);
  };
}
