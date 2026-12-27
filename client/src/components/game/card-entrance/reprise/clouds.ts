import {
  glow,
  fade,
  pulse,
  clamp,
  seed,
  stops,
  type C,
} from '@/components/game/card-entrance/ren/light';
import { point, type Stage, type Room } from './drape';
import { gleam, bokeh } from './optics';

// A vane has a long curved rachis, a tighter upper side and a broken lower edge.
// Render the small silhouettes once; only the out-of-focus two pass near the lens.
function plume(index: number, soft = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 340;
  canvas.height = 170;
  const c = canvas.getContext('2d')!;
  const random = seed(index * 419 + 1183);
  c.translate(20, 82);
  const spine = (v: number) => Math.sin(v * Math.PI) * (-16 - index * 3) + v * v * v * 21;
  const bulge = (v: number, d: number) =>
    Math.pow(Math.max(0, Math.sin(v * Math.PI)), 0.813) *
    (d > 0 ? 27 + 7 * index : 23 + 2 * index) *
    (1.27 - 0.49 * v);
  for (const d of [-1, 1]) {
    c.beginPath();
    for (let n = 0; n <= 80; n++) {
      const a = n / 80,
        x = 36 + a * 256;
      c.lineTo(x, spine(a) + d * 2);
    }
    for (let n = 80; n >= 0; n--) {
      const a = n / 80,
        x = 36 + a * 256,
        base = spine(a);
      const y = base - d * bulge(a, d);
      if ((n + index * 4) % (d > 0 ? 21 : 13) === 7 && n > 7 && n < 63) {
        const f = 0.48 + random() * 0.34;
        c.lineTo(x, y);
        c.quadraticCurveTo(x - 10, y + (base - y) * 0.51, x - 26 * f, base + (y - base) * f);
        c.lineTo(x - 3, y);
      } else c.lineTo(x, y + d * random() * 1.86);
    }
    c.closePath();
    c.fillStyle = stops(
      c.createLinearGradient(29, 1, 286, 14),
      d > 0
        ? [
            [0, '#a6e0ff00'],
            [0.092, '#b5e1ffbf'],
            [0.376, '#e6fcfffa'],
            [0.832, '#fffef9'],
            [1, '#ffedb9'],
          ]
        : [
            [0, '#e0f8ff00'],
            [0.123, '#7994ecb5'],
            [0.497, '#bedfff'],
            [0.879, '#e6faff'],
            [1, '#fffff6'],
          ]
    );
    c.fill();
    c.save();
    c.clip();
    for (let n = 0; n < 83; n++) {
      const k = (0.15 + random() * 0.8 + n) / 85;
      c.beginPath();
      c.moveTo(36 + 256 * k, spine(k));
      c.quadraticCurveTo(
        49 + k * 256,
        spine(k) - d * 5,
        63 + k * 256,
        spine(k) - d * bulge(k, d) * 1.35
      );
      c.strokeStyle = random() > 0.28 ? '#ffffff93' : '#548cc951';
      c.lineWidth = 0.492 + random() * 0.974;
      c.stroke();
    }
    c.restore();
  }
  c.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    c.beginPath();
    c.moveTo(6, 13);
    for (let n = 0; n < 61; n++) c.lineTo(36 + (256 * n) / 60, spine(n / 60) + 2 - i * 1.6);
    c.strokeStyle = i ? '#fffbe4' : '#6390c082';
    c.lineWidth = i ? 2 : 2.4;
    c.stroke();
  }
  if (!soft) return canvas;
  const blur = canvas.cloneNode() as HTMLCanvasElement;
  const q = blur.getContext('2d')!;
  q.filter = 'blur(9px)';
  q.drawImage(canvas, 0, 0);
  return blur;
}
function feather(
  c: C,
  img: HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  angle: number,
  turn: number,
  opacity: number
) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(1, turn);
  c.globalAlpha *= clamp(opacity);
  c.drawImage(img, -width * 0.5, -width * 0.25, width, width * 0.5);
  c.restore();
}
function daylight() {
  // Soften a layered light fan at low resolution once. The inner shafts shrink
  // with distance from the sun, the longer spill is intentionally out of focus.
  const source = document.createElement('canvas');
  source.width = 605;
  source.height = 482;
  const c = source.getContext('2d')!;
  c.translate(4, 241);
  for (const [angle, width, force] of [
    [-0.292, 0.057, 0.19],
    [-0.219, 0.018, 0.26],
    [-0.174, 0.127, 0.18],
    [-0.045, 0.07, 0.33],
    [0.064, 0.15, 0.14],
    [0.153, 0.019, 0.26],
    [0.191, 0.047, 0.195],
    [0.336, 0.145, 0.174],
    [0.414, 0.022, 0.311],
  ]) {
    c.save();
    c.rotate(angle);
    c.globalAlpha = force;
    c.fillStyle = stops(c.createLinearGradient(0, 0, 589, 0), [
      [0, '#ffedbd'],
      [0.18, '#fff5cddf'],
      [0.51, '#fff0be61'],
      [1, '#e5f7ff00'],
    ]);
    c.beginPath();
    c.moveTo(-12, -1);
    c.lineTo(591, -295 * width);
    c.lineTo(591, 295 * width);
    c.closePath();
    c.fill();
    c.restore();
  }
  const mist = source.cloneNode() as HTMLCanvasElement;
  const a = mist.getContext('2d')!;
  a.filter = 'blur(6px)';
  a.drawImage(source, 0, 0);
  a.filter = 'blur(1.7px)';
  a.globalAlpha = 0.29;
  a.drawImage(source, 0, 0);
  return mist;
}
export function clouds(room: Room): Stage {
  const { w, h, u, seeded, map } = room;
  const rays = daylight();
  const far = [plume(0), plume(1), plume(2)],
    near = plume(2, true);
  const sun = map(0.096, 0.014);
  return (back, front, env, p, t) => {
    const hush = fade(388, 706, t) * (1 - fade(1038, 1300, t));
    const freeze = 1 - fade(1230, 1440, t);
    // The breeze settles at the finger to her lips. At the end only the loose
    // feathers resume their drift; the wings do not expand or pivot independently.
    const wind =
      0.635 * (1 - (1 - clamp(t / 764)) ** 2) +
      0.041 * clamp((t - 730) / 341) +
      0.55 * fade(1061, 1551, t);
    const lit = pulse(t, 460, 260),
      light = pulse(t, 838, 183);
    const unit = Math.min(p.h * 0.0015, env.u * 1.64);
    glow(back, p.x, p.y, p.w * 1.06, p.h * 0.69, '#063674', 0.32 + 0.083 * hush);
    glow(back, sun.x, sun.y, w * 0.67, h * 0.846, '#ffce82', 0.293 + 0.187 * lit);
    // Long shafts in the air share a vanishing point above the colonnade.
    const sx = Math.min(sun.x + 0.06 * w, w * 0.207),
      sy = -h * 0.042;
    back.save();
    back.translate(sx, sy);
    const bearing = Math.atan2(h * 0.423, p.x - sx);
    const reach = Math.max(w * 0.836, p.h * 1.156);
    back.rotate(bearing + wind * 0.096);
    back.globalAlpha *= 0.364 + lit * 0.51 + hush * 0.115;
    back.drawImage(rays, 0, -reach * 0.398, reach, reach * 0.796);
    back.restore();
    glow(back, sun.x, sun.y + h * 0.084, h * 0.341, h * 0.35, '#fff0c7', 0.292 + 0.51 * lit);
    if (freeze < 0.01) return;
    // Several depths, one gust. Keep the open negative space around the head.
    for (const a of seeded.slice(0, 24)) {
      const dir = a.i % 2 ? 1 : -1;
      const x =
        p.x + dir * (0.242 * w + a.f * 0.331 * w) + (0.6 - wind) * w * (0.145 + a.speed * 0.19);
      const y =
        h * (0.072 + a.x * 0.58) +
        h * (wind - 0.502) * (0.105 + a.r * 0.088) +
        14 * u * Math.sin(wind * 2.2 + a.phase);
      const angle = -0.66 + a.speed * 1.64 + wind * (a.a - 0.62) * 2.1;
      const turn = Math.sin(wind * 1.85 + a.phase);
      const width = (15 + a.r * a.r * 54) * unit;
      feather(
        back,
        far[a.i % 3],
        x,
        y,
        width,
        angle,
        (turn > 0 ? 1 : -1) * (0.184 + 0.78 * Math.abs(turn)),
        (0.319 + 0.57 * a.r) * freeze
      );
    }
    // A soft, near pass and two sharply defined vanes frame the raised hand.
    for (const [x, y, vx, vy, size, angle, roll, nearer] of [
      [0.077, 0.724, 0.37, -0.043, 0.415, 0.56, -0.72, 1],
      [0.922, 0.208, 0.41, 0.26, 0.299, -0.614, 1.15, 1],
      [0.843, 0.681, -0.275, 0.292, 0.261, -0.644, 0.393, 0],
      [0.129, 0.376, -0.224, 0.161, 0.189, 0.585, 0.756, 0],
      [0.787, 0.384, 0.291, 0.173, 0.114, 0.486, -0.41, 0],
      [0.039, 0.488, 0.31, 0.199, 0.109, -0.721, 0.694, 0],
    ]) {
      const f = wind - 0.645;
      const x1 = w * (x + vx * f),
        y1 = h * (y + vy * f) + Math.sin(f * 4.5) * p.h * size * 0.12;
      const tilt = angle + roll * f * 2.38;
      const turn = 0.729 + 0.24 * Math.sin(f * 3.7 + roll);
      const width = Math.min(size * p.h, w * size * 0.884);
      const surface = x === 0.787 ? back : front;
      feather(
        surface,
        nearer ? near : far[x > 0.5 ? 1 : 2],
        x1,
        y1,
        width,
        tilt,
        turn,
        (nearer ? 0.46 : 0.902) * freeze
      );
      if (!nearer)
        glow(surface, x1, y1, width * 0.6, width * 0.18, '#e1f6ff', light * 0.186 * freeze, tilt);
    }
    // Small moving reflections on the actual appliqué stars and chest jewel.
    for (const [x, y, peak, r] of [
      [0.246, 0.303, 403, 17],
      [0.267, 0.367, 482, 9],
      [0.54, 0.347, 617, 21],
      [0.759, 0.311, 783, 16],
      [0.719, 0.36, 833, 11],
      [0.612, 0.436, 1031, 9],
    ]) {
      gleam(
        front,
        point(p, x, y),
        r * unit,
        '#ffe8a0',
        0.89 * pulse(t, peak, 101) * freeze,
        -0.048
      );
    }
    const hushAt = point(p, 0.51, 0.243);
    glow(front, hushAt.x, hushAt.y, p.h * 0.062, p.h * 0.051, '#fff5cd', 0.208 * light);
    const halo = point(p, 0.324, 0.218);
    glow(front, halo.x, halo.y, 0.207 * p.h, 0.174 * p.h, '#ffdf9e', lit * 0.213);
    for (const [q, v, r] of [
      [0.841, 0.1, 12],
      [0.925, 0.162, 32],
      [1.28, 0.053, 14],
    ]) {
      bokeh(
        front,
        halo.x + (p.x - halo.x) * q * 2.85,
        p.y + p.h * v,
        unit * r,
        '#fff7c7',
        lit * 0.208 * freeze
      );
    }
  };
}
