import { entranceLayerFrame } from '@/lib/cardEntranceArticulation';
import type { EntranceMeshProfile } from '@/lib/cardEntranceProfiles';
import { mix } from '../ren/light';
import type { Pose } from './portrait';

// For rigid sleeves entirely above the waist blend. Start in cropped
// arm coordinates, then apply the two rotations in image pixels. A
// static portrait always uses the initial pose, including its travel.
export function armLandmark(
  mesh: EntranceMeshProfile,
  p: Pick<Pose, 'w' | 'h' | 'x' | 'y' | 'animated'>,
  t: number,
  u: number,
  v: number
) {
  const arm = mesh.armLayers!;
  const { w, h } = p;
  const frame = entranceLayerFrame((p.animated ? t : 0) / 1000, arm, false);
  const [left, top, width, height] = arm.armPlacement;
  let x = (left + u * width) * w,
    y = (top + v * height) * h;
  const turn = ([a, b]: readonly [number, number], theta: number) => {
    const dx = x - a * w,
      dy = y - b * h;
    x = a * w + Math.cos(theta) * dx - Math.sin(theta) * dy;
    y = b * h + Math.sin(theta) * dx + Math.cos(theta) * dy;
  };
  turn(arm.pivot, mix(...arm.angles, frame.arm));
  const travel = (i: 0 | 1) =>
    mix(arm.armTravelStart?.[i] ?? 0, arm.armTravel?.[i] ?? 0, frame.arm);
  x += w * (arm.offset[0] + travel(0));
  y += h * (arm.offset[1] + travel(1));
  if (arm.bodyPivot) turn(arm.bodyPivot, (arm.bodyAngle ?? 0) * frame.body);
  y -= h * (arm.bodyLift ?? 0) * frame.body;
  return { x: p.x - 0.5 * w + x, y: p.y - 0.5 * h + y };
}
