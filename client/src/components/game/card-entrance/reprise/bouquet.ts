import { glow, fade, pulse, curve, stops, type C, type Point } from '../ren/light';
import { type Stage, type Room, point } from './drape';
import { bokeh, gleam } from './optics';

function bluewing(c: C, at: Point, r: number, t: number) {
  c.save();
  c.translate(at.x, at.y);
  c.rotate(-0.393 + 0.426 * Math.sin(t * 0.0063));
  c.scale(r, r);
  const spread = 0.246 + 0.686 * Math.sin(t * 0.0144) ** 2;
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side * (spread + 0.078 * side), 1);
    c.beginPath();
    c.moveTo(0, -0.033);
    c.bezierCurveTo(0.133, -0.743, 1.409, -1.036, 1.171, -0.623);
    c.quadraticCurveTo(1.046, -0.143, 0.671, 0.029);
    c.bezierCurveTo(1.053, 0.261, 0.667, 0.804, 0.459, 0.643);
    c.quadraticCurveTo(0.108, 0.59, 0, -0.033);
    c.fillStyle = stops(c.createRadialGradient(0.433, -0.18, 0.08, 0.594, -0.23, 0.9), [
      [0, '#8af9ff'],
      [0.55, '#4da5cc'],
      [1, '#0e2c63'],
    ]);
    c.fill();
    c.strokeStyle = '#1e3f69';
    c.lineWidth = 0.059;
    c.stroke();
    c.restore();
  }
  c.restore();
}

// A length of gauze from each outer arch masks the painted edge of the
// sleeves. The two sides catch the same breeze at different heights.
function gauze(c: C, x: number, y: number, width: number, h: number, side: number, t: number) {
  const lift = fade(-72, 771, t);
  c.save();
  c.translate(x, y);
  c.scale(side * width, h);
  // Folds curve away from the shoulders and fan out beyond the title.
  // Both ends dissolve in their own light, including on a short board.
  const offset = (v: number) =>
    15.2 * (v - 0.529) ** 2 + 0.174 * Math.sin(t * 0.0037 - 7.2 * v) + 0.238 * lift - 0.274;
  const selvedge = (v: number, j: number) =>
    offset(v) +
    (j - 1.75) * (0.217 + 1.45 * Math.abs(v - 0.47)) +
    0.17 * Math.sin(v * 12.55 + j * 0.671 + t * 0.00136);
  for (let j = 0; j < 5; j++) {
    c.beginPath();
    for (let k = 0; k <= 48; k++) {
      const v = k / 48;
      c.lineTo(selvedge(v, j), v);
    }
    for (let k = 48; k >= 0; k--) {
      const v = k / 48;
      c.lineTo(selvedge(v, j + 1.32), v);
    }
    c.closePath();
    c.fillStyle = stops(c.createLinearGradient(0, 0.112, 0, 0.899), [
      [0, '#fffdf100'],
      [0.283, '#fffdee83'],
      [0.516, j % 2 ? '#b4e9ff49' : '#fffefa90'],
      [0.72, '#fff6ea87'],
      [1, '#fffdfa00'],
    ]);
    c.fill();
  }
  c.restore();
}

// Use a small patch of the actual flower border as foreground. Feather the
// plant into the veil once, before the first animation frame.
function roses(image: HTMLImageElement | null, x: number, y: number, size: number) {
  if (!image) return null;
  const bunch = document.createElement('canvas');
  bunch.width = bunch.height = 218;
  const ctx = bunch.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image, x, y, size, size, 0, 0, 218, 218);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = stops(ctx.createRadialGradient(109, 109, 0, 109, 109, 109), [
    [0, '#fff'],
    [0.524, '#fff'],
    [0.724, '#fff9'],
    [1, '#fff0'],
  ]);
  ctx.fillRect(0, 0, 218, 218);
  return bunch;
}
export function bouquet({ w, h, scale: u, seeded, map, original, phone }: Room): Stage {
  const ferns = [
    roses(original, 39, 16, 208),
    roses(original, 1380, 18, 202),
    roses(original, 313, 616, 236),
    roses(original, 1247, 628, 224),
  ];
  const sky = map(0.759, 0.047);
  return (c, f, _, p, t) => {
    const breeze = fade(-57, 1319, t);
    glow(c, sky.x, sky.y, w * 0.48, h * 0.623, '#ffffd1', 0.527 + 0.284 * pulse(t, 416, 279));
    const pos = curve(
      point(p, 1.357, 0.41),
      point(p, 1.076, -0.209),
      point(p, 0.876, 0.252),
      point(p, 0.543, -0.074),
      breeze
    );
    c.save();
    c.globalAlpha *= 1 - fade(1144, 1311, t);
    bluewing(c, pos, p.h * (0.032 + 0.012 * breeze), t);
    c.restore();
    f.save();
    f.globalAlpha *= fade(86, 263, t) * (1 - fade(1189, 1436, t));
    for (const side of [-1, 1]) {
      const x = p.x + side * p.w * 0.495;
      gauze(
        f,
        x,
        p.y - p.h * 0.761,
        p.w * (side > 0 ? 0.116 : 0.105),
        p.h * 1.279,
        side,
        t + 109 * side
      );
      glow(f, x, p.y, p.w * 0.16, p.h * 0.51, '#fffddb', 0.308, -0.18 * side);
    }
    const arrangements = [
      [0, 1.105, 0.116, 0.329, -0.21],
      [1, -0.087, 0.416, 0.32, 0.35],
      [2, 1.143, 0.728, 0.484, 0.15],
      [3, -0.143, 0.741, 0.423, -0.027],
    ];
    for (const [i, vx, vy, size, angle] of arrangements) {
      const layer = ferns[i];
      if (!layer) continue;
      const wind = Math.sin(t * 0.00276 + i * 1.97);
      const at = point(
        p,
        vx + (vx > 0.5 ? 1 : -1) * (0.046 * phone + 0.011 * wind),
        vy + 0.009 * wind
      );
      const d = p.w * size;
      f.save();
      f.translate(at.x, at.y);
      f.rotate(angle + wind * 0.047);
      f.globalAlpha *= 0.941 - 0.614 * phone;
      f.drawImage(layer, -d * 0.5, -d * 0.5, d, d);
      f.restore();
    }
    for (const d of seeded.slice(0, 44)) {
      const front = d.r > 0.76;
      const x = w * (d.x * 1.266 - 0.027 - breeze * (0.133 + 0.154 * d.speed));
      const y = h * (d.y * 1.024 - 0.148 + 0.175 * breeze + 0.043 * Math.sin(t * 0.0036 + d.phase));
      const depth = d.r ** 3;
      if (front && Math.abs(x - p.x) < p.w * 0.449 && y < p.y + 0.13 * p.h) continue;
      const ctx = front ? f : c;
      const size = (3 + 16 * depth) * u;
      if (d.i % 7 === 0) bokeh(ctx, x, y, size * 2.343, '#fffbe3', 0.453);
      else {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(d.phase + t * 0.00255);
        ctx.scale(size, size * (0.212 + 0.419 * Math.abs(Math.sin(t * 0.003 - d.phase))));
        ctx.fillStyle = d.f < 0.594 ? '#ffb8d3' : '#fff5ec';
        ctx.beginPath();
        ctx.moveTo(-1, 0);
        ctx.bezierCurveTo(-0.764, -0.799, 0.368, -0.993, 1, 0.026);
        ctx.bezierCurveTo(0.647, -0.116, 0.4, 1.3, -1, 0);
        ctx.fill();
        ctx.restore();
      }
    }
    gleam(f, point(p, 0.249, 0.369), p.h * 0.021, '#fff6e8', pulse(t, 542, 94), -0.104, 0.747);
    gleam(f, point(p, 0.531, 0.471), p.h * 0.017, '#fffbc2', pulse(t, 733, 109), 0.243);
    f.restore();
  };
}
