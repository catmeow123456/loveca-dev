import { fade, glow, pulse, type C } from '../ren/light';
import { type Stage, type Room, point } from './drape';
import { gleam, bokeh, bulbs } from './optics';

// Balloon silhouettes and window reflections come from the empty parlor.
// Project them into the foreground at different depths without a second file.
const bunch = [
  [216, 341, 44, 62, 0.736, 0.312, -0.19],
  [75, 293, 73, 86, 0.592, 0.404, 0.071],
  [156, 386, 43, 58, 0.635, 0.592, 0.29],
  [1513, 142, 65, 74, 0.73, 0.402, -0.12],
  [1598, 205, 69, 78, 0.594, 0.329, 0.155],
  [75, 293, 73, 86, 0.623, 0.552, 0.317],
] as const;
function balloon(
  c: C,
  plate: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  angle: number,
  index: number
) {
  const [cx, cy, rx, ry] = bunch[index];
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(width, width * (ry / rx));
  c.strokeStyle = '#ffe0ab8c';
  c.lineWidth = 0.011;
  c.beginPath();
  c.moveTo(0, 0.953);
  c.bezierCurveTo(-0.213, 1.36, 0.19, 1.844, 0.107, 2.374);
  c.stroke();
  c.beginPath();
  c.moveTo(0, 1);
  c.bezierCurveTo(-0.741, 0.827, -1.278, -0.052, -0.747, -0.675);
  c.bezierCurveTo(-0.446, -1.086, 0.332, -1.12, 0.739, -0.667);
  c.bezierCurveTo(1.274, -0.097, 0.764, 0.776, 0, 1);
  c.clip();
  c.drawImage(plate, cx - rx, cy - ry, rx * 2, ry * 2, -1, -1, 2, 2);
  c.restore();
}
export function souvenir(r: Room): Stage {
  const { w, h, scale: u, map, seeded } = r;
  const lamps = bulbs(r, 43, u * 38, (x, y, red, g, b) =>
    red > 235 && g > 198 && b > 140 && y < 0.721 ? red + g : 0
  );
  const star = map(0.083, 0.124);
  return (c, f, _, p, t) => {
    const light = pulse(t, 866, 91);
    const opening = fade(0, 494, t);
    const capture = fade(84, 341, t) * (1 - fade(1166, 1378, t));
    const entrance = 1 - fade(0, 633, t);
    c.save();
    c.globalAlpha *= 0.35 * entrance + 0.174;
    c.fillStyle = '#52072f';
    c.fillRect(0, 0, w, h);
    c.restore();
    for (const l of lamps) {
      const on = pulse(t, 427 + 323 * Math.abs(0.5 - l.x / w), 135);
      glow(c, l.x, l.y, (15 + 17 * on) * u, 31 * u, '#ffb558', 0.264 + 0.63 * on + 0.31 * light);
      if (l.r > 0.521) gleam(c, l, u * (6 + 7 * l.f), '#fff0bf', on * 0.711, 0.179, 0.684);
    }
    glow(c, p.x, p.y, w * 0.414, h * 0.58, '#ffe0bd', 0.19 + 0.673 * light);
    gleam(c, star, u * 28, '#ffdb94', 0.39 + 0.61 * pulse(t, 465, 96), -0.279, 0.953);
    f.save();
    f.globalAlpha *= capture;
    for (const side of [-1, 1]) {
      const rim = point(p, 0.5 + side * 0.474, 0.451);
      glow(f, rim.x, rim.y, p.w * 0.113, p.h * 0.511, '#ff9b93', 0.397 * light);
    }
    if (r.original) {
      for (const [i, entry] of bunch.entries()) {
        const side = i < 3 ? -1 : 1;
        const [, , , , offset, y, angle] = entry;
        const wind = Math.sin(t * 0.00261 + 1.275 * i);
        const x = p.x + p.w * side * (offset - 0.049 + 0.037 * opening + 0.013 * wind);
        const height = p.y + p.h * (y - 0.5 + 0.089 * (1 - opening) + 0.022 * wind);
        f.save();
        f.globalAlpha *= 0.983 - r.phone * 0.813;
        balloon(
          f,
          r.original,
          x,
          height,
          p.w * [0.129, 0.134, 0.176, 0.163, 0.132, 0.155][i],
          angle + 0.082 * wind,
          i
        );
        f.restore();
      }
    }
    const lens = point(p, 0.069, 0.187);
    glow(f, lens.x, lens.y, p.w * 0.63, p.h * 0.349, '#fffef2', 0.286 * light);
    gleam(f, lens, p.h * 0.039, '#fffdf3', light, 0.036, 1.451);
    gleam(f, point(p, 0.827, 0.409), u * 19, '#ffed9b', pulse(t, 972, 109), -0.19, 0.831);
    gleam(f, point(p, 0.571, 0.472), u * 15, '#fff6d9', pulse(t, 1019, 126), 0.176, 0.7);
    for (const a of seeded.slice(0, 39)) {
      const side = a.i % 2 ? 1 : -1;
      const age = t * 0.001;
      const x =
        p.x + side * (0.311 * p.w + a.r * 0.409 * w + 0.028 * w * Math.sin(a.phase + age * 2.743));
      const y = h * (0.91 - 0.471 * a.f - 0.41 * (0.4 + a.a) * age);
      if (Math.abs(x - p.x) < p.w * 0.417 && y < p.y) continue;
      const front = a.r > 0.651;
      const ctx = front ? f : c;
      if (a.i % 6 === 1) bokeh(ctx, x, y, (13 + 24 * a.y) * u, '#fff4c8', 0.461);
      else {
        const angle = a.phase + age * 5.112;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle * 0.52);
        ctx.scale((3 + a.y * 6) * u, (6 + a.x * 9) * u);
        ctx.fillStyle = Math.sin(angle) > 0.21 ? '#ffffee' : a.i % 3 === 0 ? '#f792a9' : '#fecc65';
        ctx.globalAlpha *= opening * 0.867;
        ctx.fillRect(-0.451, -0.5, Math.abs(Math.cos(angle)) + 0.031, 1);
        ctx.restore();
      }
    }
    f.restore();
  };
}
