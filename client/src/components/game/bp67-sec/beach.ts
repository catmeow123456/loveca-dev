import {
  type C,
  type P,
  halo,
  stroke,
  withAlpha,
  p,
  lerp,
  clamp,
  PI,
  sin,
  cos,
  rng,
  smooth,
  time,
  local,
  u,
} from '../bp9-sec/drawing';
import type { Layout } from './layout';
import { gleam, ellipse, spill, ribbon, arc } from './light';

function ball(c: C, at: P, r: number, turn: number, squash: number) {
  if (r < 1) return;
  halo(c, at.x, at.y, 2.6 * r, 2.3 * r, '#ffcd58', 0.71);
  local(c, at.x, at.y, 0, r * (1 + 0.24 * squash), r * (1 - 0.23 * squash), () => {
    c.save();
    c.rotate(turn * 0.44);
    c.beginPath();
    c.arc(0, 0, 1, 0, PI * 2);
    c.clip();
    c.fillStyle = '#fffdf3';
    c.fillRect(-1, -1, 2, 2);
    // Six curved gores meet at the valve, rotating under a fixed sun.
    const step = PI / 3;
    const seam = (theta: number, back: boolean) => {
      const k = sin(theta),
        a = cos(theta);
      const x1 = -0.16 + k * 0.82,
        x2 = a * 0.84 + k * 0.69;
      if (back) c.bezierCurveTo(x2, k * 0.88 - 0.47 * a, x1, 0.15 - 0.55 * a, -0.12, 0.48);
      else c.bezierCurveTo(x1, 0.15 - 0.55 * a, x2, k * 0.88 - 0.47 * a, a, k);
    };
    for (let j = 0; j < 6; j++) {
      const v = turn + j * step;
      c.beginPath();
      c.moveTo(-0.12, 0.48);
      seam(v, false);
      c.arc(0, 0, 1, v, v + step);
      seam(v + step, true);
      c.closePath();
      c.fillStyle = j % 2 ? '#fff9db' : '#ffbd2c';
      c.fill();
      stroke(c, '#fffcef', 0.021, 0.72);
    }
    ellipse(c, -0.12, 0.48, 0.148, 0.093, '#fff395');
    c.restore();
    const g = c.createRadialGradient(-0.33, -0.5, 0, 0, 0, 1);
    g.addColorStop(0, '#fffffcce');
    g.addColorStop(0.48, '#fff4a932');
    g.addColorStop(0.89, '#c85c142d');
    g.addColorStop(1, '#7a410f88');
    ellipse(c, 0, 0, 1, 1, g);
    stroke(c, '#fff6af', 0.04);
    ellipse(c, -0.29, -0.65, 0.36, 0.14, '#ffffff', 0.86, -0.47);
    ellipse(c, -0.7, -0.28, 0.084, 0.13, '#ffffff', 0.87, 0.33);
    gleam(c, 0.62, -0.56, 0.42, '#ffdb68', 1);
  });
}
export function beach(c: C, t: number, l: Layout, score: boolean) {
  const { source, from, to, up } = l;
  const s = Math.min(source.w, source.h);
  const r = s * (score ? 0.14 : 0.184);
  const height = score
    ? s * 0.58
    : Math.min(s * 1.22, Math.max(65, Math.abs(from.x - to.x) * 0.19));
  const contact = score ? 0.54 : 0.66;
  const k = u(t, 0.03, contact);
  const bounce = u(t, contact, 0.996);
  const land = p(
    to.x + (score ? -0.68 * to.w : 0.13 * to.w),
    to.y + up * to.h * (score ? 0.12 : 0.31)
  );
  const start = score ? p(source.x - s * 0.43, source.y + up * source.h * 0.21) : from;
  const dir = score ? 1 : start.x > land.x ? -1 : 1;
  const ride = arc(start, land, -height);
  const hop = arc(land, p(land.x + dir * 0.48 * s, land.y), -r * 2.14);
  const at = bounce ? hop(bounce) : ride(k);
  const a = time(t, 0.01, 0.13, 0.76, 0.98);
  spill(c, source, '#ffe756', time(t, 0, 0.12, 0.27, 0.57), -0.82);
  if (!score) spill(c, from, '#ffe683', time(t, 0, 0.13, 0.21, 0.44), -1.5);
  const trail = smooth(t, 0.07, contact + 0.135);
  ribbon(c, ride, trail, k, s * 0.081, '#ffd547', 0.81 * a);
  for (let i = 0; i < 16; i++) {
    const v = rng(i * 3.7);
    const life = u(t, contact * v, contact * v + 0.24);
    if (v > k || life >= 1) continue;
    const point = ride(v);
    const offset = sin(i * 3.14 + 0.81) * s * life * 0.38;
    gleam(
      c,
      point.x + dir * offset,
      point.y + offset * 0.38,
      s * (0.028 + 0.053 * rng(i + 3)),
      '#ffdc63',
      sin(PI * life)
    );
  }
  const shadow = lerp(start, land, k);
  halo(c, at.x, shadow.y + r, r * 1.73, r * 0.42, '#442522', a * 0.59);
  if (bounce > 0) {
    const glow = 1 - smooth(bounce, 0.2, 0.96);
    halo(c, land.x, land.y, s * 0.85, s * 0.41, '#ffdf57', glow * 0.92);
    for (let i = 0; i < 7; i++) {
      const v = PI * (1 + i / 6);
      const d = r * (1.04 + 2.9 * bounce);
      ellipse(
        c,
        land.x + cos(v) * d,
        land.y + 0.84 * sin(v) * d,
        r * 0.34,
        r * 0.059,
        '#fff8a1',
        glow,
        v
      );
    }
  }
  const squish = 1 - clamp(Math.abs(t - contact) / 0.067);
  withAlpha(c, a, () =>
    ball(
      c,
      at,
      r * (score ? 0.88 : 1) * (0.78 + 0.22 * sin(PI * k)),
      dir * (k * 3.5 + bounce * 1.4),
      squish
    )
  );
}
