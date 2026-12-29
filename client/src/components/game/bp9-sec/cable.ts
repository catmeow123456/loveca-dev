import type { Bp9Cue } from '@/lib/bp9Sec';
import {
  box,
  card,
  clamp,
  cos,
  dot,
  glint,
  gloss,
  halo,
  local,
  max,
  min,
  mix,
  p,
  PI,
  quad,
  rim,
  rounded,
  sin,
  smooth,
  stroke,
  time,
  trail,
  u,
  vignette,
  withAlpha,
  type Box,
  type C,
  type StageLayout,
} from './drawing';

const mint = '#5fffd8',
  sun = '#ffd15f';

export function blade(c: C, x: number, y: number, r: number, angle: number) {
  local(c, x, y, angle, r / 16, r / 16, () => {
    halo(c, 0, -6, 29, 34, '#ff779c', 0.68);
    rounded(c, 0, -4, 13, 31, 6);
    const glow = c.createLinearGradient(-6, 0, 6, 0);
    glow.addColorStop(0, '#bd185b');
    glow.addColorStop(0.38, '#ff9ec3');
    glow.addColorStop(1, '#ff3583');
    c.fillStyle = glow;
    c.fill();
    stroke(c, '#fffcee', 2);
    rounded(c, 0, 13, 12, 16, 3);
    c.fillStyle = '#5dbfee';
    c.fill();
    stroke(c, '#fff9e0', 2);
    rounded(c, 0, 6, 15, 5, 2);
    c.fillStyle = '#ebfbff';
    c.fill();
    gloss(c, -1, -9, 7, '#ffffff', 0.94, 0.82);
  });
}

function pulley(c: C, spin: number) {
  dot(c, 0, 0, 11, '#123242');
  dot(c, 0, 0, 9, '#e7f9ff');
  dot(c, 0, 0, 7, '#567482');
  for (let i = 0; i < 5; i++) {
    const a = spin + i * PI * 0.4;
    dot(c, 4.7 * cos(a), 4.7 * sin(a), 1.5, '#192433');
  }
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(10 * side, 9);
    c.lineTo(0, 17);
    stroke(c, '#382537', 5.5);
    stroke(c, sun, 3);
  }
  dot(c, 0, 0, 4, '#f9982d');
  dot(c, -1, -1, 2, '#fffcee');
  gloss(c, -7, -7, 6, '#ffe492', 0.85);
}

function palm(c: C, x: number, y: number, size: number, dir: number, t: number, a: number) {
  withAlpha(c, a, () =>
    local(c, x, y, dir * 0.19, (dir * size) / 120, size / 120, () => {
      for (const k of [-1, 0, 1])
        local(c, 0, 0, k * 0.45 + 0.07 * sin(t * 4 + k), 1 - k * 0.08, 1, () => {
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(45, -22, 108, 13);
          stroke(c, '#b7ff9e', 1.7, 0.8);
          const g = c.createLinearGradient(10, -15, 85, 24);
          g.addColorStop(0, '#116663');
          g.addColorStop(0.71, '#21b682');
          g.addColorStop(1, '#ceff72');
          for (let j = 1; j < 10; j++) {
            const v = j / 10,
              sx = v * 104,
              sy = -44 * (1 - v) * v + 13 * v * v;
            for (const side of [-1, 1]) {
              const len = (1 - v * 0.74) * side * 40;
              c.beginPath();
              c.moveTo(sx, sy);
              c.quadraticCurveTo(sx + 7, sy + len * 0.64, sx + 22, sy + len);
              c.quadraticCurveTo(sx + 13, sy + len * 0.48, sx + 7, sy + 2 * v - 1);
              c.closePath();
              c.fillStyle = g;
              c.fill();
            }
          }
        });
    })
  );
}

/** The load hangs below a tangent-following wheel. Cable tension relaxes once the load is clear. */
export function cable(
  c: C,
  cue: Extract<Bp9Cue, { kind: 'zip' | 'stack' }>,
  target: Box,
  t: number,
  l: StageLayout
) {
  const ride = cue.kind === 'stack' ? cue.ride : undefined;
  const src = cue.kind === 'zip' ? l.slots[cue.from] : l.wait;
  const dir = Math.sign(target.x - src.x) || 1;
  const w = min(target.w, target.h);
  const unit = clamp(w / 103, 0.66, 1.28);
  const open = ride ? 128 : 83,
    arrive = ride ? 639 : 519,
    stop = ride ? 898 : 793;
  const on = time(t, 0, 105, arrive + 28, stop);
  if (!on) return;
  const release = smooth(t, arrive, stop);
  const q = smooth(t, open, arrive);
  const z = sin(q * PI);
  const line = smooth(t, 0, open + 76);
  const end = ride && l.below ? l.below : target;
  const span = Math.abs(src.x - end.x);
  const hook = ride ? mix(src.h, end.h, q) * 0.5 + unit * 17 : unit * 32;
  const a = p(src.x, src.y - (ride ? src.h * 0.5 + unit * 17 : unit * 29));
  const b = p(end.x, end.y - (ride ? end.h * 0.5 + unit * 17 : unit * 30));
  const high = max(14, min(a.y, b.y) - min(w * 1.09, span * 0.17 + w * 0.41));
  const mid = p((a.x + b.x) / 2, high + unit * (24 * z + 9 * sin(t / 45) * release));
  const v = quad(a, mid, b, q);
  const scale = unit * (0.8 + 0.34 * z);
  const angle = Math.atan2((mid.y - a.y) * (1 - q) + (b.y - mid.y) * q, max(20, span * 0.5)) * dir;
  const wave = sin(2 * PI * q) * -0.26 * dir;
  const loaded = time(t, 18, 104, arrive, arrive + 127);
  vignette(c, l, v, '#032238', 0.41 * on, max(w * 3, span * 0.9));
  halo(c, v.x, v.y, w * 1.6, w * 1.33, '#00d7be', 0.42 * on);
  halo(c, src.x, src.y, w * 1.22, w * 1.19, '#92ff8f', 0.65 * loaded * (1 - q));
  rim(c, src, mint, on * (1 - q), dir);
  palm(
    c,
    src.x - dir * src.w * 0.42,
    src.y - src.h * 0.32,
    w * 0.99,
    dir,
    t / 850,
    on * (1 - q) * 0.74
  );
  withAlpha(c, on, () => {
    // Restrict the cable's draw-on and release to the path itself, including a near-vertical shot.
    c.beginPath();
    const start = 0.81 * release,
      last = mix(0.08, 1, line);
    for (let i = 0; i <= 32; i++) {
      const k = mix(start, last, i / 32);
      const m = quad(a, mid, b, k);
      c.lineTo(m.x, m.y + 7 * release * sin(PI * k) * sin(t / 23));
    }
    stroke(c, '#173644', 5 * unit);
    stroke(c, '#8eb5b7', 3 * unit);
    stroke(c, '#fff6d0', 1.15 * unit);
    const tip = quad(a, mid, b, last);
    dot(c, tip.x, tip.y, 4.5 * unit, '#103e48');
    dot(c, tip.x, tip.y, 3.25 * unit, sun);
    gloss(c, tip.x, tip.y, unit * 13, '#fffddb', 1 - q, 0.8, 0.3);
    trail(c, a, mid, b, q, 3 * unit, mint, z, 0.46);
    trail(c, a, mid, b, q, 1.4 * unit, '#fffadb', z, 0.29);
    for (let i = 0; i < 7; i++) {
      const k = clamp(q - i * 0.043);
      const pt = quad(a, mid, b, k);
      dot(
        c,
        pt.x,
        pt.y + unit * (9 + 15 * sin(i * 1.6 + q * PI)),
        unit * 2.4 * (1 - i * 0.108),
        i % 2 ? sun : mint,
        z
      );
    }
  });
  const pos = box(v.x - sin(wave) * hook, v.y + hook, mix(src.w, w, q) * (1 + z * 0.2));
  if (ride) {
    withAlpha(c, time(t, 0, 80, arrive + 58, arrive + 65), () => {
      const to = box(mix(pos.x, end.x, q ** 5), mix(pos.y, end.y, q ** 5), pos.w);
      card(c, to, l.images.get(ride.print), wave * 0.62, z * 0.9, q, mint, z * 0.18);
    });
    if (q > 0.42) {
      // Slip the arriving card under the actual face. Never draw a second host on top.
      c.save();
      c.globalCompositeOperation = 'destination-out';
      rounded(c, target.x, target.y, target.w, target.h, w * 0.067, target.frame);
      c.fillStyle = '#000';
      c.fill();
      c.restore();
    }
  } else withAlpha(c, loaded, () => blade(c, pos.x, pos.y, unit * (15 + z * 4), wave - 0.31));
  withAlpha(c, loaded, () =>
    local(c, v.x, v.y, angle * 0.42, scale, scale, () => pulley(c, (dir * span * q) / 10))
  );
  const hit = time(t, arrive - 72, arrive + 12, arrive + 46, stop);
  rim(c, target, sun, hit, -dir);
  glint(c, target, u(t, arrive - 49, stop), mint, hit * 0.55);
  gloss(c, v.x, v.y, unit * 28, '#fff264', hit, 1.4);
}
