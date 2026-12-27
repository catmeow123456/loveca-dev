import { fade, pulse, glow, type C } from '../ren/light';
import { bulbs, gleam } from './optics';
import { shaft, type Room } from './drape';
import type { Pose } from './portrait';

// Same truss and the same two crystal lamps for both singers. A warm cue
// opens from stage left; the reply starts on the right after a brief cut.
export function curtain(room: Room, reply: boolean) {
  const { w, h, map, scale: u, seeded } = room;
  const footlights = bulbs(room, 39, 24 * u, (x, y, r, g, b) =>
    y > 0.72 && y < 0.876 && r > 188 && g > 109 && b > 90 ? g + r : 0
  );
  return (c: C, p: Pose, t: number) => {
    const open = fade(47, 536, t);
    const cut = reply ? fade(376, 536, t) * (1 - fade(597, 813, t)) : 0;
    const flare = pulse(t, reply ? 791 : 722, 118);
    const rise = fade(338, 924, t);
    c.save();
    c.globalAlpha *= (reply ? 0.374 : 0.092) + (0.34 - 0.233 * cut) * (1 - open) + 0.477 * cut;
    c.fillStyle = reply ? '#080925' : '#210719';
    c.fillRect(0, 0, w, h);
    c.restore();
    c.save();
    c.globalAlpha *= 1 - 0.95 * cut;
    for (const side of [-1, 1]) {
      const left = side < 0;
      const cool = left === reply;
      const color = cool ? '#ae9dff' : reply ? '#ff4581' : '#ffc37d';
      const crystal = map(left ? 0.132 : 0.869, 0.427);
      const key = map(left ? 0.316 : 0.686, 0.023);
      // The two hung lights sit outside the centre seam of the phone crop.
      key.x = left ? Math.min(key.x, w * 0.383) : Math.max(key.x, w * 0.617);
      const beam = { x: p.x + side * p.w * (0.69 - 0.847 * open + 0.488 * rise), y: h * 0.987 };
      const flow = fade(179, 619, t - (cool ? 170 : 0));
      // Overlap the beam's edges in the haze so there is no hard wedge
      // meeting the hair. The narrow core remains visible in the truss.
      for (let j = 0; j < 9; j++) {
        const q = j / 8;
        shaft(
          c,
          key,
          beam,
          (2.41 + q * q * 13) * u,
          (0.074 + 0.235 * q) * p.w,
          color,
          (0.114 + 0.065 * flare) * flow * (1 - 0.824 * q)
        );
      }
      glow(c, key.x, key.y, 104 * u, 94 * u, color, 0.371 + 0.412 * flow);
      glow(c, crystal.x, crystal.y, 121 * u, 186 * u, color, 0.217 + 0.38 * flow + 0.329 * flare);
      gleam(
        c,
        crystal,
        u * (21 + 8 * flare),
        color,
        pulse(t, cool ? 977 : 604, 149),
        -0.18 * side,
        1.82
      );
      glow(c, beam.x, h * 0.813, p.w * 0.587, h * 0.105, color, flow * 0.482);
    }
    for (const b of footlights) {
      const q = pulse(t, (reply ? 1 - b.x / w : b.x / w) * 442 + (reply ? 698 : 280), 119);
      if (q < 0.01) continue;
      const tone = reply ? '#eb92ff' : '#ffcd89';
      glow(c, b.x, b.y, 25 * u, 17 * u, tone, 0.92 * q);
      glow(c, b.x, b.y + 18 * u, 6 * u, 57 * u, tone, 0.56 * q);
    }
    glow(
      c,
      p.x,
      p.y,
      p.w * 0.874,
      p.h * 0.721,
      reply ? '#9055d5' : '#f697ca',
      0.216 + 0.585 * flare
    );
    for (const b of seeded.slice(0, 43)) {
      const v = fade(-255 + 422 * b.r, 1457 + 274 * b.r, t);
      const x = w * (b.x + 0.062 * Math.sin(v * 2.76 + b.phase));
      const y = h * (b.y * 0.83 + 0.16 - 0.28 * v * (b.f + 0.474));
      const energy = pulse(t, b.speed * 818 + 283, 223);
      if (b.i % 3 === 1)
        gleam(c, { x, y }, (6 + 11 * b.r) * u, '#ffd5f5', 0.781 * energy, 0.617, 0.546);
      else glow(c, x, y, 3 * u, 3.8 * u, '#ffd6ce', energy * 0.647);
    }
    c.restore();
  };
}
