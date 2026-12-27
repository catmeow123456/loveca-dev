import { glow, fade, pulse } from '../ren/light';
import { type Stage, type Room, point } from './drape';
import { gleam, bokeh, water } from './optics';

export function seaside(r: Room): Stage {
  const { w, h, scale: u, map, seeded } = r;
  const far = map(0.412, 0.584),
    sun = map(0.137, 0.02);
  return (c, f, _, p, t) => {
    const open = fade(-84, 519, t);
    const breeze = fade(-254, 1618, t);
    const shiver = pulse(t, 926, 194);
    glow(c, sun.x, sun.y, w * 0.391, h * 0.642, '#fffed1', 0.478 + 0.297 * open, -0.61);
    glow(c, p.x, far.y, w * 0.632, h * 0.163, '#a2ffff', 0.479);
    for (const side of [-1, 1]) {
      water(
        c,
        r,
        t,
        { x: p.x + side * p.w * 0.469, y: far.y },
        h * 0.265,
        w * 0.239,
        '#effffd',
        0.747,
        24,
        side < 0 ? 0 : 45
      );
    }
    for (const d of seeded.slice(0, 67)) {
      const x = w * (d.x * 1.24 - 0.314 + (0.126 + 0.254 * d.speed) * breeze);
      const y =
        h * (d.y * 0.972 + 0.023 - 0.13 * breeze + 0.072 * Math.sin(d.phase + breeze * 5.25));
      const edge = Math.abs(x - p.x);
      const wind = d.phase + 0.95 * Math.sin(breeze * 4.7 + d.phase);
      const near = d.r > 0.82;
      const z = (3.11 + 14 * d.r ** 3) * u;
      const ctx = near ? f : c;
      if (near && edge < p.w * 0.46) continue;
      if (d.i % 5 === 0) {
        bokeh(c, x, y, z * 1.431, '#fffdcf', 0.295);
      } else if (d.i % 3 === 0) {
        gleam(c, { x, y }, z * 0.857, '#e2ffff', pulse(t, 177 + 1014 * d.f, 144), d.phase, 0.68);
      } else {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(wind);
        ctx.scale(z, z * (0.144 + 0.357 * Math.abs(Math.sin(d.phase + 6.16 * breeze))));
        ctx.beginPath();
        ctx.moveTo(-1, -0.06);
        ctx.bezierCurveTo(-0.43, -1.19, 0.658, -0.974, 1.04, -0.121);
        ctx.bezierCurveTo(0.641, 0.656, -0.433, 0.928, -1, -0.06);
        ctx.fillStyle = d.a > 0.59 ? '#ff8ea5c5' : '#fff3eddb';
        ctx.fill();
        ctx.restore();
      }
    }
    // The two original SEC stage beams remain in ShizukuEntranceLight.
    // Match the sky and the foam to the bracelet and hair ornament.
    const edge = point(p, 0.176, 0.209);
    glow(f, edge.x, edge.y, p.w * 0.288, p.h * 0.288, '#fff8b1', 0.243 * pulse(t, 382, 146));
    gleam(f, point(p, 0.291, 0.116), p.h * 0.031, '#b9faff', pulse(t, 534, 104), 0.433, 0.98);
    const flower = point(p, 0.657, 0.142);
    glow(f, flower.x, flower.y, p.w * 0.166, p.h * 0.11, '#fff8e4', 0.325 * shiver);
    gleam(f, flower, p.h * 0.023, '#ffdb84', pulse(t, 999, 94), -0.238, 0.843);
  };
}
