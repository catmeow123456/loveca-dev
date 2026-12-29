import {
  beam,
  clamp,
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
  type Ink,
} from './paint';
import { land, reflect, wash, type Stage } from './stage';

const gold = '#ffc674',
  green = '#59ffca';
function signals(s: Stage, t: number) {
  const { c, slots, u, song } = s;
  wash(s, '#0a2230', 0.49);
  reflect(s, song, green, 0.81);
  const k = fade(t, 0.02, 0.2, 0.64, 0.94);
  for (const [i, b] of slots.entries()) {
    const p = point(b.x, b.y + (s.cue.opponent ? 1 : -1) * b.h * 0.41);
    const f = ease(t, 0.035 + i * 0.075, 0.215 + i * 0.075) * k;
    light(c, p, u * 0.29, u * 0.15, green, f * 0.93);
    dot(c, p.x, p.y, u * 0.037, green, f);
    glint(c, p, u * 0.068, green, f);
    const q = ease(t, 0.16 + i * 0.061, 0.45 + i * 0.047);
    const path = point(mix(p.x, song.x, q), mix(p.y, song.y, q) - u * Math.sin(q * Math.PI) * 0.21);
    light(c, path, u * 0.086, u * 0.086, '#b3ffe2', f);
  }
  land(s, slots.at(-1) ?? s.center, t, green, 0.55);
}

function carriage(c: Ink, front: boolean, time: number) {
  const shade = c.createLinearGradient(0, -1, 0, 0.06);
  shade.addColorStop(0, '#c38051');
  shade.addColorStop(0.08, '#1d4267');
  shade.addColorStop(0.32, '#0e253b');
  shade.addColorStop(0.7, '#11304a');
  shade.addColorStop(0.73, '#ffc058');
  shade.addColorStop(0.78, '#c53827');
  shade.addColorStop(0.88, '#682b2e');
  shade.addColorStop(1, '#111b30');
  c.fillStyle = shade;
  c.beginPath();
  c.moveTo(-2.72, -0.925);
  c.lineTo(front ? -0.52 : -0.08, -0.925);
  if (front) c.bezierCurveTo(-0.21, -0.92, 0.016, -0.54, 0.04, -0.225);
  else c.lineTo(-0.026, -0.225);
  c.lineTo(-0.017, -0.104);
  c.lineTo(-2.72, -0.104);
  c.closePath();
  c.fill();
  stroke(c, '#ffc992', 0.009, 0.84);
  // Sill, rain gutter and reflected strip of sky.
  c.fillStyle = '#afccd4';
  c.fillRect(-2.67, -0.877, front ? 2.16 : 2.53, 0.013);
  c.fillStyle = '#ffdea5';
  c.fillRect(-2.69, -0.329, front ? 2.29 : 2.57, 0.009);
  c.fillStyle = '#546073';
  c.fillRect(-2.42, -0.971, 1.77, 0.054);
  for (let i = 0; i < 7; i++) {
    const x = -2.57 + i * 0.315;
    const g = c.createLinearGradient(0, -0.76, 0, -0.36);
    g.addColorStop(0, '#ff7544');
    g.addColorStop(0.51, '#ffe890');
    g.addColorStop(1, '#ffb95f');
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(x, -0.749, 0.234, 0.356, 0.038);
    c.fill();
    c.fillStyle = '#1d2234ac';
    c.fillRect(x, -0.502, 0.24, 0.024);
    c.fillRect(x + 0.12, -0.6, 0.026, 0.207);
    if (i % 3 !== 0) {
      dot(c, x + 0.089, -0.513, 0.04, '#763a32', 0.68);
      c.fillStyle = '#582f2c9c';
      c.fillRect(x + 0.039, -0.483, 0.107, 0.091);
    }
    c.fillStyle = '#eec58869';
    c.fillRect(x, -0.183, 0.23, 0.012);
    light(c, point(x + 0.117, -0.53), 0.32, 0.45, gold, 0.28 + 0.17 * Math.sin(time * 15 + i));
  }
  for (const x of [-2.41, -0.42]) {
    dot(c, x, -0.079, 0.12, '#14192d');
    dot(c, x, -0.079, 0.074, '#857268');
    dot(c, x, -0.079, 0.05, '#162842');
  }
  if (front) {
    c.fillStyle = '#91bdbe';
    c.beginPath();
    c.moveTo(-0.425, -0.79);
    c.lineTo(-0.305, -0.79);
    c.lineTo(-0.077, -0.394);
    c.lineTo(-0.37, -0.394);
    c.fill();
    stroke(c, '#fff2c3', 0.011);
    for (const x of [-0.205, -0.041]) {
      const p = point(x, -0.262);
      beam(c, p, point(2.5, 0.02), 0.023, 0.44, gold, 0.66);
      light(c, p, 0.68, 0.43, '#ff8c2a', 0.9);
      glint(c, p, 0.232, '#fffcdb');
    }
  } else {
    c.fillStyle = '#be874e';
    c.fillRect(-0.36, -0.773, 0.25, 0.549);
    c.fillStyle = '#ffebad';
    c.fillRect(-0.316, -0.718, 0.154, 0.274);
  }
}

export function train(s: Stage, t: number, ready: boolean) {
  if (ready) return signals(s, t);
  const { c, deck, far, w, h, u, song, center } = s;
  const dir = (deck?.x ?? (s.cue.opponent ? 0 : w)) > w / 2 ? -1 : 1;
  const d = u * 0.44;
  const y = s.mobile ? mix(deck?.y ?? center.y, center.y, 0.62) : (deck?.y ?? center.y);
  const k = fade(t, 0.05, 0.215, 0.69, 0.87);
  const q = clamp((t - 0.08) / 0.706);
  const distance = mix(-d, w + d * 4.8, q ** 1.18);
  const x = dir > 0 ? distance : w - distance;
  const at = point(x, y);
  wash(s, '#111432', 0.77);
  light(c, center, w * 0.74, h * 0.49, '#91353f', 0.59);
  if (deck && far) {
    const show = fade(t, 0, 0.11, 0.23, 0.43);
    for (const b of [deck, far]) light(c, b, u * 0.34, u * 0.38, gold, show);
  }
  c.save();
  c.translate(x, y - dir * (x - w / 2) * 0.036);
  c.scale(dir * d, d);
  c.rotate(-0.036);
  c.globalAlpha = k;
  const length = w / d;
  for (let i = -1; i <= 1; i += 2) {
    c.beginPath();
    c.moveTo(-2 * length, 0.108 * i);
    c.lineTo(2 * length, 0.108 * i);
    stroke(c, gold, 0.065, 0.14);
    stroke(c, '#ffe4a1', 0.013, 0.95);
  }
  c.fillStyle = '#ffdda666';
  for (let i = -Math.ceil(length * 2.1); i <= Math.ceil(length * 2.1); i++) {
    const off = i * 0.52 - ((distance / d) % 0.52);
    c.fillRect(off, -0.175, 0.026, 0.35);
  }
  for (let i = 0; i < 3; i++) {
    carriage(c, i === 0, t);
    c.translate(-2.765, 0);
  }
  c.restore();
  reflect(s, at, gold, 1.53);
  light(c, at, d * 1.88, d * 0.83, gold, k * 0.42);
  for (const item of s.cards) {
    if (!item.primary) continue;
    const f = k * pulse(x, item.x, d * 1.16);
    light(
      c,
      point(item.x, item.y + Math.sign(y - item.y) * item.h * 0.47),
      item.w,
      item.h * 0.29,
      gold,
      0.86 * f
    );
  }
  for (let i = 0; i < 57; i++) {
    const k1 = rand(i),
      p = point(x - dir * k1 * d * 5, y - d * k1 * 0.43 * rand(i + 58));
    light(c, p, d * rand(i + 29) * 0.22, 1.29, gold, k * (1 - k1) * 0.99);
  }
  const origin = point(song.x - dir * u * 0.73, y);
  land(s, origin, t, gold, 0.768);
}
