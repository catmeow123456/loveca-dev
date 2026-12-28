import {
  dot,
  gloss,
  halo,
  local,
  max,
  mix,
  rng,
  sin,
  stroke,
  tau,
  time,
  u,
  type C,
} from '../../bp9-sec/drawing';

const chrome = [
  '#293341',
  '#e2f6fe',
  '#60808d',
  '#20313d',
  '#b36347',
  '#ffdaa8',
  '#fffdf6',
  '#c47742',
  '#345563',
  '#16252b',
  '#e6f3fe',
  '#233346',
];
function metal(c: C, x: number, y: number, colors: string[]) {
  const g = c.createLinearGradient(-x, -y, x, y);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function disc(c: C, r: number, y: number, depth: number, fill: string | CanvasGradient) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(0, y, r, depth, 0, 0, tau);
  c.fill();
}

/** The same service plate appears at real-card scale and under the assembled reward. */
export function tray(c: C, x: number, y: number, width: number, gleam: number) {
  local(c, x, y, 0, width / 400, width / 400, () => {
    halo(c, 0, 27, 238, 39, '#080c1c', 0.94);
    halo(c, 0, 39, 202, 19, '#ff9a4b', 0.58);
    const edge = metal(c, 210, 0, chrome);
    disc(c, 200, 11, 34, '#14212d');
    disc(c, 200, 9, 35, edge);
    disc(c, 200, 2, 36, '#644335');
    disc(c, 201, 0, 36, metal(c, 0, 36, ['#ffdb9a', '#81a4ab', '#233c47', '#f8b06d', '#ffffec']));
    stroke(c, '#fff4cc', 1);
    disc(c, 185, 1, 30, edge);
    disc(c, 180, 2, 28, '#fff1cc');
    c.save();
    c.clip();
    c.scale(1, 0.205);
    c.rotate(-0.24);
    c.fillStyle = '#c53831';
    for (let i = -7; i < 7; i++)
      for (let j = -7; j < 7; j++) if ((i + j) % 2 === 0) c.fillRect(30 * i, 30 * j, 30, 30);
    c.restore();
    halo(c, 0, 2, 174, 28, '#622921', 0.6);
    gloss(
      c,
      mix(-182, 182, gleam),
      36 - 21 * (2 * gleam - 1) ** 2,
      13,
      '#ffe3a2',
      sin(Math.PI * gleam),
      2.3
    );
    gloss(c, -160, -20, 6, '#ffd9a1', 0.76, 1.8);
  });
}

export function steam(c: C, x: number, y: number, w: number, life: number) {
  for (let i = 0; i < 13; i++) {
    const phase = u(life, rng(i + 2) * 0.34, 0.68 + rng(i + 72) * 0.32);
    const a = time(phase, 0, 0.22, 0.52, 1);
    if (!a) continue;
    const side = i % 2 === 0 ? 1 : -1;
    const r = w * (0.018 + 0.076 * phase);
    const cx = x + side * w * (0.11 + 0.18 * rng(i + 1) + phase * 0.19);
    const cy = y - w * phase * (0.38 + 0.28 * rng(i + 9));
    halo(c, cx, cy, r, r * 1.9, '#fff3d2', a * 0.26, side * 0.38);
    halo(c, cx + side * r * 0.6, cy - r * 0.76, r * 0.55, r, '#fffcf7', a * 0.22, -side * 0.4);
    dot(c, cx + r, cy - r * 2, max(0.9, w * 0.003), '#fffce0', a * 0.9);
  }
}

/** Enamel sign with swept chrome fins, drawn once per shot. */
export function dinerSign(name: string) {
  const image = document.createElement('canvas');
  image.width = 960;
  image.height = 200;
  const c = image.getContext('2d');
  if (!c) return image;
  c.translate(480, 100);
  c.scale(2, 2);
  for (const side of [-1, 1])
    local(c, 0, 0, 0, side, 1, () => {
      for (let i = 0; i < 3; i++) {
        const y = -16 + i * 14;
        c.beginPath();
        c.moveTo(93, y);
        c.lineTo(215 - i * 26, y - 9 + i * 2);
        c.lineTo(199 - i * 26, y + 4);
        c.lineTo(89, y + 10);
        c.closePath();
        c.fillStyle = metal(c, 212, 0, chrome);
        c.fill();
        stroke(c, '#fcd9aa', 1.3);
      }
    });
  c.beginPath();
  c.roundRect(-127, -37, 254, 74, 37);
  c.fillStyle = metal(c, 148, 12, chrome);
  c.fill();
  stroke(c, '#4c2721', 2.5);
  stroke(c, '#fffbd5', 1.1);
  c.beginPath();
  c.roundRect(-121, -32, 242, 64, 32);
  c.fillStyle = metal(c, 0, 33, ['#7b0f19', '#fa6340', '#cc2527', '#ac1619', '#841416']);
  c.fill();
  stroke(c, '#4b1d1b', 2);
  c.beginPath();
  c.roundRect(-116, -27, 232, 54, 27);
  stroke(c, '#ffda91', 1.4);
  for (const s of [-1, 1]) {
    dot(c, s * 95, 0, 10, '#8c1e1c');
    dot(c, s * 95, 0, 8, '#f99649');
    dot(c, s * 95, 0, 5, '#fffbca');
    gloss(c, s * 95, 0, 12, '#ffe75a', 0.95);
  }
  c.font = '900 36px "Loveca Entrance","PingFang SC",sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  Array.from(name).forEach((ch, i) => {
    const dx = (i - (name.length - 1) / 2) * 44;
    c.fillStyle = '#651717';
    c.fillText(ch, dx, 5);
    c.fillStyle = '#fff6d3';
    c.fillText(ch, dx, 2);
  });
  return image;
}
