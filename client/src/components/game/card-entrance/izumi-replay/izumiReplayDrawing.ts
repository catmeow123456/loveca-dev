import { izumiReplayTiming as t } from '@/lib/izumiReplay';

export type Point = { x: number; y: number };
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const ease = (v: number) => {
  const p = clamp(v);
  return p * p * (3 - 2 * p);
};
export function arc(from: Point, to: Point, progress: number, bend: number): Point {
  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress - Math.sin(progress * Math.PI) * bend,
  };
}

/** Local soft stamps, not a blur / filter pass over the full moving canvas. */
function pool(
  ctx: CanvasRenderingContext2D,
  at: Point,
  radius: number,
  alpha: number,
  aspect = 0.56,
  turn = 0
) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(turn);
  ctx.scale(radius, radius * aspect);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, '#fff2dfeb');
  light.addColorStop(0.21, '#f4f2ff9e');
  light.addColorStop(0.48, '#b5c6ff57');
  light.addColorStop(0.79, '#91a2f21c');
  light.addColorStop(1, '#889cfa00');
  ctx.globalAlpha = clamp(alpha);
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

/** A soft wake with a drifting inner fold. Taper both ends, never draw a line between slots. */
function flowLight(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  head: number,
  alpha: number,
  size: number,
  bend: number
) {
  if (head <= 0 || alpha <= 0) return;
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const span = Math.min(head, 0.74);
  const length = Math.max(1, Math.hypot(dx, dy) * span);
  const count = Math.max(4, Math.min(32, Math.ceil(length / (size * 0.075))));
  const ink = Math.min(0.31, (length / (size * count)) * 1.55) * alpha;
  for (let i = 1; i <= count; i++) {
    const u = i / count;
    const p = head - span * (1 - u);
    const at = arc(from, to, p, bend);
    const direction = Math.atan2(dy - Math.PI * bend * Math.cos(Math.PI * p), dx);
    const swell = Math.sin(Math.PI * u * 0.96);
    pool(ctx, at, size * (0.3 + 0.34 * swell), ink * (0.3 + 0.7 * u), 0.48, direction);
    const offset = size * 0.076 * Math.sin(8.5 * p + 1.8 * head) * swell;
    pool(
      ctx,
      { x: at.x - Math.sin(direction) * offset, y: at.y + Math.cos(direction) * offset },
      size * (0.16 + swell * 0.14),
      ink * 1.6 * swell,
      0.19,
      direction
    );
  }
}

/** A curved lip catches the light as the ivory top turns into the lilac underside. */
function petal(
  ctx: CanvasRenderingContext2D,
  at: Point,
  size: number,
  turn: number,
  alpha: number
) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(turn);
  const tilt = Math.cos(turn * 1.72);
  ctx.scale(size, size * Math.max(0.21, Math.abs(tilt)));
  ctx.globalAlpha = alpha;
  const shade = ctx.createLinearGradient(0, -0.9, 0, 0.5);
  shade.addColorStop(0, '#fff9ea');
  shade.addColorStop(0.35, tilt > 0 ? '#fffdfa' : '#edeafa');
  shade.addColorStop(1, '#98a1d0');
  ctx.beginPath();
  ctx.moveTo(-1, 0.1);
  ctx.bezierCurveTo(-0.65, -0.15, -0.21, -0.97, 0.74, -0.79);
  ctx.bezierCurveTo(1.12, -0.79, 1.14, 0.05, 0.83, 0.25);
  ctx.quadraticCurveTo(0.35, 0.71, -1, 0.1);
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-1, 0.1);
  ctx.bezierCurveTo(-0.4, 0.24, 0.33, -0.55, 0.94, -0.29);
  ctx.quadraticCurveTo(0.47, -0.82, -1, 0.1);
  ctx.fillStyle = '#fffdf5c9';
  ctx.fill();
  ctx.restore();
}

function scatter(
  ctx: CanvasRenderingContext2D,
  start: Point,
  end: Point,
  size: number,
  time: number,
  fade: number,
  returning: boolean
) {
  const direction = start.x > end.x ? -1 : 1;
  for (let i = 0; i < 8; i++) {
    const p = (time - (i % 4) * 0.042) / (0.83 + (i % 3) * 0.072);
    if (p <= 0 || p >= 1) continue;
    const spread = Math.sin(p * Math.PI);
    const axis = i * 2.4 + (returning ? 0.68 : 0);
    const drift = Math.cos(axis) * (returning ? 0.52 : 0.39);
    const progress = ease(p);
    const at = arc(start, end, progress, size * (drift + (returning ? 0.31 : 0.1)));
    at.x += Math.sin(axis + 2 * p) * size * (0.13 + 0.46 * spread);
    at.y += Math.sin(axis + 4 * p) * size * 0.24 + size * 0.14 * p;
    const breadth = Math.max(4, size * (0.022 + (i % 4) * 0.01));
    if (i % 3 === 0) pool(ctx, at, breadth * 3.3, 0.43 * spread * fade, 0.94);
    petal(ctx, at, breadth, direction * (axis + p * (2.7 + (i % 3))), Math.pow(spread, 0.7) * fade);
  }
}

export function paintIzumiMoonlight(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  layout: {
    host: Point;
    stage: Point;
    waiting: Point;
    destination: Point;
    size: number;
  },
  portrait: boolean,
  reduced: boolean
) {
  const { host, stage, waiting, destination, size } = layout;
  if (reduced) {
    pool(ctx, stage, size * 0.7, 1 - elapsed / t.reduced);
    return;
  }
  const invite = ease(elapsed / (t.bow - 45));
  const retreat = ease((elapsed - t.bow) / (t.waiting - t.bow));
  const arrival = ease((elapsed - t.returnAt) / (t.end - t.returnAt));
  const fade = 1 - ease((elapsed - 850) / 150);
  pool(ctx, host, size * 0.98, Math.sin(Math.PI * clamp(elapsed / 420)) * 0.94, 0.8);
  if (elapsed < t.waiting) {
    flowLight(ctx, host, stage, invite, 1 - retreat, size, size * 0.14);
    pool(ctx, stage, size * 1.03, Math.sin(Math.PI * clamp((elapsed - 68) / 475)) * 0.93, 0.78);
    if (elapsed > t.bow) flowLight(ctx, stage, waiting, retreat, 0.92, size, size * 0.18);
  }
  scatter(ctx, host, stage, size, (elapsed - 20) / 565, 1, false);
  pool(ctx, waiting, size * 0.72, Math.sin(Math.PI * clamp((elapsed - 433) / 352)) * 0.86, 0.82);
  if (elapsed >= t.returnAt) {
    flowLight(ctx, waiting, destination, arrival, fade, size, size * 0.45);
    pool(
      ctx,
      destination,
      size * (portrait ? 1.56 : 1.15),
      ease((elapsed - 704) / 182) * fade * 0.82,
      0.73
    );
    scatter(ctx, waiting, destination, size, (elapsed - 569) / 456, fade, true);
  }
}
