import { BOKUHIKA_CAST as cast, type BokuhikaContribution } from '../bokuhikaCast';
import { layout, type Layout } from './layout';
import { bokuhikaTiming, lightOrder, smooth } from './timing';
import type { Lotus } from './lotus';

type Context = CanvasRenderingContext2D;
function glow(c: Context, x: number, y: number, r: number, hue: string, intensity: number) {
  if (intensity <= 0 || r <= 0) return;
  const field = c.createRadialGradient(x, y, 0, x, y, r);
  field.addColorStop(0, '#fff9ed');
  field.addColorStop(0.23, hue + 'e0');
  field.addColorStop(1, hue + '00');
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha *= intensity;
  c.fillStyle = field;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}

// Use screen-space ellipses for the petals, but sample every print in an upright square.
function inlay(c: Context, l: Layout, i: number, photo: HTMLImageElement, lit: boolean) {
  const a = l.bearings[i],
    x = Math.cos(a) * l.rx,
    y = Math.sin(a) * l.ry;
  const dx = -Math.sin(a) * l.rx,
    dy = Math.cos(a) * l.ry;
  const petal = new Path2D();
  petal.moveTo(0, 0);
  petal.bezierCurveTo(
    x * 0.45 - dx * 0.37,
    y * 0.45 - dy * 0.37,
    x * 0.86 - dx * 0.246,
    y * 0.86 - dy * 0.246,
    x,
    y
  );
  petal.bezierCurveTo(
    x * 0.86 + dx * 0.246,
    y * 0.86 + dy * 0.246,
    x * 0.45 + dx * 0.37,
    y * 0.45 + dy * 0.37,
    0,
    0
  );
  const hue = lit ? cast[i].color : '#847895';
  c.save();
  c.clip(petal);
  const grad = c.createLinearGradient(0, 0, x, y);
  grad.addColorStop(0, '#341b36');
  grad.addColorStop(0.4, '#703651');
  grad.addColorStop(0.76, hue);
  grad.addColorStop(1, lit ? '#fff1e0' : '#8a7e96');
  c.fillStyle = grad;
  c.fill(petal);
  const px = x * 0.737,
    py = y * 0.737,
    r = l.radius * 0.215;
  const [u, v, size] = cast[i].crop;
  const sx = photo.naturalWidth / 1000,
    sy = photo.naturalHeight / 1400;
  c.save();
  c.beginPath();
  c.arc(px, py, r, 0, 2 * Math.PI);
  c.clip();
  c.drawImage(photo, u * sx, v * sy, size * sx, size * sy, px - r, py - r, r * 2, r * 2);
  if (!lit) {
    c.globalCompositeOperation = 'saturation';
    c.fillStyle = '#eee';
    c.fill(petal);
    c.globalCompositeOperation = 'source-over';
  }
  const edge = c.createRadialGradient(px, py, r * 0.52, px, py, r);
  edge.addColorStop(0, hue + '00');
  edge.addColorStop(1, hue);
  c.fillStyle = edge;
  c.fill(petal);
  c.restore();
  const fold = c.createLinearGradient(
    px - dx * 0.22,
    py - dy * 0.22,
    px + dx * 0.22,
    py + dy * 0.22
  );
  fold.addColorStop(0, '#ffebefb0');
  fold.addColorStop(0.2, '#33123447');
  fold.addColorStop(0.49, '#ffc8dd00');
  fold.addColorStop(0.83, '#60204154');
  fold.addColorStop(1, '#fff5e6c0');
  c.fillStyle = fold;
  c.fill(petal);
  c.strokeStyle = lit ? '#fff7f1ca' : '#bcabd88f';
  c.lineWidth = 2.4;
  c.stroke(petal);
  c.restore();
}

// A compact, prepainted whorl keeps software rendering inexpensive during the hold and release.
function whorl(radius: number, dpr: number) {
  const flower = document.createElement('canvas');
  flower.width = flower.height = Math.ceil(radius * 2 * dpr);
  const c = flower.getContext('2d')!;
  c.translate(flower.width * 0.5, flower.height * 0.5);
  c.scale(radius * dpr, radius * dpr);
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < 9; i++) {
      c.rotate((2 * Math.PI) / 9);
      const color = c.createLinearGradient(0, 0, 0.16, -0.97);
      color.addColorStop(0, '#8f4565');
      color.addColorStop(0.44, '#c3819a');
      color.addColorStop(0.74, '#ffc9c5');
      color.addColorStop(1, '#fff8e7');
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-0.22, -0.19, -0.47, -0.67, 0, -0.98);
      c.bezierCurveTo(0.42, -0.79, 0.17, -0.24, 0, 0);
      c.fillStyle = color;
      c.fill();
      c.strokeStyle = '#fff4eecc';
      c.lineWidth = 0.009;
      c.stroke();
    }
    c.rotate(0.35);
    c.scale(0.73, 0.73);
  }
  return flower;
}

/** Software rendering shares the same cue and clock. Reduced motion draws just one frame. */
export function createCanvasFlower(
  root: HTMLElement,
  art: HTMLImageElement[],
  result: BokuhikaContribution,
  sourceId: string | undefined,
  still: boolean
): Lotus {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const c = canvas.getContext('2d');
  if (!c) throw Error('Canvas unavailable');
  const context = c;
  const clock = bokuhikaTiming(result.scoreBonus);
  const order = lightOrder(result);
  let l: Layout, flower: HTMLCanvasElement;
  function measure() {
    l = layout(root, sourceId);
    const scale = Math.min(l.dpr, Math.sqrt(1450000 / (l.w * l.h)));
    canvas.width = Math.round(l.w * scale);
    canvas.height = Math.round(l.h * scale);
    context.setTransform(scale, 0, 0, scale, l.cx * scale, l.cy * scale);
    flower = whorl(0.55 * l.radius, scale);
    root.dataset.receiver = l.source ? 'card' : 'none';
    if (still) draw(clock.release + 300);
  }
  function draw(t: number) {
    const c = context;
    const { cx, cy, w, h, rx, ry, radius, cardW } = l;
    const release = t - clock.release,
      left = clock.duration - t;
    const life = still ? 1 : smooth(0, 385, t) * smooth(50, 530, left);
    const reveal = still ? 1 : smooth(60, 245, release) * smooth(154, 366, left);
    const extra = clock.all ? smooth(18, 380, release) : 0;
    c.clearRect(-cx, -cy, w, h);
    c.save();
    c.globalAlpha = life;
    const shade = c.createRadialGradient(0, 0, 0, 0, 0, Math.hypot(cx, cy));
    shade.addColorStop(0, '#673451f0');
    shade.addColorStop(0.61, '#1c1935e3');
    shade.addColorStop(1, '#0b091ed4');
    c.fillStyle = shade;
    c.fillRect(-cx, -cy, w, h);
    if (extra) {
      c.save();
      c.globalAlpha = life * extra * 0.76;
      c.scale(rx, ry);
      c.rotate(Math.PI / 9);
      c.drawImage(flower, -1.055, -1.055, 2.11, 2.11);
      c.restore();
    }
    for (const [i, rank] of order.entries()) {
      const open = smooth(183 + i * 17, 932 + i * 17, t);
      if (!open) continue;
      c.save();
      const lit = rank >= 0 ? smooth(555 + rank * 65, 789 + rank * 65, t) : 0;
      c.globalAlpha = life * open * (0.45 + 0.55 * lit);
      const scale = 0.22 + 0.78 * open + 0.036 * extra;
      c.scale(scale, scale);
      inlay(c, l, i, art[i + 1], rank >= 0);
      c.restore();
    }
    const r = radius * (0.487 + 0.06 * extra) * smooth(50, 749, t);
    c.globalAlpha = life;
    if (r > 0) c.drawImage(flower, -r, -r, 2 * r, 2 * r);
    if (!still) {
      for (const [i, rank] of order.entries()) {
        if (rank < 0) continue;
        const f = smooth(0, clock.fly, t - clock.first - rank * clock.stagger);
        if (f <= 0 || release > 142) continue;
        const a = l.bearings[i] + 0.21 * Math.sin(Math.PI * f);
        const close = 1 - smooth(-42, 125, release);
        const x = ((1 - f) * 0.69 * rx + f * radius * 0.13 * close) * Math.cos(a);
        const y = ((1 - f) * 0.69 * ry + f * radius * 0.13 * close) * Math.sin(a);
        const dot = radius * 0.035;
        c.save();
        c.globalAlpha *= close;
        glow(c, x, y, dot * 2.38, cast[i].color, 0.35);
        c.fillStyle = cast[i].color;
        c.beginPath();
        c.arc(x, y, dot, 0, 2 * Math.PI);
        c.fill();
        c.fillStyle = '#fff9e9';
        c.beginPath();
        c.arc(x, y, dot * 0.48, 0, 2 * Math.PI);
        c.fill();
        c.restore();
      }
      if (result.scoreBonus)
        glow(
          c,
          0,
          0,
          radius * 0.97,
          '#ffad9e',
          smooth(-31, 154, release) * (1 - smooth(154, 456, release)) * 0.9
        );
      if (l.source) {
        const box = l.source;
        const k = 1 - smooth(0, 510, t) + 1 - smooth(67, 426, left);
        glow(
          c,
          (box.x + box.w * 0.5 - cx) * k,
          (box.y + box.h * 0.5 - cy) * k,
          radius * 0.45,
          '#ffbfba',
          0.72 * Math.sin(k * Math.PI)
        );
      }
    }
    if (reveal > 0) {
      const song = art[0],
        cardH = (cardW * song.naturalHeight) / song.naturalWidth;
      c.globalAlpha = life * reveal;
      c.beginPath();
      c.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, cardW * 0.04);
      c.strokeStyle = '#fff4e8';
      c.lineWidth = 3;
      c.stroke();
      c.clip();
      c.drawImage(song, -cardW / 2, -cardH / 2, cardW, cardH);
    }
    c.restore();
  }
  root.append(canvas);
  return {
    measure,
    draw: still ? () => {} : draw,
    dispose: () => canvas.remove(),
  };
}
