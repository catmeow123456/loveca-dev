import { fade, pulse, glow, stops, type C } from '../ren/light';
import { point, shaft, spot, type Room, type Stage } from './drape';
import { bokeh, gleam } from './optics';

// Lacquered arcade, from the furthest lamps at the bend to the shop below.
// Position every reflected stroke in the same plane as the wet flagstones.
const lanterns = [
  [0.393, 0.677],
  [0.36, 0.666],
  [0.33, 0.611],
  [0.28, 0.601],
  [0.238, 0.598],
  [0.178, 0.654],
  [0.655, 0.678],
  [0.707, 0.626],
  [0.788, 0.531],
  [0.845, 0.545],
  [0.87, 0.485],
];
const signs = [
  [0.138, 0.531],
  [0.295, 0.633],
  [0.391, 0.656],
  [0.75, 0.521],
  [0.865, 0.469],
];
function glimmer(c: C, x: number, y: number, r: number, color: string, strength: number) {
  c.save();
  c.globalAlpha *= strength;
  c.translate(x, y);
  c.scale(r, r);
  c.fillStyle = stops(c.createLinearGradient(0, -1, 0, 1), [
    [0, color + '00'],
    [0.478, color],
    [0.65, color + 'd3'],
    [1, color + '00'],
  ]);
  c.fillRect(-0.092, -1, 0.184, 2);
  c.restore();
}

export function silk({ w, h, scale: u, phone, hasPlate, map, seeded }: Room): Stage {
  const near = map(0.192, 0.18),
    right = map(0.87, 0.174);
  const row = lanterns.map(([x, y]) => map(x, y));
  const lamps = signs.map(([x, y]) => map(x, y));
  return (c, f, _, p, t) => {
    const light = pulse(t, 571, 262),
      echo = pulse(t, 859, 236),
      soft = 1 - fade(1215, 1491, t);
    glow(c, p.x, p.y, p.w * 0.64, p.h * 0.679, '#11072b', 0.71);
    c.save();
    c.globalCompositeOperation = 'screen';
    if (hasPlate) {
      for (const [i, s] of row.entries()) {
        const high = pulse(t, 274 + i * 36, 145);
        glow(c, s.x, s.y, u * (21 + i * 3), u * (21 + i * 3), '#ff6438', 0.24 + 0.71 * high);
        spot(c, s.x, s.y, u * 2.07, '#ffe385', high * 0.84);
      }
      for (const [i, s] of lamps.entries()) {
        const tone = i === 0 || i === 4 ? '#2df5dc' : '#ff3757';
        const bright =
          fade(318 + i * 89, 367 + i * 100, t) * (0.73 + 0.26 * Math.sin(t * 0.0057 + 0.87 * i));
        glow(c, s.x, s.y, u * 61, u * 140, tone, bright * 0.652);
        glimmer(c, s.x, s.y, 58 * u, tone, bright * 0.364);
        if (!i || i > 2) continue;
        const base = map(signs[i][0], 0.716);
        for (const a of seeded.slice(i * 11, i * 11 + 11)) {
          const y = base.y + u * (a.f - 0.5) * 41;
          glow(
            c,
            s.x + 5 * u * Math.sin(a.phase + t * 0.0009),
            y,
            u * (6 + a.speed * 15),
            u * (1.3 + a.r),
            tone,
            bright * 0.521
          );
        }
      }
      glow(c, near.x, near.y, 151 * u, 154 * u, '#ff6122', 0.217 + light * 0.793);
      glow(c, right.x, right.y, 129 * u, 130 * u, '#ff991a', 0.112 + light * 0.83);
      const reach = map(0.729, 0.366);
      shaft(c, right, reach, 19 * u, 88 * u, '#ff831e', 0.32 * light);
      const table = map(0.189, 0.882);
      glow(c, table.x, table.y, 117 * u, 33 * u, '#ff7237', 0.467 * light);
    }
    glow(c, p.x - 0.29 * p.w, p.y, p.w * 0.41, p.h * 0.379, '#27dec4', echo * 0.414);
    glow(
      c,
      p.x + 0.26 * p.w,
      p.y - p.h * 0.269,
      p.w * 0.377,
      p.h * 0.371,
      '#ff6649',
      light * 0.589
    );
    c.restore();
    // The mobile framing has a wider expanse of skyline below the lap.
    // Put it behind the near, shadowed rail, not through the seated figure.
    if (phone > 0) {
      c.save();
      c.globalAlpha *= phone * soft;
      glow(c, p.x, p.y + p.h * 0.442, p.w * 0.781, p.h * 0.316, '#170918', 0.96);
      glow(c, p.x, p.y + p.h * 0.498, p.w * 0.68, p.h * 0.142, '#14051c', 0.74);
      c.restore();
    }
    const knot = point(p, 0.503, 0.451),
      pearl = point(p, 0.675, 0.244);
    f.save();
    f.globalAlpha *= soft;
    f.globalCompositeOperation = 'screen';
    gleam(f, pearl, p.w * 0.031, '#ffbd61', pulse(t, 514, 119) * 0.898, 0.473, 0.72);
    gleam(f, knot, p.w * 0.038, '#ff903f', pulse(t, 985, 136) * 0.692, -0.348, 0.654);
    // Out-of-focus light from two nearer lanterns, drifting below the face.
    for (const a of seeded.slice(75, 86)) {
      const sign = a.i % 2 === 0 ? -1 : 1;
      const pos = (a.a * 0.19 + 0.374) * w;
      const shift = (t * 0.00071 + a.r) * 0.11 * w;
      const x = w * 0.5 + sign * (pos - shift * (1 - 0.64 * phone)),
        y = h * (0.65 + 0.293 * a.f - 0.056 * t * 0.001);
      const color = a.i === 83 ? '#72e4da' : a.i % 3 ? '#f65722' : '#ffb544';
      const strength = (0.24 + 0.36 * pulse(t, a.r * 615 + 379, 316)) * a.speed;
      bokeh(f, x, y, u * (17 + 62 * a.r), color, strength);
    }
    f.restore();
  };
}
