import {
  clamp,
  dot,
  ease,
  fade,
  filament,
  light,
  mix,
  point,
  pulse,
  rand,
  type Ink,
  type Point,
} from './paint';
import { land, reflect, wash, type Stage } from './stage';

const gold = '#ffb343',
  pearl = '#ffebad';
// x, altitude, radius relative to the frame, ignition, colour of the shell.
// Two side volleys gather towards the centre. Each flower shares one clock.
const shells = [
  [0.54, 0.265, 0.272, 0.274, '#ffbc70'],
  [0.141, 0.339, 0.15, 0.443, '#ff527d'],
  [0.867, 0.328, 0.155, 0.464, '#52afff'],
  [0.282, 0.227, 0.183, 0.49, '#63ffd4'],
  [0.748, 0.183, 0.158, 0.524, '#c192ff'],
  [0.064, 0.157, 0.177, 0.554, '#ff8765'],
  [0.932, 0.151, 0.186, 0.565, '#ffbfd9'],
  [0.405, 0.31, 0.161, 0.59, '#60dcff'],
  [0.646, 0.329, 0.167, 0.601, '#ffe764'],
  [0.502, 0.237, 0.272, 0.63, '#ff9c30'],
] as const;

// A tiny premultiplied optical halo, reused for the incandescent tips and
// spark trails. Keep subpixel motion smooth on low resolution screens.
const stars = new Map<string, HTMLCanvasElement>();
function brush(color: string) {
  const hit = stars.get(color);
  if (hit) return hit;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 40;
  const c = tile.getContext('2d')!;
  const g = c.createRadialGradient(20, 20, 0, 20, 20, 20);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.105, '#fff7d7');
  g.addColorStop(0.172, color + 'eb');
  g.addColorStop(0.31, color + '56');
  g.addColorStop(0.62, color + '18');
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.fillRect(0, 0, 40, 40);
  stars.set(color, tile);
  return tile;
}

function lift(c: Ink, bottom: Point, top: Point, u: number, t: number, first: boolean) {
  if (t < 0 || t > 1.28) return;
  const path = (q: number) => {
    const a = 1 - (1 - q) ** 1.63;
    return point(mix(bottom.x, top.x, q) + Math.sin(q * 3) * u * 0.024, mix(bottom.y, top.y, a));
  };
  const p = path(clamp(t));
  const gain = first ? 1 : 0.6;
  filament(c, path, t, 0.51, gold, first ? 1.83 : 1.17, gain * (1 - ease(t, 0.76, 1.26)));
  light(c, p, 0.059 * u, 0.093 * u, gold, gain * fade(t, 0, 0.1, 0.71, 0.965));
  dot(c, p.x, p.y, u * 0.007, '#fffccd', gain * (1 - ease(t, 0.77, 1)));
  for (let i = 0; i < 41; i++) {
    const age = rand(i + 339) * 0.44;
    if (t < age || t - age > 1) continue;
    const p = path(t - age);
    dot(
      c,
      p.x + (rand(i) - 0.5) * u * age * 0.14,
      p.y + age * age * u * 0.14,
      0.44 + rand(i + 12),
      pearl,
      gain * (1 - age * 2) * (1 - ease(t, 0.84, 1.22))
    );
  }
}

function plume(
  c: Ink,
  origin: Point,
  r: number,
  t: number,
  index: number,
  col: string,
  small: boolean
) {
  if (t <= 0 || t >= 1) return;
  const main = index === 0 || index === 9;
  const count = main ? (small ? 147 : 226) : small ? 57 : 97;
  const a = brush(col),
    b = brush(gold),
    white = brush(pearl);
  const burst = pulse(t, 0.041, 0.062);
  const glow = fade(t, 0, 0.04, 0.21, 0.77);
  light(c, origin, r * 1.9, r * 1.56, col, burst * 0.47 + glow * 0.34);
  light(c, origin, r * 0.53, r * 0.49, pearl, burst * 0.88);
  const spread = (t: number) => 1 - Math.exp(-4.9 * t);
  const gravity = main ? 0.645 : 0.544;
  const size = Math.max(0.69, Math.min(1.56, r / 128));
  const ring = Math.sqrt(t) * 0.088;
  c.lineCap = 'round';
  // Golden angle samples of a hollow sphere, with a denser, slower inner core.
  for (let i = 0; i < count; i++) {
    const j = i + 113 * index,
      z = ((i + 0.5) * 2) / count - 1;
    const f = rand(j + 114);
    const inner = i % 5 === 0;
    const angle = i * 2.399963 + index + rand(j) * 0.057;
    const speed = (inner ? 0.61 : 1) * (0.88 + f * 0.19) * Math.sqrt(1 - z * z);
    const dx = r * (Math.cos(angle) * speed + ring * 0.29),
      dy = r * Math.sin(angle) * speed;
    const age = t / (0.735 + 0.265 * rand(j + 153));
    if (age >= 1) continue;
    const hot = fade(age, 0, 0.022, 0.58, 1);
    const extent = spread(t);
    const fall = gravity * (0.65 + rand(j + 71) * 0.69);
    const x = origin.x + dx * extent,
      y = origin.y + dy * extent + r * t * t * fall;
    const tail = clamp(t - (0.034 + 0.126 * f) * (0.51 + extent));
    const px = origin.x + dx * spread(tail),
      py = origin.y + dy * spread(tail) + r * tail * tail * fall;
    const twinkle = 1 - 0.54 * ease(t, 0.21, 0.65) * (0.5 + 0.5 * Math.sin(53 * t + j * 3.21));
    const tint = inner ? pearl : age > 0.725 ? gold : col;
    c.beginPath();
    c.moveTo(px, py);
    c.quadraticCurveTo((px + x) / 2, (py + y) / 2 - r * (t - tail) ** 2 * fall, x, y);
    c.strokeStyle = tint;
    if (i % 3 !== 1) {
      c.lineWidth = (2.81 + f * 3) * size;
      c.globalAlpha = hot * twinkle * 0.124;
      c.stroke();
    }
    c.lineWidth = (0.52 + 0.85 * f) * size;
    c.globalAlpha = clamp(hot * twinkle * (0.81 - 0.24 * z));
    c.stroke();
    const d = (inner ? 7 : 11 + f * 7) * size * (1 - 0.26 * z);
    c.drawImage(inner ? white : age > 0.725 ? b : a, x - d / 2, y - d / 2, d, d);
    if (i % 3 === 1 && t > 0.14) {
      // Sparks peel off and keep falling after the tips slow down.
      for (let k = 0; k < (main ? 6 : 3); k++) {
        const seed = j + 113 * k,
          q = t - 0.017 - 0.27 * rand(seed + 51);
        if (q <= 0) continue;
        const l = spread(q);
        const sx = origin.x + dx * l + (rand(seed + 12) - 0.5) * r * 0.048;
        const sy =
          origin.y +
          dy * l +
          r * (q * q * fall + (t - q) * (t - q) * 0.88) +
          rand(seed + 79) * r * 0.021;
        const rad = size * (3 + 5 * rand(seed + 143));
        c.globalAlpha = hot * (0.58 + 0.42 * Math.sin(seed + t * 46));
        c.drawImage(b, sx - rad / 2, sy - rad / 2, rad, rad);
      }
    }
  }
  c.globalAlpha = 1;
}

function reflection(c: Ink, p: Point, size: number, t: number, i: number, col: string) {
  const a = fade(t, 0, 0.07, 0.45, 0.95);
  if (a < 0.001) return;
  light(c, point(p.x, p.y + size * 0.23), size * 0.59, size * 0.57, col, 0.23 * a);
  for (let k = 0; k < 68; k++) {
    const f = k / 68,
      seed = k + i * 121;
    const x =
      p.x +
      size * (0.13 + 0.31 * f) * (rand(seed + 61) - 0.5) +
      size * 0.039 * Math.sin(k * 41 + t * 7);
    const y = p.y + size * f * f * 0.99;
    const w = size * (0.007 + 0.085 * rand(seed + 43)) * (0.52 + f);
    c.fillStyle = k % 4 ? col : pearl;
    c.globalAlpha = a * (0.3 + 0.23 * Math.sin(seed + t * 11)) * (1 - f);
    c.fillRect(x - w / 2, y, w, 0.67 + 0.8 * rand(seed + 11));
  }
  c.globalAlpha = 1;
}

export function dreamer(s: Stage, t: number, sky?: HTMLImageElement) {
  const { c, w, h, u, mobile } = s;
  const sea = h * 0.559,
    scale = Math.min(h, w * 1.16);
  const rise = fade(t, 0, 0.135, 0.738, 0.977);
  wash(s, '#03051c', 0.79);
  if (sky) {
    const span = Math.max(w, h * 1.42) * (1.015 - 0.015 * t);
    c.globalAlpha = 0.876 * rise;
    c.drawImage(sky, (w - span) / 2, sea - h * 0.7, span, (h * 0.7) / 0.61);
    const water = c.createLinearGradient(0, sea - 0.04 * h, 0, h);
    water.addColorStop(0, '#03062500');
    water.addColorStop(0.23, '#06103253');
    water.addColorStop(1, '#070b1f82');
    c.fillStyle = water;
    c.fillRect(0, sea - 0.04 * h, w, h * 0.5);
    c.globalAlpha = 1;
  }
  const first = pulse(t, 0.311, 0.063);
  const finale = fade(t, 0.439, 0.596, 0.706, 0.9);
  const origin = point(w * 0.54, sea - 0.294 * scale);
  const flash = first * 0.54 + finale * 0.56;
  light(c, point(w * 0.5, sea), w * 0.79, h * 0.47, '#ff8054', flash * 0.72);
  const base = point(w * 0.494, sea);
  reflect(
    s,
    origin,
    t < 0.45 ? '#ffc77c' : '#ffb766',
    0.58 + 2.4 * flash,
    '#ffad93',
    0.46 + flash * 0.65
  );
  const rim = point(w * 0.5, sea);
  // Coloured highlights skim across the sleeves nearest each ignition.
  c.save();
  c.globalCompositeOperation = 'screen';
  for (const b of s.cards) {
    if (!b.primary || b === s.song) continue;
    const hit = pulse(t, 0.33 + 0.05 * Math.abs((b.x - origin.x) / w), 0.087);
    const fleck = pulse(t, 0.626 + 0.045 * Math.sin((10 * b.x) / w), 0.109);
    if (hit + fleck < 0.012) continue;
    const k = Math.sign(origin.x - b.x);
    const top = b.y - b.h * 0.5;
    const color = b.x < w * 0.4 ? '#6dffef' : b.x > w * 0.6 ? '#fda6e7' : '#ffd489';
    light(c, point(b.x, top), b.w * 1.35, b.h * 0.63, pearl, 0.31 * hit);
    light(
      c,
      point(b.x + b.w * 0.41 * k, top + b.h * 0.09),
      b.w * 0.93,
      b.h * 0.56,
      color,
      0.53 * fleck,
      -0.19 * k
    );
  }
  c.restore();
  c.save();
  c.globalCompositeOperation = 'lighter';
  lift(c, base, origin, u, (t - 0.052) / 0.172, true);
  for (const [i, [sx, sy, radius, start, col]] of shells.entries()) {
    const x = w * (mobile ? 0.064 + sx * 0.872 : sx),
      y = sea - (0.559 - sy) * scale;
    const age = (t - start) / (i === 0 ? 0.43 : 0.355);
    const r = scale * radius;
    if (i > 0 && i % 2 === 1)
      lift(c, point(mix(x, base.x, 0.28), sea), point(x, y), u, (t - start + 0.132) / 0.126, false);
    if (age <= 0 || age >= 1) continue;
    reflection(c, point(x, sea), r, age, i, col);
    plume(c, point(x, y), r, age, i, col, mobile);
  }
  // A curtain of short-lived gold embers trails the final volley into the bay.
  if (t > 0.571) {
    // An arc of falling willow tails, each with its own launch speed.
    // Shared gravity keeps the canopy together without parallel straight lines.
    for (let i = 0; i < (mobile ? 94 : 173); i++) {
      const seed = i * 3;
      const v = 2 * rand(seed + 19) - 1;
      const q = clamp((t - 0.572 - 0.071 * rand(seed + 1)) / 0.305);
      const head = w * (0.5 + v * 0.341);
      const floor = sea - scale * (0.219 + 0.103 * rand(seed + 84));
      const dx = scale * (0.12 * v + (rand(seed + 61) - 0.5) * 0.1);
      const dist = scale * (0.389 + 0.36 * rand(seed + 208));
      const f = (a: number) =>
        point(head + dx * a, floor + dist * a * a - scale * (0.42 - 0.24 * Math.abs(v)) * a);
      const tip = f(q);
      const alpha = fade(q, 0, 0.282, 0.65, 0.998) * (0.51 + 0.48 * rand(seed + 341));
      if (alpha < 0.03) continue;
      c.globalAlpha = alpha * 0.46;
      const tail = clamp(q - 0.146 - 0.155 * rand(seed + 14));
      const bottom = f(tail);
      c.strokeStyle = i % 4 ? gold : pearl;
      c.lineWidth = 0.58 + rand(seed) * 0.69;
      c.beginPath();
      c.moveTo(bottom.x, bottom.y);
      const mid = f((tail + q) * 0.5);
      c.quadraticCurveTo(mid.x, mid.y - ((q - tail) ** 2 * dist) / 4, tip.x, tip.y);
      c.stroke();
      const d = 6 + 9 * rand(seed + 321);
      c.globalAlpha = alpha;
      c.drawImage(brush(gold), tip.x - d / 2, tip.y - d / 2, d, d);
    }
  }
  if (t > 0.629) {
    const star = brush(gold);
    for (let i = 0; i < (mobile ? 192 : 384); i++) {
      const a = (t - 0.629 - rand(i + 244) * 0.088) / 0.228;
      if (a <= 0 || a >= 1) continue;
      const x = w * (0.49 + 0.86 * (rand(i + 8) - 0.5)) + u * (rand(i + 66) - 0.5) * a * 0.2;
      const y =
        sea + scale * (-0.232 - 0.143 * rand(i + 99) + (0.27 + 0.42 * rand(i + 354)) * a ** 1.48);
      c.globalAlpha = fade(a, 0, 0.15, 0.6, 1) * (0.6 + 0.37 * Math.sin(i * 2.31 + 43 * a));
      const d = 4 + 9 * rand(i + 221);
      c.drawImage(star, x - d * 0.5, y - d * 0.6, d, d * (1 + a));
      c.fillStyle = pearl;
      c.fillRect(x, y - 2, 1 + rand(i + 123), scale * a * 0.021);
    }
  }
  c.restore();
  land(s, rim, t, '#ffbc51', 0.793);
}
