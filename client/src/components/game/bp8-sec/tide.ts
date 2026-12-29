import { appendCardFrame } from '@/lib/cardFrame';
import {
  type Stage,
  type C,
  type P,
  type Box,
  PI,
  gold,
  cream,
  sun,
  foam,
  ocean,
  local,
  cos,
  sin,
  clamp,
  rgba,
  mix,
  lerp,
  quad,
  box,
  p,
  gloss,
  u,
  smooth,
  exposure,
  rounded,
  dot,
  spark,
  gleam,
  halo,
  time,
  glint,
  rim,
  spot,
  stroke,
  ray,
  moteBurst,
  card,
  withAlpha,
  rng,
  ribbon,
} from './light';
import { oceanSheet, reflection } from './sea';
import { star, meteor, festoon } from './stars';
import type { Bp8Cue as Cue } from '@/lib/bp8Sec';
const tint: Record<string, string> = {
  PINK: '#ff70b1',
  RED: '#ff504b',
  YELLOW: '#ffca35',
  GREEN: '#3de598',
  BLUE: '#47bdff',
  PURPLE: '#b586ff',
};

function streak(c: C, from: P, to: P, alpha: number, col: string, progress: number, thick = 1) {
  if (alpha < 0.002) return;
  const n = Math.hypot(from.x - to.x, from.y - to.y);
  const a = lerp(from, to, progress);
  local(c, a.x, a.y, Math.atan2(to.y - from.y, to.x - from.x), 1, 1, () => {
    halo(c, 0, 0, n * 0.59, 16 * thick, col, alpha * 0.38);
    halo(c, 0, 0, n * 0.43, 2.7 * thick, '#e5fcff', alpha * 0.56);
    ray(c, p(-n * 0.66, 0), p(n * 0.36, 0), alpha, 4 * thick, col);
    ray(c, p(-n * 0.68, 4), p(n * 0.07, 1), alpha * 0.69, 1.5 * thick, col);
    gleam(c, p(0, 0), 19 * thick, col, alpha, 0.02);
  });
}
function drops(c: C, b: P, size: number, t: number, col: string, a: number) {
  if (a < 0.004 || t >= 1 || t <= 0) return;
  for (let i = 0; i < 36; i++) {
    const side = i % 2 === 0 ? -1 : 1,
      q = clamp(t * 1.19 - rng(i + 237) * 0.22);
    const z = rng(i + 31),
      dx = (0.08 + rng(i + 1.7) * 0.8) * side * size,
      dy = (0.08 + 0.5 * z) * size;
    const x = b.x + dx * q,
      y = b.y - 4 * dy * q * (1 - q);
    const power = time(q, 0, 0.18, 0.51, 0.99) * a;
    const s = (0.49 + 1.76 * rng(i + 74)) * (1 - q * 0.56);
    local(c, x, y, Math.atan2(4 * dy * (2 * q - 1), dx), 1, 1, () => {
      halo(c, -2, 0, s * (4 + 3 * z), s * 2.6, col, 0.47 * power);
      ray(c, p(-s * (3 + 4 * z), 0), p(2, 0), power * 0.87, s * 0.83, col);
      dot(c, 0, 0, s * 0.72, '#dcfcff', power);
    });
  }
}
// Diffuse beams trace the edges of two imaginary sails above the reflected horizon.
function sweep(
  c: C,
  base: P,
  width: number,
  height: number,
  tm: number,
  col: string,
  alpha: number,
  dir: number
) {
  if (alpha < 0.005) return;
  local(c, base.x, base.y, 0, dir, 1, () => {
    for (let i = 0; i < 5; i++) {
      const x = (0.16 + 0.055 * i + 0.033 * sin(i + tm * 0.002)) * width;
      const w = (i === 0 ? 0.118 : i === 3 ? 0.081 : 0.019) * width;
      const g = c.createLinearGradient(x * 0.5, -height, 0, 0);
      g.addColorStop(0, rgba(col, 0));
      g.addColorStop(0.66, rgba(col, alpha * (0.095 + 0.03 * sin(i + 0.003 * tm))));
      g.addColorStop(1, rgba(foam, alpha * (0.18 + 0.09 * sin(i * 3 + tm * 0.0033))));
      c.beginPath();
      c.moveTo(-w * 0.16, 5);
      c.lineTo(x - w * 0.5, -height);
      c.quadraticCurveTo(x - w * 0.45, -height * 0.72, x + w * 0.89, -height);
      c.lineTo(17, 4);
      c.closePath();
      c.fillStyle = g;
      c.fill();
    }
    for (let j = 0; j < 28; j++) {
      const q = rng(j + 19),
        x = (0.057 + 0.41 * rng(j * 4.35 + 19)) * width;
      const f = clamp(Math.sin(j * 38.211 + tm * 0.003));
      const y = -height * (0.05 + q * 0.73) + sin(tm * 0.0011 + j) * 7;
      if (j % 4 === 2) gloss(c, x, y, 3.2 + f * 3, col, f * alpha * 0.77, 0.95, 0.25);
      else dot(c, x, y, 0.7 + q, col, alpha * f * 0.74);
    }
  });
}
function backdrop(
  c: C,
  s: Stage,
  at: Box,
  t: number,
  a: number,
  rin: boolean,
  progress: number,
  inlet: boolean
) {
  const mobile = s.mobile;
  const size = at.w,
    base = p(at.x, at.y + at.h * 0.46);
  const w = Math.min(s.w * (inlet ? 1.02 : 1.37), size * (inlet ? 4.39 : mobile ? 5.2 : 7.1));
  const depth = Math.min(size * (inlet ? 0.68 : 1.02), s.h * 0.23);
  spot(c, s, at, 0.97 * a, rin ? '#201131' : '#041631', size * 2.1, []);
  if (rin) {
    halo(c, at.x, at.y + 14, w * 0.53, size * 1.17, '#6c2a48', a * 0.64);
    halo(c, at.x, base.y, size * 1.4, size * 0.63, '#ff8a19', a * 0.49);
    const k = at.y - at.h * 0.37;
    for (const d of [-1, 1]) {
      const pos = (vx: number, vy: number) => p(at.x + w * vx * d, k + at.h * vy);
      festoon(
        c,
        pos(0.029, -0.31),
        pos(0.259, 0.69),
        pos(0.5, -0.46),
        t - 62,
        a * 0.98,
        12,
        mobile ? 2.75 : 3.8
      );
      festoon(
        c,
        pos(0.043, -0.12),
        pos(0.32, 0.64),
        pos(0.41, 0.04),
        t - 110,
        a * 0.46,
        8,
        mobile ? 2 : 3
      );
      for (let i = 0; i < 19; i++) {
        const b = pos(
            0.058 + 0.32 * rng(i + 50 * d),
            -0.23 + rng(d * 18 + i) * 0.99 + sin(i + t * 0.002) * 0.06
          ),
          power = clamp(0.54 + sin(i * 7 + t * 0.005) * 0.5) * a;
        if (i % 4 === 0) star(c, b, 4 + rng(i + 1) * 6, i + 0.0018 * t, power * 0.94, i % 8 === 0);
        else if (i % 3 === 0) gloss(c, b.x, b.y, 6.3, sun, power * 0.83, 0.82, 0.5);
        else halo(c, b.x, b.y, 3 + 9 * rng(i), 4 + 8 * rng(i), sun, power * 0.38);
      }
    }
    const path = (f: number) =>
      p(base.x + size * (f * 2.21 - 1.105), base.y + Math.sin(PI * f) * size * 0.14 - 8);
    meteor(c, path, progress * 1.6, a, 12, t * 0.006, 0.59);
    return;
  }
  if (inlet) {
    const q = time(t, 0, 384, 1168, 1794),
      dir = s.side === 'self' ? -1 : 1;
    const z = p(base.x, base.y + depth * 0.08);
    halo(c, z.x, z.y, w * 0.54, at.h * 0.85, '#02132f', 0.82 * a);
    halo(c, z.x - dir * size * 0.41, z.y - 4, w * 0.29, at.h * 0.75, '#269dbb', a * 0.61);
    const easing = smooth(t, 50, 758);
    const path = (v: number) =>
      p(mix(s.wait.x, z.x, v), mix(s.wait.y, z.y, v) - Math.sin(PI * v) * size * 0.48);
    const alpha = time(t, 30, 255, 552, 781);
    ribbon(c, path, easing, 0.63, 13, ocean, 0.25 * alpha, 18);
    ribbon(c, path, easing, 0.54, 1.48, foam, 0.87 * alpha);
    ribbon(c, path, easing, 0.49, 1.23, '#6cf9f8', 0.91 * alpha, -21);
    oceanSheet(c, z, w, depth, t, '#44dfe4', a * 0.74, -dir * (1 - easing));
    if (s.art)
      reflection(c, s.art, p(z.x, z.y + 1), size, depth * 0.78, t, a * smooth(t, 298, 490));
    for (let i = 0; i < 3; i++) {
      const age = u(t, 201 + i * 117, 1207 + i * 156);
      const y = z.y + size * (0.035 + i * 0.024);
      const radius = size * (0.16 + age * (1.74 - i * 0.2));
      const v = 0.83 * Math.sin(age * PI) * q * a;
      if (v < 0.01) continue;
      c.beginPath();
      c.ellipse(z.x, y, radius, radius * 0.131, 0, -PI + 0.23, 0.02 + PI * 0.77);
      stroke(c, i === 0 ? '#daffff' : '#76f4ff', 2.1 - age * 0.92, v * 0.89);
      const phi = age * PI * 2 - 0.7 * i;
      gleam(
        c,
        p(z.x + radius * cos(phi), y + radius * 0.131 * sin(phi)),
        8 + 5 * age,
        foam,
        v,
        0.08
      );
    }
    drops(c, z, size * 1.06, u(t, 264, 890), '#9cffff', a);
    sweep(c, p(z.x - dir * size * 0.29, z.y - 3), w * 0.85, size * 1.94, t, foam, a * 0.58, -dir);
    return;
  }
  halo(c, at.x, at.y, w * 0.46, at.h * 0.99, '#071831', 0.72 * a);
  halo(c, at.x - 7, base.y - 16, w * 0.34, at.h * 0.72, '#118ed4', 0.45 * a);
  sweep(c, p(at.x - size * 0.36, base.y - 4), w, size * 2.11, t, ocean, a * 0.96, -1);
  sweep(c, p(at.x + size * 0.41, base.y - 4), w * 0.9, size * 2.19, t, ocean, a * 0.86, 1);
  oceanSheet(c, base, w, depth, t, '#56d9ff', a * 0.97, 0.36 * sin(t * 0.004));
  gleam(
    c,
    p(base.x - size * 0.51, base.y),
    size * 0.17,
    '#90f2ff',
    a * (0.74 + 0.22 * sin(t * 0.015))
  );
  gleam(c, p(base.x + size * 0.56, base.y), size * 0.098, foam, a * 0.9);
  if (s.art)
    reflection(c, s.art, p(base.x, base.y + 3), size, depth * 0.89, t, a * smooth(t, 249, 513));
  drops(c, p(at.x, base.y), size * 1.73, u(t, 185, 923), ocean, a);
  if (t < 800)
    streak(
      c,
      p(at.x - size * 1.79, at.y + size * 0.43),
      p(at.x + size * 1.92, at.y - size * 0.74),
      time(t, 42, 234, 356, 570),
      ocean,
      smooth(t, 97, 522),
      1.17
    );
}
export const handArrivalMs = 645;
// The face is held on the same plane across the two public transitions.
// It turns edge-on only once the hand/deck delta has actually been observed.
function transfer(
  c: C,
  s: Stage,
  cue: Extract<Cue, { kind: 'lift' | 'recover' | 'deck' }>,
  t: number
) {
  const rin = cue.actor === 'rin',
    hold = cue.kind === 'lift',
    toDeck = cue.kind === 'deck',
    other = s.side === 'opponent',
    m = s.mobile;
  const col = rin ? gold : ocean,
    aspect = 1.398;
  const inlet = !rin && cue.from === 'wait';
  if (!s.art?.naturalWidth) return;
  const h = s.h - s.top;
  const width =
    Math.min(m ? 119 : 143, h * 0.214, s.w * (m ? 0.315 : 0.23)) * (rin ? 1.065 : inlet ? 0.88 : 1);
  const at = box(
    s.w * 0.5,
    s.top + h * (inlet ? (other ? 0.447 : 0.522) : m ? 0.494 : 0.479),
    rin ? width * aspect : width,
    rin ? width : width * aspect
  );
  const pose = box(at.x, at.y, width);
  const pile = s.wait.w ? s.wait : box(s.w * 0.86, s.top + h * 0.48, 43);
  const hand = s.hand.w ? s.hand : box(s.w * 0.5, s.top + h * (other ? 0.19 : 0.86), 62);
  const src =
    cue.from === 'wait'
      ? box(pile.x, pile.y, clamp(pile.w, 32, 70))
      : s.from?.w && !other
        ? box(s.from.x, s.from.y, clamp(s.from.w, 32, 85))
        : box(hand.x, hand.y, 45);
  const arrival = cue.kind === 'recover' ? s.to : undefined;
  if (cue.kind === 'recover' && !arrival?.w) return;
  const deck = s.deck.w ? s.deck : box(s.w * 0.83, s.top + h * 0.49, 44);
  const elapsed = hold ? t : t + (s.heldMs ?? 0);
  const a = hold ? smooth(t, 0, 236) : 1 - smooth(t, 95, 650);
  const f = hold ? 1 - smooth(t, 8, 438) : smooth(t, 31, toDeck ? 732 : handArrivalMs);
  const gain = hold
    ? smooth(t, 0, 104)
    : 1 - smooth(t, toDeck ? 675 : handArrivalMs + 15, toDeck ? 791 : handArrivalMs + 62);
  const travel = hold ? src : (arrival ?? box(deck.x, deck.y, clamp(deck.w, 30, 83)));
  const mid = p(
    mix(pose.x, travel.x, 0.65) + (toDeck || cue.from === 'wait' ? 0 : other ? -54 : 54),
    mix(pose.y, travel.y, 0.59) - (other ? -1 : 1) * Math.min(86, h * 0.156)
  );
  const path = (n: number) => quad(pose, mid, travel, n);
  const knot = path(f),
    arc = Math.sin(f * PI);
  // Lock the silhouette first, then glide the final distance at hand size.
  const settle = arrival ? smooth(t, 31, handArrivalMs - 100) : f;
  const b = arrival
    ? box(knot.x, knot.y, mix(pose.w, travel.w, settle), mix(pose.h, travel.h, settle))
    : box(knot.x, knot.y, mix(pose.w, travel.w, f) * (1 + arc * 0.094));
  backdrop(c, s, at, elapsed, a, rin, hold ? u(t, 106, 921) : 1, inlet);
  for (const z of s.slots)
    exposure(
      c,
      z,
      col,
      clamp(1 - Math.hypot(z.x - b.x, z.y - b.y) / (width * 2.5)) * 0.77 * gain,
      b
    );
  if (!hold) {
    const impact = toDeck ? 733 : handArrivalMs;
    const progress = u(t, 31, impact);
    const trail = (q: number) => path(smooth(q, 0, 1));
    const power = time(t, 65, 231, impact - 73, impact + 77);
    if (rin) meteor(c, trail, progress, 0.86 * power, 12, t / 136, 0.44);
    else {
      ribbon(c, trail, progress, 0.44, 14, col, 0.31 * power);
      ribbon(c, trail, progress, 0.39, 2.5, foam, power);
      ribbon(c, trail, progress, 0.34, 1.6, ocean, power * 0.64, 32);
      if (toDeck && progress > 0.23) {
        const v = trail(clamp(progress - 0.17));
        gleam(c, v, 9, col, power, -0.1);
      }
    }
    const h1 = time(t, impact - 152, impact - 7, impact + 46, toDeck ? 1018 : 865);
    if (arrival?.angle) {
      local(c, travel.x, travel.y, arrival.angle, 1, 1, () =>
        exposure(c, box(0, 0, travel.w, travel.h), col, h1, p(pose.x - travel.x, pose.y - travel.y))
      );
    } else exposure(c, travel, col, h1, pose);
    gleam(c, p(travel.x, travel.y - (toDeck ? -1 : 1) * travel.h * 0.34), 16, col, h1, -0.02);
    if (!rin) drops(c, travel, 75, u(t, impact - 58, toDeck ? 1040 : 874), col, h1);
    else moteBurst(c, travel, 66, 19, u(t, impact - 27, 873), h1, sun, 30);
  } else if (!rin && cue.from === 'hand' && s.focus.w) {
    const f = s.focus,
      light = time(t, 0, 116, 296, 652);
    const anchor = p(f.x + Math.sign(src.x - f.x) * f.w * 0.31, f.y + f.h * 0.3);
    const path = (z: number) =>
      quad(anchor, p(mix(anchor.x, src.x, 0.77), anchor.y + (other ? -1 : 1) * f.h * 0.08), src, z);
    exposure(c, f, ocean, light, src);
    glint(c, f, u(t, 32, 458), foam, light * 0.48);
    ribbon(c, path, smooth(t, 18, 242) + u(t, 240, 384) * 0.6, 0.54, 2.2, foam, light * 0.82);
    gleam(c, anchor, 9, foam, light, -0.21);
  } else exposure(c, src, col, time(t, 0, 79, 165, 471), at);
  const flip = !hold && (toDeck || other) ? smooth(t, 115, arrival ? 498 : 576) : 0;
  const tiltArc = arrival ? sin(settle * PI) : arc;
  const theta =
    flip * PI +
    (arrival && other ? 0.24 * sin(flip * PI) : (hold ? -0.49 : toDeck ? -0.14 : 0.35) * tiltArc);
  const amt = cos(theta);
  const side = amt < 0 ? s.back : s.art;
  const angle =
    (rin ? -PI * 0.5 * (1 - settle) : 0) +
    tiltArc * (hold ? 0.127 : toDeck ? -0.14 : 0.092) * (other ? -1 : 1) +
    (arrival?.angle ?? 0) * settle;
  const zProgress = 1 - settle * (arrival ? 1 : 0.55);
  if (gain < 0.002) return;
  withAlpha(c, gain, () => {
    halo(c, b.x, b.y + b.h * 0.35, b.w * 1.01, b.h * 0.43, '#02091a', 0.64);
    halo(c, b.x, b.y, b.w * 0.86, b.h * 0.87, col, 0.37);
    if (Math.abs(amt) < 0.49) {
      local(c, b.x, b.y, angle, 1, 1, () => {
        halo(c, 0, 0, b.w * 0.54, b.h * 0.77, ocean, 0.45);
        rounded(c, 0, 0, Math.max(3.4, b.w * Math.abs(amt)), b.h, 1.86);
        c.fillStyle = '#d0ecff';
        c.fill();
      });
    }
    if (side && Math.abs(amt) > 0.009)
      card(
        c,
        b,
        side,
        angle,
        zProgress,
        hold ? u(t, 205, 789) : u(t, 0, 590),
        rin ? '#fff3b4' : '#b2ecff',
        Math.acos(Math.abs(amt))
      );
    if (f < 0.08) {
      const strength = (1 - smooth(f, 0.04, 0.08)) * 0.79;
      rim(c, at, col, strength, -1);
      const px = at.x + at.w * 0.493,
        py = at.y - at.h * 0.49;
      spark(c, px, py, 12, col, strength, 0.14);
      if (rin) {
        star(c, p(px - 2, py + 1), 16, elapsed * 0.0015, strength);
        star(c, p(px - 23, py - 7), 8, -elapsed * 0.002, strength, true);
      }
    }
    if (flip > 0 && flip < 1) gleam(c, p(b.x, b.y), 23, foam, 1 - Math.abs(amt), -0.32);
  });
}
function claim(c: C, s: Stage, t: number) {
  const b = s.wait;
  if (!b.w) return;
  const d = s.deck.w ? s.deck : b;
  const dir = b.x > s.w / 2 ? -1 : 1;
  const q = smooth(t, 35, 478),
    a = time(t, 12, 183, 452, 866);
  const start = p(b.x + dir * 178, b.y + 62),
    end = p(b.x - dir * 36, b.y - 45);
  spot(c, s, b, a * 0.48, '#061732', 200);
  halo(c, b.x, b.y + 13, 163, 72, '#09568a', a * 0.51);
  exposure(c, b, ocean, a, start);
  exposure(c, d, ocean, a * 0.73, b);
  streak(c, start, end, a, ocean, q, 0.9);
  drops(c, p(b.x, b.y + 22), 73, u(t, 205, 854), foam, a);
  oceanSheet(c, p(b.x, b.y + b.h * 0.37), 272, 48, t, ocean, a * 0.66, 0.24);
}
function gain(c: C, s: Stage, t: number, color: string) {
  const b = s.focus;
  if (!b.w) return;
  const col = tint[color] ?? ocean,
    a = time(t, 0, 113, 636, 1182);
  const target = p(b.x + b.w * 0.28, b.y - b.h * 0.32),
    src = s.deck.w ? s.deck : box(b.x + 123, b.y - 91, 42);
  const base = p(b.x, b.y + b.h * 0.47);
  const offset = b.x < src.x ? 1 : -1;
  const w = b.w,
    H = b.h;
  spot(c, s, b, a * 0.85, '#080e25', w * 2.2);
  const q = smooth(t, 36, 410);
  const path = (z: number) =>
    quad(src, p(mix(src.x, target.x, 0.62), target.y - H * 0.57), target, z);
  const sail = time(t, 175, 353, 528, 1015);
  const tip = path(q);
  const along = smooth(t, 131, 459);
  const here = lerp(src, base, along);
  exposure(c, src, col, time(t, 0, 79, 200, 427), target);
  for (const v of s.slots)
    if (v.w) {
      const power = clamp(1 - Math.hypot(v.x - tip.x, v.y - tip.y) / (w * 3.9));
      exposure(c, v, col, power * a * (v.x === b.x ? 1 : 0.84), p(b.x, b.y + H * 0.58));
    }
  const length = Math.min(w * 8.15, s.w * 1.26);
  const cut = time(t, 0, 136, 326, 517);
  ribbon(c, path, q + 0.48 * u(t, 399, 611), 0.67, 18, col, 0.31 * cut);
  ribbon(c, path, q + 0.48 * u(t, 399, 597), 0.58, 3.4, col, cut);
  ribbon(c, path, q + 0.49 * u(t, 402, 598), 0.56, 1.5, cream, cut);
  gleam(c, tip, 21, col, cut, -0.12);
  halo(c, here.x, here.y, w * 2, H * 0.53, col, 0.55 * a);
  c.save();
  c.beginPath();
  c.rect(0, 0, s.w, s.h);
  for (const v of s.slots) appendCardFrame(c, v.x - v.w / 2, v.y - v.h / 2, v.w, v.h, 6, v.frame);
  c.clip('evenodd');
  const center = p(b.x, b.y + H * 0.36);
  sweep(c, p(b.x + offset * w * 0.4, base.y), w * 5, H * 1.74, t, col, sail * 0.93, offset);
  sweep(c, p(b.x - offset * w * 0.4, base.y), w * 4, H * 1.63, t, col, sail * 0.74, -offset);
  oceanSheet(
    c,
    center,
    length * mix(0.57, 1, smooth(t, 158, 602)),
    Math.min(w * 1.23, 137),
    t,
    col,
    a * 0.88,
    0.62 * cos(t * 0.005)
  );
  c.restore();
  glint(c, b, u(t, 235, 876), col, sail * 0.49);
  rim(c, b, col, sail, -offset);
  drops(c, base, w * 1.64, u(t, 278, 1041), col, sail);
  moteBurst(c, target, w * 1.08, 24, u(t, 314, 940), sail, col, 33);
  gleam(c, p(b.x - w * 0.42, b.y - H * 0.41), 19, col, time(t, 300, 452, 578, 959), -0.18);
}
export function paintTide(c: C, cue: Cue, t: number, s: Stage) {
  if (cue.kind === 'tint') return gain(c, s, t, cue.color);
  if (cue.kind === 'cost') return claim(c, s, t);
  if (cue.kind === 'recover' || cue.kind === 'lift' || cue.kind === 'deck') transfer(c, s, cue, t);
}
