export {
  glow,
  fade,
  seed,
  fillet,
  clamp,
  box,
  mix,
  pulse,
  scaleCanvas,
  spark,
  stops,
  type C,
  type Point,
  type Bounds,
} from '../ren/light';
import { fade, clamp, pulse, type C, type Point, glow, stops, seed } from '../ren/light';
import { collect, type Tone } from './stage';
export function beam(
  c: C,
  from: Point,
  to: Point,
  start: number,
  end: number,
  color: string,
  alpha: number
) {
  if (alpha <= 0.001) return;
  c.save();
  const dx = to.x - from.x,
    dy = to.y - from.y,
    length = Math.hypot(dx, dy);
  c.translate(from.x, from.y);
  c.rotate(Math.atan2(dy, dx));
  c.globalAlpha *= clamp(alpha);
  // A smooth angular falloff without allocating a full-screen blur texture.
  const paint = stops(c.createLinearGradient(0, 0, length, 0), [
    [0, color + 'cd'],
    [0.24, color + '89'],
    [0.66, color + '3a'],
    [1, color + '00'],
  ]);
  c.fillStyle = paint;
  for (let i = 0; i < 7; i++) {
    const q = 0.14 + i * 0.146;
    c.beginPath();
    c.moveTo(0, start * q);
    c.lineTo(length, end * q);
    c.lineTo(length, -end * q);
    c.lineTo(0, -start * q);
    c.closePath();
    c.save();
    c.globalAlpha *= 0.156;
    c.fill();
    c.restore();
  }
  c.restore();
}
export function flare(c: C, q: Point, r: number, color: string, power: number, theta = -0.08) {
  if (power <= 0.001) return;
  c.save();
  c.translate(q.x, q.y);
  c.rotate(theta);
  c.globalAlpha *= clamp(power);
  glow(c, 0, 0, 2 * r, 1.12 * r, color, 0.58);
  glow(c, 0, 0, 3 * r, r * 0.13, color, 0.51);
  glow(c, 0, 0, r * 2.8, r * 0.027, '#ffffff', 0.95);
  glow(c, 0, 0, 0.43 * r, 0.38 * r, '#fffaff', 0.86);
  glow(c, 0, 0, 0.19 * r, 0.13 * r, '#ffffff', 1);
  c.restore();
}
export function airborne(
  c: C,
  w: number,
  h: number,
  ah: number,
  t: number,
  tone: Tone,
  soft = false
) {
  // One gust drives all foil fragments, with parallax and a thin rim at grazing angles.
  const rng = seed(soft ? 629 : 1249),
    life = fade(80, 464, t) * (1 - fade(collect - 95, collect + 180, t));
  const count = Math.round(64 * Math.min(1.3, w / h));
  for (let i = 0; i < count; i++) {
    const z = rng(),
      xx = (rng() - 0.5) * Math.min(1.1 * w, ah * 1.95),
      yy = rng() * h * 1.04,
      p = rng() * 6.28;
    const speed = z * z + 0.14,
      dir = soft ? 1 : -1;
    const x =
      w * 0.5 + xx + dir * ah * ((t - 690) * 0.00016 + 0.025 * Math.sin(t * 0.004 + p)) * speed;
    const y = yy + ah * ((0.09 * (t - 760)) / 1000 + Math.cos(p + t * 0.002) * 0.024) * speed;
    const wide = ah * (0.0011 + z ** 3 * 0.0092);
    const alpha =
      life *
      (0.36 + 0.53 * pulse(Math.sin(p + t * 0.004), 0, 0.52)) *
      fade(0.158, 0.388, Math.abs(x - w * 0.5) / ah);
    if (alpha < 0.012) continue;
    const turn = Math.sin(p * 3.5 + t * 0.006);
    if (z > 0.88) {
      glow(c, x, y, wide * 2, wide * 1.7, tone.rim, 0.32 * alpha);
      glow(c, x, y, wide * 0.91, wide * 0.82, tone.light, 0.4 * alpha);
      continue;
    }
    c.save();
    c.translate(x, y);
    c.rotate(p + t * 0.0018);
    c.scale(wide * 0.53 * (0.12 + Math.abs(turn)), wide);
    c.globalAlpha *= alpha;
    c.fillStyle = turn > 0.35 ? tone.light : z > 0.45 ? tone.rim : tone.edge;
    c.beginPath();
    c.moveTo(-1, -1);
    c.quadraticCurveTo(0.17, -0.54, 1.22, -0.87);
    c.lineTo(0.51, 1.45);
    c.lineTo(-0.82, 0.94);
    c.closePath();
    c.fill();
    c.restore();
  }
}
