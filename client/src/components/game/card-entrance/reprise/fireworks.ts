import { clamp, fade, pulse, mix, seed, glow, type C, type Point } from '../ren/light';
import { type Stage, type Room, point, spot } from './drape';
import { reflected, waterfront } from './waterfront';
import { gleam, bokeh } from './optics';

type Shell = {
  center: Point;
  at: number;
  radius: number;
  hue: string;
  tail: string;
  far: boolean;
  seed: number;
};

// Sample a shell in depth. A few slower stars make a second core instead
// of a flat wheel. Maintain the same launch directions across replays.
export function shell(r: Room, s: Shell) {
  const { center, at, radius, hue, tail, far } = s;
  const { x, y } = center;
  const rand = seed(s.seed),
    u = r.scale;
  const count = far ? 47 : 122;
  const stars = Array.from({ length: count }, (_, i) => {
    const phi = i * 2.3999632 + 0.103 * rand();
    const z = rand() * 2 - 1;
    const speed = Math.sqrt(1 - z * z) * (0.794 + 0.259 * rand()) * (i % 6 === 1 ? 0.574 : 1);
    return {
      x: Math.cos(phi) * speed,
      y: Math.sin(phi) * speed,
      delay: rand() * 44,
      size: (0.664 + 0.798 * rand()) * (1 + 0.2 * z),
      tint: i % 6 === 1 ? '#fff7c4' : i % 4 === 0 ? tail : hue,
      life: 0.6 + 0.423 * rand(),
      phase: rand() * 6.28,
    };
  });
  const spread = (t: number) => 1.054 * (1 - Math.exp(-4.56 * t));
  const fall = (t: number) => t * t * 0.67;
  const shore = r.map(0.15, 0.65).y,
    wLimit = r.w + 10;
  return (c: C, t: number) => {
    const age = t - at;
    if (age < -314 || age > 1030) return;
    const base = c.globalAlpha;
    if (age < 0) {
      const q = clamp(1 + age / 314);
      const sy = mix(shore, y, 1 - (1 - q) ** 1.62);
      const sx = x + radius * (1 - q) * 0.144;
      const light = fade(0.06, 0.42, q);
      glow(c, sx, sy, 11 * u, 20 * u, tail, light);
      spot(c, sx, sy, 2.07 * u, '#fff6d6', light);
      for (let j = 0; j < 17; j++) {
        const f = j / 17,
          delta = Math.max(0, q - f * 0.196);
        spot(
          c,
          x + radius * (1 - delta) * 0.144 + Math.sin(j) * 1.24 * u,
          mix(shore, y, 1 - (1 - delta) ** 1.62),
          u * (1.42 - f),
          '#ffd487',
          light * (1 - f)
        );
      }
      return;
    }
    const a = age * 0.001,
      flash = pulse(age, 47, 82);
    const peak = fade(0, 96, age) * (1 - fade(267, 814, age));
    glow(c, x, y, radius * 1.84, radius * 1.48, hue, 0.614 * flash + 0.382 * peak);
    glow(c, x, y, radius * 0.524, radius * 0.539, tail, 0.641 * flash + 0.106 * peak);
    glow(c, x, y, radius * 0.183, radius * 0.183, '#ffedc3', flash * 0.965);
    reflected(c, r, t, x, hue, (flash * 0.755 + peak * 0.56) * (far ? 0.45 : 1), s.seed % 47);
    c.lineCap = 'round';
    for (const p of stars) {
      const k = a - p.delay * 0.001;
      if (k <= 0 || k > p.life) continue;
      const speed = spread(k);
      const power = fade(0.002, 0.052, k) * (1 - fade(0.26, p.life, k));
      const sx = x + radius * p.x * speed;
      const sy = y + radius * (p.y * speed + fall(k));
      if (sy > shore || sx < -10 || sx > wLimit) continue;
      const start = Math.max(0.002, k * (0.51 + 0.137 * Math.cos(p.phase)) - 0.017);
      const thickness = p.size * u * (far ? 0.742 : 1.153);
      c.strokeStyle = p.tint;
      // Short, curved exhaust trails. Older sparks slow down and fall away.
      c.beginPath();
      for (let j = 0; j <= 4; j++) {
        const f = mix(start, k, j / 4);
        c.lineTo(x + radius * p.x * spread(f), y + radius * (p.y * spread(f) + fall(f)));
      }
      c.lineWidth = Math.max(0.58, thickness);
      c.globalAlpha = base * power * (0.54 + 0.283 * Math.sin(p.phase));
      c.stroke();
      if (p.size > 1.03) {
        c.lineWidth = thickness * 3.76;
        c.globalAlpha = base * power * 0.243;
        c.stroke();
      }
      const flicker = 0.5 + 0.5 * Math.sin(p.phase + k * 41.5);
      c.globalAlpha = base * power;
      spot(c, sx, sy, thickness * (1.04 + 0.82 * flicker), '#fff3cb', 0.87);
      if (p.size > 1.14)
        glow(c, sx, sy, 8.4 * thickness, 8.4 * thickness, p.tint, 0.49 + 0.38 * flicker);
      if (k > 0.146 && p.size > 0.918) {
        for (let j = 0; j < 6; j++) {
          const f = k - (0.038 + 0.037 * j + 0.014 * Math.sin(p.phase * j));
          if (f < 0.04) continue;
          const u0 = spread(f);
          const heat = 0.5 + 0.5 * Math.sin(p.phase + 3.72 * j + 44 * k);
          spot(
            c,
            x + radius * p.x * u0 + (1 + j) * 0.51 * u * Math.sin(p.phase * 8 + j * 1.37),
            y + radius * (p.y * u0 + fall(k) * (1 + j * 0.022)),
            u * (0.54 + 1.04 * heat),
            tail,
            heat * 0.93
          );
        }
      }
    }
    c.globalAlpha = base;
  };
}

export function fireworks(r: Room): Stage {
  const { w, h, scale: u, phone, seeded } = r;
  const shore = waterfront(r);
  const pink = '#ff407f',
    gold = '#ffaf4a',
    peach = '#ff876f';
  const main = Math.min(w * (0.23 + 0.039 * phone), h * 0.306);
  const right = shell(r, {
    center: { x: w * (0.774 + 0.126 * phone), y: h * (0.276 + 0.003 * phone) },
    at: 437,
    radius: main * 0.918,
    hue: pink,
    tail: '#ffb1ad',
    far: false,
    seed: 1594,
  });
  // On a portrait board the left hair bun occupies much of the upper
  // quadrant. Let the burst expand beyond the side, away from its silhouette.
  const left = shell(r, {
    center: { x: w * (0.221 - 0.094 * phone), y: h * (0.293 - 0.156 * phone) },
    at: 698,
    radius: main,
    hue: gold,
    tail: '#fff0a1',
    far: false,
    seed: 4112,
  });
  const distant = shell(r, {
    center: { x: w * (0.912 - 0.035 * phone), y: h * (0.434 + 0.052 * phone) },
    at: 902,
    radius: main * 0.432,
    hue: peach,
    tail: '#ffe599',
    far: true,
    seed: 8162,
  });
  return (back, front, _, p, t) => {
    const hush = fade(215, 373, t) * (1 - fade(425, 538, t));
    const cue = pulse(t, 407, 77);
    const warm = fade(672, 788, t) * (1 - fade(941, 1401, t));
    const blush = fade(425, 529, t) * (1 - fade(602, 1264, t));
    const tip = point(p, p.animated ? 0.688 : 0.698, p.animated ? 0.312 : 0.317);
    back.save();
    const alpha = back.globalAlpha;
    back.fillStyle = '#09072a';
    back.globalAlpha = alpha * 0.42 * hush;
    back.fillRect(0, 0, w, h);
    back.globalAlpha = alpha;
    back.globalCompositeOperation = 'screen';
    glow(back, p.x, p.y - h * 0.092, p.w * 0.924, h * 0.564, '#54238c', 0.66 - 0.404 * hush);
    glow(back, tip.x, tip.y, 86 * u, 86 * u, pink, 0.762 * cue);
    glow(back, p.x + p.w * 0.31, p.y - p.h * 0.132, p.w * 0.632, p.h * 0.456, pink, blush * 0.458);
    glow(back, p.x - p.w * 0.31, p.y - p.h * 0.083, p.w * 0.575, p.h * 0.55, gold, warm * 0.483);
    // The far shoreline takes the highlights. Keep the sparks themselves
    // behind it, including the last few frames on a shallow landscape display.
    right(back, t);
    left(back, t);
    distant(back, t);
    back.restore();
    shore(back, t, warm > 0.3 ? gold : pink, 0.64 * warm + 0.61 * blush);
    gleam(front, tip, 14.8 * u, '#ffb994', cue, -0.137);
    gleam(front, point(p, 0.55, 0.278), 9 * u, '#ffc4ca', pulse(t, 594, 75), 0.096, 0.629);
    gleam(front, point(p, 0.367, 0.104), 10 * u, '#ffe799', pulse(t, 828, 83), -0.152, 0.839);
    const afterglow = fade(645, 977, t) * (1 - fade(1120, 1378, t));
    for (const d of seeded.slice(-17)) {
      const x = d.x > 0.5 ? (1 - 0.29 * d.a) * w : 0.274 * d.a * w;
      const y = h * (0.418 + 0.273 * d.y + 0.00025 * (t - 655) * d.speed);
      if (d.f > 0.7)
        bokeh(front, x, y, (17 + 29 * d.r) * u, d.x > 0.5 ? pink : gold, 0.427 * afterglow);
      else spot(front, x, y, (0.84 + 2.078 * d.f) * u, '#ffd697', afterglow * 0.824);
    }
  };
}
