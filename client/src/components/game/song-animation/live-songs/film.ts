import {
  dot,
  ease,
  fade,
  glint,
  light,
  mix,
  point,
  pulse,
  rand,
  stroke,
  tau,
  type Ink,
} from './paint';
import { land, reflect, wash, type Stage } from './stage';

const gold = '#ffbb5f',
  red = '#ff4958';
/** Abstract city skyline printed on the frames; the draw, if any, is private. */
function negative(c: Ink, index: number, exposure: number, hot: boolean) {
  c.save();
  c.globalAlpha *= exposure;
  c.beginPath();
  c.roundRect(0.04, 0.055, 0.92, 0.577, 0.024);
  c.clip();
  const g = c.createLinearGradient(0, 0.05, 0, 0.6);
  g.addColorStop(0, hot ? '#fff4bf' : '#421337');
  g.addColorStop(0.53, hot ? '#ffb23e' : '#ff5762');
  g.addColorStop(1, '#280f29');
  c.fillStyle = g;
  c.fillRect(0, 0, 1, 0.65);
  dot(c, 0.33 + 0.27 * Math.sin(index * 0.4), 0.26, 0.159, '#fff5ca', 0.83);
  for (let j = 0; j < 12; j++) {
    const x = j * 0.086,
      y = 0.25 + rand(15 * index + j) * 0.27;
    c.fillStyle = '#170f22';
    c.fillRect(x, y, 0.088, 0.57 - y + 0.14);
    c.fillStyle = '#ffb878';
    c.fillRect(x + 0.03, y + 0.06, 0.019, 0.02);
  }
  c.fillStyle = '#fff6d8';
  c.font = 'bold 0.16px monospace';
  c.textAlign = 'right';
  c.fillText(String(index + 1).padStart(2, '0'), 0.914, 0.594);
  c.restore();
}
export function film(s: Stage, t: number, count: number, drew: boolean) {
  const { c, w, h, u, center } = s;
  const unit = Math.min(u * 0.442, w * 0.168);
  const exact = count === 16;
  const close = ease(t, 0.4, 0.53) * (1 - ease(t, 0.534, 0.615));
  const flash = pulse(t, 0.545, 0.029);
  const set = fade(t, 0, 0.105, 0.565, 0.79);
  wash(s, '#170d20', 0.79);
  light(c, center, w * 0.71, h * 0.5, '#af162c', 0.55);
  for (let j = 0; j < 3; j++) {
    light(c, point(w / 2, h * (0.26 + 0.24 * j)), w * 0.83, u * 0.036, red, 0.27, -0.115);
  }
  reflect(s, center, red, 0.83 + flash, gold);
  c.save();
  c.translate(center.x, center.y);
  c.rotate(-0.12 + 0.048 * t);
  c.scale(unit, unit);
  c.globalAlpha = set;
  for (let row = 0; row < 4; row++) {
    c.save();
    const q = ease(t, 0.034 * row, 0.204 + 0.044 * row);
    c.translate(((1 - q) * (row % 2 ? -1 : 1) * w) / unit - 2, (row - 2) * 0.89 + 0.094);
    const n = row === 3 ? Math.min(7, count - 12) : 4;
    c.fillStyle = '#100d19';
    c.fillRect(-0.17, -0.09, n + 0.34, 0.877);
    for (const y of [-0.038, 0.722]) {
      c.fillStyle = '#d6bc95';
      for (let j = 0; j < n * 7; j++) c.fillRect(j / 7 + 0.04, y, 0.082, 0.045);
    }
    for (let col = 0; col < n; col++) {
      c.save();
      c.translate(col, 0);
      const i = 4 * row + col,
        at = 0.051 + i * 0.021;
      const k = ease(t, at, at + 0.062);
      const special = i === 15 && exact;
      negative(c, i, k, special);
      const f = pulse(t, at + 0.031, 0.049);
      c.beginPath();
      c.roundRect(0.04, 0.055, 0.92, 0.577, 0.025);
      stroke(c, special ? gold : red, special ? 0.029 : 0.009, 0.34 + 0.64 * k);
      light(c, point(0.5, 0.32), 0.88, 0.74, special ? gold : red, f * 0.84);
      c.restore();
    }
    c.restore();
  }
  c.restore();
  // Only an exact sixteen closes the iris. Overflow runs off the contact sheet.
  if (exact && close > 0) {
    c.save();
    c.translate(center.x, center.y);
    c.rotate(close * 0.38);
    const r = u * mix(1.43, 0.068, close);
    const span = Math.hypot(w, h);
    c.globalAlpha = 0.94 * close;
    for (let i = 0; i < 8; i++) {
      c.rotate(tau / 8);
      c.beginPath();
      c.moveTo(r, -r * 0.414);
      c.lineTo(r, span);
      c.lineTo(span, span);
      c.lineTo(span, 0);
      c.lineTo(r, -r * 0.414);
      c.fillStyle = i % 2 ? '#251427' : '#141021';
      c.fill();
      stroke(c, '#ed8d58', 1.25, 0.57);
    }
    c.restore();
  }
  const ink = exact ? gold : red;
  if (exact) {
    light(c, center, u * 1.47, u * 1.13, '#ffde96', flash * 0.91);
    glint(c, center, u * 0.49, '#fffeee', flash);
  }
  if (drew) {
    // A single unprinted frame. The table owns the actual move to hand.
    const k = fade(t, 0.56, 0.616, 0.705, 0.786);
    c.save();
    c.globalAlpha = k;
    c.translate(center.x, center.y);
    c.rotate(-0.135 + 0.22 * ease(t, 0.55, 0.79));
    const y = (1 - k) * u * 0.116;
    c.translate(0, y);
    c.scale(u, u);
    const g = c.createLinearGradient(-0.14, -0.17, 0.13, 0.2);
    g.addColorStop(0, '#281831');
    g.addColorStop(0.52, '#ce6049');
    g.addColorStop(1, '#351530');
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(-0.137, -0.19, 0.274, 0.38, 0.016);
    c.fill();
    stroke(c, '#fff1a7', 0.009);
    c.beginPath();
    c.roundRect(-0.115, -0.167, 0.23, 0.334, 0.008);
    stroke(c, '#ffd785', 0.0043);
    glint(c, point(0, 0), 0.106, gold);
    glint(c, point(0.105, -0.167), 0.068, gold);
    c.restore();
  }
  land(s, center, t, ink, 0.818);
}
