import { fade, glow, mix, pulse, spark, stops, type C } from '../ren/light';
import { point, shaft, spot, type Stage } from './drape';
import { bokeh, gleam } from './optics';

// Two folds of the same sash. The outgoing top edge comes back underneath
// the fold, dark side up. Local coordinates run from the knot to one wing.
function sash(c: C, t: number, u: number) {
  const open = fade(136, 573, t);
  if (open < 0.01) return;
  c.save();
  c.globalAlpha *= open;
  c.scale(0.46 + 0.54 * open, 0.42 + 0.58 * open);
  const lift = 0.062 * pulse(t, 508, 181) - 0.019 * fade(624, 1270, t);
  const hem = 0.569 + 0.315 * fade(330, 846, t) - 0.048 * fade(868, 1284, t);
  glow(c, 0.61, -0.17, 0.668, 0.434, '#ff2667', 0.54, -0.46);
  // A free end with a cut tip, laid over the deck.
  c.beginPath();
  c.moveTo(0, -0.042);
  c.bezierCurveTo(0.38, -0.09, 0.55, 0.555, 1.169, hem - 0.42);
  c.lineTo(1.035, hem - 0.295);
  c.lineTo(1.152, hem - 0.212);
  c.bezierCurveTo(0.63, hem - 0.056, 0.423, 0.1, 0, 0.067);
  c.closePath();
  c.fillStyle = stops(c.createLinearGradient(0.25, 0.08, 1.09, 0.56), [
    [0, '#4f0027'],
    [0.28, '#90123bc2'],
    [0.43, '#ff34649c'],
    [0.57, '#ff966f91'],
    [0.642, '#ffe6b8c9'],
    [0.711, '#ff759fa1'],
    [0.858, '#b50b4db0'],
    [1, '#ee20592a'],
  ]);
  c.fill();
  c.lineWidth = 0.004;
  c.strokeStyle = '#ffa183a0';
  c.stroke();
  c.beginPath();
  c.moveTo(0, 0.033);
  c.bezierCurveTo(0.42, 0.019, 0.583, 0.684, 1.077, hem - 0.278);
  c.bezierCurveTo(0.517, 0.582, 0.4, 0.057, 0, 0.059);
  c.fillStyle = '#8e0b454d';
  c.fill();
  c.beginPath();
  c.moveTo(0, 0.04);
  c.bezierCurveTo(0.418, 0.103, 0.636, hem - 0.123, 1.105, hem - 0.227);
  c.strokeStyle = '#ffdc9491';
  c.stroke();

  c.beginPath();
  c.moveTo(0, -0.086);
  c.bezierCurveTo(0.49, -0.159, 0.976, -0.649, 0.977, -0.342);
  c.bezierCurveTo(1, -0.017, 0.474, 0.133, 0, 0.009);
  c.closePath();
  c.fillStyle = stops(c.createLinearGradient(0.79, -0.354, 0.84, 0.086), [
    [0, '#3e0528'],
    [0.31, '#730228d9'],
    [0.48, '#920d47cc'],
    [0.623, '#c7185ca9'],
    [0.84, '#fe4284af'],
    [1, '#ffa59fa9'],
  ]);
  c.fill();
  c.lineWidth = 0.005;
  c.strokeStyle = '#ffb892dc';
  c.stroke();

  c.beginPath();
  c.moveTo(0, 0.014);
  c.bezierCurveTo(0.33, -0.108, 0.831, -0.782 - lift, 0.946, -0.521 - lift);
  c.quadraticCurveTo(1.025, -0.34, 0.94, -0.211);
  c.bezierCurveTo(0.93, -0.43, 0.462, -0.019, 0, 0.047);
  c.closePath();
  const gleamAt = mix(0.323, 0.871, fade(352, 1023, t));
  c.fillStyle = stops(c.createLinearGradient(0, 0, 1, 0), [
    [0, '#640024bf'],
    [0.341, '#ba0f4ddc'],
    [0.526, '#ff5383db'],
    [0.647, '#ff83a1dc'],
    [0.784, '#cf1549f4'],
    [0.87, '#9c043fee'],
    [0.933, '#f3446bd7'],
    [0.977, '#ffc076'],
    [1, '#ff7394'],
  ]);
  c.fill();
  c.strokeStyle = '#ffe1a4e5';
  c.lineWidth = 0.007;
  c.stroke();
  c.clip();

  // Folds fan out from the pinch, bending the sheen around the leading edge.
  const weave = stops(c.createLinearGradient(0.242, 0, 0.981, 0), [
    [0, '#60012c9a'],
    [0.28, '#940c4a7c'],
    [0.61, '#fdb29765'],
    [1, '#ffa98300'],
  ]);
  for (const i of [0.16, 0.48, 0.77]) {
    const bend = lift + i * 0.241;
    c.beginPath();
    c.moveTo(0.026, 0.023);
    c.bezierCurveTo(0.353, -0.041, 0.787, -0.765 + bend, 0.986, -0.489 + bend);
    c.bezierCurveTo(0.827, -0.764 + bend, 0.426, 0.032, 0.026, 0.023);
    c.fillStyle = weave;
    c.fill();
  }
  c.fillStyle = stops(c.createLinearGradient(gleamAt - 0.326, -0.25, gleamAt + 0.245, -0.406), [
    [0, '#ffe1b400'],
    [0.263, '#ffbda555'],
    [0.41, '#ffdebac5'],
    [0.45, '#fff3d696'],
    [0.542, '#ffb89ba2'],
    [0.646, '#ffb89d31'],
    [1, '#ffcd9900'],
  ]);
  c.fillRect(0, -0.9, 1.1, 1);
  c.beginPath();
  c.moveTo(0, 0.025);
  c.bezierCurveTo(0.46, -0.048, 0.9, -0.463, 0.955, -0.283);
  c.strokeStyle = '#ffce83cf';
  c.lineWidth = 0.004;
  c.stroke();
  c.beginPath();
  c.moveTo(0, 0.032);
  c.bezierCurveTo(0.33, -0.079, 0.831, -0.725 - lift, 0.941, -0.483 - lift);
  c.strokeStyle = '#fff1b6b5';
  c.lineWidth = 0.0035 + 0.001 * u;
  c.stroke();
  c.restore();
}

export function deck(): Stage {
  return (back, front, room, p, t) => {
    const { w, h, scale: u, phone, map } = room;
    const width = Math.min(0.477 * w, 0.557 * p.h);
    const knotY = p.y + p.h * 0.023;
    const hold = 1 - fade(1137, 1412, t);
    const rose = '#ff609c',
      gold = '#ffcc82';
    const open = fade(104, 508, t);
    glow(back, p.x, knotY, width * 1.36, p.h * 0.57, '#ff477e', 0.36 * open);
    for (const side of [-1, 1]) {
      const port = side < 0;
      const lamp = map(port ? 0.229 : 0.771, 0.127);
      const hue = port ? rose : gold;
      const fire = port ? 552 : 902;
      const snap = fade(fire - 55, fire, t) * (1 - fade(fire, fire + 213, t));
      const floor = { x: p.x + side * width * mix(1.54, -0.53, open), y: h * 0.899 };
      for (let i = 0; i < 7; i++) {
        shaft(
          back,
          lamp,
          floor,
          8 * u,
          width * (0.253 + 0.063 * i),
          hue,
          (0.119 + snap * 0.109) * (1 - i * 0.085)
        );
      }
      glow(back, lamp.x, lamp.y, 159 * u, 119 * u, hue, 0.771 + 0.21 * snap);
      gleam(back, lamp, 30 * u, hue, 0.693 + 0.28 * snap, -side * 0.15);
      glow(back, floor.x, floor.y, width * 0.871, h * 0.138, hue, 0.551 + 0.41 * snap);
      back.save();
      back.globalAlpha *= hold * 0.94;
      back.translate(p.x, knotY);
      back.scale(side * width, p.h * (0.488 - 0.094 * phone));
      back.rotate(port ? 0.025 : -0.074);
      sash(back, t - (port ? 0 : 52), u);
      back.restore();

      // A brief flash at each side of the rail, reflected on the cap and sash.
      const lens = { x: p.x + side * width * 0.969, y: knotY + (port ? 0.138 : 0.073) * p.h };
      glow(back, lens.x, lens.y, 0.53 * width, p.h * 0.34, hue, 0.84 * snap);
      gleam(front, lens, (37 + 21 * snap) * u, hue, snap, side * 0.084, 1.61);
      for (let i = 0; i < 3; i++) {
        const a = 0.207 * (i + 1);
        bokeh(front, mix(lens.x, p.x, a), mix(lens.y, p.y, a), (i + 1) * u * 8, hue, snap * 0.29);
      }
    }
    for (const a of room.seeded) {
      if (a.i >= 48) break;
      const at = 298 + 816 * a.f;
      const f = pulse(t, at, 247) * hold;
      if (f < 0.03) continue;
      const x = p.x + (a.i % 2 ? 1 : -1) * width * (0.469 + 0.809 * a.x);
      const y = knotY + p.h * (a.y * 0.757 - 0.382 - 0.000097 * (t - at));
      if (a.i % 7 === 0) bokeh(front, x, y, u * (13 + 20 * a.a), rose, 0.44 * f);
      else if (a.i % 3 === 0) spark(back, x, y, u * (6 + a.r * 13), gold, f, a.phase);
      else spot(back, x, y, u * (0.5 + 1.69 * a.a), '#ffdcaa', f);
    }
    gleam(front, point(p, 0.281, 0.33), 22 * u, gold, pulse(t, 532, 99), -0.213);
    gleam(front, point(p, 0.543, 0.051), 18 * u, gold, pulse(t, 906, 91), 0.066);
    gleam(front, point(p, 0.56, 0.461), 20 * u, rose, pulse(t, 1108, 116), 0.177);
  };
}
