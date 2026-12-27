import { fade, glow, pulse, stops, type C } from '../ren/light';
import { type Stage, type Room, point, spot } from './drape';
import { bokeh } from './optics';

function flower(
  c: C,
  x: number,
  y: number,
  size: number,
  tilt: number,
  petals: number,
  pink: boolean
) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.rotate(tilt);
  c.lineWidth = 0.073;
  c.strokeStyle = '#55944a';
  c.beginPath();
  c.moveTo(0, 0.05);
  c.quadraticCurveTo(-0.28, 1.5, -0.52, 4.8);
  c.stroke();
  c.scale(1, 0.72);
  c.fillStyle = stops(c.createRadialGradient(0, 0, 0.13, 0, 0, 1.03), [
    [0, pink ? '#b9325e' : '#f9c275'],
    [0.44, pink ? '#f892a7' : '#fff9da'],
    [1, pink ? '#fff2f6' : '#ffffff'],
  ]);
  c.beginPath();
  for (let i = 0; i < petals; i++) {
    c.rotate(6.283 / petals);
    c.moveTo(0.165, 0);
    c.bezierCurveTo(0.61, -0.18, 1.09, -0.28, 0.985, 0.035);
    c.bezierCurveTo(0.973, 0.163, 0.693, 0.226, 0.165, 0);
  }
  c.fill();
  spot(c, 0, 0, 0.307, '#be6e2d');
  spot(c, 0.02, -0.052, 0.282, '#ffcf50');
  c.restore();
}

export function daisy({ map, w, h, seeded, scale: u, phone }: Room): Stage {
  const sun = map(0.204, 0.082);
  const drift = seeded.slice(0, 24);
  const flowers = seeded.slice(25, 43).sort((a, b) => a.r - b.r);
  return (c, f, _, p, t) => {
    const breeze = fade(75, 762, t) - 0.24 * fade(731, 1320, t);
    const light = pulse(t, 682, 377);
    const at = point(p, 0.856, 0.374);
    glow(c, sun.x, sun.y, w * 0.53, h * 0.76, '#fff8b0', 0.385 + 0.34 * light);
    const beam = Math.atan2(at.y - sun.y, at.x - sun.x);
    const length = Math.hypot(w, h);
    for (const [offset, width] of [
      [-0.184, 0.046],
      [-0.024, 0.096],
      [0.132, 0.023],
    ]) {
      const angle = beam + offset + 0.087 * breeze;
      glow(
        c,
        sun.x + w * 0.123 * Math.cos(angle),
        sun.y + w * 0.123 * Math.sin(angle),
        length * 0.563,
        w * width,
        '#fffbcc',
        (0.151 + 0.28 * light) * (0.703 + width),
        angle
      );
    }
    for (const a of drift) {
      const x = w * (a.x - 0.13 + breeze * (0.108 + 0.101 * a.f));
      const y = h * (0.22 + 0.665 * a.y - 0.125 * breeze + 0.037 * Math.sin(t * 0.0032 + a.phase));
      const depth = a.r * a.r;
      const near = depth > 0.57 && Math.abs(x - p.x) > 0.4 * p.w;
      if (near) bokeh(f, x, y, u * (13 + 28 * depth), a.a < 0.35 ? '#ffe4db' : '#fffeb0', 0.46);
      else {
        c.save();
        c.translate(x, y);
        c.rotate(a.phase + t * 0.002);
        c.fillStyle = a.a < 0.34 ? '#ffcfdf' : '#fffdda';
        c.beginPath();
        c.ellipse(0, 0, u * (3 + 7 * depth), u * (1.1 + 2 * depth), 0, 0, 6.284);
        c.fill();
        c.restore();
      }
    }
    for (const a of flowers) {
      const side = a.i % 2 === 0 ? 1 : -1;
      const position = w * (0.5 + side * (0.254 + 0.231 * a.x + 0.036 * phone));
      const gust = fade(153 + a.x * 177, 817 + a.x * 185, t) - 0.46 * fade(758, 1320, t);
      const swing = gust * (0.19 + 0.18 * a.a) + 0.067 * Math.sin(a.phase + 0.004 * t);
      const size = u * (6 + a.r * a.r * 22);
      const y = h * (0.713 + 0.173 * a.y + 0.027 * a.r);
      const front = a.r > 0.77;
      const ctx = front ? f : c;
      ctx.save();
      ctx.globalAlpha *= 0.72 - 0.16 * Number(front);
      flower(
        ctx,
        position + size * 3.1 * swing,
        y + size * 0.57 * gust,
        size,
        swing + a.f - 0.47,
        9 + (a.i % 4),
        a.i % 3 === 0
      );
      ctx.restore();
    }
    glow(f, at.x, at.y, p.w * 0.17, p.w * 0.131, '#ffc4d8', 0.196 * pulse(t, 748, 181));
  };
}
