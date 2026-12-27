import {
  glow,
  fade,
  pulse,
  curve,
  ribbon,
  mix,
  clamp,
  stops,
  type Point,
} from '@/components/game/card-entrance/ren/light';
import { point, type Stage, type Room } from './drape';
import type { Pose } from './portrait';
import { gleam, bulbs, water } from './optics';

// Attached to the hand layer, following both pivots used by the existing rig.
function starAt(p: Pose, t: number) {
  if (!p.animated) return point(p, 0.546, 0.081);
  const move = (x: number, y: number, a: number, b: number, r: number) => {
    const dx = ((x - a) * p.w) / p.h,
      dy = y - b;
    return {
      x: a + ((dx * Math.cos(r) - dy * Math.sin(r)) * p.h) / p.w,
      y: b + dx * Math.sin(r) + dy * Math.cos(r),
    };
  };
  const d = fade(20, 532, t),
    f = move(0.546, 0.087, 0.902, 0.226, mix(-0.032, 0.079, fade(115, 759, t)));
  const z = move(f.x, f.y, 0.61, 0.72, 0.0135 * d);
  return point(p, z.x, z.y - 0.0011 * d - 0.006);
}

// Fine vertical filaments of the aurora soften into one bank. Build the
// translucent texture once, move only a fraction of the width of the sky.
function silk() {
  const film = document.createElement('canvas');
  film.width = 880;
  film.height = 292;
  const c = film.getContext('2d')!;
  for (let x = 0; x < 880; x += 1) {
    const q = x / 880;
    const crest =
      174 + Math.sin(12 * q + 2) * 23 + Math.sin(24 * q + 3) * 10 + Math.cos(q * 35) * 5;
    const h = (0.68 + 0.23 * Math.sin(q * 29 + 0.4) + 0.071 * Math.sin(121 * q)) * 158;
    const fibre = 0.47 + 0.22 * Math.sin(q * 332) + 0.31 * Math.sin(q * 1127);
    c.globalAlpha = Math.max(0.08, (0.58 + 0.41 * fibre) * Math.sin(Math.PI * q));
    c.fillStyle = stops(c.createLinearGradient(0, crest - h, 0, crest + 43), [
      [0, '#504ed000'],
      [0.39, '#496aff1f'],
      [0.69, '#2bcafb60'],
      [0.8, '#a6fdfaa8'],
      [0.87, '#28d3efa5'],
      [1, '#53aff400'],
    ]);
    c.fillRect(x, 0, 1, 292);
  }
  return film;
}
export function lake(room: Room): Stage {
  const { w, h, map, seeded, u } = room;
  const stars = bulbs(room, 26, Math.max(12, 51 * u), (x, y, r, g, b) =>
    y < 0.492 && b > 135 && b > r && (x < 0.35 || x > 0.65) ? g / 255 : 0
  );
  const aurora = silk();
  const lakeLine = map(0.2, 0.643).y;
  const lilies = [map(0.111, 0.692), map(0.179, 0.719), map(0.942, 0.714)];
  return (back, front, env, p, t) => {
    const phase = t * 0.001,
      burst = pulse(t, 630, 108);
    const spread = pulse(t, 910, 317);
    const a = 1 - fade(1228, 1392, t);
    const u = Math.min(p.h * 0.00146, env.u * 1.57);
    glow(back, p.x, p.y, p.w * 0.89, p.h * 0.677, '#031034', 0.44);
    back.save();
    back.translate(w * (0.5 - 0.057 * phase), h * (0.29 + 0.046 * phase));
    back.rotate(-Math.atan2(h * 0.603, w));
    back.globalAlpha *= 0.285 + 0.387 * pulse(t, 686, 342);
    back.drawImage(aurora, -w * 0.91, -h * 0.36, w * 1.91, h * 0.61);
    back.restore();
    for (const s of stars) {
      const e = pulse(t, 250 + 886 * s.f, 123 + 140 * s.r) * s.level;
      if (s.r > 0.705)
        gleam(back, s, (3 + s.r * 10) * u, '#a5eeff', e * 0.88, 0.29 + s.phase * 0.064, 0.72);
      else glow(back, s.x, s.y, 8 * u, 8 * u, '#87defd', e * 0.715);
    }
    glow(back, w * 0.3, lakeLine, w * 0.41, h * 0.085, '#84d9ff', 0.1 + 0.13 * burst);
    // Inverted streaks under each flower, with a single traveling catch on the lake.
    for (const [i, lotus] of lilies.entries()) {
      if (lotus.x < 0 || lotus.x > w) continue;
      const hit = pulse(t, [796, 941, 1019][i], 182);
      const amount = 0.13 + 0.61 * hit;
      glow(back, lotus.x, lotus.y, 108 * u, 74 * u, '#75cffb', amount * 0.76);
      glow(back, lotus.x, lotus.y, 124 * u, 5 * u, '#acf7ff', amount * 0.7);
      gleam(back, lotus, (6 + 12 * hit) * u, '#ffedbe', amount, 0.035);
      water(
        back,
        env,
        t,
        { x: lotus.x, y: lotus.y + h * 0.029 },
        h * 0.143,
        85 * u,
        '#8afeff',
        amount * 0.89,
        17,
        i * 13
      );
    }
    const edgeTravel = fade(438, 1221, t);
    for (const dir of [-1, 1]) {
      const x = w * (0.5 + dir * 0.434 * edgeTravel);
      glow(back, x, lakeLine + h * 0.029, w * 0.15, h * 0.061, '#72f9ff', 0.32 * spread);
      water(
        back,
        env,
        t,
        { x, y: lakeLine + 6 * u },
        h * 0.196,
        w * 0.117,
        '#a9f5ff',
        spread * 0.428,
        22,
        dir < 0 ? 29 : 53
      );
    }
    if (a < 0.01) return;
    const tip = starAt(p, t);
    const arc = (q: number): Point =>
      curve(
        { x: w * 0.014, y: h * 0.336 },
        { x: w * 0.214, y: h * 0.164 },
        { x: tip.x - p.w * 0.216, y: tip.y - h * 0.057 },
        tip,
        q
      );
    const sweep = fade(49, 627, t),
      cut = clamp(sweep - 0.68 + fade(437, 798, t) * 0.69);
    const current = arc(sweep),
      night = fade(73, 262, t) * (1 - fade(660, 891, t));
    if (sweep > cut) {
      ribbon(
        back,
        arc,
        cut,
        sweep,
        11.7 * u,
        ['#7babff00', '#1c91fe73', '#69fbff', '#c4f8ff'],
        0.45 * night
      );
      ribbon(
        front,
        arc,
        cut,
        sweep,
        1.8 * u,
        ['#acd8ff00', '#68edff', '#b6ffff', '#fffdf0'],
        night * 0.8
      );
      ribbon(front, arc, cut, sweep, 0.79 * u, ['#adffff00', '#ffffff', '#fffef0'], night);
      for (const s of seeded.slice(0, 19)) {
        const center = arc(mix(cut, sweep, s.r));
        const delta = (1 - s.r) * u;
        const x = center.x + delta * (s.f - 0.5) * 31,
          y = center.y + (s.x - 0.5) * 59 * delta;
        const dim = 0.48 * night * s.a;
        glow(front, x, y, 3.7 * u, 3.7 * u, '#bdffff', dim);
      }
    }
    const on = night * 0.6 + 0.45 * burst;
    glow(front, current.x, current.y, p.w * 0.152, p.h * 0.131, '#58e1ff', 0.65 * burst);
    gleam(front, current, (14 + 31 * burst) * u, '#95eeff', on, -0.15, 0.99);
    for (const [x, y, time, size, alpha] of [
      [0.385, 0.234, 744, 27, 0.79],
      [0.671, 0.18, 698, 11, 0.75],
      [0.649, 0.54, 838, 19, 0.95],
      [0.331, 0.767, 1004, 11, 0.52],
      [0.697, 0.647, 1041, 12, 0.61],
    ]) {
      const q = point(p, x, y);
      gleam(front, q, size * u, '#d0fdff', pulse(t, time, 107) * alpha * a, 0.24);
    }
  };
}
