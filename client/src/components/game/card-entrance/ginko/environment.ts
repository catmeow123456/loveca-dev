import { glow, clamp, seed, pulse, fade, curve, spark, stops, type C } from '../ren/light';
import { arrive, collect } from './timing';
import type { Pose } from './portrait';

const TAU = Math.PI * 2;
export function placeSky(c: C, w: number, h: number, plate: HTMLImageElement | null) {
  const r = w / h;
  c.fillStyle = stops(c.createLinearGradient(0, 0, 0, h), [
    [0, '#081225'],
    [0.51, '#0b3b59'],
    [1, '#100c23'],
  ]);
  c.fillRect(0, 0, w, h);
  const size = plate ? plate.naturalWidth / plate.naturalHeight : 1.78;
  const lift = clamp((0.91 - r) / 0.36) * 0.088;
  const dw = Math.max(w, h * size * (1 + lift)),
    dh = dw / size;
  const ox = r < 1.23 ? w * 0.172 - dw * 0.22 : (w - dw) * 0.5;
  const oy = r > size ? h * 0.225 - dh * 0.225 : -h * lift;
  if (plate) c.drawImage(plate, ox, oy, dw, dh);
  const moon = { x: ox + dw * 0.219, y: oy + dh * 0.215 };
  const lamp = { x: ox + dw * 0.947, y: oy + dh * 0.5 };
  // The visual field remains attached to the board as its edges dissolve.
  c.fillStyle = stops(c.createLinearGradient(0, 0, 0, h), [
    [0, '#0409202a'],
    [0.38, '#12144600'],
    [0.74, '#0f082d19'],
    [1, '#090716c2'],
  ]);
  c.fillRect(0, 0, w, h);
  glow(c, w * 0.49, h * 0.44, h * 0.64, h * 0.64, '#3a548b', 0.17);
  const rng = seed(1215);
  const embers = Array.from({ length: 52 }, (_, i) => {
    const left = i % 3 === 0;
    const x = left ? 0.04 + rng() * 0.32 : 0.64 + rng() * 0.4;
    return {
      x: x * w,
      y: h * (0.38 + rng() * 0.64),
      radius: Math.pow(rng(), 3) * h * 0.018 + 1.1,
      phase: rng() * TAU,
      speed: 0.5 + rng(),
      left,
      i,
    };
  });
  return { moon, lamp, embers };
}
type Sky = ReturnType<typeof placeSky>;
export function skyLights(c: C, s: Sky, w: number, h: number, t: number, relay: boolean) {
  const { moon, lamp } = s;
  const visible =
    fade(relay ? -1020 : 0, relay ? -70 : 365, t) * (1 - fade(collect + 30, arrive, t));
  if (visible <= 0.006) return;
  c.save();
  c.globalAlpha = visible;
  c.globalCompositeOperation = 'screen';
  const l = 1 - pulse(t, 208, 210) * 0.4;
  const mx = moon.x,
    my = moon.y;
  glow(c, mx, my, 0.324 * h, 0.285 * h, '#7cfada', 0.16 + 0.13 * pulse(t, 455, 271));
  glow(c, mx, my, 0.238 * h, 2.5, '#cefffa', 0.16);
  // Diffuse backlight follows the sky, fading before it reaches the felt.
  glow(c, mx + 0.206 * h, my + 0.306 * h, h * 0.153, h * 0.618, '#9dfde5', 0.101, -0.62);
  glow(c, mx + 0.186 * h, my + 0.306 * h, h * 0.035, h * 0.45, '#adffe0', 0.056, -0.547);
  const lightX = Math.min(w + 16, lamp.x);
  glow(c, lightX, lamp.y, 0.39 * h, 0.4 * h, '#ff9b49', 0.41 * l);
  glow(c, lightX, lamp.y, 0.17 * h, 0.125 * h, '#ffd679', 0.32 * l);
  for (const e of s.embers) {
    const x = e.x + Math.sin(t * 0.0007 + e.phase) * 16,
      y = e.y - t * 0.023 * e.speed;
    const a = (0.62 + 0.38 * Math.cos(t * 0.002 + e.phase)) * (e.left ? 0.5 : 1);
    if (e.radius < 1.75) {
      if (e.i % 7 === 1) spark(c, x, y, 6, '#ffb979', a * 0.78);
      else glow(c, x, y, 2.5, 2.5, '#ffe9a8', a);
    } else {
      const hue = e.left ? '#fe9e93' : '#ffac52';
      glow(c, x, y, e.radius * 3, e.radius * 3, hue, 0.48 * a);
      c.globalAlpha = visible * a * 0.38;
      c.fillStyle = e.i % 2 ? '#ffb662' : '#ffd28d';
      c.beginPath();
      c.arc(x, y, e.radius * 0.86, 0, TAU);
      c.fill();
      c.globalAlpha = visible;
    }
  }
  c.restore();
}
export const palm = (p: Pose) => ({ x: p.x - p.w * 0.145, y: p.y + p.h * 0.097 });
export function catchLight(c: C, p: Pose, t: number, relay: boolean) {
  const amount = fade(relay ? -545 : 100, relay ? -58 : 475, t) * (1 - fade(1104, 1410, t));
  if (amount < 0.005) return;
  const { x, y } = palm(p),
    s = p.h / 725;
  const turn = fade(-450, 160, t);
  const life = relay ? pulse(t, 30, 282) : pulse(t, 515, 265);
  c.save();
  c.globalCompositeOperation = 'screen';
  c.globalAlpha = amount;
  const warm = relay && t < 62 ? '#ff8398' : '#ffb354';
  glow(c, x, y, 136 * s, 109 * s, warm, 0.43 + 0.23 * life);
  glow(c, x, y, 62 * s, 64 * s, relay && t < 0 ? '#ffccce' : '#f8cc72', 0.65);
  glow(c, x, y, 128 * s, 3 * s, '#ffe9af', 0.32 + 0.45 * life);
  // The hand receives a five-petal sakura. Warm highlights travel to the brooch.
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.rotate(-0.61 + 0.48 * turn);
  for (let i = 0; i < 5; i++) {
    c.rotate(TAU / 5);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-10, -7, -13, -19, -3, -21);
    c.lineTo(0, -17);
    c.lineTo(3, -21);
    c.bezierCurveTo(13, -19, 10, -7, 0, 0);
    c.fillStyle = stops(c.createLinearGradient(0, 0, 0, -22), [
      [0, '#ffffff'],
      [0.7, relay ? '#ffc4ac' : '#ffdd84'],
      [1, '#ffb06450'],
    ]);
    c.fill();
  }
  c.restore();
  spark(c, x, y, s * (12 + 10 * life), '#fff4cb', 0.91, 0.24);
  const bx = p.x - p.w * 0.014,
    by = p.y - p.h * 0.065;
  const stream = fade(relay ? 24 : 298, 700, t);
  for (let i = 0; i < 19; i++) {
    const u = stream - (i / 18) * 0.47;
    if (u <= 0 || u >= 1) continue;
    const a = curve(
      { x, y },
      { x: x - 17 * s, y: y - 50 * s },
      { x: bx + 14 * s, y: by + 35 * s },
      { x: bx, y: by },
      u
    );
    glow(
      c,
      a.x,
      a.y,
      (8 - i * 0.33) * s,
      (8 - i * 0.33) * s,
      '#bcffeb',
      (1 - i / 19) * Math.sin(Math.PI * u)
    );
  }
  const ring = pulse(t, 704, 155);
  glow(c, bx, by, 55 * s, 42 * s, '#49e7cc', 0.7 * ring);
  spark(c, bx, by, 18 * s, '#9affe0', ring, 0.14);
  const gx = p.x + p.w * 0.184,
    gy = p.y - p.h * 0.326;
  spark(c, gx, gy, 12 * s, '#ffecad', pulse(t, 621, 126), 0.15);
  for (let i = 0; i < 11; i++) {
    const q = clamp((t - (relay ? -103 : 153) - i * 39) / 906);
    const xx = x - (22 * q + 79 * q * q) * s + Math.sin(1 + i * 3.76 + q * 3) * s * 69 * q,
      yy = y - (45 + (98 * (i % 4)) / 3) * s * q;
    const power = Math.sin(q * Math.PI);
    if (i % 3 === 0) spark(c, xx, yy, s * (4 + i * 0.36), '#ffcf7c', power, 0.25 + 0.13 * i);
    else glow(c, xx, yy, s * 3.4, s * 3.4, '#f5ecc1', power);
  }
  c.restore();
}
