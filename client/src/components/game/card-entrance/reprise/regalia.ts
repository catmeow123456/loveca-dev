import { fade, pulse, glow, stops, spark, type Point } from '../ren/light';
import { point, shaft, spot, type Stage, type Room } from './drape';
import { gleam, bokeh } from './optics';

// The emerald upholstery belongs to the throne immediately behind the girl,
// not to the distant wall. Keep its scale relative to the gown on a phone.
function upholstery() {
  const buffer = document.createElement('canvas');
  buffer.width = 664;
  buffer.height = 630;
  const c = buffer.getContext('2d')!;
  c.translate(332, 0);
  const profile = new Path2D(
    'M-304 626V186Q-320 138-267 152C-153 144-159 51-66 50Q-23 45 0 22Q23 45 66 50C159 51 153 144 267 152Q320 138 304 186V626Z'
  );
  c.fillStyle = stops(c.createLinearGradient(-309, 0, 309, 0), [
    [0, '#173744'],
    [0.07, '#237379'],
    [0.2, '#0c4d5a'],
    [0.5, '#052332'],
    [0.9, '#105661'],
    [1, '#062e40'],
  ]);
  c.fill(profile);
  c.save();
  c.clip(profile);
  // Pinched silk around each stud. Use one small painted tile for all rows.
  const tile = document.createElement('canvas');
  tile.width = tile.height = 144;
  const b = tile.getContext('2d')!;
  b.translate(72, 72);
  glow(b, 0, 0, 54, 49, '#03151d', 0.89);
  for (let i = 0; i < 4; i++) {
    b.rotate(Math.PI / 2);
    b.fillStyle = stops(b.createLinearGradient(0, 0, 42, 43), [
      [0, '#020d1bef'],
      [0.57, '#030c1872'],
      [1, '#03263000'],
    ]);
    b.beginPath();
    b.moveTo(-3, 2);
    b.bezierCurveTo(7, 1, 18, 14, 54, 54);
    b.quadraticCurveTo(8, 14, -3, 4);
    b.fill();
    glow(b, 26, 17, 32, 3.2, '#4ed9c3', 0.18, 0.75);
  }
  spot(b, 0, 1, 7, '#08232c');
  spot(b, 0, -1.5, 6, '#244e54');
  spot(b, -0.7, -3, 4, '#4f8072');
  for (let j = 0; j < 8; j++)
    for (let i = -2; i <= 2; i++) {
      c.drawImage(tile, i * 155 + (j % 2) * 77.5 - 72, 43 + 76 * j);
    }
  c.restore();
  c.lineJoin = 'round';
  for (const [width, shade] of [
    [30, '#412117'],
    [24, '#af6232'],
    [21, '#ffc372'],
    [17, '#6d351a'],
    [13, '#b0803b'],
    [7, '#f1ce85'],
    [3, '#ffe2a0'],
  ] as const) {
    c.strokeStyle = shade;
    c.lineWidth = width;
    c.stroke(profile);
  }
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = stops(c.createLinearGradient(0, 379, 0, 625), [
    [0, '#000'],
    [0.42, '#000'],
    [1, '#0000'],
  ]);
  c.fillRect(-332, 0, 664, 630);
  return buffer;
}

export function regalia(room: Room): Stage {
  const { w, h, seeded, scale: u, map, hasPlate, phone } = room;
  const chair = upholstery();
  const chandelier = map(0.187, 0.144);
  const prism = map(0.188, 0.249);
  // On the narrowest crop only the rightmost candle and crystal remain visible.
  const glintPoint = prism.x > 0 ? prism : map(0.258, 0.195);
  const tapers = [
    [0.242, 0.448],
    [0.758, 0.449],
    [0.156, 0.076],
    [0.232, 0.094],
    [0.184, 0.177],
    [0.851, 0.043],
  ].map(([x, y], i) => ({ ...map(x, y), i }));
  return (c, f, _, p, t) => {
    const cut = 1 - fade(1232, 1444, t);
    const flash = pulse(t, 249, 111),
      glint = pulse(t, 601, 120),
      reply = pulse(t, 957, 128);
    const size = Math.min(h * 0.772, p.w * 0.98);
    const y = p.y - p.h * 0.439;
    c.save();
    c.globalAlpha *= cut;
    c.drawImage(chair, p.x - size * 0.5, y, size, size * 0.949);
    glow(c, p.x, p.y - 0.132 * p.h, size * 0.496, size * 0.572, '#000815', 0.67);
    c.restore();
    c.save();
    c.globalCompositeOperation = 'screen';
    if (hasPlate) {
      for (const a of tapers) {
        const light =
          0.18 +
          0.064 * Math.sin(a.i * 10 + t * 0.017) +
          pulse(t, a.i > 1 ? 157 + a.i * 33 : 760 + a.i * 174, 113) * 0.61;
        glow(c, a.x, a.y, 88 * u, 116 * u, '#ffa449', light);
        if (a.i < 2 && phone < 0.9)
          glow(c, a.x, h * 0.885, 78 * u, 25 * u, '#ff933e', light * 0.69);
      }
      gleam(c, glintPoint, 37 * u, '#ffe1a2', flash, 0.15);
    }
    const core = point(p, 0.412 - (p.animated ? 0.032 : 0), 0.081 + (p.animated ? 0.004 : 0));
    const start: Point = { x: chandelier.x, y: Math.min(core.y - 0.07 * h, chandelier.y) };
    shaft(
      c,
      start,
      { x: core.x + 0.155 * p.w, y: core.y + 0.34 * p.h },
      16 * u,
      117 * u,
      '#ffb55c',
      0.18 + glint * 0.39
    );
    glow(c, core.x, core.y, 228 * u, 132 * u, '#ffc967', 0.47 + glint * 0.32);
    glow(c, p.x, p.y + p.h * 0.159, p.w * 0.93, p.h * 0.38, '#a64a19', 0.235 + 0.35 * reply);
    for (const a of seeded.slice(0, 41)) {
      const x = a.x * w + u * 20 * Math.sin(a.phase + t * 0.0018),
        y = h * (a.y - 0.089 * a.f * t * 0.001);
      const high = pulse(t, 231 + a.speed * 930, 123);
      if (a.r > 0.9) spark(c, x, y, (4 + 7 * a.f) * u, '#fbd594', high * 0.68, a.phase);
      else spot(c, x, y, u * (0.64 + 1.522 * a.f), '#ffdfa1', a.a * (0.34 + 0.66 * high));
    }
    c.restore();
    f.save();
    f.globalCompositeOperation = 'screen';
    const sweep = fade(386, 803, t);
    const x = core.x + p.w * (sweep - 0.507) * 0.236;
    const yc = core.y - p.h * (sweep - 0.509) * 0.03;
    gleam(f, { x, y: yc }, p.w * 0.058, '#fff3aa', glint * 0.82, -0.244, 0.85);
    gleam(f, core, p.w * 0.073, '#ffe490', reply, -0.19, 0.884);
    const key = point(p, 0.534, 0.571);
    gleam(f, key, p.w * 0.041, '#ffdda1', pulse(t, 822, 112), -0.21, 0.63);
    const sides = [-1, 1];
    for (const side of sides) {
      const j = side < 0 ? 0 : 1;
      for (let i = 0; i < 4; i++) {
        const a = seeded[i + 63 + j * 4];
        const v = fade(0, 1600, t);
        const xp = w * (0.5 + side * (0.332 + 0.123 * a.a)) + u * side * 52 * v;
        const yp = h * (0.81 - 0.327 * a.x - 0.31 * v * a.speed);
        bokeh(
          f,
          xp,
          yp,
          (13 + a.f * 38) * u,
          i % 3 ? '#ffab4a' : '#9cdeee',
          (0.23 + 0.53 * pulse(t, 540 + a.f * 482, 245)) * a.r * cut
        );
      }
    }
    f.restore();
  };
}
