import {
  type C,
  type Box,
  type P,
  halo,
  dot,
  stroke,
  withAlpha,
  p,
  PI,
  sin,
  rng,
  smooth,
  time,
  local,
  u,
  glint,
  rounded,
} from '../bp9-sec/drawing';
import { gleam, ellipse, ramp, line, lens, spill, ribbon, arc } from './light';
import { contact } from './energy';
import type { Layout } from './layout';

const green = '#82ffb9',
  lime = '#eaff91',
  mint = '#83f9ff';
function flower(c: C, spot: P, r: number, t: number, a: number) {
  if (r < 1 || a <= 0) return;
  withAlpha(c, a, () =>
    local(c, spot.x, spot.y, -0.36 + 0.57 * t, r, r, () => {
      halo(c, 0, 0, 2.36, 2.16, green, 0.73);
      for (let i = 0; i < 5; i++) {
        c.rotate(0.4 * PI);
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(-0.45, -0.23, -0.62, -0.98, -0.24, -1);
        c.quadraticCurveTo(-0.11, -1.14, 0.04, -1.02);
        c.bezierCurveTo(0.33, -1.04, 0.66, -0.73, 0.06, 0.02);
        c.closePath();
        c.fillStyle = ramp(c, 0, 0, 0, -1, '#ff6746', '#ffb923', '#ffe56a', '#fff6ae');
        c.fill();
        stroke(c, '#fffada', 0.034, 0.92);
        ellipse(c, -0.038, -0.21, 0.093, 0.25, '#f44622', 0.83, -0.1);
      }
      dot(c, 0, 0, 0.13, '#b73232');
      c.beginPath();
      c.moveTo(0.01, -0.03);
      c.quadraticCurveTo(0.13, 0.3, 0.56, 0.51);
      stroke(c, '#fff2a3', 0.077);
      for (let i = 0; i < 5; i++)
        dot(c, 0.41 + i * 0.052, 0.42 + 0.13 * sin(0.61 * i), 0.061, '#fff7a7');
    })
  );
}

function ice(c: C, b: Box, t: number) {
  const a = time(t, 0.02, 0.28, 0.59, 0.985),
    q = smooth(t, 0, 0.42);
  const s = Math.min(b.w, b.h);
  if (a <= 0) return;
  spill(c, b, mint, a, -1.22, 1.23);
  withAlpha(c, a, () => {
    const x = b.x + s * 0.11,
      y = b.y + s * (0.11 - 0.95 * (1 - q));
    halo(c, x, y, s * 0.79, s * 0.89, mint, 0.94);
    local(c, x, y, -0.38 + 0.75 * q, s * 0.56, s * 0.56, () => {
      rounded(c, 0, 0, 1, 1, 0.21);
      c.fillStyle = ramp(c, -0.6, -0.4, 0.6, 0.4, '#f3fff9', '#85fbffbb', '#c2fbf7aa', '#60bbfccf');
      c.fill();
      stroke(c, '#eaffff', 0.084);
      c.beginPath();
      c.moveTo(-0.39, -0.33);
      c.lineTo(0.11, -0.37);
      c.lineTo(0.37, -0.18);
      c.lineTo(-0.23, -0.12);
      c.closePath();
      c.fillStyle = '#ffffffbc';
      c.fill();
      c.beginPath();
      c.moveTo(-0.32, -0.13);
      c.lineTo(-0.34, 0.27);
      stroke(c, '#ffffff', 0.066);
    });
    for (let j = 0; j < 8; j++) {
      const k = u(t, 0.19 + rng(j + 7) * 0.12, 1);
      const xx = x + (rng(j * 8) - 0.5) * s * 1.62 * k,
        yy = y - s * k * (0.33 + rng(j + 3));
      lens(c, p(xx, yy), s * (0.03 + 0.078 * rng(j + 0.19)), mint, sin(PI * k));
    }
    gleam(c, x + s * 0.26, y - s * 0.32, s * 0.32, '#fffedf', a);
  });
}
function carbon(c: C, t: number, at: P, r: number, amount: number) {
  for (let i = 1; i <= amount; i++) {
    const v = u(t, rng(i + 17) * 0.44, 0.57 + rng(i + 21) * 0.43);
    if (v <= 0 || v >= 1) continue;
    const x = at.x + ((rng(i * 4) - 0.51) * 1.65 + sin(6 * v + i) * 0.074) * r;
    const y = at.y + r * 0.26 - r * (0.53 + 0.88 * rng(i + 3)) * v;
    const radius = r * (0.026 + 0.078 * rng(i * 9)) * sin(v * PI) ** 0.52;
    lens(c, p(x, y), radius, i % 2 ? green : mint, sin(v * PI));
  }
}

export function soda(c: C, t: number, l: Layout, kind: 'soda' | 'ice' | 'fizz') {
  const { source: b, from, cards, up } = l;
  const s = Math.min(b.w, b.h);
  const blossom = p(b.x - s * 0.46, b.y + up * b.h * 0.18);
  const a = time(t, 0, 0.14, 0.64, 0.99);
  if (kind === 'ice') {
    cards.forEach((card, i) => ice(c, card, u(t, 0.1 * i, 1)));
    spill(c, b, mint, a * 0.66);
    return;
  }
  const pay = kind === 'soda';
  const origin = pay ? from : blossom;
  const end = pay ? blossom : cards[0];
  const path = arc(origin, end, up * Math.min(s * 0.76, Math.abs(end.x - origin.x) * 0.17 + 18));
  const v = smooth(t, 0.012, pay ? 0.636 : contact('fizz', 0, cards.length) + 0.065);
  const tail = smooth(t, 0.18, 0.84);
  const base = path(v);
  const draw = time(t, 0, 0.15, 0.48, 0.78);
  spill(c, b, green, pay ? time(t, 0.27, 0.6, 0.72, 0.99) : time(t, 0, 0.15, 0.33, 0.75), -2.64);
  if (pay) spill(c, from, lime, time(t, 0.01, 0.14, 0.32, 0.57), -0.87);
  withAlpha(c, draw, () => {
    line(c, path, tail, v, green, 0.153 * s, 0.23);
    ribbon(c, path, tail, v, s * 0.063, green, 1);
    const curl = (k: number) => {
      const pos = path(k);
      return p(pos.x + s * 0.077 * sin(k * 7), pos.y + s * 0.134 * sin(k * 11 + t * 4));
    };
    ribbon(c, curl, tail, v, s * 0.025, mint, 0.88);
    for (let j = 0; j < 25; j++) {
      const k = rng(j * 9 + 0.59);
      if (k > v || k < tail) continue;
      const xy = path(k);
      const lift = s * (0.14 + 0.32 * rng(j)) * (v - k);
      lens(
        c,
        p(xy.x + s * (rng(j + 5) - 0.5) * 0.32, xy.y - lift),
        s * (0.017 + 0.05 * rng(j + 8)),
        j % 3 ? green : lime,
        0.87
      );
    }
    halo(c, base.x, base.y, s * 0.49, s * 0.45, green, 0.81);
    lens(c, base, s * 0.127, green, 1);
    gleam(c, base.x + s * 0.06, base.y - s * 0.09, s * 0.117, lime, 0.94);
  });
  if (!pay) {
    // Stacked energies can be just a few pixels apart. Charge each exposed
    // leading edge at its own position instead of lighting the whole zone.
    cards.forEach((card, i) => {
      const hit = contact('fizz', i, cards.length);
      const q = u(t, hit - 0.012, Math.min(1, hit + 0.37));
      if (q <= 0 || q >= 1) return;
      const strength = time(q, 0, 0.28, 0.5, 1);
      const x = card.x - card.w * 0.35,
        y = card.y - card.h * 0.44;
      const r = Math.min(card.w, card.h);
      halo(c, x, y, r * 0.87, r * 1.06, green, 0.61 * strength);
      c.beginPath();
      c.moveTo(x, y + card.h * 0.81);
      c.lineTo(x, y);
      c.lineTo(x + card.w * 0.56, y);
      stroke(c, '#ebffb8', 1.8, strength);
      gleam(c, x, y, r * 0.34, lime, strength);
      carbon(c, q, p(x, y), r * 0.92, 6);
    });
  } else glint(c, b, smooth(t, 0.35, 0.95), green, a * 0.46);
  const open = pay ? u(t, 0.28, 1) : u(t, 0, 0.74);
  carbon(c, open, blossom, s * 0.69, 17);
  flower(c, blossom, s * 0.184 * smooth(open, 0, 0.34), t, time(open, 0, 0.31, 0.72, 0.98));
}
