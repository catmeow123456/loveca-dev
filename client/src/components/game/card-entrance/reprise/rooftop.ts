import { glow, fade, clamp, mix, pulse, stops, type C, type Point } from '../ren/light';
import { gleam, bokeh } from './optics';
import { point, spot, type Room, type Stage } from './drape';

// Make a gobo in lamp space. Stretching one premultiplied pool keeps a feathered
// shoulder even when the two movers change their angles in opposite directions.
function lampGels() {
  const mask = document.createElement('canvas');
  const w = 148,
    h = 190;
  mask.width = w;
  mask.height = h;
  const c = mask.getContext('2d')!;
  const falloff = stops(c.createLinearGradient(0, 0, 1, 0), [
    [0, '#ffffff00'],
    [0.19, '#ffffff4f'],
    [0.36, '#ffffffc1'],
    [0.48, '#ffffffef'],
    [0.66, '#ffffffa8'],
    [0.81, '#ffffff4d'],
    [1, '#ffffff00'],
  ]);
  c.fillStyle = falloff;
  for (let y = 0; y < h; y++) {
    const f = y / h,
      half = w * (0.035 + 0.46 * f);
    c.globalAlpha = (1 - f) ** 1.34;
    c.setTransform(half * 2, 0, 0, 1, w / 2 - half, y);
    c.fillRect(0, 0, 1, 1);
  }
  return ['#ffcf71', '#ffe9a1', '#ff6ea5'].map((tint) => {
    const gel = document.createElement('canvas');
    gel.width = w;
    gel.height = h;
    const ctx = gel.getContext('2d')!;
    ctx.drawImage(mask, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    return gel;
  });
}
function beam(c: C, s: HTMLCanvasElement, at: Point, to: Point, r: number, a: number) {
  if (a < 0.01) return;
  const dx = to.x - at.x,
    dy = to.y - at.y;
  c.save();
  c.translate(at.x, at.y);
  c.rotate(-Math.atan2(dx, dy));
  c.globalAlpha *= clamp(a);
  c.drawImage(s, -r, 0, r * 2, Math.hypot(dx, dy));
  c.restore();
}
const foils = [
  ['#d6480f', '#ffbe45', '#fffbd8'],
  ['#b51d41', '#ff6988', '#ffd5af'],
  ['#d68711', '#ffe289', '#ffffeb'],
  ['#97338f', '#de62ac', '#ffe5ec'],
];
// A short jet, then air drag, gravity and an edge-on turn of the foil.
// Front pieces come from farther outside the frame and never cross the eyes.
function burst(c: C, r: Room, t: number, front: boolean) {
  const { w, h, scale: u, seeded, phone } = r;
  const count = front ? 13 : Math.round(mix(90, 47, phone));
  for (let i = 0; i < count; i++) {
    const d = seeded[front ? 111 + i : i],
      right = d.f < 0.5;
    const age = (t - (right ? 397 : 614) - d.y * 153) / 1000;
    if (age <= 0) continue;
    const air = 1 - Math.exp(-age * 2.29);
    const reach =
      (0.051 + d.x * d.x * (front ? 0.208 : 0.438)) * air +
      0.017 * age * Math.cos(d.phase + age * 4);
    const x = w * (right ? 1 - 0.056 - reach : 0.056 + reach);
    const y = h * (0.791 - (0.632 + d.a * 0.844) * air + 0.527 * age * age);
    if (y < -0.073 * h || y > 0.81 * h) continue;
    const phi = d.phase + age * (6.56 + d.speed * 10.081);
    const roll = Math.sin(phi),
      shine = Math.cos(phi - 0.51);
    const size = (front ? 1.96 : 1) * u * (3.895 + d.r * d.r * 9.258);
    const tilt = phi * 0.469 + (right ? 0.658 : -0.817) + 0.35 * Math.sin(age * 4 + d.phase);
    const ink = foils[d.i % foils.length];
    const a = fade(0, 0.058, age) * (1 - fade(1.1, 1.419, age));
    c.save();
    c.globalAlpha *= a;
    c.translate(x, y);
    c.rotate(tilt);
    const half = Math.max(0.4, Math.abs(roll) * size * 0.237);
    c.fillStyle = stops(c.createLinearGradient(-half, -size * 0.5, half, size * 0.5), [
      [0, ink[shine < 0.3 ? 0 : 1]],
      [0.38, ink[1]],
      [0.56, ink[shine < 0.083 ? 1 : 2]],
      [1, ink[0]],
    ]);
    c.beginPath();
    c.moveTo(-half, -size * 0.484);
    c.lineTo(half, -size * 0.458);
    c.quadraticCurveTo(half + size * 0.177 * shine, size * 0.08, half * 0.756, size * 0.546);
    c.lineTo(-half, size * 0.49);
    c.quadraticCurveTo(-half + size * 0.163 * shine, 0, -half, -size * 0.484);
    c.fill();
    if (shine > 0.76) glow(c, 0, 0, size * 1.81, size * 1.91, ink[1], (shine - 0.76) * 1.815);
    c.restore();
  }
}
function streamer(c: C, r: Room, t: number, side: number) {
  const { w, h, scale: u, phone } = r;
  const origin = side === 1 ? 0.053 : 0.947,
    age = (t - (side === 1 ? 639 : 410)) / 1000;
  if (age <= 0) return;
  const tail = clamp((age - 0.184) * 1.406),
    head = clamp(age * 1.595);
  if (tail >= head) return;
  const travel = (f: number) => {
    const dist = (1 - Math.exp(-f * 2.82)) * (0.308 + phone * 0.094),
      twist = f * 25 + side * 1.86 + age * 2.526;
    return {
      x: w * (origin + side * dist) + u * Math.sin(twist) * 18 * f,
      y:
        h * (0.805 - 0.957 * (1 - Math.exp(-f * 3)) + 0.291 * f * f) + u * Math.cos(twist) * 27 * f,
    };
  };
  c.save();
  c.globalAlpha *= 0.87 * fade(0, 0.113, age) * (1 - fade(0.45, 0.821, age));
  let a = travel(tail);
  c.lineCap = 'round';
  for (let i = 1; i <= 84; i++) {
    const v = i / 84,
      f = mix(tail, head, v),
      b = travel(f);
    const z = Math.cos(f * 28 + side * 1.86 + age * 2.526);
    c.lineWidth = 0.31 + u * (2.2 + 3.17 * f) * Math.abs(z) * Math.sin(v * Math.PI) ** 0.33;
    c.strokeStyle = z < -0.2 ? '#db6136' : z < 0.774 ? '#ffbc42' : '#fff4a7';
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
    a = b;
  }
  c.restore();
}
export function rooftop(r: Room): Stage {
  const { map, w, h, scale: u, phone } = r;
  const lamps = [map(0.084, 0.124), map(0.071, 0.277), map(0.918, 0.149), map(0.932, 0.276)];
  const [gold, cream, pink] = lampGels(),
    sun = map(0.124, 0.677);
  return (back, front, _, p, t) => {
    const first = pulse(t, 465, 105),
      second = pulse(t, 709, 106),
      peak = pulse(t, 1036, 209);
    const dive = 0.3 + 0.273 * (1 - fade(381, 749, t));
    back.save();
    back.fillStyle = '#290737';
    back.globalAlpha *= dive;
    back.fillRect(0, 0, w, h);
    back.restore();
    glow(back, p.x, p.y, p.w * 0.892, p.h * 0.84, '#3e0a42', 0.49);
    glow(back, sun.x, sun.y, h * 0.337, h * 0.255, '#ff7524', 0.534 + 0.352 * second);
    glow(back, sun.x, sun.y, w * 0.316, h * 0.009, '#ffdf74', 0.375 + 0.361 * second);
    glow(back, sun.x, sun.y, h * 0.105, h * 0.105, '#ffdb56', 0.49 + 0.367 * second);
    if (r.hasPlate) spot(back, sun.x, sun.y, 8.96 * r.lightScale, '#ffffdd', 0.912);
    back.save();
    back.globalCompositeOperation = 'screen';
    for (const [i, l] of lamps.entries()) {
      const right = i >= 2,
        lower = i % 2 === 1;
      const elapsed = t - (right ? 287 : 512) - (lower ? 52 : 0);
      const on = fade(0, 145, elapsed);
      const sweep = fade(0, 589, elapsed),
        beat = pulse(elapsed, 165, 86);
      const aim = lower ? mix(0.98, 0.363, sweep) : mix(0.134, 0.618, sweep);
      const to = { x: (right ? 1 - aim : aim) * w, y: h * (lower ? 1.078 : 1.024) };
      const radiance = on * (0.63 + 0.21 * peak) + 0.46 * beat;
      const radius = mix(0.284, 0.237, phone) * h;
      beam(back, lower ? cream : right ? pink : gold, l, to, radius, radiance * 0.775);
      const c = right && !lower ? '#ff68a3' : '#ffc046';
      const z = r.lightScale * (lower ? 21.4 : 19.4);
      glow(back, l.x, l.y, z * 10, z * 9, c, 0.39 + 0.321 * radiance);
      glow(back, l.x, l.y, z * 3.45, z * 3.48, c, 0.35 + 0.622 * radiance);
      spot(back, l.x, l.y, z * 0.887, '#ffe798', 0.108 + 0.872 * radiance);
      spot(back, l.x, l.y, z * 0.673, '#fffff4', radiance);
      gleam(
        back,
        l,
        (21 + 13 * beat) * u,
        '#fff1ae',
        radiance * 0.794,
        right ? 0.176 : -0.218,
        1.6
      );
      const f = (0.808 * h - l.y) / (to.y - l.y),
        x = mix(l.x, to.x, f);
      glow(back, x, h * 0.808, radius * 0.54, h * 0.024, c, 0.337 * radiance);
      glow(
        back,
        x,
        h * 0.884,
        radius * 0.219,
        h * 0.197,
        c,
        0.154 * radiance,
        -0.53 * (x / w - 0.5)
      );
    }
    back.restore();
    const run = fade(272, 678, t);
    glow(back, p.x, p.y + p.h * 0.165, p.w * 0.783, p.h * 0.378, '#fc4e7a', 0.11 + 0.174 * run);
    for (const side of [-1, 1]) streamer(back, r, t, side);
    burst(back, r, t, false);
    burst(front, r, t, true);
    for (const d of r.seeded.slice(90, 111)) {
      const x = (d.f < 0.5 ? 0.035 : 0.954) * w + (d.x - 0.52) * w * 0.179;
      const y = h * (0.978 - d.r * 0.268) - u * d.speed * 0.175 * t;
      const b = 0.115 + 0.23 * pulse(t, 260 + 850 * d.a, 202);
      bokeh(front, x, y, u * (8 + 27 * d.r), '#ffc652', b * run);
    }
    const a = 1 - fade(1160, 1319, t),
      s = p.w * 0.001;
    const star = point(p, 0.797, 0.503);
    const f = pulse(t, 483, 103);
    glow(
      front,
      star.x + 31 * s,
      star.y - s * 35,
      145 * s,
      94 * s,
      '#ff9814',
      a * (0.117 + 0.25 * first)
    );
    gleam(
      front,
      star,
      53 * s,
      '#ffeb87',
      a * (0.165 + 0.923 * f),
      -0.311 + fade(387, 604, t) * 0.474,
      1.095
    );
    gleam(front, point(p, 0.06, 0.714), 28 * s, '#fffab0', pulse(t, 727, 69), -0.56, 0.966);
    gleam(front, point(p, 0.532, 0.427), 18 * s, '#ffdc88', pulse(t, 889, 69), -0.289, 1.07);
    gleam(front, point(p, 0.678, 0.071), 26 * s, '#fff087', pulse(t, 1074, 86), -0.082, 0.88);
    glow(
      front,
      p.x - p.w * 0.355,
      p.y - p.h * 0.261,
      177 * s,
      121 * s,
      '#ff8e1f',
      second * 0.204,
      -0.295
    );
  };
}
