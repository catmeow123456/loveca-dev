import {
  glow,
  seed,
  spark,
  stops,
  clamp,
  type Point,
  type C,
} from '@/components/game/card-entrance/ren/light';
import type { Room } from './drape';

// A very short reflection on an actual hard surface. Keep the bright centre
// far smaller than the diffraction lobe, especially on small cards.
export function gleam(
  c: C,
  at: Point,
  r: number,
  tint: string,
  power: number,
  angle = 0,
  ratio = 1
) {
  if (power < 0.01 || r < 0.4) return;
  c.save();
  c.globalAlpha *= clamp(power);
  c.translate(at.x, at.y);
  c.rotate(angle);
  glow(c, 0, 0, r * 2.4, r * 2.19, tint, 0.38);
  glow(c, 0, 0, r * 3.6 * ratio, r * 0.113, tint, 0.56);
  glow(c, 0, 0, r * 3 * ratio, r * 0.033, '#fffff6', 0.92);
  spark(c, 0, 0, r * 0.79, '#fffdeb', 0.84, 0.0);
  glow(c, 0, 0, r * 0.268, r * 0.268, '#ffffff', 0.96);
  c.restore();
}

// Locate practical lights from the rendered crop once. Only samples an original
// environment; no reading back a player's cards or any game canvas.
export function bulbs(
  { w, h, surface }: Room,
  count: number,
  gap: number,
  region: (x: number, y: number, r: number, g: number, b: number) => number
) {
  const probe = document.createElement('canvas');
  const scale = Math.min(1, 656 / w, 454 / h);
  const W = (probe.width = Math.round(w * scale)),
    H = (probe.height = Math.round(h * scale));
  const c = probe.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(surface, 0, 0, W, H);
  const bytes = c.getImageData(0, 0, W, H).data;
  const random = seed(782);
  const pool = [] as Array<Point & { level: number; r: number; phase: number; f: number }>;
  for (let y = 2; y < H - 2; y++)
    for (let x = 2; x < W - 2; x++) {
      const off = (y * W + x) * 4,
        v = bytes[off + 1];
      if (
        v < 76 ||
        bytes[off - 3] > v ||
        bytes[off + 5] > v ||
        bytes[off - W * 4 + 1] > v ||
        bytes[off + W * 4 + 1] > v
      )
        continue;
      const level = region(x / W, y / H, bytes[off], v, bytes[off + 2]);
      if (level > 0)
        pool.push({
          x: ((x + 0.5) * w) / W,
          y: ((y + 0.5) * h) / H,
          level: level * (0.725 + 0.275 * random()),
          r: random(),
          phase: 6.283 * random(),
          f: random(),
        });
    }
  probe.width = probe.height = 1;
  pool.sort((a, b) => b.level - a.level);
  const chosen: typeof pool = [];
  for (const p of pool) {
    if (chosen.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > gap)) chosen.push(p);
    if (chosen.length >= count) break;
  }
  return chosen;
}

export function bokeh(c: C, x: number, y: number, r: number, tint: string, amount: number) {
  if (amount < 0.008 || r < 1) return;
  c.save();
  c.translate(x, y);
  c.scale(r, r * 0.93);
  c.globalAlpha *= clamp(amount);
  c.fillStyle = stops(c.createRadialGradient(-0.07, -0.08, 0.08, 0, 0, 1), [
    [0, tint + 'a2'],
    [0.52, tint + 'ad'],
    [0.66, tint + 'c7'],
    [0.73, tint + 'be'],
    [0.82, tint + '54'],
    [1, tint + '00'],
  ]);
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
// Short streaks of a reflected source on shallow ripples. Perspective elongates
// the nearer lines and breaks up the reflection; nothing spins around the subject.
export function water(
  c: C,
  r: Room,
  t: number,
  pt: Point,
  depth: number,
  width: number,
  tint: string,
  light: number,
  count = 20,
  phase = 0
) {
  if (light < 0.01) return;
  c.save();
  const power = c.globalAlpha;
  for (let i = 0; i < count; i++) {
    const a = r.seeded[(i + phase) % r.seeded.length];
    const q = 0.037 + 0.96 * a.x;
    const turn = a.phase + t * 0.001 * (3.4 + 2.2 * a.speed);
    const flicker = 0.5 + 0.5 * Math.sin(turn);
    const x = pt.x + width * (0.4 + q) * (a.f - 0.5 + 0.12 * Math.sin(turn * 0.42));
    const y = pt.y + depth * q * q + 1.65 * r.u * Math.sin(turn);
    const half = width * (0.09 + 0.375 * a.r) * (0.39 + 0.73 * q) * (0.56 + 0.44 * flicker);
    c.globalAlpha =
      power * clamp(light * (1 - q * 0.64) * (0.29 + flicker * 0.71) * (0.39 + 0.6 * a.a));
    c.fillStyle = stops(c.createLinearGradient(x - half, y, x + half, y), [
      [0, tint + '00'],
      [0.32, tint + 'a7'],
      [0.54, tint],
      [1, tint + '00'],
    ]);
    c.fillRect(x - half, y, half * 2, Math.max(0.78, (0.7 + q * 2.4) * r.u));
  }
  c.restore();
}
