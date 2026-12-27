import {
  type C,
  type Box,
  type P,
  p,
  box,
  inter,
  lerp,
  tau,
  sin,
  cos,
  clamp,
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
  withAlpha,
  motes,
  beam,
  rgba,
} from '../../bp9-sec/drawing';
import { sunPetal } from './lens';
import { openPortrait, shield, spill } from './openLens';
import { entranceTimeline } from '@/lib/cardEntranceTimeline';

const pearl = '#fff4cc',
  rose = '#ffab9c',
  pink = '#f56b9f';
function optics(c: C, m: P, d: number, t: number, amt: number) {
  if (amt < 0.002) return;
  const k = u(t, 0, 1900);
  withAlpha(c, amt, () => {
    // A virtual light just out of frame, above the presenter's open hand.
    const origin = p(m.x - d * 0.49, min(-28, m.y - d * 0.72));
    halo(c, m.x, m.y, d * 1.28, d * 0.87, '#0c1a38', 0.97);
    halo(c, m.x, m.y - d * 0.19, d * 0.86, d * 0.73, '#294b75', 0.94);
    halo(c, origin.x, origin.y, d * 0.85, d * 0.96, '#84e4ff', 0.72);
    halo(c, m.x + d * 0.34, m.y + d * 0.21, d * 0.55, d * 0.64, '#b33a65', 0.73);
    halo(c, m.x - d * 0.31, m.y + d * 0.33, d * 0.57, d * 0.59, '#fe9261', 0.56);
    const intensity = 1 - 0.6 * smooth(t, 1000, 1700);
    for (let i = 0; i < 8; i++) {
      const e = 0.22 + rng(2 + i) * 0.34;
      const a = p(origin.x + (0.041 * i + 0.16 * rng(i + 5)) * d, origin.y);
      const b = p(a.x + d * (0.25 + e + k * 0.035), m.y + d * (0.31 + e * 0.36));
      beam(
        c,
        a,
        b,
        d * 0.006,
        d * (i % 2 ? 0.078 : 0.125),
        '#fff8d6',
        intensity * (i % 2 ? 0.16 : 0.091)
      );
    }
    // Grouped out-of-focus light with polygonal lens highlights, not a solid ring.
    for (let i = 0; i < 51; i++) {
      const r = rng(i + 5);
      const q = rng(i + 78);
      const side = i % 2 ? -1 : 1;
      const depth = r * r;
      const x = m.x + side * (d * (0.15 + q * 0.53) + k * d * 0.016 * (q - 0.5));
      const y = m.y + d * (-0.49 + 0.93 * rng(i + 912) - k * 0.062 * depth);
      const size = d * (0.0023 + depth * 0.026) * (1.2 - 0.33 * smooth(t, 80, 410));
      const col = i % 5 === 1 ? '#ffc1d5' : i % 5 === 2 ? '#98e5ff' : '#fff3b0';
      const alpha = (0.14 + 0.26 * q) * (0.76 + 0.24 * sin(k * 7 + r * 20));
      halo(c, x, y, size * 2.1, size * 2.1, col, alpha);
      if (size > 3) {
        c.beginPath();
        for (let j = 0; j < 8; j++) {
          const a = (tau * j) / 8 + 0.2;
          c.lineTo(x + size * cos(a), y + size * sin(a));
        }
        c.closePath();
        c.fillStyle = rgba(col, alpha * 0.31);
        c.fill();
        stroke(c, col, min(1, size / 12), alpha * 0.48);
      }
    }
    motes(c, p(m.x, m.y + d * 0.055), 1.31 * d, d * 0.9, 90, k, '#ffecc3', 0.84, 16, -52);
    // Reflected elements of the virtual lens share one optical axis.
    const sun = p(m.x - d * (0.4 - 0.055 * k), m.y - d * (0.36 - 0.024 * k));
    halo(c, sun.x, sun.y, 0.24 * d, 0.23 * d, pearl, 0.87);
    halo(c, sun.x, sun.y, d * 0.31, d * 0.007, pearl, 0.91, -0.098);
    gloss(c, sun.x, sun.y, d * 0.041, pearl, 0.28, 1.16, -0.13);
    for (let j = 0; j < 4; j++) {
      const a = lerp(sun, m, [0.38, 0.51, 1.56, 1.86][j]);
      halo(c, a.x, a.y, d * 0.076, d * 0.075, j % 2 ? pink : '#9effec', 0.21);
    }
  });
}
function title(c: C, x: number, y: number, h: number, a: number, name: string) {
  const size = clamp(h * 0.075, 26, 43),
    space = size * 1.21;
  withAlpha(c, a, () => {
    halo(c, x, y, size * 5.7, size * 1.4, '#160a28', 0.91);
    halo(c, x, y + size * 0.75, 5.6 * size, size * 0.43, '#ff9c82', 0.53);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font =
      '800 ' + size + 'px "Songti SC","Songti TC","Noto Serif CJK SC","STSong","PingFang SC",serif';
    const g = c.createLinearGradient(x, y - size * 0.5, x, y + size * 0.51);
    g.addColorStop(0, '#fffceb');
    g.addColorStop(0.5, '#fffefa');
    g.addColorStop(1, '#ffdd9b');
    c.fillStyle = g;
    c.shadowColor = '#4b1027';
    c.shadowBlur = 6;
    c.shadowOffsetY = 2;
    [...name].forEach((letter, i) => {
      c.fillText(letter, x + (i - 1.5) * (space + size * 0.24 * (1 - a)), y);
    });
    c.shadowBlur = 0;
    c.shadowOffsetY = 0;
    for (const dir of [-1, 1]) {
      const x0 = x + dir * size * 2.7;
      const gl = c.createLinearGradient(x0, y, x0 + dir * size * 1.37, y);
      gl.addColorStop(0, pearl);
      gl.addColorStop(1, rgba(rose, 0));
      c.beginPath();
      c.moveTo(x0, y);
      c.lineTo(x0 + dir * size * 1.37, y);
      stroke(c, gl, 1.1, 0.78);
      gloss(c, x0, y, size * 0.16, pearl, 0.94, 0.78, 0.08);
    }
  });
}

export interface Viewfinder {
  w: number;
  h: number;
  light: boolean;
  receivers: Box[];
}

/** Only the upper part of the physical print is visible above the shutter.
 * The portrait uses the complementary clip, including at the eyes. */
export function paintViewfinder(
  c: C,
  portrait: HTMLImageElement,
  name: string,
  t: number,
  l: Viewfinder,
  origin: Box | null
) {
  // Keep the upper ribbon below the fixed game toolbar, even on a short landscape board.
  const size = min(l.h * 0.82, max(1, l.h - 60) * 0.88, l.w * 1.088, 745);
  const m = p(l.w * 0.5, max(l.h * 0.477, 58 + size * 0.51));
  const full = box(m.x, m.y, size * 0.796, size * 1.028);
  const start = box(m.x, m.y, min(l.w * 0.52, size * 0.466));
  const appear = out(u(t, 12, 402));
  const fade = time(t, 0, 306, 1700, 2240);
  const lens = time(t, 0, 354, 1510, 1930);
  const accent = time(t, 1470, 1670, 1689, 1830);
  const shutter = origin ? smooth(t, 1570, entranceTimeline.landingAt - 16) : 0;
  const border = inter(
    box(m.x, m.y, full.w * (1.105 - 0.105 * appear), full.h * (1.094 - 0.094 * appear)),
    origin ?? start,
    smooth(t, 1360, entranceTimeline.landingAt)
  );
  if (fade > 0) {
    c.fillStyle = rgba('#090e24', fade * 0.7);
    c.fillRect(0, 0, l.w, l.h);
    halo(c, m.x, m.y, l.w * 0.66, max(size * 0.81, l.h * 0.64), '#321833', fade * 0.73);
    shield(c, m, size, t);
    optics(c, m, size, t, lens);
    spill(c, m, size, t, l);
  }
  if (t < entranceTimeline.landingAt && shutter < 1) {
    c.save();
    if (!origin) c.globalAlpha *= 1 - smooth(t, 1430, entranceTimeline.landingAt);
    openPortrait(c, portrait, m, size, border, t, shutter);
    c.restore();
  }
  if (t < 1832) {
    for (let i = 0; i < 11; i++) {
      const r = rng(132 + i),
        k = t / 1860,
        v = rng(i * 3 + 73);
      const x = m.x + (i % 2 ? -1 : 1) * size * (0.312 + 0.38 * v + 0.051 * sin(k * 3 + i));
      const y = m.y + size * (rng(i + 45) * 1.38 - 0.53 - k * (0.24 + r * 0.31));
      const len = size * (0.012 + 0.023 * r);
      if (i % 4 === 0) halo(c, x, y, len * 1.9, len * 0.76, pearl, 0.56 * lens, 3 * k + i);
      else sunPetal(c, x, y, len, i + k * 3, 0.73 * cos(i + 4 * k), lens * (0.4 + 0.55 * r));
    }
    title(c, m.x, m.y + 0.411 * size, size, time(t, 310, 605, 1195, 1430), name);
  }

  if (shutter > 0 && shutter < 1) {
    const line = border.y + border.h * (shutter - 0.5);
    halo(c, border.x, line, border.w * 0.88, border.h * 0.23, '#ffeca2', 0.94 * accent);
    halo(c, border.x, line, border.w * 1.18, border.h * 0.064, '#fffefe', 0.98 * accent);
    gloss(c, border.x + border.w * (shutter - 0.5), line, 30, pearl, accent, 3.4, 0.02);
  }
  return { border, shutter };
}
