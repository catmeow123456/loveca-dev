import { pulse, mix, clamp, glow, curve, fade, stops, type C, type Point } from '../ren/light';
import { gleam, bokeh } from './optics';
import { point, spot, shaft, type Room, type Stage } from './drape';

// Integrate a linear ease to and from rest. All depths of the snowfall share
// one clock, including the second hand on the wall. No reversal at release.
function settled(t: number) {
  const brake = clamp((t - 385) / 204),
    wake = clamp((t - 854) / 237);
  return (
    Math.min(385, t) +
    204 * brake * (1 - 0.5 * brake) +
    0.5 * 237 * wake * wake +
    Math.max(0, t - 1091)
  );
}
function needle(c: C, at: Point, scale: number, t: number) {
  const sweep = fade(265, 348, t) + fade(632, 698, t);
  c.save();
  c.translate(at.x, at.y);
  c.scale(scale, scale);
  c.rotate(-2.72 + sweep * 0.10472);
  c.strokeStyle = '#a42a34';
  c.lineWidth = 1.84;
  c.beginPath();
  c.moveTo(-16, 0);
  c.lineTo(74, 0);
  c.stroke();
  spot(c, 0, 0, 4.11, '#2c1420');
  spot(c, 0, 0, 2.18, '#ffdb8d');
  c.restore();
}
function dendrite(
  c: C,
  a: Point,
  r: number,
  bank: number,
  spin: number,
  peak: number,
  alpha: number
) {
  if (alpha <= 0.01) return;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(a.x, a.y);
  glow(c, 0, 0, r * 2.87, r * 2.67, '#72c6ff', 0.53 + 0.249 * peak);
  glow(c, 0, 0, r * 1.28, r * 1.28, '#3863a3', 0.565);
  c.scale(r / 62, r / 62);
  c.rotate(bank * 0.15);
  c.scale(0.59 + 0.408 * Math.cos(bank), 1);
  c.rotate(spin);
  for (let arm = 0; arm < 6; arm++) {
    const lit = 0.5 + 0.5 * Math.cos(spin + bank + 0.984 * arm);
    c.fillStyle = stops(c.createLinearGradient(0, 0, 0, -64), [
      [0, '#a0ecff'],
      [0.33, '#faffff'],
      [0.61, '#99eaff'],
      [1, '#ffffff'],
    ]);
    c.beginPath();
    c.moveTo(-6, -8);
    c.lineTo(-2.9, -55);
    c.lineTo(0, -64);
    c.lineTo(3, -55);
    c.lineTo(6, -8);
    c.closePath();
    c.fill();
    c.strokeStyle = lit > 0.65 ? '#fffdea' : '#d9faff';
    c.lineJoin = c.lineCap = 'round';
    c.lineWidth = 3.55;
    c.beginPath();
    for (const d of [-1, 1]) {
      c.moveTo(0, -37);
      c.lineTo(d * 14, -48);
      c.lineTo(d * 15, -53);
      c.moveTo(0, -26);
      c.lineTo(d * 16, -38);
      c.moveTo(0, -16);
      c.lineTo(d * 13, -24);
      c.moveTo(0, -13);
      c.lineTo(d * 14, -8);
    }
    c.stroke();
    c.fillStyle = '#5bb1fb';
    c.beginPath();
    c.moveTo(0, -8);
    c.lineTo(-0.4, -56);
    c.lineTo(3, -14);
    c.fill();
    spot(c, 0, -60, 3.58, '#ffffff');
    glow(c, 0, -53, 15, 15, '#c1fafa', lit * 0.677);
    c.rotate(Math.PI / 3);
  }
  spot(c, 0, 0, 7, '#fffffc');
  c.restore();
  gleam(c, a, r * 0.563, '#ffefa9', peak, -0.254, 0.94);
}
function snowfall(c: C, r: Room, tm: number, front: boolean) {
  const { w, h, scale: u, phone } = r;
  const n = front ? 17 : Math.round(mix(106, 67, phone));
  for (let i = 0; i < n; i++) {
    const d = r.seeded[i + (front ? 109 : 0)],
      z = front ? 0.79 + d.r * 0.95 : 0.156 + d.r * 0.687;
    const phase = d.phase + tm * 0.00266;
    const y = h * (((d.y + 0.2 + z * 0.000297 * tm) % 1.12) - 0.193);
    const x = w * d.x - u * tm * z * 0.093 - Math.sin(phase) * u * 24 * z;
    const major = front && i % 3 === 0;
    const rad = Math.max(0.54, (0.51 + z * 2.975) * (major ? 2.86 : 1.04) * u);
    const light = 0.865 + 0.135 * Math.cos(phase * 2.13);
    const away = front ? fade(0.093, 0.218, Math.abs(x / w - 0.5)) : 1;
    const a = (0.558 + 0.45 * d.f) * light * away * (1 - fade(0.673, 0.902, y / h));
    if (!a) continue;
    if (major) {
      glow(c, x, y, rad * 1.39, rad * 1.39, '#e1edff', 0.536 * a);
      bokeh(c, x, y, rad, '#fffef7', a * 0.375);
    } else {
      if (z > 0.58) glow(c, x, y, rad * 3.16, rad * 3.32, '#aedcff', a * 0.458);
      c.save();
      c.translate(x, y);
      c.rotate(phase);
      c.globalAlpha *= a;
      c.fillStyle = '#f5ffff';
      c.beginPath();
      c.ellipse(0, 0, rad * 0.721, rad * (0.817 + 0.147 * Math.cos(phase)), 0, 0, 6.284);
      c.fill();
      c.restore();
    }
  }
}
export function station(r: Room): Stage {
  const { w, h, map, scale: u, lightScale: b } = r;
  const clock = map(0.203, 0.348),
    bulbs = [map(0.922, 0.337), map(0.797, 0.517)],
    sunset = map(0.261, 0.657);
  return (back, front, _, p, t) => {
    const tm = settled(t);
    const inwards = fade(101, 652, t),
      held = fade(341, 615, t) * (1 - fade(833, 1108, t)),
      wake = fade(846, 1165, t);
    const bright = pulse(t, 683, 115),
      gold = pulse(t, 1057, 146);
    const s = p.w * 0.001;
    back.save();
    back.fillStyle = '#111641';
    back.globalAlpha *= 0.158 + 0.316 * held;
    back.fillRect(0, 0, w, h);
    back.restore();
    glow(back, p.x, p.y, p.w * 0.961, p.h * 0.733, '#111944', 0.383 + 0.286 * held);
    glow(
      back,
      p.x - p.w * 0.166,
      p.y - p.h * 0.218,
      p.w * 0.455,
      p.h * 0.392,
      '#83ecff',
      0.187 + 0.136 * held
    );
    glow(back, sunset.x, sunset.y, h * 0.214, h * 0.116, '#ff968e', 0.303 + 0.125 * gold);
    if (r.hasPlate) {
      glow(back, clock.x, clock.y, b * 105, b * 105, '#ffbc6d', 0.22 - 0.159 * held + 0.184 * gold);
      needle(back, clock, b, tm);
      glow(
        back,
        clock.x + 37 * b,
        clock.y - 21 * b,
        58 * b,
        96 * b,
        '#ffd88f',
        gold * 0.17,
        -0.257
      );
      for (const [i, a] of bulbs.entries()) {
        const light = 0.463 - 0.284 * held + 0.508 * fade(762 + 119 * i, 1066 + 119 * i, t);
        const size = b * (i === 0 ? 67 : 19);
        shaft(
          back,
          { x: a.x, y: a.y + size * 0.302 },
          { x: a.x - size * 0.62, y: a.y + size * 7.24 },
          size * 0.542,
          size * 3.32,
          '#ffca78',
          light * 0.144
        );
        glow(back, a.x, a.y, size * 4.84, size * 4.333, '#ffae4b', light * 0.74);
        glow(back, a.x, a.y, size * 0.81, size * 0.68, '#fff4ae', light);
        glow(back, a.x, a.y, size * 1.841, size * 0.068, '#ffd596', light * 0.36);
        glow(
          back,
          a.x,
          a.y + (i ? 0.33 : 0.516) * h,
          size * 1.138,
          h * 0.293,
          '#ff9f4c',
          light * 0.42
        );
      }
    }
    // Amber windows fall across wet paving and then the sash and sleeve.
    const travel = fade(734, 1499, t);
    for (let i = 0; i < 3; i++) {
      const x = w * (1.218 + 0.198 * i - 1.62 * travel);
      glow(back, x, h * 0.751, w * 0.119, h * 0.128, '#ff956d', gold * 0.477, -0.376);
      glow(back, x, h * 0.816, w * 0.114, h * 0.017, '#ffde93', gold * 0.58, -0.029);
    }
    snowfall(back, r, tm, false);
    // Large, tumbling crystals at middle depth make the shared pause readable
    // against the sky. Their fall resumes just before the lit platform sweeps by.
    for (const d of r.seeded.slice(69, 87)) {
      const x =
        w * (0.067 + d.f * 0.897) + Math.cos(d.phase + tm * 0.003) * u * 21 - u * tm * 0.057;
      const y = h * (0.019 + 0.518 * d.x + tm * (0.000138 + 0.000029 * d.speed));
      const z = u * (2.73 + d.a * 3.98);
      const shine = 0.36 + 0.47 * (0.5 + 0.5 * Math.sin(d.phase + tm * 0.0064)) + 0.167 * held;
      glow(back, x, y, z * 2.693, z * 2.69, '#c5f6ff', shine * 0.536);
      back.save();
      back.translate(x, y);
      back.rotate(d.phase + tm * 0.0022);
      back.strokeStyle = '#f2fffe';
      back.lineWidth = Math.max(0.48, z * 0.211);
      back.globalAlpha *= Math.min(0.91, shine);
      for (let j = 0; j < 3; j++) {
        back.beginPath();
        back.moveTo(-z, 0);
        back.lineTo(z, 0);
        back.stroke();
        back.rotate(Math.PI / 3);
      }
      back.restore();
      if (d.f > 0.61) gleam(back, { x, y }, z * 2.18, '#a8efff', bright * 0.649, 0.579, 0.685);
    }
    const tip = point(p, p.animated ? 0.3 : 0.303, 0.24);
    const ice = curve(
      point(p, 0.031, -0.069),
      point(p, 0.207, 0.027),
      point(p, 0.146, 0.222),
      tip,
      inwards
    );
    const melt = fade(878, 1217, t);
    const q = curve(
      ice,
      point(p, 0.313, 0.259),
      point(p, 0.323, 0.281),
      point(p, 0.344, 0.309),
      melt
    );
    const power = fade(81, 318, t) * (1 - fade(931, 1127, t)),
      radius = (1 - 0.771 * melt) * s * (44 + 27 * (1 - inwards));
    const a = pulse(t, 987, 94);
    glow(front, q.x, q.y, s * 138, s * 119, '#94eaff', power * (0.122 + held * 0.096));
    dendrite(
      front,
      q,
      radius,
      mix(2.318, 0.442, inwards) + melt * 1.22,
      0.956 + tm * 0.0028,
      bright,
      power
    );
    glow(front, tip.x + 21 * s, tip.y + 97 * s, 102 * s, 111 * s, '#ffcd80', a * 0.512);
    gleam(front, point(p, 0.335, 0.299), 35 * s, '#fff4c9', a, -0.214, 1.035);
    gleam(front, point(p, 0.436, 0.41), 17 * s, '#dcfcff', pulse(t, 815, 92), -0.315, 0.74);
    gleam(front, point(p, 0.701, 0.418), 17 * s, '#ffed9b', pulse(t, 1086, 121), -0.345, 0.91);
    glow(
      front,
      p.x + p.w * 0.435,
      p.y - p.h * 0.071,
      241 * s,
      224 * s,
      '#ffcb7b',
      0.167 * wake * (1 - fade(1169, 1359, t))
    );
    snowfall(front, r, tm, true);
  };
}
