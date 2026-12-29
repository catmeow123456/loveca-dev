import {
  clamp,
  glow,
  fade,
  stops,
  mix,
  type C,
  type Point,
  seed,
} from '@/components/game/card-entrance/ren/light';
import { composition, themes, type Role } from './roles';
import type { Pose } from './portrait';
export type Room = {
  phone: number;
  scale: number;
  lightScale: number;
  hasPlate: boolean;
  original: HTMLImageElement | null;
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
// Left and right landmarks in the painting, their phone anchors, height and a
// fixed particle seed. Adding a scene must not move an existing constellation.
const lens: Record<Role, readonly [number, number, number, number, number, number]> = {
  kaho: [0.116, 0.088, 0.934, 0.906, 0.63, 394],
  maki: [0.272, 0.133, 0.967, 0.906, 0.58, 394],
  umi: [0.092, 0.088, 0.939, 0.906, 0.44, 323],
  duo: [0.142, 0.088, 0.906, 0.906, 0.49, 323],
  shiki: [0.058, 0.052, 0.854, 0.935, 0.405, 560],
  kanon: [0.076, 0.045, 0.923, 0.946, 0.342, 1251],
  tomari: [0.202, 0.103, 0.923, 0.951, 0.463, 1942],
  keke: [0.146, 0.096, 0.892, 0.932, 0.489, 2633],
  nozomi: [0.042, 0.084, 0.958, 0.917, 0.548, 3324],
  hanayo: [0.042, 0.081, 0.956, 0.928, 0.553, 4015],
  'nico-bp9': [0.226, 0.096, 0.774, 0.904, 0.506, 9009],
  nico: [0.042, 0.072, 0.957, 0.943, 0.554, 4706],
  kasumi: [0.246, 0.065, 0.891, 0.946, 0.206, 5213],
  'sumire-pb2': [0.237, 0.147, 0.781, 0.886, 0.186, 5981],
  seras: [0.202, 0.109, 0.81, 0.852, 0.242, 6105],
  you: [0.15, 0.133, 0.85, 0.935, 0.49, 6888],
  kinako: [0.038, 0.061, 0.757, 0.888, 0.303, 6921],
  mei: [0.125, 0.062, 0.867, 0.9, 0.338, 7252],
  emma: [0.108, 0.102, 0.961, 0.937, 0.52, 7943],
  rurino: [0.092, 0.06, 0.912, 0.954, 0.29, 8314],
  kotori: [0.177, 0.125, 0.932, 0.911, 0.26, 8739],
  riko: [0.146, 0.085, 0.85, 0.887, 0.456, 9226],
  hime: [0.128, 0.115, 0.928, 0.927, 0.429, 9330],
  'hime-bp6': [0.121, 0.08, 0.895, 0.94, 0.628, 10424],
  'maki-bp8': [0.196, 0.062, 0.84, 0.91, 0.347, 11119],
  lanzhu: [0.117, 0.121, 0.88, 0.932, 0.25, 11942],
  eli: [0.165, 0.079, 0.852, 0.898, 0.415, 12216],
  'dia-cl1': [0.112, 0.088, 0.903, 0.89, 0.461, 12857],
  kanan: [0.095, 0.104, 0.932, 0.902, 0.479, 13014],
  hanamaru: [0.146, 0.101, 0.928, 0.906, 0.47, 14552],
  'next-step-trio': [0.186, 0.113, 0.823, 0.91, 0.372, 16019],
  'festival-trio': [0.141, 0.093, 0.846, 0.93, 0.309, 17476],
  'nico-ai-seras': [0.244, 0.103, 0.739, 0.902, 0.316, 18233],
  'sumire-double': [0.151, 0.088, 0.849, 0.912, 0.434, 5711],
  'chisato-natsumi': [0.126, 0.034, 0.917, 0.962, 0.236, 7351],
  mari: [0.135, 0.024, 0.865, 0.976, 0.351, 13514],
  yoshiko: [0.135, 0.024, 0.865, 0.976, 0.351, 13514],
  'seras-bp8': [0.076, 0.052, 0.864, 0.934, 0.392, 4235],
  honoka: [0.176, 0.037, 0.83, 0.963, 0.26, 6149],
  shizuku: [0.124, 0.069, 0.913, 0.956, 0.383, 4517],
  rina: [0.13, 0.043, 0.872, 0.957, 0.247, 9502],
};
export function layout(c: C, w: number, h: number, k: Role, plate: HTMLImageElement | null): Room {
  const ratio = w / h;
  const tone = themes[k];
  const { crop } = tone;
  const [left, ll, right, rr, vertical, particleSeed] = lens[k];
  const { aspect } = crop;
  const H = Math.max(h, w / aspect),
    W = H * aspect;
  const lift = (h - H) * vertical;
  const side = fade(crop.from, crop.to, ratio);
  const l = mix((w - W) * 0.5, w * ll - W * left, side);
  const r = mix((w - W) * 0.5, w * rr - W * right, side);
  const L = Math.min(0, crop.inset ? Math.max(w - W, l) : l),
    R = Math.max(w - W, crop.inset ? Math.min(0, r) : r);
  const map = (x: number, y: number) => ({
    x: x * W + (x < 0.5 ? L : R),
    y: lift + y * H,
  });
  c.fillStyle = stops(c.createLinearGradient(0, 0, 0, h), [
    [0, tone.ink],
    [crop.middle, tone.base],
    [1, tone.ink],
  ]);
  c.fillRect(0, 0, w, h);
  if (plate) {
    // Preserve local perspective on both sides of a narrow table. The join
    // is feathered in the continuous sky/water region behind the portrait.
    if (!crop.inset && (l > 0.5 || l + W < w * 0.5 || r + W < w)) {
      c.drawImage(plate, (w - W) * 0.5, lift, W, H);
    }
    c.drawImage(plate, L, lift, W, H);
    if (Math.abs(R - L) > crop.threshold) {
      const sidePlate = document.createElement('canvas');
      sidePlate.width = c.canvas.width;
      sidePlate.height = c.canvas.height;
      const rightView = sidePlate.getContext('2d')!;
      rightView.scale(sidePlate.width / w, sidePlate.height / h);
      rightView.drawImage(plate, R, lift, W, H);
      rightView.globalCompositeOperation = 'destination-in';
      rightView.fillStyle = stops(
        rightView.createLinearGradient(w * crop.seamLeft, 0, w * crop.seamRight, 0),
        [
          [0, '#0000'],
          [1, '#000'],
        ]
      );
      rightView.fillRect(0, 0, w, h);
      c.drawImage(sidePlate, 0, 0, w, h);
      sidePlate.width = sidePlate.height = 1;
    }
    if (k === 'hime-bp6') {
      // Seat the actual tablecloth under the cut-out saucer at every
      // breakpoint. Do this once before grading the room for the title.
      const actor = composition(k, w, h);
      const y = actor.y + 0.172 * actor.h;
      const sx = plate.naturalWidth,
        sy = plate.naturalHeight;
      const depth = Math.max(h - y, h * 0.22);
      c.save();
      c.beginPath();
      c.ellipse(
        actor.x,
        y + depth * 0.725,
        Math.max(w * 0.591, actor.w * 0.872),
        depth * 0.725,
        0,
        0,
        6.284
      );
      c.clip();
      c.drawImage(plate, 0.089 * sx, 0.781 * sy, 0.822 * sx, 0.218 * sy, 0, y, w, depth);
      c.restore();
      glow(c, actor.x, actor.labelY, w * 0.473, h * 0.214, tone.ink, 0.601);
    }
  }
  if (crop.inset) {
    // Keep enough dark value behind the name without tinting the receiving table.
    c.fillStyle = stops(c.createLinearGradient(0, 0, 0, h), [
      [0, tone.ink + '38'],
      [0.22, tone.ink + '05'],
      [0.48, tone.ink + '00'],
      [0.706, tone.ink + (k === 'keke' ? '52' : '39')],
      [0.961, tone.ink + 'ed'],
    ]);
    c.fillRect(0, 0, w, h);
    glow(c, w * 0.5, h * 0.804, w * 0.492, h * 0.227, tone.ink, 0.57);
  } else {
    c.fillStyle = stops(c.createLinearGradient(0, 0, 0, h), [
      [0, tone.ink + (k === 'maki' ? '21' : '18')],
      [0.54, tone.ink + '00'],
      [0.76, tone.ink + (k === 'umi' ? '88' : '40')],
      [0.96, tone.ink + 'e6'],
    ]);
    c.fillRect(0, 0, w, h);
    glow(c, w * 0.5, h * 0.797, w * 0.445, h * 0.265, tone.ink, k === 'umi' ? 0.63 : 0.46);
  }
  const rand = seed(particleSeed);
  // Keep both sampling orders stable so cues, e.g. the foreground snowflakes,
  // stay put when another backdrop is added.
  const seeded = crop.inset
    ? Array.from({ length: 128 }, (_, i) => ({
        x: rand(),
        y: rand(),
        a: rand(),
        r: rand(),
        f: rand(),
        speed: rand(),
        phase: rand() * 6.283,
        i,
      }))
    : Array.from({ length: 84 }, (_, i) => ({
        x: rand(),
        y: rand(),
        r: rand(),
        a: rand(),
        speed: rand(),
        phase: rand() * 6.283,
        f: rand(),
        i,
      }));
  return {
    w,
    h,
    seeded,
    role: k,
    phone: fade(1.28, 0.61, ratio),
    u: Math.min(w, h) * 0.001,
    scale: Math.max(0.46, Math.min(w / 980, h / 670)),
    lightScale: H / 941,
    surface: c.canvas,
    map,
    hasPlate: !!plate,
    original: plate,
  };
}
export function shaft(
  c: C,
  start: Point,
  end: Point,
  r0: number,
  r1: number,
  tint: string,
  amount: number
) {
  if (amount < 0.004) return;
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const x = Math.sin(angle),
    y = -Math.cos(angle);
  c.save();
  c.globalAlpha *= clamp(amount);
  c.fillStyle = stops(c.createLinearGradient(start.x, start.y, end.x, end.y), [
    [0, tint],
    [0.17, tint + 'c1'],
    [0.49, tint + '71'],
    [0.83, tint + '18'],
    [1, tint + '00'],
  ]);
  c.beginPath();
  c.moveTo(start.x + x * r0, start.y + y * r0);
  c.lineTo(end.x + x * r1, end.y + y * r1);
  c.lineTo(end.x - x * r1, end.y - y * r1);
  c.lineTo(start.x - x * r0, start.y - y * r0);
  c.closePath();
  c.fill();
  c.restore();
}
export function spot(c: C, x: number, y: number, r: number, color: string, power = 1) {
  if (r < 0.1 || power < 0.002) return;
  c.save();
  c.globalAlpha *= clamp(power);
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.restore();
}
