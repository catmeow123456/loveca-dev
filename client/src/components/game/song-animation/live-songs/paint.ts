import { appendCardFrame, getMemberFrame, type MemberFrame } from '@/lib/cardFrame';

/** All geometry is in CSS pixels. Colours are sRGB #rrggbb. */
export type Ink = CanvasRenderingContext2D;
export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number; frame?: MemberFrame };
export const tau = 2 * Math.PI;
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function ease(t: number, start = 0, end = 1) {
  const p = clamp((t - start) / (end - start));
  return p * p * (3 - 2 * p);
}
export const fade = (t: number, a: number, b: number, c: number, d: number) =>
  ease(t, a, b) * (1 - ease(t, c, d));
export const pulse = (t: number, mid: number, width: number) =>
  Math.exp(-(((t - mid) / width) ** 2));
export const point = (x: number, y: number): Point => ({ x, y });
export const arc = (a: Point, b: Point, t: number, h = 0) =>
  point(mix(a.x, b.x, t), mix(a.y, b.y, t) - Math.sin(t * Math.PI) * h);
const randoms = Array.from({ length: 1024 }, (_, i) => {
  const v = Math.sin(i * 127.1 + 91.34) * 43758.5453;
  return v - Math.floor(v);
});
export const rand = (index: number) => randoms[index & 1023];

/** Measure the real print in viewport coordinates before shifting into the cropped canvas. */
export function measureBox(el: Element, left: number, top: number): Box {
  const r = el.getBoundingClientRect();
  return {
    x: r.left - left + r.width / 2,
    y: r.top - top + r.height / 2,
    w: r.width,
    h: r.height,
    frame: el.hasAttribute('data-card-surface') ? getMemberFrame(el, r) : undefined,
  };
}

/** Offsets from the centre in screen-facing card widths/heights. A resting
 * member's printed top edge is a side edge on the table. */
export function cardPoint(b: Box, x: number, y: number) {
  if (!b.frame) return point(b.x + b.w * x, b.y + b.h * y);
  const q = b.frame.corners;
  let tl = 0;
  for (let i = 1; i < 4; i++) {
    if (q[i].x + q[i].y < q[tl].x + q[tl].y) tl = i;
  }
  const top = arc(q[tl], q[(tl + 1) % 4], x + 0.5);
  const bottom = arc(q[(tl + 3) % 4], q[(tl + 2) % 4], x + 0.5);
  const p = arc(top, bottom, y + 0.5);
  return point(b.x + (p.x - 0.5) * b.w, b.y + (p.y - 0.5) * b.h);
}

export function rounded(c: Ink, b: Box, extra = 0) {
  c.beginPath();
  appendCardFrame(
    c,
    b.x - b.w / 2 - extra,
    b.y - b.h / 2 - extra,
    b.w + extra * 2,
    b.h + extra * 2,
    Math.max(2, Math.min(b.w, b.h) * 0.055 + extra),
    b.frame
  );
}
export function stroke(c: Ink, col: string | CanvasGradient, width: number, opacity = 1) {
  const alpha = c.globalAlpha;
  c.globalAlpha = alpha * clamp(opacity);
  c.strokeStyle = col;
  c.lineWidth = width;
  c.stroke();
  c.globalAlpha = alpha;
}
export function dot(c: Ink, x: number, y: number, r: number, col: string, opacity = 1) {
  if (opacity <= 0.002 || r <= 0) return;
  const alpha = c.globalAlpha;
  c.globalAlpha = alpha * clamp(opacity);
  c.fillStyle = col;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
  c.globalAlpha = alpha;
}
export function light(c: Ink, p: Point, rx: number, ry: number, col: string, alpha = 1, tilt = 0) {
  if (alpha < 0.004 || rx < 0.1 || ry < 0.1) return;
  c.save();
  c.translate(p.x, p.y);
  if (tilt) c.rotate(tilt);
  c.scale(rx, ry);
  c.globalAlpha *= clamp(alpha);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, col);
  g.addColorStop(0.21, col + 'aa');
  g.addColorStop(0.5, col + '47');
  g.addColorStop(1, col + '00');
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
export function glint(c: Ink, p: Point, r: number, col: string, alpha = 1, tilt = 0) {
  if (alpha < 0.01 || r < 0.1) return;
  light(c, p, 2.25 * r, 1.65 * r, col, 0.62 * alpha, tilt);
  c.save();
  c.translate(p.x, p.y);
  c.rotate(tilt);
  c.scale(r, r);
  c.globalAlpha *= clamp(alpha);
  c.fillStyle = '#fffdf1';
  c.beginPath();
  c.moveTo(-1, 0);
  c.quadraticCurveTo(-0.09, -0.05, 0, -0.8);
  c.quadraticCurveTo(0.08, -0.05, 1, 0);
  c.quadraticCurveTo(0.07, 0.04, 0, 0.8);
  c.quadraticCurveTo(-0.08, 0.04, -1, 0);
  c.fill();
  c.restore();
}
export function beam(
  c: Ink,
  a: Point,
  b: Point,
  base: number,
  tip: number,
  col: string,
  alpha: number
) {
  if (alpha < 0.004) return;
  const h = Math.atan2(b.y - a.y, b.x - a.x);
  const x = Math.sin(h),
    y = -Math.cos(h);
  const g = c.createLinearGradient(a.x, a.y, b.x, b.y);
  g.addColorStop(0, col);
  g.addColorStop(0.55, col + '66');
  g.addColorStop(1, col + '00');
  const old = c.globalAlpha;
  c.globalAlpha = old * clamp(alpha);
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(a.x + x * base, a.y + y * base);
  c.lineTo(b.x + x * tip, b.y + y * tip);
  c.lineTo(b.x - x * tip, b.y - y * tip);
  c.lineTo(a.x - x * base, a.y - y * base);
  c.fill();
  c.globalAlpha = old;
}
// A soft transverse falloff keeps the large shafts in haze. Cache tiny
// brushes by palette colour; no per-frame blur filters or canvas readbacks.
const brushes = new Map<string, HTMLCanvasElement>();
export function shaft(c: Ink, a: Point, b: Point, tip: number, col: string, alpha: number) {
  if (alpha < 0.005 || tip < 1) return;
  let brush = brushes.get(col);
  if (!brush) {
    brush = document.createElement('canvas');
    brush.width = 96;
    brush.height = 144;
    const k = brush.getContext('2d');
    if (!k) return;
    for (let i = 0; i < brush.height; i++) {
      const q = (i + 0.5) / brush.height;
      const r = 6 + 41 * q;
      const g = k.createLinearGradient(48 - r, i, 48 + r, i);
      g.addColorStop(0, col + '00');
      g.addColorStop(0.24, col + '80');
      g.addColorStop(0.5, col);
      g.addColorStop(0.76, col + '80');
      g.addColorStop(1, col + '00');
      k.globalAlpha = (1 - q) ** 0.6 * (1 - 0.36 * q);
      k.fillStyle = g;
      k.fillRect(0, i, 96, 1);
    }
    brushes.set(col, brush);
  }
  c.save();
  c.translate(a.x, a.y);
  c.rotate(Math.atan2(a.x - b.x, b.y - a.y));
  c.globalAlpha *= clamp(alpha);
  c.drawImage(brush, -tip, 0, tip * 2, Math.hypot(a.x - b.x, a.y - b.y));
  c.restore();
}

/** A travelling filament with a short tapered after-image. */
export function filament(
  c: Ink,
  path: (t: number) => Point,
  head: number,
  length: number,
  col: string,
  width: number,
  alpha: number
) {
  if (alpha < 0.01 || head <= 0) return;
  const start = clamp(head - length),
    end = clamp(head);
  if (end <= start) return;
  const a = path(start),
    b = path(end);
  const g = c.createLinearGradient(a.x, a.y, b.x, b.y);
  g.addColorStop(0, col + '00');
  g.addColorStop(0.78, col + 'cc');
  g.addColorStop(1, '#fffffc');
  c.beginPath();
  c.moveTo(a.x, a.y);
  for (let i = 1; i <= 18; i++) {
    const p = path(mix(start, end, i / 18));
    c.lineTo(p.x, p.y);
  }
  stroke(c, col, width * 5, alpha * 0.13);
  stroke(c, g, width, alpha);
}
export function heart(c: Ink, p: Point, r: number, col: string, alpha: number) {
  if (alpha < 0.01 || r <= 0.2) return;
  light(c, p, r * 2.6, r * 2.4, col, alpha * 0.9);
  c.save();
  c.translate(p.x, p.y);
  c.scale(r, r);
  c.globalAlpha *= clamp(alpha);
  const g = c.createLinearGradient(-0.5, -0.9, 0.1, 0.55);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.32, col);
  g.addColorStop(1, col);
  c.beginPath();
  c.moveTo(0, 0.94);
  c.bezierCurveTo(-0.47, 0.48, -1, -0.02, -1, -0.4);
  c.bezierCurveTo(-1, -1, -0.28, -1.13, 0, -0.57);
  c.bezierCurveTo(0.28, -1.13, 1, -1, 1, -0.4);
  c.bezierCurveTo(1, -0.02, 0.47, 0.48, 0, 0.94);
  c.fillStyle = g;
  c.fill();
  stroke(c, '#fffee9', 0.073);
  glint(c, point(-0.23, -0.18), 0.45, '#ffffff', 0.9);
  c.restore();
}
export function sparks(c: Ink, p: Point, time: number, reach: number, col: string, n = 30) {
  if (time < 0 || time > 1) return;
  const r = 1 - (1 - time) ** 3,
    alpha = 1 - ease(time, 0.08, 1);
  for (let i = 0; i < n; i++) {
    const d = rand(i + 11) * tau,
      dist = (0.23 + 0.77 * rand(i + 44)) * reach * r;
    const x = p.x + dist * Math.cos(d),
      y = p.y + dist * Math.sin(d) * 0.61 + reach * time * time * 0.24;
    if (i % 7 === 0) glint(c, point(x, y), reach * 0.05, col, alpha * 0.84, d);
    else dot(c, x, y, reach * (0.004 + rand(i + 53) * 0.011), i % 3 ? col : '#fffdf3', alpha);
  }
}
