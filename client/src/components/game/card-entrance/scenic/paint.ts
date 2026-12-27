import type { Layout } from './motion';

export type Ctx = CanvasRenderingContext2D;
export function random(seed = 4) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
function colorStops(g: CanvasGradient, stops: (string | [number, string])[]) {
  for (let i = 0; i < stops.length; i++) {
    const v = stops[i];
    if (typeof v === 'string') g.addColorStop(i / (stops.length - 1), v);
    else g.addColorStop(v[0], v[1]);
  }
  return g;
}
export function linear(
  c: Ctx,
  from: [number, number],
  to: [number, number],
  ...stops: (string | [number, string])[]
) {
  return colorStops(c.createLinearGradient(...from, ...to), stops);
}
export function pool(
  c: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  col: string,
  gain = 1,
  angle = 0,
  tight = false
) {
  if (gain < 0.002 || rx < 0.05 || ry < 0.05) return;
  c.save();
  c.translate(x, y);
  if (angle) c.rotate(angle);
  c.scale(rx, ry);
  c.globalAlpha *= Math.min(1, gain);
  c.fillStyle = colorStops(
    c.createRadialGradient(0, 0, 0, 0, 0, 1),
    tight
      ? [col + 'ff', [0.19, col + '93'], [0.41, col + '38'], [0.65, col + '13'], col + '00']
      : [col + 'ff', [0.235, col + 'e9'], [0.58, col + '69'], [0.84, col + '13'], col + '00']
  );
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
export function disc(c: Ctx, x: number, y: number, r: number, col: string, gain = 1, f = 0.31) {
  c.save();
  c.globalAlpha *= gain;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = colorStops(c.createRadialGradient(x, y, 0, x, y, r), [
    col + '9d',
    [1 - f, col + 'b8'],
    [1 - f * 0.57, col + 'e4'],
    col + '00',
  ]);
  c.fill();
  c.restore();
}
export function plate(v: Layout, dpi: number, canvas = document.createElement('canvas')) {
  canvas.width = Math.round(v.w * dpi);
  canvas.height = Math.round(v.h * dpi);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Cannot create light field');
  ctx.scale(dpi, dpi);
  return ctx;
}
export function blur(ctx: Ctx, radius: number) {
  const out = document.createElement('canvas');
  out.width = ctx.canvas.width;
  out.height = ctx.canvas.height;
  const c = out.getContext('2d')!;
  c.filter = 'blur(' + radius + 'px)';
  c.drawImage(ctx.canvas, 0, 0);
  return out;
}
export function ray(
  ctx: Ctx,
  topX: number,
  topY: number,
  dx: number,
  dy: number,
  w1: number,
  w2: number,
  col: string,
  gain: number
) {
  const theta = Math.atan2(dy, dx),
    length = Math.hypot(dx, dy);
  ctx.save();
  ctx.translate(topX, topY);
  ctx.rotate(theta);
  ctx.beginPath();
  ctx.moveTo(0, -w1);
  ctx.lineTo(length, -w2);
  ctx.lineTo(length, w2);
  ctx.lineTo(0, w1);
  ctx.closePath();
  ctx.globalAlpha *= gain;
  ctx.fillStyle = linear(ctx, [0, 0], [length, 0], col + 'ec', [0.55, col + '74'], col + '00');
  ctx.fill();
  ctx.restore();
}
export function sprig(
  c: Ctx,
  x: number,
  y: number,
  scale: number,
  angle: number,
  tone: string,
  tint: string,
  gain: number
) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(scale, scale);
  c.globalAlpha *= gain;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(0.43, -0.22, 1, 0.1);
  c.lineWidth = 0.008;
  c.strokeStyle = tone;
  c.stroke();
  for (let i = 0; i < 11; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const t = i * 0.078 + 0.18;
    const s = (1.31 - t * 0.8) * (0.86 + 0.155 * Math.cos(i * 1.9));
    c.save();
    c.translate(t, t * t * 0.54 - t * 0.44);
    c.rotate(side * (1.08 - t * 0.72 + 0.25 * Math.cos(i * 4.1)) + 0.21);
    c.scale(s, s);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(0.065, -0.108, 0.266, -0.06, 0.387, 0.002);
    c.bezierCurveTo(0.218, 0.069, 0.098, 0.107, 0, 0);
    c.fillStyle = linear(c, [0, 0.025], [0.36, -0.04], tone, tint);
    c.fill();
    c.restore();
  }
  c.restore();
}

export function caustic(c: Ctx, x: number, y: number, r: number) {
  // A small glass marble with a short contact shadow and a displaced pool of light.
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  pool(c, -0.98, 0.9, 2.73, 0.65, '#051319', 0.8, -0.09);
  pool(c, -1.14, 0.91, 1.17, 0.24, '#d8fa86', 0.61, -0.18);
  pool(c, -0.15, 1, 1.03, 0.216, '#051020', 0.86);
  c.beginPath();
  c.arc(0, 0, 1, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = colorStops(c.createRadialGradient(-0.38, 0.65, 0, 0, 0, 1.07), [
    '#b2e395',
    '#2aa28b',
    '#096664',
    '#023436',
    '#5bbda9',
  ]);
  c.fillRect(-1, -1, 2, 2);
  pool(c, 0, -0.42, 1.6, 1.19, '#041d2c', 0.9);
  pool(c, 0.3, -0.6, 0.71, 0.46, '#8ae4de', 0.53, -0.25);
  pool(c, -0.51, 0.59, 0.41, 0.159, '#ffffbc', 0.96, 0.46);
  pool(c, 0.42, -0.68, 0.315, 0.135, '#fffada', 1, 0.46);
  pool(c, 0.19, -0.82, 0.12, 0.06, '#fafffa', 1, 0.27);
  c.lineWidth = 0.063;
  c.strokeStyle = '#a9e7db82';
  c.beginPath();
  c.arc(0, 0, 0.897, -0.17, 0.93);
  c.stroke();
  c.restore();
}
