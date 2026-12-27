import { fade, pulse, glow, curve, stops, type C } from '../ren/light';
import { point, spot, shaft, type Room, type Stage } from './drape';
import { gleam, bokeh } from './optics';

// The airborne sepals come from the shop buckets, never from the face or hat.
// One side of each small folded leaf rolls out of the sun as it turns.
function sepal(c: C, x: number, y: number, r: number, a: number, roll: number, cream: boolean) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(r, r * (0.095 + 0.37 * Math.abs(roll)));
  c.fillStyle = stops(c.createLinearGradient(-0.9, -0.8, 0.56, 0.6), [
    [0, cream ? '#fffbda' : '#ffffa6'],
    [0.55, cream ? '#fff' : '#c9e84f'],
    [1, cream ? '#ffb5a2' : '#6da040'],
  ]);
  c.beginPath();
  c.moveTo(-1, 0);
  c.bezierCurveTo(-0.824, -1, 0.74, -0.943, 1, -0.36);
  c.quadraticCurveTo(0.52, 1.32, -1, 0);
  c.fill();
  c.fillStyle = roll < 0 ? '#fffad385' : '#347d4a48';
  c.beginPath();
  c.moveTo(-1, 0);
  c.quadraticCurveTo(0.18, 0.06, 1, -0.36);
  c.quadraticCurveTo(0.52, 1.32, -1, 0);
  c.fill();
  c.restore();
}

export function veranda({ w, h, phone, seeded, scale: u, map }: Room): Stage {
  const sun = map(0.938, 0.008);
  const green = '#b6ef7f';
  const blossoms = [
    [0.675, 0.295],
    [0.761, 0.32],
    [0.687, 0.352],
  ];
  const gleams = [
    [0.116, 0.595],
    [0.174, 0.761],
    [0.848, 0.691],
    [0.944, 0.366],
    [0.061, 0.216],
  ].map(([x, y]) => map(x, y));
  return (c, f, _, p, t) => {
    const shine = pulse(t, 624, 275),
      hat = pulse(t, 409, 139);
    const flow = fade(268, 1462, t);
    const cue = point(p, 0.708, 0.325),
      glance = point(p, 0.568, 0.044);
    c.save();
    c.globalCompositeOperation = 'screen';
    const high = { x: w * 0.888 + sun.x * 0.112, y: -0.06 * h };
    glow(c, high.x, high.y, w * 0.43, h * 0.579, '#fffcc1', 0.616 + 0.38 * shine);
    for (const [dx, gap, width] of [
      [0, 0.094, 0.056],
      [0.114, 0.15, 0.021],
      [0.189, 0.123, 0.042],
    ]) {
      const dist = flow * 0.15;
      shaft(
        c,
        { x: high.x + w * (dist - dx), y: high.y },
        { x: w * (gap + dist - dx), y: 0.9 * h },
        w * width,
        w * (width + 0.057),
        '#fffcce',
        0.107 + 0.286 * shine
      );
    }
    for (const [i, q] of gleams.entries())
      gleam(c, q, (10 + i * 4) * u, '#fffcce', pulse(t, 330 + i * 165, 128) * 0.936, -0.13, 0.669);
    for (const a of seeded.slice(0, 35)) {
      const x = a.x * w + w * 0.113 * flow,
        y = a.y * h * 0.88 + 0.021 * h * Math.cos(5 * flow + a.phase);
      const power = a.a * (0.181 + 0.685 * pulse(t, 250 + a.f * 892, 192));
      if (a.r > 0.66) bokeh(c, x, y, u * (6 + 19 * a.r), '#fff4ab', power);
      else spot(c, x, y, (1 + 1.44 * a.r) * u, '#fffde7', power);
    }
    c.restore();
    // Keep the opening behind the blonde silhouette a little cooler and shaded.
    glow(c, p.x, p.y - 0.17 * p.h, p.w * 0.653, p.h * 0.55, '#246a80', 0.399);
    const cut = 1 - fade(1169, 1429, t);
    f.save();
    f.globalAlpha *= cut;
    f.globalCompositeOperation = 'screen';
    gleam(f, glance, p.w * 0.056, '#fff79f', hat * 0.839, 0.22);
    glow(f, cue.x, cue.y, p.w * 0.212, p.w * 0.198, '#fff196', shine * 0.185);
    for (const [i, [x, y]] of blossoms.entries()) {
      const a = point(p, x + (p.animated ? 0.018 : 0), y + 0.003);
      const q = pulse(t, 581 + 84 * i, 83);
      gleam(
        f,
        a,
        p.w * (i === 2 ? 0.049 : 0.029),
        '#fff5a6',
        q * (i === 2 ? 0.94 : 0.756),
        -0.245,
        0.612
      );
    }
    const pearl = point(p, 0.232, 0.584);
    gleam(f, pearl, p.w * 0.049, '#ffe9cb', pulse(t, 979, 102) * 0.893, 0.165, 0.624);
    f.restore();
    for (const a of seeded.slice(50, 72)) {
      const right = a.i % 3 !== 0,
        near = a.i % 4 === 0;
      const r = 0.56 + 0.695 * a.a;
      const z = (t - 124 - a.speed * 449) / 1090;
      if (z < 0 || z >= 1) continue;
      const x = right ? w : 0,
        d = right ? -1 : 1;
      const loc = curve(
        { x: x - 0.02 * w * d, y: h * (0.55 + 0.25 * a.y) },
        { x: x + d * w * (0.102 + 0.233 * a.r), y: h * (0.255 + 0.17 * a.y) },
        { x: x + d * w * (0.125 + 0.2 * a.r), y: h * (0.352 + 0.51 * a.y) },
        { x: x + d * w * (0.34 + 0.12 * a.r), y: h * (0.076 + 0.808 * a.y) },
        z
      );
      const opacity = fade(0, 0.211, z) * (1 - fade(0.689, 1, z)) * cut;
      const target = near ? f : c;
      target.save();
      target.globalAlpha *= opacity * (near ? 0.93 : 0.833);
      const size = (near ? 19 : 11) * u * r;
      if (near) glow(f, loc.x, loc.y, size * 1.5, size * 1.5, green, 0.329);
      sepal(
        target,
        loc.x,
        loc.y,
        size,
        a.phase + z * 5.46 * d,
        Math.sin(a.phase + z * 9.8),
        a.i % 3 === 1
      );
      target.restore();
    }
    const counterGlow = fade(745, 1331, t) * cut;
    for (const sign of [-1, 1]) {
      bokeh(
        f,
        p.x + sign * w * (0.485 - 0.156 * flow),
        h * 0.724,
        54 * u,
        '#ffebb8',
        counterGlow * 0.42 * phone
      );
    }
  };
}
