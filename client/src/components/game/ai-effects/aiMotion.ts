import type { BattleAnimationRect } from '@/lib/battleAnimationEvents';
import type { RecoveryCardPose } from '@/lib/recoveryCardMotion';
import type { PublicEvent } from '@game/online';
import { HeartColor } from '@game/shared/types/enums';

/** A native UPDATE owns the numeric label for this grant. Never consume unrelated feedback. */
export function hasRedHeartReceipt(
  events: readonly PublicEvent[],
  matchId: string | undefined,
  link: { targetId: string; afterSeq: number; throughSeq: number }
) {
  return events.some(
    (event) =>
      event.type === 'EffectFeedback' &&
      event.matchId === matchId &&
      event.seq > link.afterSeq &&
      event.seq <= link.throughSeq &&
      event.mode === 'UPDATE' &&
      event.targets.some(
        (target) =>
          target.objectId === link.targetId &&
          target.changes.some(
            (change) =>
              change.kind === 'HEART' && change.color === HeartColor.RED && change.delta > 0
          )
      )
  );
}

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function ease(a: number, b: number, p: number) {
  const t = Math.max(0, Math.min(1, (p - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Let longer paths land a beat later, within the same public share window. */
export function sampleShare(
  a: BattleAnimationRect,
  b: BattleAnimationRect,
  p: number,
  self: boolean
) {
  const ax = a.left + a.width * 0.5,
    ay = a.top + a.height * 0.54;
  const dx = ax - (b.left + b.width / 2),
    dy = ay - (b.top + b.height / 2);
  const distance = Math.hypot(dx, dy);
  const cross = Math.abs(dy) > b.height;
  const side = dx < 0 ? -1 : 1;
  // Project the incident light onto the near rim, including waiting (rotated) sleeves.
  const extent = Math.max(1, Math.abs(dx) / b.width, Math.abs(dy) / b.height);
  const u = self ? 0.5 : 0.5 + (0.5 * dx) / (extent * b.width),
    v = self ? 0 : 0.5 + (0.5 * dy) / (extent * b.height);
  const land = self ? 0.58 : cross ? 0.76 : 0.665;
  const launch = self ? 0 : cross ? 0.08 : 0.045;
  const fly = ease(launch, land, p);
  const arc = Math.sin(fly * Math.PI);
  const breadth = Math.min(a.width, a.height, b.width, b.height);
  const spread = Math.min(77, distance * 0.21 + breadth * 0.26);
  const x =
    mix(ax, b.left + b.width * mix(0.5, u, 0.72), fly) - (cross ? side * 0.56 * spread * arc : 0);
  const y =
    mix(ay, b.top + b.height * (self ? 0.35 : mix(0.62, v, 0.52)), fly) -
    (cross ? 0.3 : 1) * spread * arc;
  const strength = ease(land - 0.32, land + 0.01, p) * (1 - ease(land + 0.03, 1, p));
  const scale = Math.min(1.18, Math.max(0.54, breadth / 115)) * (0.84 + arc * 0.2);
  return {
    x,
    y,
    u,
    v,
    strength,
    land,
    direction: self ? 0 : -side * arc * (cross ? 17 : 12),
    scale: scale * ease(launch, launch + 0.14, p) * (1 - ease(land, land + 0.16, p)),
    opacity: ease(launch, launch + 0.12, p) * (1 - ease(land + 0.01, land + 0.14, p)),
    receipt: ease(land + 0.025, land + 0.12, p) * (1 - ease(0.914, 1, p)),
  };
}

/** The last stretch is a glide at the measured hand size, never a shrink-to-point fade. */
export function sampleInvitation(
  from: RecoveryCardPose,
  to: RecoveryCardPose,
  p: number,
  back: boolean
) {
  const lift = ease(0.17, 0.44, p) * (1 - ease(0.5, 0.87, p));
  const travel = ease(0.26, 1, p);
  const settle = ease(0.2, 0.87, p);
  const arch = Math.sin(Math.PI * travel);
  const width = mix(from.width, to.width, settle) + lift * to.width * 0.64;
  const height = mix(from.height, to.height, settle) + lift * to.height * 0.64;
  const x = mix(from.left + from.width * 0.5, to.left + to.width * 0.5, travel);
  const y =
    mix(from.top + from.height * 0.5, to.top + to.height * 0.5, travel) -
    lift * Math.min(22, from.height * 0.35) -
    arch * Math.min(47, to.height * 0.54);
  // Switch the previously public face at the edge-on pose. No cross-fade of two card faces.
  const turn = back ? 180 * ease(0.46, 0.74, p) : 0;
  const showBack = turn >= 90;
  return {
    left: x - width / 2,
    top: y - height / 2,
    width,
    height,
    lift,
    showBack,
    rotation: to.rotation * settle + (back ? 7 : -7) * lift,
    tilt: (showBack ? 180 : 0) - turn - (back ? 0 : 13 * lift),
  };
}
