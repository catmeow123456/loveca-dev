import { fade, stops, seed, glow, spark, pulse, curve, type C, type Point } from '../ren/light';
import { type Room, type Stage, point, spot } from './drape';
import { gleam, bokeh } from './optics';
import { waterfront, reflected } from './waterfront';

// Reuse a single column of light, varied in length and brightness. A soft
// edge with a brighter core suggests a fold without a grid of vertical rays.
// There is no CPU raster loop or texture readback during the shot.
function curtain(far: boolean) {
  const sheet = document.createElement('canvas');
  const w = (sheet.width = 768),
    h = (sheet.height = 288);
  const c = sheet.getContext('2d')!;
  const filament = document.createElement('canvas');
  filament.width = 3;
  filament.height = 192;
  const brush = filament.getContext('2d')!;
  const rand = seed(far ? 733 : 2887);
  for (let band = 0; band < 2; band++) {
    const tip = far ? '#bcaaff' : band ? '#6cffdb' : '#ce91ff';
    brush.clearRect(0, 0, 3, 192);
    brush.fillStyle = stops(brush.createLinearGradient(0, 0, 0, 192), [
      [0, '#7023ff00'],
      [0.225, '#732dff29'],
      [0.5, far ? '#6654ff4f' : '#7160ff73'],
      [0.721, tip + '9c'],
      [0.816, tip + 'f2'],
      [0.849, tip + '8e'],
      [0.91, tip + '32'],
      [1, tip + '00'],
    ]);
    brush.fillRect(0, 0, 3, 192);
    for (let i = 0; i < w; i++) {
      const x = i / w;
      const phase = far ? 3.6 : 0.37;
      const a = x * 9.73 + phase + 0.18 * Math.sin(x * 17.34);
      const edge =
        h *
        (0.566 -
          0.128 * Math.sin(a) +
          0.038 * Math.sin(2.65 * a + 0.2) +
          0.029 * Math.cos(14 * x + 1.27));
      const strength = 0.7 + 0.29 * Math.sin(x * 23 - 1.69);
      const green = fade(0.75, 0.336, x + 0.125 * Math.cos(a * 1.99));
      const flow = 0.93 + 0.038 * Math.sin(x * 108.41) + 0.018 * Math.cos(x * 367.8);
      const length = h * (0.5 + 0.228 * Math.cos(a - 0.46)) * flow * (0.92 + 0.16 * rand());
      c.globalAlpha =
        (far ? 0.46 : 0.99) * strength * (0.74 + rand() * 0.255) * (band ? green : 1 - green);
      c.drawImage(filament, i, edge - 0.817 * length, 1, length);
    }
  }
  return sheet;
}

// Little points of light leave the gloves in two successive sweeps. Their
// tracks widen behind the figure, rather than orbiting in front of her eyes.
function drift(c: C, r: Room, t: number, origin: Point, side: number) {
  const { scale: u, w, h, phone, seeded } = r;
  const progress = fade(375, 1320, t);
  const trail = fade(300, 624, t) * (1 - fade(1130, 1380, t));
  if (trail < 0.005) return;
  const extent = side === 1 ? w - origin.x : origin.x;
  const radius = Math.max(extent * 0.87, 66 * u);
  const ctrl = { x: origin.x + radius * side * 0.73, y: origin.y + h * 0.12 },
    bend = { x: origin.x + radius * side * 1.06, y: origin.y - h * (0.25 + 0.08 * phone) },
    end = {
      x: origin.x + radius * side * 0.29,
      y: Math.max(0.048 * h, origin.y - h * (0.285 + 0.019 * phone)),
    };
  const color = side < 0 ? '#81fff4' : '#d3b8ff';
  const tip = curve(origin, ctrl, bend, end, progress);
  const tail = Math.max(0, progress - 0.22);
  const start = curve(origin, ctrl, bend, end, tail);
  c.save();
  c.strokeStyle = stops(c.createLinearGradient(start.x, start.y, tip.x, tip.y), [
    [0, color + '00'],
    [0.7, color + '9c'],
    [1, '#ffffff'],
  ]);
  c.globalAlpha *= trail * 0.84;
  c.beginPath();
  for (let j = 0; j <= 14; j++) {
    const v = curve(origin, ctrl, bend, end, tail + ((progress - tail) * j) / 14);
    c.lineTo(v.x, v.y);
  }
  c.lineWidth = Math.max(0.8, 1.21 * u);
  c.stroke();
  c.globalAlpha *= 0.14;
  c.lineWidth = 5.7 * u;
  c.stroke();
  c.restore();
  for (let i = 0; i < 47; i++) {
    const d = seeded[i + (side > 0 ? 54 : 0)];
    const f = progress - d.x * (0.12 + 0.64 * progress);
    if (f <= 0) continue;
    const pt = curve(origin, ctrl, bend, end, f);
    const spread = u * (1 + 35 * d.x * d.x);
    const x = pt.x + Math.sin(d.phase + 0.002 * t) * spread;
    const y = pt.y + (d.r - 0.5) * 1.72 * spread;
    const strength = trail * (1 - d.x * 0.84) * (0.58 + 0.39 * Math.sin(d.phase + 0.006 * t));
    if (i % 8 === 1) spark(c, x, y, u * (4 + d.f * 5), color, strength, 0.13);
    else spot(c, x, y, (0.56 + 1.32 * d.a) * u, color, strength);
  }
  gleam(c, tip, (6.69 + 8.22 * pulse(t, 840, 191)) * u, color, trail, 0.11, 0.55);
}

export function aurora(r: Room): Stage {
  const { w, h, scale: u, phone, seeded } = r;
  const shore = waterfront(r),
    veil = curtain(false),
    behind = curtain(true);
  return (back, front, _, p, t) => {
    const hold = fade(225, 825, t),
      bloom = pulse(t, 948, 298);
    const intensity = (0.21 + hold * 0.55 + bloom * 0.24) * (1 - fade(1225, 1605, t));
    const left = point(p, 0.254, 0.269),
      right = point(p, 0.822, 0.335);
    const sky = r.map(0.2, 0.6).y;
    const spread = w * (1.18 + 0.62 * phone),
      margin = (w - spread) / 2;
    back.save();
    back.globalCompositeOperation = 'screen';
    const original = back.globalAlpha;
    back.globalAlpha = original * (0.15 + 0.71 * hold);
    back.drawImage(
      behind,
      margin + w * 0.031 - w * 0.061 * hold,
      -sky * (0.08 + 0.053 * hold),
      spread,
      sky * 1.11
    );
    back.globalAlpha = original * intensity;
    back.drawImage(
      veil,
      margin + w * (-0.04 + 0.086 * hold),
      sky * (0.093 - 0.079 * hold - 0.004 * phone),
      spread,
      sky * 0.88
    );
    back.globalAlpha = original;
    glow(back, p.x, p.y - p.h * 0.13, p.w * 1.02, p.h * 0.53, '#5930d1', 0.51 + 0.35 * hold);
    glow(back, left.x, left.y, p.w * 0.37, p.w * 0.52, '#7effed', 0.22 + 0.57 * pulse(t, 600, 202));
    glow(
      back,
      right.x,
      right.y,
      p.w * 0.36,
      p.w * 0.47,
      '#ba93ff',
      0.18 + 0.61 * pulse(t, 778, 191)
    );
    reflected(back, r, t, 0.167 * w, '#68e6f9', intensity * 0.91, 3);
    reflected(back, r, t, 0.818 * w, '#bb96ff', intensity, 62);
    back.restore();
    shore(back, t, '#b4c4ff', intensity);
    front.save();
    front.globalCompositeOperation = 'screen';
    drift(front, r, t, left, -1);
    drift(front, r, t - 122, right, 1);
    const soft = fade(223, 758, t) * (1 - fade(1120, 1380, t));
    for (const d of seeded.slice(-12)) {
      const x = w * (d.f < 0.5 ? d.a * 0.275 : 1 - d.a * 0.263);
      const y = h * (0.75 + 0.26 * d.r - 0.000218 * t * (0.55 + d.speed));
      if (d.i % 3 === 0) bokeh(front, x, y, (22 + d.r * 34) * u, '#a891ff', soft * 0.318);
      else
        spark(
          front,
          x,
          y,
          (3 + d.speed * 7) * u,
          d.f < 0.5 ? '#b0faff' : '#dbbdff',
          soft * 0.63,
          0.23
        );
    }
    gleam(front, point(p, 0.814, 0.429), 11.6 * u, '#98f7ff', pulse(t, 674, 127), 0.19);
    gleam(front, point(p, 0.546, 0.056), 14 * u, '#ffecbe', pulse(t, 965, 133), -0.2, 0.78);
    front.restore();
  };
}
