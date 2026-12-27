import type { RefObject } from 'react';
import type { RinMark } from '@/lib/bp8Sec';
import {
  type C,
  type P,
  box,
  p,
  PI,
  cos,
  sin,
  u,
  mix,
  smooth,
  time,
  halo,
  rim,
  glint,
  moteBurst,
  gold,
  sun,
  cream,
  ribbon,
  gleam,
  spark,
  withAlpha,
  heart,
} from './light';
import { star, festoon, meteor } from './stars';

type Rect = { x: number; y: number; width: number; height: number };
type Token = {
  rinFrom?: string;
  delay: number;
  sourceCard: Rect;
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  emitted: boolean;
};
/** Private to one mounted board. Both canvases use the drawer's actual start time. */
export type RinCheer = {
  marks: readonly RinMark[];
  startedAt?: number;
  finish?: () => void;
  done?: boolean;
};
export type RinCheerRef = RefObject<RinCheer | null>;
const pigment: Record<string, string> = {
  RED: '#ff4768',
  BLUE: '#53b9ff',
  PINK: '#ffa0cf',
  PURPLE: '#c2a2ff',
  GREEN: '#61df94',
  RAINBOW: '#f5e8ff',
};
export function drawMarquee(
  c: C,
  tokens: Token[],
  t: number,
  strip: Rect | null,
  scroll: number,
  emerge: number,
  speed: number
) {
  const lit = tokens.filter((m) => !!m.rinFrom);
  if (!lit.length || !strip) return;
  const age = (t - emerge - lit[0].delay) / speed,
    spread = (lit.at(-1)!.delay - lit[0].delay) / speed;
  const a = time(age, -20, 66, spread + 206, spread + 461);
  if (!a) return;
  const x = strip.x,
    y = strip.y,
    w = strip.width;
  c.save();
  c.beginPath();
  c.rect(x - 2, y - 13, w + 4, strip.height + 16);
  c.clip();
  const L = lit[0].sourceCard,
    R = lit.at(-1)!.sourceCard;
  const start = L.x + L.width * 0.24 - scroll,
    end = R.x + R.width * 0.82 - scroll,
    mark = smooth(age, 22, spread + 151);
  const curve = (n: number) =>
    p(mix(start, end, n), y + 7 + Math.sin(n * PI) * 15 - 5 * sin(n * PI * 3));
  const point = curve(mark);
  halo(c, point.x, point.y, 85, 59, '#ff9c29', 0.57 * a);
  if (lit.length > 1) {
    festoon(
      c,
      p(start - 11, y + 1),
      p((start + end) / 2, y + 21),
      p(end + 11, y - 2),
      (age * 335) / (spread + 80),
      a * 0.95,
      Math.min(14, lit.length * 3),
      2.9
    );
    meteor(c, curve, mark + 0.41 * u(age, spread + 151, spread + 314), a, 9.4, age * 0.011, 0.39);
  }
  c.restore();
}
export function drawConverted<T extends Token>(
  c: C,
  token: T,
  age: number,
  travel: number,
  pt: P,
  sx: number,
  strip: Rect | null,
  sprite: HTMLImageElement | undefined,
  path: (t: T, n: number) => P
) {
  const r = token.sourceCard,
    b = box(r.x - sx + r.width / 2, r.y + r.height / 2, r.width, r.height);
  const hue = pigment[token.rinFrom!] ?? cream,
    pulse = time(age, 8, 105, 253, 493);
  const x = b.x,
    y = b.y - 4;
  if (strip) {
    c.save();
    c.beginPath();
    c.rect(strip.x, strip.y, strip.width, strip.height);
    c.clip();
    const contrast = time(age, 5, 49, 141, 280);
    halo(c, x, y, b.w * 0.75, b.h * 0.77, '#1b0b28', 0.74 * contrast);
    halo(c, x, y, b.w * 0.63, b.h * 0.5, hue, 0.51 * contrast);
    rim(c, b, sun, 0.94 * pulse, 1);
    glint(c, b, u(age, 60, 341), gold, pulse * 0.55);
    const q = u(age, 5, 252);
    for (let i = 0; i < 2; i++) {
      const theta = q * PI * 1.11 + i * PI,
        dist = mix(29, 3, smooth(age, 55, 213));
      const path = (f: number) =>
        p(x + cos(theta + 2.54 * (f - 1)) * dist, y + sin(theta + 2.54 * (f - 1)) * dist * 0.69);
      ribbon(c, path, 1, 0.81, 2.2, i ? gold : hue, pulse * 0.89);
      star(c, path(1), 5.6, q * 2.1, pulse * 0.98, i === 1);
    }
    const reveal = time(age, 1, 39, 78, 151);
    heart(c, x, y, 12, hue, reveal, token.rinFrom === 'RAINBOW');
    gleam(c, p(x, y - 2), 17.9, sun, time(age, 56, 129, 144, 218), -0.19);
    moteBurst(c, p(x, y), 39, 14, u(age, 111, 427), 0.96, sun, token.delay + 5);
    c.restore();
  }
  const alive = time(age, 102, 151, 586, 640);
  if (alive <= 0.01) return;
  const route = (n: number) => {
    const hit = path(token, n);
    return p(hit.x, hit.y - (1 - n) * 10);
  };
  if (travel > 0) {
    ribbon(c, route, travel, 0.22, 8, '#ffc743', 0.32 * alive);
    ribbon(c, route, travel, 0.23, 2.2, '#fff5a3', alive);
    ribbon(c, route, travel, 0.17, 1.3, '#ffb13a', alive, 9);
    const k = route(Math.max(0, travel - 0.13));
    star(c, k, 5, travel * 5.8, alive * smooth(travel, 0, 0.21), true);
  }
  const size = (16 + 18 * smooth(age, 107, 187)) * (1 - 0.59 * travel);
  const a = smooth(age, 97, 154) * (1 - smooth(travel, 0.929, 1));
  halo(c, pt.x, pt.y, size * 0.99, size * 0.93, '#ffc33b', 0.67 * a);
  withAlpha(c, a, () => {
    c.shadowColor = '#ff9c18';
    c.shadowBlur = 11;
    if (sprite?.complete && sprite.naturalWidth)
      c.drawImage(sprite, pt.x - size * 0.5, pt.y - size * 0.5, size, size);
    else heart(c, pt.x, pt.y, size * 0.43, '#ffd327', 1);
    c.shadowBlur = 0;
    spark(c, pt.x - size * 0.24, pt.y - size * 0.21, size * 0.22, cream, 1 - travel, -0.11);
  });
  halo(c, token.ex, token.ey, 32, 31, sun, 0.49 * smooth(travel, 0.7, 1));
}
