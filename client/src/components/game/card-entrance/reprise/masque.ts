import { entranceLayerFrame } from '@/lib/cardEntranceArticulation';
import type { EntranceMeshProfile } from '@/lib/cardEntranceProfiles';
import { fade, glow, pulse, stops, type C } from '../ren/light';
import { point, type Stage, type Room } from './drape';
import type { Pose } from './portrait';
import { bulbs, gleam } from './optics';

// Optical centre of the mask, above the waist blend. The hand, the mask
// and this moving reflection rotate together in actual picture pixels.
export function lensCentre(
  mesh: EntranceMeshProfile,
  p: Pick<Pose, 'x' | 'y' | 'w' | 'h' | 'animated'>,
  t: number
) {
  const mode = mesh.portraitMotion!;
  const tilt = p.animated ? entranceLayerFrame(t / 1000, mode, false).body : 0;
  const [x, y] = mode.pivot;
  const dx = (0.727 - x) * p.w,
    dy = (0.343 - y) * p.h;
  const a = mode.angle * tilt;
  return {
    x: p.x + p.w * (x - 0.5 + mode.travel[0] * tilt) + dx * Math.cos(a) - dy * Math.sin(a),
    y: p.y + p.h * (y - 0.5 + mode.travel[1] * tilt) + dx * Math.sin(a) + dy * Math.cos(a),
  };
}

function petal(c: C, x: number, y: number, r: number, a: number, depth: number) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(r, r * (0.189 + 0.587 * Math.abs(Math.cos(a * 0.797))));
  c.beginPath();
  c.moveTo(-0.96, 0.34);
  c.bezierCurveTo(-0.69, -0.8, 0.25, -1.02, 0.81, -0.493);
  c.quadraticCurveTo(0.86, 0.223, 1.07, 0.24);
  c.bezierCurveTo(0.33, 0.216, 0.11, 1.256, -0.96, 0.34);
  c.fillStyle = stops(c.createLinearGradient(0.13, -0.64, 0, 0.592), [
    [0, depth > 0.755 ? '#ff7192' : '#ed3456'],
    [0.53, '#ad0c34'],
    [1, '#630721'],
  ]);
  c.fill();
  c.beginPath();
  c.moveTo(-0.71, 0.29);
  c.quadraticCurveTo(0.03, -0.2, 0.837, -0.461);
  c.strokeStyle = '#ff798a98';
  c.lineWidth = 0.045;
  c.stroke();
  c.restore();
}
export function masque(room: Room, mesh: EntranceMeshProfile): Stage {
  const { map, w, h, scale: u, seeded } = room;
  const boxes = bulbs(room, 29, 18 * u, (x, y, r, g, b) =>
    r > 172 && g > 84 && x > 0.641 && y > 0.281 && y < 0.68 ? r + g - b : 0
  );
  const moon = map(0.856, 0.029);
  return (c, f, _, p, t) => {
    const light = fade(32, 525, t);
    const roll = fade(-111, 1618, t);
    const cue = pulse(t, 837, 179);
    for (const side of [0, 1]) {
      const flame = map(side ? 0.094 : 0.061, side ? 0.231 : 0.172);
      const flicker =
        0.719 + 0.11 * Math.sin(t * 0.016 + side * 4.3) + 0.115 * Math.sin(t * 0.032 + 0.68 * side);
      glow(c, flame.x, flame.y, 92 * u, 135 * u, '#fa6235', flicker * 0.634);
      glow(c, flame.x, flame.y - 5 * u, 11 * u, 28 * u, '#ffe3a2', flicker);
    }
    glow(c, moon.x, moon.y, w * 0.269, h * 0.735, '#cabaf9', 0.184 + 0.275 * cue, 0.749);
    glow(c, p.x, p.y, p.w * 0.725, p.h * 0.479, '#cf113f', 0.299 * light);
    for (const d of boxes) {
      const flash = pulse(t, 261 + (d.x / w) * 498 + 136 * d.r, 236);
      glow(
        c,
        d.x,
        d.y,
        24 * u,
        38 * u,
        '#ff7641',
        (0.173 + 0.538 * flash) * (0.732 + 0.176 * Math.sin(t * 0.006 + d.phase))
      );
    }
    for (const d of seeded.slice(0, 58)) {
      const x =
        w *
        (d.x * 1.2 - 0.035 - 0.258 * roll * (0.449 + d.r) + 0.044 * Math.sin(roll * 5.8 + d.phase));
      const y = h * (d.y - 0.171 + 0.366 * roll * (0.628 + d.speed));
      const a = d.phase + roll * (2.641 + 3.739 * d.speed);
      const front = d.r > 0.805;
      if (front && Math.abs(x - p.x) < p.w * 0.553 && y < p.y + 0.117 * p.h) continue;
      if (d.i % 3 === 0 || front) petal(front ? f : c, x, y, u * (5.38 + 14 * d.r ** 4), a, d.r);
      else glow(c, x, y, 3.77 * u, 3.77 * u, '#ffa399', 0.245 + 0.247 * Math.sin(a) ** 2);
    }
    const at = lensCentre(mesh, p, t);
    const radius = 0.0412 * p.w;
    const glint = fade(572, 1016, t);
    f.save();
    f.globalAlpha *= fade(376, 632, t) * (1 - fade(1018, 1262, t));
    f.translate(at.x, at.y);
    f.rotate(-0.372);
    f.beginPath();
    f.ellipse(0, 0, radius * 0.955, radius * 1.024, 0, 0, Math.PI * 2);
    f.clip();
    const shift = radius * (1.52 - 3.27 * glint);
    f.fillStyle = stops(f.createLinearGradient(shift - radius, 0, shift + radius, 0), [
      [0, '#c5dbff00'],
      [0.194, '#758dfe64'],
      [0.376, '#9ccfff83'],
      [0.409, '#fefdfbdb'],
      [0.534, '#d9ffffbe'],
      [0.544, '#dae9ff27'],
      [1, '#9ceaff00'],
    ]);
    f.fillRect(-radius, -1.1 * radius, 2 * radius, 2.2 * radius);
    f.restore();
    glow(f, at.x, at.y, radius * 2.63, radius * 2.3, '#89cfff', 0.236 * cue);
    gleam(
      f,
      { x: at.x - 0.73 * radius, y: at.y - 0.681 * radius },
      radius * 0.96,
      '#c8fcff',
      pulse(t, 899, 81),
      -0.471,
      1.473
    );
    gleam(f, point(p, 0.49, 0.449), u * 11, '#84ecff', pulse(t, 999, 119), 0.003, 0.768);
  };
}
