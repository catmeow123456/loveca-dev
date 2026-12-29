import { appendCardFrame } from '@/lib/cardFrame';
import {
  type C,
  type P,
  type Box,
  PI,
  tau,
  cos,
  sin,
  p,
  quad,
  lerp,
  box,
  gold,
  cream,
  sun,
  dot,
  mix,
  time,
  u,
  rng,
  gloss,
  stroke,
  ribbon,
  local,
  withAlpha,
  halo,
  rgba,
  spark,
  gleam,
  rounded,
  glint,
  moteBurst,
  exposure,
  smooth,
  type Stage,
  spot,
  clamp,
  card,
} from './light';

// A little five-point star from the foil signature. The inner facets meet at a raised, off-axis ridge.
export function star(c: C, b: P, r: number, angle: number, a: number, cut = false) {
  if (r < 0.12 || a < 0.004) return;
  withAlpha(c, a, () =>
    local(c, b.x, b.y, angle, 1, 1, () => {
      halo(c, 0, 0, r * 2.38, r * 2.16, '#ff9826', 0.6);
      const v = Array.from({ length: 10 }, (_, i) =>
        p(
          Math.sin((i * PI) / 5) * r * (i % 2 ? 0.5 : 1),
          -Math.cos((i * PI) / 5) * r * (i % 2 ? 0.5 : 1)
        )
      );
      const outline = () => {
        c.beginPath();
        v.forEach((x, i) => (i ? c.lineTo(x.x, x.y) : c.moveTo(x.x, x.y)));
        c.closePath();
      };
      outline();
      c.lineJoin = 'round';
      c.shadowColor = '#ff9223';
      c.shadowBlur = Math.min(14, r * 0.86);
      stroke(c, '#ff992d', Math.max(0.8, r * 0.24), 1);
      c.shadowBlur = 0;
      if (!cut) {
        const shades = [
          '#fffbc4',
          '#ffdf42',
          '#fff59b',
          '#ffc322',
          '#fb9521',
          '#ffd23b',
          '#fff2a2',
          '#ffcb23',
          '#fff2a5',
          '#ffffff',
        ];
        for (let i = 0; i < 10; i++) {
          const z = v[i],
            next = v[(i + 1) % 10];
          c.beginPath();
          c.moveTo(-r * 0.09, -r * 0.085);
          c.lineTo(z.x, z.y);
          c.lineTo(next.x, next.y);
          c.closePath();
          c.fillStyle = shades[i];
          c.fill();
          stroke(c, shades[i], 0.5);
        }
      }
      outline();
      stroke(c, '#ffffde', cut ? Math.max(1, r * 0.117) : 0.97, 0.99);
      if (r > 6) gloss(c, -0.38 * r, -0.32 * r, r * 0.55, cream, 0.94, 1.9, -angle);
    })
  );
}
export function meteor(
  c: C,
  path: (u: number) => P,
  head: number,
  a: number,
  r: number,
  omega: number,
  tail = 0.4
) {
  if (a <= 0 || head < 0 || head > 1 + tail) return;
  const alive = a * (1 - smooth(head, 1, 1 + tail));
  const q = path(Math.min(1, head));
  const v = path(Math.max(0, Math.min(1, head) - 0.023));
  const ang = Math.atan2(q.y - v.y, q.x - v.x);
  c.save();
  c.lineCap = 'round';
  ribbon(c, path, head, tail, r * 0.97, '#fc8b16', a * 0.23);
  ribbon(c, path, head, tail * 0.94, r * 0.34, '#ffc831', a * 0.85);
  ribbon(c, path, head, tail * 0.88, Math.max(1, r * 0.13), '#ffffee', a);
  ribbon(c, path, head, tail, 0.95, '#ffce55', a * 0.65, 9);
  for (let i = 0; i < 18; i++) {
    const k = rng(i + 37),
      n = head - k * tail;
    if (n < 0 || n > 1) continue;
    const b = path(n),
      spread = (rng(i + 119) - 0.5) * r * (0.66 + k * 3),
      z = b.y + spread;
    const amp = alive * (1 - k) * (0.68 + 0.32 * sin(omega * 8 + i));
    if (i % 6 === 0) star(c, p(b.x, z), r * 0.38, omega + i, amp, true);
    else dot(c, b.x, z, 0.44 + rng(i + 13) * 1.37, cream, amp);
  }
  halo(c, q.x, q.y, r * 3.4, r * 1.3, '#ffa12c', 0.58 * alive, ang);
  star(c, q, r, omega, alive);
  c.restore();
}
// A curved string of practical lights, irregular in spacing and defocus.
export function festoon(
  c: C,
  from: P,
  k: P,
  to: P,
  t: number,
  alpha: number,
  count: number,
  radius: number
) {
  if (alpha < 0.01) return;
  c.save();
  c.beginPath();
  c.moveTo(from.x, from.y);
  c.quadraticCurveTo(k.x, k.y, to.x, to.y);
  stroke(c, '#391c24', 1.47, 0.54 * alpha);
  stroke(c, '#ffd787', 0.56, 0.39 * alpha);
  for (let i = 0; i < count; i++) {
    const u0 = (i + 0.3 + rng(i + 300) * 0.34) / count;
    const b = quad(from, k, to, u0),
      size = radius * (0.72 + rng(i + 7) * 0.44) * (0.86 + cos(u0 * 5.9) * 0.2);
    const intensity =
      alpha * smooth(t - u0 * 235, 0, 103) * (0.77 + 0.18 * sin(i * 2.24 + 0.006 * t));
    if (intensity <= 0) continue;
    const z = b.y + size * 1.25;
    c.fillStyle = rgba('#74422b', intensity);
    c.fillRect(b.x - size * 0.51, b.y - size * 0.24, size * 1.02, size * 0.95);
    halo(c, b.x, z, size * 5.5, size * 5.8, '#ff9d19', 0.57 * intensity);
    halo(c, b.x, z, size * 2.12, size * 2.28, '#ffe689', intensity);
    dot(c, b.x, z, size, cream, intensity);
    dot(c, b.x - size * 0.24, z - size * 0.11, size * 0.52, '#ffffff', intensity);
    if (i % 3 === 2) spark(c, b.x, z, size * 2.8, cream, intensity * 0.62, -0.22);
  }
  c.restore();
}
function pencil(c: C, x: number, y: number, r: number, a: number, t: number) {
  if (a <= 0) return;
  const v = Array.from({ length: 6 }, (_, i) =>
    p(x + Math.sin(i * tau * 0.4 + 0.16) * r, y - Math.cos(i * tau * 0.4 + 0.16) * r)
  );
  const f = (n: number) => {
    const b = Math.min(4, Math.floor(n * 5));
    return lerp(v[b], v[b + 1], n * 5 - b);
  };
  const h = smooth(t, 102, 546);
  const path = (n: number) => f(Math.min(1, n));
  ribbon(c, path, h, 1.13, 9, gold, a * 0.39);
  ribbon(c, path, h, 1.24, 3, '#ffdc45', a);
  ribbon(c, path, h, 1.45, 1.28, '#fffbe1', a);
  const q = f(h);
  gleam(c, q, r * 0.32, sun, a, 0.02);
  star(c, q, r * 0.23, t * 0.01, a);
}
export function touch(c: C, b: Box, a: number, t: number) {
  if (!b.w || a < 0.01) return;
  const col = gold;
  halo(c, b.x, b.y + b.h * 0.34, b.w * 1.45, b.h * 0.67, col, 0.33 * a);
  exposure(c, b, col, a, p(b.x + b.w * 0.55, b.y + b.h * 0.39));
  glint(c, b, u(t, 120, 598), '#ffde5f', a * 0.57);
}
export function prime(c: C, s: Stage, t: number) {
  const b = s.focus,
    r = b.w;
  if (!r) return;
  const a = time(t, 0, 140, 483, 874),
    y = b.y - b.h * 0.31;
  spot(c, s, b, 0.76 * a, '#170b28', r * 2.2);
  touch(c, b, a, t);
  for (const m of s.slots) if (m.w && m.x !== b.x) exposure(c, m, gold, a * 0.65, b);
  const hot = p(b.x + r * 0.25, b.y + r * 0.28);
  const k = s.mobile ? 0.79 : 1;
  c.save();
  c.beginPath();
  c.rect(0, s.top, s.w, s.bottom - s.top);
  for (const m of s.slots)
    appendCardFrame(c, m.x - m.w * 0.5, m.y - m.h * 0.5, m.w, m.h, 5, m.frame);
  c.clip('evenodd');
  festoon(
    c,
    p(b.x - r * 2.8, y - 26),
    p(b.x - r * 1.41, y + r * 0.92),
    p(b.x - r * 0.48, y - 0.44 * r),
    t,
    a * 0.89,
    7,
    3.5 * k
  );
  festoon(
    c,
    p(b.x + r * 0.45, y - 0.48 * r),
    p(b.x + r * 1.29, y + 0.72 * r),
    p(b.x + r * 2.61, y - r * 0.06),
    t - 120,
    a * 0.87,
    7,
    3.2 * k
  );
  c.restore();
  const curve = (n: number) =>
    quad(p(b.x - r * 1.98, b.y + r * 0.58), p(b.x - r * 0.62, b.y + r * 1.04), hot, n);
  meteor(
    c,
    curve,
    smooth(t, 28, 363) + u(t, 363, 577) * 0.75,
    time(t, 15, 125, 335, 539),
    r * 0.128,
    t / 115,
    0.55
  );
  pencil(c, hot.x, hot.y, r * 0.37, time(t, 119, 245, 558, 748), t - 104);
  moteBurst(c, hot, r * 0.91, 23, u(t, 301, 871), a, cream, 74);
}
export function tuck(c: C, s: Stage, t: number) {
  if (!s.wait.w || !s.deck.w) return;
  const b = s.wait,
    e = s.deck,
    x = b.x > s.w / 2 ? -1 : 1,
    span = s.mobile ? Math.min(82, b.w * 1.63) : 96;
  const a = time(t, 0, 116, 701, 948),
    q = smooth(t, 47, 632);
  const path = (n: number) => {
    const b1 = lerp(p(b.x, b.y - 6), p(e.x, e.y + e.h * 0.42), n);
    const curve = sin(PI * n);
    return p(
      b1.x + curve * span * x * (1 + 0.48 * cos(PI * n)),
      b1.y + curve * span * (s.mobile ? 0.56 : 0.79)
    );
  };
  spot(c, s, b, a * 0.51, '#1d102c', 176);
  exposure(c, b, gold, time(t, 0, 105, 193, 479), path(0.15));
  // The first face is already public in the waiting room. At the stack,
  // occlude the back from the top down so it slides underneath the bottom edge.
  const k = smooth(t, 5, 714),
    open = sin(k * PI);
  const center = path(k),
    w = mix(clamp(b.w, 34, 48), e.w, k) * (1 + open * 0.44);
  const pose = box(center.x, center.y + open * 3 - e.h * 0.42 * smooth(k, 0.79, 1), w);
  const turn = smooth(t, 206, 491),
    co = cos(PI * turn),
    side = co >= 0 ? s.art : s.back;
  if (side && t < 720) {
    c.save();
    if (k > 0.51) {
      c.beginPath();
      c.rect(0, 0, s.w, s.h);
      c.roundRect(e.x - e.w * 0.51, e.y - e.h * 0.5, e.w * 1.02, e.h, 3);
      c.clip('evenodd');
    }
    const fade = time(t, 0, 78, 604, 720);
    withAlpha(c, fade, () => {
      halo(c, pose.x, pose.y, pose.w, pose.h * 0.79, gold, 0.38);
      if (Math.abs(co) > 0.025)
        card(c, pose, side, x * open * 0.21, open, u(t, 61, 608), sun, Math.acos(Math.abs(co)));
      else {
        rounded(c, pose.x, pose.y, 3, pose.h, 1);
        c.fillStyle = cream;
        c.fill();
      }
      spark(c, pose.x + x * pose.w * 0.37 * co, pose.y - pose.h * 0.33, 9.8, sun, open);
    });
    c.restore();
  }
  const lead = (n: number) => {
    const v = path(n);
    return p(v.x + x * sin(PI * n) * 24, v.y + sin(PI * n) * 10);
  };
  meteor(c, lead, q + 0.55 * u(t, 632, 794), a, s.mobile ? 10 : 13, t / 118, 0.52);
  exposure(c, e, sun, time(t, 452, 593, 810, 950), p(e.x + 9, e.y + 44));
  halo(c, e.x, e.y + e.h * 0.54, 57, 10, '#ffd456', 0.79 * time(t, 520, 630, 760, 935));
  gleam(c, p(e.x, e.y + e.h * 0.52), 16, gold, time(t, 493, 626, 680, 904));
  moteBurst(c, e, 54, 11, u(t, 562, 935), a, gold);
}
