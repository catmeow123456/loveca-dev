import {
  type C,
  type P,
  type Box,
  halo,
  stroke,
  withAlpha,
  p,
  mix,
  PI,
  sin,
  cos,
  rng,
  smooth,
  time,
  glint,
  local,
  heart,
} from '../bp9-sec/drawing';
import type { Layout } from './layout';
import { gleam, ellipse, ramp, line, spill, ribbon, arc, type Curve } from './light';

const colors: Record<string, string> = {
  PINK: '#ff92bb',
  RED: '#ff7977',
  GREEN: '#76ebae',
  YELLOW: '#ffdc63',
  BLUE: '#6bc9ff',
  PURPLE: '#c19aff',
};
/** Loose fibres are attached to the rotating yarn, not a particle emitter. */
function yarn(c: C, at: P, r: number, spin: number, col: string) {
  if (r < 0.25) return;
  const { x, y } = at;
  halo(c, x, y + r * 0.8, r * 1.47, r * 0.72, '#392719', 0.59);
  halo(c, x, y, r * 2.25, r * 1.93, '#fff3ac', 0.6);
  local(c, x, y, spin, r, r, () => {
    const shade = ramp(c, -0.3, -1, 0.42, 1, '#ffffec', '#ffefc9', col, '#ba8058');
    ellipse(c, 0, 0, 1, 1, shade);
    for (let i = 0; i < 23; i++) {
      const d = i * 2.39997,
        v = 0.93 + 0.19 * rng(i + 11);
      ellipse(c, cos(d) * v, sin(d) * v, 0.064, 0.08, '#fff9d8', 0.73);
    }
    c.save();
    c.beginPath();
    c.arc(0, 0, 1, 0, PI * 2);
    c.clip();
    for (let j = 0; j < 3; j++) {
      c.rotate(1.98);
      for (let i = 0; i < 5; i++) {
        const y = i * 0.163 - 0.7;
        c.beginPath();
        c.moveTo(-1.1, y - 0.23);
        c.quadraticCurveTo(-0.06, y + 0.55, 1.12, y - 0.46);
        stroke(c, '#b5845e', 0.164, 0.6);
        stroke(c, i % 2 ? '#fff6db' : '#fffad9', 0.103, 0.94);
      }
    }
    c.restore();
  });
  halo(c, x - r * 0.38, y - r * 0.6, r * 0.74, r * 0.53, '#fffce6', 0.78);
}

function thread(c: C, f: Curve, lo: number, hi: number, width: number, col: string, alpha: number) {
  if (hi <= lo) return;
  const from = f(lo),
    to = f(hi);
  const g = ramp(c, from.x, from.y, to.x, to.y, '#fff9d8', '#fffdda', col, '#fff4bd');
  line(c, f, lo, hi, '#73482f', width + 2.1, alpha * 0.51, 55);
  line(c, f, lo, hi, g, width, alpha, 55);
  c.save();
  c.setLineDash([0.43 * width, width * 1.7]);
  line(c, f, lo, hi, '#fffef0', width + 0.4, alpha * 0.84, 58);
  c.restore();
}
function leaf(c: C, at: P, length: number, direction: number, col: string) {
  local(c, at.x, at.y, direction, length, length, () => {
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(0.27, -0.26, 0.74, -0.34, 1, -0.04);
    c.bezierCurveTo(0.78, 0.26, 0.27, 0.32, 0, 0);
    c.fillStyle = ramp(c, 0, 0, 1, 0, col, '#fffbd8');
    c.fill();
    stroke(c, '#fffde9', 0.045);
    c.beginPath();
    c.moveTo(0.09, 0.025);
    c.lineTo(0.82, -0.05);
    stroke(c, '#70a65e', 0.036);
  });
}

export function weave(c: C, t: number, l: Layout, color?: string) {
  const { source: b, to, up } = l;
  const col = color ? (colors[color] ?? '#ffe6b0') : '#c5ed9f',
    w = Math.min(b.w, b.h);
  const onCard = !!color,
    dir = onCard || to.x >= b.x ? 1 : -1;
  const a = time(t, 0, 0.13, 0.7, 1);
  const k = smooth(t, 0.02, 0.7),
    lo = smooth(t, 0.47, 0.97);
  const at = p(b.x - w * 0.47 * dir, b.y - up * b.h * 0.26);
  const end = p(to.x + (onCard ? -0.18 : -0.27) * dir * w, to.y - up * to.h * 0.46);
  const unravel = arc(p(b.x + dir * w * 0.28, b.y - up * b.h * 0.39), end, -up * w * 0.48);
  const turn: Curve = (v) => {
    const n = 6.72 * v;
    const curl = sin(v * PI);
    return p(
      mix(at.x, end.x, v) + dir * w * (0.62 * sin(v * PI) - 0.164 * sin(n * 1.72)) * curl,
      mix(at.y, end.y, v) - up * w * (0.171 * sin(n) + 0.083 * sin(n * 2)) * curl
    );
  };
  const f = onCard ? turn : unravel;
  spill(c, b, '#fff1ab', time(t, 0, 0.18, 0.4, 0.76), 2.12);
  if (!onCard) spill(c, to, col, time(t, 0.34, 0.63, 0.71, 0.98), 1.1);
  withAlpha(c, a, () => {
    const endPoint = f(k);
    const tail = onCard ? lo * 0.91 : lo;
    thread(c, f, tail, k, w * 0.037 + 0.88, col, 1);
    const tufts = onCard ? 15 : 24;
    for (let i = 0; i < tufts; i++) {
      const u = rng(i + 3);
      if (u >= k || u < tail) continue;
      const q = f(u),
        size = w * (0.015 + 0.023 * rng(i + 11));
      const offset = (k - u) * w;
      const x = q.x + sin(i * 2.35) * offset * 0.32;
      const y = q.y - offset * (0.17 + rng(i + 8) * 0.35);
      const r = size * sin((k - u) * PI);
      ellipse(c, x, y, r, 0.56 * r, i % 3 ? '#fffad9' : '#b8f291', 0.93, -0.46 + sin(t * 8 + i));
    }
    yarn(c, endPoint, w * 0.169 * time(t, 0, 0.12, 0.54, 0.72), k * 5.7 * dir, col);
    const settle = smooth(t, 0.48, 0.71);
    if (settle > 0) {
      halo(c, end.x, end.y, w * 0.45, w * 0.42, col, 0.85 * settle);
      leaf(c, end, w * 0.246 * settle, -0.96 * dir, '#a2da72');
      leaf(c, end, w * 0.235 * settle, -2.5 * dir, '#7ac98b');
      if (onCard) heart(c, end.x, end.y, w * 0.15 * settle, col, settle);
      else gleam(c, end.x, end.y, w * 0.192, '#fff59b', settle, -0.17);
      gleam(c, end.x + w * 0.12, end.y - w * 0.104, w * 0.114, '#ffec9a', settle);
    }
  });
  if (onCard) glint(c, b, smooth(t, 0.4, 0.88), col, 0.31 * a);
}

function petal(c: C, pos: P, r: number, angle: number, shade: string) {
  local(c, pos.x, pos.y, angle, r, r, () => {
    c.beginPath();
    c.moveTo(-0.88, 0.15);
    c.bezierCurveTo(-0.35, -0.42, 0.23, -0.69, 0.87, -0.32);
    c.lineTo(0.66, -0.11);
    c.lineTo(0.92, -0.12);
    c.bezierCurveTo(0.59, 0.57, -0.2, 0.55, -0.88, 0.15);
    c.fillStyle = ramp(c, -1, 0, 1, 0, shade, '#fffcef');
    c.fill();
  });
}
function sunbeam(c: C, source: Box, t: number, a: number) {
  const { x, y, w, h } = source;
  const s = Math.min(w, h);
  // Window sash: two broad panes and a slim streak of refracted daylight.
  local(c, x, y, -0.83, s, s, () => {
    for (const [lo, hi, intensity] of [
      [-0.85, -0.44, 0.31],
      [-0.34, 0.39, 0.44],
      [0.47, 0.57, 0.6],
    ]) {
      const left = lo + 0.37 * t - 0.17,
        ww = hi - lo;
      const g = ramp(
        c,
        left,
        -2.15,
        left,
        1.94,
        '#fff7df00',
        '#fff2b38f',
        '#ffefc14c',
        '#ffe6a900'
      );
      withAlpha(c, a * intensity, () => {
        c.fillStyle = g;
        c.fillRect(left, -2.13, ww, 1.7);
        c.fillRect(left, -0.365, ww, 2.35);
      });
    }
    halo(c, -0.03, -0.94, 1.15, 1.46, '#ffe0a7', 0.21 * a);
  });
}
export function morning(c: C, t: number, l: Layout) {
  const b = l.source,
    s = Math.min(b.w, b.h),
    up = l.up;
  const a = time(t, 0, 0.23, 0.66, 1);
  spill(c, b, '#ffc3c9', a, -2.2);
  sunbeam(c, b, t, a);
  const end = p(b.x + s * 0.36, b.y - up * b.h * 0.36);
  for (let i = 0; i < 3; i++) {
    const col = ['#ff7585', '#72e7a5', '#86cfff'][i];
    const path = arc(
      p(b.x - s * (0.97 - i * 0.27), b.y + up * b.h * (0.05 + i * 0.155)),
      end,
      up * s * (0.45 - 0.28 * i)
    );
    const k = smooth(t, 0.03 + i * 0.047, 0.58);
    const pt = path(k);
    const d = time(t, 0.015 + i * 0.05, 0.21, 0.46, 0.64);
    ribbon(c, path, smooth(t, 0.24, 0.7), k, s * 0.062, col, d * 0.79);
    if (d > 0) {
      halo(c, pt.x, pt.y, s * 0.3, s * 0.32, col, d * 0.94);
      gleam(c, pt.x, pt.y, s * 0.104, col, d, -0.4);
      withAlpha(c, d, () => petal(c, pt, s * 0.097, 2.8 * t + i, col));
    }
  }
  for (let i = 0; i < 14; i++) {
    const x = b.x + (rng(i * 1.3) - 0.53) * s * 2.21 + 0.31 * s * t;
    const y = b.y + (rng(i + 21) - 0.65) * s * 1.85 + s * t * 0.42;
    if (Math.abs(x - b.x) < s * 0.44 && Math.abs(y - b.y) < s * 0.31) continue;
    const r = (0.039 + rng(i + 5) * 0.065) * s;
    withAlpha(c, a * (0.42 + 0.53 * rng(i + 1)), () =>
      petal(c, p(x, y), r * (0.71 + 0.28 * sin(t * 7 + i)), i * 0.72 + t * 2.14, '#ff9fbe')
    );
  }
  for (let j = 0; j < 2; j++) {
    const q = smooth(t, 0.385 + j * 0.07, 0.655 + j * 0.07);
    const x = end.x - (j === 0 ? 0.38 : 0.038) * s * q;
    const y = end.y + up * (j === 0 ? 0.03 : 0.17) * s * q;
    const r = s * 0.134 * q;
    halo(c, x, y, r * 2.4, r * 2.4, '#ffdcba', 0.82 * a);
    heart(c, x, y, r, '#ffd9d5', a, true);
    gleam(c, x + 0.67 * r, y - 0.9 * r, r * 0.89, '#fffece', a);
  }
  glint(c, b, smooth(t, 0.28, 0.95), '#ffdeb2', 0.46 * a);
}

export function bookmark(c: C, t: number, l: Layout, top: boolean) {
  const { source: b, from, to } = l;
  const s = Math.min(b.w, b.h);
  const dir = top ? -1 : 1;
  const a = time(t, 0, 0.18, 0.68, 1);
  const end = p(to.x + to.w * 0.34, to.y + to.h * dir * 0.33);
  const bend = arc(from, end, dir * to.h * 0.88);
  const lead = arc(p(b.x, b.y + 0.29 * b.h), from, -s * 0.44);
  const v = smooth(t, 0.02, 0.45),
    k = smooth(t, 0.26, 0.72);
  spill(c, b, '#ffb7b7', time(t, 0, 0.14, 0.23, 0.48));
  ribbon(c, lead, smooth(t, 0.14, 0.61), v, s * 0.037, '#ffbdcc', a * 0.87);
  spill(c, from, '#ffdea3', time(t, 0.18, 0.35, 0.45, 0.72));
  spill(c, to, '#ff97b0', time(t, 0.42, 0.67, 0.77, 0.99), dir * 1.5);
  const f = k ? bend(k) : lead(v);
  ribbon(c, bend, smooth(t, 0.44, 0.96), k, to.w * 0.134, '#ff8eae', a);
  withAlpha(c, a, () => {
    halo(c, f.x, f.y, s * 0.3, s * 0.35, '#ffb6b3', 0.84);
    petal(c, f, s * 0.127 * (1 - smooth(t, 0.53, 0.73)), 0.47 + 3 * t, '#ff89a6');
    const height = to.h * 0.43 * smooth(t, 0.54, 0.77);
    const wid = to.w * 0.174;
    if (height <= 1) return;
    local(c, end.x, end.y, -0.11, 1, dir, () => {
      c.fillStyle = ramp(c, -wid, 0, wid, 0, '#b13252', '#ff89a3', '#e14b68');
      c.beginPath();
      c.moveTo(-wid, 0);
      c.lineTo(wid, 0);
      c.lineTo(wid, height);
      c.lineTo(0, height * 0.72);
      c.lineTo(-wid, height);
      c.closePath();
      c.fill();
      stroke(c, '#ffe4b8', 0.94);
      gleam(c, 0, height * 0.24, wid * 1.7, '#ffdc92', 1);
    });
  });
}
