import { flightFrame } from '@/lib/memberFlight';
import {
  type C,
  type StageLayout as Layout,
  p,
  box,
  inter,
  quad,
  PI,
  sin,
  cos,
  smooth,
  out,
  mix,
  time,
  u,
  min,
  rng,
  halo,
  gloss,
  stroke,
  withAlpha,
  local,
  card,
  rim,
  glint,
  motes,
  trail,
  heart,
  vignette,
  spectrum,
  rgba,
  rounded,
} from './drawing';
import type { Bp9Cue as Cue } from '@/lib/bp9Sec';
const violet = '#b399ff',
  leak = '#ead4ff';
let featherShape: Path2D | undefined;
function feather(
  c: C,
  x: number,
  y: number,
  length: number,
  rad: number,
  alpha: number,
  lit = false,
  flip = 1
) {
  if (length <= 1 || alpha <= 0.01) return;
  const plume = (featherShape ??= new Path2D(
    'M-3 1Q2-8 11-9Q16-10 23-9L18-7Q32-9 46 0Q34-1 29 3L20 5L23 3Q17 4 14 6Q3 8-3 1Z'
  ));
  withAlpha(c, alpha, () =>
    local(c, x, y, rad, length / 48, (flip * length) / 48, () => {
      c.translate(-19, 0);
      const g = c.createLinearGradient(-1, 5, 14, -10);
      g.addColorStop(0, lit ? '#774abf' : '#0a0b21');
      g.addColorStop(0.47, '#292246');
      g.addColorStop(0.53, lit ? '#cbbcff' : '#564080');
      g.addColorStop(1, lit ? '#fbebff' : '#211634');
      c.fillStyle = g;
      c.fill(plume);
      c.strokeStyle = lit ? '#fffaff' : '#af92eb';
      c.lineWidth = 0.62;
      c.stroke(plume);
      c.beginPath();
      c.moveTo(-9, 3);
      c.bezierCurveTo(10, -5, 19, -5, 44, -0.3);
      stroke(c, lit ? '#fffce4' : '#b994ee', 0.83, 0.92);
      for (let j = 0; j < 4; j++) {
        c.beginPath();
        c.moveTo(5 + j * 4, -1.1 - j * 0.4);
        c.lineTo(8 + j * 5, 4 - j * 0.4);
        stroke(c, '#d2b4ff', 0.43, 0.65);
      }
    })
  );
}
// One continuous wing with primaries rooted in a curved leading edge. It opens
// across the table plane. The tips lag, catch the light, then fold underneath.
function wing(
  c: C,
  x: number,
  y: number,
  size: number,
  open: number,
  alpha: number,
  dir: number,
  swivel: number
) {
  const k = size / 100;
  withAlpha(c, alpha, () =>
    local(c, x, y, swivel, dir * k, k, () => {
      const lift = open * open;
      c.scale(0.32 + 0.68 * open, 0.45 + 0.55 * open);
      c.rotate(0.45 * (1 - open));
      const wingPath = new Path2D(
        'M-5 19C21-16 31-29 54-34Q93-41 132-85Q128-54 94-34Q114-41 127-51Q119-23 81-16Q100-16 109-22Q99 2 64-1Q79 9 90 6Q75 21 49 12Q60 24 67 24Q56 30 36 23Q19 13 12 37Z'
      );
      c.save();
      c.shadowBlur = 9 * k;
      c.shadowOffsetY = 5 * k;
      c.shadowColor = '#100628';
      c.fillStyle = '#120e28';
      c.fill(wingPath);
      c.restore();
      const g = c.createLinearGradient(76, -60, 38, 16);
      g.addColorStop(0, '#13112f');
      g.addColorStop(0.43, '#281e4a');
      g.addColorStop(1, '#0e0e26');
      c.fillStyle = g;
      c.fill(wingPath);
      c.lineWidth = 1.15;
      c.strokeStyle = rgba('#be98ff', 0.54 + 0.4 * lift);
      c.stroke(wingPath);
      c.save();
      c.clip(wingPath);
      const stops = [
        [126, -79],
        [125, -50],
        [109, -20],
        [85, 7],
        [65, 25],
      ];
      for (let i = 0; i < stops.length; i++) {
        const [tx, ty] = stops[i];
        const a = 15 + i * 2,
          b = 7 + i * 1.2;
        c.beginPath();
        c.moveTo(a, b);
        c.quadraticCurveTo(55 + i * 3, ty * 0.18 + 7, tx, ty);
        c.quadraticCurveTo(53 + i * 3, ty * 0.5 - 25, 22, -1);
        c.fillStyle = rgba('#100b24', 0.83);
        c.fill();
        c.beginPath();
        c.moveTo(tx, ty);
        c.quadraticCurveTo(72, ty * 0.27 - 3, a, b);
        stroke(c, '#7762bd', 1, 0.51);
      }
      halo(c, 47, 1, 51, 55, '#8466c9', 0.33);
      c.restore();
      c.beginPath();
      c.moveTo(4, 5);
      c.bezierCurveTo(44, -52, 74, -16, 132, -85);
      stroke(c, spectrum(c, 82, -56, 72), 1.7, 0.9);
      for (let j = 0; j < 3; j++) {
        const q = 1 - open;
        c.beginPath();
        c.moveTo(54 - j * 6, 1 - j * 7);
        c.quadraticCurveTo(78, -3 - j * 6, 105 + j * 7, -24 - j * 14 - 15 * q);
        stroke(c, leak, 0.7, 0.54 - j * 0.12);
      }
      halo(c, 93, -51, 43, 6, '#b6a3ff', 0.54, -0.62);
    })
  );
}
export function swap(c: C, cue: Extract<Cue, { kind: 'swap' }>, t: number, l: Layout) {
  const f = cue.flights[0],
    start = l.slots[f.from],
    target = l.slots[f.to];
  if (!start.w || !target.w) return;
  const w = start.w,
    sign = Math.sign(target.x - start.x) || 1,
    face = l.side === 'self' ? 1 : -1;
  const move = smooth(t, 56, 510),
    body = inter(start, target, move),
    arc = sin(PI * move);
  const shadeT = smooth(t, 12, 464),
    s = inter(start, target, shadeT),
    amp = time(t, 0, 127, 466, 678);
  const open = time(t, 16, 292, 426, 619);
  const drift = -arc * w * 0.475 * face;
  const centre = p(s.x, s.y + drift + face * 0.085 * w);
  vignette(c, l, centre, '#070329', 0.245 * amp, 3.35 * w);
  halo(c, centre.x, centre.y, 2.3 * w, 1.13 * w, '#130831', amp * 0.95);
  halo(c, centre.x, centre.y, w * 1.86, w * 0.78, violet, amp * 0.59);
  halo(c, centre.x, centre.y, w * 1.48, w * 0.34, '#e1ceff', amp * 0.4);
  const size = min(w * 1.19, (l.w * 0.465) / 1.35);
  for (const k of [-1, 1])
    wing(c, centre.x, centre.y, size, open, amp, k, 0.09 * sign * arc + (face < 0 ? PI : 0));
  // Several dislodged feathers follow the initial sweep in two depths.
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? -1 : 1,
      v = u(t, 54 + i * 23, 583 + i * 13),
      q = rng(i + 11);
    const x =
      start.x +
      mix(0.16, 0.95, q) * (target.x - start.x) * v -
      w * sign * (0.15 + 0.85 * v) * rng(i + 20);
    const y = start.y + (side * (0.42 + 0.63 * q) * sin(2.23 * v) - v * 0.38) * w * face;
    feather(
      c,
      x,
      y,
      (0.13 + q * 0.18) * w,
      PI * 0.75 * side + v * 2.35 + q,
      Math.pow(sin(PI * v), 0.8) * 0.92,
      i % 3 === 0
    );
  }
  const b = cue.flights[1];
  if (b) {
    const progress = smooth(t, 34, 494);
    const dest = l.slots[b.to];
    const el = inter(l.slots[b.from], dest, progress);
    el.frame = flightFrame(dest.frame, progress, b.resting, dest.h / dest.w);
    el.y += face * 0.195 * w * arc;
    const scale = 1 - 0.08 * arc;
    el.w *= scale;
    el.h *= scale;
    card(
      c,
      el,
      l.images.get(b.print),
      (b.resting ? PI / 2 : 0) + 0.065 * arc * sign * face,
      0.36 * arc,
      0,
      '#dad2ff',
      0.1 * arc
    );
  }
  body.y += drift;
  const z = 1 + 0.165 * arc + 0.052 * sin(PI * u(t, 475, 558)) - 0.032 * sin(PI * u(t, 557, 642));
  const slab = box(body.x, body.y, body.w * z, body.h * z);
  body.frame = slab.frame = flightFrame(target.frame, move, f.resting, target.h / target.w);
  const angle = (f.resting ? PI / 2 : 0) - 0.097 * arc * sign * face;
  if (t <= 668)
    card(c, slab, l.images.get(f.print), angle, arc, u(t, 224, 600), leak, arc * 0.25 * sign);
  else card(c, body, l.images.get(f.print), f.resting ? PI / 2 : 0);
  const flick = time(t, 380, 534, 546, 710);
  if (slab.frame) {
    local(c, slab.x, slab.y, angle, 1, 1, () =>
      rim(c, { ...slab, x: 0, y: 0 }, '#d8bfff', 0.72 * flick, sign)
    );
  } else
    rim(c, f.resting ? box(slab.x, slab.y, slab.h, slab.w) : slab, '#d8bfff', 0.72 * flick, sign);
  halo(c, target.x, target.y + w * 0.64, w * 1.18, 16, '#b693ff', flick * 0.78);
  motes(c, target, w * 1.85, w * 1.35, 25, u(t, 267, 708), leak, flick, -14 * sign, 28);
  gloss(c, target.x + w * 0.39 * sign, target.y - w * 0.61, 17, leak, flick, 1.55, 0.23);
}
export function grant(c: C, cue: Extract<Cue, { kind: 'grant' }>, t: number, l: Layout) {
  const mobile = l.w < 820;
  const hits = cue.ids.map((k) => l.cheer[k]).filter(Boolean);
  if (!hits.length) return;
  const src = l.slots[cue.slot],
    base = hits[0];
  const anchor =
    mobile || !src.w || (src.x < 410 && Math.abs(src.y - base.y) < 90)
      ? p(min(l.w - 27, base.x + 255), base.y + 112)
      : p(src.x, src.y - src.h * 0.18);

  const amt = time(t, 0, 130, 493, 851);
  if (!mobile && src.w) {
    rim(c, src, violet, time(t, 0, 86, 174, 435), -1);
    halo(c, anchor.x - 38, anchor.y + 16, 98, 65, '#a886ff', 0.45 * amt);
  }
  hits.forEach((b, i) => {
    const a = t - i * 57;
    const q = smooth(a, 18, 459);
    const aimed = p(b.x - b.w * 0.27, b.y - b.h * 0.23);
    const control = mobile
      ? p(b.x - 28, b.y + 127)
      : p(mix(anchor.x, b.x, 0.57) - 64, min(anchor.y, b.y + 90) - 118 - i * 58);
    const f = quad(anchor, control, aimed, q),
      v = quad(anchor, control, aimed, q + 0.007);
    const hit = time(a, 342, 462, 621, 852);
    const hold = time(a, 407, 481, 713, 840);
    const angle = Math.atan2(v.y - f.y, v.x - f.x) + sin(q * PI) * 0.5;
    const length = 31 + sin(q * PI) * 18;
    const body = time(a, 0, 126, 414, 481);
    halo(c, b.x, b.y, 75, 83, '#15082b', 0.52 * hit);
    trail(c, anchor, control, aimed, q + u(a, 459, 630) * 0.4, 2.3, '#8b64fc', body, 0.41);
    trail(c, anchor, control, aimed, q + u(a, 459, 630) * 0.4, 1.1, '#ffe1ff', body, 0.28);
    halo(c, f.x, f.y, 38, 25, '#d99cff', body * 0.57, angle);
    feather(c, f.x, f.y, length, angle, body, true, i % 2 ? 1 : -1);
    if (hit > 0) {
      withAlpha(c, hit, () => {
        rounded(c, b.x, b.y, b.w + 3, b.h + 3, 7);
        c.shadowBlur = 10;
        c.shadowColor = '#b98bff';
        stroke(c, spectrum(c, b.x, b.y, b.w * 0.59), 2.45);
      });
      glint(c, b, u(a, 352, 731), '#99ccff', 0.48);
      const spread = out(u(a, 412, 765));
      for (let j = 0; j < 11; j++) {
        const k = j * 2.4,
          rad = spread * (15 + rng(j) * 23);
        const col = ['#7ff9fc', '#ffd665', '#f6a6f9'][j % 3];
        gloss(
          c,
          aimed.x + cos(k) * rad,
          aimed.y + sin(k) * rad,
          2 + rng(j + 80) * 2.3,
          col,
          sin(spread * PI) * hit,
          0.78,
          k
        );
      }
      const sink = smooth(a, 636, 840);
      heart(
        c,
        mix(aimed.x, b.x - 5, sink),
        mix(aimed.y, b.y + b.h * 0.58, sink),
        mix(15, 6, sink),
        violet,
        hold,
        true
      );
      gloss(c, aimed.x - 5, aimed.y - 5, 18, '#fff7dc', time(a, 319, 427, 441, 559), 1.16, 0.47);
    }
  });
}
