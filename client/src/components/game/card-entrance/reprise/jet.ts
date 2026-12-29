import { entranceLayerFrame } from '@/lib/cardEntranceArticulation';
import type { EntranceMeshProfile } from '@/lib/cardEntranceProfiles';
import { fade, mix, glow, pulse, stops, type C, type Point } from '../ren/light';
import { spot, type Room } from './drape';
import type { Pose } from './portrait';
import { water, gleam, bokeh } from './optics';

type Aim = Pick<Pose, 'x' | 'y' | 'w' | 'h' | 'animated'>;
const valves = {
  kanan: { x: 0.994, y: 0.105, angle: -0.492, start: 472, end: 889 },
  hanamaru: { x: 0.028, y: 0.403, angle: Math.PI + 0.275, start: 548, end: 952 },
} as const;
type Player = keyof typeof valves;

// Track the outer lip in pixel space, in the same order as the mesh.
// Both nozzles are inside the rigid region and above the waist blend.
export function nozzle(id: Player, mesh: EntranceMeshProfile, p: Aim, t: number) {
  const v = valves[id];
  let x = v.x * p.w,
    y = v.y * p.h,
    angle: number = v.angle;
  const body = mesh.portraitMotion;
  if (body && p.animated) {
    const spin = ([cx, cy]: readonly [number, number], theta: number) => {
      const dx = x - cx * p.w,
        dy = y - cy * p.h;
      x = cx * p.w + dx * Math.cos(theta) - dy * Math.sin(theta);
      y = cy * p.h + dx * Math.sin(theta) + dy * Math.cos(theta);
      angle += theta;
    };
    const part = body.attachedPart;
    if (part) {
      const frame = entranceLayerFrame(t * 0.001, part, false);
      spin(part.pivot, mix(part.angles[0], part.angles[1], frame.arm));
    }
    const shift = entranceLayerFrame(t * 0.001, body, false).body;
    spin(body.pivot, body.angle * shift);
    x += body.travel[0] * p.w * shift;
    y += body.travel[1] * p.h * shift;
  }
  return { x: p.x + x - p.w * 0.5, y: p.y + y - p.h * 0.5, angle };
}

export function inlet(r: Room, c: C, p: Pose, t: number) {
  const { w, h, scale: u, map, seeded } = r;
  const pt = map(0.063, 0.024);
  const sun = { x: Math.max(-w * 0.041, pt.x), y: Math.max(-h * 0.046, pt.y) };
  const glint = pulse(t, 488, 291);
  glow(c, sun.x, sun.y, w * 0.383, h * 0.335, '#ffefa7', 0.727 + 0.188 * glint);
  glow(c, p.x, p.y + 0.149 * p.h, p.w * 0.977, p.h * 0.437, '#50ebf6', 0.393);
  const beach = map(0.172, 0.512);
  const bright = map(0.847, 0.481);
  water(
    c,
    r,
    t,
    { x: Math.max(0.129 * w, beach.x), y: beach.y },
    h * 0.197,
    w * 0.164,
    '#fff9d6',
    0.962,
    29
  );
  water(c, r, t, { x: bright.x, y: bright.y }, h * 0.151, w * 0.143, '#9cfeff', 0.952, 21, 13);
  for (let i = 0; i < 32; i++) {
    const a = seeded[i],
      y = beach.y + h * (a.y * a.y * 0.206 + 0.045);
    const flash = pulse((t + 1275 * a.f) % 1060, 572, 79 + 86 * a.speed);
    if (i % 4 === 1)
      gleam(c, { x: a.x * w, y }, u * (4 + 9 * a.r), '#fff5c0', 0.87 * flash, -0.09, 0.81);
    else spot(c, a.x * w, y, (1 + 2 * a.r) * u, '#f7ffff', 0.81 * flash);
  }
}

// One surface, a tapering white edge and detached drops. The tail keeps
// travelling when the pressure falls, so it never reels back to the gun.
export function squirt(c: C, r: Room, p: Pose, t: number, mesh: EntranceMeshProfile, id: Player) {
  const v = valves[id];
  const low = id === 'hanamaru';
  const elapsed = t - v.start;
  const pressure = fade(0, 65, elapsed) * (1 - fade(v.end - 111, v.end, t));
  const fadeOut = 1 - fade(1078, 1227, t);
  if (elapsed < 0 || fadeOut <= 0) return undefined;
  const { x, y, angle } = nozzle(id, mesh, p, t);
  const reach = p.h * (low ? 0.876 : 0.664),
    thick = p.h * (low ? 0.013 : 0.0096);
  const speed = low ? 307 : 229;
  const lead = Math.min(1, elapsed / speed);
  const trail = Math.max(0, (t - v.end) / speed);
  const direction = low ? -1 : 1;
  const gravity = p.h * (low ? 0.157 : 0.063);
  const waterY = (q: number) => q * q * gravity * direction;
  // During a crop the jet can leave through the top rather than the
  // side. Intersect the same parabola with the visible part of the board.
  const along = (q: number) => ({
    x: x + Math.cos(angle) * q * reach - Math.sin(angle) * waterY(q),
    y: y + Math.sin(angle) * q * reach + Math.cos(angle) * waterY(q),
  });
  let before = 0,
    after = 1;
  for (let i = 0; i < 9; i++) {
    const q = 0.5 * (before + after);
    const { x: X, y: Y } = along(q);
    if (X < 0 || X > r.w || Y < p.clearance) after = q;
    else before = q;
  }
  const edge = along(after);
  const arrival = elapsed - speed * after;
  const wave = (q: number) =>
    thick *
    q *
    (0.87 * Math.sin(23 * q - elapsed * 0.047) + 0.42 * Math.cos(62 * q - elapsed * 0.118));
  c.save();
  c.globalAlpha *= fadeOut;
  c.translate(x, y);
  c.rotate(angle);
  const radius = (q: number) =>
    thick *
    (low ? 0.844 + q * 1.97 : 0.787 + 0.96 * q) *
    (0.673 + 0.327 * fade(0, 0.075, lead - q)) *
    (0.29 + 0.71 * fade(-56, 52, v.end - t + q * speed));
  if (trail < lead) {
    const strip = (u: number, v: number, paint: string | CanvasGradient) => {
      const edge = (i: number, k: number) => {
        const q = mix(trail, lead, i / 48);
        c.lineTo(
          reach * q,
          waterY(q) +
            wave(q) +
            radius(q) * (k + q * 0.311 * Math.sin(47 * q - elapsed * 0.154 + 4.94 * k))
        );
      };
      c.beginPath();
      for (let i = 0; i <= 48; i++) edge(i, u);
      for (let i = 48; i >= 0; i--) edge(i, v);
      c.closePath();
      c.fillStyle = paint;
      c.fill();
    };
    strip(
      -0.91,
      1.027,
      stops(c.createLinearGradient(0, 0, reach, 0), [
        [0, '#c5fcffff'],
        [0.21, '#50d6f9d9'],
        [0.54, '#059cd6ab'],
        [1, '#64cce827'],
      ])
    );
    strip(-direction * 0.87, -direction * 0.433, '#ffffffee');
    strip(direction * 0.475, direction * 0.95, '#b0ffffd5');
    strip(-0.11, 0.051, '#fafaffc1');
    glow(c, 0, 0, thick * 4.23, thick * 2.633, '#73f9ff', 0.87 * pressure);
  }
  const a0 = c.globalAlpha;
  for (let i = 0; i < 69; i++) {
    const d = r.seeded[i];
    const q = (t - v.start - d.x * (v.end - v.start - 41)) / speed;
    if (q < 0 || q > 1.51) continue;
    const z = q * (0.66 + d.a * 0.401);
    const spread = thick * (1.35 + (low ? 16 : 12) * q);
    const X = z * reach;
    const Y = waterY(q) + (d.f - 0.5) * spread;
    const size = (0.066 + 0.396 * d.r * d.r) * thick * (0.584 + q * (low ? 2.11 : 1));
    c.globalAlpha = a0 * fade(0.02, 0.113, z) * (1 - fade(0.76, 1.4, z));
    c.fillStyle = i % 3 === 0 ? '#78dbefbc' : '#ffffffd8';
    c.beginPath();
    c.ellipse(X, Y, size * (2.67 - q), size, direction * q * 0.21, 0, 6.284);
    c.fill();
    if (i % 7 === 0) spot(c, X - size, Y - size * 0.5, size * 0.532, '#fffef5');
  }
  c.restore();
  gleam(c, { x, y }, thick * 2.762, '#d2ffff', pulse(elapsed, 71, 65), angle, 0.781);
  if (arrival > 0) {
    c.save();
    c.globalAlpha *= fadeOut;
    drops(c, r, arrival, edge, direction);
    c.restore();
    return { ...edge, age: arrival };
  }
  return undefined;
}

// A few clear drops from the impact at the edge of the lens, well outside the eyes.
// Only the empty environment is refracted, never the board or hand.
function drops(c: C, r: Room, t: number, at: Point, side: number) {
  const { w, h, scale: u, seeded } = r;
  c.save();
  const value = c.globalAlpha;
  for (let i = 0; i < 14; i++) {
    const d = seeded[i + 69];
    const age = (t - 177 * d.a) * 0.001;
    if (age < 0 || age > 0.832) continue;
    const s = d.r * d.r;
    const rad = u * (2.3 + 9.5 * s);
    const x = at.x - side * (w * ((d.x - 0.224) * 0.106 + 0.091 * age) + rad);
    const y = at.y + h * ((d.f - 0.396) * 0.247 + age * (1.27 * age - 0.51));
    if (x > w + rad || x < -rad || y < -rad || y > h + rad) continue;
    c.globalAlpha = value * fade(0, 0.061, age) * (1 - fade(0.326, 0.695, age));
    if (d.i % 4 === 0) {
      bokeh(c, x, y, rad * 2.37, '#d6f9ff', 0.581);
      continue;
    }
    c.save();
    c.translate(x, y);
    c.rotate(-side * age * 1.61);
    c.scale(rad, rad * (1.26 + age * 1.17));
    c.beginPath();
    c.arc(0, 0, 1, 0, 6.284);
    c.clip();
    if (r.hasPlate) {
      c.save();
      c.globalAlpha *= 0.59;
      const S = r.surface;
      c.drawImage(
        S,
        (0.312 + 0.34 * d.y) * S.width,
        0.36 * S.height,
        S.width * 0.138,
        0.236 * S.height,
        -1,
        -1,
        2,
        2
      );
      c.restore();
    }
    c.fillStyle = stops(c.createRadialGradient(-0.21, -0.251, 0.11, 0, 0, 1), [
      [0, '#efffff18'],
      [0.648, '#078fc31f'],
      [0.831, '#146bb877'],
      [1, '#aaffffea'],
    ]);
    c.fillRect(-1, -1, 2, 2);
    spot(c, -0.397, -0.573, 0.211, '#ffffff', 0.953);
    glow(c, 0.238, 0.684, 0.817, 0.265, '#f2fffb', 0.886, -0.34);
    c.restore();
  }
  c.restore();
}
