import { drawRinaSignal, rinaScreen } from './rinaSignal';
import { entranceTimeline } from '@/lib/cardEntranceTimeline';
import { getLandingFlightFrame } from '@/lib/cardEntranceLanding';
import { appendCardFrame, type MemberFrame } from '@/lib/cardFrame';
import { drawFlightPrint, flightFrame } from '@/lib/memberFlight';
import {
  clamp,
  easeOut,
  progress,
  rinaSecFrame,
  rinaSecTiming as timing,
  smooth,
  type RinaSecScene,
} from './rinaSecTimeline';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  frame?: MemberFrame;
}
export interface RinaSecLayout {
  board: Rect;
  member: Rect;
  live: Rect;
  deck: Rect;
  waiting: Rect;
  otherLives?: readonly Rect[];
  memberRotation?: number;
  side?: 'self' | 'opponent';
}
export interface RinaSecImages {
  member: HTMLImageElement;
  oldLive: CanvasImageSource;
  newLive: CanvasImageSource;
}
type Point = { x: number; y: number };
const center = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const pink = '#ffabd9',
  mint = '#b8f9ec';
function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 6) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function curve(a: Point, b: Point, p: number, lift: number): Point {
  return { x: mix(a.x, b.x, p), y: mix(a.y, b.y, p) - Math.sin(p * Math.PI) * lift };
}
function glow(ctx: CanvasRenderingContext2D, p: Point, size: number, color: string, alpha: number) {
  ctx.save();
  ctx.globalAlpha *= clamp(alpha);
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(1, size));
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = g;
  ctx.fillRect(p.x - size, p.y - size, size * 2, size * 2);
  ctx.restore();
}

/** A dot-matrix face in a bevelled physical board; no raster asset or character repaint. */
function faceBoard(
  ctx: CanvasRenderingContext2D,
  p: Point,
  width: number,
  expression: 'work' | 'happy' | 'switch' | 'connect',
  charge: number,
  opacity: number,
  beat = 0
) {
  if (opacity <= 0) return;
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(p.x, p.y);
  const w = width,
    h = width * 0.66;
  ctx.shadowColor = '#030714b0';
  ctx.shadowBlur = w * 0.12;
  ctx.shadowOffsetY = w * 0.045;
  const edge = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  edge.addColorStop(0, '#fff6fa');
  edge.addColorStop(0.46, '#dbd6e7');
  edge.addColorStop(0.7, '#f7f1fb');
  edge.addColorStop(1, '#8e91ae');
  ctx.fillStyle = edge;
  rounded(ctx, -w / 2, -h / 2, w, h, w * 0.07);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#141b2a';
  rounded(ctx, -w * 0.454, -h * 0.423, w * 0.908, h * 0.846, w * 0.043);
  ctx.fill();
  ctx.strokeStyle = '#ffbcdf70';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  const cell = w / 34,
    top = -h * 0.34;
  for (let y = 0; y < 15; y++)
    for (let x = 0; x < 29; x++) {
      ctx.fillStyle = '#a6b0cf12';
      ctx.fillRect((x - 14.5) * cell, top + y * cell, cell * 0.46, cell * 0.46);
    }
  const dots: [number, number][] = [];
  if (expression === 'switch') {
    // Two opposed arrows make the board's intent readable before either card moves.
    for (let x = -8; x <= 8; x++) dots.push([x, -3], [x, 4]);
    for (let i = 1; i <= 3; i++)
      dots.push([8 - i, -3 - i], [8 - i, -3 + i], [-8 + i, 4 - i], [-8 + i, 4 + i]);
  } else if (expression === 'connect') {
    for (let x = 0; x < 6; x++) for (let y = -5 + x; y <= 5 - x; y++) dots.push([-10 + x, y]);
    for (let x = 0; x < 4; x++) {
      const height = Math.round(2 + (Math.sin(beat + x * 0.9) + 1) * 3);
      for (let y = 0; y < height; y++) dots.push([1 + x * 3, 5 - y]);
    }
  } else if (expression === 'happy') {
    for (const ox of [-8, 5]) for (let i = 0; i < 5; i++) dots.push([ox + i, -Math.min(i, 4 - i)]);
    for (let i = -3; i <= 3; i++) dots.push([i, 4 + (Math.abs(i) < 3 ? 1 : 0)]);
  } else {
    for (const ox of [-7, 6]) for (let y = -2; y <= 1; y++) dots.push([ox, y]);
    for (let i = -3; i <= 3; i++) dots.push([i, 5]);
  }
  if (expression === 'work' || expression === 'happy')
    dots.push([-11, 3], [-10, 4], [10, 4], [11, 3]);
  const dotColor = expression === 'connect' ? mint : pink;
  const count = Math.ceil(charge * dots.length);
  for (const [i, dot] of dots.entries()) {
    if (i >= count) continue;
    ctx.fillStyle = dotColor;
    ctx.shadowColor = dotColor;
    ctx.shadowBlur = cell * 1.5;
    ctx.fillRect(dot[0] * cell, dot[1] * cell - cell * 1.6, cell * 0.85, cell * 0.85);
  }
  ctx.shadowBlur = 0;
  const sheen = ctx.createLinearGradient(-w / 2, -h / 2, w / 3, h / 2);
  sheen.addColorStop(0, '#ffffff1c');
  sheen.addColorStop(0.52, '#ffffff00');
  ctx.fillStyle = sheen;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.restore();
  ctx.fillStyle = charge >= 1 ? mint : '#8b8295';
  rounded(ctx, w * 0.31, h * 0.447, w * 0.065, 2, 1);
  ctx.fill();
  ctx.restore();
}

function card(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  p: Point,
  width: number,
  height: number,
  lift = 0,
  rotation = 0,
  frame?: MemberFrame
) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(rotation);
  ctx.shadowColor = '#020613b0';
  ctx.shadowBlur = 3 + lift * 18;
  ctx.shadowOffsetY = 2 + lift * 10;
  ctx.fillStyle = '#121728';
  ctx.beginPath();
  appendCardFrame(ctx, -width / 2, -height / 2, width, height, 4, frame);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.save();
  ctx.clip();
  drawFlightPrint(ctx, image, width, height, frame);
  const sheen = ctx.createLinearGradient(-width / 2, -height / 2, width / 2, height / 2);
  sheen.addColorStop(0, `rgba(250,244,255,${lift * 0.22})`);
  sheen.addColorStop(0.5, '#ffffff00');
  sheen.addColorStop(1, `rgba(24,17,54,${lift * 0.18})`);
  ctx.fillStyle = sheen;
  ctx.fillRect(-width / 2, -height / 2, width, height);
  ctx.restore();
  ctx.strokeStyle = '#edceef80';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.restore();
}

/** Three hollow dot-matrix fronts carry the board's command without filling the card face. */
function boardRipple(
  ctx: CanvasRenderingContext2D,
  origin: Point,
  target: Point,
  t: number,
  color: string,
  cardWidth: number
) {
  if (t <= 0 || t >= 1) return;
  const lift = Math.min(38, Math.abs(target.x - origin.x) * 0.14 + 12);
  const width = Math.min(76, Math.max(36, cardWidth * 0.54));
  const spacing = Math.max(4.5, width / 11);
  const size = Math.max(2.4, spacing * 0.57);
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  for (let layer = 2; layer >= 0; layer--) {
    const p = t * 1.5 - layer * 0.2;
    if (p <= 0 || p >= 1) continue;
    const point = curve(origin, target, p, lift);
    const tangent = Math.atan2(
      target.y - origin.y - Math.cos(p * Math.PI) * Math.PI * lift,
      target.x - origin.x
    );
    const span = width * (0.22 + 0.78 * easeOut(progress(p, 0, 0.7)));
    const halfDots = Math.max(2, Math.floor(span / spacing / 2));
    const alpha = progress(p, 0, 0.1) * (1 - progress(p, 0.82, 1));
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(tangent);
    for (let band = 2; band >= 0; band--) {
      for (let i = -halfDots; i <= halfDots; i++) {
        const u = i / halfDots;
        // A convex front and two dimmer dotted rows create thickness, not a solid beam.
        if (band === 2 && Math.abs(i) % 2 === 1) continue;
        const x = -u * u * span * 0.23 - band * spacing * 0.8;
        const y = i * spacing;
        const edge = 1 - Math.pow(Math.abs(u), 3) * 0.45;
        ctx.globalAlpha = alpha * edge * [0.95, 0.42, 0.16][band];
        ctx.shadowBlur = band === 0 ? size * 2.2 : 0;
        const dot = size * (band === 0 ? 1 : 0.78);
        ctx.fillRect(x - dot / 2, y - dot / 2, dot, dot);
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

/** Two shared beats at the borders acknowledge a completed swap, leaving both faces clear. */
function syncBorder(ctx: CanvasRenderingContext2D, rect: Rect, t: number) {
  if (t <= 0 || t >= 1) return;
  const beat = Math.pow(Math.sin((t % 0.5) * Math.PI * 2), 1.5);
  const gap = 4 + beat * 2;
  ctx.save();
  ctx.globalAlpha = beat * 0.8;
  ctx.strokeStyle = mint;
  ctx.shadowColor = mint;
  ctx.shadowBlur = 5 * beat;
  ctx.lineWidth = 1.4;
  rounded(ctx, rect.x - gap, rect.y - gap, rect.width + gap * 2, rect.height + gap * 2, 6);
  ctx.stroke();
  ctx.fillStyle = mint;
  const step = 9;
  for (let x = 7; x < rect.width; x += step) {
    ctx.fillRect(rect.x + x, rect.y - gap - 1.5, 3, 3);
    ctx.fillRect(rect.x + x, rect.y + rect.height + gap - 1.5, 3, 3);
  }
  for (let y = 7; y < rect.height; y += step) {
    ctx.fillRect(rect.x - gap - 1.5, rect.y + y, 3, 3);
    ctx.fillRect(rect.x + rect.width + gap - 1.5, rect.y + y, 3, 3);
  }
  ctx.restore();
}

function cornerMarks(ctx: CanvasRenderingContext2D, rect: Rect, color: string, opacity: number) {
  ctx.save();
  ctx.globalAlpha *= clamp(opacity);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  const gap = 5,
    len = 10;
  // Follow both adjacent edges while keeping each LED bracket ten screen pixels long.
  const corners = rect.frame?.corners ?? [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const points = corners.map(({ x, y }) => ({
    x: rect.x - gap + x * (rect.width + 2 * gap),
    y: rect.y - gap + y * (rect.height + 2 * gap),
  }));
  points.forEach(({ x, y }, i) => {
    const tip = (p: Point) => {
      const scale = len / Math.max(1, Math.hypot(p.x - x, p.y - y));
      return { x: x + (p.x - x) * scale, y: y + (p.y - y) * scale };
    };
    const start = tip(points[(i + 3) % 4]);
    const end = tip(points[(i + 1) % 4]);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(x, y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  });
  ctx.restore();
}

/** Identical LED lead-in on the legacy and the staged portraits. */
export function drawRinaConnection(ctx: CanvasRenderingContext2D, board: Rect, time: number) {
  const c = { x: board.x + board.width * 0.5, y: board.y + board.height * 0.42 };
  const size = Math.min(235, board.width * 0.44);
  if (time < 1050) {
    const open = easeOut(progress(time, 0, 220)),
      dissolve = smooth(progress(time, 550, 980));
    ctx.save();
    ctx.fillStyle = `rgba(12,17,31,${0.38 * open * (1 - dissolve)})`;
    ctx.fillRect(board.x, board.y, board.width, board.height);
    ctx.restore();
    glow(ctx, c, size, '#d795d94d', open * (1 - dissolve));
    faceBoard(
      ctx,
      c,
      size * (0.94 + open * 0.06),
      time < 330 ? 'work' : 'happy',
      progress(time, 80, 300),
      open * (1 - dissolve)
    );
    for (let i = 0; i < 30; i++) {
      const p = progress(time, 510 + (i % 6) * 15, 1020 + (i % 6) * 15);
      const side = i % 2 ? -1 : 1,
        row = Math.floor(i / 2) - 7;
      const x = c.x + side * (size * 0.46 + easeOut(p) * size * 0.52);
      const y = c.y + row * size * 0.04 + Math.sin(p * Math.PI) * row * 2;
      ctx.save();
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.72;
      ctx.fillStyle = i % 3 ? pink : mint;
      ctx.fillRect(x, y, 3 + (i % 3), 3 + (i % 3));
      ctx.restore();
    }
  }
}
export function drawRinaSec(
  ctx: CanvasRenderingContext2D,
  scene: RinaSecScene,
  time: number,
  reduced: boolean,
  layout: RinaSecLayout,
  images: RinaSecImages
) {
  const { board, member, live, deck, waiting } = layout;
  const frame = rinaSecFrame(scene, time, reduced),
    m = center(member),
    l = center(live);
  if (reduced) {
    cornerMarks(ctx, scene === 'entrance' ? member : live, pink, 1 - progress(time, 120, 240));
    return;
  }
  if (scene === 'entrance') {
    const c = { x: board.x + board.width * 0.5, y: board.y + board.height * 0.42 };
    drawRinaConnection(ctx, board, time);
    const flightStart = timing.portraitAt + entranceTimeline.landingAt;
    if (time >= flightStart && !frame.memberVisible) {
      const f = getLandingFlightFrame(
        time - flightStart,
        entranceTimeline.travel,
        entranceTimeline.press
      );
      const scale = 1 + 0.6 * f.height;
      card(
        ctx,
        images.member,
        { x: mix(c.x, m.x, f.path), y: mix(c.y, m.y, f.path) },
        (layout.memberRotation ? member.height : member.width) * scale,
        (layout.memberRotation ? member.width : member.height) * scale,
        f.height,
        (layout.memberRotation ?? 0) * f.path - 0.075 * f.height,
        flightFrame(member.frame, f.path, !!layout.memberRotation)
      );
    }
    if (frame.memberVisible) {
      const p = progress(time, flightStart + entranceTimeline.flight, timing.entrance);
      cornerMarks(ctx, member, pink, 1 - p);
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.5;
      ctx.strokeStyle = mint;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, member.width * (0.45 + easeOut(p) * 1.2), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }
  const bpos = rinaScreen(layout);
  const bw = bpos.w;
  const oldPart = time < timing.newCueAt;
  const glowColor = oldPart ? '#ff6fba' : '#36eccf';
  const localTime = oldPart ? time : time - timing.newCueAt;
  const boardAlpha =
    progress(localTime, 0, 120) *
    (1 -
      progress(
        time,
        oldPart ? timing.newCueAt - 110 : timing.live - 94,
        oldPart ? timing.newCueAt : timing.live
      ));
  // Keep the opaque screen in front of the signal, especially in a narrow row.
  const flash = Math.sin(Math.PI * progress(localTime, 336, oldPart ? 1010 : 1015));
  const edge = { x: m.x, y: layout.side === 'opponent' ? member.y + member.height : member.y };
  glow(ctx, edge, member.width * 0.92, glowColor, boardAlpha * (0.21 + flash * 0.18));
  glow(ctx, bpos, bw * 0.94, glowColor, boardAlpha * (0.26 + flash * 0.37));
  drawRinaSignal(ctx, layout, time, oldPart ? images.oldLive : images.newLive);
  cornerMarks(ctx, member, oldPart ? pink : mint, (1 - progress(localTime, 120, 400)) * 0.7);
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.globalAlpha = boardAlpha * 0.55;
    ctx.fillStyle = oldPart ? pink : mint;
    ctx.fillRect(
      m.x - 1,
      layout.side === 'opponent' ? member.y + member.height + 1 + i * 4 : member.y - 3 - i * 4,
      2,
      2
    );
    ctx.restore();
  }
  const expression =
    time >= timing.newArriveAt + 220
      ? 'happy'
      : oldPart
        ? time < 140
          ? 'work'
          : 'switch'
        : 'connect';
  const sourceCenter = oldPart ? l : center(waiting);
  const dx = sourceCenter.x - bpos.x,
    dy = sourceCenter.y - bpos.y;
  const toEdge = Math.max(1, Math.abs(dx) / (bw * 0.48), Math.abs(dy) / (bw * 0.32));
  const origin = { x: bpos.x + dx / toEdge, y: bpos.y + dy / toEdge };
  const source = { x: sourceCenter.x - dx * 0.05, y: sourceCenter.y - dy * 0.05 };
  const cueStart = oldPart ? timing.oldCueAt : timing.newCueAt + 100;
  const leaveAt = oldPart ? timing.oldLeaveAt : timing.newLeaveAt;
  boardRipple(
    ctx,
    origin,
    source,
    progress(time, cueStart, leaveAt),
    oldPart ? pink : mint,
    live.width
  );
  // Draw the physical board in front of the expanding wave's trailing dots.
  faceBoard(ctx, bpos, bw, expression, 1, boardAlpha, (time - timing.newCueAt) / 130);

  ctx.save();
  ctx.globalAlpha = boardAlpha * (0.56 + flash * 0.42);
  ctx.shadowBlur = 6;
  ctx.shadowColor = glowColor;
  ctx.strokeStyle = oldPart ? pink : mint;
  ctx.lineWidth = 1.5;
  rounded(ctx, bpos.x - bw * 0.457, bpos.y - bw * 0.28, bw * 0.914, bw * 0.56, bw * 0.042);
  ctx.stroke();
  ctx.restore();

  if (time >= timing.oldArriveAt && oldPart)
    cornerMarks(ctx, deck, pink, 1 - progress(time, timing.oldArriveAt, timing.newCueAt));
  if (frame.newLiveVisible) {
    const landed = progress(time, timing.newArriveAt, timing.newArriveAt + 280);
    cornerMarks(ctx, live, mint, 1 - landed);
    const acknowledgement = progress(time, timing.newArriveAt, timing.newArriveAt + 220);
    syncBorder(ctx, live, acknowledgement);
    syncBorder(
      ctx,
      { x: bpos.x - bw / 2, y: bpos.y - bw * 0.33, width: bw, height: bw * 0.66 },
      acknowledgement
    );
  }
}
