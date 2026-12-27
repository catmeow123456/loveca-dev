import {
  curve,
  fade,
  glow,
  clamp,
  seed,
  mix,
  spark,
  stops,
  type C,
  type Point,
} from '../ren/light';
import { leave } from './timing';
import { palm } from './environment';
import type { Pose } from './portrait';
const tau = Math.PI * 2;
const sprite = (color: number, soft: number) => {
  const image = document.createElement('canvas');
  image.width = image.height = 112;
  const c = image.getContext('2d')!;
  c.translate(56, 56);
  c.rotate(-0.21);
  if (soft) c.filter = 'blur(' + soft + 'px)';
  const hot = ['#ff9fae', '#ffc2ca', '#ff8399', '#ffb29e'][color]!;
  const side = ['#bc426c', '#e981a3', '#e76791', '#db6285'][color]!;
  const shape = () => {
    c.beginPath();
    c.moveTo(-40, 2);
    c.bezierCurveTo(-23, -6, -3, -36, 27, -25);
    c.bezierCurveTo(35, -22, 42, -14, 40, -9);
    c.quadraticCurveTo(30, -6, 25, -1);
    c.quadraticCurveTo(36, -2, 43, 2);
    c.bezierCurveTo(36, 41, -2, 35, -40, 2);
    c.closePath();
  };
  shape();
  c.fillStyle = stops(c.createLinearGradient(5, -24, -5, 26), [
    [0, '#fff8ed'],
    [0.37, '#ffe6d8'],
    [0.59, hot],
    [0.78, side],
    [1, hot],
  ]);
  c.fill();
  c.strokeStyle = '#ffefe1d9';
  c.lineWidth = 1.5;
  c.stroke();
  if (!soft) {
    c.save();
    c.clip();
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.moveTo(-39, 2);
      c.quadraticCurveTo(2, i * 4 - 6, 45, i * 16 - 25);
      c.lineWidth = i === 1 ? 1.45 : 0.74;
      c.strokeStyle = i % 2 ? '#fff8e5a6' : '#9f365646';
      c.stroke();
    }
    c.restore();
  }
  return image;
};

// Keep the three depths of petal sprites local to the relay that uses them.
export function makePetals(w: number, h: number) {
  const rng = seed(80641),
    pics = [0, 4, 7].map((b) => [0, 1, 2, 3].map((k) => sprite(k, b)));
  const petals = Array.from({ length: 76 }, (_, i) => {
    const group = i % 3,
      handed = group === 1 ? -1 : 1,
      z = rng();
    const near = i % 17 === 4,
      back = !near && i % 4 !== 1;
    const delay = rng() * 260,
      depth = near ? 1 : back ? rng() * 0.57 : 0.61 + rng() * 0.27;
    const start = leave - 25 + delay,
      end = near ? 367 + rng() * 482 : (back ? -441 : -210) + rng() * (back ? 377 : 421);
    const angle = (group === 0 ? -0.55 : group === 1 ? 3.98 : 1.11) + rng() * 1.99 - 0.98;
    const width = Math.min(w * (near ? 0.83 : 0.48), h * (near ? 1.02 : 0.51));
    const power = 0.38 + 0.65 * rng();
    const x1 = handed * (0.56 + rng() * 0.68) * width,
      y1 = h * (0.13 + rng() * 0.45) * (group === 2 ? 0.15 : -1);
    const x2 = Math.cos(angle) * width * power * 1.15,
      y2 = h * Math.sin(angle) * power * 0.62;
    const size =
      (0.015 + depth * 0.033) * (near ? 2.52 : 0.87 + 0.46 * rng()) * Math.min(h, 1.44 * w);
    const theta = rng() * tau;
    const img = pics[near ? 2 : depth < 0.14 ? 1 : 0]![Math.floor(rng() * 4)]!;
    return { i, depth, near, back, img, theta, size, x1, x2, y1, y2, start, end, handed, z };
  }).sort((a, b) => a.depth - b.depth);
  return (behind: C, front: C, origin: Point, pose: Pose, t: number) => {
    const to = palm(pose);
    const wave = fade(-1260, -1050, t) * (1 - fade(-1030, -492, t));
    const arrival = fade(-790, -130, t) * (1 - fade(-66, 360, t));
    behind.save();
    behind.globalCompositeOperation = 'screen';
    glow(behind, origin.x, origin.y, h * 0.21, h * 0.24, '#ff7a9a', wave * 0.87);
    glow(behind, to.x, to.y, h * 0.27, h * 0.22, '#ffa3a4', arrival * 0.65);
    behind.restore();
    for (const a of petals) {
      if (t < a.start || t >= a.end + 140) continue;
      const time = clamp((t - a.start) / (a.end - a.start)),
        u = 1 - Math.pow(1 - time, 1.18);
      const dest = a.near ? { x: w * (a.handed > 0 ? 1.16 : -0.16), y: h * (a.z * 0.96) } : to;
      const pos = curve(
        origin,
        { x: origin.x + a.x1, y: origin.y + a.y1 },
        { x: to.x + a.x2, y: to.y + a.y2 },
        dest,
        u
      );
      const z = 1 + 0.41 * Math.sin(u * 3.5 + a.theta),
        angle = a.theta + u * (3.8 + 2.4 * a.z) * a.handed;
      const arc = Math.sin(Math.PI * u),
        swirl = Math.sin(a.theta + u * 5.85),
        x = pos.x + swirl * arc * h * 0.033,
        y = pos.y + Math.cos(a.theta + u * 5.8) * arc * h * 0.028;
      const tonal = (a.back ? 0.67 : 0.95) + 0.19 * Math.sin(angle * 2.4);
      const alpha = fade(a.start, a.start + 55, t) * (1 - fade(a.end - 51, a.end + 128, t));
      const face = Math.cos(2 * angle + 0.9);
      const size = a.size * mix(0.44, 1, arc) * z;
      const c = a.back ? behind : front;
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.globalAlpha = alpha * clamp(tonal);
      if (a.i % 4 === 1 || a.near) glow(c, 0, 0, size * 0.89, size * 0.63, '#ffc89c', 0.34);
      c.scale(1, face < 0 ? -0.15 + face * 0.85 : 0.15 + face * 0.85);
      c.drawImage(a.img, -size * 0.5, -size * 0.5, size, size);
      c.restore();
      if (a.i % 6 === 0)
        spark(
          c,
          x,
          y,
          3.9 + arc * 1.7,
          '#fff8da',
          Math.pow(Math.max(0, Math.cos(angle * 3.3)), 8) * alpha,
          0.2
        );
    }
  };
}
