import { entranceLayerFrame } from '@/lib/cardEntranceArticulation';
import type { EntranceMeshProfile } from '@/lib/cardEntranceProfiles';
import { fade, mix, pulse, glow } from '../ren/light';
import { point, type Stage, type Room } from './drape';
import type { Pose } from './portrait';
import { gleam } from './optics';
import { curtain } from './curtain';

// Top of the index finger in the right-hand panel of mari.png.
// The still renderer freezes the first arm angle, including its offset.
export function fingertip(
  mesh: EntranceMeshProfile,
  p: Pick<Pose, 'w' | 'h' | 'x' | 'y' | 'animated'>,
  t: number
) {
  const arm = mesh.armLayers!;
  const { w, h } = p;
  const frame = entranceLayerFrame((p.animated ? t : 0) / 1000, arm, false);
  let x = ((961 - 749) * w) / 749,
    y = (282 * h) / 1050;
  const turn = ([a, b]: readonly [number, number], theta: number) => {
    const dx = x - a * w,
      dy = y - b * h;
    x = a * w + Math.cos(theta) * dx - Math.sin(theta) * dy;
    y = b * h + Math.sin(theta) * dx + Math.cos(theta) * dy;
  };
  turn(arm.pivot, mix(...arm.angles, frame.arm));
  x += w * arm.offset[0];
  y += h * arm.offset[1];
  if (arm.bodyPivot) turn(arm.bodyPivot, (arm.bodyAngle ?? 0) * frame.body);
  y -= h * (arm.bodyLift ?? 0) * frame.body;
  return { x: p.x - 0.5 * w + x, y: p.y - 0.5 * h + y };
}
export function cabaret(room: Room, mesh: EntranceMeshProfile): Stage {
  const set = curtain(room, false);
  const { scale: u } = room;
  return (c, f, _, p, t) => {
    set(c, p, t);
    const tip = fingertip(mesh, p, t);
    const signal = pulse(t, 706, 123);
    const answer = fade(676, 1210, t);
    const width = p.w;
    const open = fade(267, 634, t) * (1 - fade(816, 1146, t));
    glow(f, tip.x, tip.y, width * 0.169, width * 0.154, '#ffbb54', 0.457 * signal);
    gleam(f, tip, p.h * 0.029, '#fff598', open * 0.57 + 0.642 * signal, -0.433, 1);
    for (let i = 0; i < 7; i++) {
      const q = fade(575 + 37 * i, 962 + 53 * i, t);
      const dx = width * q * (0.16 + i * 0.14);
      const dy = -width * (0.11 + 0.033 * (i % 3)) * Math.sin(q * Math.PI);
      const v = { x: tip.x - dx, y: tip.y + dy - 0.023 * width };
      gleam(
        f,
        v,
        u * (i === 0 ? 8 : 4 + 2.33 * i),
        '#fff2af',
        0.983 * Math.sin(q * Math.PI),
        -0.227 + 0.8 * q,
        0.541
      );
    }
    const sweep = point(p, 0.21 + 0.477 * answer, 0.587 + 0.087 * answer);
    glow(
      f,
      sweep.x,
      sweep.y,
      width * 0.13,
      p.h * 0.077,
      '#ffd17a',
      0.224 * pulse(t, 940, 148),
      0.44
    );
    gleam(
      f,
      point(p, 0.566, 0.403),
      p.h * 0.023,
      '#ffe889',
      0.92 * pulse(t, 921, 94),
      0.262,
      0.701
    );
  };
}
