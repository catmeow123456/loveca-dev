import {
  glow,
  fade,
  stops,
  mix,
  type C,
  type Point,
  seed,
} from '@/components/game/card-entrance/ren/light';
import { themes, type Role } from './roles';
import type { Pose } from './portrait';
export type Room = {
  w: number;
  h: number;
  map: (x: number, y: number) => Point;
  u: number;
  role: Role;
  seeded: Atom[];
  surface: HTMLCanvasElement;
};
export type Atom = {
  x: number;
  y: number;
  r: number;
  a: number;
  speed: number;
  phase: number;
  f: number;
  i: number;
};
export type Stage = (behind: C, front: C, room: Room, actor: Pose, t: number) => void;
export function point(p: Pose, x: number, y: number): Point {
  return { x: p.x + (x - 0.5) * p.w, y: p.y + (y - 0.5) * p.h };
}
export function layout(c: C, w: number, h: number, k: Role, plate: HTMLImageElement | null): Room {
  const ratio = w / h;

  const H = Math.max(h, w / 1.776),
    W = H * 1.776;
  const lift = (h - H) * { kaho: 0.63, maki: 0.58, umi: 0.44, duo: 0.49 }[k];
  const left = { kaho: 0.116, maki: 0.272, umi: 0.092, duo: 0.142 }[k],
    right = { kaho: 0.934, maki: 0.967, umi: 0.939, duo: 0.906 }[k];
  const side = fade(1.68, 0.75, ratio);
  const l = mix((w - W) * 0.5, w * (k === 'maki' ? 0.133 : 0.088) - W * left, side);
  const r = mix((w - W) * 0.5, w * 0.906 - W * right, side);
  const map = (x: number, y: number) => ({
    x: x * W + (x < 0.5 ? Math.min(l, 0) : Math.max(r, w - W)),
    y: lift + y * H,
  });
  const tone = themes[k];
  c.fillStyle = stops(c.createLinearGradient(0, 0, 0, h), [
    [0, tone.ink],
    [0.52, tone.base],
    [1, tone.ink],
  ]);
  c.fillRect(0, 0, w, h);
  if (plate) {
    // Preserve local perspective on both sides of a narrow table. The join
    // is feathered in the continuous sky/water region behind the portrait.
    if (l > 0.5 || l + W < w * 0.5 || r + W < w) {
      c.drawImage(plate, (w - W) * 0.5, lift, W, H);
    }
    const L = Math.min(0, l),
      R = Math.max(w - W, r);
    c.drawImage(plate, L, lift, W, H);
    if (Math.abs(R - L) > 0.08) {
      const sidePlate = document.createElement('canvas');
      sidePlate.width = c.canvas.width;
      sidePlate.height = c.canvas.height;
      const rightView = sidePlate.getContext('2d')!;
      rightView.scale(sidePlate.width / w, sidePlate.height / h);
      rightView.drawImage(plate, R, lift, W, H);
      rightView.globalCompositeOperation = 'destination-in';
      rightView.fillStyle = stops(rightView.createLinearGradient(w * 0.378, 0, w * 0.624, 0), [
        [0, '#0000'],
        [1, '#000'],
      ]);
      rightView.fillRect(0, 0, w, h);
      c.drawImage(sidePlate, 0, 0, w, h);
      sidePlate.width = sidePlate.height = 1;
    }
  }
  c.fillStyle = stops(c.createLinearGradient(0, 0, 0, h), [
    [0, tone.ink + (k === 'maki' ? '21' : '18')],
    [0.54, tone.ink + '00'],
    [0.76, tone.ink + (k === 'umi' ? '88' : '40')],
    [0.96, tone.ink + 'e6'],
  ]);
  c.fillRect(0, 0, w, h);
  glow(c, w * 0.5, h * 0.797, w * 0.445, h * 0.265, tone.ink, k === 'umi' ? 0.63 : 0.46);
  const rand = seed(110 + 71 * k.length);
  const seeded = Array.from({ length: 84 }, (_, i) => ({
    x: rand(),
    y: rand(),
    r: rand(),
    a: rand(),
    speed: rand(),
    phase: rand() * 6.283,
    f: rand(),
    i,
  }));
  return { w, h, map, u: Math.min(w, h) * 0.001, role: k, seeded, surface: c.canvas };
}
