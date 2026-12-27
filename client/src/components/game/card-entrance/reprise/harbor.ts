import { glow, fade, pulse, stops, type C } from '@/components/game/card-entrance/ren/light';
import { point, type Stage, type Room } from './drape';
import type { Pose } from './portrait';
import { gleam, bulbs, water, bokeh } from './optics';

// Continue the two real cloth edges of the illustration: behind the stem and
// down the near side. Keep both planes locked to the glass as the camera eases.
function makeCloth() {
  const textile = document.createElement('canvas');
  textile.width = 1296;
  textile.height = 654;
  const c = textile.getContext('2d')!;
  const heat = 0.46;
  c.setTransform(864, 0, 0, 1211, 950.4, -0.475 * 1211);
  c.save();
  const penumbra = (
    x: number,
    y: number,
    rx: number,
    ry: number,
    color: string,
    power: number,
    ang = 0
  ) => {
    c.save();
    c.scale(0.001, 0.001);
    glow(c, x * 1000, y * 1000, rx * 1000, ry * 1000, color, power, ang);
    c.restore();
  };
  c.beginPath();
  c.moveTo(-1.109, 0.65);
  c.bezierCurveTo(-0.723, 0.571, -0.247, 0.553, 0.14, 0.598);
  c.lineTo(0.352, 0.635);
  c.lineTo(0.352, 0.686);
  c.lineTo(0.385, 1.07);
  c.lineTo(-1.08, 1.07);
  c.closePath();
  c.clip();
  c.fillStyle = stops(c.createLinearGradient(0.18, 0.509, 0.122, 0.697), [
    [0, '#8c5b53'],
    [0.29, '#c99069'],
    [0.56, '#ffe0b1'],
    [0.805, '#ffefd1'],
    [1, '#d7b794'],
  ]);
  c.fillRect(-1.08, 0.488, 1.5, 0.59);
  penumbra(-0.355, 0.604, 0.569, 0.136, '#ffb064', 0.416 + 0.285 * heat);
  penumbra(0.08, 0.633, 0.44, 0.063, '#fff3df', 0.74);
  // Occlusion immediately under the glass foot and the glove.
  penumbra(0.299, 0.647, 0.131, 0.016, '#522b24', 0.52, 0.071);
  penumbra(0.221, 0.637, 0.077, 0.005, '#21041d', 0.8);
  penumbra(0.139, 0.644, 0.097, 0.008, '#ffb449', 0.42 + 0.218 * heat, -0.02);
  c.fillStyle = stops(c.createLinearGradient(0.29, 0.684, 0.24, 0.891), [
    [0, '#b69e82'],
    [0.046, '#8c705e'],
    [0.27, '#936958'],
    [0.69, '#5e3840'],
    [1, '#221226'],
  ]);
  c.beginPath();
  c.moveTo(-1.084, 0.723);
  c.bezierCurveTo(-0.77, 0.698, -0.28, 0.68, 0.355, 0.684);
  c.lineTo(0.4, 1.07);
  c.lineTo(-1.08, 1.07);
  c.closePath();
  c.fill();
  c.strokeStyle = '#ffdeb9c2';
  c.lineWidth = 0.00138;
  c.stroke();
  for (const [x, k, op] of [
    [-0.51, 0.19, 0.46],
    [-0.34, 0.3, 0.34],
    [-0.17, 0.14, 0.27],
    [-0.107, 0.186, 0.29],
    [0.022, 0.052, 0.32],
  ]) {
    penumbra(x, 0.782, k, 0.253, '#442634', op, 0.58);
    penumbra(x + 0.04, 0.737, 0.033, 0.212, '#ffc87f', op * 0.52, 0.42);
  }
  c.fillStyle = stops(c.createLinearGradient(-1.044, 0.57, 0.22, 0.73), [
    [0, '#260f2400'],
    [0.33, '#9f51588c'],
    [0.615, '#ffb76d48'],
    [0.874, '#fff3e300'],
  ]);
  c.fillRect(-1.15, 0.484, 1.62, 0.609);
  c.fillStyle = stops(c.createLinearGradient(0, 0.66, 0, 0.923), [
    [0, '#270b1b00'],
    [0.236, '#2c112553'],
    [0.64, '#1d0b1ec1'],
    [1, '#1d081c'],
  ]);
  c.fillRect(-1.12, 0.66, 1.55, 0.423);
  const spread = stops(c.createLinearGradient(-1, 0.595, 0.23, 0.595), [
    [0, '#251127'],
    [0.32, '#221127a9'],
    [0.79, '#24112100'],
  ]);
  c.fillStyle = spread;
  c.fillRect(-1.12, 0.51, 1.5, 0.56);
  c.restore();
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = stops(c.createLinearGradient(0, 0.713, 0, 0.985), [
    [0, '#000'],
    [0.342, '#000b'],
    [0.656, '#0003'],
    [1, '#0000'],
  ]);
  c.fillRect(-1.15, 0.453, 1.59, 0.63);
  c.fillStyle = stops(c.createLinearGradient(-1.07, 0.68, 0.373, 0.68), [
    [0, '#0000'],
    [0.216, '#000a'],
    [0.46, '#000'],
    [0.86, '#000'],
    [1, '#0000'],
  ]);
  c.fillRect(-1.15, 0.453, 1.59, 0.63);
  return textile;
}
function linen(c: C, p: Pose, t: number, heat: number, fabric: HTMLCanvasElement) {
  const power = 1 - fade(1227, 1413, t);
  if (power < 0.001) return;
  const a = point(p, -1.1, 0.475);
  c.save();
  c.globalAlpha *= power;
  c.drawImage(fabric, a.x, a.y, 1.5 * p.w, 0.54 * p.h);
  const b = point(p, 0.215, 0.641);
  glow(c, b.x, b.y, 0.37 * p.w, 0.044 * p.h, '#ffe2a2', 0.24 * heat, -0.02);
  c.restore();
  // Fade the table into the same foreground shadow as the illustration.
  glow(c, p.x - 0.51 * p.w, p.y + 0.474 * p.h, p.w * 1.33, p.h * 0.31, '#200c21', power * 0.85);
}

export function harbor(room: Room): Stage {
  const { w, h, map, u, seeded } = room;
  const fabric = makeCloth();
  const tower = map(0.271, 0.456),
    lamp = map(0.036, 0.408);
  const lights = bulbs(room, 37, Math.max(7, 27 * u), (x, y, r, g) =>
    y > 0.515 && y < 0.746 && x > 0.092 && x < 0.937 && r > 144 && r > g ? g / 170 : 0
  );
  return (back, front, env, p, t) => {
    const phase = t / 1000;
    const focus = pulse(t, 654, 181),
      release = 1 - fade(1174, 1397, t);
    const g = point(p, 0.222, 0.477),
      l = point(p, 0.192, 0.414);
    const reach = Math.min(p.h * 0.00142, env.u * 1.58);
    glow(back, w * 0.484, h * 0.346, w * 0.391, h * 0.58, '#270b25', 0.454);
    glow(back, lamp.x, lamp.y, h * 0.398, h * 0.452, '#ff802f', 0.28 + 0.219 * focus);
    glow(
      back,
      w * 0.925,
      h * 0.557,
      w * 0.224,
      h * 0.159,
      '#fb9790',
      0.12 + 0.025 * Math.cos(phase * 2)
    );
    for (const s of lights) {
      const f = (0.5 + 0.5 * Math.sin(phase * 4.3 + s.phase)) ** 2;
      const r = 1.5 + s.r * 2 + f * s.r * 6;
      const e = f * s.level;
      glow(back, s.x, s.y, r * u, r * u, '#ffbf75', 0.628 * e);
      glow(back, s.x, s.y, 2 * u, 2 * u, '#fffbdb', e);
    }
    const signal = pulse(t, 324, 96) + 0.47 * pulse(t, 1225, 97);
    glow(back, tower.x, tower.y, 14 * u, 18 * u, '#ff4c33', signal);
    glow(back, tower.x, tower.y, 2.6 * u, 3 * u, '#fffbd1', signal);
    glow(back, tower.x, tower.y + h * 0.091, 32 * u, 75 * u, '#ff672b', 0.27 + 0.19 * signal);
    water(back, env, t, map(0.273, 0.644), 0.132 * h, 0.038 * w, '#ff9533', 0.43, 12);
    water(back, env, t, map(0.784, 0.708), 0.096 * h, 0.077 * w, '#ffb67b', 0.29, 16, 30);
    // An oblique reflection in the bay window. Its colour reaches the stem before the dress.
    const shift = fade(177, 1183, t);
    const line = stops(
      back.createLinearGradient(
        w * (-0.18 + shift * 0.38),
        h * 0.58,
        w * (0.006 + shift * 0.38),
        h * 0.64
      ),
      [
        [0, '#fed39400'],
        [0.359, '#ffd9990b'],
        [0.55, '#ffc89f0d'],
        [0.572, '#ffefb010'],
        [0.576, '#ffe0b405'],
        [0.65, '#ff973013'],
        [0.657, '#ffdda500'],
      ]
    );
    back.fillStyle = line;
    back.fillRect(0, 0, w, h * 0.85);
    // The eye goes glass, gloved hand, face; keep all light off the iris itself.
    glow(back, g.x, g.y, p.h * 0.278, p.h * 0.307, '#ff933a', 0.222 + 0.43 * focus);
    linen(back, p, t, focus, fabric);
    if (release > 0.003) {
      const gold = reach;
      front.save();
      front.globalAlpha *= release;
      glow(front, g.x, g.y, p.w * 0.084, p.h * 0.093, '#ffab35', 0.084 + 0.216 * focus);
      // Small vertical effervescence inside the glass, with a separate rim catch.
      for (const s of seeded.slice(0, 13)) {
        const f = (s.r + phase * (0.58 + s.speed * 0.897)) % 1;
        const x =
          g.x +
          (s.f - 0.5) * p.w * (0.024 + 0.026 * f) +
          gold * 0.73 * Math.sin(phase * 8 + s.phase);
        const y = p.y + (0.025 - 0.086 * f) * p.h;
        const size = (0.64 + 1.28 * s.x) * gold;
        glow(front, x, y, size, size, '#fffef0', Math.sin(f * Math.PI) * 0.944);
      }
      glow(
        front,
        g.x + p.w * 0.025,
        g.y - 0.015 * p.h,
        p.w * 0.007,
        0.058 * p.h,
        '#fffef8',
        0.78 * focus,
        -0.067
      );
      glow(
        front,
        g.x - 0.015 * p.w,
        g.y + 0.013 * p.h,
        p.w * 0.01,
        0.041 * p.h,
        '#fffbce',
        0.552 * focus,
        0.102
      );
      const hit = pulse(t, 636, 91);
      gleam(front, l, (8 + 17 * hit) * gold, '#ffe2a1', 0.08 + 0.85 * hit, -0.104, 1.44);
      gleam(
        front,
        point(p, 0.203, 0.633),
        14 * gold,
        '#ffe299',
        0.7 * pulse(t, 761, 91),
        -0.06,
        0.935
      );
      gleam(
        front,
        point(p, 0.46, 0.427),
        11 * gold,
        '#ffb677',
        0.763 * pulse(t, 833, 84),
        0.17,
        0.87
      );
      gleam(
        front,
        point(p, 0.326, 0.313),
        9 * gold,
        '#fff0bb',
        0.73 * pulse(t, 942, 101),
        0.268,
        0.78
      );
      front.restore();
      const x = Math.max(0, p.x - p.w * 0.98);
      for (const [dx, dy, r, b] of [
        [-0.103, 0.769, 90, 0.28],
        [-0.002, 0.823, 25, 0.17],
        [0.058, 0.79, 11, 0.15],
        [-0.051, 0.911, 45, 0.19],
        [0.081, 0.926, 94, 0.15],
      ]) {
        bokeh(
          front,
          x + dx * w + Math.sin(phase * 0.74 + b) * 10 * u,
          h * dy - r * 0.076 * shift,
          r * gold,
          '#ffbe72',
          b * release * (0.73 + 0.38 * focus)
        );
      }
      glow(front, x, h * 0.798, h * 0.319, h * 0.322, '#fb7526', 0.22 * release);
      bokeh(front, w * 0.996, h * 0.734, 78 * u, '#ed7551', 0.173 * release);
    }
  };
}
