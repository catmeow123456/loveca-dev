import { fade, glow, pulse, type Point, type C } from '../ren/light';
import { point, type Stage, type Room } from './drape';
import { bulbs, gleam, water } from './optics';

// The ripples stay in the plane of the pool. Keep the silhouette of
// the two interlocked hands clear while the near droplets fall away.
function ripple(c: C, at: Point, max: number, v: number, u: number) {
  if (v <= 0 || v >= 1) return;
  c.save();
  c.translate(at.x, at.y);
  c.rotate(-0.134);
  c.globalAlpha *= Math.sin(Math.PI * v) * 0.852;
  for (let i = 0; i < 3; i++) {
    const rx = max * (0.196 + 0.84 * v - i * 0.066);
    c.beginPath();
    c.ellipse(0, 0, rx, rx * 0.285, 0, 0.245 + i * 0.876, 5.142 + i * 0.396);
    c.strokeStyle = i ? '#b4fbff93' : '#fffcd6d9';
    c.lineWidth = u * (i === 1 ? 3 : 1.5) * (1 - 0.49 * v);
    c.stroke();
  }
  c.restore();
}
export function yoyo(r: Room): Stage {
  const { w, h, scale: u, seeded, map } = r;
  const sun = map(0.792, 0.046);
  const left = map(0.116, 0.344),
    right = map(0.921, 0.447);
  const lights = bulbs(r, 50, 18 * u, (x, y, a, b, d) =>
    a > 208 && b > 150 && d > 58 && x > 0.534 && y < 0.498 ? a + b + d : 0
  );
  return (c, f, _, p, t) => {
    const lift = fade(-148, 524, t);
    const warm = pulse(t, 929, 208);
    glow(c, sun.x, sun.y, w * 0.445, h * 0.596, '#ffd460', 0.537 + 0.29 * warm);
    glow(c, p.x, p.y, p.w * 0.882, p.h * 0.411, '#8affff', 0.435 * lift);
    water(c, r, t, sun, h * 0.328, w * 0.152, '#fff4ad', 0.68 + 0.293 * warm, 38, 20);
    for (const l of lights) {
      const flash = pulse(t, l.f * 1204 + 127, 143);
      gleam(c, l, u * (3 + 15 * l.r), '#fff8c8', flash * 0.95, -0.17, 1.156);
    }
    ripple(c, left, 181 * u, fade(-123, 773, t), u);
    ripple(c, right, 157 * u, fade(312, 1267, t), u);
    ripple(c, left, 144 * u, fade(677, 1839, t), u);
    for (const d of seeded.slice(0, 65)) {
      const side = d.x > 0.56 ? 1 : -1;
      const travel = fade(-128 + d.f * 523, 945 + 771 * d.f, t);
      const origin = point(p, 0.5 + side * (0.273 + 0.352 * d.y), 0.739 + 0.178 * d.a);
      const x = origin.x + side * p.w * (0.137 + 0.449 * d.r) * travel;
      const y =
        origin.y - p.h * (0.163 + 0.472 * d.speed) * Math.sin(travel * 2.98) + p.h * 0.177 * travel;
      const near = d.a > 0.73;
      if (near && Math.abs(x - p.x) < 0.461 * p.w) continue;
      const ctx = near ? f : c;
      const z = (2.91 + 15 * d.a ** 4) * u;
      const a = 0.719 * Math.sin(travel * Math.PI);
      if (a < 0.022) continue;
      ctx.save();
      ctx.globalAlpha *= a;
      ctx.translate(x, y);
      ctx.rotate((travel - 0.44) * 1.227 * side);
      ctx.scale(1, 1 + 0.364 * Math.abs(travel - 0.518));
      ctx.beginPath();
      ctx.arc(0, 0, z, 0, 6.29);
      ctx.fillStyle = '#6bbefa46';
      ctx.fill();
      ctx.strokeStyle = '#b4fcff9c';
      ctx.lineWidth = 0.123 * z;
      ctx.stroke();
      glow(ctx, -0.22 * z, -0.39 * z, 0.785 * z, 0.51 * z, '#fff5dc', 0.992, -0.475);
      glow(ctx, 0.34 * z, 0.59 * z, 0.66 * z, 0.241 * z, '#47fffa', 0.94, -0.25);
      ctx.restore();
    }
    const pin = point(p, 0.284, 0.098);
    gleam(f, pin, u * 13, '#fffab6', pulse(t, 479, 126), -0.436, 0.71);
    const hand = point(p, 0.428, 0.556),
      flower = point(p, 0.753, 0.496);
    glow(
      f,
      hand.x,
      hand.y,
      p.w * 0.285,
      p.h * 0.067,
      '#97f7ff',
      0.294 * pulse(t, 481, 172),
      -0.684
    );
    gleam(f, flower, u * 17, '#fffab6', pulse(t, 934, 106), -0.194, 1.26);
    const edge = point(p, 0.85, 0.241);
    glow(f, edge.x, edge.y, p.w * 0.318, p.h * 0.441, '#ffce7e', 0.253 * warm, -0.67);
  };
}
