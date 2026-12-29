import {
  curve,
  fade,
  pulse,
  glow,
  seed,
  spark,
  fillet,
  ribbon,
  mix,
  box,
  type C,
  type Bounds,
  type Point,
} from './light';
import { wing } from './wing';
import { embers } from './hall';
import { collect, type portrait } from './portrait';
const jewels: [number, number, string][] = [
  [476, 598, '#ff6b47'],
  [476, 574, '#ffc83f'],
  [483, 551, '#c4a4ff'],
  [502, 538, '#68e89c'],
  [524, 536, '#99eaff'],
  [544, 545, '#e1aeff'],
  [562, 560, '#94aaff'],
];
export function reflectors(board: HTMLElement, bounds: DOMRect, target: string) {
  return Array.from(
    board.querySelectorAll<HTMLElement>(
      '[data-battle-ui-anchor*="-stage-"] [data-object-id],[data-battle-ui-anchor$="-live-zone"] [data-object-id]'
    )
  ).flatMap((el) => {
    if (el.dataset.objectId === target || getComputedStyle(el).visibility !== 'visible') return [];
    const r = box(el.getBoundingClientRect(), el);
    if (!r.w || !r.h) return [];
    return [{ ...r, x: r.x - bounds.left, y: r.y - bounds.top }];
  });
}
export function onTable(c: C, w: number, h: number, cards: Bounds[], t: number, key: Point) {
  const energy = fade(0, 310, t) * (1 - fade(1390, 1900, t));
  c.clearRect(0, 0, w, h);
  c.save();
  c.globalCompositeOperation = 'screen';
  for (const b of cards) {
    const dx = key.x - b.x,
      dy = key.y - b.y,
      yaw = Math.atan2(dy, dx),
      near = 1 / (1 + Math.hypot(dx, dy) / (0.31 * h));
    const col = dx < 0 ? '#a9c6ff' : '#ffd294';
    const rim =
      energy * (0.21 + 0.19 * near) * (1 - 0.93 * fade(80, 390, t)) + pulse(t, 1660, 139) * 0.37;
    const x = b.x + 0.44 * b.w * Math.cos(yaw),
      y = b.y + 0.44 * b.h * Math.sin(yaw);
    glow(c, x, y, 0.93 * b.w, 0.68 * b.h, col, rim * 0.24);
    c.save();
    fillet(c, b, 5);
    c.clip();
    const g = c.createLinearGradient(b.x, b.y, x, y);
    g.addColorStop(0, col + '00');
    g.addColorStop(1, col + '66');
    c.globalAlpha = rim * 0.84;
    c.fillStyle = g;
    c.fill();
    c.globalAlpha = rim;
    c.lineWidth = 3.2;
    c.strokeStyle = g;
    c.stroke();
    c.restore();
  }
  c.restore();
}
export function catchLight(
  c: C,
  w: number,
  h: number,
  art: number,
  k: ReturnType<ReturnType<typeof portrait>['draw']>,
  t: number,
  kimono: boolean,
  material: HTMLCanvasElement
) {
  c.clearRect(0, 0, w, h);
  const unit = art / 900;
  const hit = (x: number, y: number) => ({
    x: k.x + k.w * (x / 1061 - 0.5),
    y: k.y + k.h * (y / 1483 - 0.5),
  });
  const finger = hit(410, 773),
    pinky = hit(518, 799),
    cuff = hit(475, 592),
    star = hit(594, 555);
  const eye = hit(714, 224);
  const life = fade(97, 470, t) * (1 - fade(1233, 1540, t));
  const span = Math.min(w * 0.48, art * 0.59);
  embers(c, w, h, span, k.y, t, life);
  c.save();
  c.globalCompositeOperation = 'lighter';
  // One slanted group of strings resolves on the extended finger, then
  // the contact runs up the finger into the bracelet. Nothing circles the face.
  if (t < 1240) {
    const start = { x: -w * 0.06, y: finger.y + art * 0.125 };
    const a = { x: mix(start.x, finger.x, 0.4), y: finger.y - art * 0.171 },
      b = { x: mix(start.x, finger.x, 0.63), y: finger.y + art * 0.272 };
    const speed = fade(25, 694, t);
    const offset = fade(419, 981, t);
    const sweep = (u: number, z = 0) =>
      curve(start, { ...a, y: a.y + z * 1.35 }, { ...b, y: b.y - z }, finger, u);
    const light = sweep(speed);
    const opacity = fade(0, 250, t) * (1 - fade(558, 944, t));
    for (const [z, weight, alpha] of [
      [22, 9, 0.09],
      [12, 2.1, 0.44],
      [-18, 1.12, 0.68],
      [-41, 1.4, 0.36],
      [4, 4, 0.4],
      [0, 1.82, 0.95],
    ]) {
      ribbon(
        c,
        (u) => sweep(u, z * unit),
        offset,
        speed,
        unit * weight,
        ['#697aff12', '#cea9ff', '#fff3d9', '#ffc279'],
        opacity * alpha
      );
    }
    glow(c, light.x, light.y, 95 * unit, 47 * unit, '#ffb866', 0.55 * opacity, -0.18);
    glow(c, light.x, light.y, 65 * unit, 6 * unit, '#ffe09b', 0.8 * opacity, -0.18);
    spark(c, light.x, light.y, unit * 23, '#fff8dd', opacity, 0.15);
    const rng = seed(2895);
    for (let n = 0; n < 33; n++) {
      const s = rng() * 0.95 + 0.05;
      const dust = sweep(s, rng() * 82 - 41),
        weight = 1 + rng() ** 3 * 5;
      const rn = pulse(speed - s, 0.05, 0.27) * opacity;
      glow(c, dust.x + 16 * rn, dust.y - 17 * rn, weight * unit, weight * unit, '#ffdf9d', rn);
    }
    const indexTime = fade(585, 851, t);
    const index = curve(finger, hit(446, 723), hit(503, 668), cuff, indexTime);
    const charge = pulse(t, 717, 120);
    glow(c, index.x, index.y, 85 * unit, 74 * unit, '#ffbd6f', 0.48 * charge);
    spark(c, index.x, index.y, unit * 19, '#ffbc69', 0.97 * charge, 0.09);
    spark(c, pinky.x, pinky.y, unit * 12, '#b1ceff', pulse(t, 698, 98) * 0.74, -0.1);
    const echo = pulse(t, 938, 187);
    glow(c, cuff.x, cuff.y, 142 * unit, 101 * unit, '#fdc787', 0.26 * echo, -0.51);
    for (const [n, [x, y, color]] of jewels.entries()) {
      const a = 0.88 * pulse(t, 806 + n * 34, 55) + 0.095 * pulse(t, 918 + n * 24, 124);
      const p = hit(x, y);
      glow(c, p.x, p.y, 21 * unit, 21 * unit, color, a * 0.79);
      glow(c, p.x, p.y, 7 * unit, 7 * unit, '#fffaf3', a * 0.92);
      spark(
        c,
        p.x - 2.2 * unit,
        p.y - 3.1 * unit,
        unit * (n === 3 ? 16 : 10),
        color,
        a * 0.83,
        -0.13
      );
    }
    const shine = pulse(t, 1082, 91);
    glow(c, star.x, star.y, 72 * unit, 60 * unit, '#ffa956', 0.36 * shine);
    spark(c, star.x, star.y, 28 * unit, '#ffc982', shine, 0.21);
    glow(c, star.x, star.y, 108 * unit, 2.7 * unit, '#ffe4b9', 0.49 * shine, -0.19);
    spark(c, eye.x, eye.y, 12 * unit, '#ffd7a1', 0.8 * pulse(t, 402, 90), 0.19);
  }
  const edge = hit(980, 572);
  wing(
    c,
    edge.x,
    edge.y,
    unit,
    material,
    t,
    fade(34, 225, t) * (1 - fade(collect - 5, collect + 122, t))
  );
  // Out of focus foreground reflections pass only at the margins.
  for (const [side, y, z] of [
    [-1, 0.73, 41],
    [1, 0.57, 25],
    [1, 0.68, 57],
    [-1, 0.29, 21],
  ]) {
    const x = w * 0.5 + side * (span * 0.79 + z * unit * (1.54 - t * 0.00056));
    glow(
      c,
      x,
      y * h - (26 * unit * t) / 1300,
      z * unit,
      z * unit,
      side < 0 ? '#e9b473' : '#b68eec',
      life * 0.31
    );
  }
  if (t > collect) {
    const power = k.flash,
      x = k.x,
      y = k.y;
    glow(c, x, y, art * 0.41, art * 0.45, kimono ? '#ffbb84' : '#b2bcff', 0.32 * power);
    if (kimono) {
      glow(c, x, y, 24 * unit, k.h * 0.81, '#fff1b6', 0.9 * power);
      glow(c, x, y, 172 * unit, 2.5 * unit, '#ffefbb', 0.95 * power);
      spark(c, x, y, 33 * unit, '#ffe2ae', power, -0.12);
    } else {
      const px = x + (k.turn - 0.5) * 0.76 * k.w,
        py = y + (k.turn - 0.5) * 0.9 * k.h;
      glow(c, px, py, k.w * 0.85, 24 * unit, '#ffeabb', 0.52 * power, -0.29);
      spark(c, px, py, 24 * unit, '#ffeabb', power, 0.17);
    }
  }
  c.restore();
  return { x: finger.x, y: finger.y };
}
