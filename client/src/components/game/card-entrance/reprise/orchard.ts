import { fade, glow, pulse, stops } from '../ren/light';
import { type Stage, type Room, point, shaft, spot } from './drape';
import { gleam, bokeh } from './optics';

// The leaves turn face-on briefly as they pass the shoulder. A single gust
// pulls both the far silhouettes and the two close, defocused leaves along.
function leaf(near: boolean, red: boolean) {
  const a = document.createElement('canvas');
  a.width = 154;
  a.height = 114;
  const g = a.getContext('2d')!;
  g.translate(77, 57);
  if (near) g.filter = 'blur(5px)';
  g.fillStyle = stops(
    g.createLinearGradient(-33, -39, 23, 25),
    red
      ? [
          [0, '#fff292'],
          [0.44, '#ff9844'],
          [0.54, '#db5124'],
          [1, '#b74824'],
        ]
      : [
          [0, '#ffffa6'],
          [0.32, '#ffd148'],
          [0.512, '#e48c16'],
          [1, '#ad6722'],
        ]
  );
  g.beginPath();
  g.moveTo(-57, 21);
  g.bezierCurveTo(-22, -47, 27, -19, 56, -31);
  g.bezierCurveTo(32, -1, 30, 26, -57, 21);
  g.fill();
  g.lineWidth = 2.2;
  g.strokeStyle = '#ffdb75';
  g.beginPath();
  g.moveTo(-64, 25);
  g.quadraticCurveTo(-5, -1, 44, -24);
  g.stroke();
  return a;
}
export function orchard(r: Room): Stage {
  const { w, h, scale: u, map, seeded } = r;
  const leaves = [leaf(false, false), leaf(false, true), leaf(true, true), leaf(true, false)];
  const source = map(0.929, 0.05);
  const sun = { x: Math.min(w, source.x), y: Math.max(0, source.y) };
  return (c, f, _, p, t) => {
    const wind = fade(56, 1116, t),
      lean = pulse(t, 614, 292);
    c.save();
    c.globalCompositeOperation = 'screen';
    glow(c, sun.x, sun.y, 0.537 * h, 0.514 * h, '#ffcc69', 0.645 + 0.321 * lean);
    shaft(
      c,
      sun,
      point(p, 0.176 + 0.208 * wind, 0.762),
      u * 16,
      0.186 * h,
      '#ffed94',
      0.368 * lean
    );
    shaft(c, sun, point(p, 0.64 + 0.167 * wind, 0.643), u * 6, 0.079 * h, '#ffdf94', 0.442);
    glow(c, p.x + p.w * 0.207, p.y - p.h * 0.033, p.w * 0.875, p.h * 0.62, '#ffd560', 0.391);
    c.restore();
    for (const d of seeded.slice(41, 72)) {
      const x = w * (d.x + 0.132 - 0.305 * wind),
        y = h * (d.a * 0.64 + 0.177 + 0.079 * Math.sin(d.phase + t * 0.0023));
      const a = pulse(t, 171 + d.f * 989, 158);
      spot(c, x, y, u * (1 + d.f * 1.476), '#fff4b1', a);
      if (d.f > 0.631) bokeh(c, x, y, (7 + 12 * d.r) * u, '#ffeb98', 0.657 * a);
    }
    for (const d of seeded.slice(0, 16)) {
      const near = d.i < 2;
      const a = d.phase + 0.0037 * t;
      const x = near
        ? p.x + p.w * ((d.i ? 0.938 : -0.21) - 0.476 * wind)
        : w * (d.x * 1.4 - 0.392 * wind);
      const y = near
        ? p.y + p.h * (d.i ? 0.13 : 0.278) + p.h * 0.083 * Math.cos(a)
        : h * (0.81 * d.y + 0.137 * wind + 0.083 * Math.cos(a));
      const len = (near ? 94 : 22 + 27 * d.x) * u;
      const to = near ? f : c;
      to.save();
      to.translate(x, y);
      to.rotate(0.924 * Math.sin(a * 0.879) - 0.28);
      to.scale(1, Math.cos(a) * 0.744 + 0.156);
      to.drawImage(leaves[near ? 2 + d.i : d.i % 2], -0.5 * len, -0.37 * len, len, len * 0.74);
      to.restore();
    }
    // One soft pool of warmth at the two cheeks. No separate head tilt.
    const touch = point(p, 0.598, 0.273);
    glow(f, touch.x, touch.y, u * 81, u * 72, '#ffce7f', 0.268 * lean);
    gleam(f, point(p, 0.352, 0.12), u * 11.9, '#ffe396', pulse(t, 517, 97), -0.243, 0.659);
    gleam(f, point(p, 0.55, 0.72), u * 8.92, '#ffe49e', pulse(t, 961, 109), -0.28, 0.893);
    glow(f, p.x, p.labelY, p.w * 0.622, h * 0.161, '#2b160c', 0.887);
  };
}
