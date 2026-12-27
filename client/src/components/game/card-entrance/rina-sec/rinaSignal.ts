import type { Rect, RinaSecLayout } from './rinaSecDrawing';
import { progress, smooth, rinaSecTiming as timing } from './rinaSecTimeline';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const cx = (r: Rect) => r.x + r.width / 2;
const cy = (r: Rect) => r.y + r.height / 2;
const pink = ['#ff629f', '#ff99c6', '#ffdee7', '#fff7ec'];
const mint = ['#20daba', '#6dffe8', '#a9ffff', '#efffff'];

/** Leave the active LIVE face clear even when it sits directly in front of Rina. */
export function rinaScreen(layout: RinaSecLayout) {
  const { board, member, live } = layout;
  const direction = layout.side === 'opponent' ? 1 : -1;
  const w = Math.min(135, Math.max(74, Math.min(member.width, member.height) * 1.22));
  const x = Math.max(board.x + w / 2 + 5, Math.min(board.x + board.width - w / 2 - 5, cx(member)));
  const y = cy(member) + direction * (member.height / 2 + w * 0.43 + 10);
  const fits = (x: number, y: number) =>
    x > board.x + w / 2 &&
    x < board.x + board.width - w / 2 &&
    y > board.y + w * 0.33 &&
    y < board.y + board.height - w * 0.33 &&
    [live, layout.deck, layout.waiting, ...(layout.otherLives ?? [])].every(
      (r) =>
        Math.abs(x - cx(r)) > (w + r.width) / 2 + 4 ||
        Math.abs(y - cy(r)) > w * 0.33 + r.height / 2 + 4
    );
  if (fits(x, y)) return { x, y, w };
  const offset = (live.width + w) / 2 + 10;
  for (const shift of [offset, -offset]) {
    if (fits(cx(live) + shift, y)) return { x: cx(live) + shift, y, w };
  }
  // With all LIVE slots occupied, tuck a smaller display behind the member.
  // Keep the bezel on-screen when a mobile seat ends at the viewport edge.
  const half = w * 0.85 * 0.33 + 4;
  const behind = cy(member) - direction * (member.height / 2 + half);
  return {
    x,
    y: Math.max(board.y + half, Math.min(behind, board.y + board.height - half)),
    w: w * 0.85,
  };
}

const spread = 0.44;

/** Each row detaches at the source and reappears at the receiver in the same order. */
function signalSweep(column: number, row: number, columns: number, rows: number) {
  const v = row / (rows - 1);
  const lag = (v - 0.48) ** 2 * 0.39 + 0.032 * (1 + Math.sin(row * 2.35));
  return (0.82 * (column / (columns - 1)) + lag) * spread;
}

function light(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
  alpha: number
) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  fill.addColorStop(0, color);
  fill.addColorStop(0.36, color + 'a8');
  fill.addColorStop(1, color + '00');
  ctx.fillStyle = fill;
  ctx.globalAlpha = alpha;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

/** A stepped clipping aperture keeps the original face crisp without reading back pixels. */
function screenFace(
  ctx: CanvasRenderingContext2D,
  face: CanvasImageSource,
  rect: Rect,
  opacity: number,
  rightward: boolean,
  columns: number,
  cuts: number[],
  color: string
) {
  if (opacity <= 0 || cuts.every((n) => n === 0)) return;
  const { x, y, width: w, height: h } = rect;
  const dx = w / columns,
    dy = h / cuts.length;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.clip();
  ctx.beginPath();
  for (let row = 0; row < cuts.length; row++) {
    const width = cuts[row] * dx;
    if (width) ctx.rect(x + (rightward ? 0 : w - width), y + row * dy, width, dy + 0.5);
  }
  ctx.clip();
  ctx.drawImage(face, x, y, w, h);
  ctx.strokeStyle = '#ffffff82';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.stroke();
  for (let row = 0; row < cuts.length; row++) {
    const count = cuts[row];
    if (count === columns || !count) continue;
    const at = x + (rightward ? count : columns - count) * dx;
    ctx.fillStyle = color + '75';
    ctx.fillRect(at + (rightward ? -dx * 1.65 : 0), y + row * dy, dx * 1.65, dy + 0.25);
    ctx.fillStyle = '#ffffffcf';
    ctx.fillRect(at + (rightward ? -dx * 0.45 : 0), y + row * dy, dx * 0.45, dy + 0.25);
  }
  ctx.restore();
}

export function drawRinaSignal(
  ctx: CanvasRenderingContext2D,
  layout: RinaSecLayout,
  time: number,
  face: CanvasImageSource
) {
  const { live, deck, waiting, board } = layout;
  const returning = time < timing.newCueAt;
  const color = returning ? pink : mint;
  const leave = returning ? timing.oldLeaveAt : timing.newLeaveAt;
  const arrive = returning ? timing.oldArriveAt : timing.newArriveAt;
  const clock = progress(time, leave - 127, arrive);
  const charge = smooth(progress(time, leave - 175, leave - 30));
  const impact = smooth(progress(clock, 0.45, 0.86)) * (1 - progress(time, arrive, arrive + 135));
  const w = Math.min(live.width * 0.86, Math.max(waiting.height, live.width * 0.68));
  const h = (w * live.height) / live.width;
  const from = returning
    ? { ...live }
    : { x: cx(waiting) - w / 2, y: cy(waiting) - h / 2, width: w, height: h };
  const to = returning ? deck : live;
  const dx = cx(to) - cx(from);
  const movingRight = dx > 0;
  const sign = movingRight ? 1 : -1;
  const width = live.width,
    height = live.height;
  const columns = Math.max(10, Math.min(18, Math.round(width / 6)));
  const rows = Math.round(columns * 0.7);
  const countFrom = Array<number>(rows).fill(columns);
  const countTo = Array<number>(rows).fill(0);
  const arc =
    (layout.side === 'opponent' ? 1 : -1) *
    Math.min(board.height * 0.13, Math.abs(dx) * 0.26, board.width < 600 ? height * 0.68 : 120);
  const unit = width / columns;
  const lift = charge * Math.min(6, height * 0.09);
  from.y -= lift;
  const fade = returning ? 1 : progress(time, timing.newCueAt, timing.newCueAt + 105);
  ctx.save();
  light(
    ctx,
    cx(from),
    cy(from) + from.height * 0.24,
    width * 1.12,
    height * 1.27,
    color[0],
    charge * (1 - progress(clock, 0.22, 0.64)) * 0.52
  );
  light(ctx, cx(to), cy(to), width * 1.24, height * 1.44, color[0], impact * 0.52);
  const mid = smooth(progress(clock, 0.22, 0.78));
  const swell = Math.sin(mid * Math.PI);
  light(
    ctx,
    mix(cx(from), cx(to), mid),
    mix(cy(from), cy(to), mid) + arc * swell,
    width * 1.35,
    height * 0.93,
    color[0],
    swell * 0.36
  );
  // The pulse follows the real, visible edges. Only the public side of a
  // returned song is painted. The deck stays face down through the handoff.
  if (clock === 1) {
    countFrom.fill(0);
    countTo.fill(columns);
  } else if (clock > 0) {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const start = signalSweep(col, row, columns, rows);
        const q = progress(clock, start, start + 1 - spread);
        if (q <= 0) continue;
        countFrom[row]--;
        if (q >= 1) {
          countTo[row]++;
          continue;
        }
        const u = (col + 0.5) / columns,
          v = (row + 0.5) / rows - 0.5;
        const f = smooth(q),
          wave = Math.sin(Math.PI * f);
        const band = Math.sin(2 * Math.PI * f + v * 2.6) * wave;
        const x =
          mix(cx(from) + sign * (0.5 - u) * from.width, cx(to) + sign * (u - 0.5) * to.width, f) +
          band * width * 0.064;
        const y =
          mix(cy(from), cy(to), f) +
          arc * wave +
          v * mix(from.height, to.height, f) * (1 - 0.42 * wave) +
          band * height * 0.145;
        const depth = (row * 11 + col * 7) % 13;
        const size = unit * (0.69 + depth * 0.024 - wave * (depth % 3) * 0.12);
        const tint = color[depth % 4];
        const tail = (6 + Math.min(26, Math.abs(dx) * 0.048)) * wave;
        const tilt = Math.atan2(cy(to) - cy(from) + Math.cos(Math.PI * f) * arc * Math.PI, dx);
        ctx.fillStyle = color[0];
        ctx.globalAlpha = 0.24;
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
        ctx.fillStyle = tint;
        ctx.globalAlpha = 0.35 * wave;
        ctx.fillRect(
          x - size * 0.31 - Math.cos(tilt) * tail,
          y - size * 0.31 - Math.sin(tilt) * tail,
          size * 0.62,
          size * 0.62
        );
        ctx.globalAlpha = 0.98 - wave * (depth % 3) * 0.15;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
        if (depth % 4 === 0) light(ctx, x, y, size * 3, size * 3, color[1], 0.33);
      }
    }
  }
  screenFace(ctx, face, from, fade, movingRight, columns, countFrom, color[1]);
  if (!returning) screenFace(ctx, face, to, 1, movingRight, columns, countTo, color[1]);
  if (impact > 0) {
    const y = to.y + to.height * 0.9;
    light(ctx, cx(to), y, to.width * 0.98, unit * 2.7, color[1], impact * 0.48);
    light(ctx, cx(to), y, to.width * 0.66, unit * 0.64, '#ffffff', impact * 0.78);
  }
  ctx.restore();
}
