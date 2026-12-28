import type { OrientationState } from '@game/shared/types/enums';
import type { BattleAnimationRect } from '@/lib/battleAnimationEvents';
import { getLandingCardGeometry } from '@/lib/cardEntranceLanding';
import { getShizukuStackFrame, roleProgress as p } from '@/lib/shizukuRole';

export interface ShizukuRoleLayout {
  member: BattleAnimationRect;
  waiting: BattleAnimationRect;
  board: BattleAnimationRect;
  stacked: BattleAnimationRect;
  bookmark?: BattleAnimationRect;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The same sleeve lifts, turns edge-on, opens to a hollow rim, then meets the real pile. */
export function getRoleCue(
  { member, waiting, board, stacked }: ShizukuRoleLayout,
  orientation: OrientationState,
  t: number
) {
  const host = getLandingCardGeometry(member, orientation);
  const pile = getShizukuStackFrame(member, stacked, orientation, t);
  const w = Math.min(126, Math.max(58, host.width * 1.04));
  const h = w * 1.4;
  const roomX = waiting.left + waiting.width / 2;
  const roomY = waiting.top + waiting.height - waiting.width * 0.7;
  const direction = roomX > host.x ? 1 : -1;
  const rise = p(t, 0, 278);
  const travel = p(t, 340, 660);
  const arc = Math.sin(travel * Math.PI);
  const fromX = Math.max(
    board.left + w * 0.62,
    Math.min(board.left + board.width - w * 0.62, roomX)
  );
  const fromY = Math.max(
    board.top + h * 0.65,
    Math.min(board.top + board.height - h * 0.65, roomY + (host.y >= roomY ? -1 : 1) * h * 0.53)
  );
  const lift = Math.max(0, Math.min(92, h * 0.52, Math.min(host.y, fromY) - board.top - h * 0.6));
  const x = mix(mix(roomX, fromX, rise), pile.x, travel);
  const y = mix(mix(roomY, fromY, rise), pile.y, travel) - arc * lift;
  const scale = 1 + 0.09 * arc;
  const width = mix(mix(Math.min(w, waiting.width), w, rise), pile.width, travel) * scale;
  const height = mix(mix(Math.min(h, waiting.width * 1.4), h, rise), pile.height, travel) * scale;

  // Narrow seats can start much nearer to the host. Close the artwork before it
  // could intersect the host's face, not just at a fixed fraction of the flight.
  const gap = Math.max(
    Math.abs(x - host.x) / (width + member.width),
    Math.abs(y - host.y) / (height + member.height)
  );
  const shutter = Math.max(p(t, 452, 228), p(t, 304, 130) * (1 - p(gap, 0.5, 0.2)));
  const turn = p(t, 400, 278) * (1 - p(t, 678, 312));
  const projection = p(t, 25, 120) * (1 - p(t, 710, 235));
  return {
    host,
    pile,
    x,
    y,
    width,
    height,
    direction,
    rise,
    arc,
    rotation: mix(-6 * direction, pile.rotation, travel),
    yaw: direction * (mix(-11, 0, travel) - 77 * turn),
    pitch: mix(44, -7, rise) * (1 - travel),
    shutter,
    projection,
    rim: p(t, 560, 150) * (1 - pile.opacity) * (1 - 0.62 * p(t, 1100, 470)),
    glow: p(t, 0, 190) * (1 - p(t, 1460, 320)),
    sweep: p(t, 920, 490),
  };
}
