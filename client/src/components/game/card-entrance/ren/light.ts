import { effectPixelRatio } from '@/lib/effectPixelRatio';
import { appendCardFrame, getMemberFrame, type MemberFrame } from '@/lib/cardFrame';
export type C = CanvasRenderingContext2D;
export type Point = { x: number; y: number };
export type Bounds = Point & { w: number; h: number; frame?: MemberFrame };
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const mix = (v: number, w: number, t: number) => v + (w - v) * t;
export function fade(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export function pulse(t: number, peak: number, spread: number) {
  const v = (t - peak) / spread;
  return Math.exp(-v * v);
}
export function seed(i = 42) {
  return () => ((i = (Math.imul(i, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
}
export function scaleCanvas(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  density = 1.5,
  detail: 'light' | 'card' = 'light'
) {
  const d = Math.min(effectPixelRatio(w, h, detail), density, Math.sqrt(3200000 / (w * h)));
  canvas.width = Math.round(w * d);
  canvas.height = Math.round(h * d);
  const c = canvas.getContext('2d')!;
  c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  return c;
}
export function stops(gradient: CanvasGradient, colors: [number, string][]) {
  for (const [p, color] of colors) gradient.addColorStop(p, color);
  return gradient;
}
export function glow(
  c: C,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  power = 1,
  angle = 0
) {
  if (power < 0.002 || w < 0.1 || h < 0.1) return;
  c.save();
  c.translate(x, y);
  if (angle) c.rotate(angle);
  c.scale(w, h);
  c.globalAlpha *= clamp(power);
  c.fillStyle = stops(c.createRadialGradient(0, 0, 0, 0, 0, 1), [
    [0, color],
    [0.23, color + 'aa'],
    [0.55, color + '3a'],
    [1, color + '00'],
  ]);
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
export function spark(c: C, x: number, y: number, r: number, tint: string, power = 1, angle = 0) {
  if (power <= 0.008 || r < 0.35) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.globalAlpha *= clamp(power);
  glow(c, 0, 0, r * 1.75, r * 1.75, tint, 0.52);
  glow(c, 0, 0, 1.55 * r, r * 0.09, tint, 0.92);
  c.fillStyle = '#fffcf0';
  c.beginPath();
  c.moveTo(0, -r);
  c.quadraticCurveTo(r * 0.035, -r * 0.06, 0.68 * r, 0);
  c.quadraticCurveTo(0.03 * r, 0.07 * r, 0, r);
  c.quadraticCurveTo(-0.03 * r, 0.07 * r, -0.68 * r, 0);
  c.quadraticCurveTo(-0.03 * r, -0.08 * r, 0, -r);
  c.fill();
  c.restore();
}
export function curve(a: Point, b: Point, d: Point, e: Point, t: number): Point {
  const p = 1 - t;
  return {
    x: p * p * p * a.x + 3 * p * p * t * b.x + 3 * p * t * t * d.x + t * t * t * e.x,
    y: p * p * p * a.y + 3 * p * p * t * b.y + 3 * p * t * t * d.y + t * t * t * e.y,
  };
}
// Paired strokes of unequal width, tapered to zero at both ends. All movement
// samples one cubic; there is no particle-specific path or elapsed-time drift.
export function ribbon(
  c: C,
  path: (t: number) => Point,
  from: number,
  to: number,
  width: number,
  colors: string[],
  power: number
) {
  if (to <= from || power < 0.002) return;
  const start = path(from),
    end = path(to);
  const g = c.createLinearGradient(start.x, start.y, end.x, end.y);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  const right: Point[] = [];
  c.save();
  c.globalAlpha *= clamp(power);
  c.fillStyle = g;
  c.beginPath();
  for (let i = 0; i <= 42; i++) {
    const f = i / 42,
      t = mix(from, to, f),
      p = path(t),
      q = path(t + 0.001);
    const dx = q.x - p.x,
      dy = q.y - p.y,
      k = (width * Math.pow(Math.sin(f * Math.PI), 0.78)) / Math.max(0.001, Math.hypot(dx, dy));
    c.lineTo(p.x + k * dy, p.y - k * dx);
    right.push({ x: p.x - k * dy, y: p.y + k * dx });
  }
  for (let i = right.length - 1; i >= 0; i--) c.lineTo(right[i].x, right[i].y);
  c.closePath();
  c.fill();
  c.restore();
}
export function box(r: DOMRect, element?: Element): Bounds {
  return {
    x: r.left + r.width * 0.5,
    y: r.top + r.height * 0.5,
    w: r.width,
    h: r.height,
    frame: getMemberFrame(element, r),
  };
}
export function fillet(c: C, b: Bounds, r = Math.min(7, b.w * 0.069)) {
  c.beginPath();
  appendCardFrame(c, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, r, b.frame);
}
