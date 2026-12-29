import {
  arc,
  beam,
  clamp,
  dot,
  ease,
  fade,
  filament,
  glint,
  light,
  mix,
  point,
  pulse,
  rand,
  shaft,
  sparks,
  stroke,
  tau,
} from './paint';
import { type Stage, foldedMembers, reflect, rim, wash } from './stage';

const lilac = '#bd89ff';
/** The light may cross the centreline. Only the unique recipient gets the focus. */
export function spotlight(s: Stage, t: number, scored: boolean) {
  const {
    c,
    w,
    h,
    u,
    song,
    targets: [receiver],
    focusVisible,
    mobile,
  } = s;
  const focus = focusVisible ? receiver : point(receiver.x, Math.max(35, receiver.y));
  const upper = focus.y < h * 0.5;
  const dir = focus.x < w * 0.5 ? -1 : 1;
  const pointAt = (v: number) => arc(song, focus, v, upper ? u * 0.34 : -u * 0.34);
  const pick = ease(t, 0.065, 0.57);
  const a = pointAt(pick);
  const hot = point(a.x + dir * u * 0.84 * Math.sin(tau * pick) * (1 - pick), a.y);
  const hold = fade(t, 0.32, 0.55, 0.78, 0.99);
  const inside = point(hot.x, hot.y + (upper ? 1 : -1) * receiver.h * 0.43 * pick);
  wash(s, '#0b0822', 0.8);
  light(c, song, u * 0.53, u * 0.53, '#fe4294', 0.8 * (1 - pick));
  const start = point(w * (upper ? 0.15 : 0.85), upper ? h * 1.14 : -h * 0.14);
  const x2 = w - start.x;
  for (const [i, col] of ['#f97fc2', lilac, '#fff0cc'].entries()) {
    const g = i ? point(x2, start.y) : start;
    const v = i === 2 ? point(mix(g.x, start.x, 0.5), g.y) : g;
    const p = point(hot.x + Math.sin(t * 9 + i) * u * 0.11 * (1 - hold), hot.y);
    const width = u * (i === 2 ? 0.094 : 0.31);
    const b = point(p.x + (p.x - v.x) * 0.32, p.y + (p.y - v.y) * 0.32);
    shaft(c, v, b, width * 2.1, col, 0.84);
    shaft(c, v, b, width * 3.7, col, 0.28);
    beam(c, v, b, 1, width * 0.86, col, 0.22);
    const dx = hot.x - v.x,
      dy = hot.y - v.y;
    light(
      c,
      point(mix(v.x, p.x, 0.66), mix(v.y, p.y, 0.66)),
      u * 1.76,
      width,
      col,
      0.29,
      Math.atan2(dy, dx)
    );
  }
  const peak = pulse(t, 0.59, 0.076);
  const r = mobile ? u * 0.68 : u * 0.57;
  light(c, hot, r * 1.28, r * 1.28, lilac, 0.88);
  light(c, inside, r * 1.56, r * 0.35, '#ffce9f', 0.49 + peak * 0.49);
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.ellipse(inside.x, inside.y, r * (0.64 + i * 0.13), r * (0.105 + i * 0.026), 0, 0, tau);
    stroke(c, i === 0 ? '#fff4cc' : '#ffbfd0', 1.3 - i * 0.24, hold * (0.65 - i * 0.21));
  }
  for (let i = 0; i < 50; i++) {
    const v = (rand(i) + 0.146 * t) % 1;
    const p = point(mix(hot.x, start.x, v) + r * (rand(i + 27) - 0.5), mix(hot.y, start.y, v));
    dot(c, p.x, p.y, rand(i + 100) * 1.7 + 0.4, '#fff5f0', clamp(Math.sin(t * 8 + i)) * 0.71);
  }
  reflect(s, hot, lilac, 1.39, '#ff9fc2');
  foldedMembers(s, t, lilac);
  filament(c, pointAt, pick, 0.6, '#ffe0ef', 1.7, 1 - ease(t, 0.48, 0.65));
  if (focusVisible) {
    rim(c, receiver, '#ffd3a7', hold, ease(t, 0.36, 0.64));
    const head = point(receiver.x, receiver.y - receiver.h * 0.51);
    const width = Math.min(u * 0.198, receiver.w * 0.42);
    // Refracted peaks pick out the highest HEART value, even when the player missed LIVE.
    for (let i = -2; i <= 2; i++) {
      const y = (0.53 - 0.14 * Math.abs(i)) * hold;
      const p = point(head.x + i * width * 0.39, head.y - y * width);
      c.beginPath();
      c.moveTo(p.x - width * 0.15, head.y);
      c.lineTo(p.x, p.y);
      c.lineTo(p.x + width * 0.15, head.y);
      stroke(c, '#ffe3ab', 1.8, hold);
      glint(c, p, width * (0.21 + 0.15 * peak), '#fff1b5', hold);
    }
    if (scored) sparks(c, head, (t - 0.57) / 0.34, r, '#fff0cd');
  } else glint(c, focus, 32, lilac, hold);
}
