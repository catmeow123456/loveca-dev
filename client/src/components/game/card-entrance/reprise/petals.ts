import { fade, pulse, mix, clamp, glow, stops, curve, type C, type Point } from '../ren/light';
import { point, spot, type Room, type Stage } from './drape';
import { bokeh, gleam } from './optics';
import { reflected, waterfront } from './waterfront';

// The five ivory petals on the headband have a round, slightly split outer
// edge. A darker crease and a rolled underside survive even in silhouette.
function petal(gold: boolean, near: boolean) {
  const tile = document.createElement('canvas');
  tile.width = 144;
  tile.height = 106;
  const c = tile.getContext('2d')!;
  c.translate(72, 53);
  if (near) c.filter = 'blur(3.6px)';
  c.fillStyle = stops(c.createLinearGradient(-22, 29, 0, -26), [
    [0, gold ? '#df784a' : '#a3a3cb'],
    [0.25, gold ? '#ffba6a' : '#e6d9ce'],
    [0.62, gold ? '#ffe799' : '#fffde1'],
    [1, '#fffffc'],
  ]);
  c.beginPath();
  c.moveTo(-51, 11);
  c.bezierCurveTo(-30, 6, -24, -27, 17, -28);
  c.bezierCurveTo(32, -28, 44, -17, 46, -9);
  c.quadraticCurveTo(53, -6, 49, 7);
  c.bezierCurveTo(40, 34, -9, 28, -51, 11);
  c.fill();
  c.fillStyle = stops(c.createLinearGradient(0, -5, 7, 31), [
    [0, '#fffcc01b'],
    [0.77, gold ? '#eb823ba8' : '#bea0dab8'],
    [1, '#fffeeb'],
  ]);
  c.beginPath();
  c.moveTo(-51, 11);
  c.bezierCurveTo(-6, 19, 17, -5, 48, -8);
  c.bezierCurveTo(57, 21, 19, 40, -51, 11);
  c.fill();
  c.strokeStyle = '#fffcebca';
  c.lineWidth = 1.55;
  c.beginPath();
  c.moveTo(-45, 11);
  c.bezierCurveTo(-13, 15, 14, -8, 41, -8);
  c.stroke();
  return tile;
}

function headbandFlower(c: C, r: Room, t: number, hand: Point, tile: HTMLCanvasElement) {
  const { scale: u, phone } = r;
  const form = fade(189, 386, t),
    opening = fade(594, 792, t);
  const power = form * (1 - fade(869, 1191, t));
  if (power < 0.005) return;
  // Rest the lower petal just above the finger. The gust peels them off in
  // sequence. They rise toward the wings without passing across her face.
  const R = (18 + 5 * phone) * u * (0.46 + 0.54 * form);
  const birth = { x: hand.x - R * 0.41, y: hand.y - R * 1.02 };
  const origin = { x: birth.x - 0.44 * R * (1 - form), y: birth.y - 0.75 * R * (1 - form) };
  c.save();
  c.globalAlpha *= power;
  for (let i = 0; i < 5; i++) {
    const a = -1.44 + i * 1.2566;
    const side = i === 0 || i === 3 || i === 4 ? -1 : 1;
    const n = clamp((t - 604 - i * 17) / 494);
    const k = fade(0, 1, n);
    const direction = side * (26 + 19 * i) * u;
    const x =
      (R * 0.41 + R * 0.113 * opening) * Math.cos(a) +
      k * direction +
      side * 21 * u * Math.sin(n * 3.1416);
    const y =
      (R * 0.41 + R * 0.113 * opening) * Math.sin(a) -
      u * ((67 + 44 * i) * k + 53 * Math.sin(n * 3.1416));
    const roll = 0.21 + 0.79 * Math.abs(Math.cos(n * (i + 3.91)));
    c.save();
    c.translate(origin.x + x, origin.y + y);
    c.rotate(a + n * side * (i + 1.17));
    c.scale(1.04 - 0.27 * n, roll);
    c.drawImage(tile, -0.795 * R, -0.513 * R, 1.59 * R, 1.026 * R);
    c.restore();
  }
  glow(c, origin.x, origin.y, R * 1.03, R * 1.03, '#ffe080', 0.67 * (1 - opening));
  spot(c, origin.x, origin.y, R * 0.215, '#ea9c34', 1 - opening);
  spot(c, origin.x - R * 0.027, origin.y - R * 0.034, R * 0.125, '#ffe583', 1 - opening);
  c.restore();
}

// Release angle, side slip and face-on fraction vary with depth.
function gust(r: Room) {
  const { seeded, w, h, scale: u, phone } = r;
  const paper = [petal(false, false), petal(true, false), petal(false, true)];
  return (c: C, t: number, tip: Point, front: boolean) => {
    if (front) headbandFlower(c, r, t, tip, paper[0]);
    const count = front ? 14 : 61;
    const layer = c.globalAlpha;
    for (let i = 0; i < count; i++) {
      const a = seeded[i + (front ? 58 : 0)];
      const close = front && i < 3;
      const far = !front && i < 21;
      const source = front && !close;
      const age =
        t - (source ? 602 : far ? 100 : close ? 221 : 178) - (source ? 260 : far ? 166 : 312) * a.a;
      if (age <= 0) continue;
      const f = clamp(age / (932 + 389 * a.speed));
      const start = source ? tip : { x: w * (0.99 + 0.2 * a.x), y: h * (0.13 + 0.49 * a.y) };
      const s = fade(0, 1, f);
      const spread = source ? (a.y - 0.5) * h * 0.275 : (a.r - 0.5) * h * 0.37;
      const x0 = source ? start.x : w * (0.81 + 0.17 * a.x);
      const at = curve(
        start,
        { x: x0 - w * (0.071 + 0.216 * a.r), y: start.y - (source ? 0.195 : 0.119) * h + spread },
        { x: w * (0.37 + 0.2 * a.f), y: h * (source ? 0.007 : 0.44) + spread },
        { x: -w * (0.08 + 0.22 * a.x), y: h * (0.37 + 0.49 * a.y) },
        f
      );
      let { x, y } = at;
      x += Math.sin(Math.PI * f) * u * 26 * Math.cos(a.phase + f * 5.2);
      y += Math.sin(Math.PI * f) * u * 42 * Math.sin(a.phase + f * 6.2);
      if (close) {
        x = w * (1.085 - s * (1.22 + a.f * 0.39) + phone * 0.073);
        y = h * (0.537 + 0.201 * a.y - 0.156 * Math.sin(s * 4.8 + a.phase));
      }
      const frame = fade(0, 0.18, f) * (1 - fade(0.83, 1, f)) * (1 - fade(1140, 1410, t));
      const clear = front
        ? fade(0.197, 0.297, Math.abs(x / w - 0.5) + 0.39 * Math.abs(y / h - 0.247))
        : 1;
      const strength = frame * clear * (far ? 0.433 : close ? 0.728 : 0.73 + 0.259 * a.r);
      if (strength < 0.009 || x < -110 * u || y < -96 * u || x > w + 112 * u) continue;
      const angle = a.phase + f * (2.3 + a.r * 5.07) + (a.x - 0.5) * Math.sin(f * 4);
      const roll = Math.sin(a.phase * 0.53 + f * (3.2 + 5.4 * a.f));
      const length =
        (close ? 58 + 63 * a.f : far ? 6 + 9 * a.a : source ? 15 + 25 * a.a : 13 + 29 * a.a) * u;
      const tile = paper[close ? 2 : a.f < 0.204 ? 1 : 0];
      c.save();
      c.globalAlpha = layer * strength;
      c.translate(x, y);
      c.rotate(angle);
      c.scale(1, (roll < 0 ? -1 : 1) * (0.155 + 0.845 * Math.abs(roll)));
      c.drawImage(tile, -length * 0.71, -length * 0.53, length * 1.42, length * 1.06);
      c.restore();
    }
  };
}

export function petals(r: Room): Stage {
  const { w, h, phone, scale: u, seeded } = r;
  const shore = waterfront(r),
    wind = gust(r);
  const sun = { x: w * (0.83 + 0.115 * phone), y: h * (0.077 + 0.065 * phone) };
  const soft = '#ffd884',
    apple = '#ddff96';
  return (back, front, _, p, t) => {
    // At the crest the finger sits just above the extended glove. Follow the
    // small sleeve rotation without involving the chin or drawing over the eye.
    const lift = p.animated ? fade(112, 583, t) : 1;
    const tip = point(
      p,
      p.animated ? mix(0.941, 0.924, lift) : 0.917,
      p.animated ? mix(0.143, 0.134, lift) : 0.133
    );
    const release = fade(445, 739, t);
    const wash = release * (1 - fade(1048, 1464, t));
    const crest = pulse(t, 605, 168);
    const windUp = fade(97, 633, t) * (1 - fade(1161, 1385, t));
    back.save();
    back.globalCompositeOperation = 'screen';
    glow(back, w * 0.373, h * 0.541, w * 0.65, h * 0.36, '#a28b69', 0.35 * wash);
    glow(back, sun.x, sun.y, w * 0.497, h * 0.67, '#ff9345', 0.14 + 0.645 * wash);
    glow(back, sun.x, sun.y, w * 0.163, h * 0.163, '#ffd685', 0.14 + wash * 0.613);
    glow(back, p.x, p.y - p.h * 0.139, p.w * 0.944, p.h * 0.641, '#7f498b', 0.57);
    glow(
      back,
      p.x - p.w * 0.32,
      p.y + p.h * 0.17,
      p.w * 0.553,
      h * 0.31,
      '#8bbc61',
      0.18 + 0.37 * wash
    );
    for (const a of seeded.slice(78, 89)) {
      const angle = -(0.617 + 0.39 * a.x) + release * 0.066;
      const length = h * (0.57 + 0.226 * a.f);
      const sx = sun.x + w * (a.r - 0.5) * 0.056;
      const sy = sun.y - h * 0.091;
      glow(
        back,
        sx - Math.cos(angle) * length * 0.33,
        sy - Math.sin(angle) * length * 0.33,
        length,
        (5.4 + 39 * a.r) * u,
        soft,
        wash * (0.19 + 0.32 * a.a),
        angle
      );
    }
    glow(back, tip.x, tip.y, 128 * u, 128 * u, soft, (0.125 + crest * 0.811) * windUp);
    reflected(back, r, t, w * 0.842, soft, 0.229 + 0.706 * wash, 17);
    reflected(back, r, t, w * 0.146, apple, 0.202 + 0.744 * pulse(t, 1064, 264), 66);
    for (const a of seeded.slice(0, 81)) {
      const x = w * (a.x + 0.117 - release * (0.051 + 0.26 * a.f)),
        y = h * (0.16 + 0.667 * a.y - 0.12 * release * Math.sin(a.phase + 2 * release));
      const warmth = 0.26 + 0.26 * Math.sin(a.phase + t * 0.0035);
      if (a.r > 0.84)
        bokeh(
          back,
          x,
          y,
          u * (8 + 22 * a.f),
          a.r > 0.905 ? apple : soft,
          (0.23 + warmth) * (0.211 + 0.63 * wash)
        );
      else spot(back, x, y, u * (0.54 + 1.47 * a.f), '#fff4a6', (0.217 + warmth) * windUp);
    }
    back.restore();
    shore(back, t, soft, wash * 0.86);
    wind(back, t, tip, false);
    wind(front, t, tip, true);
    gleam(front, tip, u * (6 + 8.46 * crest), '#ffeb9c', pulse(t, 633, 102), -0.284, 1.05);
    gleam(front, point(p, 0.453, 0.043), u * 12, '#ffffcd', pulse(t, 889, 122), -0.203, 0.75);
  };
}
