import { appendCardFrame } from '@/lib/cardFrame';
import {
  type C,
  type Box,
  type P,
  halo,
  rounded,
  rgba,
  dot,
  stroke,
  withAlpha,
  p,
  lerp,
  clamp,
  mix,
  PI,
  sin,
  cos,
} from '../bp9-sec/drawing';

export function gleam(
  c: C,
  x: number,
  y: number,
  r: number,
  tint: string,
  a = 1,
  angle = 0.12,
  ratio = 0.63
) {
  if (r < 0.15 || a < 0.004) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.globalAlpha *= clamp(a);
  halo(c, 0, 0, r * 1.6, r * 1.3, tint, 0.63);
  halo(c, 0, 0, r * 0.49, r * 1.8, tint, 0.49);
  c.fillStyle = '#fffdeb';
  c.beginPath();
  c.moveTo(0, -r);
  for (const [sx, sy] of [
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ]) {
    if (sx === -sy) c.quadraticCurveTo(sx * r * 0.044, sy * r * 0.078, sx * r * ratio, 0);
    else c.quadraticCurveTo(sx * r * 0.044, sy * r * 0.078, 0, sy * r);
  }
  c.fill();
  dot(c, 0, 0, r * 0.109, '#ffffff');
  c.restore();
}

export function ellipse(
  c: C,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string | CanvasGradient,
  a = 1,
  angle = 0
) {
  if (w <= 0 || h <= 0 || a <= 0) return;
  c.save();
  c.globalAlpha *= clamp(a);
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, w, h, angle, 0, 2 * PI);
  c.fill();
  c.restore();
}
export function ramp(c: C, x: number, y: number, x1: number, y1: number, ...colors: string[]) {
  const g = c.createLinearGradient(x, y, x1, y1);
  colors.forEach((color, index) => g.addColorStop(index / (colors.length - 1), color));
  return g;
}

/** Graduated edge light with spill onto the local playmat and a clear illustration. */
export function spill(c: C, b: Box, col: string, level: number, angle = -0.8, scale = 1) {
  if (level <= 0) return;
  const { x, y, w, h } = b;
  const u = Math.min(w, h);
  withAlpha(c, level, () => {
    c.save();
    c.beginPath();
    c.rect(x - u * 2.3, y - u * 2.3, u * 4.6, u * 4.6);
    appendCardFrame(c, x - w * 0.49, y - h * 0.49, w * 0.98, h * 0.98, u * 0.065, b.frame);
    c.clip('evenodd');
    halo(c, x, y, w * 1.65 * scale, h * 1.23 * scale, '#15132f', 0.64);
    halo(
      c,
      x + cos(angle) * w * 0.47,
      y + sin(angle) * h * 0.46,
      u * 1.2 * scale,
      u * 0.96 * scale,
      col,
      0.66
    );
    halo(c, x - w * 0.22, y + h * 0.49, u * scale, u * 0.25, col, 0.47);
    c.restore();
    const dx = cos(angle) * w * 0.55,
      dy = sin(angle) * h * 0.52;
    const edge = ramp(c, x - dx, y - dy, x + dx, y + dy, rgba(col, 0.25), col, '#fffeec');
    rounded(c, x, y, w + 1, h + 1, u * 0.063, b.frame);
    stroke(c, rgba(col, 0.36), 5.8);
    stroke(c, edge, 1.9);
    c.save();
    c.clip();
    halo(c, x + dx * 1.15, y + dy * 1.15, u * 0.68, u * 0.58, col, 0.47);
    c.restore();
  });
}
export type Curve = (u: number) => P;
export const arc =
  (a: P, b: P, lift: number): Curve =>
  (t) => {
    const v = lerp(a, b, t);
    return p(v.x, v.y + 4 * t * (1 - t) * lift);
  };
export function line(
  c: C,
  f: Curve,
  start: number,
  end: number,
  col: string | CanvasGradient,
  width: number,
  a = 1,
  steps = 28
) {
  if (end - start < 0.002 || a < 0.003) return;
  c.beginPath();
  for (let j = 0; j <= steps; j++) {
    const v = f(mix(start, end, j / steps));
    if (j) c.lineTo(v.x, v.y);
    else c.moveTo(v.x, v.y);
  }
  stroke(c, col, width, a);
}
/** A short moving reflection with a tail that narrows toward its origin. */
export function ribbon(
  c: C,
  f: Curve,
  start: number,
  end: number,
  width: number,
  col: string,
  alpha: number
) {
  if (end - start < 0.002 || alpha <= 0) return;
  const n = 26;
  const a = f(start),
    b = f(end);
  const color = ramp(c, a.x, a.y, b.x, b.y, rgba(col, 0), rgba(col, 0.55), col, '#fff9dc');
  withAlpha(c, alpha, () => {
    c.beginPath();
    for (const side of [-1, 1]) {
      for (let j = 0; j <= n; j++) {
        const s = side === 1 ? 1 - j / n : j / n,
          t = mix(start, end, s),
          point = f(t);
        const next = f(t + 0.002);
        const angle = Math.atan2(next.y - point.y, next.x - point.x) + PI * 0.5;
        const w = width * (0.12 + 0.88 * s) * Math.pow(Math.max(0, sin(s * PI)), 0.62);
        c.lineTo(point.x + side * cos(angle) * w, point.y + side * sin(angle) * w);
      }
    }
    c.closePath();
    c.fillStyle = color;
    c.fill();
    line(c, f, start, end, color, 1.1);
  });
}
export function lens(c: C, at: P, r: number, color: string, a: number) {
  if (r <= 0 || a <= 0) return;
  const { x, y } = at;
  withAlpha(c, a, () => {
    halo(c, x, y, r * 1.55, r * 1.55, color, 0.25);
    const g = c.createRadialGradient(x - r * 0.18, y - r * 0.18, r * 0.01, x, y, r);
    for (const [s, v] of [
      [0, 0.08],
      [0.65, 0.14],
      [0.81, 0.29],
      [0.93, 0.73],
      [1, 0.12],
    ])
      g.addColorStop(s, rgba(color, v));
    ellipse(c, x, y, r, r, g);
    c.beginPath();
    c.arc(x, y, r * 0.82, PI * 1.09, PI * 1.63);
    stroke(c, '#ffffff', Math.max(0.75, r * 0.13), 0.9);
    c.beginPath();
    c.arc(x, y, r * 0.85, PI * 0.16, PI * 0.56);
    stroke(c, '#fff4b8', Math.max(0.58, r * 0.09), 0.73);
    ellipse(c, x - r * 0.28, y - r * 0.43, 0.21 * r, 0.1 * r, '#ffffff', 0.9, -0.49);
  });
}
