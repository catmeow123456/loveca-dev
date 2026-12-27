import type { BattleAnimationRect } from '@/lib/battleAnimationEvents';
import { clamp, fade, mix, pulse, type Point } from '../card-entrance/ren/light';

export function evidenceLayout(host: BattleAnimationRect, width: number, height: number) {
  // Read the public card upright on either side. On a portrait board this puts the
  // glass in the gap above the energy row, not on the seat tabs above the member.
  const u = Math.min(1.12, width / 346, height / 544, Math.max(0.82, host.width / 105));
  const cx = host.left + host.width / 2;
  const below = host.top + host.height / 2 < height * 0.48;
  const seam = below ? host.top + host.height : host.top;
  const edge = { x: cx + host.width * (below ? -0.12 : 0.13), y: seam };
  const target = {
    x: Math.max(93 * u, Math.min(width - 120 * u, cx + 18 * u)),
    y: Math.max(139 * u, Math.min(height - 96 * u, seam + (below ? 107 : -92) * u)),
  };
  return { u, target, edge, below };
}

export function evidenceMotion(
  layout: ReturnType<typeof evidenceLayout>,
  origin: Point,
  elapsed: number,
  fresh: boolean
) {
  const { u, edge, below, target } = layout;
  const arrival = 1 - Math.pow(1 - clamp(elapsed / 305), 3);
  // Familiar costs share the same physical steps but the folder closes more quietly and earlier.
  const t = elapsed + (fresh ? 0 : 132 * fade(535, 916, elapsed));
  const scan = fade(262, 555, t);
  const fold = fade(779, 993, t);
  const file = fade(885, 1190, t);
  const arch = Math.sin(Math.PI * arrival);
  const point = {
    x: mix(mix(origin.x, target.x, arrival) + 28 * u * arch, edge.x, file),
    y: mix(
      mix(origin.y, target.y, arrival) - 31 * u * arch,
      edge.y + (below ? -1 : 1) * 39 * u,
      file
    ),
  };
  return {
    point,
    scale: u * mix(mix(0.6, 1, arrival), 0.46, file),
    angle: mix(-0.112 * arrival + arch * 0.17, 0, file),
    folder: fade(0, 105, t) * (1 - fade(1134, 1190, t)),
    fold,
    file,
    // Coordinates relative to the *rotated photo*. The printed badge is at
    // (0.90, 0.073); keeping it within the clear centre matters at high zoom.
    lens: {
      x: mix(-24, 40, scan) + 26 * fade(711, 846, t),
      y: mix(11, -62.5, scan) - 16 * Math.sin(Math.PI * scan) - 9 * fade(713, 846, t),
      alpha: fade(158, 285, t) * (1 - fade(716, 838, t)),
      zoom: 1.34 + 1.31 * fade(328, 575, t),
      angle: mix(-0.72, -0.35, scan) - 0.26 * fade(699, 830, t),
      scan,
      discovery: fresh ? pulse(t, 654, 81) : 0,
    },
    light: fade(15, 275, t) * (1 - fade(903, 1193, t)),
    bow: fade(999, 1168, t),
    latch: fresh ? pulse(t, 1148, 65) : 0,
    receipt: fade(1020, 1120, t) * (1 - fade(1225, 1392, t)),
  };
}
