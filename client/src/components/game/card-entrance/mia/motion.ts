import { entranceTimeline as timing } from '@/lib/cardEntranceTimeline';
import type { getLandingOrigin } from '@/lib/cardEntranceLanding';

export type Bounds = Pick<DOMRect, 'width' | 'height' | 'left' | 'top'>;
type Origin = ReturnType<typeof getLandingOrigin>;
export const gatherAt = 1100;

export function getMiaFinish(cardCode: string) {
  if (cardCode.endsWith('-SEC')) return 'wheel';
  if (cardCode.endsWith('-P')) return 'firework';
  return 'clear';
}
export const cap = (x: number) => Math.min(1, Math.max(0, x));
export const blend = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (a: number, b: number, t: number) => {
  const k = cap((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
export interface Pose {
  x: number;
  y: number;
  height: number;
  yaw: number;
  pitch: number;
  roll: number;
  distance: number;
  film: number;
  front: boolean;
}
const handover = timing.landingAt;
export function framing(bounds: Bounds) {
  const { width: w, height: h, left, top } = bounds;
  const narrow = w < 680;
  return {
    h,
    w,
    narrow,
    artHeight: Math.min(h * (narrow ? 0.82 : 0.9), w * (narrow ? 1.42 : 1.22)),
    x: left + w * 0.5,
    y: top + h * (narrow ? 0.482 : 0.485),
  };
}
function takeoffHeight(bounds: Bounds, site: Origin) {
  return Math.max(
    site.end.height * site.scale,
    Math.min(bounds.height * 0.428, bounds.width * 0.64, site.end.height * 3.65)
  );
}

export function titleFrame(t: number) {
  return {
    opacity: smooth(235, 452, t) * (1 - smooth(1110, 1290, t)),
    line: smooth(195, 603, t),
  };
}

export function portraitPose(t: number, bounds: Bounds, site?: Origin | null): Pose {
  const { x, y, artHeight } = framing(bounds);
  // When a mobile opponent slot is unmounted, finish on the portrait without inventing a target.
  if (!site) t = Math.min(t, gatherAt);
  const liftHeight = site ? takeoffHeight(bounds, site) : artHeight;
  const startX = site ? site.startX + site.end.x : x;
  const startY = site ? site.startY + site.end.y : y;
  const open = smooth(20, 425, t);
  // Clear the corners before yaw expands the near edge toward the camera.
  const gather = 0.76 * smooth(gatherAt, 1490, t) + 0.24 * smooth(1290, 1700, t);
  const film = smooth(1190, 1360, t);
  const sweep = smooth(1220, 1670, t);
  const theta = sweep * 168;
  const front = theta >= 90;
  const arc = Math.sin(Math.PI * gather);
  return {
    x: blend(x + artHeight * 0.024 * (1 - open), startX, gather) + arc * artHeight * 0.019,
    y: blend(y, startY, gather) + arc * artHeight * 0.012,
    height: blend(artHeight * (0.95 + 0.05 * open), liftHeight, gather),
    distance: Math.max(1020, bounds.height * 1.58),
    film,
    front,
    yaw: front ? 180 - theta : -theta,
    roll: -6 * smooth(1200, 1640, t) - arc * 2.1,
    pitch: 7 * smooth(1320, 1660, t) + arc * 1.9,
  };
}
export function flightPose(site: Origin & { bounds: Bounds }, elapsed: number): Pose {
  const { end, scale, startX, startY } = site;
  const liftHeight = takeoffHeight(site.bounds, site);
  const path = smooth(0, timing.travel, elapsed);
  const approach = cap(elapsed / timing.travel);
  const drop = cap((elapsed - timing.travel) / timing.press);
  const altitude = 1 - drop ** 2.85;
  const bank = Math.sin(Math.PI * approach);
  const from = portraitPose(handover, site.bounds, site);
  const settle = smooth(0, timing.travel + 8, elapsed);
  const rest = 1 + Math.min(0.55, scale - 1) * altitude;
  return {
    x: end.x + startX * (1 - path) + bank * Math.min(18, end.width * 0.13),
    y: end.y + startY * (1 - path) - bank * Math.min(32, end.height * 0.19),
    height: blend(liftHeight, end.height * rest, settle),
    yaw: (blend(from.yaw, -6.5, smooth(0, 300, elapsed)) - bank * 5.5) * altitude,
    pitch: (blend(from.pitch, 4, path) + bank * 7.5) * altitude,
    roll: end.rotation * path + (blend(from.roll, 1.8, path) - bank * 2.1) * altitude,
    front: true,
    distance: from.distance,
    film: altitude,
  };
}
export function poseTransform(p: Pose, base: { x: number; y: number; height: number }) {
  return `translate(-50%,-50%) translate3d(${p.x - base.x}px,${p.y - base.y}px,0) perspective(${p.distance}px) rotateZ(${p.roll}deg) rotateX(${p.pitch}deg) rotateY(${p.yaw}deg) scale(${p.height / base.height})`;
}
