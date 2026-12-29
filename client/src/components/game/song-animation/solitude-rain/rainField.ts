import {
  SOLITUDE_RAIN_DURATION,
  SOLITUDE_RAIN_HEART_AT,
  SOLITUDE_RAIN_SCORE_AT,
} from '@/lib/solitudeRain';
import type { MemberFrame } from '@/lib/cardFrame';

export type Rect = {
  left: number;
  top: number;
  width: number;
  height: number;
  frame?: MemberFrame;
};
export const ease = (t: number) => {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
};
export const centerX = (r: Rect) => r.left + r.width / 2;
export const centerY = (r: Rect) => r.top + r.height / 2;

/** DOM rectangles already include a card's quarter turn. Only the light source
 * changes sides. The rain and the last drop always fall in screen coordinates. */
export function rainField(target: Rect, song: Rect | undefined, board: Rect) {
  const x = centerX(target);
  const y = centerY(target);
  // Both mobile drawers can put a member near the middle of the viewport.
  // Its own LIVE row identifies the open edge more reliably than the fold.
  const direction = (song ? centerY(song) : centerY(board)) > y ? 1 : -1;
  const edge = y + direction * target.height * 0.5;
  const scale = Math.min(156, Math.max(66, Math.min(target.width, target.height)));
  const reach = Math.max(
    scale * 2.4,
    direction < 0 ? edge - board.top : board.top + board.height - edge
  );
  return { x, y, edge, direction, scale, reach };
}
export type RainField = ReturnType<typeof rainField>;

export function rainCue(ms: number, converted: number, bonus: number) {
  const lit = converted > 0;
  const gather = ease((ms - 140) / 1030);
  const atmosphere = ease(ms / 190) * (1 - ease((ms - 1440) / (SOLITUDE_RAIN_DURATION - 1440)));
  const lights = lit ? ease((ms - 92) / 308) * (1 - ease((ms - SOLITUDE_RAIN_HEART_AT) / 468)) : 0;
  const confluence = lit ? ease((gather - 0.54) / 0.46) : 0;
  const rain = ease(ms / 124) * (1 - ease((ms - 1220) / 360));
  const awarded = bonus > 0;
  return {
    gather,
    atmosphere,
    rain,
    confluence,
    lights,
    split: lights * (1 - confluence * 0.82),
    violet: lights * confluence,
    drop: awarded && ms >= 1320 && ms < SOLITUDE_RAIN_SCORE_AT,
    impact: awarded && ms >= SOLITUDE_RAIN_SCORE_AT && ms < SOLITUDE_RAIN_DURATION,
  };
}
export type RainCue = ReturnType<typeof rainCue>;

/** A shear maps each beam to the same coordinates used for rain glints. */
export function beamGeometry(field: RainField, cue: RainCue) {
  const { scale } = field;
  return {
    halfGap: scale * (0.73 - 0.69 * cue.gather),
    slope: 0.79 - 0.42 * cue.gather,
    radius: scale * (0.78 + 0.28 * cue.gather),
  };
}
export type Beams = ReturnType<typeof beamGeometry>;

// The two illumination masks are sampled at the moving tip, never from card pixels.
export function lightAt(x: number, y: number, field: RainField, beams: Beams) {
  const along = (y - field.edge) * field.direction;
  const gap = beams.halfGap + beams.slope * Math.max(0, along);
  const f =
    ease((along / field.scale + 0.85) / 0.9) * (1 - ease((along / field.reach - 0.6) / 0.62));
  const red = f * ease(1 - Math.abs(x - field.x + gap) / beams.radius);
  const blue = f * ease(1 - Math.abs(x - field.x - gap) / beams.radius);
  return { red, blue, overlap: Math.min(red, blue) };
}

function fraction(n: number) {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Stable three-plane rainfall. Only off-screen drops wrap, and every plane
 * keeps its world velocity while the lights converge and the exposure fades. */
export function rainThreads(board: Rect, field: RainField) {
  const count = Math.min(510, Math.max(157, Math.round((board.width * board.height) / 2130)));
  return Array.from({ length: count }, (_, i) => {
    const depth = i % 18 === 0 ? 2 : i % 3 === 1 ? 1 : 0;
    const distance = fraction(i + 151);
    const length = [12, 26, 65][depth] * (0.65 + distance);
    const wind = 0.151 + (fraction(i + 578) - 0.5) * 0.067;
    const run = board.height + length * 2;
    const speed = [0.41, 0.8, 1.25][depth] * (0.86 + distance * 0.3);
    const offset = fraction(i + 2048) * run;
    return {
      depth,
      speed,
      length,
      wind,
      run,
      offset,
      x:
        i % 4 === 1
          ? field.x + (fraction(i) - 0.5) * 4.3 * field.scale + wind * (field.edge - board.top)
          : board.left + fraction(i) * (board.width + board.height * wind),
      width: [0.82, 1.33, 4.3][depth] * (0.8 + distance * 0.42),
      intensity: [0.49, 0.92, 0.74][depth] * (0.74 + 0.26 * fraction(i + 76)),
    };
  });
}
export type RainThreads = ReturnType<typeof rainThreads>;
