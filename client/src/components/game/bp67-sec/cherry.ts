import type { Layout } from './layout';
import {
  type C,
  halo,
  dot,
  stroke,
  withAlpha,
  PI,
  sin,
  cos,
  rng,
  smooth,
  time,
  glint,
  local,
  u,
} from '../bp9-sec/drawing';
import { gleam, ellipse, ramp, spill } from './light';

function fruit(c: C, bend: number) {
  c.beginPath();
  c.moveTo(-0.09, -0.48);
  c.bezierCurveTo(-0.32, -1.37, 0.19 + bend, -1.76, 0.34 + bend, -2.18);
  stroke(c, '#5f3928', 0.122);
  stroke(c, '#d4b455', 0.047);
  local(c, bend * 0.7 + 0.12, -1.6, 0.17 + bend, 1, 1, () => {
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(0.46, -0.72, 1.05, -0.56, 1.54, -0.35);
    c.quadraticCurveTo(0.75, 0.41, 0, 0);
    c.fillStyle = ramp(c, 0, -0.5, 0, 0.05, '#e2ffab', '#83bc6d', '#457647');
    c.fill();
    c.beginPath();
    c.moveTo(0.05, 0);
    c.lineTo(1.19, -0.34);
    stroke(c, '#ebf7ad', 0.038);
  });
  const color = c.createRadialGradient(-0.43, -0.57, 0.05, 0, 0, 1.14);
  ['#ffb16a', '#ff5250', '#ef173a', '#9c112f', '#610c37'].forEach((h, i) =>
    color.addColorStop(i / 4, h)
  );
  c.beginPath();
  c.moveTo(-0.07, -0.78);
  c.bezierCurveTo(0.75, -1.22, 1.36, -0.36, 0.95, 0.48);
  c.bezierCurveTo(0.68, 1.12, -0.4, 1.17, -0.84, 0.6);
  c.bezierCurveTo(-1.46, -0.24, -0.86, -1.23, -0.07, -0.78);
  c.fillStyle = color;
  c.fill();
  stroke(c, '#ffb581', 0.038);
  c.beginPath();
  c.moveTo(-0.32, -0.72);
  c.quadraticCurveTo(-0.09, -0.54, 0.21, -0.78);
  stroke(c, '#a92439', 0.089);
  ellipse(c, -0.52, -0.39, 0.274, 0.126, '#fff2d5', 0.96, -0.61);
  dot(c, -0.27, -0.53, 0.074, '#ffffff', 0.98);
  c.beginPath();
  c.arc(0.06, 0.01, 0.84, 0.1, 1.18);
  stroke(c, '#ff705b', 0.077, 0.69);
  gleam(c, -0.63, -0.38, 0.51, '#ffd9a8', 0.93);
}
export function cherry(c: C, t: number, l: Layout) {
  const b = l.source,
    s = Math.min(b.h, b.w),
    r = s * 0.168;
  const x = b.x + b.w * 0.34,
    y = b.y + b.h * 0.368;
  const drop = u(t, 0.04, 0.411),
    bounce = u(t, 0.411, 0.682),
    k = u(t, 0.41, 0.97);
  const a = time(t, 0.014, 0.14, 0.725, 0.988);
  const dy = -(1 - drop * drop) * s * 1.25 - sin(bounce * PI) * r * 0.87;
  const dx = -s * 0.18 * (1 - drop) + sin(bounce * PI) * r * 0.21;
  const pinch =
    0.23 * time(t, 0.364, 0.412, 0.425, 0.48) + 0.085 * time(t, 0.64, 0.681, 0.688, 0.72);
  const impact = time(t, 0.28, 0.423, 0.65, 0.98);
  spill(c, b, '#ff92b4', impact, 0.74);
  glint(c, b, smooth(t, 0.39, 0.93), '#ffceb2', impact * 0.33);
  withAlpha(c, a, () => {
    halo(c, x, y + r, r * 2.35, r * 0.64, '#702342', 0.48 * drop);
    halo(c, x + dx, y + dy, r * 2.78, r * 2.32, '#ff81a8', 0.64);
    if (k > 0) {
      // Folded cream at the point of contact and a brief spray of sugar.
      const h = smooth(k, 0, 0.21);
      for (let j = 0; j < 7; j++) {
        const v = j / 6 - 0.5;
        const xx = x + r * v * 3.55 * h,
          yy = y + r * (0.93 + sin(j * 3) * 0.06);
        ellipse(
          c,
          xx,
          yy,
          r * 0.52 * h,
          r * (0.53 - 0.35 * Math.abs(v)) * h,
          '#ffcea9',
          0.97,
          0.24 * v
        );
        ellipse(
          c,
          xx,
          yy - r * 0.11,
          r * 0.48 * h,
          r * (0.49 - 0.35 * Math.abs(v)) * h,
          '#fff8de',
          1,
          0.3 * v
        );
      }
      for (let i = 0; i < 20; i++) {
        const angle = (0.03 + 0.94 * rng(i * 2.71)) * PI;
        const reach = (1.36 + rng(i + 98) * 2.26) * r;
        const xx = x + cos(angle) * reach * (1 - (1 - k) ** 3);
        const yy = y + r * 0.61 - sin(angle) * reach * sin(k * PI) + r * 0.71 * k;
        const size = (0.054 + 0.103 * rng(i + 0.73)) * r * sin(PI * k) ** 0.45;
        if (i % 5 === 0) gleam(c, xx, yy, size * 4.34, '#ffeb92', 0.94, k);
        else
          ellipse(
            c,
            xx,
            yy,
            size * 1.54,
            size * 0.68,
            ['#ffbe68', '#fff6e8', '#fa86af', '#fffacf'][i % 4],
            0.95,
            i + 3 * k
          );
      }
    }
    local(
      c,
      x + dx,
      y + dy,
      -0.45 * (1 - drop) + 0.24 * sin(bounce * 5.9),
      r * (1 + pinch),
      r * (1 - pinch),
      () => fruit(c, 0.2 * sin(t * 12))
    );
  });
}
