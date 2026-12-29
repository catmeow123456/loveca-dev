import {
  type C,
  type StageLayout as Layout,
  p,
  box,
  inter,
  lerp,
  quad,
  PI,
  sin,
  smooth,
  out,
  time,
  u,
  max,
  min,
  rng,
  halo,
  gloss,
  stroke,
  card,
  rim,
  glint,
  motes,
  trail,
  beam,
  heart,
  vignette,
  rounded,
  sign,
  dot,
} from './drawing';
import type { Bp9Cue as Cue } from '@/lib/bp9Sec';
const honey = '#ffcb57',
  pearl = '#fff4cc',
  rose = '#ffab9c';
export function gather(c: C, cue: Extract<Cue, { kind: 'gather' | 'give' }>, t: number, l: Layout) {
  const m = l.slots[cue.slot];
  if (!m.w) return;
  const w = m.w;
  const transfer = cue.kind === 'give';
  const amount = cue.flights.length;
  const lit = cue.lit.map((q) => l.slots[q.slot]).filter((b) => b?.w);
  const shutter = transfer ? 0 : time(t, 0, 218, 893, 1340);
  const focus = transfer ? 0 : time(t, 446, 755, 872, 1368);
  const power = lit.length ? focus : 0;
  const center = p(m.x, m.y + w * 0.52);
  if (shutter) {
    vignette(c, l, m, '#120d29', 0.34 * shutter, 3.6 * w);
    halo(c, m.x, m.y, w * 2.42, w * 1.65, '#22102b', 0.61 * shutter);
    halo(c, m.x, m.y + w * 0.29, w * 1.58, w * 1.42, '#df8390', 0.39 * shutter);
  }
  if (power > 0) {
    const left = l.slots.LEFT,
      right = l.slots.RIGHT;
    const width = Math.abs(left.x - right.x);
    const a = p(center.x, center.y - w * 0.02);
    halo(c, a.x, a.y, width * 0.96, w * 1.46, '#ff882a', 0.71 * power);
    halo(c, a.x, a.y, width * 0.77, w * 0.4, '#ffe48b', 0.94 * power);
    halo(c, a.x, a.y, width * 0.81, w * 0.073, pearl, 0.94 * power);
    for (const el of lit) {
      const dir = Math.sign(el.x - m.x);
      const target = p(el.x, el.y + 0.38 * w);
      const bend = p(m.x + dir * 0.84 * w, center.y + w * 0.34);
      const travel = out(u(t, 544, 902));
      if (dir) {
        for (let j = 0; j < 4; j++) {
          const offset = (j - 1) * 6;
          const a1 = p(a.x, a.y + offset * 0.64),
            b1 = p(bend.x, bend.y + 0.71 * offset),
            d1 = p(target.x, target.y - 0.54 * offset);
          const q = quad(a1, b1, d1, travel);
          c.beginPath();
          c.moveTo(a1.x, a1.y);
          const cp = lerp(a1, b1, travel);
          c.quadraticCurveTo(cp.x, cp.y, q.x, q.y);
          stroke(c, honey, 3.63, power * 0.26);
          stroke(c, pearl, j === 1 ? 2 : 0.85, power * (j === 1 ? 0.95 : 0.7));
          if (j === 1) gloss(c, q.x, q.y, w * 0.16, pearl, power, 1.2);
        }
      }
      const a2 = power * (dir ? travel : 1);
      const lamp = p(el.x + dir * 0.6 * w, el.y - w * 1.93);
      beam(c, lamp, p(el.x, el.y + w * 0.98), w * 0.082, w * 0.79, '#ffdba3', 0.7 * a2, true);
      beam(
        c,
        lamp,
        p(el.x - dir * w * 0.23, el.y + w * 0.59),
        w * 0.034,
        w * 0.28,
        '#ffedbb',
        0.47 * a2,
        true
      );
      halo(c, el.x, el.y + w * 0.4, w * 1.24, w * 1.16, '#ffca54', 0.74 * a2);
      halo(c, el.x, el.y - w * 0.59, w * 0.82, w * 0.68, '#ffe094', 0.44 * a2);
      motes(c, el, w * 1.58, w * 1.62, 33, u(t, 525, 1380), pearl, a2, -dir * 14, -34);
    }
  }
  // Only move the real public prints. Punch the occupied sleeves back out of the
  // overlay so the transfers remain under their hosts throughout.
  for (let j = amount - 1; j >= 0; j--) {
    const f = cue.flights[j],
      a = l.slots[f.from],
      b = l.slots[f.to];
    const dt = t - j * min(94, 210 / max(1, amount - 1));
    const q = smooth(dt, 10, transfer ? 550 : 490);
    const lift = sin(q * PI),
      dir = Math.sign(b.x - a.x);
    const start = box(a.x + a.w * f.start, a.y + a.h * Math.abs(f.start), a.w, a.h);
    const end = box(b.x + b.w * f.end, b.y + b.h * Math.abs(f.end), b.w, b.h);
    const el = inter(start, end, q);
    el.y -= w * (0.52 + 0.19 * min(j, 3)) * lift;
    el.w *= 1 - 0.21 * lift;
    el.h *= 1 - 0.21 * lift;
    if (lift > 0) {
      const tip = p(el.x - dir * w * 0.22, el.y + 0.39 * w);
      const base = p(a.x, a.y + w * 0.26),
        k = p((a.x + b.x) / 2, a.y - w * 0.48);
      trail(c, base, k, tip, 1, 2.2, transfer ? rose : honey, lift, 0.85);
      halo(c, el.x, el.y + w * 0.32, w * 0.73, w * 0.47, transfer ? rose : honey, lift * 0.57);
    }
    card(
      c,
      el,
      l.images.get(f.print),
      lift * dir * (0.11 + min(j, 4) * 0.037),
      lift * 0.49,
      q,
      transfer ? rose : pearl,
      lift * 0.16
    );
  }
  c.save();
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = '#000';
  for (const el of Object.values(l.slots)) {
    if (!el.w) continue;
    rounded(c, el.x, el.y, el.w - 3, el.h - 3, w * 0.059, el.frame);
    c.fill();
  }
  c.restore();
  if (shutter) rim(c, m, rose, shutter * 0.81, 1);
  for (const b of lit) {
    const dir = Math.sign(b.x - m.x),
      dt = t - (dir ? 93 : 0);
    const a = time(dt, 541, 731, 1015, 1275);
    const v = out(u(dt, 554, 878));
    rim(c, b, '#ffe680', a, -dir || 1);
    glint(c, b, u(dt, 577, 929), honey, 0.41);
    const x = b.x,
      y = b.y - b.h * 0.49 - w * (0.26 * v - 0.07 * smooth(dt, 895, 1222));
    halo(c, x, y, w * 0.66, w * 0.35, '#ff9e16', 0.84 * a);
    heart(c, x - 0.085 * w, y, max(10, w * 0.123) * (0.75 + 0.38 * v), '#ffd036', a);
    sign(c, x + w * 0.14, y + 1, max(13, w * 0.16), '+1', '#fffceb', a);
    gloss(c, x - 0.19 * w, y - w * 0.085, w * 0.111, pearl, a, 1.28);
    gloss(c, b.x - 0.34 * w * (dir || 1), b.y + 0.53 * w, w * 0.18, pearl, power, 1.57, 0.14);
  }
  if (transfer) {
    for (const o of cue.off) {
      const b = l.slots[o.slot];
      const v = smooth(t, 20, 525);
      // Light contracts to the sleeves once the third supporting card has
      // actually left. If the modifier still exists this branch never runs.
      const strength = time(t, 0, 67, 149, 512);
      const dir = Math.sign(b.x - m.x);
      const end = p(b.x, b.y + w * 0.49);
      const lamp = p(b.x + dir * 0.54 * w, b.y - w * 1.87);
      beam(c, lamp, end, w * 0.036, w * (0.58 - 0.47 * v), '#ffce6d', strength * 0.81, true);
      halo(c, end.x, end.y, w * (1.17 - 0.88 * v), w * 0.27, honey, 0.61 * strength);
      halo(c, end.x, end.y, w * (0.84 - 0.54 * v), w * 0.034, pearl, 0.73 * strength);
      rim(c, b, honey, strength * 0.91);
      for (let k = 0; k < 6; k++) {
        const x = b.x + (rng(k) * 1.1 - 0.55) * w * (1 - v);
        const y = b.y - b.h * 0.45 + v * w * 0.9;
        dot(c, x, y, 1.4 * (1 - v), pearl, 0.88 * (1 - v));
      }
    }
    rim(c, l.slots[cue.flights[0].to], rose, time(t, 308, 523, 560, 790), -1);
  }
}
