import type { Bp9Cue } from '@/lib/bp9Sec';
import type { HasuCue } from '@/lib/hasuDiner';
import { tray, steam } from '../card-entrance/diner/counter';
import { blade, cable } from './cable';
import {
  clamp,
  dot,
  glint,
  gloss,
  halo,
  heart,
  local,
  max,
  min,
  mix,
  out,
  p,
  PI,
  quad,
  rim,
  rng,
  sin,
  smooth,
  time,
  trail,
  u,
  vignette,
  withAlpha,
  type Box,
  type C,
  type StageLayout,
} from './drawing';

// Independent alpha rows, bottom to top. The cut surface of each layer sits behind the next one.
const ingredients = [
  { top: 1244, bottom: 1528, y: 0.058, seat: 144, angle: -0.08 },
  { top: 916, bottom: 1240, y: -0.066, seat: 232, angle: 0.14 },
  { top: 654, bottom: 914, y: -0.195, seat: 316, angle: -0.18 },
  { top: 375, bottom: 653, y: -0.304, seat: 393, angle: 0.11 },
  { top: 5, bottom: 370, y: -0.452, seat: 516, angle: -0.24 },
];
function meal(c: C, art: HTMLImageElement, t: number, layers: number, w: number) {
  const press = sin(PI * u(t, 501, 646));
  const rebound = sin(PI * u(t, 646, 745));
  const load = 1 - 0.088 * press + 0.032 * rebound;
  local(c, 0, 0, 0, 1 + 0.044 * press, load, () => {
    const h = w / 660;
    for (const [i, part] of ingredients.slice(0, layers).entries()) {
      const f = u(t, part.seat - 170, part.seat);
      if (!f) continue;
      const squash = sin(PI * u(t, part.seat, part.seat + 87));
      const y = (part.y - (1 - f * f) * (0.42 + 0.113 * i)) * w;
      const dx = (1 - f) * (i % 2 ? -1 : 1) * w * 0.13;
      const a = part.angle * (1 - f);
      const h0 = (part.bottom - part.top) * h * 0.95;
      withAlpha(c, smooth(f, 0, 0.49), () => {
        halo(c, dx, part.y * w, w * 0.51, w * 0.068, '#472016', 0.76 * f);
        local(c, dx, y, a, 1 + 0.052 * squash, 1 - 0.108 * squash, () => {
          c.drawImage(
            art,
            0,
            (part.top * art.naturalHeight) / 1536,
            art.naturalWidth,
            ((part.bottom - part.top) * art.naturalHeight) / 1536,
            -504 * h,
            -h0,
            1024 * h,
            h0
          );
        });
        if (i === 4)
          gloss(
            c,
            -0.233 * w,
            y - h0 * 0.72,
            0.12 * w,
            '#fff2cc',
            time(t, 550, 655, 679, 833),
            1.35,
            -0.2
          );
      });
    }
  });
}

function reward(c: C, t: number, x: number, y: number, w: number, host: Box) {
  const colors = ['#f12b86', '#40cd6b', '#18affa', '#ffb6dd'];
  for (let i = 0; i < 4; i++) {
    const phase = u(t, 720 + i * 35, 1080 + i * 35);
    const s = smooth(phase, 0.32, 1);
    if (phase <= 0 || s >= 1) continue;
    const dx = (i - 1.5) * w * 0.3;
    const a = p(x + dx, y - Math.abs(i - 1.5) * -0.12 * w);
    const ctl = p(x + dx * 1.7, (a.y + host.y) * 0.5 - w * 0.33);
    const b = p(host.x + host.w * (i - 1.5) * 0.105, host.y + host.h * 0.08);
    const v = quad(a, ctl, b, s);
    const r = clamp(w * 0.14, 13, 26) * (0.76 + 0.24 * sin(phase * PI));
    const a0 = time(phase, 0, 0.24, 0.8, 1);
    trail(c, a, ctl, b, s, r * 0.33, colors[i], a0 * 0.8);
    withAlpha(c, a0, () =>
      local(c, v.x, v.y, 0, 1, 1, () => {
        const rise = (1 - out(u(phase, 0, 0.33))) * w * 0.28;
        if (i === 3) blade(c, 0, rise, r * 0.75, -0.31);
        else heart(c, 0, rise, r, colors[i], 1);
      })
    );
  }
}

export function paintHasu(c: C, cue: Extract<Bp9Cue, HasuCue>, elapsed: number, l: StageLayout) {
  const host = l.slots[cue.slot],
    unit = min(host.w, host.h);
  if (cue.kind === 'zip') return cable(c, cue, host, elapsed, l);
  if (cue.kind === 'unstack') {
    const fade = 1 - smooth(elapsed, 0, 400);
    halo(c, host.x, host.y + host.h * 0.33, unit * 0.83, unit * 0.67, '#ef7736', 0.49 * fade);
    rim(c, host, '#ffd597', fade * 0.78);
    return;
  }
  if (cue.ride) cable(c, cue, host, elapsed, l);
  const full = cue.tier === 3;
  const t = elapsed - (cue.ride ? (full ? 470 : 200) : 0);
  if (t < 0) return;
  if (cue.clasp) {
    const k = u(t, cue.ride ? 202 : 70, cue.ride ? 536 : 455);
    const a = sin(PI * k);
    const x = host.x + host.w * (cue.tier ? 0.19 : 0.4),
      y = host.y + host.h * 0.105;
    rim(c, host, '#7bfad4', a);
    gloss(c, x, y, unit * 0.28, '#89ffcc', a, 1.16);
    if (full) withAlpha(c, a, () => blade(c, x, y - unit * 0.28 * a, unit * 0.17, -0.33));
  }
  if (!cue.tier) return;
  const compact = l.w < 640;
  const size = full
    ? min(max(unit * 1.68, 126), l.w * 0.41, l.h * 0.245, 222)
    : min(unit * 1.12, 120);
  const w = max(54, size);
  const above = host.y > l.h * 0.52;
  const x = clamp(mix(host.x, l.w * 0.5, compact ? 0.17 : 0.11), w * 0.68, l.w - w * 0.68);
  // Keep the near edge of the tray above the top row of modifier badges.
  const y = clamp(
    above ? host.y - host.h * 0.5 - w * 0.142 - 4 : host.y + host.h * 0.56 + w * (full ? 1 : 0.64),
    w * 1.11 + 12,
    l.h - w * 0.21 - 6
  );
  const focus = time(t, 0, 170, full ? 835 : 382, full ? 1150 : 659);
  const hit = time(t, 436, 551, 597, 819);
  const light = full ? hit : time(t, 95, 219, 275, 520);
  const end = full ? 913 : 614;
  const shrink = smooth(t, full ? 761 : 387, end);
  const boxY = full ? 0.46 : cue.tier === 2 ? 0.26 : 0.12;
  vignette(c, l, p(x, y - w * boxY), '#1a0d23', focus * (full ? 0.58 : 0.23), max(l.w, l.h) * 0.61);
  halo(c, x, y - w * boxY, w * 1.39, w * 1.36, '#ff782c', 0.61 * focus);
  halo(c, x, y - w * boxY, w * 0.92, w * 0.93, '#ffdb6e', 0.87 * light);
  rim(c, host, '#ffb644', 0.84 * focus);
  if (full)
    for (let i = 0; i < 17; i++) {
      const k = u(t, 469 + rng(i + 9) * 105, 725 + rng(i + 37) * 228);
      const a = sin(PI * k);
      if (!a) continue;
      const posX = x + (i % 2 ? 1 : -1) * w * (0.24 + rng(i + 13) * 0.82) * out(k);
      const posY = y - w * (0.23 + rng(i + 41) * 0.68 + 0.26 * a);
      if (i % 4 === 0) gloss(c, posX, posY, w * 0.065, '#fff268', a);
      else dot(c, posX, posY, w * (0.009 + 0.01 * rng(i)), i % 2 ? '#ffe289' : '#fff9db', a);
    }
  withAlpha(c, time(t, 0, 110, end - 81, end), () => {
    const zoom = (0.62 + 0.38 * out(u(t, 0, 201))) * (1 - shrink * 0.55);
    const cy = mix(y, host.y, shrink * 0.69);
    const cx = mix(x, host.x, shrink * 0.69);
    local(c, cx, cy, 0, zoom, zoom, () => {
      steam(c, 0, 0, w, u(t, 153, 834));
      tray(c, 0, 0, w * 1.37, u(t, 115, 723));
      if (l.ingredients) meal(c, l.ingredients, t, [0, 1, 3, 5][cue.tier], w);
    });
  });
  if (full) {
    reward(c, t, x, y - w * 0.72, w, host);
    glint(c, host, u(t, 892, 1251), '#ffeabc', 0.73);
    rim(c, host, '#fff1a6', time(t, 916, 1102, 1171, 1260));
  } else glint(c, host, u(t, 286, 649), '#ffc75d', 0.44);
}
