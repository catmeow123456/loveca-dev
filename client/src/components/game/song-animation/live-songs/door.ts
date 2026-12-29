import {
  arc,
  dot,
  ease,
  fade,
  filament,
  glint,
  light,
  point,
  pulse,
  rand,
  rounded,
  shaft,
  stroke,
  type Box,
  type Ink,
} from './paint';
import { land, reflect, wash, type Stage } from './stage';

const white = '#fffdea',
  blue = '#8fdcff';

function layout(s: Stage, n: number): Box[] {
  const { w, h, mobile } = s;
  const rows = n >= 4 && w / h < 1.18 ? 2 : 1,
    cols = Math.ceil(n / rows);
  const span = Math.min(
    ((mobile ? 0.918 : 0.867) * w) / cols,
    h * (rows === 1 ? 0.375 : 0.302),
    0.46 * w
  );
  const width = span * 0.92,
    height = width / 1.4;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols);
    const dx = (i % cols) - (Math.min(cols, n - row * cols) - 1) / 2;
    return {
      x: w * 0.5 + dx * span,
      y:
        h * (mobile ? 0.411 : 0.426) +
        height * ((row - (rows - 1) / 2) * 1.17 + 0.13 * Math.pow((Math.abs(dx) / cols) * 2, 2)),
      w: width,
      h: height,
    };
  });
}

/** Two halves of the public LIVE print share the album's original orientation.
 * Use thin perspective slices so the inner edges really lift off the board. */
function leaf(c: Ink, img: HTMLImageElement, b: Box, open: number, side: number) {
  const a = open * 1.516;
  const near = Math.sin(a) * 0.255;
  const w = b.w / 2,
    h = b.h;
  c.save();
  c.translate(b.x + w * side, b.y);
  const n = open > 0.01 ? 10 : 1;
  const proj = (x: number) => (-side * w * Math.cos(a) * x) / (1 - near * x);
  for (let j = 0; j < n; j++) {
    const x = j / n,
      y = (j + 1) / n;
    const l = proj(x),
      r = proj(y),
      hh = h / (1 - (near * (x + y)) / 2);
    const a = side === 1 ? 1 - y / 2 : x / 2;
    c.save();
    c.translate(Math.min(l, r), hh * 0.5);
    c.rotate(-Math.PI * 0.5);
    if (img.naturalHeight >= img.naturalWidth)
      c.drawImage(
        img,
        0,
        a * img.naturalHeight,
        img.naturalWidth,
        img.naturalHeight / (2 * n),
        0,
        0,
        hh,
        Math.abs(l - r) + 0.61
      );
    else {
      c.rotate(Math.PI * 0.5);
      c.drawImage(
        img,
        a * img.naturalWidth,
        0,
        img.naturalWidth / (2 * n),
        img.naturalHeight,
        0,
        -hh,
        Math.abs(l - r) + 0.61,
        hh
      );
    }
    c.restore();
  }
  c.beginPath();
  c.moveTo(0, -h / 2);
  c.lineTo(proj(1), -h / (2 * (1 - near)));
  c.lineTo(proj(1), h / (2 * (1 - near)));
  c.lineTo(0, h / 2);
  c.closePath();
  const g = c.createLinearGradient(0, 0, proj(1), 0);
  g.addColorStop(0, '#0a1644ac');
  g.addColorStop(0.67, '#b6ddff82');
  g.addColorStop(1, '#fffee3ee');
  c.globalAlpha *= open;
  c.fillStyle = g;
  c.fill();
  stroke(c, white, 1.1);
  c.restore();
}

function opening(s: Stage, t: number, b: Box, i: number, n: number, sky?: HTMLImageElement) {
  const { c, w, h, faces } = s;
  const q = t - (i * 0.089) / n,
    rot = ease(q, 0.217, 0.489);
  const start = fade(q, 0.01, 0.11, 0.491, 0.661),
    silk = fade(q, 0.096, 0.205, 0.431, 0.611);
  const shine = pulse(q, 0.308, 0.104);
  const img = faces[i],
    half = b.w / 2;
  if (start <= 0) return;
  c.save();
  c.globalAlpha = start;
  c.translate(b.x, b.y);
  const sc = 0.88 + 0.12 * ease(q, 0, 0.16) + 0.046 * ease(q, 0.24, 0.56);
  c.scale(sc, sc);
  c.translate(-b.x, -b.y);
  light(c, b, b.w * 0.99, b.h * 1.36, blue, 0.42 + shine * 0.34);
  rounded(c, b);
  c.save();
  c.clip();
  if (sky) {
    // One camera and one UV field for every aperture, including the second
    // row on phones. The stars continue across the gaps between cards.
    const width = Math.max(w * 0.99, h * 1.11) * (1.26 - 0.38 * ease(t, 0.13, 0.67));
    const height = width * 0.61;
    c.drawImage(sky, (w - width) * 0.5, h * 0.43 - height * 0.5, width, height);
  } else {
    c.fillStyle = '#153369';
    c.fill();
    for (let k = 0; k < 65; k++)
      dot(
        c,
        b.x + (rand(k + 9) - 0.5) * b.w,
        b.y + (rand(k) - 0.5) * b.h,
        0.5 + rand(k + 463),
        white
      );
  }
  c.restore();
  stroke(c, white, 1.1, 0.45);
  if (img && img.naturalWidth) {
    c.save();
    c.globalAlpha *= 1 - ease(q, 0.421, 0.53);
    leaf(c, img, b, rot, -1);
    leaf(c, img, b, rot, 1);
    c.restore();
  }
  c.globalCompositeOperation = 'screen';
  const gap = half * (1 - Math.cos(1.516 * rot) / (1 - 0.255 * Math.sin(1.516 * rot)));
  for (const side of [-1, 1]) {
    const x = b.x + side * gap;
    const tall = b.h * (1 + rot * 0.34);
    const g = c.createLinearGradient(0, b.y - tall * 0.65, 0, b.y + tall * 0.65);
    g.addColorStop(0, blue + '00');
    g.addColorStop(0.35, white);
    g.addColorStop(0.66, white);
    g.addColorStop(1, blue + '00');
    c.beginPath();
    c.moveTo(x, b.y - tall * 0.65);
    c.lineTo(x, b.y + tall * 0.65);
    stroke(c, g, Math.max(1, b.w * 0.014), silk);
    light(c, point(x, b.y), b.w * (0.026 + shine * 0.116), tall * 0.753, blue, silk * 0.69);
    shaft(
      c,
      point(x, b.y),
      point(x + side * b.w * 0.79, b.y + b.h * 1.35),
      b.w * 0.37,
      blue,
      shine * 0.46
    );
  }
  glint(c, b, half * (0.13 + 0.42 * shine), white, silk * 0.79);
  c.restore();
}

export function door(s: Stage, t: number, sky?: HTMLImageElement) {
  const { w, h, c, u, song } = s;
  const n = s.cue.subjects.length;
  const windows = layout(s, n);
  wash(s, '#020927', 0.84);
  if (sky) {
    const k = 1.18 - 0.18 * ease(t, 0.36, 0.8);
    const width = Math.max(w, h * 1.31) * k;
    c.globalAlpha = 0.12 + 0.56 * fade(t, 0.404, 0.561, 0.643, 0.852);
    c.drawImage(sky, (w - width) / 2, (h - h * k) / 2, width, h * k);
    c.globalAlpha = 1;
  }
  reflect(s, point(w * 0.5, h * 0.41), blue, 0.67 + 0.94 * pulse(t, 0.485, 0.129), '#c3aeff', 0.44);
  for (const [i, b] of windows.entries()) opening(s, t, b, i, n, sky);

  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let j = 0; j < (s.mobile ? 54 : 104); j++) {
    const b = windows[j % n],
      age = (t - 0.388 - rand(j + 34) * 0.148) / 0.249;
    if (age < 0 || age > 1) continue;
    const x = b.x + (rand(j + 41) - 0.5) * b.w * (0.7 + age * 1.4);
    const y = b.y + b.h * ((rand(j) - 0.5) * 0.6 - age ** 1.41);
    const alpha = fade(age, 0, 0.39, 0.59, 1);
    if (j % 9 === 2) glint(c, point(x, y), 3 + rand(j + 11) * 7, blue, alpha);
    else dot(c, x, y, 0.59 + rand(j + 332), white, alpha);
  }
  for (const [i, b] of windows.entries()) {
    const q = (t - 0.464 - (i * 0.112) / n) / 0.219;
    const f = ease(q);
    const path = (p: number) => {
      const a = arc(b, song, p, u * (0.23 + 0.063 * i));
      a.x += Math.sin(p * Math.PI) * u * (i % 2 === 0 ? 0.23 : -0.23);
      return a;
    };
    const a = fade(q, 0, 0.186, 0.94, 1.16);
    const col = i % 2 ? blue : '#dbcaff';
    filament(
      c,
      path,
      f + 0.78 * ease(q, 0.93, 1.35),
      0.75,
      col,
      2.35,
      fade(q, 0, 0.23, 0.99, 1.35)
    );
    glint(
      c,
      path(f),
      Math.min(0.35 * b.w, u * 0.114) * (0.81 + 0.23 * Math.sin(f * Math.PI)),
      col,
      a
    );
    if (q > 0) light(c, song, song.w, song.h, col, 0.27 * pulse(q, 1, 0.11));
  }
  c.restore();
  // The travelling stars are the only increments. Hand off a single total.
  land(s, song, t, '#a1dfff', 0.79);
}
