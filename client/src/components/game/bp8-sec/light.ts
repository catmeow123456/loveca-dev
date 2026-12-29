import { appendCardFrame } from '@/lib/cardFrame';
import {
  type C,
  type Box,
  type P,
  local,
  halo,
  rng,
  rgba,
  gloss,
  stroke,
  dot,
  mix,
  smooth,
  clamp,
  rounded,
  sin,
  cos,
  PI,
} from '@/components/game/bp9-sec/drawing';
export * from '@/components/game/bp9-sec/drawing';
export const gold = '#ffb632',
  sun = '#ffe36c',
  cream = '#fff6c6',
  ocean = '#52d6ff',
  foam = '#e5fcff';
export type Stage = {
  w: number;
  h: number;
  mobile: boolean;
  top: number;
  bottom: number;
  side: 'self' | 'opponent';
  hand: Box;
  deck: Box;
  wait: Box;
  focus: Box;
  mate: Box;
  slots: Box[];
  panel: Box;
  strip: Box;
  hearts: Box;
  hits: Box[];
  from?: Box;
  to?: Box & { angle?: number };
  heldMs?: number;
  art?: HTMLImageElement;
  back?: HTMLImageElement;
};
export function exposure(c: C, b: Box, color: string, energy: number, source: P) {
  if (!b.w || energy < 0.003) return;
  const dx = source.x - b.x,
    dy = source.y - b.y,
    dist = Math.max(1, Math.hypot(dx, dy)),
    nx = dx / dist,
    ny = dy / dist;
  const x = b.x + b.w * nx * 0.5,
    y = b.y + b.h * ny * 0.5;
  c.save();
  c.globalAlpha *= clamp(energy);
  halo(c, x, y, b.w * 0.91, b.h * 0.87, color, 0.37);
  rounded(c, b.x, b.y, b.w + 0.5, b.h + 0.5, b.w * 0.067, b.frame);
  const g = c.createLinearGradient(x, y, x - b.w * nx * 0.77, y - b.h * ny * 0.77);
  g.addColorStop(0, '#fff8dc');
  g.addColorStop(0.36, rgba(color, 0.86));
  g.addColorStop(1, rgba(color, 0));
  c.shadowColor = color;
  c.shadowBlur = 11;
  stroke(c, g, 2.35, 0.92);
  c.shadowBlur = 0;
  c.clip();
  halo(c, x + nx * b.w * 0.06, y + ny * b.w * 0.06, b.w * 0.82, b.h * 0.77, color, 0.56);
  halo(
    c,
    x + nx * b.w * 0.01,
    y + ny * b.h * 0.01,
    b.w * 0.52,
    b.w * 0.066,
    '#fffdf3',
    0.67,
    Math.atan2(ny, nx) + PI * 0.5
  );
  c.restore();
}
export function spot(
  c: C,
  s: Stage,
  b: P,
  power: number,
  ink = '#110c29',
  radius = 245,
  cut: Box[] = s.slots
) {
  if (power <= 0.001) return;
  c.save();
  c.beginPath();
  c.rect(0, s.top, s.w, s.bottom - s.top);
  for (const v of cut)
    if (v.w > 1 && v.x - v.w / 2 >= 0 && v.y - v.h / 2 >= s.top && v.y + v.h / 2 <= s.bottom)
      appendCardFrame(c, v.x - v.w / 2, v.y - v.h / 2, v.w, v.h, v.w * 0.07, v.frame);
  c.clip('evenodd');
  const d = Math.max(radius * 1.2, Math.hypot(s.w, s.h) * 0.75);
  const v = c.createRadialGradient(b.x, b.y, 2, b.x, b.y, d);
  v.addColorStop(0, rgba(ink, 0.18 * power));
  v.addColorStop(Math.min(0.65, radius / d), rgba(ink, 0.57 * power));
  v.addColorStop(1, rgba(ink, 0.46 * power));
  c.fillStyle = v;
  c.fillRect(0, s.top, s.w, s.bottom - s.top);
  c.restore();
}
export function ray(
  c: C,
  from: P,
  to: P,
  luma: number,
  thickness: number,
  color: string,
  hot = '#fffee8'
) {
  if (luma < 0.002 || thickness < 0.03) return;
  const gap = Math.hypot(to.x - from.x, to.y - from.y);
  if (gap < 0.1) return;
  local(c, from.x, from.y, Math.atan2(to.y - from.y, to.x - from.x), 1, 1, () => {
    const g = c.createLinearGradient(0, 0, gap, 0);
    g.addColorStop(0, rgba(color, 0));
    g.addColorStop(0.28, rgba(color, luma * 0.73));
    g.addColorStop(0.66, rgba(hot, luma));
    g.addColorStop(1, rgba(color, 0));
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(gap * 0.6, -thickness, gap, 0);
    c.quadraticCurveTo(gap * 0.55, thickness, 0, 0);
    c.fillStyle = g;
    c.fill();
  });
}
export function spark(c: C, x: number, y: number, r: number, col: string, a: number, ang = 0) {
  if (a < 0.005 || r < 0.2) return;
  halo(c, x, y, r * 2.7, r * 2.2, col, 0.44 * a);
  gloss(c, x, y, r, col, a, 1.55, ang);
  gloss(c, x, y, r * 0.57, '#fff8cd', 0.56 * a, 0.85, ang + PI * 0.25);
  dot(c, x, y, r * 0.16, '#fffef3', a);
}
export function ribbon(
  c: C,
  path: (f: number) => P,
  head: number,
  tail: number,
  width: number,
  col: string,
  alpha: number,
  offset = 0
) {
  if (alpha < 0.005 || head <= 0 || head >= 1 + tail) return;
  const n = 22;
  const a = Math.max(0, head - tail),
    b = Math.min(1, head);
  let last = path(a);
  for (let i = 1; i <= n; i++) {
    const f = mix(a, b, i / n),
      pos = path(f),
      q = 1 - (head - f) / tail;
    const v = q * q * (3 - 2 * q);
    if (offset) {
      pos.y += sin(f * 10 + head * 2) * offset * (1 - q);
    }
    c.beginPath();
    c.moveTo(last.x, last.y);
    c.lineTo(pos.x, pos.y);
    stroke(c, col, Math.max(0.2, width * (0.12 + 0.88 * v)), alpha * (0.1 + 0.9 * v));
    last = pos;
  }
}
export function gleam(c: C, loc: P, sz: number, col: string, a: number, tilt = 0) {
  local(c, loc.x, loc.y, tilt, 1, 1, () => {
    halo(c, 0, 0, sz * 4.1, sz * 0.78, col, 0.6 * a);
    halo(c, 0, 0, sz * 2.6, sz * 0.12, '#ffffff', 0.91 * a);
    ray(c, { x: -sz * 5, y: 0 }, { x: sz * 4, y: 0 }, a, sz * 0.09, col);
    spark(c, 0, 0, sz, col, a);
  });
}
export function moteBurst(
  c: C,
  b: P,
  spread: number,
  n: number,
  progress: number,
  opacity: number,
  col: string,
  seed = 10
) {
  if (progress <= 0 || progress >= 1 || opacity < 0.002) return;
  const f = 1 - (1 - progress) ** 2;
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + seed,
      rad = spread * (0.29 + rng(i + seed) * 0.75) * f;
    const x = b.x + cos(a) * rad,
      y = b.y + sin(a) * rad * 0.77 + progress * progress * spread * 0.24;
    const k =
      opacity *
      (1 - progress ** 1.35) *
      smooth(progress, 0, 0.085) *
      (0.55 + sin(PI * progress * 5 + i * 12.44) * 0.42);
    if (i % 4 === 0) gloss(c, x, y, 2.4 + rng(i + seed + 20) * 4, col, k, 0.78, a + f * 0.77);
    else dot(c, x, y, 0.59 + rng(i + seed + 8) * 1.25, i % 3 === 0 ? col : '#fffeea', k);
  }
}
