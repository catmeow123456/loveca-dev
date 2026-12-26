// Perspective tiers. Aisles are radial, density and luminance are correlated by section.
export const smooth = (a: number, b: number, t: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
export type C = CanvasRenderingContext2D;
export function plate(w: number, h: number, scale = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const c = canvas.getContext('2d')!;
  c.scale(scale, scale);
  return c;
}
export function pool(
  c: C,
  x: number,
  y: number,
  w: number,
  h: number,
  tint: string,
  power: number,
  angle = 0
) {
  if (power <= 0) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(w, h);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [r, a] of [
    [0, 1],
    [0.17, 0.79],
    [0.45, 0.38],
    [0.72, 0.11],
    [1, 0],
  ])
    g.addColorStop(
      r,
      tint +
        Math.round(255 * a)
          .toString(16)
          .padStart(2, '0')
    );
  c.globalAlpha *= Math.min(power, 1);
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
function lens(warm: boolean, soft: number, variant: number) {
  const c = plate(64, 64),
    g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  const base = warm
    ? ['#ff6104', '#ff8808', '#ff4903'][variant]
    : ['#d9edff', '#fffdf3', '#a7cfff'][variant];
  const core = warm ? ['#ffda72', '#fff1a3', '#ffb434'][variant] : '#fffefa';
  if (soft === 2) {
    for (const [r, a] of [
      [0, 'a0'],
      [0.32, '9b'],
      [0.45, 'ab'],
      [0.54, '75'],
      [0.68, '27'],
      [1, '00'],
    ] as const)
      g.addColorStop(r, base + a);
  } else {
    g.addColorStop(0, core);
    g.addColorStop(0.1, core + 'ee');
    g.addColorStop(0.21, base + (soft ? 'ae' : 'ac'));
    g.addColorStop(0.35, base + '4b');
    g.addColorStop(0.57, base + '16');
    g.addColorStop(1, base + '00');
  }
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return c.canvas;
}
type Lamp = {
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: number;
  sprite: number;
  phase: number;
  depth: number;
  switchAt: number;
};
export function makeField(w: number, h: number, mobile: boolean, dpr: number) {
  const sprites = Array.from({ length: 18 }, (_, i) => lens(i >= 9, Math.floor(i / 3) % 3, i % 3));
  let seed = 24921;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const points: Lamp[] = [];
  const scale = Math.min(1.4, Math.max(0.78, Math.sqrt((w * h) / 1000000)));
  const curve = (u: number, z: number) =>
    mobile
      ? h * (0.305 + 0.295 * z + (0.04 + 0.075 * z) * u * u)
      : h * (0.011 + 0.36 * z + (0.085 + 0.125 * z) * u * u + 0.017 * u);
  const time = (u: number, z: number) =>
    1205 + (210 * (u + 1)) / 2 + 60 * z + Math.sin(11 * u + z * 8) * 10;
  const aisles = [-0.91, -0.66, -0.474, -0.236, 0.047, 0.309, 0.57, 0.757, 0.95];
  const tiers = [
    [0, 0.196],
    [0.25, 0.52],
    [0.596, 1],
  ];
  // Sample projected area continuously. The dark corridors widen toward the floor.
  for (const [a, b] of tiers) {
    const count = Math.round(
      (b - a) * Math.min(17400, (w * h * (mobile ? 0.017 : 0.016)) / scale ** 1.4)
    );
    for (let i = 0; i < count; i++) {
      const z = a + (b - a) * rand(),
        u = rand() * 2.06 - 1.03;
      const az = u / (1 + 0.19 * z);
      if (aisles.some((k) => Math.abs(az - k) < 0.007 + 0.008 * z + rand() * 0.005)) continue;
      const x = (u + 1) * w * 0.5,
        y = curve(u, z);
      const grain =
        0.55 +
        0.22 * Math.sin(az * 36 + z * 7) +
        0.17 * Math.cos(az * 13 - z * 14) +
        0.11 * Math.sin(az * 111 + z * 15);
      if (rand() > (0.66 + 0.38 * grain) * (1 - 0.58 * z)) continue;
      const focus = (0.63 + 0.65 * rand()) * (0.94 + 1.26 * z * z) * scale;
      const sprite = Math.floor(rand() * 3);
      points.push({
        x,
        y,
        w: 5.1 * focus,
        h: (5.1 + rand() * 3.4 * z) * focus,
        alpha: (0.29 + 0.89 * rand() ** 1.45) * (0.62 + grain * 0.69),
        sprite,
        phase: rand() * 1.4,
        depth: z,
        switchAt: time(u, z) + rand() * 38,
      });
    }
  }
  // Closer pools disappear below the field of focus. No evenly spaced front row.
  for (let i = 0; i < (mobile ? 88 : 730); i++) {
    const u = rand() * 2 - 1,
      z = rand();
    if (!mobile && Math.abs(u) < 0.48 + rand() * 0.21) continue;
    const x = ((u + 1) * w) / 2,
      y = curve(u, 1) + h * (0.018 + z * (mobile ? 0.31 : 0.59));
    const focus = (1 + rand() ** 2 * 1.9) * (1 + z * 1.9) * scale;
    const size = focus * (4 + rand() * 4);
    points.push({
      x,
      y,
      w: size,
      h: size * (1 + rand() * 0.66),
      alpha: (0.12 + rand() ** 3 * 0.64) * (1 - z * 0.61),
      sprite: (z > 0.63 ? 6 : 3) + Math.floor(rand() * 3),
      phase: rand() * 1.3,
      depth: z + 1,
      switchAt: time(u, 1) + rand() * 55,
    });
  }
  for (const [u, v, r] of mobile
    ? [
        [0.02, 0.62, 22],
        [0.92, 0.61, 17],
        [0.77, 0.72, 12],
      ]
    : [
        [0.02, 0.77, 53],
        [0.071, 0.92, 27],
        [0.94, 0.69, 36],
        [0.986, 0.79, 66],
        [0.79, 0.989, 48],
        [0.245, 0.967, 32],
        [0.28, 1.02, 61],
        [0.135, 0.693, 18],
      ]) {
    points.push({
      x: w * u,
      y: h * v,
      w: r * 2,
      h: r * 2.17,
      alpha: 0.52,
      sprite: 7,
      phase: rand(),
      depth: 2.8,
      switchAt: time(u * 2 - 1, 1) + 38,
    });
  }
  function balcony(warm: boolean) {
    const c = plate(w, h, dpr);
    c.globalCompositeOperation = 'lighter';
    for (const [a, b] of tiers) {
      for (let i = 0; i < 40; i++) {
        const u = 2 * rand() - 1;
        pool(
          c,
          w * (1 + u) * 0.5,
          curve(u, a + (b - a) * rand()),
          w * (0.077 + 0.09 * rand()),
          h * (0.05 + rand() * 0.08),
          warm ? '#fd4b01' : '#688dcd',
          0.027 + rand() * 0.084,
          u * 0.34
        );
      }
      if (b === 1) continue;
      for (const offset of [0.008, 0.014, 0.035]) {
        c.strokeStyle = warm ? '#ff7316' : '#a0bfff';
        c.globalAlpha = offset === 0.008 ? 0.38 : 0.14;
        c.lineWidth = offset === 0.008 ? 1.1 : 0.75;
        c.beginPath();
        for (let i = -100; i <= 100; i++)
          c.lineTo(((i + 100) * w) / 200, curve(i / 100, b + offset));
        c.stroke();
      }
    }
    return c.canvas;
  }
  const cold = balcony(false),
    hot = balcony(true);
  return (c: C, t: number) => {
    const wave = smooth(1225, 1480, t);
    const surge = smooth(1220, 1490, t) * (1 - smooth(1670, 2170, t));
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 1 - wave;
    c.drawImage(cold, 0, 0, w, h);
    c.globalAlpha = wave;
    c.drawImage(hot, 0, 0, w, h);
    const pulse = 0.95 + 0.09 * Math.sin(t * 0.006 - 2);
    for (const p of points) {
      const f = t < 1170 ? 0 : t > 1600 ? 1 : smooth(p.switchAt - 28, p.switchAt + 31, t);
      const phase = t * 0.0038 + p.x * 0.012 + p.y * 0.022 + p.phase;
      const lift = Math.sin(phase);
      const x = p.x + Math.cos(phase * 0.89) * p.depth * p.depth * 0.93;
      const y =
        p.y + (lift * 0.68 - Math.sin(t * 0.004 - 3) * 0.53 - surge * 0.92) * p.depth ** 1.55 * 1.4;
      const intensity =
        p.alpha *
        (pulse + 0.18 * lift + 0.14 * Math.cos(phase * 2.8)) *
        (1.09 + 0.28 * surge + 0.16 * f);
      const size = 1 + 0.215 * surge + 0.09 * f;
      const dx = p.w * size,
        dy = p.h * size;
      if (f < 1) {
        c.globalAlpha = Math.min(1, intensity * (1 - f));
        c.drawImage(sprites[p.sprite], x - dx / 2, y - dy / 2, dx, dy);
      }
      if (f > 0) {
        c.globalAlpha = Math.min(1, intensity * f);
        c.drawImage(sprites[p.sprite + 9], x - dx / 2, y - dy / 2, dx, dy);
      }
    }
    c.restore();
  };
}
