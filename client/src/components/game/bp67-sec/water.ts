import { contact } from './energy';
import type { Layout } from './layout';
import {
  type C,
  type P,
  type Box,
  halo,
  dot,
  stroke,
  withAlpha,
  p,
  clamp,
  PI,
  sin,
  cos,
  rng,
  smooth,
  time,
  glint,
  box,
  local,
  out,
  u,
  rim,
} from '../bp9-sec/drawing';
import { gleam, ellipse, ramp, line, spill, ribbon, arc, type Curve } from './light';

function sunset(c: C, b: Box, up: number, t: number, power: number) {
  const w = Math.min(b.w, b.h);
  const x = b.x + w * 0.59,
    y = b.y - up * b.h * 0.31;
  const a = time(t, 0, 0.23, 0.59, 0.94) * power;
  const r = w * (0.105 + 0.087 * smooth(t, 0, 0.34));
  spill(c, b, '#ffb288', a, 0.54);
  withAlpha(c, a, () => {
    halo(c, x, y, w * 1.15, w * 0.83, '#b45491', 0.7);
    halo(c, x, y, r * 2.85, r * 2.34, '#ffac69', 0.88);
    const g = ramp(c, x, y - r, x, y, '#fffae4', '#ffdf93', '#ff9562');
    c.beginPath();
    c.arc(x, y, r, PI, 2 * PI);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    halo(c, x, y, w * 0.96, w * 0.033, '#fff9c7', 1);
    for (let i = 0; i < 28; i++) {
      const k = rng(i + 4);
      const xx = x + (rng(i * 4) - 0.5) * r * 2.1 + sin(3 * t + i * 4) * r * 0.26;
      ellipse(
        c,
        xx,
        y + (0.02 + k) * r * 1.4,
        r * (0.09 + 0.38 * rng(i * 3)),
        0.6 + 0.39 * k,
        i % 2 ? '#fff7cd' : '#ffbf8e',
        0.6 * (1 - k) + 0.18
      );
    }
    for (let i = 0; i < 3; i++) {
      const s = (t * 0.93 + i / 3) % 1;
      c.beginPath();
      c.ellipse(
        x,
        y + 2 * r * s,
        w * (0.11 + 0.63 * s),
        w * (0.025 + 0.108 * s),
        -0.025,
        0.14,
        2.72
      );
      stroke(c, '#ffe5ca', w * 0.013, sin(s * PI) * 0.72);
    }
  });
  return p(x, y);
}

function stream(c: C, f: Curve, t: number, w: number, sea: boolean) {
  const k = sea ? smooth(t, 0, 0.85) : smooth(t, 0.035, 0.78);
  const tail = smooth(t, 0.245, 0.99);
  const head = f(k);
  const a = time(t, 0, 0.17, 0.68, 1);
  if (a <= 0) return;
  const color = sea ? '#60c7ff' : '#ffb47d';
  const secondary = sea ? '#1e84da' : '#bc85ee';
  const end = f(1),
    start = f(0),
    length = Math.hypot(end.x - start.x, end.y - start.y);
  const depth = Math.min(w, length * 0.61);
  // The two curved lips share a common swell. Small droplets break off
  // behind the leading edge, falling back to the same path.
  line(c, f, tail, k, secondary, depth * 0.18, a * 0.24);
  ribbon(c, f, tail, k, depth * 0.105, color, 0.83 * a);
  for (let side = -1; side <= 1; side += 2) {
    const edge = (v: number) => {
      const point = f(v),
        next = f(v + 0.001);
      const lift = Math.atan2(next.y - point.y, next.x - point.x) + PI / 2;
      const amp = (k - v) * depth * (0.44 + 0.054 * sin(v * 19 + t * 4)) * side;
      return p(point.x + amp * cos(lift), point.y + amp * sin(lift));
    };
    ribbon(c, edge, tail, k, depth * 0.043, sea ? '#8ceeff' : '#ff7999', a * 0.94);
    line(c, edge, tail, k, '#fffaeb', 0.95, a * 0.86);
  }
  const count = sea ? 38 : 19;
  for (let i = 0; i < count; i++) {
    const v = rng(i * 1.7 + 42);
    if (v > k || v < tail) continue;
    const base = f(v),
      life = clamp((k - v) * 2.1);
    const kick = (rng(i * 6) - 0.5) * depth * 0.47;
    const dy = -sin(PI * life) * depth * (sea ? 0.4 : 0.19) * rng(i + 7);
    const x = base.x + kick * (0.3 + life),
      y = base.y + dy + kick * 0.68;
    const rad = (0.006 + rng(i + 4) * 0.016) * depth;
    ellipse(
      c,
      x,
      y,
      rad,
      rad * (sea ? 1.28 : 0.51),
      '#fffcef',
      a * (1 - life) * 0.96,
      kick * 0.033
    );
    if (i % 6 === 0) gleam(c, x, y, rad * 3.8, color, (1 - life) * a);
  }
  halo(c, head.x, head.y, w * 0.48, w * 0.39, color, a * 0.89);
  gleam(c, head.x, head.y, w * 0.15, sea ? '#86faff' : '#ffdfa7', a, -0.08);
}
export function tide(c: C, t: number, l: Layout, blade: boolean, echo: boolean) {
  const { source: b, up, cards } = l;
  const size = Math.min(b.w, b.h);
  const origin = sunset(c, b, up, t, echo ? 0.74 : 1);
  const targets = blade
    ? [
        box(b.x - size * 0.5, b.y + up * b.h * 0.19, size * 0.48),
        box(b.x - size * 0.34, b.y + up * b.h * 0.46, size * 0.48),
      ]
    : cards;
  targets.forEach((to, i) => {
    const start = 0.06 + 0.088 * i;
    const hit = contact('tide', i, targets.length);
    // At 0.70 the leading edge touches the energy. The crest reaches its centre
    // as the card is midway through the turn.
    const progress = u(t, start, blade ? 1 : start + (hit - start) / 0.7);
    const path = arc(origin, to, (blade ? up : -1) * size * (0.27 + 0.21 * i));
    const f = (v: number) => {
      const point = path(v);
      return p(
        point.x + size * 0.056 * sin(v * PI * 3),
        point.y + size * 0.145 * sin(PI * v * 2) * sin(PI * v)
      );
    };
    // Let the exposed card edges take over from the overlapping crests.
    const fade = blade ? 1 : 1 - 0.48 * smooth(progress, 0.68, 0.83);
    withAlpha(c, fade, () => stream(c, f, progress, size * (blade ? 0.68 : 0.86), false));
    const bright = blade
      ? time(progress, 0.49, 0.74, 0.82, 0.997)
      : time(t, hit - 0.01, hit + 0.11, hit + 0.18, 1);
    if (!blade) {
      rim(c, to, '#ffbf9d', bright, -1);
      halo(c, to.x, to.y, to.w * 0.79, to.h * 0.8, '#ffad96', 0.37 * bright);
    }
    gleam(
      c,
      blade ? to.x : to.x - to.w * 0.25,
      to.y + up * to.h * 0.23,
      blade ? size * 0.145 : Math.min(size * 0.145, to.w * 0.33),
      '#ffedbc',
      bright,
      0.23
    );
  });
  if (blade) glint(c, b, smooth(t, 0.16, 0.87), '#ffceac', 0.45);
}

/** A tiny two-tone nautical pennant folds over itself in the direction of travel. */
function pennant(c: C, at: P, size: number, t: number, dir: number, a: number) {
  withAlpha(c, a, () =>
    local(c, at.x, at.y, dir * -0.26, size * dir, size, () => {
      const shift = sin(t * 12) * 0.11;
      halo(c, 0, -0.36, 1.38, 1.18, '#38c9fa', 0.65);
      c.beginPath();
      c.moveTo(-0.37, 0.44);
      c.lineTo(-0.37, -0.9);
      stroke(c, '#14459b', 0.086);
      stroke(c, '#ffe8b1', 0.043);
      dot(c, -0.37, -0.9, 0.07, '#fff1b0');
      c.beginPath();
      c.moveTo(-0.34, -0.83);
      c.bezierCurveTo(0.11, -1.02, 0.37, -0.37 + shift, 0.92, -0.65 + shift);
      c.quadraticCurveTo(0.61 + shift, -0.38, 0.56, -0.07 + shift);
      c.bezierCurveTo(0.24, 0.05, 0.05, -0.42, -0.34, -0.18);
      c.closePath();
      c.fillStyle = ramp(c, -0.37, 0, 0.83, 0, '#f9fdff', '#cfefff', '#fcffff', '#8abff3');
      c.fill();
      stroke(c, '#ffffff', 0.044);
      c.save();
      c.clip();
      c.beginPath();
      c.moveTo(-0.52, -0.29);
      c.lineTo(-0.48, -0.64);
      c.lineTo(0.44, -0.07);
      c.lineTo(0.23, 0.14);
      c.closePath();
      c.fillStyle = '#e74746';
      c.fill();
      c.beginPath();
      c.moveTo(0.24, -0.9);
      c.lineTo(0.56, 0.06);
      c.lineTo(0.94, -0.09);
      c.lineTo(1, -0.92);
      c.fillStyle = '#126cd5';
      c.fill();
      c.restore();
    })
  );
}

export function sailing(c: C, t: number, l: Layout, first: boolean) {
  const { from, to, up } = l;
  const size = Math.min(to.w, to.h);
  const dir = to.x < from.x ? -1 : 1;
  const low = (b: Box) => p(b.x, b.y - up * b.h * (up > 0 ? 0.47 : 0.35));
  if (first) {
    const a = time(t, 0, 0.29, 0.61, 1);
    spill(c, to, '#84eaff', a, up > 0 ? -0.94 : 1.04);
    const at = p(
      to.x + size * 0.47 * dir,
      to.y - up * to.h * (up > 0 ? 0.48 : 0.3) - size * 0.09 * out(u(t, 0, 0.39))
    );
    pennant(c, at, size * 0.35, t, dir, a);
    gleam(c, at.x - size * 0.09, at.y - size * 0.31, size * 0.19, '#95faff', a);
    return;
  }
  const path = arc(low(from), low(to), -up * size * 0.46);
  const k = smooth(t, 0, 0.85);
  const flag = path(k);
  const a = time(t, 0, 0.18, 0.63, 1);
  spill(c, from, '#3dccff', time(t, 0, 0.15, 0.31, 0.65), dir > 0 ? 1.04 : 2.14);
  stream(c, path, t, size, true);
  pennant(c, p(flag.x, flag.y - size * 0.092), size * 0.32, t, dir, a);
  const impact = time(t, 0.47, 0.72, 0.84, 1);
  spill(c, to, '#81e9ff', impact, dir > 0 ? 2.03 : 0.62);
  for (let i = 0; i < 17; i++) {
    const k = u(t, 0.56 + rng(i) * 0.12, 1);
    const offset = size * (0.31 + 0.61 * rng(i * 7)) * k;
    const x = to.x + dir * (offset - size * 0.16);
    const y = low(to).y - size * sin(k * PI) * (0.081 + 0.6 * rng(i * 4));
    ellipse(c, x, y, size * 0.012, size * 0.024, '#cbffff', sin(k * PI), dir * 0.55);
  }
  glint(c, to, smooth(t, 0.5, 0.99), '#91e6ff', impact * 0.57);
}
