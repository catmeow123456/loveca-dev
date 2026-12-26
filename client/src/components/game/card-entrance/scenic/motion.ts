import { entranceTimeline as time } from '@/lib/cardEntranceTimeline';
import type { getLandingOrigin } from '@/lib/cardEntranceLanding';
import { doubleRelayTimeline } from '@/lib/doubleRelayEntrance';
import { entranceCards } from '@game/shared/card-entrance';

type Origin = ReturnType<typeof getLandingOrigin> & { bounds: Bounds };
export const trioWidth = 1.8;

export type ScenicId = 'kosuzu' | 'rin-hanayo' | 'royal-trio';
type Bounds = Pick<DOMRect, 'width' | 'height' | 'left' | 'top'>;
export const cap = (v: number) => Math.min(1, Math.max(0, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function smooth(from: number, to: number, x: number) {
  const v = cap((x - from) / (to - from));
  return v * v * (3 - 2 * v);
}

export function isScenicPortrait(id: string): id is ScenicId {
  return id === 'kosuzu' || id === 'rin-hanayo' || id === 'royal-trio';
}

// Tune composition in the coordinate system of the public print. 'register'
// is the portrait height and centre offset expressed in card heights.
const views = {
  kosuzu: {
    ratio: 1538 / 1023,
    register: [0.663, 0.022, -0.039],
    gather: 1100,
    direction: 1,
    tilt: -4.1,
    ink: '#fff4c5',
    tint: '#a2e8c9',
    shadow: '#032722',
    glint: '#fff5b8',
  },
  'rin-hanayo': {
    ratio: 1150 / 887,
    fit: [0.91, 1.05],
    mobile: [1, 1.115],
    y: 0.485,
    register: [0.821, 0.073, -0.136],
    gather: 1335,
    direction: -1,
    tilt: 4.85,
    speed: 0.935,
    ink: '#fff1dd',
    tint: '#ffd2c3',
    shadow: '#232741',
    glint: '#fff4d4',
  },
  'royal-trio': {
    ratio: (613 / 855) * trioWidth,
    fit: [0.917, 1.04],
    mobile: [1, 1.105],
    y: 0.487,
    register: [0.79, 0.016, -0.024],
    gather: 1315,
    direction: 1,
    tilt: -4.4,
    speed: 0.959,
    ink: '#fff0bd',
    tint: '#ffcc80',
    shadow: '#280e2c',
    glint: '#ffdb8a',
  },
} as const;

export function layout(id: ScenicId, bounds: Bounds) {
  const { width: w, height: h, left, top } = bounds;
  const narrow = w < h * 1.02;
  const board = { w, h, left, top, narrow, x: left + w * 0.5 };
  // The close-up, rush mat and title live inside a single portrait card.
  if (id === 'kosuzu') {
    const view = views[id];
    const inset = w >= 768 ? 48 : 0;
    const room = h - inset;
    const frameHeight = Math.min(room * 0.786, w * 1.142);
    return {
      ...board,
      id,
      view,
      frameHeight,
      height: frameHeight,
      width: frameHeight * view.ratio,
      topCenter: top + inset + room * (narrow ? 0.512 : 0.526),
      nameSize: frameHeight * 0.085,
      nameTop: frameHeight * 0.815,
    };
  }
  const view = views[id];
  const [vertical, horizontal] = narrow ? view.mobile : view.fit;
  // Allow the crowns to clear the desktop toolbar even in short landscape views.
  const inset = w >= 768 ? Math.max(0, 48 - h * 0.055) : 0;
  const room = h - inset;
  const height = Math.min(room * vertical, (w * horizontal) / view.ratio);
  const topCenter = top + inset + room * view.y;
  const nameGap = id === 'rin-hanayo' ? 0.357 : 0.358;
  const nameSize = Math.min(
    64,
    h * (narrow ? 0.054 : 0.064),
    w / (id === 'rin-hanayo' ? 9.4 * 1.16 : 15.8 * 1.045)
  );
  return {
    ...board,
    id,
    view,
    height,
    topCenter,
    nameSize,
    width: height * view.ratio,
    nameTop: Math.min(inset + room * 0.86, topCenter - top + height * nameGap + nameSize * 0.43),
    frameHeight: Math.min(h * 0.94, w * 1.13),
  };
}
export type Layout = ReturnType<typeof layout>;

export function phase(id: ScenicId, t: number, afterFusion = false) {
  const light = smooth(68, 394, t) * (1 - smooth(1360, 1840, t));
  if (id === 'kosuzu') {
    const align = smooth(1166, 1488, t);
    // The print enters from above as the view returns to its original crop.
    // Keep the wrist under the upper rim or under the opaque printed header.
    const cut =
      t < 1166
        ? 0.1576 * smooth(1140, 1166, t)
        : 0.1576 + 0.145 * align + 0.6974 * smooth(1467, 1670, t);
    return {
      light,
      crop: 1,
      mount: 1,
      focus: smooth(0, 220, t) * (1 - smooth(1490, 2210, t)),
      visible: smooth(25, 105, t),
      entry: 1 - (1 - smooth(0, 577, t)) ** 2,
      title: smooth(170, 345, t) * (1 - smooth(1011, 1136, t)),
      line: smooth(188, 520, t) * (1 - smooth(1010, 1136, t)),
      pull: smooth(1155, 1734, t),
      angle: smooth(1100, 1739, t),
      register: align,
      cut: Math.min(1, cut),
    };
  }

  const view = views[id];
  const pivot = view.gather;
  // The arch can receive the last glow, but the formed card must be gone
  // before a face appears. Do not offset the rig, blink or takeoff clocks.
  const revealAt = afterFusion ? doubleRelayTimeline.end - doubleRelayTimeline.portraitAt : 96;
  const enter = t - (revealAt - 96);
  return {
    focus: smooth(0, 139, t) * (1 - smooth(1510, 2240, t)),
    light,
    entry: mix(view.speed, 1, 1 - (1 - cap((enter - 25) / 460)) ** 3),
    visible: smooth(96, 229, enter),
    title: smooth(255, 478, enter) * (1 - smooth(pivot - 82, 1415, t)),
    line: smooth(280, 635, enter) * (1 - smooth(pivot - 84, 1395, t)),
    pull: smooth(pivot, 1715, t),
    angle: smooth(pivot + 25, 1732, t),
    crop: smooth(pivot + 58, 1518, t),
    mount: smooth(Math.max(1359, pivot + 57), 1530, t),
    register: smooth(pivot, 1545, t),
    cut: smooth(1490, 1678, t),
  };
}

export type Phase = ReturnType<typeof phase>;

// Only the three matched prints can share an oblique seam with the portrait.
// For other printings exchange the whole face under an opaque sleeve reflection.
export function printReveal(cardCode: string, cut: number) {
  const matched =
    cardCode === entranceCards.kosuzu + '-R' ||
    cardCode === entranceCards['rin-hanayo'] + '-DUO' ||
    cardCode.replace('＋', '+') === entranceCards['royal-trio'] + '-R+';
  if (matched) return { cut, reflection: 0 };
  return {
    cut: cut < 0.5 ? 0 : 1,
    reflection: smooth(0.06, 0.35, cut) * (1 - smooth(0.65, 0.97, cut)),
  };
}
export function printEdge(cut: number, direction: number) {
  const left = -23 + 146 * cut;
  const right = left + direction * 9.4;
  return { left, right, center: (left + right) / 2, angle: direction * 7.5 };
}

export type Pose = {
  x: number;
  y: number;
  h: number;
  pitch: number;
  yaw: number;
  roll: number;
  distance: number;
};
function lift(site: Origin) {
  const { end, bounds, scale } = site;
  return Math.max(
    end.height * scale,
    Math.min(bounds.height * 0.411, bounds.width * 0.665, end.height * 3.55)
  );
}

function closeUpPosition(v: Layout, f: Phase, site?: Origin | null) {
  const { frameHeight: base, x, topCenter, view } = v;
  const t = site ? f.pull : 0,
    tilt = site ? f.angle : 0,
    align = site ? f.register : 0;
  const rest = 1 - f.entry;
  const target = site ? lift(site) : base;
  // Lift the sleeve around the sleeping face while its printed header enters.
  const pivot = Math.max(0, align - t);
  const p: Pose = {
    x: mix(x - base * 0.033 * rest, site ? site.end.x + site.startX : x, t) - base * 0.028 * pivot,
    y:
      mix(
        topCenter + base * 0.067 * rest,
        site ? site.end.y + site.startY : topCenter,
        t * 0.19 + align * 0.81
      ) -
      base * 0.073 * pivot,
    h: mix(base * (1 - 0.188 * rest), target, t),
    pitch: mix(1.34 + rest * 11, 6.25, tilt),
    yaw: mix(-2.3 + rest * 15, -8.6, tilt),
    roll: mix(-1.49 - 5.1 * rest, view.tilt, tilt),
    distance: Math.max(1080, v.h * 1.51),
  };
  const [scale, offset, y] = view.register;
  return {
    p,
    artScale: mix(0.651, scale, align),
    dx: base * mix(-0.055, offset, align),
    dy: base * mix(-0.21, y, align),
  };
}

export function position(v: Layout, state: Phase, site?: Origin | null) {
  if (v.id === 'kosuzu') return closeUpPosition(v, state, site);
  const { view, x, topCenter, frameHeight, height } = v;
  const { entry } = state;
  const cue = site ? state.pull : 0;
  const angle = site ? state.angle : 0;
  const recenter = site ? state.register : 0;
  const travel = site ? lift(site) : frameHeight;
  const p = {
    x: site ? mix(x, site.end.x + site.startX, cue) : x,
    y: site ? mix(topCenter, site.end.y + site.startY, cue) : topCenter,
    h: mix(frameHeight, travel, cue),
    pitch: angle * 6.25,
    roll: angle * view.tilt,
    yaw: angle * view.direction * -8.6,
    distance: Math.max(1080, v.h * 1.51),
  };
  const [reg, dx, dy] = view.register;
  const artScale = mix(entry, (reg * frameHeight) / height, recenter);
  return { p, artScale, dx: dx * frameHeight * recenter, dy: dy * frameHeight * recenter };
}

export function flightHeight(elapsed: number) {
  const drop = cap((elapsed - time.travel) / time.press);
  return 1 - drop ** 2.73;
}

export function travelPose(v: Layout, site: Origin, elapsed: number): Pose {
  const { end, startX, startY, scale } = site;
  const k = smooth(0, time.travel, elapsed);
  const floating = flightHeight(elapsed);
  const arc = Math.sin(Math.PI * cap(elapsed / time.travel));
  const side = v.view.direction;
  return {
    x: end.x + startX * (1 - k) + side * arc * Math.min(13, end.width * 0.105),
    y: end.y + startY * (1 - k) - arc * Math.min(26, end.height * 0.15),
    h: mix(lift(site), end.height * (1 + Math.min(0.54, scale - 1) * floating), k),
    pitch: (6.25 - k * 2.3 + arc * 6) * floating,
    roll: k * end.rotation + (mix(v.view.tilt, 1.38 * side, k) - arc * 1.65 * side) * floating,
    yaw: side * (-8.6 + 13.6 * k - arc * 3.1) * floating,
    distance: Math.max(1080, v.h * 1.51),
  };
}

export const px = (n: number) => n.toFixed(3) + 'px';
export function transform(p: Pose, base: number, left = 0, top = 0) {
  return `translate3d(${px(p.x - left)},${px(p.y - top)},0) translate(-50%,-50%) perspective(${px(p.distance)}) rotateZ(${p.roll}deg) rotateX(${p.pitch}deg) rotateY(${p.yaw}deg) scale(${p.h / base})`;
}
