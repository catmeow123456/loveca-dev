import { fade, mix, glow, pulse, stops, type C, type Point } from '../ren/light';
import { point, shaft, spot, type Room } from './drape';
import type { Pose } from './portrait';
import { water, gleam, bokeh } from './optics';

// Sun path in the plate and its broken reflection below the small sail.
export function lagoon(r: Room, c: C, p: Pose, t: number) {
  const { w, h, scale: u, map, seeded } = r;
  const sun = map(0.018, 0.006);
  const glitter = map(0.095, 0.524);
  c.save();
  c.globalCompositeOperation = 'screen';
  const light = 0.56 + 0.37 * pulse(t, 419, 227);
  const source = { x: Math.max(-0.037 * w, sun.x), y: Math.max(-0.02 * h, sun.y) };
  glow(c, source.x, source.y, 0.36 * h, 0.35 * h, '#ffde94', light);
  shaft(c, source, point(p, 0.61, 0.79), 5 * u, 0.18 * h, '#fff9d7', 0.27 * light);
  glow(c, p.x, p.y + 0.13 * p.h, p.w * 0.99, p.h * 0.52, '#60f6ff', 0.49);
  const x0 = Math.max(0.052 * w, glitter.x);
  water(c, r, t, { x: x0, y: glitter.y }, h * 0.21, w * 0.108, '#fffed8', 0.963, 35, 29);
  for (const d of seeded.slice(0, 57)) {
    const x = d.i < 17 ? x0 + w * 0.16 * (d.f - 0.5) : w * d.x,
      y = glitter.y + h * (0.163 * d.a * d.a + 0.04 * d.r);
    const a = pulse((d.speed * 1400 + t) % 1090, 481, 111 + d.x * 54);
    if (d.i % 9 === 0) gleam(c, { x, y }, u * (4 + 6 * d.y), '#ccffff', a * 0.82, -0.14, 0.66);
    else spot(c, x, y, (1 + d.r * 1.4) * u, '#fffff9', a);
  }
  c.restore();
}

// A short sheet of water thrown out at the contact point. The thick part
// settles back first and the detached droplets continue along ballistic arcs.
export function spray(
  c: C,
  r: Room,
  origin: Point,
  dir: number,
  length: number,
  height: number,
  age: number,
  seed: number
) {
  if (age < 0 || age > 959) return;
  const k = age * 0.001;
  const mist = fade(0.01, 0.198, k) * (1 - fade(0.292, 0.721, k));
  const { scale: u, seeded } = r;
  c.save();
  c.translate(origin.x, origin.y);
  c.scale(dir, 1);
  if (mist > 0.003) {
    const H = height * mist,
      X = length * (0.17 + 0.77 * fade(0.0, 0.618, k));
    c.save();
    const initial = c.globalAlpha;
    c.globalAlpha *= mist;
    c.fillStyle = stops(c.createLinearGradient(0, -H, 0, 0.19 * H), [
      [0, '#f4ffff'],
      [0.41, '#96f6ffcd'],
      [0.84, '#1caecc8a'],
      [1, '#087ab800'],
    ]);
    // Sheets stretch out into individual rounded fingers before breaking.
    // Alternate their launch velocities rather than mirroring a silhouette.
    for (let j = 0; j < 6; j++) {
      const lob = seeded[seed + j];
      const a = (0.246 + 0.664 * lob.x + 0.18 * k) * X;
      const y = -H * (0.146 + 0.446 * lob.f + 0.021 * j);
      const b = Math.min(0.121 * X, 0.49 * a) * (0.366 + 0.806 * lob.r);
      c.beginPath();
      c.moveTo(-0.156 * X, 0.19 * H);
      c.bezierCurveTo(a * 0.19, -H * 0.07, a * 0.31, y * 0.852, a, y);
      c.quadraticCurveTo(a + b * 0.53, y, a + b * 0.224, y + b * 0.47);
      c.bezierCurveTo(a * 0.46, y * 0.366, a * 0.712, y * 0.052, a * 0.64, 0.114 * H);
      c.globalAlpha = initial * mist * 0.456;
      c.fill();
      c.globalAlpha = initial * mist * 0.76;
      c.strokeStyle = '#ecffff';
      c.lineWidth = (1.52 + lob.speed * 2.153) * u;
      c.beginPath();
      c.moveTo(0.062 * X, 0.062 * H);
      c.bezierCurveTo(a * 0.205, -H * 0.116, a * 0.376, y * 0.878, a, y);
      c.stroke();
      spot(c, a, y, Math.min(b * 0.344, 5 * u), '#efffff', 0.92);
      spot(c, a + b * 0.641, y - b * 0.625, Math.min(b * 0.147, 2.19 * u), '#ffffff', 0.91);
    }
    c.restore();
  }
  const alpha = c.globalAlpha;
  for (let i = 0; i < 42; i++) {
    const d = seeded[(seed + i) % seeded.length];
    const a = k - 0.085 * d.f;
    if (a < 0) continue;
    const v = 0.56 + 0.68 * d.y;
    const y = height * ((4.83 * a - 3.72 * v) * a + 0.09 * (d.x - 0.5));
    if (y > height * 0.113) continue;
    const vx = 0.388 + d.x * 1.653;
    const x = length * (0.07 + vx * a + 0.061 * Math.sin(d.phase));
    const ry = (0.91 + 3.06 * d.r * d.r) * u * (1.49 - 0.72 * a);
    const f = fade(0, 0.108, a) * (1 - fade(0.553, 0.89, a));
    c.globalAlpha = alpha * f;
    c.beginPath();
    c.ellipse(
      x,
      y,
      ry * (1 + 0.6 * Math.abs(3.72 * v - 9.66 * a)),
      ry,
      Math.atan2(height * (9.66 * a - 3.72 * v), length * vx),
      0,
      Math.PI * 2
    );
    c.fillStyle = i % 4 ? '#ddffffcf' : '#53d1e8b2';
    c.fill();
    if (ry > 1.51) {
      spot(c, x - ry * 0.37, y - ry * 0.37, ry * 0.63, '#ffffff', 0.95);
      if (i % 7 === 0) gleam(c, { x, y }, ry * 2.12, '#c0ffff', pulse(a, 0.41, 0.096), -0.16, 0.78);
    }
  }
  c.restore();
}

// The moving waterline in front of the float keeps the cut edge submerged.
// Ripples travel along the wave, leaving a shadow immediately below its lip.
export function foam(c: C, r: Room, p: Pose, t: number, slant: number, bow: number) {
  const { w, h, scale: u, seeded } = r;
  const depth = t * 0.001;
  const rim = (x: number) => {
    const f = (x - p.x) / p.w;
    const curl =
      r.role === 'you'
        ? 0.213 * pulse(f, -0.572 + 0.059 * Math.sin(depth * 2.9), f < -0.56 ? 0.469 : 0.243) +
          0.045 * pulse(f, -0.854 + 0.153 * depth, 0.163)
        : 0.033 * pulse(f, -0.414, 0.249);
    return (
      p.y +
      p.h *
        (0.286 -
          curl +
          slant * Math.tanh(1.39 * f) * 0.678 -
          bow * Math.min(0.47, Math.abs(f)) ** 2 +
          0.012 * Math.sin(12.5 * f + depth * 4.8) +
          0.007 * Math.sin(25 * f - depth * 7.6) +
          0.002 * Math.cos(76 * f + depth * 8.5)) -
      0.046 * p.h * pulse(t, 480 + f * 224, 195)
    );
  };
  c.save();
  c.globalAlpha *= fade(86, 255, t) * (1 - fade(1210, 1376, t));
  const edge = new Path2D();
  for (let i = 0; i <= 116; i++) {
    const x = (w * i) / 116;
    edge.lineTo(x, rim(x));
  }
  const sea = new Path2D(edge);
  sea.lineTo(w, h);
  sea.lineTo(0, h);
  sea.closePath();
  c.fillStyle = stops(c.createLinearGradient(0, p.y + p.h * 0.49, 0, p.y + p.h * 0.119), [
    [0, '#041d3f47'],
    [0.415, '#0a548bc8'],
    [0.682, '#079fb4c1'],
    [1, '#8ff5facc'],
  ]);
  c.fill(sea);
  c.save();
  c.clip(sea);
  if (r.hasPlate) {
    const { width: sw, height: sh } = r.surface;
    // Refract just the water below the horizon. The foreground travels
    // faster and appears less saturated than the distant sea.
    c.globalAlpha *= 0.61;
    c.drawImage(
      r.surface,
      0,
      sh * 0.577,
      sw,
      sh * 0.35,
      -0.13 * w + 0.023 * w * depth,
      p.y - 0.159 * p.h,
      1.243 * w,
      0.664 * p.h
    );
  }
  c.restore();
  c.strokeStyle = '#dfffffcb';
  c.lineWidth = 2.7 * u;
  c.stroke(edge);
  const alpha = c.globalAlpha;
  if (r.role === 'you') {
    // A breaker spills from the left across the cropped edge of the tube.
    // Two ranks of bubbles ride the moving lip, then leave a broken trail.
    for (let i = 0; i < 93; i++) {
      const d = seeded[i];
      const x = p.x + p.w * (-0.934 + 0.68 * d.x + 0.049 * depth);
      const y = rim(x);
      const heat = pulse(x, p.x - 0.54 * p.w, p.w * 0.233);
      const angle = Math.atan2(rim(x + 2) - rim(x - 2), 4);
      c.save();
      c.translate(x, y + (d.f - 0.526) * p.h * 0.047);
      c.rotate(angle);
      c.globalAlpha = alpha * heat * (0.512 + 0.24 * Math.sin(d.phase + depth * 7.31));
      c.fillStyle = d.y > 0.39 ? '#e7ffff' : '#8ceaff';
      c.beginPath();
      c.ellipse(
        0,
        0,
        (5 + 12 * d.r) * u,
        (2.4 + 4.68 * d.a) * u,
        0.17 * Math.sin(d.phase + depth * 6),
        0,
        2 * Math.PI
      );
      c.fill();
      c.restore();
    }
    const x = p.x - 0.504 * p.w;
    glow(c, x, rim(x), p.w * 0.209, p.h * 0.104, '#c8ffff', 0.659, 0.368);
  }
  for (const d of seeded.slice(0, 83)) {
    const frac = d.i / 83;
    const x = frac * w + u * 19 * Math.sin(2.42 * depth + d.phase);
    const y = rim(x) - (d.a - 0.68) * 8 * u;
    const radius = u * (2.45 + d.speed * 2.84);
    if (d.f > 0.63) {
      spot(c, x, y, radius, '#f3ffff', 0.63);
      spot(c, x + radius * 1.653, y - radius * 1.922, radius * 0.365, '#ffffff', 0.8);
    }
    if (d.x > 0.88)
      gleam(c, { x, y }, radius * 1.96, '#ddffff', pulse(t, d.y * 1111 + 190, 126), -0.112, 0.69);
  }
  for (const d of seeded) {
    const x = w * d.x + (depth - 0.32) * p.w * (0.113 + slant) * (0.42 + d.r);
    const y = rim(x) + (0.082 * d.y ** 3 + 0.004 * Math.cos(5.19 * depth + d.phase)) * p.h;
    const a = 0.32 + 0.23 * Math.sin(d.phase + depth * 7);
    c.globalAlpha = alpha * a;
    c.fillStyle = d.y > 0.75 ? '#6bf3ff' : '#f9ffff';
    c.beginPath();
    c.ellipse(
      x,
      y,
      (4.84 + d.f * 18) * u,
      (1.23 + d.r * d.a * 4.92) * u,
      Math.atan2(rim(x + 3) - rim(x - 3), 6),
      0,
      Math.PI * 2
    );
    c.fill();
  }
  c.globalAlpha = alpha;
  glow(c, p.x, p.labelY, p.w * 0.69, p.h * 0.21, '#011d39', 0.951);
  glow(c, p.x, p.labelY, p.w * 0.54, p.h * 0.15, '#011735', 0.79);
  for (const d of seeded.slice(4, 13)) {
    const side = d.x > 0.5 ? 1 : -1;
    const x = w * 0.5 + side * w * mix(0.34, 0.53, d.y);
    const y = h * (0.59 + 0.32 * d.a + 0.052 * (depth - 0.47) ** 2);
    bokeh(
      c,
      x,
      y,
      (17 + 42 * d.r) * u,
      '#aff7ff',
      0.55 * pulse(depth, 0.517 + d.speed * 0.49, 0.326)
    );
  }
  c.restore();
}
