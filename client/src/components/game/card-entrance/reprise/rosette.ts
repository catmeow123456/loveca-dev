import type { EntranceMeshProfile } from '@/lib/cardEntranceProfiles';
import { armLandmark } from './rigidArm';
import { fade, glow, pulse } from '../ren/light';
import { point, type Stage, type Room } from './drape';
import { gleam, bulbs, bokeh } from './optics';

export function rosette(room: Room, mesh: EntranceMeshProfile): Stage {
  const { map, w, h, scale: u, seeded } = room;
  const gems = bulbs(room, 50, 26 * u, (x, y, r, g, b) =>
    r > 179 && g > 163 && (x < 0.36 || x > 0.644) ? r + g + 0.27 * b : 0
  );
  return (c, f, _, p, t) => {
    const turn = fade(-133, 1326, t);
    const light = pulse(t, 771, 247),
      show = fade(138, 676, t);
    c.save();
    c.globalAlpha *= 0.431 - 0.212 * show;
    c.fillStyle = '#120d32';
    c.fillRect(0, 0, w, h);
    c.restore();
    glow(c, p.x, p.y, p.w * 0.626, p.h * 0.588, '#5ed1ff', 0.352);
    for (const side of [-1, 1]) {
      const l = map(side < 0 ? 0.172 : 0.832, 0.275);
      const tint = side < 0 ? '#ff8e3b' : '#ed69b7';
      const q = pulse(t, side < 0 ? 345 : 696, 241);
      glow(c, l.x, l.y, u * 224, u * 241, tint, 0.43 + 0.496 * q);
      glow(c, l.x, l.y, u * 116, u * 73, '#ffea9b', 0.893 * q + 0.182);
      gleam(c, l, 31 * u, '#ffdeaa', 0.867 * q, 0.266, 1.35);
      for (let j = 0; j < 7; j++) {
        const a = (j - 2) * 0.123 + 0.28 * (turn - 0.5) - side * 0.167;
        const x = l.x + (j - 3) * u * 21 * Math.sin(a + side * 0.491);
        glow(
          c,
          x,
          h * 0.763,
          16 * u,
          144 * u,
          j % 2 ? tint : '#76e7fd',
          (0.137 + 0.242 * q) * show,
          a
        );
      }
    }
    for (const g of gems) {
      const q = pulse(t, 281 + g.r * 708 + 98 * g.f, 118);
      if (q > 0.093)
        gleam(
          c,
          g,
          u * (5 + 13 * g.f),
          g.f > 0.65 ? '#57ffff' : '#ffd59a',
          0.882 * q,
          g.phase,
          0.753
        );
    }
    for (const d of seeded.slice(0, 35)) {
      const x = w * (d.x + 0.066 * Math.sin(d.phase + turn * 4.07));
      const y = h * (d.y + 0.221 - (0.28 + 0.248 * d.speed) * turn);
      const s = u * (4 + 24 * d.r ** 3);
      const tint = d.i % 3 === 0 ? '#ffdd63' : d.i % 3 === 1 ? '#91f0ff' : '#ff72d1';
      if (d.i % 3 === 0) bokeh(c, x, y, s, tint, 0.313 + 0.083 * light);
      else {
        c.save();
        c.translate(x, y);
        c.rotate(d.phase + turn * 0.883);
        c.scale(s * (0.066 + 0.362 * Math.abs(Math.cos(4.19 * turn + d.phase))), s * 0.713);
        c.beginPath();
        c.moveTo(-1, 0);
        c.lineTo(0.181, -1);
        c.lineTo(1, 0.22);
        c.lineTo(-0.31, 1);
        c.closePath();
        c.fillStyle = tint + '98';
        c.fill();
        c.restore();
      }
    }
    // Crown first, then the bead above the rose in the right atlas panel.
    gleam(f, point(p, 0.338, 0.082), p.h * 0.024, '#fff16d', pulse(t, 437, 95), -0.261, 0.883);
    const at = armLandmark(mesh, p, t, (1288 - 1110) / 330, 270 / 1049);
    glow(f, at.x, at.y, p.w * 0.123, p.h * 0.143, '#ff4b38', 0.447 * light);
    gleam(f, at, p.h * 0.034, '#ffffa3', pulse(t, 748, 99), 0.381, 0.911);
    gleam(f, point(p, 0.555, 0.523), p.h * 0.026, '#fff6bd', pulse(t, 966, 79), -0.273, 0.68);
  };
}
