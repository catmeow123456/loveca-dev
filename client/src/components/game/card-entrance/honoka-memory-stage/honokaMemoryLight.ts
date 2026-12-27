import {
  center,
  mix,
  progress,
  smooth,
  type MemoryLayout,
  type HonokaMemoryCue,
  type MemoryCardFace,
} from './honokaMemoryTimeline';

export const ease = (t: number, start: number, len: number) => smooth(progress(t, start, len));
export const wave = (t: number, mid: number, width: number) =>
  Math.exp(-((t - mid) * (t - mid)) / (width * width));
const limit = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b));
type Point = { x: number; y: number };
export type ImagePlan = {
  face: MemoryCardFace;
  start: Point;
  ctrl: Point;
  end: Point;
  width: number;
  height: number;
  spread: number;
  initial: number;
  offset: number;
};

export function planHonokaMemory(cue: HonokaMemoryCue, layout: MemoryLayout, pixelRatio = 1) {
  const { member, board: b, success, memoryPositions } = layout;
  const count = cue.memories.length;
  const compact = b.width < 768,
    tiny = b.height < 455 || b.width < 355;
  // Very short landscape tables can scroll the member row out of the viewport.
  // In that case the public rewards carry the light. Never outline a blank slot.
  const horizon = b.width >= 520 && b.height < 464;
  const folded =
    horizon && (compact || member.y < b.y + 48 || member.y + member.height > b.y + b.height - 5);
  const midX = b.x + b.width / 2;
  const midY = b.y + (compact ? Math.min(b.height - 124, b.height * 0.63) : b.height * 0.64);
  const a = folded ? { x: midX, y: midY } : center(member);
  const fromEdge = folded && compact;
  const origin = fromEdge ? { x: b.x - 18, y: midY - 38 } : center(success);
  // On a phone the member row is above the discard pile. The stage is vertically mirrored on the far side.
  const minY = b.y + (compact ? 69 : 51),
    maxY = b.y + b.height - (compact ? 67 : 37);
  const above = member.y - minY,
    below = maxY - member.y - member.height;
  const sign = folded || above > below ? -1 : 1;
  const inner = folded ? a.y + 22 : sign === 1 ? member.y + member.height : member.y;
  const room = Math.max(0, sign === 1 ? below : above);
  const scale = folded
    ? limit(b.height / 350, 0.76, 1)
    : limit(Math.min((b.width - 12) / 286, room / 144), 0.74, 1);
  // The two badges occupy about 288 CSS px before scaling, even on a 320px phone.
  const half = Math.min(151 * scale, b.width / 2 - 4);
  const labelX = limit(a.x, b.x + half + 4, b.x + b.width - half - 4);
  const labelY = folded ? a.y : inner + sign * ((tiny ? 25 : 32) * scale);
  const ratio = Math.max(1 / 1.4, ...cue.memories.map((f) => (f.landscape ? 1 / 1.4 : 1.4)));
  const narrowWidth =
    (b.width - (compact ? Math.min(116, b.width * 0.3) : 60)) / (count * 1.034 + 0.225);
  const maxWidth = Math.min(
    count > 2 ? 136 : compact ? 122 : 181,
    b.height * (compact ? 0.198 : 0.259)
  );
  const width = folded
    ? Math.min(
        126,
        (b.width - 80) / (count * 1.1 + 0.1),
        Math.max(60, (midY - b.y - 87) / ratio),
        b.height * 0.34
      )
    : Math.max(24, Math.min(maxWidth, (room - 67 * scale - 7) / ratio, narrowWidth));
  const gap = width * 1.073;
  const bandX = gap * (count - 1) * 0.5 + width * 0.5;
  const x = limit(
    a.x,
    compact ? Math.max(success.x + success.width + bandX + 3, b.x + bandX + 13) : b.x + bandX + 12,
    b.x + b.width - bandX - 13
  );
  const cx = folded ? midX : limit(x, b.x + bandX + 8, b.x + b.width - bandX - 8);
  const nearer = labelY + sign * (scale * 25 + 12);
  const faces = cue.memories.map((face, i): ImagePlan => {
    const r = memoryPositions?.[i] ?? success,
      start = fromEdge ? origin : center(r);
    const height = width * (face.landscape ? 1 / 1.4 : 1.4);
    const spread = i - (count - 1) * 0.5;
    const end = { x: cx + gap * spread, y: nearer + sign * (height * 0.5 + Math.abs(spread) * 4) };
    const offset = 35 + i * 48;
    const arc = Math.min(compact ? 46 : 106, Math.hypot(end.x - start.x, end.y - start.y) * 0.3);
    const ctrl = {
      x: mix(start.x, end.x, 0.47) + spread * (compact ? 44 : 54),
      y: limit(mix(start.y, end.y, 0.68) + sign * arc * (0.84 + spread * 0.22), minY + 8, maxY - 8),
    };
    return {
      face,
      start,
      ctrl,
      end,
      width,
      height,
      spread,
      offset,
      initial: Math.min(r.width / width, 0.85),
    };
  });
  const unit = limit(Math.min(member.width / 103, b.width / 580), 0.63, 1.27);
  const lens = { x: a.x, y: a.y - sign * member.height * 0.03 };
  const margin = compact ? 76 : 142;
  const xs = [
    a.x - 178 * unit,
    a.x + 178 * unit,
    origin.x,
    ...faces.flatMap((f) => [f.start.x, f.ctrl.x, f.end.x]),
  ];
  const ys = [a.y, origin.y, ...faces.flatMap((f) => [f.start.y, f.ctrl.y, f.end.y])];
  const left = Math.max(b.x, Math.min(...xs) - margin),
    top = Math.max(b.y, Math.min(...ys) - margin);
  const right = Math.min(b.x + b.width, Math.max(...xs) + margin),
    bottom = Math.min(b.y + b.height, Math.max(...ys) + margin);
  const field = {
    x: Math.floor(left),
    y: Math.floor(top),
    width: Math.ceil(right - left + 1),
    height: Math.ceil(bottom - top + 1),
  };
  const density = Math.min(
    pixelRatio || 1,
    compact ? 1.33 : 1.13,
    Math.sqrt(360000 / (field.width * field.height))
  );
  return {
    folded,
    badgeEdge: (cue.heartGranted && cue.scoreGranted ? 125 : cue.scoreGranted ? 65 : 55) * scale,
    fromEdge,
    lit: cue.scoreGranted || cue.heartGranted,
    b,
    member,
    origin,
    a,
    sign,
    faces,
    cx,
    inner,
    unit,
    compact,
    field,
    density,
    lens,
    labelX,
    labelY,
    scale,
    tiny,
  };
}
export type Plan = ReturnType<typeof planHonokaMemory>;
export function along(f: ImagePlan, t: number): Point {
  const q = 1 - t;
  return {
    x: q * q * f.start.x + 2 * q * t * f.ctrl.x + t * t * f.end.x,
    y: q * q * f.start.y + 2 * q * t * f.ctrl.y + t * t * f.end.y,
  };
}
export const flight = (f: ImagePlan, t: number) => {
  const u = progress(t, f.offset, 482);
  return u * u * (2.91 - 1.91 * u);
};
type C = CanvasRenderingContext2D;
function glow(
  c: C,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  alpha: number,
  turn = 0
) {
  if (alpha < 0.01 || w <= 0 || h <= 0) return;
  c.save();
  c.translate(x, y);
  if (turn) c.rotate(turn);
  c.scale(w, h);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(0.4, color + '7d');
  g.addColorStop(1, color + '00');
  c.globalAlpha = Math.min(1, alpha);
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
function flash(c: C, x: number, y: number, r: number, tint: string, a: number, angle: number) {
  if (a < 0.025) return;
  glow(c, x, y, r * 0.97, r * 0.97, tint, a * 0.52);
  c.save();
  c.globalAlpha = Math.min(1, a);
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = '#fffde2';
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    const len = i % 2 ? r * 0.59 : r;
    c.lineTo(len, 0);
    c.quadraticCurveTo(r * 0.086, r * 0.059, 0, 0.73 * r);
    c.rotate(Math.PI / 2);
  }
  c.closePath();
  c.fill();
  c.restore();
}
const glints = Array.from({ length: 21 }, (_, i) => ({
  r: 0.5 + 0.5 * Math.cos(i * 34.14),
  u: 0.5 + 0.5 * Math.sin(i * 5.4 + 20),
  tint: ['#ffb660', '#95dcff', '#ffd598', '#ffa4bd'][i % 4],
  tilt: i * 0.84,
  side: i % 2 ? -1 : 1,
}));
/** One bounded 2D light pass. Cards, grants and enamel details are native surfaces. */
export function illuminate(c: C, p: Plan, t: number) {
  const { field, density, faces, sign, origin, member, a, unit: u, inner, cx, labelY, compact } = p;
  c.setTransform(density, 0, 0, density, -field.x * density, -field.y * density);
  c.clearRect(field.x, field.y, field.width + 1, field.height + 1);
  c.globalCompositeOperation = 'lighter';
  const start = wave(t, 161, 148),
    focus = wave(t, 688, 180),
    hold = ease(t, 300, 300) * (1 - ease(t, 1100, 278));
  const beam = wave(t, 563, 203);
  if (!p.fromEdge) glow(c, origin.x, origin.y, u * 147, u * 121, '#fe954b', 0.66 * start);
  if (!p.fromEdge) glow(c, origin.x, origin.y, 140 * u, 9 * u, '#fff0b3', 0.93 * start, -0.18);
  glow(c, cx, labelY + sign * 27, 268 * u, 91 * u, '#ff8742', beam * 0.39 + hold * 0.23);
  for (const [i, f] of faces.entries()) {
    const tint = i % 2 ? '#80dbff' : '#ffb745';
    const v = flight(f, t),
      width = f.width * 0.5;
    const peak = ease(t, f.offset, 92) * (1 - ease(t, f.offset + 380, 257));
    const pos = along(f, v);
    if (peak > 0.02) {
      glow(c, pos.x, pos.y, width * 1.85, width * 1.25, tint, 0.4 * peak, -0.12);
      for (let n = 0; n < 5; n++) {
        const point = (h: number, j: number) => {
          const q = along(f, h);
          const k = (j - 2) * Math.sin(h * Math.PI) * 10 * u;
          return { x: q.x + Math.sin(h * 4) * k * 0.49, y: q.y + sign * k };
        };
        c.beginPath();
        const extent = Math.max(0.01, v * 0.86 + 0.08);
        for (let k = 0; k <= 14; k++) {
          const q = point(Math.max(0, v - (extent * k) / 14), n);
          if (!k) c.moveTo(q.x, q.y);
          else c.lineTo(q.x, q.y);
        }
        c.globalAlpha = peak * [0.13, 0.46, 0.3, 0.61, 0.2][n];
        c.strokeStyle = [tint, '#fff3c3', tint, '#ffeba3', '#b5eaff'][n];
        c.lineWidth = u * [9, 1.55, 3, 0.88, 5][n];
        c.stroke();
        c.globalAlpha = 1;
        if (n % 2) {
          const q = point(Math.max(0, v - 0.14 * n), n);
          flash(c, q.x, q.y, (n === 1 ? 16 : 7) * u, tint, peak, -0.18 + n * 0.16);
        }
      }
    }
    const bend = wave(t, 556 + i * 65, 155);
    if (bend > 0.01 || hold > 0.08) {
      const peakX = f.end.x,
        peakY = f.end.y - sign * f.height * 0.45;
      const tipX = a.x + member.width * 0.28 * Math.sign(f.spread);
      const receiver = p.lit ? inner : labelY;
      const flare = c.createLinearGradient(peakX, peakY, tipX, receiver);
      flare.addColorStop(0, tint + 'ea');
      flare.addColorStop(0.44, tint + '3a');
      flare.addColorStop(0.8, '#ffe28973');
      flare.addColorStop(1, '#fffcd4');
      for (let k = 0; k < 6; k++) {
        const l = (k - 2.5) / 3;
        c.fillStyle = flare;
        c.globalAlpha = (bend * 0.92 + hold * 0.4) * (k % 2 ? 0.31 : 0.16);
        c.beginPath();
        c.moveTo(peakX + l * width, peakY);
        c.lineTo(peakX + l * width + width * (k % 2 ? 0.08 : 0.49), peakY);
        c.lineTo(tipX + member.width * 0.13 * l, receiver);
        c.closePath();
        c.fill();
      }
      c.globalAlpha = 1;
      glow(c, peakX, peakY, width * 1.39, 11 * u, tint, 0.72 * bend);
      flash(c, peakX + width * (i ? 0.83 : -0.67), peakY, 21 * u, tint, bend, 0.13);
    }
  }
  if (!p.lit || focus + hold < 0.013) return;
  const edge = p.folded ? p.badgeEdge : member.width * 0.5;
  glow(c, a.x, inner, 170 * u, 108 * u, '#ff8133', 0.4 * focus + 0.09 * hold);
  glow(c, a.x, inner, 178 * u, 8 * u, '#ffffcd', 0.745 * focus + 0.13 * hold, -0.01);
  for (const side of [-1, 1]) {
    const x = a.x + side * edge,
      tint = side < 0 ? '#ffab57' : '#83ccff';
    glow(c, x, a.y, 22 * u, member.height * 0.72, tint, focus * 0.67 + hold * 0.18);
    glow(c, x, inner, 68 * u, 46 * u, tint, focus * 0.49 + hold * 0.12);
    flash(c, x, inner, 32 * u, '#fff4b6', focus * 0.98, 0.095);
  }
  for (const g of glints) {
    const time = progress(t, 422 + g.r * 305, 603);
    if (!time || time === 1) continue;
    const x = a.x + g.side * (edge + u * (18 + g.u * (compact ? 72 : 119) + time * 27));
    const y = a.y + u * ((g.r - 0.53) * 108 - 48 * time);
    const shine = Math.sin(time * Math.PI) ** 1.3;
    if (g.u < 0.75)
      flash(c, x, y, u * (2.8 + 7.8 * g.r), g.tint, shine * 0.93, g.tilt + time * 0.75);
    else glow(c, x, y, (6 + 12 * g.r) * u, (6 + 12 * g.r) * u, g.tint, 0.71 * shine);
  }
  c.globalAlpha = 1;
}
