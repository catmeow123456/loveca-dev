import { drawFlightPrint } from '@/lib/memberFlight';
import { appendCardFrame, type MemberFrame } from '@/lib/cardFrame';

export type C = CanvasRenderingContext2D;
export type Box = { x: number; y: number; w: number; h: number; frame?: MemberFrame };
export type P = { x: number; y: number };
export type StageLayout = {
  w: number;
  h: number;
  slots: Record<string, Box>;
  side: 'self' | 'opponent';
  live: Box;
  wait: Box;
  hand: Box;
  cheer: Record<string, Box>;
  origin?: Box;
  concurrent?: number;
  images: ReadonlyMap<string, HTMLImageElement>;
  ingredients?: HTMLImageElement;
  below?: Box;
};
export const { sin, cos, PI, min, max } = Math;
export const tau = 2 * PI;
export const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));
export const u = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
export const ease = (t: number) => t * t * (3 - 2 * t);
export const smooth = (v: number, a: number, b: number) => ease(u(v, a, b));
export const out = (t: number) => 1 - (1 - t) ** 3;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const time = (x: number, a: number, b: number, c: number, d: number) =>
  smooth(x, a, b) * (1 - smooth(x, c, d));
export const rng = (i: number) => {
  const a = Math.sin(i * 137.467 + 0.5) * 13417.29;
  return a - Math.floor(a);
};
export const p = (x: number, y: number) => ({ x, y });
export const box = (x: number, y: number, w: number, h = w * 1.397): Box => ({ x, y, w, h });
export const inter = (a: Box, b: Box, t: number) =>
  box(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.w, b.w, t), mix(a.h, b.h, t));
export const lerp = (a: P, b: P, t: number) => p(mix(a.x, b.x, t), mix(a.y, b.y, t));
export const quad = (a: P, b: P, d: P, t: number) => lerp(lerp(a, b, t), lerp(b, d, t), t);
export const rgba = (s: string, a: number) =>
  'rgba(' +
  parseInt(s.slice(1, 3), 16) +
  ',' +
  parseInt(s.slice(3, 5), 16) +
  ',' +
  parseInt(s.slice(5, 7), 16) +
  ',' +
  clamp(a) +
  ')';

export function withAlpha(c: C, v: number, draw: () => void) {
  if (v <= 0) return;
  c.save();
  c.globalAlpha *= clamp(v);
  draw();
  c.restore();
}
export function local(
  c: C,
  x: number,
  y: number,
  r: number,
  sx: number,
  sy: number,
  draw: () => void
) {
  c.save();
  c.translate(x, y);
  if (r) c.rotate(r);
  c.scale(sx, sy);
  draw();
  c.restore();
}
export function rounded(
  c: C,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  frame?: MemberFrame
) {
  c.beginPath();
  appendCardFrame(c, x - w / 2, y - h / 2, w, h, Math.max(0, r), frame);
}
export function halo(
  c: C,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  amp: number,
  rot = 0
) {
  if (amp <= 0.001 || rx < 0.1 || ry < 0.1) return;
  c.save();
  c.translate(x, y);
  if (rot) c.rotate(rot);
  c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, rgba(color, amp));
  g.addColorStop(0.26, rgba(color, 0.72 * amp));
  g.addColorStop(0.57, rgba(color, 0.27 * amp));
  g.addColorStop(1, rgba(color, 0));
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
export function gloss(
  c: C,
  x: number,
  y: number,
  size: number,
  color: string,
  a: number,
  aspect = 1,
  angle = 0
) {
  withAlpha(c, a, () => {
    local(c, x, y, angle, 1, 1, () => {
      halo(c, 0, 0, size * 1.9, size * 1.5, color, 0.48);
      c.beginPath();
      c.moveTo(0, -size);
      c.quadraticCurveTo(0.08 * size, -0.06 * size, aspect * size, 0);
      c.quadraticCurveTo(0.06 * size, 0.075 * size, 0, size);
      c.quadraticCurveTo(-0.06 * size, 0.06 * size, -aspect * size, 0);
      c.quadraticCurveTo(-0.06 * size, -0.075 * size, 0, -size);
      c.fillStyle = '#fffdf2';
      c.fill();
    });
  });
}
export function dot(c: C, x: number, y: number, r: number, col: string, a = 1) {
  if (a <= 0 || r <= 0) return;
  c.fillStyle = rgba(col, a);
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}
export function stroke(c: C, color: string | CanvasGradient, width: number, alpha = 1) {
  c.save();
  c.globalAlpha *= clamp(alpha);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
  c.restore();
}
export function beam(
  c: C,
  a: P,
  b: P,
  width: number,
  end: number,
  col: string,
  amount: number,
  diffuse = false
) {
  if (amount <= 0) return;
  const rot = Math.atan2(b.y - a.y, b.x - a.x);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  local(c, a.x, a.y, rot, 1, 1, () => {
    const g = c.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, rgba(col, diffuse ? 0 : amount));
    if (diffuse) g.addColorStop(0.135, rgba(col, 0.84 * amount));
    g.addColorStop(0.22, rgba(col, amount * 0.68));
    g.addColorStop(0.76, rgba(col, amount * 0.3));
    g.addColorStop(1, rgba(col, 0));
    c.fillStyle = g;
    for (let j = 1; j <= 6; j++) {
      const m = 0.38 + (0.69 * j) / 6;
      c.beginPath();
      c.moveTo(0, -width * m);
      c.lineTo(0, width * m);
      c.lineTo(len, end * m);
      c.lineTo(len, -end * m);
      c.closePath();
      withAlpha(c, 0.188, () => c.fill());
    }
  });
}
export function rim(c: C, b: Box, col: string, a: number, dir = 1) {
  if (a <= 0 || !b.w) return;
  const { x, y, w, h } = b;
  c.save();
  c.globalAlpha *= clamp(a);
  const g = c.createLinearGradient(
    x - dir * w * 0.62,
    y - h * 0.38,
    x + dir * w * 0.55,
    y + h * 0.39
  );
  g.addColorStop(0, rgba(col, 0));
  g.addColorStop(0.48, rgba(col, 0.25));
  g.addColorStop(0.8, col);
  g.addColorStop(1, '#fff9ec');
  rounded(c, x, y, w + 1, h + 1, w * 0.074, b.frame);
  c.shadowBlur = 10;
  c.shadowColor = col;
  stroke(c, g, 2.4);
  c.shadowBlur = 0;
  stroke(c, '#fff9df', 0.68, 0.8);
  c.clip();
  halo(c, x + w * 0.51 * dir, y + h * 0.35, w * 0.26, h * 0.56, col, 0.59);
  halo(c, x + w * 0.2 * dir, y + h * 0.51, w * 0.68, h * 0.14, col, 0.44);
  c.restore();
}
export function glint(c: C, b: Box, t: number, col: string, a: number) {
  if (t <= 0 || t >= 1 || a <= 0) return;
  c.save();
  rounded(c, b.x, b.y, b.w, b.h, b.w * 0.07, b.frame);
  c.clip();
  const start = b.x + (t * 2.1 - 1.4) * b.w;
  const g = c.createLinearGradient(start, b.y, start + b.w * 0.65, b.y + b.h * 0.24);
  for (const [f, s] of [
    [0, 0],
    [0.21, 0.2],
    [0.39, 0.74],
    [0.42, 0.94],
    [0.51, 0.72],
    [0.67, 0.22],
    [1, 0],
  ]) {
    g.addColorStop(f, rgba(f > 0.27 && f < 0.5 ? '#fffbed' : col, s * a));
  }
  c.fillStyle = g;
  if (b.frame) c.fill();
  else c.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
  c.restore();
}
export function card(
  c: C,
  b: Box,
  texture: HTMLImageElement | undefined,
  angle = 0,
  z = 0,
  sheen = 0,
  color = '#ddf2ff',
  tilt = 0
) {
  if (!texture || !texture.naturalWidth) return;
  local(c, b.x, b.y, angle, 1, 1, () => {
    const w = b.w,
      h = b.h;
    const pos = box(0, 0, w, h);
    pos.frame = b.frame;
    c.transform(cos(tilt), sin(tilt) * 0.085, -sin(tilt) * 0.036, 1, 0, 0);
    c.save();
    c.shadowColor = rgba('#030416', 0.52 + 0.18 * z);
    c.shadowBlur = 2 + min(w * 0.17, 22) * z;
    c.shadowOffsetX = (4 + w * 0.035) * z;
    c.shadowOffsetY = 2 + (8 + w * 0.06) * z;
    c.fillStyle = '#211d32';
    rounded(c, 0, 1, w + 1, h + 1, w * 0.067, b.frame);
    c.fill();
    c.restore();
    c.save();
    rounded(c, 0, 0, w, h, w * 0.068, b.frame);
    c.clip();
    c.fillStyle = '#f6f5fb';
    c.fillRect(-w / 2, -h / 2, w, h);
    drawFlightPrint(c, texture, w, h, b.frame);
    const grad = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    for (const [a, b] of [
      [0, 0.45],
      [0.28, 0.03],
      [0.7, 0.01],
      [0.96, 0.14],
      [1, 0.4],
    ])
      grad.addColorStop(a, rgba(color, b * z));
    c.fillStyle = grad;
    c.fillRect(-w / 2, -h / 2, w, h);
    c.restore();
    glint(c, pos, sheen, color, 0.27 + 0.12 * z);
    rounded(c, 0, 0, w, h, w * 0.067, b.frame);
    stroke(c, color, 0.6 + z * 0.7, 0.42 + z * 0.34);
  });
}
export function motes(
  c: C,
  center: P,
  w: number,
  h: number,
  num: number,
  t: number,
  col: string,
  amp: number,
  dx = 0,
  dy = -23
) {
  if (amp <= 0) return;
  for (let i = 0; i < num; i++) {
    const q = rng(i + 36),
      v = rng(i + 221);
    const x = center.x + (rng(i + 57) - 0.5) * w + dx * t * (0.6 + q);
    const y = center.y + (rng(i + 91) - 0.5) * h + dy * t * (0.45 + q);
    const a = amp * (0.18 + 0.72 * (0.5 + 0.5 * cos(6.1 * t + v * tau)) ** 2);
    if (v > 0.86) gloss(c, x, y, 1.4 + q * 3, col, a, 0.65, 0.13);
    else dot(c, x, y, 0.38 + 1.28 * q * q, col, a);
  }
}
export function trail(
  c: C,
  a: P,
  b: P,
  d: P,
  t: number,
  size: number,
  col: string,
  a0: number,
  tail = 0.42
) {
  if (t <= 0 || a0 <= 0) return;
  for (let j = 0; j < 17; j++) {
    const k = t - (j * tail) / 17,
      r = k - tail / 17;
    if (r > 1 || k < 0) continue;
    const v = 1 - j / 17,
      m = quad(a, b, d, clamp(k)),
      n = quad(a, b, d, clamp(r));
    c.beginPath();
    c.moveTo(m.x, m.y);
    c.lineTo(n.x, n.y);
    stroke(c, col, v * size * 4, 0.093 * a0 * v);
    stroke(c, col, v * size, a0 * v * 0.93);
  }
}
let heartShape: Path2D | undefined;
export function spectrum(c: C, x: number, y: number, r: number) {
  const g = c.createLinearGradient(x - r, y - 0.42 * r, x + r, y + 0.42 * r);
  ['#ff7bba', '#ff9770', '#ffe764', '#78f4ac', '#5fd8ff', '#9c82ff', '#ff91d5'].forEach((v, i) =>
    g.addColorStop(i / 6, v)
  );
  return g;
}
export function heart(c: C, x: number, y: number, r: number, col: string, a: number, all = false) {
  const heartPath = (heartShape ??= new Path2D(
    'M0 8C-2 6.6-8.7 2.1-8.7-2.6C-8.7-7.7-2.4-9.5 0-5.5C2.4-9.5 8.7-7.7 8.7-2.6C8.7 2.1 2 6.6 0 8Z'
  ));
  const f = r / 9;
  if (f <= 0.02 || a <= 0) return;
  withAlpha(c, a, () =>
    local(c, x, y, 0, f, f, () => {
      halo(c, 0, 0, 19, 20, col, 0.62);
      c.shadowColor = rgba('#2c1243', 0.48);
      c.shadowBlur = 3;
      c.fillStyle = all ? spectrum(c, 0, 0, 9) : col;
      c.fill(heartPath);
      c.strokeStyle = '#fffdf7';
      c.lineWidth = 1.1;
      c.stroke(heartPath);
      c.shadowBlur = 0;
      local(c, -3.8, -4.8, -0.86, 1.7, 0.83, () => dot(c, 0, 0, 1, '#ffffff', 0.85));
      if (all) {
        c.fillStyle = '#29183f';
        c.font = '900 5.8px system-ui';
        c.textAlign = 'center';
        c.fillText('ALL', 0, 1);
      }
    })
  );
}
export function sign(
  c: C,
  x: number,
  y: number,
  r: number,
  text: string,
  color: string,
  opacity: number
) {
  withAlpha(c, opacity, () => {
    c.fillStyle = color;
    c.font = '800 ' + r + 'px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = '#100f26';
    c.shadowBlur = 4;
    c.strokeStyle = rgba('#0e1022', 0.56);
    c.lineWidth = 2;
    c.strokeText(text, x, y);
    c.fillText(text, x, y);
  });
}
export function vignette(c: C, l: StageLayout, center: P, col: string, a: number, radius: number) {
  if (a <= 0) return;
  // Two or three simultaneous gains share the same dimming level.
  if (l.concurrent && l.concurrent > 1) a = 1 - (1 - a) ** (1 / l.concurrent);
  const g = c.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius);
  g.addColorStop(0, rgba(col, a * 0.21));
  g.addColorStop(0.44, rgba(col, 0.59 * a));
  g.addColorStop(1, rgba(col, a));
  c.fillStyle = g;
  c.fillRect(0, 0, l.w, l.h);
}
