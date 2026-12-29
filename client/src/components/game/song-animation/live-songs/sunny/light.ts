import { appendCardFrame, type MemberFrame } from '@/lib/cardFrame';
import {
  ease,
  fade,
  pulse,
  point,
  cardPoint,
  rand,
  mix,
  clamp,
  rounded,
  glint,
  dot,
  tau,
  type Arena,
  type Card,
  type Box,
  type Point,
  type Ink,
} from './arena';
import { spot } from './wind';
const { sin, cos, abs, min, max, hypot, PI } = Math;
export function radiant(s: Arena, t: number, a: number) {
  if (a < 0.003) return;
  const {
    c,
    sun: { x, y },
    u,
    w,
    h,
  } = s;
  const strength = a * (0.46 + 0.37 * pulse(t, 0.32, 0.11));
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(x, y);
  c.rotate(0.04 * sin(t * 8));
  for (let i = 0; i < 25; i++) {
    let r = u * (0.42 + rand(i + 3) * 0.96),
      theta = rand(i + 712) * tau;
    c.save();
    c.rotate(theta);
    const k = rand(i + 31);
    const l = c.createLinearGradient(0, 0, r, 0);
    l.addColorStop(0, '#fff8d6');
    l.addColorStop(0.35, '#ffeed660');
    l.addColorStop(1, '#ffdec000');
    c.fillStyle = l;
    c.globalAlpha *= strength * (i % 4 ? 0.155 : 0.36);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(r, r * k * k * 0.071);
    c.lineTo(r, -r * (i % 5 ? 0.017 : 0.067));
    c.fill();
    c.restore();
  }
  c.globalCompositeOperation = 'source-over';
  spot(c, 0, 0, u * 0.47, u * 0.46, '#fffcbd', strength * 0.5);
  spot(c, 0, 0, u * 0.25, u * 0.25, '#ffe090', a * 0.5);
  spot(c, 0, 0, u * 0.155, u * 0.155, '#fff8cb', a * 0.78);
  spot(c, 0, 0, u * 0.52, u * 0.012, '#fffdcf', strength * 0.58, -0.21);
  c.globalCompositeOperation = 'lighter';
  spot(c, 0, 0, u * 0.125, u * 0.122, '#fff8fc', a * 0.57);
  c.globalAlpha = a;
  dot(c, 0, 0, u * 0.039, '#fffefa', 1);
  c.restore();
}
// Reflections below the cards and an oblique break of warm light across the old VS strip.
export function sweep(s: Arena, t: number, strength: number) {
  const { c, w, h, source, hub, u } = s;
  let flash = pulse(t, 0.135, 0.078) * strength;
  let x = mix(-w * 0.28, w * 1.35, ease(t, 0.014, 0.38));
  c.save();
  if (flash > 0.007) {
    const g = c.createLinearGradient(
      x - u * 0.68,
      hub.y - u * 0.23,
      x + u * 0.68,
      hub.y + u * 0.23
    );
    for (const [f, cl] of [
      [0, '#faa43d00'],
      [0.18, '#ffe4a04d'],
      [0.28, '#fff5be94'],
      [0.31, '#ffb54d22'],
      [0.34, '#ffcd6244'],
      [0.48, '#ffefd798'],
      [0.59, '#fff9d4e9'],
      [0.84, '#fff0df2d'],
      [1, '#ffeea700'],
    ] as const)
      g.addColorStop(f, cl);
    c.globalAlpha = flash;
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
  const crest = fade(t, 0.025, 0.125, 0.2, 0.36);
  c.globalAlpha = 1;
  spot(c, source.x, source.y, u * 0.36, u * 0.26, '#ffd04d', crest * 0.71);
  spot(
    c,
    source.x,
    source.y,
    u * 0.53 * ease(t, 0.015, 0.13),
    u * 0.02,
    '#fff8b9',
    crest * 0.8,
    -0.1
  );
  c.restore();
}
export function flare(s: Arena, t: number, amount: number) {
  const { c, sun, u, w, h } = s;
  if (amount < 0.02) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const angle = 0.71 + 0.12 * sin(4.8 * t),
    rx = s.mobile ? 0.61 : 1.52;
  const x = sun.x,
    y = sun.y;
  const spread = u * rx;
  for (let i = 0; i < 8; i++) {
    let rr = spread * [0.13, 0.35, 0.44, 0.43, 0.5, 0.67, 0.84, 0.87][i] * (1 + 0.036 * cos(7 * t));
    let dx = x + rr * cos(angle),
      dy = y + rr * sin(angle),
      r = u * [0.17, 0.016, 0.021, 0.009, 0.05, 0.019, 0.139, 0.068][i];
    const color = [
      '#ff7744',
      '#54f6ea',
      '#3dffe8',
      '#fae344',
      '#63c9ff',
      '#ffe479',
      '#ffac5a',
      '#ffdd6b',
    ][i];
    spot(c, dx, dy, 1.28 * r, r, color, amount * (i > 4 ? 0.17 : 0.27));
    if (i % 3)
      (c.save(),
        c.translate(dx, dy),
        c.rotate(t * 0.14),
        c.beginPath(),
        Array.from({ length: 7 }, (_, j) =>
          c.lineTo(r * cos((j * tau) / 7), r * sin((j * tau) / 7))
        ),
        c.closePath(),
        (c.globalAlpha = amount * 0.117),
        (c.fillStyle = color),
        c.fill(),
        c.restore());
  }
  c.restore();
}
// Soft shadows are cached at two aspect ratios. Drawing five nested strokes leaves
// visible terraces on a bright background, particularly on a retina display.
const shapes = new Map<string, HTMLCanvasElement>();
// Opposite columns have different silhouettes. Release each projected cache
// with its measurement when the scene ends or the board moves.
const projected = new WeakMap<MemberFrame, Map<string, HTMLCanvasElement>>();
function diffusion(c: Ink, b: Box, color: string, a: number, blur: number, dx = 0, dy = 0) {
  if (a < 0.012) return;
  const k = color + '_' + blur + '_' + (b.w > b.h),
    m = b.w > b.h ? 116 : 224,
    w = 160;
  let cache = shapes;
  if (b.frame) {
    cache = projected.get(b.frame) ?? new Map();
    projected.set(b.frame, cache);
  }
  let tile = cache.get(k);
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = w + 164;
    tile.height = m + 164;
    const q = tile.getContext('2d')!;
    q.shadowColor = color;
    q.shadowBlur = blur;
    q.shadowOffsetX = 480;
    q.fillStyle = color;
    q.beginPath();
    appendCardFrame(q, 82 - 480, 82, w, m, 9, b.frame);
    q.fill();
    cache.set(k, tile);
  }
  c.save();
  c.globalAlpha *= clamp(a);
  c.drawImage(
    tile,
    b.x + dx - b.w * (0.5 + 82 / w),
    b.y + dy - b.h * (0.5 + 82 / m),
    b.w * (1 + 164 / w),
    b.h * (1 + 164 / m)
  );
  c.restore();
}
export function below(s: Arena, b: Card, a: number, heat: number) {
  if (a < 0.003) return;
  const { c, sun } = s;
  c.save();
  const dx = b.x - sun.x,
    dy = b.y - sun.y,
    hyp = max(hypot(dx, dy), 1);
  const sx = (dx / hyp) * b.w * 0.17,
    sy = (dy / hyp) * b.w * 0.2;
  diffusion(c, b, '#001946', 0.62 * a, 25, sx * 0.88, sy * 0.94);
  diffusion(c, b, '#042332', 0.56 * a, 9, sx * 0.23, sy * 0.27);
  if (heat > 0.025) {
    diffusion(c, b, '#ffb331', heat * 0.95, 52);
    diffusion(c, b, '#ffda56', heat, 22);
    diffusion(c, b, '#fffad7', heat, 8);
  }
  c.restore();
}
export function face(
  s: Arena,
  b: Card,
  t: number,
  gain: number,
  sky: number,
  glare: number,
  shadow: number
) {
  const { c, sun } = s;
  // The stage is a transparent matte above the table. Make an aperture only over the
  // very same projected DOM surface. Hidden phone cards instead use their public faces.
  c.save();
  rounded(c, b);
  if (b.echo) {
    c.clip();
    c.globalAlpha = ease(sky, 0, 0.83);
    c.drawImage(b.echo, b.x - b.w * 0.5, b.y - b.h * 0.5, b.w, b.h);
  } else {
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = 0.997;
    c.fillStyle = '#111';
    c.fill();
    c.globalCompositeOperation = 'source-over';
  }
  c.globalAlpha = 1;
  if (sky > 0 || glare > 0) {
    c.save();
    rounded(c, b);
    c.clip();
    c.fillStyle = '#081839';
    c.globalAlpha = shadow * sky;
    c.fillRect(b.x - b.w, b.y - b.h, b.w * 2, b.h * 2);
    const sunDir = Math.atan2(sun.y - b.y, sun.x - b.x);
    const p = point(b.x + b.w * 0.47 * cos(sunDir), b.y + b.h * 0.47 * sin(sunDir));
    spot(c, p.x, p.y, b.w * 1.02, b.w * 0.68, '#fffce0', sky * 0.205 + gain * 0.135, sunDir);
    const band = b.x + b.w * mix(-0.98, 1.14, glare);
    const g = c.createLinearGradient(
      band - b.w * 0.58,
      b.y - b.w * 0.26,
      band + b.w * 0.58,
      b.y + b.w * 0.26
    );
    g.addColorStop(0, '#fff7ad00');
    g.addColorStop(0.28, '#fff7bd16');
    g.addColorStop(0.43, '#ffeea080');
    g.addColorStop(0.56, '#fffdebfd');
    g.addColorStop(0.61, '#fff9b326');
    g.addColorStop(0.68, '#f4fbff00');
    g.addColorStop(0.71, '#ffffff6b');
    g.addColorStop(0.76, '#ffeca202');
    g.addColorStop(1, '#fff19700');
    c.globalAlpha = 0.6 * gain;
    c.fillStyle = g;
    c.fillRect(b.x - b.w, b.y - b.h, b.w * 2, b.h * 2);
    if (gain > 0.1) {
      const r = point(b.x - 0.32 * b.w, b.y - 0.47 * b.h);
      spot(c, r.x, r.y, b.w * 0.81, b.h * 0.34, '#ffce63', gain * 0.49, -0.36);
      spot(
        c,
        b.x + 0.31 * b.w,
        b.y + 0.482 * b.h,
        b.w * 0.76,
        b.h * 0.29,
        '#fff480',
        gain * 0.43,
        -0.23
      );
    }
    c.restore();
  }
  if (gain > 0.01) {
    // Interrupted highlights as on a real sleeve, no separate unregistered outline.
    c.globalAlpha = 1;
    const g = c.createLinearGradient(
      b.x - b.w * 0.54,
      b.y - b.h * 0.51,
      b.x + b.w * 0.55,
      b.y + b.h * 0.51
    );
    for (const [f, col] of [
      [0, '#fffef1'],
      [0.12, '#fff8cb'],
      [0.28, '#fff5b99a'],
      [0.48, '#ffde950d'],
      [0.67, '#ffd54e60'],
      [0.86, '#fff6a6'],
      [1, '#fffdea'],
    ] as const)
      g.addColorStop(f, col);
    c.strokeStyle = g;
    for (let j = 0; j < 3; j++) {
      c.globalAlpha = gain * [0.22, 0.6, 1][j];
      c.lineWidth = Math.max(1.15, b.w * [0.073, 0.036, 0.014][j]);
      rounded(c, b, -0.55);
      c.stroke();
    }
    c.globalAlpha = 1;
    const gl = cardPoint(b, -0.38 + 0.76 * glare, -0.494);
    const foot = cardPoint(b, 0.18, 0.496);
    const flash = sin(PI * glare);
    glint(c, gl, b.w * (0.065 + 0.142 * flash), '#ffdf68', gain * (0.24 + flash * 0.74), 0.11);
    spot(c, gl.x, gl.y, b.w * 0.74, b.h * 0.048, '#fffcad', gain * 0.85);
    spot(c, foot.x, foot.y, b.w * 0.64, b.h * 0.046, '#fffaa6', gain * 0.9);
  }
  c.restore();
}
export function trim(s: Arena, a: number) {
  const { c, w, h, mobile } = s;
  if (a <= 0) return;
  c.save();
  c.globalCompositeOperation = 'destination-out';
  if (!mobile) {
    for (const r of s.control) {
      rounded(c, r, 2);
      c.globalAlpha = 0.97;
      c.fillStyle = '#000';
      c.fill();
    }
    for (const r of s.reserve) {
      if (r.w > 90 && r.h > 26) spot(c, r.x, r.y, r.w * 0.91, r.h * 1.25, '#000000', 0.58);
    }
  }
  if (!mobile)
    for (const sign of [-1, 1]) {
      const z = s.reserve.filter((b) => b.w < 90 && Math.sign(b.x - w / 2) === sign);
      if (z.length) {
        const x = z.reduce((n, b) => n + b.x, 0) / z.length,
          y = z.reduce((n, b) => n + b.y, 0) / z.length;
        spot(c, x + 25 * sign, y, 216, 118, '#000000', 0.75);
        spot(c, x, y, 189, 92, '#000000', 0.75);
      }
    }
  const g = c.createLinearGradient(0, 0, 0, h);
  const fadePoints = mobile
    ? s.drawer
      ? [
          [0, 1],
          [0.041, 0.2],
          [0.078, 0],
          [0.78, 0],
          [0.95, 0.61],
          [1, 1],
        ]
      : [
          [0, 0.79],
          [0.122, 0.39],
          [0.185, 0.07],
          [0.29, 0],
          [0.73, 0],
          [0.812, 0.77],
          [0.89, 0.94],
          [1, 1],
        ]
    : [
        [0, 0.95],
        [0.078, 0.73],
        [0.129, 0.6],
        [0.212, 0.07],
        [0.3, 0],
        [0.75, 0],
        [0.818, 0.046],
        [0.87, 0.56],
        [0.92, 0.82],
        [1, 0.96],
      ];
  for (const [f, k] of fadePoints) g.addColorStop(f, 'rgba(0,0,0,' + k + ')');
  c.globalAlpha = 1;
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.restore();
}
