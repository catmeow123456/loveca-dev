import {
  light,
  point,
  rand,
  glint,
  mix,
  ease,
  fade,
  pulse,
  clamp,
  tau,
  type Ink,
  type Point,
  type Arena,
} from './arena';
const { cos, sin, PI, sqrt, atan2, hypot, min, max, abs } = Math;
const colors = [
  '#ff5677',
  '#ffbf27',
  '#00ced9',
  '#ff7478',
  '#a4df50',
  '#f58bcf',
  '#ff8749',
  '#52abff',
  '#ffd749',
];
const balloons = new Map<number, HTMLCanvasElement>();
const sprites = new Map<string, HTMLCanvasElement>();
export function spot(
  c: Ink,
  x: number,
  y: number,
  w: number,
  h: number,
  col: string,
  amt: number,
  tilt = 0
) {
  if (amt < 0.005 || w < 0.5 || h < 0.5) return;
  let img = sprites.get(col);
  if (!img) {
    img = document.createElement('canvas');
    img.width = img.height = 196;
    const s = img.getContext('2d')!;
    light(s, point(98, 98), 98, 98, col);
    sprites.set(col, img);
  }
  c.save();
  c.globalAlpha *= clamp(amt);
  c.translate(x, y);
  if (tilt) c.rotate(tilt);
  c.drawImage(img, -w, -h, w * 2, h * 2);
  c.restore();
}
type Knot = Point & { pressure?: number };
function thread(c: Ink, pts: Knot[], col: string, size: number, a: number, fold = 0) {
  if (a < 0.005) return;
  c.save();
  c.globalAlpha *= clamp(a);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (!fold) {
    c.beginPath();
    for (const p of pts) c.lineTo(p.x, p.y);
    c.strokeStyle = col;
    c.lineWidth = size;
    c.stroke();
  } else {
    // A fabric strip made from two edges. Width goes through zero on a twist.
    const cross = pts.map((p, i) => {
      const prev = pts[max(0, i - 1)],
        next = pts[min(pts.length - 1, i + 1)];
      const dx = next.x - prev.x,
        dy = next.y - prev.y;
      const angle = fold + (i / (pts.length - 1)) * 8.45;
      const b =
        (size * (0.84 + 0.16 * sin(angle * 0.45)) * (p.pressure ?? 1) * cos(angle) * 0.5) /
        max(0.1, hypot(dx, dy));
      return {
        ...p,
        lx: p.x - dy * b,
        ly: p.y + dx * b,
        rx: p.x + dy * b,
        ry: p.y - dx * b,
        turn: cos(angle),
      };
    });
    c.fillStyle = col;
    c.beginPath();
    for (const p of cross) c.lineTo(p.lx, p.ly);
    for (let i = cross.length - 1; i >= 0; i--) c.lineTo(cross[i].rx, cross[i].ry);
    c.closePath();
    c.fill();
    for (let k = 1; k < cross.length; k++) {
      const p = cross[k - 1],
        q = cross[k];
      const s = sin(fold + (k / cross.length) * 8.45);
      c.beginPath();
      c.moveTo(p.lx, p.ly);
      c.lineTo(q.lx, q.ly);
      c.lineTo(q.rx, q.ry);
      c.lineTo(p.rx, p.ry);
      c.closePath();
      c.fillStyle =
        q.turn < 0
          ? 'rgba(153,25,47,' + (0.24 + 0.18 * s) + ')'
          : 'rgba(255,255,211,' + (0.15 + 0.47 * max(0, s)) + ')';
      c.fill();
    }
    c.beginPath();
    for (const p of cross) c.lineTo(p.lx, p.ly);
    c.lineWidth = max(1, size * 0.13);
    c.strokeStyle = '#fffae4c2';
    c.stroke();
  }
  c.restore();
}
function orb(key: number) {
  if (balloons.has(key)) return balloons.get(key)!;
  const idx = key % colors.length,
    fill = colors[idx],
    img = document.createElement('canvas');
  img.width = 200;
  img.height = 240;
  const c = img.getContext('2d')!;
  c.translate(100, 102);
  c.scale(88, 92);
  const path = new Path2D();
  path.moveTo(0, 1.26);
  path.bezierCurveTo(-0.5, 1.12, -1, 0.56, -1, -0.04);
  path.bezierCurveTo(-1, -0.64, -0.59, -1, 0, -1);
  path.bezierCurveTo(0.59, -1, 1, -0.63, 1, -0.04);
  path.bezierCurveTo(1, 0.55, 0.55, 1.1, 0, 1.26);
  c.fillStyle = fill;
  c.fill(path);
  c.save();
  c.clip(path);
  const g = c.createRadialGradient(-0.34, -0.54, 0.05, 0, 0.02, 1.26);
  g.addColorStop(0, '#fff8e4aa');
  g.addColorStop(0.4, '#fffffd0b');
  g.addColorStop(0.69, '#b312621f');
  g.addColorStop(0.805, '#560a603a');
  g.addColorStop(1, '#ffeb7d90');
  c.fillStyle = g;
  c.fill(path);
  const rim = c.createRadialGradient(0.08, 0.076, 0.66, 0.08, 0.076, 1.16);
  rim.addColorStop(0, '#ffffff00');
  rim.addColorStop(0.5, '#fefbff21');
  rim.addColorStop(0.75, '#fffadbca');
  rim.addColorStop(1, '#fff4ca36');
  c.fillStyle = rim;
  c.fill(path);
  c.globalCompositeOperation = 'lighter';
  light(c, point(0.36, 0.62), 0.71, 0.46, '#ffb443', 0.66, -0.67);
  light(c, point(-0.5, -0.64), 0.55, 0.23, '#fffef1', 0.66, -0.58);
  c.restore();
  c.strokeStyle = '#fffaf3aa';
  c.lineWidth = 0.021;
  c.stroke(path);
  c.fillStyle = '#fffdf4dc';
  c.beginPath();
  c.ellipse(-0.46, -0.68, 0.21, 0.095, -0.56, 0, tau);
  c.fill();
  c.beginPath();
  c.ellipse(-0.697, -0.47, 0.053, 0.047, 0.56, 0, tau);
  c.fill();
  c.beginPath();
  c.ellipse(0.77, 0.42, 0.048, 0.187, 0.52, 0, tau);
  c.fill();
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(-0.036, 1.19);
  c.lineTo(0.105, 1.42);
  c.lineTo(-0.09, 1.4);
  c.closePath();
  c.fill();
  balloons.set(key, img);
  return img;
}
export function prepareWind() {
  for (let i = 0; i < colors.length; i++) orb(i);
}
export function scatter(s: Arena, t: number, front: boolean, amount: number) {
  const { c, w, h, u, mobile } = s;
  const a = fade(t, 0.17, 0.38, 0.7, 0.89) * amount;
  if (a < 0.01) return;
  c.save();
  const n = front ? (mobile ? 5 : 10) : mobile ? 43 : 88;
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1,
      r = rand(i + 400),
      z = rand(i * 9 + 23),
      f = rand(i * 13 + 180),
      k = i * 0.74;
    let x = front ? 0.5 + side * (0.42 + 0.112 * f) : 0.5 + side * (0.15 + 0.379 * r);
    let size = front ? 0.038 + 0.078 * z : 0.006 + 0.026 * z * z;
    if (!front) {
      if (i % 9 === 0) {
        x = 0.5 + side * (0.287 + 0.158 * r);
        size = 0.029 + 0.025 * z;
      }
      if (mobile) x = 0.5 + side * (0.27 + 0.26 * r);
    }
    const v = (t - 0.38) * (front ? 1.96 + z * 1.1 : 0.27 + z * 0.86);
    let y = front ? 0.93 + 0.57 * r - v : 0.14 + 1.028 * f - v;
    x += (0.036 * sin(6 * t + k) + 0.074 * (t - 0.25)) * (front ? 1.2 : z);
    const X = x * w,
      Y = y * h,
      R = u * size;
    if (Y < -R * 4 || Y > h + R * 2 || X < -R || X > w + R) continue;
    if (front) {
      if (X > w * 0.42 && X < w * 0.58) continue;
      if (mobile && X > 0.08 * w && X < 0.92 * w) continue;
    }
    c.save();
    c.globalAlpha *= a * (front ? 0.87 : 0.4 + 0.56 * z);
    c.translate(X, Y);
    c.rotate(0.16 * sin(k + 3 * t) + 0.1);
    if (R > 8) {
      c.beginPath();
      c.moveTo(0, R * 1.2);
      c.bezierCurveTo(
        -0.31 * R,
        R * 2,
        0.43 * R * sin(k + t * 8),
        R * 2.95,
        0.55 * R,
        R * (3.15 + r * 3.1)
      );
      c.lineWidth = min(1.4, R * 0.025);
      c.strokeStyle = '#fffbe4bd';
      c.stroke();
    }
    c.drawImage(orb((i * 11 + 3) % 9), -R * 1.13, -R * 1.11, R * 2.26, R * 2.65);
    c.restore();
  }
  c.restore();
}
// Thin lines, counterweights and two-sided pennants run along the street, without labels.
export function garlands(s: Arena, t: number, a: number) {
  const { c, w, h, u, mobile } = s;
  if (a < 0.008) return;
  c.save();
  for (let side of [-1, 1]) {
    const len = (mobile ? 0.39 : 0.365) * w,
      origin = side < 0 ? 0 : w;
    const rise = side < 0 ? 0.19 : 0.12;
    for (let row = 0; row < 2; row++) {
      const nn = row ? 10 : 13;
      const pos = (v: number) => {
        const x = origin - side * len * (v - 0.04) * (row ? 0.73 : 1);
        const y =
          h *
          (rise +
            v * (row ? 0.32 : 0.41) +
            0.079 * sin(PI * v) +
            (row ? 0.32 : 0) +
            0.024 * (t - 0.5) +
            0.007 * sin(7 * v + 5 * t + side));
        return { x, y };
      };
      const pts = Array.from({ length: 45 }, (_, i) => pos(i / 44));
      c.globalAlpha = a * (row ? 0.58 : 0.81);
      thread(c, pts, '#65354b', max(u * 0.002, 0.8), 0.53);
      thread(c, pts, '#fff9e7', max(u * 0.0013, 0.7), 0.87);
      for (let i = 0; i < nn; i++) {
        const v = (i + 0.46) / nn;
        const l = pos(v - 0.334 / nn),
          r = pos(v + 0.334 / nn),
          p = pos(v);
        const swing = sin(8 * t + 4 * v + side + row * 4),
          size = (row ? 0.047 : 0.066) * u * (1.04 - 0.81 * v);
        let x = p.x + size * (swing * 0.18 + 0.15),
          y = p.y + size * (0.82 + 0.12 * cos(9 * t + v * 11));
        const gradient = c.createLinearGradient(l.x, l.y, x, y);
        gradient.addColorStop(0, '#fffff1');
        gradient.addColorStop(0.13, colors[(i * 7 + row + (side > 0 ? 3 : 0)) % 9]);
        gradient.addColorStop(1, colors[(i * 7 + row + (side > 0 ? 3 : 0)) % 9]);
        c.fillStyle = gradient;
        c.beginPath();
        c.moveTo(l.x, l.y);
        c.lineTo(r.x, r.y);
        c.quadraticCurveTo((x + r.x) * 0.5 + swing * size * 0.14, (y + r.y) * 0.5, x, y);
        c.lineTo(l.x, l.y);
        c.fill();
        c.fillStyle = '#ffffff5f';
        c.beginPath();
        c.moveTo(l.x, l.y);
        c.lineTo(p.x, p.y);
        c.lineTo(x, y);
        c.fill();
      }
    }
  }
  c.restore();
}
export function curlingTail(c: Ink, p: Point, r: number, t: number, a: number) {
  const pts = [];
  for (let j = 0; j <= 34; j++) {
    const v = j / 34;
    pts.push({
      x: p.x + r * v * (0.49 * sin(11 * v - t * 5) - 0.43),
      y: p.y + r * v * (2.13 + 0.07 * sin(t * 9 + v * 8)),
      pressure: 1 - 0.56 * v,
    });
  }
  thread(c, pts, '#ff4773', r * 0.115, a, 2 + t * 4);
}
export function garlandLink(
  c: Ink,
  a: Point,
  b: Point,
  bend: number,
  amp: number,
  width: number,
  color: string,
  amount: number,
  phase: number
) {
  if (amount < 0.008) return;
  const dx = b.x - a.x,
    dy = b.y - a.y,
    span = hypot(dx, dy) || 1;
  const pts = [];
  for (let i = 0; i <= 39; i++) {
    const v = i / 39,
      r = sin(PI * v),
      lift = r * (bend + amp * sin(v * 6 + phase));
    pts.push({
      x: mix(a.x, b.x, v) - (dy * lift) / span,
      y: mix(a.y, b.y, v) + (dx * lift) / span,
      pressure: 0.58 + 0.5 * r,
    });
  }
  thread(c, pts, '#fff4bd', width * 1.65, amount * 0.43);
  thread(c, pts, color, width, amount, phase);
}
export function flutter(s: Arena, t: number, level: number, front: boolean) {
  const { c, w, h, u, mobile } = s;
  const alpha = level * fade(t, 0.13, 0.365, 0.78, 0.986);
  if (alpha < 0.006) return;
  const n = (front ? 28 : 98) * (mobile ? 0.64 : 1);
  c.save();
  for (let i = 0; i < n; i++) {
    const seed = front ? i + 246 : i,
      r = rand(4 + seed),
      f = rand(237 + seed),
      z = rand(53 + seed);
    let dx = (r - 0.5) * 1.28 + 0.285 * (t - 0.5);
    const burst = i % 3 === 0,
      progress = clamp((t - 0.424 - 0.13 * f) * 3.6);
    const dy = burst
      ? (f - 0.47) * progress + 0.16 * progress * progress
      : 0.78 - 1.16 * z + 0.3 * t + sin(t * 5 + 3 * f) * 0.142;
    if (burst && progress < 0.03) continue;
    let x = s.hub.x + w * (burst ? dx * progress : dx),
      y = s.hub.y + h * dy;
    if (!burst) y -= h * 0.26;
    let rot = t * (7 + f * 12) + seed * 3;
    let k =
      u * (front ? 0.007 + f * 0.012 : 0.0029 + f * 0.0079) * (burst ? min(progress * 3.1, 1) : 1);
    if (
      front &&
      s.cards.some((b) => Math.abs(b.x - x) < b.w * 0.58 && Math.abs(b.y - y) < b.h * 0.6)
    )
      continue;
    if (x < -k || x > w + k || y < -k || y > h + k) continue;
    if (i % 12 === 0) {
      glint(c, point(x, y), k * 1.37, '#ffefa2', 0.92 * alpha, 0.26);
      continue;
    }
    c.save();
    c.globalAlpha = alpha * (0.53 + 0.42 * z);
    c.translate(x, y);
    c.rotate(rot);
    c.scale(k, k * (0.16 + 0.8 * abs(sin(rot * 0.77))));
    c.fillStyle = cos(rot * 0.77) < -0.72 ? '#fffdd1' : colors[seed % 9];
    c.beginPath();
    c.moveTo(-0.91, 0.19);
    c.quadraticCurveTo(-0.2, -0.77, 1, -0.32);
    c.quadraticCurveTo(0.45, 0.6, -0.91, 0.19);
    c.fill();
    c.fillStyle = '#fff9';
    c.beginPath();
    c.moveTo(-0.91, 0.19);
    c.quadraticCurveTo(-0.2, -0.77, 1, -0.32);
    c.lineTo(-0.91, 0.19);
    c.fill();
    c.restore();
  }
  c.restore();
}
