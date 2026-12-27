import { seed, glow, pulse, fade, stops, curve, mix, clamp, type C } from '../ren/light';
import { bokeh, gleam } from './optics';
import { point, spot, shaft, type Stage, type Room } from './drape';
import type { Pose } from './portrait';

// The upper edge of a forewing catches the skylight. The smaller hindwing
// carries a swallowtail, dark crescent border and a row of pale lunules.
function wing() {
  const paper = document.createElement('canvas');
  paper.width = 340;
  paper.height = 430;
  const c = paper.getContext('2d')!;
  c.translate(16, 200);
  c.scale(2.06, 2.06);
  c.lineJoin = 'round';
  const outer = (d: string) => {
    const shape = new Path2D(d);
    c.fillStyle = '#0b2143';
    c.fill(shape);
    c.strokeStyle = '#8ffff4';
    c.lineWidth = 1.37;
    c.stroke(shape);
    return shape;
  };
  const hind = outer(
    'M2 5 Q24 -17 101 -5 Q92 26 84 33 Q82 43 73 43 Q68 54 60 53 L67 86 Q63 96 58 86 L49 59 Q43 67 36 61 Q27 65 22 56 Q8 55 3 29Z'
  );
  const fill = stops(c.createRadialGradient(1, 7, 3, 24, 3, 91), [
    [0, '#183473'],
    [0.36, '#2ef1ed'],
    [0.59, '#269ddb'],
    [1, '#2a217d'],
  ]);
  c.fillStyle = fill;
  c.fill(new Path2D('M3 6Q43 -12 89 -6 L70 22 Q43 46 21 40 Q13 39 3 27Z'));
  c.save();
  c.clip(hind);
  c.strokeStyle = '#092955c7';
  c.lineWidth = 1.8;
  for (const [x, y] of [
    [82, 24],
    [71, 35],
    [60, 49],
    [46, 53],
    [28, 54],
    [20, 48],
  ]) {
    c.beginPath();
    c.moveTo(4, 7);
    c.quadraticCurveTo(x * 0.63, y * 0.34, x, y);
    c.stroke();
    spot(c, x - 2, y - 2, 5.3, '#68fbff', 0.77);
    spot(c, x - 2, y - 2, 3.55, '#14225e', 1);
    spot(c, x - 2, y, 1.75, '#ffbe61');
  }
  c.restore();
  const front = outer(
    'M2 2 C13 -25 62 -78 135 -85 Q146 -87 137 -69 L128 -48 Q128 -41 121 -33 Q119 -21 112 -20 Q110 -8 102 -7 Q95 5 72 12 C42 18 23 5 2 4Z'
  );
  const iridescent = stops(c.createLinearGradient(6, 9, 98, -67), [
    [0, '#194799'],
    [0.225, '#2d8de7'],
    [0.414, '#58fafa'],
    [0.59, '#86fff0'],
    [0.66, '#38d7ed'],
    [0.84, '#4f56d5'],
    [1, '#271c62'],
  ]);
  c.fillStyle = iridescent;
  c.fill(new Path2D('M4 1 Q40 -51 123 -76 L87 -19 L75 -4 Q55 7 4 1Z'));
  c.save();
  c.clip(front);
  c.strokeStyle = '#072858a9';
  c.lineWidth = 1.8;
  for (const [x, y] of [
    [137, -80],
    [119, -41],
    [111, -23],
    [101, -13],
    [82, 5],
    [60, 11],
  ]) {
    c.beginPath();
    c.moveTo(1, 2);
    c.quadraticCurveTo(x * 0.56, y * 0.52 - 7, x, y);
    c.stroke();
  }
  c.lineWidth = 1.2;
  c.strokeStyle = '#e0ffffce';
  c.beginPath();
  c.moveTo(10, -7);
  c.bezierCurveTo(65, -59, 87, -61, 128, -78);
  c.stroke();
  c.restore();
  for (const [x, y, d] of [
    [128, -71, 3],
    [123, -60, 4],
    [117, -48, 2.9],
    [111, -38, 3.8],
    [104, -28, 4],
    [97, -18, 4.2],
    [89, -8, 4.6],
    [78, -1, 4.7],
    [65, 6, 3.3],
    [45, 7, 1.7],
  ]) {
    c.fillStyle = '#edffeb';
    c.beginPath();
    c.ellipse(x, y, d * 0.63, d * 1.29, 0.63, 0, 6.29);
    c.fill();
  }
  const rnd = seed(92);
  for (let i = 0; i < 139; i++)
    spot(c, 19 + 75 * rnd(), -rnd() * 26 - 6, 0.1 + rnd() * 0.68, '#fffff5', 0.54 * rnd());
  return paper;
}
function flight(
  c: C,
  paper: HTMLCanvasElement,
  x: number,
  y: number,
  r: number,
  phase: number,
  bank: number,
  angle: number,
  power: number
) {
  if (power < 0.007) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(r / 140, r / 140);
  c.globalAlpha *= power;
  const swing = 0.47 + 0.46 * Math.cos(phase);
  const bankSin = Math.sin(bank);
  const near = bankSin < 0 ? 1 : -1;
  for (const side of [-near, near]) {
    const opening = 0.22 + 0.74 * swing;
    const scale = opening * Math.cos(bank) + bankSin * side * (1 - swing) * 0.86;
    const tilt = side * (0.38 * (1 - opening) + 0.08 * bankSin);
    c.save();
    c.transform(side * scale, -0.106 * (1 - opening), tilt, 1 - 0.216 * (1 - opening), side * 3, 0);
    c.drawImage(paper, -16 / 2.06, -200 / 2.06, 340 / 2.06, 430 / 2.06);
    c.restore();
  }
  c.fillStyle = '#10132b';
  c.beginPath();
  c.ellipse(0, 10, 6.2, 33, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#162746';
  c.lineWidth = 1.94;
  for (const d of [-1, 1]) {
    c.beginPath();
    c.moveTo(d * 1, -14);
    c.quadraticCurveTo(d * 6, -36, d * 17, -45);
    c.stroke();
    spot(c, d * 17, -45, 2.3, '#ddf9ff');
  }
  spot(c, 0, -14, 7.8, '#152043');
  spot(c, -1.3, -15, 4, '#7bffef', 0.76);
  c.restore();
}
function reach(p: Pose) {
  return point(p, p.animated ? 0.099 : 0.105, p.animated ? 0.636 : 0.635);
}
export function garden(r: Room): Stage {
  const { w, h, map, scale: u, seeded } = r,
    wingArt = wing();
  const jars = [map(0.053, 0.548), map(0.144, 0.639), map(0.11, 0.444)];
  const source = map(0.151, 0.101);
  return (back, front, _, p, t) => {
    const hit = pulse(t, 710, 129),
      second = pulse(t, 1117, 104);
    const perch = reach(p),
      q = fade(45, 677, t),
      off = fade(980, 1374, t);
    const unit = p.w * 0.001;
    const move = curve(
      { x: mix(-0.08, 0.035, r.phone) * w, y: p.y - mix(0.168, 0.468, r.phone) * p.h },
      { x: mix(0.173, 0.262, r.phone) * w, y: p.y - p.h * mix(0.538, 0.326, r.phone) },
      {
        x: perch.x - mix(0.43, 0.097, r.phone) * p.w,
        y: perch.y + mix(0.165, -0.058, r.phone) * p.h,
      },
      perch,
      q
    );
    const loc = curve(
      move,
      { x: perch.x - 0.025 * p.w, y: perch.y - 0.145 * p.h },
      { x: perch.x - mix(0.38, 0.155, r.phone) * p.w, y: perch.y - 0.188 * p.h },
      { x: perch.x - mix(0.58, 0.117, r.phone) * p.w, y: perch.y - 0.515 * p.h },
      off
    );
    const intensity = fade(68, 224, t) * (1 - fade(1222, 1358, t));
    const light = 0.225 + 0.65 * hit + 0.41 * second;
    // Shafts are bounded by the actual glasshouse roof and break on the leaves.
    glow(back, p.x, p.y, p.w * 0.89, p.h * 0.741, '#041425', 0.48);
    glow(back, source.x, source.y, h * 0.52, h * 0.53, '#4ffffd', 0.27 + 0.13 * hit);
    back.save();
    back.globalCompositeOperation = 'screen';
    const sidelight = fade(0, 780, t);
    for (const d of seeded.slice(0, 14)) {
      const sx = source.x + (d.x - 0.5) * w * 0.283;
      shaft(
        back,
        { x: sx, y: -0.075 * h },
        { x: sx + (d.a * 0.14 + 0.31 - 0.068 * sidelight) * h, y: h * (0.61 + 0.45 * d.f) },
        1.4 + d.r * 2,
        h * (0.007 + 0.095 * d.a),
        '#83faff',
        (0.019 + d.speed * d.speed * 0.112) * (0.85 + 0.69 * hit)
      );
    }
    back.restore();
    glow(back, loc.x, loc.y, p.w * 0.48, p.w * 0.36, '#27dac9', (0.397 + hit * 0.24) * intensity);
    const wait = fade(592, 716, t) * (1 - fade(931, 1124, t));
    for (const d of seeded.slice(0, 59)) {
      const y = h * (0.06 + 0.71 * d.y) - u * d.speed * (0.038 * t);
      const x = w * d.x + u * Math.sin(t * 0.002 + d.phase) * 12;
      const power = (0.17 + 0.65 * pulse(t, d.speed * 1150 + 110, 200)) * d.f;
      if (d.r > 0.75) bokeh(back, x, y, 13 * d.r * u, '#a6ffff', power * 0.35);
      else spot(back, x, y, Math.max(0.55, u * 1.93 * d.r), '#c9fff7', power);
    }
    if (r.hasPlate)
      for (const [i, o] of jars.entries()) {
        const peak = pulse(t, 780 + i * 89, 82);
        glow(back, o.x, o.y, h * 0.118, h * 0.119, '#70ffc5', 0.055 + 0.241 * peak);
        gleam(back, o, 11 * u, '#f7ffa3', 0.032 + peak * 0.91, -0.135, 0.92);
      }
    // A dark contact under the insect, then the green highlights on the bracelet.
    glow(
      front,
      perch.x + unit * 7,
      perch.y - 7 * unit,
      43 * unit,
      17 * unit,
      '#051944',
      0.68 * wait,
      -0.71
    );
    glow(front, loc.x, loc.y, unit * 157, unit * 140, '#7effeb', intensity * (0.26 + light * 0.16));
    const wrist = point(p, 0.239, 0.49);
    gleam(front, wrist, 23 * unit, '#ffed92', pulse(t, 810, 104), -0.623, 1.1);
    gleam(front, point(p, 0.637, 0.094), 20 * unit, '#fff6ba', pulse(t, 1034, 121), -0.54, 0.76);
    for (const d of seeded.slice(60, 80)) {
      const f = clamp((t - 617 - d.a * 123) / 520);
      if (!f || f === 1) continue;
      const x = perch.x + Math.cos(d.phase) * unit * (28 + f * (55 + 94 * d.r));
      const y = perch.y - unit * (25 + f * (47 + 183 * d.speed)) + 21 * unit * Math.sin(d.phase);
      spot(front, x, y, Math.max(0.72, d.r * unit * 3.8), '#ddfff4', Math.sin(Math.PI * f) * 0.94);
    }
    const resting = fade(505, 665, t) * (1 - fade(944, 1082, t));
    const rapid =
      (t - 632) * 0.034 * (1 - fade(488, 649, t)) + (t - 965) * 0.038 * fade(953, 1097, t);
    const bank = mix(0.158 * Math.sin(t * 0.012) + 0.47 * Math.cos(4 * q), -0.361, resting);
    const phase = rapid + resting * (-0.522 + 0.724 * Math.sin((t - 616) * 0.011));
    flight(
      front,
      wingArt,
      loc.x - 8 * unit,
      loc.y - 19 * unit,
      unit * (103 + 48 * (1 - q) + 134 * off),
      phase,
      bank,
      mix(0.949, -0.385, q) - 0.714 * off,
      intensity
    );
    gleam(
      front,
      { x: loc.x - 44 * unit, y: loc.y - 43 * unit },
      unit * 18,
      '#baffff',
      hit * 0.864,
      -0.31,
      0.8
    );
    for (const d of seeded.slice(-7))
      bokeh(
        front,
        (d.a < 0.5 ? 0.021 : 0.948) * w + u * (d.x - 0.4) * 146,
        h * (0.26 + 0.55 * d.f) - 0.054 * u * t,
        (29 + d.a * 43) * u,
        '#81fbe9',
        0.061 + 0.076 * hit
      );
  };
}
