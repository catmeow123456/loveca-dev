import {
  arc,
  beam,
  dot,
  ease,
  fade,
  filament,
  glint,
  heart,
  light,
  mix,
  point,
  pulse,
  rand,
  shaft,
  stroke,
  tau,
  type Ink,
  type Point,
} from './paint';
import { echo, land, reflect, wash, type Stage } from './stage';

const aqua = '#42fff9';
const rgb = ['#ff395b', '#20ee8f', '#4e8aff'];

/** The near and far fins crest out of phase. Spotted mantle and reflected
 * leading edges stay on the turning wing, while the tail trails downstream. */
function manta(c: Ink, p: Point, size: number, t: number) {
  c.save();
  c.translate(p.x, p.y);
  c.rotate(-0.23 + 0.14 * Math.sin(t * 6));
  c.scale(size, size);
  const beat = Math.sin(t * tau * 1.58);
  c.beginPath();
  c.moveTo(-0.18, 0);
  c.bezierCurveTo(-0.79, 0.12, -1.05, -0.2 * beat, -1.57, 0.14 + Math.sin(t * 6) * 0.13);
  stroke(c, '#06345a', 0.012);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(1, side);
    const turn = Math.sin(t * tau * 1.58 - 0.54 * side);
    const tip = point(-0.26 + turn * 0.12, 0.79 + turn * 0.22 + side * 0.13);
    const g = c.createLinearGradient(0, 0, tip.x, tip.y);
    g.addColorStop(0, '#0e3c60');
    g.addColorStop(0.31, '#07517a');
    g.addColorStop(0.78, side === 1 ? '#112a51' : '#077798');
    g.addColorStop(1, '#52e5e0');
    c.beginPath();
    c.moveTo(0.43, -0.014);
    c.lineTo(0.58, 0.073);
    c.quadraticCurveTo(0.58, 0.111, 0.435, 0.113);
    c.bezierCurveTo(0.18, 0.19, 0.06, tip.y - 0.03, tip.x, tip.y);
    c.bezierCurveTo(-0.04, tip.y * 0.55, -0.53, 0.16, -0.31, 0.07);
    c.lineTo(-0.2, -0.018);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    stroke(c, '#a1ffff', 0.006, 0.68);
    c.clip();
    for (let i = 0; i < 51; i++) {
      const x = rand(i + 52) * 0.74 - 0.34,
        y = rand(i) * 0.62 + 0.017;
      dot(
        c,
        x - y * 0.14,
        y * tip.y,
        0.005 + rand(i + 158) * 0.01,
        '#92f6ef',
        0.25 + 0.53 * rand(i + 78)
      );
    }
    c.restore();
  }
  c.fillStyle = '#0f3e61';
  c.beginPath();
  c.ellipse(0.064, 0, 0.34, 0.075, 0, 0, tau);
  c.fill();
  light(c, point(0.095, -0.035), 0.42, 0.065, '#2084b1', 0.67, -0.1);
  c.restore();
}
function school(c: Ink, w: number, h: number, u: number, t: number, far: boolean) {
  const n = far ? 45 : 24;
  for (let i = 0; i < n; i++) {
    const f = rand(i + 16);
    const k = (far ? 1.14 - t * 1.09 : -0.28 + t * 1.31) + (f - 0.5) * 0.51;
    const y =
      (far ? 0.63 : 0.32) + Math.sin(k * 4.4 + t * 1.8) * 0.094 + (rand(i + 77) - 0.5) * 0.16;
    const scale = u * (far ? 0.045 : 0.093) * (0.48 + 0.55 * rand(i + 85));
    c.save();
    c.translate(w * k, h * y);
    c.scale((far ? -1 : 1) * scale, scale);
    c.rotate(-0.06 + 0.28 * Math.cos(k * 4 + t * 1.8));
    const beat = 0.45 + 0.14 * Math.sin(t * 39 + i * 0.37);
    c.beginPath();
    c.moveTo(0.6, 0);
    c.quadraticCurveTo(0.24, -0.38, -0.4, -0.075);
    c.lineTo(-0.26 - beat, -0.23);
    c.lineTo(-0.57, 0);
    c.lineTo(-0.26 - beat, 0.23);
    c.lineTo(-0.4, 0.075);
    c.quadraticCurveTo(0.28, 0.31, 0.6, 0);
    c.fillStyle = far ? '#8eeae6' : '#002145';
    c.globalAlpha *= far ? 0.46 : 0.91;
    c.fill();
    if (!far) stroke(c, '#8befe4', 0.046, 0.73);
    c.restore();
  }
}
function caustics(s: Stage, t: number) {
  const { w, h, c, u } = s;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 24; i++) {
    const r = rand(i),
      v = (r + 0.085 * Math.sin(i + t * 4)) * w;
    const p = point(v, -h * 0.09);
    const far = point(v + (v - w * 0.4) * 0.56 - u * 0.31, h * (0.56 + rand(i + 43) * 0.61));
    shaft(c, p, far, w * (0.039 + rand(i + 81) * 0.11), '#6bfff9', 0.095 + 0.26 * rand(i + 12));
    if (i % 2 === 0)
      beam(
        c,
        p,
        far,
        w * rand(i + 23) * 0.009,
        w * rand(i + 81) * 0.05,
        '#91fff6',
        0.09 * rand(i + 22)
      );
  }
  // Offset, interlaced caustic ridges. Their width changes with the depth.
  for (let j = 0; j < 12; j++) {
    const y = h * ((j / 12) ** 2 * 0.26 - 0.019);
    c.beginPath();
    for (let i = 0; i <= 78; i++) {
      const x = i / 78;
      const d =
        Math.sin(x * 17 + j * 1.48 + 5 * t) +
        Math.cos(x * 34 - j * 1.13 + 3 * t) +
        0.4 * Math.sin(x * 58 + j + 7 * t);
      c.lineTo(w * x, y + d * h * (0.006 + 0.0016 * j));
    }
    const a = (1 - j / 12) ** 2;
    stroke(c, '#6cebff', 5 + u * 0.012, 0.095 * a);
    stroke(c, '#a2fff3', 1.35, 0.44 * a);
  }
  c.restore();
}

export function aquarium(s: Stage, t: number) {
  const { c, u, center, w, h, faces } = s;
  const pool = point(w * 0.44, h * 0.01);
  const k = fade(t, 0.02, 0.23, 0.6, 0.89);
  wash(s, '#021533', 0.86);
  light(c, pool, w * 0.84, h * 0.87, '#058ec1', 0.94);
  light(c, pool, w * 0.52, h * 0.6, '#38f6ed', 0.68);
  light(c, point(w * 0.74, h * 0.94), w * 0.6, h * 0.56, '#2047b4', 0.37);
  caustics(s, t);
  school(c, w, h, u, t, true);
  const v = ease(t, -0.24, 1.12);
  const ray = point(mix(-0.35, 1.24, v) * w, h * (0.61 - 0.42 * v + 0.039 * Math.cos(t * 8)));
  light(c, ray, u * 1.4, u * 0.73, '#23cddd', 0.39, -0.24);
  manta(c, ray, Math.min(u * 0.82, h * 0.31), t);
  school(c, w, h, u, t, false);
  reflect(s, pool, '#4efaee', 1.58, '#6adcf7');
  for (const card of s.cards) {
    if (!card.primary) continue;
    const p = point(card.x + card.w * 0.37 * Math.sin(t * 7 + card.y), card.y - card.h * 0.47);
    light(c, p, card.w * 0.69, card.h * 0.081, aqua, 0.48 * k);
  }
  for (let i = 0; i < 54; i++) {
    const z = rand(i + 128),
      x = rand(i) * w + Math.sin(t * 9 + i * 0.028) * u * 0.04;
    const y = h * (1.1 - ((rand(i + 77) + t * (0.33 + z * 0.65)) % 1.2));
    const r = u * (0.003 + z ** 4 * 0.036);
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    stroke(c, '#adfff7', 0.6, k * 0.52);
    dot(c, x - r * 0.37, y - r * 0.54, r * 0.21, '#e5ffff', k * 0.88);
  }
  const focus = point(center.x, center.y + u * 0.17);
  const merge = ease(t, 0.593, 0.711);
  rgb.forEach((ink, i) => {
    const a = fade(t, 0.257 + i * 0.053, 0.41 + i * 0.053, 0.66, 0.718);
    const b = point(
      center.x + (i - 1) * u * 0.46,
      focus.y +
        u * (Math.abs(i - 1) * 0.096 + 0.18 * (1 - ease(t, 0.257 + i * 0.053, 0.41 + i * 0.053)))
    );
    const p = arc(b, focus, merge, u * 0.071);
    const width = u * 0.357 * (1 - merge * 0.88);
    const q = point(p.x, p.y + width * 0.47);
    light(c, p, u * 0.42, u * 0.45, ink, a * 0.56);
    echo(c, faces[i], p, width, (i - 1) * 0.12, ink, a);
    heart(c, faces[i] ? q : p, u * (0.088 + 0.018 * pulse(t, 0.44 + i * 0.046, 0.058)), ink, a);
    if (merge > 0) filament(c, (v) => arc(b, focus, v, u * 0.071), merge, 0.93, ink, 2, a);
  });
  const surface = pulse(t, 0.708, 0.045);
  light(c, focus, u * 1.6, u * 0.56, aqua, surface * 0.84);
  for (let i = 0; i < 4; i++) {
    const q = ease(t, 0.67 + 0.022 * i, 0.9 + 0.022 * i);
    if (q > 0 && q < 1) {
      c.beginPath();
      c.ellipse(focus.x, focus.y, u * 1.67 * q, u * 0.44 * q, 0, 0, tau);
      stroke(c, '#c6fffe', 2.3 - 1.7 * q, (1 - q) * 0.69);
    }
  }
  glint(c, focus, u * 0.166, '#f6ffff', surface);
  land(s, focus, t, '#70fff0', 0.839);
}
