// Low-angle street edges behind the cards. The converging roofs share one vanishing
// point. Painted once, then drifted in parallax with the backdrop using the live clock.
import { type Ink, type Arena, type Point, rand, mix } from './arena';
const { sin, cos, PI } = Math;
let art: HTMLCanvasElement | undefined;
export function prepareAvenue() {
  if (art) return art;
  const tile = document.createElement('canvas');
  const w = 2080,
    h = 760;
  tile.width = w;
  tile.height = h;
  const c = tile.getContext('2d')!;
  const quad = (col: string | CanvasGradient, ...pts: Point[]) => {
    c.fillStyle = col;
    c.beginPath();
    for (const p of pts) c.lineTo(p.x, p.y);
    c.closePath();
    c.fill();
  };
  const line = (col: string, width: number, ...pts: Point[]) => {
    c.strokeStyle = col;
    c.lineWidth = width;
    c.beginPath();
    for (const p of pts) c.lineTo(p.x, p.y);
    c.stroke();
  };
  function face(
    x: number,
    y: number,
    length: number,
    col: string,
    stripe: string,
    k: number,
    side: boolean
  ) {
    const big = Math.abs(length) > 176;
    const n = Math.max(2, Math.round(Math.abs(length) / 27));
    const top = (u: number) => ({
      x: x + length * u,
      y: y + length * u * (side ? -0.48 : (676 - y) / (w * 0.5 - x)),
    });
    function at(u: number, v: number) {
      const a = top(u);
      return { x: a.x + v * (a.x - w * 0.5) * 0.34, y: a.y + v * (a.y + 1250) * 0.346 };
    }
    const rect = (u: number, v: number, r: number, b: number, color: string | CanvasGradient) =>
      quad(color, at(u, v), at(r, v), at(r, b), at(u, b));
    rect(0, 0, 1, 1.37, col);
    const glaze = c.createLinearGradient(x, y, x + length * 0.92, y + 404);
    glaze.addColorStop(0, side ? '#373488' : '#5f9bd9');
    glaze.addColorStop(0.28, side ? '#586ab3' : '#85dcf2');
    glaze.addColorStop(0.59, side ? '#46639d' : '#488ac8');
    glaze.addColorStop(1, '#185482');
    const pitch = Math.abs(length) > 130 ? 0.095 : 0.057;
    for (let j = 0; j < 13; j++) {
      const y0 = 0.033 + j * pitch;
      rect(0.034, y0, 0.97, y0 + pitch * 0.76, glaze);
      rect(0.034, y0, 0.97, y0 + pitch * 0.087, '#142350a2');
      rect(0.02, y0 + pitch * 0.72, 0.99, y0 + pitch * 0.79, '#e5feff9e');
      for (let i = 0; i < n; i++) {
        const v = 0.035 + (0.936 * i) / n;
        rect(v, y0 + 0.003, v + 0.008, y0 + pitch * 0.77, side ? '#23386a' : '#426a92');
        rect(v + 0.012, y0 + 0.005, v + 0.017, y0 + pitch * 0.77, '#e5f4ffbd');
        if (rand(k + i * 21 + j * 631) > 0.61) {
          rect(
            v + 0.02,
            y0 + 0.006,
            v + 0.83 / n,
            y0 + pitch * (0.15 + 0.62 * rand(j * 3 + i * 351 + k)),
            rand(i * 83 + j * 673 + k) > 0.5 ? '#c6f4fff0' : '#32456964'
          );
        }
      }
    }
    if (stripe) {
      rect(0.006, 0.14, 0.996, 0.22, '#2535658f');
      rect(-0.01, 0.139, 1.01, 0.202, '#fff9ed');
      rect(-0.01, 0.145, 1.01, 0.192, stripe);
      rect(-0.01, 0.188, 1.01, 0.194, '#ffdd9f');
      if (big && !side) {
        rect(0.13, 0.295, 0.93, 0.545, '#334479');
        rect(0.12, 0.285, 0.91, 0.534, '#fff4e0');
        rect(0.15, 0.294, 0.89, 0.519, stripe);
        for (let j = 0; j < 6; j++) {
          const a = 0.15 + j * 0.123;
          quad(
            j % 2 ? '#ffe7c675' : '#ffffffbd',
            at(a, 0.296),
            at(a + 0.115, 0.296),
            at(0.56, 0.506)
          );
        }
      }
    }
    if (!side) {
      const u = 0.145 + 0.23 * rand(k * 109),
        v = 0.085 + 0.062 * rand(k * 281);
      rect(u, -v, u + 0.34, 0.01, '#8babbc');
      rect(u + 0.02, -v + 0.008, u + 0.33, -0.009, '#ffffed');
      for (let j = 0; j < 3; j++)
        rect(u + 0.03, -v + 0.025 + j * 0.011, u + 0.31, -v + 0.03 + j * 0.011, '#77a0c6');
      for (let j = 0; j < 7; j++) line('#7097b4', 1.4, at(j / 6, -0.036), at(j / 6, 0.008));
      for (let j = 0; j < 2; j++)
        line('#386ca1', 1.4, at(0, -0.038 + j * 0.023), at(1, -0.038 + j * 0.023));
      if (big) {
        const a = 0.79;
        line('#405581', 3, at(a, -0.256), at(a, 0.01));
        line('#6690bf', 2, at(a - 0.056, -0.201), at(a + 0.056, -0.199));
        line('#fbfeff', 1, at(a - 0.055, -0.204), at(a + 0.055, -0.204));
      }
    }
    rect(-0.02, -0.012, 1.02, 0.005, side ? '#4e597f' : '#92a9c6');
    rect(-0.02, -0.014, 1.02, -0.01, '#fffef1');
    if (!side) {
      const shine = c.createLinearGradient(x, y, x + length, y * 0.99);
      shine.addColorStop(0, '#fffef7cf');
      shine.addColorStop(0.24, '#fffbd626');
      shine.addColorStop(0.9, '#ffeef112');
      rect(0, 0, 1, 0.9, shine);
    }
  }
  for (let s = 0; s < 2; s++) {
    c.save();
    if (s) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    for (let i = 0; i < 13; i++) {
      const x = i * 66,
        y = 440 + rand(i + 444 * s) * 120;
      c.fillStyle = i % 2 ? '#91c0df' : '#adcee5';
      c.fillRect(x, y, 104, 435);
      for (let k = 0; k < 8; k++) {
        c.fillStyle = '#568eb984';
        c.fillRect(x + 1, y + k * 13 + 8, 101, 6);
      }
    }
    const row = s
      ? [
          [522, 492, 108],
          [398, 410, 129],
          [278, 316, 146],
          [145, 324, 180],
          [39, 123, 183],
        ]
      : [
          [546, 464, 97],
          [452, 422, 106],
          [325, 395, 150],
          [142, 255, 180],
          [25, 144, 191],
        ];
    for (const [j, [x, y, length]] of row.entries()) {
      const stripe = ['', '#ff8d5e', '#f15d88', '#19b4c2', '#ff8d7e', '#ffba37'][j + s];
      face(x, y, length, '#d9e8ed', stripe, j + 23 * s, false);
      face(x, y, -length * 0.77, '#718db6', stripe, j + 3 * s, true);
      if (j === 3) {
        c.beginPath();
        c.moveTo(x + length * 0.38, y + 17);
        c.quadraticCurveTo(76, y + 77, -30, y - 102);
        c.strokeStyle = '#426b9f';
        c.lineWidth = 2;
        c.stroke();
      }
    }
    c.restore();
  }
  c.globalCompositeOperation = 'source-atop';
  const mist = c.createLinearGradient(0, 0, 0, h);
  mist.addColorStop(0, '#dff4ffb8');
  mist.addColorStop(0.36, '#a9d8f94a');
  mist.addColorStop(0.62, '#adcefe35');
  mist.addColorStop(0.93, '#effaffec');
  c.fillStyle = mist;
  c.fillRect(0, 0, w, h);
  const halo = c.createRadialGradient(w / 2, h * 0.94, 76, w / 2, h * 0.94, 990);
  halo.addColorStop(0, '#fffef0');
  halo.addColorStop(0.61, '#fffdf19a');
  halo.addColorStop(1, '#fffeec08');
  c.fillStyle = halo;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'destination-out';
  const inner = c.createLinearGradient(0, 0, w, 0);
  for (const [k, col] of [
    [0, '#0000'],
    [0.23, '#0000'],
    [0.328, '#000'],
    [0.672, '#000'],
    [0.77, '#0000'],
    [1, '#0000'],
  ] as const)
    inner.addColorStop(k, col);
  c.fillStyle = inner;
  c.fillRect(0, 0, w, h);
  art = tile;
  return art;
}
export function avenue(s: Arena, t: number, amount: number) {
  if (amount < 0.006) return;
  const { c, w, h, mobile } = s;
  const tex = prepareAvenue(),
    cw = mobile ? w * 1.27 : w * 1.03;
  const height = h * (mobile ? 0.414 : 0.51);
  c.save();
  c.globalAlpha = amount * (mobile ? 0.56 : 0.706);
  c.drawImage(
    tex,
    (w - cw) / 2 + cw * 0.008 * sin(PI * t),
    h * (0.89 + 0.056 * t) - height,
    cw,
    height
  );
  c.restore();
}
