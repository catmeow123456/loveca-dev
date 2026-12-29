import { type Stage, echo, land, reflect, wash } from './stage';
import {
  arc,
  beam,
  clamp,
  dot,
  ease,
  fade,
  filament,
  glint,
  light,
  mix,
  point,
  pulse,
  rand,
  shaft,
  sparks,
  stroke,
  tau,
  type Ink,
  type Point,
} from './paint';
import type { HeartColor } from '@game/shared/types/enums';

const dyes: Record<HeartColor, string> = {
  PINK: '#ff60bb',
  RED: '#ff4545',
  YELLOW: '#ffdd34',
  GREEN: '#2effae',
  BLUE: '#38bfff',
  PURPLE: '#9a6fff',
  ORANGE: '#ffa024',
  GRAY: '#dfddff',
  RAINBOW: '#fff9f1',
};
function prism(c: Ink, p: Point, size: number, turn: number, inks: string[], alpha: number) {
  if (size < 1 || alpha <= 0) return;
  c.save();
  c.translate(p.x, p.y);
  c.rotate(-0.19 + turn * 0.28);
  c.globalAlpha *= alpha;
  const vertices = Array.from({ length: 6 }, (_, i) => {
    const a = (i * tau) / 6 + turn;
    return point(Math.cos(a) * size * 0.87, Math.sin(a) * size * 0.36);
  });
  for (const y of [-1, 1]) {
    const apex = point(0, size * y * 1.22);
    for (let i = 0; i < 6; i++) {
      const a = vertices[i],
        b = vertices[(i + 1) % 6];
      if (a.x < b.x) continue;
      const g = c.createLinearGradient(a.x, a.y, apex.x, apex.y);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.14, inks[(i + 1) % inks.length]);
      g.addColorStop(0.74, inks[(i + 2) % inks.length] + '88');
      g.addColorStop(1, '#ffffff');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(apex.x, apex.y);
      c.lineTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.closePath();
      c.fill();
      stroke(c, '#ffffff', 1.2);
      c.beginPath();
      c.moveTo(apex.x, apex.y);
      c.lineTo(a.x, a.y);
      c.lineTo((a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
      c.fillStyle = y < 0 ? '#ffffff50' : '#39368940';
      c.fill();
    }
  }
  c.restore();
}
export function spectrum(s: Stage, t: number, colors: readonly HeartColor[]) {
  const { w, h, c, u, center: p } = s;
  const inks = colors.map((k) => dyes[k]);
  const n = inks.length;
  if (!n) return;
  wash(s, '#160b37', 0.78);
  const open = ease(t, 0.29, 0.53);
  const spread = fade(t, 0.2, 0.43, 0.64, 0.88);
  light(c, p, u * 1.7, u * 1.3, '#7e5eff', 0.43 + 0.32 * open);
  c.save();
  c.globalCompositeOperation = 'lighter';
  // One incoming trail and one refracted wave per distinct awarded colour.
  inks.forEach((ink, i) => {
    const f = (i + 0.5) / n - 0.5;
    const side = i % 2 ? -1 : 1;
    const a = point(p.x + side * w * 0.59, p.y + f * h * 1.02);
    const q = ease(t, 0.014 * i, 0.32 + 0.012 * i);
    const path = (v: number) => arc(a, p, v, side * u * 0.48);
    const hot = path(q);
    filament(c, path, q, 0.85, ink, u * 0.012, 1 - ease(t, 0.31, 0.44));
    glint(c, hot, u * 0.09, ink, 1 - ease(t, 0.31, 0.44));
    for (const sign of [-1, 1]) {
      const wave = (v: number) =>
        point(
          p.x + sign * v * w * 0.62,
          p.y +
            sign * u * v * 0.19 +
            u * (Math.sin(v * 4.5 + t * 2.5 - 1.22) * 0.39 + f * v * 1.6) * ease(v, 0, 0.73)
        );
      const k = ease(t, 0.28 + i * 0.011, 0.569 + i * 0.008);
      c.beginPath();
      for (let j = 0; j <= 30; j++) {
        const v = (j / 30) * k,
          b = wave(v);
        c.lineTo(b.x, b.y - ((u * v * 0.53) / n) * ease(k - v, 0, 0.16));
      }
      for (let j = 30; j >= 0; j--) {
        const v = (j / 30) * k,
          b = wave(v);
        c.lineTo(b.x, b.y + ((u * v * 0.73) / n) * ease(k - v, 0, 0.16));
      }
      c.save();
      c.globalAlpha *= spread * 0.33;
      c.fillStyle = ink;
      c.fill();
      c.restore();
      filament(c, wave, k + 0.12 * ease(t, 0.6, 0.74), 0.92, ink, u * 0.01, spread * 0.8);
      glint(c, wave(k), u * 0.089, ink, spread, 0.08 * sign);
      for (let j = 0; j < 11; j++) {
        const v = rand(i * 19 + j) * k,
          b = wave(v);
        const z = rand(23 * j + i);
        dot(c, b.x, b.y + u * (z - 0.47) * 0.23, 1 + z * 0.95, ink, spread * z);
        if (j === 2 || j === 5) glint(c, b, u * 0.034, '#fffbe4', spread * z);
      }
      beam(c, p, wave(1), 2, u * 0.13, ink, spread * 0.37);
    }
  });
  c.restore();
  reflect(s, p, inks[0], 1.42, inks[n - 1]);
  const burst = pulse(t, 0.412, 0.072);
  const k = fade(t, 0.035, 0.24, 0.48, 0.63);
  prism(c, p, u * 0.242 * k, t * 2.65, inks, k);
  light(c, p, u * 1.31, u * 0.061, '#fff6fe', burst);
  glint(c, p, u * (0.12 + burst * 0.37), '#fff9fe', 0.62 * spread + burst, 0.19);
  sparks(c, p, (t - 0.412) / 0.45, u * 1.16, '#e8ccff', 46);
  land(s, p, t, '#ffd9f2');
}

const warm = '#ffc079';
export function dawn(s: Stage, t: number) {
  const { c, w, h, center, u, faces } = s;
  const rise = ease(t, 0.19, 0.63),
    flame = fade(t, 0.29, 0.535, 0.68, 0.93);
  const horizon = center.y + u * 0.16;
  const sun = point(center.x, horizon - u * (rise * 0.42 - 0.16));
  wash(s, '#051330', 0.8);
  light(c, center, w * 0.89, h * 0.64, '#2758a1', 0.61);
  for (let i = 0; i < 72; i++) {
    const y = horizon * rand(i + 73);
    dot(
      c,
      rand(i) * w,
      y,
      1.2 * rand(i + 52),
      '#d9efff',
      (0.32 + 0.31 * Math.sin(i + 8 * t)) * (1 - rise)
    );
  }
  light(c, point(center.x, horizon), w * 0.85, h * 0.28, '#ff666c', 0.82 * rise);
  light(c, sun, u * 1.37, u * 0.96, '#ffab44', rise);
  c.save();
  c.beginPath();
  c.rect(0, 0, w, horizon);
  c.clip();
  for (let i = 0; i < 31; i++) {
    const theta = rand(i) * 3.11 + 0.015 + 0.085 * t;
    const b = point(sun.x + Math.cos(theta) * w, sun.y - Math.sin(theta) * w);
    const size = w * rand(i + 21) * 0.098;
    shaft(c, sun, b, size, warm, flame * (0.17 + 0.52 * rand(i + 47)));
    if (i % 3 === 0) beam(c, sun, b, 1, size * 0.18, '#fff2b7', flame * 0.21);
  }
  light(c, sun, u * 0.76, u * 0.58, '#fff6bc', rise);
  dot(c, sun.x, sun.y, u * 0.128, '#fffbe6', rise);
  c.restore();
  // Three banks moving at different depths. Sharper, darker banks occlude the glare.
  for (let j = 0; j < 3; j++) {
    const y = horizon + (j - 0.78) * u * 0.078;
    const g = c.createLinearGradient(0, y - u * 0.4, 0, y + u * 0.45);
    g.addColorStop(0, j === 2 ? '#806489' : '#ffcc8e');
    g.addColorStop(0.52, j === 2 ? '#26275c' : '#ea8785');
    g.addColorStop(1, '#18144700');
    c.save();
    c.globalAlpha *= flame * (0.42 + j * 0.21);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-w * 0.25, y + u * 0.49);
    const step = w / 24;
    for (let i = -3; i <= 27; i++) {
      const x = step * (i + (t - 0.5) * 0.42 * (j + 1));
      const f = 1 - Math.sin((Math.PI * x) / w);
      const a =
        y -
        u * f * (0.24 + rand(i + j * 85) * 0.31) -
        u * (rand(i + j * 25) * 0.04 + 0.037 * Math.sin(i * 0.87 + j));
      const r = step * (0.68 + 0.36 * rand(i + 44));
      c.bezierCurveTo(x - r, a, x + r * 0.16, a - r * 0.44 * f, x + step * 0.52, a);
      if (i % 2 === 0)
        light(c, point(x, a), r * 2.73, r * 0.71, j === 2 ? '#fc91a0' : '#ffc497', 0.72);
    }
    stroke(c, '#ffc9a2', 0.97, 0.57);
    c.lineTo(w * 1.24, y + u * 0.49);
    c.closePath();
    c.fill();
    c.restore();
  }
  const crest = pulse(t, 0.535, 0.094);
  light(c, sun, u * 1.77, u * 0.43, '#ffa255', flame * 0.56);
  light(c, sun, u * 0.85, u * 0.46, '#fff0ae', flame * 0.69);
  dot(c, sun.x, sun.y, u * 0.116, '#fffdeb', flame);
  for (let i = 0; i < 17; i++) {
    const b = point(sun.x + Math.sin(3 * i) * u * 0.17, horizon + u * (0.03 + i * 0.016));
    light(c, b, u * rand(i) * 0.51, 1.9, '#fff5ce', flame * (1 - i / 17) * 0.84);
  }
  light(c, point(sun.x, horizon), w * 0.62, 3 + crest * 19, '#fff6bc', flame * 0.97);
  reflect(s, sun, warm, 0.63 + flame, '#ff98a3');
  for (const i of [0, 1]) {
    const k = ease(t, 0.051 + i * 0.044, 0.32 + i * 0.044);
    const into = ease(t, 0.41, 0.555);
    const sign = i ? 1 : -1;
    const p = point(
      sun.x + sign * u * mix(0.27, 0.43, k) * (1 - into),
      mix(horizon + u * 0.32, center.y - u * 0.066, k) - u * 0.18 * into
    );
    const alpha = k * (1 - into);
    light(c, p, u * 0.53, u * 0.63, '#92ddff', alpha * 0.6);
    echo(c, faces[i], p, u * 0.377 * mix(1, 0.43, into), sign * 0.113, '#ffcaa7', alpha);
    glint(c, point(p.x + u * 0.13 * sign, p.y - u * 0.225), u * 0.13, '#fff9dc', alpha);
  }
  light(c, sun, w * 0.49, 2 + crest * 6, '#fffcda', flame * 0.77);
  for (let j = 0; j < 4; j++) {
    const b = point(sun.x + (j + 1) * u * 0.157, sun.y - (j + 1) * u * 0.136);
    light(
      c,
      b,
      u * (0.087 + j * 0.017),
      u * (0.084 + j * 0.017),
      j === 2 ? '#b9ffdf' : '#ffe193',
      crest * (0.35 - j * 0.064)
    );
  }
  for (let i = 0; i < 35; i++) {
    const a = rand(i) * tau;
    const r = u * (0.33 + rand(i + 34)) * (0.51 + rise * 0.4);
    const p = point(sun.x + r * Math.cos(a), horizon + u * 0.59 * Math.sin(a) - u * t * 0.4);
    glint(c, p, u * (0.014 + rand(i + 54) * 0.025), '#ffc595', flame * clamp(Math.sin(i + 7 * t)));
  }
  land(s, sun, t, warm, 0.765);
}
