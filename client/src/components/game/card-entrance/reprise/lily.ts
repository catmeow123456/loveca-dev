import { fade, glow, pulse, stops, type C } from '../ren/light';
import { point, shaft, spot, type Room, type Stage } from './drape';
import { water, gleam, bokeh } from './optics';

// The window jamb is in front of the left hand and the edge of the skirt.
// Paint the white fluting and hanging flowers once in local coordinates.
function trellis(r: Room) {
  const strip = document.createElement('canvas');
  strip.width = 406;
  strip.height = 1240;
  const g = strip.getContext('2d')!;
  const fill = (x: number, y: number, w: number, h: number, shade: string | CanvasGradient) => {
    g.fillStyle = shade;
    g.fillRect(x, y, w, h);
  };
  const stone = (l: number, width: number) =>
    stops(g.createLinearGradient(l, 0, l + width, 0), [
      [0, '#b4967d'],
      [0.04, '#fffae3'],
      [0.18, '#e3d7c6'],
      [0.51, '#cdb8b0'],
      [0.65, '#aa9099'],
      [0.73, '#ffdfbb'],
      [0.89, '#fffbed'],
      [1, '#ecbd8c'],
    ]);
  g.translate(153, 0);
  fill(-52, 0, 121, 1240, stone(-52, 121));
  for (let i = 0; i < 4; i++) fill(-42 + i * 21, 0, 18, 1240, stone(-42 + i * 21, 18));
  for (const [y, w, h] of [
    [43, 161, 44],
    [81, 137, 22],
    [105, 124, 9],
    [795, 126, 12],
    [809, 142, 40],
    [851, 158, 12],
    [866, 166, 177],
  ]) {
    fill(8 - w * 0.5, y, w, h, stone(8 - w * 0.5, w));
    fill(8 - w * 0.5, y, w, 4, '#fffbcf');
    fill(8 - w * 0.5, y + h - 5, w, 4, '#b7866d');
  }
  for (let i = 0; i < 4; i++) {
    const ox = -63 + i * 54,
      h = [510, 296, 362, 201][i];
    g.strokeStyle = '#668040';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(ox, -15);
    g.quadraticCurveTo(ox - 19, 73, ox + 28, h);
    g.stroke();
    for (let j = 0; j < 23; j++) {
      const d = r.seeded[i * 23 + j];
      const q = j / 23,
        x = ox + (d.x - 0.5) * (1 - q) * 131 + 28 * q;
      const y = q * h + 13 * Math.sin(j * 7.6),
        size = (37 - 21 * q) * (0.72 + d.r * 0.57);
      g.save();
      g.translate(x, y);
      g.rotate((d.f - 0.5) * 1.43);
      g.scale(size, size);
      const bud = j > 4 || d.a > 0.57;
      g.fillStyle = stops(
        g.createLinearGradient(0, -0.6, 0.5, 0.8),
        bud
          ? [
              [0, '#68416e'],
              [0.48, '#b48dd2'],
              [1, '#fff4fa'],
            ]
          : [
              [0, '#31533d'],
              [0.58, '#659442'],
              [1, '#ecec85'],
            ]
      );
      g.beginPath();
      g.moveTo(0, -0.76);
      g.bezierCurveTo(-1.4, 0.067, -0.97, 0.968, -0.13, 1.15);
      g.quadraticCurveTo(0.91, 0.96, 0, -0.76);
      g.fill();
      if (bud) {
        g.fillStyle = '#fff0ffbf';
        g.beginPath();
        g.ellipse(0.206, 0.57, 0.383, 0.521, -0.46, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  }
  // Ivy winds round the base and the post disappears into the cool
  // reflection. Keep the seam beneath the raised arm opaque.
  g.strokeStyle = '#536947';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-43, 423);
  g.bezierCurveTo(136, 649, -181, 604, 23, 981);
  g.stroke();
  for (let i = 0; i < 27; i++) {
    const d = r.seeded[75 + i],
      q = i / 27;
    const x = Math.sin(6.28 * q + 0.19) * 66 - 24 + (d.f - 0.5) * 78;
    const y = 453 + 563 * q;
    g.save();
    g.translate(x, y);
    g.rotate(0.93 * Math.sin(6.21 * d.y) - 0.15);
    const radius = (0.5 + 0.73 * q) * (0.62 + 0.768 * d.r);
    g.scale(radius, radius);
    g.fillStyle = stops(g.createLinearGradient(-18, -14, 28, 13), [
      [0, '#275557'],
      [0.436, '#50835a'],
      [0.467, '#9bbb5a'],
      [1, '#fff6a5'],
    ]);
    g.beginPath();
    g.moveTo(0, 40);
    g.bezierCurveTo(-66, -32, -7, -48, 18, -49);
    g.quadraticCurveTo(51, -23, 0, 40);
    g.fill();
    g.restore();
    if (i % 5 === 1) flower(g, x - 14, y + 27, (19 + 15 * d.r) * radius, d.phase, i % 2 === 0);
  }
  g.globalCompositeOperation = 'destination-in';
  fill(
    -153,
    0,
    406,
    1240,
    stops(g.createLinearGradient(0, 0, 0, 1240), [
      [0, '#fff'],
      [0.55, '#fff'],
      [0.751, '#ffffff66'],
      [0.89, '#ffffff00'],
    ])
  );
  return strip;
}
function flower(c: C, x: number, y: number, r: number, a: number, pink: boolean) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(r, r * 0.813);
  c.fillStyle = stops(c.createLinearGradient(-0.4, 0.07, 0.04, -1), [
    [0, pink ? '#ee8ea9' : '#edac57'],
    [0.78, pink ? '#ffd7dc' : '#fffbd5'],
    [1, '#ffffff'],
  ]);
  for (let j = 0; j < 5; j++) {
    c.rotate(Math.PI * 0.4);
    c.beginPath();
    c.ellipse(0, -0.548, 0.371, 0.602, 0.086, 0, 2 * Math.PI);
    c.fill();
  }
  spot(c, 0, 0, 0.214, '#fdac35');
  c.restore();
}
export function lily(r: Room): Stage {
  const { w, h, scale: u, map, seeded } = r;
  const post = trellis(r);
  const beam = map(0.136, 0.074);
  return (c, f, _, p, t) => {
    const a = fade(243, 829, t);
    const beamPt = { x: Math.max(0.05 * w, beam.x), y: Math.max(0, beam.y) };
    const hand = point(p, 0.876, 0.862);
    const pool = point(p, 0.5, 0.824);
    c.save();
    c.globalCompositeOperation = 'screen';
    glow(c, beamPt.x, beamPt.y, h * 0.574, h * 0.517, '#ffdf8d', 0.81);
    shaft(c, beamPt, point(p, 0.576 + a * 0.381, 0.76), 26 * u, 132 * u, '#fff3be', 0.485);
    glow(c, p.x, p.y + p.h * 0.06, p.w * 1.166, p.h * 0.552, '#a8feff', 0.397);
    water(c, r, t, map(0.257, 0.457), h * 0.29, p.w * 0.284, '#fefff4', 0.997, 23);
    water(c, r, t, map(0.648, 0.454), h * 0.195, p.w * 0.21, '#fffbd4', 0.918, 20, 52);
    c.restore();
    const leave = 1 - fade(1240, 1380, t);
    f.save();
    f.save();
    f.globalAlpha *= 1 - fade(1344, 1438, t);
    const s = p.h / 1000;
    f.drawImage(post, p.x - 0.5 * p.w - 157 * s, 0, 406 * s, h * 1.073);
    f.restore();
    f.globalAlpha *= leave;
    const y = pool.y;
    f.fillStyle = stops(f.createLinearGradient(0, y - p.h * 0.216, 0, y + p.h * 0.3), [
      [0, '#8df8ff00'],
      [0.345, '#3ac7cc26'],
      [0.448, '#3885a275'],
      [0.671, '#0a4a69c6'],
      [1, '#050f2700'],
    ]);
    f.fillRect(0, y - p.h * 0.216, w, p.h * 0.516);
    for (let i = 0; i < 3; i++) {
      const progress = fade(245 + i * 129, 1090 + i * 129, t);
      if (progress <= 0 || progress >= 1) continue;
      const radius = p.w * (0.057 + 0.53 * progress);
      f.save();
      f.translate(hand.x, hand.y + 7 * u);
      f.scale(1, 0.15);
      f.globalAlpha *= Math.sin(Math.PI * progress);
      f.lineWidth = (3.4 - 2.39 * progress) * u;
      f.strokeStyle = '#d1ffff';
      f.beginPath();
      f.arc(0, 0, radius, -0.316, 3.678);
      f.stroke();
      f.restore();
    }
    for (const d of seeded.slice(0, 20)) {
      const x = p.x + p.w * (1.912 * (d.x - 0.5) + 0.137 * (a - 0.4));
      const yy = y + p.h * (0.127 * d.a + 0.024 * Math.sin(d.phase + 0.003 * t));
      if (Math.abs(x - hand.x) < p.w * 0.129) continue;
      flower(f, x, yy, (7 + 13 * d.r) * u, d.phase + 0.00061 * t, d.f > 0.31);
    }
    for (const d of seeded.slice(53, 74)) {
      const x = p.x + (d.x - 0.574) * p.w * 1.616 - 0.133 * p.w * a;
      const yy = p.y + p.h * (0.843 * d.a - 0.531 + 0.000207 * t);
      if (Math.abs(x - p.x - 0.18 * p.w) < 0.19 * p.w && yy < p.y + 0.123 * p.h) continue;
      bokeh(
        f,
        x,
        yy,
        (5 + d.r * 26) * u,
        d.f > 0.4 ? '#ffffed' : '#e5d0ff',
        0.32 + 0.09 * Math.sin(t * 0.005 + d.phase)
      );
    }
    const catchPetal = fade(267, 822, t);
    const px = hand.x + p.w * (1 - catchPetal) * 0.251,
      py =
        hand.y -
        p.h * (0.061 + (1 - catchPetal) * 0.358 + 0.027 * Math.sin(catchPetal * Math.PI * 2));
    glow(f, px, py, 61 * u, 49 * u, '#ffeec7', 0.824);
    flower(f, px, py, (8 + 9 * catchPetal) * u, catchPetal * 2.63, true);
    gleam(f, { x: px + 9 * u, y: py - 3 * u }, 12 * u, '#fff4b9', pulse(t, 1091, 96), -0.168, 0.74);
    glow(f, p.x, p.labelY, p.w * 0.61, h * 0.157, '#031c36', 0.93);
    glow(f, p.x, p.labelY, p.w * 0.474, h * 0.134, '#092340', 0.812);
    f.restore();
  };
}
