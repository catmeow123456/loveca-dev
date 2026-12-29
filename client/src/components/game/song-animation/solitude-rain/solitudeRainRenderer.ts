import { effectPixelRatio } from '@/lib/effectPixelRatio';
import { appendCardFrame } from '@/lib/cardFrame';
import { SOLITUDE_RAIN_DURATION, SOLITUDE_RAIN_SCORE_AT } from '@/lib/solitudeRain';
import {
  beamGeometry,
  centerX,
  centerY,
  ease,
  lightAt,
  rainCue,
  rainField,
  rainThreads,
  type RainCue,
  type RainField,
  type Beams,
  type RainThreads,
  type Rect,
} from './rainField';

type Context = CanvasRenderingContext2D;
const RED = '#ff1e48',
  BLUE = '#1786ff',
  VIOLET = '#9734ff';
const tau = Math.PI * 2;

function bloom(
  g: Context,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  alpha: number
) {
  if (alpha <= 0) return;
  g.save();
  g.translate(x, y);
  g.scale(w, h);
  const gradient = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.33, color + '8a');
  gradient.addColorStop(0.65, color + '29');
  gradient.addColorStop(1, color + '00');
  g.globalAlpha *= alpha;
  g.fillStyle = gradient;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

function outline(g: Context, r: Rect, pad = 0) {
  appendCardFrame(
    g,
    r.left - pad,
    r.top - pad,
    r.width + pad * 2,
    r.height + pad * 2,
    Math.min(8, r.width * 0.057),
    r.frame
  );
}

/** Shafts cross the whole play surface before coming into focus at the sleeve.
 * The lateral falloff and the droplets share the same shear and landing point. */
function shaft(g: Context, field: RainField, beam: Beams, cue: RainCue, side: -1 | 1) {
  const { edge, x, direction, scale, reach } = field;
  const tone = side < 0 ? RED : BLUE;
  const foot = x + side * beam.halfGap;
  g.save();
  g.transform(1, 0, side * beam.slope, direction, foot, edge);
  const length = reach * 1.32;
  bloom(g, 0, length * 0.39, beam.radius * 2.22, length * 0.71, tone, cue.split * 0.43);
  bloom(g, 0, length * 0.36, beam.radius * 0.87, length * 0.61, tone, cue.split * 0.34);
  bloom(
    g,
    0,
    scale * 0.49,
    beam.radius * 0.38,
    scale * 1.15,
    side < 0 ? '#ff8999' : '#8addff',
    cue.split * 0.31
  );
  // A wide cold trace survives while the two pools combine.
  bloom(g, 0, length * 0.38, beam.radius * 1.38, length * 0.67, VIOLET, cue.violet * 0.33);
  g.restore();
  bloom(g, foot, edge, scale * 1.31, scale * 0.93, tone, cue.split * 0.87);
  bloom(
    g,
    foot,
    edge,
    scale * 0.64,
    scale * 0.056,
    side < 0 ? '#ffb1bb' : '#bdedff',
    cue.split * 0.95
  );
}

/** The theatre around the print is darker than the print. The target remains
 * the original interactive surface, including different printings and poses. */
function illuminate(g: Context, f: RainField, b: Beams, c: RainCue, nearby: readonly Rect[]) {
  if (!c.lights) return;
  const { x, edge, scale } = f;
  shaft(g, f, b, c, -1);
  shaft(g, f, b, c, 1);
  const v = c.violet;
  bloom(g, x, edge, scale * 1.52, scale * 1.14, VIOLET, v * 0.99);
  bloom(g, x, edge, scale * 0.98, scale * 0.62, '#c251ff', v * 0.85);
  bloom(g, x, edge, scale * 0.62, scale * 0.15, '#f5c6ff', v * 0.91);
  bloom(g, x, edge, scale * 1.08, 3, '#fff8ff', v);

  // Glancing illumination catches the edges of the actual neighbouring cards.
  for (const r of nearby) {
    const dx = centerX(r) - x;
    const distance = Math.hypot(dx, centerY(r) - f.y);
    const reflected = 1 - ease((distance / scale - 1.13) / 2.72);
    if (!reflected) continue;
    const rim = dx < 0 ? r.left + r.width : r.left;
    const color = dx < 0 ? '#ff879c' : '#71dfff';
    const intensity = reflected * c.split;
    g.save();
    g.beginPath();
    outline(g, r);
    g.clip();
    bloom(g, rim, centerY(r), r.width * 0.55, r.height * 0.89, color, intensity * 0.51);
    bloom(g, rim, centerY(r), 6, r.height * 0.86, color, intensity);
    bloom(g, rim, centerY(r), r.width * 0.62, r.height, '#cb80ff', reflected * c.violet * 0.59);
    bloom(g, rim, centerY(r), 6, r.height * 0.87, '#f6bdff', reflected * c.violet);
    g.restore();
  }
}

function reflections(g: Context, target: Rect, f: RainField, b: Beams, c: RainCue, ms: number) {
  const { edge, x, scale } = f;
  const left = target.left,
    right = left + target.width;
  g.save();
  g.beginPath();
  outline(g, target);
  g.clip();
  for (const side of [-1, 1]) {
    const foot = x + side * b.halfGap;
    bloom(g, foot, edge, scale * 0.81, scale * 0.64, side < 0 ? RED : BLUE, c.split * 0.32);
  }
  bloom(g, x, edge, scale * 1.41, scale * 0.61, VIOLET, c.violet * 0.31);
  const sweep = ease((ms - 995) / 391);
  if (c.lights && sweep > 0 && sweep < 1) {
    const at = left + (sweep * 1.65 - 0.325) * target.width;
    const sheen = g.createLinearGradient(
      at - scale * 0.13,
      edge,
      at + scale * 0.13,
      edge + scale * 0.09
    );
    sheen.addColorStop(0, '#fff0');
    sheen.addColorStop(0.58, '#faffff');
    sheen.addColorStop(1, '#fff0');
    g.globalAlpha = 0.14 * Math.sin(sweep * Math.PI);
    g.fillStyle = sheen;
    g.fillRect(left, target.top, target.width, target.height);
  }
  g.restore();
  const light = c.confluence;
  const rim = g.createLinearGradient(left, 0, right, 0);
  rim.addColorStop(0, '#ff547a');
  rim.addColorStop(0.5, '#fff3ff');
  rim.addColorStop(1, '#49baff');
  g.save();
  g.beginPath();
  outline(g, target, 0.5);
  g.strokeStyle = rim;
  g.globalAlpha = c.split * (1 - light) * 0.93;
  g.lineWidth = 2.2;
  g.stroke();
  g.strokeStyle = '#dc9cff';
  g.globalAlpha = c.violet;
  g.stroke();
  g.restore();
  bloom(g, x, edge, scale * 0.77, 2.2, '#faf1ff', c.violet);
}

function rainfall(
  g: Context,
  ms: number,
  board: Rect,
  drops: RainThreads,
  field: RainField,
  b: Beams,
  c: RainCue
) {
  if (!c.rain) return;
  g.save();
  g.lineCap = 'round';
  for (const thread of drops) {
    const { speed, offset, run, length, wind, width, depth, intensity } = thread;
    const y = board.top + ((offset + ms * speed) % run) - length;
    if (y < board.top || y - length > board.top + board.height) continue;
    const x = thread.x - wind * (y - board.top);
    const { red, blue, overlap } = lightAt(x, y, field, b);
    const purple = overlap * c.violet;
    const lit = Math.max(red, blue) * c.lights;
    const proximity =
      1 - ease(Math.hypot((x - field.x) * 0.73, y - field.edge) / (field.scale * 3.7));
    const alpha = c.rain * intensity * (0.29 + 0.46 * proximity + 0.31 * lit);
    if (alpha < 0.046) continue;
    const tint =
      lit < 0.12 ? '#bcddff' : purple > 0.13 ? '#ffe7ff' : red > blue ? '#ffdae3' : '#b6eeff';
    if (depth === 2) {
      // Broad, out-of-focus droplets crossing the near plane.
      g.save();
      g.globalAlpha = 1;
      g.translate(x, y);
      g.transform(1, 0, -wind, 1, 0, 0);
      bloom(g, 0, -length * 0.43, width, length * 0.68, tint, alpha);
      g.restore();
      continue;
    }
    const tailX = x + wind * length;
    g.strokeStyle = tint;
    g.globalAlpha = alpha * 0.63;
    g.lineWidth = width * 0.74;
    g.beginPath();
    g.moveTo(tailX, y - length);
    g.lineTo(x, y);
    g.stroke();
    if (depth || lit > 0.25) {
      g.globalAlpha = alpha;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x + wind * length * 0.28, y - length * 0.28);
      g.lineTo(x, y);
      g.stroke();
    }
  }
  g.restore();
}

// A few lit drops strike the table around the open edge of the sleeve.
// Short horizontal reflections flicker within a single broad pool of light.
function wetTable(g: Context, ms: number, f: RainField, b: Beams, c: RainCue) {
  if (!c.rain) return;
  const { x, edge, scale, direction } = f;
  g.save();
  g.lineCap = 'round';
  for (let i = 0; i < 32; i++) {
    const phase = (i * 0.573 + ms / (225 + (i % 5) * 76)) % 1;
    const radius = ((i * 0.373) % 1) ** 2;
    const distance = (radius * 0.81 + 0.014) * scale;
    const dx = ((((i + 1) * 0.6180339) % 1) - 0.5) * (2.42 + radius) * scale;
    const px = x + dx,
      py = edge + direction * distance;
    const light = lightAt(px, py, f, b);
    const width = (0.025 + 0.12 * phase) * scale * (1 - radius * 0.44);
    const power =
      (Math.max(light.red, light.blue) * c.split + (1 - ease(Math.abs(dx) / scale)) * c.violet) *
      (1 - radius * 0.5);
    const alpha = c.rain * Math.sin(phase * Math.PI) * (0.1 + power * 0.82);
    if (alpha < 0.05) continue;
    g.globalAlpha = alpha;
    g.strokeStyle = !c.lights
      ? '#b6eaff'
      : c.confluence > 0.55
        ? '#fcdfff'
        : dx < 0
          ? '#ffbac2'
          : '#a6e6ff';
    g.lineWidth = 0.84 + (1 - phase) * 0.55;
    g.beginPath();
    g.moveTo(px - width, py);
    g.quadraticCurveTo(px, py + direction * width * 0.31, px + width, py);
    g.stroke();
    if (i % 3 !== 1 || phase > 0.57) continue;
    const lift = Math.sin((phase / 0.57) * Math.PI) * scale * 0.058;
    g.beginPath();
    g.moveTo(px - phase * width, py - lift);
    g.lineTo(px - phase * width, py - lift - 1.4);
    g.stroke();
  }
  g.restore();
}

// Short-lived droplets scatter away from the actual struck edge, under gravity.
function spray(g: Context, x: number, y: number, radius: number, t: number, alpha: number) {
  if (t < 0 || t > 1 || !alpha) return;
  g.save();
  g.fillStyle = '#ffedff';
  g.globalAlpha = alpha * (1 - t * t);
  for (let i = 0; i < 11; i++) {
    const r = radius * (0.46 + ((0.618 * i) % 0.78));
    const dx = r * t * (i % 2 ? 1 : -1);
    const dy = r * (-t * (0.65 + (i % 4) * 0.22) + 1.21 * t * t);
    g.beginPath();
    g.ellipse(
      x + dx,
      y + dy,
      0.74 + (i % 3) * 0.33,
      1.48 + (i % 2) * 0.7,
      Math.sign(dx) * 0.8,
      0,
      tau
    );
    g.fill();
  }
  g.restore();
}

function lastDrop(g: Context, ms: number, song: Rect, c: RainCue) {
  const x = centerX(song),
    y = song.top + song.height * 0.85;
  const scale = song.width;
  if (c.drop) {
    const t = (ms - 1320) / (SOLITUDE_RAIN_SCORE_AT - 1320);
    const py = y - (1 - t * t) * Math.min(148, scale * 1.54, y - 16);
    const a = ease(t * 4);
    bloom(g, x, py, scale * 0.31, scale * 0.41, '#aa5cff', a * 0.96);
    bloom(g, x, py - 13, 5, 29, '#c7b1ff', a * 0.78);
    g.save();
    g.globalAlpha = a;
    g.beginPath();
    g.ellipse(x, py, 2.4, 4.4 + t * 1.7, 0, 0, tau);
    g.fillStyle = '#fff9ff';
    g.fill();
    g.restore();
  }
  if (!c.impact) return;
  const t = (ms - SOLITUDE_RAIN_SCORE_AT) / (SOLITUDE_RAIN_DURATION - SOLITUDE_RAIN_SCORE_AT);
  const a = 1 - ease((t - 0.34) / 0.66);
  const spread = scale * (0.12 + 0.66 * ease(t * 1.28));
  bloom(g, x, y, scale, scale * 0.73, VIOLET, a * 0.47);
  bloom(g, x, y, spread, scale * 0.083, '#fff1ff', a);
  for (const s of [-1, 1])
    bloom(g, x + spread * s * 0.71, y, scale * 0.22, 2.5, '#ebceff', a * 0.93);
  spray(g, x, y, scale * 0.52, t * 1.4, a);
  g.save();
  g.beginPath();
  outline(g, song);
  g.globalAlpha = a;
  g.lineWidth = 2.1;
  g.strokeStyle = '#dbc6ff';
  g.stroke();
  g.restore();
}

export function createRainRenderer(
  canvas: HTMLCanvasElement,
  board: Rect,
  target: Rect,
  song: Rect | undefined,
  nearby: readonly Rect[]
) {
  const g = canvas.getContext('2d');
  if (!g) return null;
  const f = rainField(target, song, board);
  const drops = rainThreads(board, f);
  const dpr = effectPixelRatio(innerWidth, innerHeight);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  const clear = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
  };
  return {
    draw(ms: number, converted: number, bonus: number) {
      clear();
      const c = rainCue(ms, converted, bonus);
      const b = beamGeometry(f, c);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.save();
      g.beginPath();
      g.rect(board.left, board.top, board.width, board.height);
      g.clip();
      g.save();
      g.beginPath();
      g.rect(board.left, board.top, board.width, board.height);
      outline(g, target, 0.5);
      g.clip('evenodd');
      g.globalAlpha = c.atmosphere * (converted ? 0.65 : 0.42);
      g.fillStyle = '#06132c';
      g.fillRect(board.left, board.top, board.width, board.height);
      g.globalAlpha = 1;
      bloom(g, f.x, f.y, f.scale * 3.5, f.scale * 2.52, '#090523', c.atmosphere * 0.62);
      illuminate(g, f, b, c, nearby);
      wetTable(g, ms, f, b, c);
      rainfall(g, ms, board, drops, f, b, c);
      spray(g, f.x, f.edge, f.scale * 0.63, (ms - 1030) / 315, c.violet);
      g.restore();
      if (c.lights) reflections(g, target, f, b, c, ms);
      if (song && (c.drop || c.impact)) lastDrop(g, ms, song, c);
      g.restore();
    },
    dispose: clear,
  };
}
