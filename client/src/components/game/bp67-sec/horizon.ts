import {
  type C,
  type Box,
  halo,
  rounded,
  rgba,
  dot,
  stroke,
  withAlpha,
  p,
  clamp,
  mix,
  PI,
  sin,
  rng,
  smooth,
  time,
  glint,
} from '../bp9-sec/drawing';
import type { Bp67Cue } from '@/lib/bp67Sec';
import type { Layout } from './layout';
import { gleam, ellipse, ramp, line, spill } from './light';

const windows = new WeakMap<C, HTMLCanvasElement>();
/** Draw the architecture once for this play, including dim floors and
 * reflected windows. Only the changing highlights run at frame rate. */
function city(c: C, w: number, h: number, level: number) {
  const cached = windows.get(c);
  if (cached) {
    c.drawImage(cached, 0, 0, w, h);
    return;
  }
  const surface = document.createElement('canvas');
  surface.width = Math.ceil(w * 1.5);
  surface.height = Math.ceil(h * 1.5);
  const z = surface.getContext('2d');
  if (!z) return;
  z.scale(surface.width / w, surface.height / h);
  z.fillStyle = ramp(
    z,
    0,
    0,
    0,
    h,
    '#100f2a',
    '#29183b',
    '#823550',
    '#d48067',
    '#211d3d',
    '#120f28'
  );
  z.fillRect(0, 0, w, h);
  halo(z, 0.55 * w, level, 0.64 * w, 0.75 * h, '#ed4564', 0.66);
  for (let a = 0; a < 2; a++) {
    let x = -12;
    for (let i = 0; x < w; i++) {
      const seed = i * 35 + a * 177;
      const ww = 6 + rng(seed) * h * (0.077 + a * 0.08);
      const ht = level * (0.21 + rng(seed + 4) * (0.51 + 0.13 * a));
      const y = level - ht;
      const ink = a ? '#21172e' : '#452245';
      z.fillStyle = ink;
      z.fillRect(x, y, ww + 1, ht + 3);
      z.fillRect(x + ww * 0.14, y - ht * 0.06, ww * 0.33, ht * 0.09);
      z.fillStyle = a ? '#4a203c' : '#6a2e50';
      z.fillRect(x, y, ww * 0.21, ht * 0.95);
      if (rng(seed + 15) > 0.68) {
        z.fillRect(x + ww * 0.37, y - ht * 0.23, 0.85, ht * 0.25);
        dot(z, x + ww * 0.37, y - ht * 0.23, 1, '#ff5973');
      }
      const gap = a ? 4.4 : 3.6;
      for (let j = 0; y + 5 + j * gap < level; j++) {
        if (rng(seed + j + 6) > 0.76) continue;
        const col = ['#ffdfa0', '#ff91a6', '#ddc3ff', '#fffcea'][
          Math.floor(rng(seed + 8 + j * 0.11) * 4)
        ];
        for (let k = 0; k * gap + 3 < ww; k++) {
          const n = rng(seed + 0.13 * k + 1.7 * j);
          if (n < 0.54) continue;
          z.fillStyle = rgba(col, n * 0.9);
          z.fillRect(x + 2 + k * gap, y + 4 + j * gap, 2.4, 1.05);
        }
      }
      x += ww + 0.45 + rng(seed + 11) * 3.8;
    }
  }
  z.fillStyle = ramp(z, 0, level, 0, h, '#543047', '#1c1830', '#160f21');
  z.fillRect(0, level, w, h - level);
  for (let i = 0; i < 130; i++) {
    const x = rng(i + 67) * w;
    const hue = i % 4 === 0 ? '#ffb2a1' : i % 4 === 1 ? '#c6b6f6' : '#ffbb6a';
    halo(z, x, level, 0.018 * w, 4, hue, 0.3 + 0.36 * rng(i + 1));
    halo(z, x, level, 0.009 * w, (h - level) * (0.33 + 1.1 * rng(i + 9)), hue, 0.36);
  }
  windows.set(c, surface);
  c.drawImage(surface, 0, 0, w, h);
}
function bokeh(c: C, w: number, h: number, t: number, a: number) {
  for (let i = 1; i <= 31; i++) {
    const g = rng(i * 3);
    const x = (i % 2 ? g * 0.24 : 1 - 0.24 * g) * w + sin(i + 2 * t) * 2;
    const y = h * (0.12 + rng(i * 4) * 0.78) - t * 5;
    const r = (0.011 + Math.pow(rng(i + 27), 2) * 0.058) * h;
    const col = i % 4 === 1 ? '#ff7b85' : i % 4 === 0 ? '#ffe9be' : '#ffbf77';
    halo(c, x, y, r * 2.3, r * 2.3, col, 0.25 * a);
    dot(c, x, y, r, col, (0.18 + 0.14 * sin(i * 3 + t * 5)) * a);
  }
}
function coast(c: C, w: number, h: number, t: number) {
  const hy = h * 0.49,
    sx = w * (w < 526 ? 0.078 : 0.167);
  c.fillStyle = ramp(c, 0, 0, 0, hy, '#564882', '#b56896', '#f59d8d', '#ffde9a');
  c.fillRect(0, 0, w, hy);
  halo(c, sx, hy, w * 0.48, h * 0.85, '#ffb352', 0.82);
  // Broken peach clouds and a distant shore leave the sun off-centre.
  for (let i = 0; i < 23; i++) {
    const y = hy * (0.12 + 0.8 * rng(i * 1.69)),
      x = rng(i * 5) * w + t * 4;
    ellipse(
      c,
      x,
      y,
      w * (0.04 + 0.23 * rng(i + 1)),
      0.9 + rng(i + 7) * 2.4,
      '#ffdaaf',
      0.12 + rng(i) * 0.23,
      -0.031
    );
  }
  const r = Math.min(w * (w < 526 ? 0.057 : 0.071), h * 0.14);
  halo(c, sx, hy - r * 0.47, r * 2.18, r * 2.1, '#ffecad', 0.92);
  dot(c, sx, hy - r * 0.38, r, '#fff6c7');
  for (let j = 0; j < 2; j++) {
    c.beginPath();
    c.moveTo(0, hy);
    for (let i = 0; i <= 110; i++) {
      const x = i / 110;
      const amount =
        (0.26 + 0.42 * (1 + sin(12 * x + j * 0.7)) + 0.21 * sin(29 * x) + rng(i + j) * 0.063) *
        h *
        0.145;
      c.lineTo(x * w, hy - amount * smooth(Math.abs(x - 0.19), 0.055, 0.5) * (1 - j * 0.27));
    }
    c.lineTo(w, hy);
    c.closePath();
    c.fillStyle = j ? '#69426d' : '#ae5a79';
    c.fill();
  }
  c.fillStyle = ramp(c, 0, hy, 0, h, '#f08a73', '#b26788', '#725a89', '#28244d', '#17172b');
  c.fillRect(0, hy, w, h - hy);
  halo(c, sx, hy, r * 1.65, h * 0.53, '#ffd58c', 0.82);
  for (let i = 0; i < 155; i++) {
    const z = rng(i + 7),
      y = hy + (h - hy) * z;
    const k = sin(13 * z + 3.4 * t + i) * z;
    const x = w * rng(i + 18) + k * 4;
    const bright = Math.abs(x - sx) < r * (0.9 - 0.36 * z);
    ellipse(
      c,
      x,
      y,
      (3 + 20 * rng(i + 0.4)) * (0.68 + z),
      (0.35 + z) * 0.87,
      bright ? '#fffac3' : i % 2 ? '#ffb587' : '#453864',
      0.24 + 0.16 * k
    );
  }
  for (let i = 1; i <= 26; i++) {
    const z = rng(i * 7),
      v = sin(6 * t + i * 5.6);
    ellipse(
      c,
      sx + (rng(i * 6) - 0.5) * r * (1.65 - z) + v * 3,
      hy + z * h * 0.24,
      3 + (v + 1) * 4,
      0.4 + 0.8 * z,
      '#fffcdb',
      0.52 + 0.36 * v
    );
  }
  halo(c, sx, hy, w * 0.28, 3.5, '#fffed5', 1);
  for (let i = 0; i < 4; i++) {
    const x = w * (0.76 + 0.044 * i + 0.019 * t),
      y = h * (0.14 + 0.056 * sin(i * 2 + t * 0.63));
    const s = w * 0.006 * (1 + i * 0.18);
    c.beginPath();
    c.moveTo(x - s, y - s * 0.39);
    c.quadraticCurveTo(x - s * 0.3, y - s * 0.4, x, y + s * 0.2);
    c.quadraticCurveTo(x + s * 0.22, y - s * 0.6, x + s, y - s * 0.36);
    stroke(c, '#372647', Math.max(0.8, s * 0.17), 0.84);
  }
}
const hues: Record<string, string> = {
  PINK: '#ff92bd',
  RED: '#ff645c',
  GREEN: '#68f9b8',
  YELLOW: '#ffcc62',
  BLUE: '#76cdff',
  PURPLE: '#c79aff',
};
export function reveal(
  c: C,
  cue: Extract<Bp67Cue, { kind: 'glass' | 'sunset' }>,
  t: number,
  l: Layout
) {
  const { width: w, height: h, cards } = l;
  const glass = cue.kind === 'glass';
  const col = glass ? (hues[cue.color] ?? '#ffdea3') : '#ffd794';
  const intensity = smooth(t, 0, 0.12) * (1 - 0.16 * smooth(t, 0.82, 1));
  withAlpha(c, intensity, () => {
    if (glass) {
      city(c, w, h, h * (w < 600 ? 0.43 : 0.61));
      bokeh(c, w, h, t, 0.91);
      for (let i = 0; i < 3; i++) {
        const x = w * (0.07 + i * 0.34 + 0.14 * t);
        c.fillStyle = ramp(
          c,
          x - h * 0.2,
          0,
          x + h * 0.2,
          h,
          rgba(col, 0),
          rgba(col, 0.11),
          rgba(col, 0)
        );
        c.beginPath();
        c.moveTo(x - h * 0.14, 0);
        c.lineTo(x + h * 0.2, 0);
        c.lineTo(x, h);
        c.lineTo(x - h * 0.36, h);
        c.fill();
      }
    } else coast(c, w, h, t);
    const y = Math.min(...cards.map((b) => b.y - b.h * 0.5)) - 9;
    const head = smooth(t, 0.105, 0.72);
    const all = glass && cue.hits.length === 5 && cue.hits.every(Boolean);
    if (all) {
      const start = cards[0].x;
      const span = cards[cards.length - 1].x - start;
      const x = start + span * head;
      halo(c, x, y, Math.max(52, w * 0.117), 20, col, 0.77);
      line(
        c,
        (v) => p(mix(start, x, v), y),
        0,
        1,
        ramp(c, start, y, x, y, rgba(col, 0.12), col, '#fffae0'),
        1.7
      );
      halo(c, w * 0.5, y, 0.54 * w, 11, col, smooth(t, 0.57, 0.78) * 0.68);
    }
    for (const [i, b] of cards.entries()) {
      if (!cue.hits[i]) continue;
      const v = glass ? i / Math.max(cards.length - 1, 1) : 0.12 + i * 0.38;
      const peak = clamp(1 - Math.abs(head - v) * 4.4) * (1 - smooth(t, 0.72, 0.98));
      const a = smooth(head, v - (glass ? 0.16 : 0.12), v + 0.04);
      const top = b.y - b.h * 0.5;
      halo(c, b.x, top, b.w * 0.91, b.w * 0.44, col, (0.38 + 0.6 * peak) * a);
      halo(c, b.x, b.y + b.h * 0.51, b.w * 0.88, 12, col, a * 0.47);
      if (glass) {
        rounded(c, b.x, b.y, b.w + 2, b.h + 2, b.w * 0.063);
        stroke(c, col, 5, 0.4 * a);
        stroke(c, '#fff6cd', 1.8, 0.91 * a);
        const size = Math.min(20, b.w * 0.23);
        gleam(c, b.x, top - 9, size * (0.43 + 0.85 * peak), col, a, 0.06 + 0.2 * peak);
        gleam(c, b.x + b.w * 0.47, top + b.h * 0.08, size * 0.72, col, a * peak);
      } else {
        rounded(c, b.x, b.y, b.w + 5, b.h + 5, b.w * 0.063 + 2);
        stroke(c, '#ffad32', 5, 0.85 * a);
        stroke(c, '#fff6cd', 2.2, 0.97 * a);
        // The canvas is behind the actual artwork. Place the glint above
        // the border so even a pale LIVE face never swallows it.
        const x = b.x - b.w * 0.33;
        const size = Math.min(18, b.w * 0.22);
        halo(c, x, top - 4, b.w * 0.45, 11, '#ffb341', a * (0.51 + peak * 0.44));
        gleam(c, x, top - 6, size * (0.49 + 0.61 * peak), '#ffe488', a, -0.08 + 0.15 * peak, 0.94);
      }
    }
  });
}
export function skyline(c: C, t: number, b: Box, echo: boolean) {
  const { x, y, w, h } = b;
  const a = time(t, 0, 0.18, 0.6, 1),
    rise = smooth(t, 0, 0.35),
    col = '#ff8088';
  if (!echo) {
    // Fade the two reflected wings into the playmat. A hard-edged miniature
    // of the skyline would sit on top of the neighbouring card faces.
    const width = w * 2.96,
      height = h * 1.18,
      top = y + (0.01 - 0.47 * rise) * h;
    c.save();
    c.translate(x - width * 0.5, top);
    withAlpha(c, a * 0.93, () => {
      city(c, width, height, 0.59 * height);
      bokeh(c, width, height, t, 0.84);
    });
    c.scale(width, height);
    c.globalCompositeOperation = 'destination-in';
    const mask = c.createRadialGradient(0.5, 0.5, 0.16, 0.5, 0.5, 0.5);
    mask.addColorStop(0, '#fff');
    mask.addColorStop(0.42, '#ffffffdb');
    mask.addColorStop(0.73, '#ffffff64');
    mask.addColorStop(1, '#ffffff00');
    c.fillStyle = mask;
    c.fillRect(-1, -1, 3, 3);
    c.restore();
    c.save();
    c.globalCompositeOperation = 'destination-out';
    rounded(c, x, y, w - 1, h - 1, w * 0.06, b.frame);
    c.fillStyle = '#000';
    c.fill();
    c.restore();
  }
  spill(c, b, col, a, 1.05);
  const v = smooth(t, 0.13, 0.64);
  for (const i of [-1, 1]) {
    const j = x + i * w * (1.19 - 0.69 * v);
    halo(c, j, y + h * 0.28, w * 0.52, w * 0.45, '#ff525d', a * 0.64);
    gleam(
      c,
      j,
      y + h * (0.23 - 0.3 * sin(v * PI)),
      w * (0.065 + 0.15 * sin(t * PI)),
      '#ffe2a2',
      a,
      0.16 * i
    );
  }
  halo(c, x, y + h * 0.47, w * 1.35, 8, '#ffe391', a * 0.85);
  glint(c, b, smooth(t, 0.21, 0.92), '#ffd3a1', a * 0.54);
}
