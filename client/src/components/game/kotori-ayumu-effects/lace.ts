import {
  curve,
  fade,
  glow,
  clamp,
  seed,
  pulse,
  spark,
  stops,
  type C,
  type Point,
} from '../card-entrance/ren/light';

const tau = 2 * Math.PI;
const p = (x: number, y: number) => ({ x, y });
const ruby = 'M0 10C-2 7-10 3-10-3C-10-10-2-11 0-5C2-11 10-10 10-3C10 3 2 7 0 10Z';
const turn = (at: Point, x: number, y: number) => p(at.x + x, at.y + y);
const random = seed(80581);
const flecks = Array.from({ length: 14 }, (_, i) => ({ i, x: random(), y: random(), z: random() }));
function gold(c: C, x: number, y: number, w: number, h: number) {
  return stops(c.createLinearGradient(x, y, x + w, y + h), [
    [0, '#934d2c'],
    [0.15, '#ffe598'],
    [0.26, '#ffffe5'],
    [0.42, '#d98944'],
    [0.6, '#95502c'],
    [0.81, '#f3b961'],
    [0.95, '#ffedb2'],
    [1, '#bd682b'],
  ]);
}
function track(
  c: C,
  points: Point[],
  tint: string | CanvasGradient,
  width: number,
  dash: number[] = []
) {
  c.save();
  c.lineJoin = c.lineCap = 'round';
  c.beginPath();
  c.moveTo(points[0]!.x, points[0]!.y);
  for (const q of points.slice(1)) c.lineTo(q.x, q.y);
  c.setLineDash(dash);
  c.lineWidth = width;
  c.strokeStyle = tint;
  c.stroke();
  c.restore();
}
function pin(c: C, light: number, keep: boolean) {
  c.save();
  c.rotate(0.105);
  c.scale(0.92, 0.92);
  const heart = new Path2D(ruby);
  c.fillStyle = '#58213a';
  c.lineJoin = 'round';
  c.lineWidth = 5.2;
  c.strokeStyle = '#4a1b2cca';
  c.stroke(heart);
  c.lineWidth = 3.61;
  c.strokeStyle = gold(c, -11, -10, 20, 20);
  c.stroke(heart);
  c.lineWidth = 0.7;
  c.strokeStyle = '#fff7d6';
  c.stroke(heart);
  c.fillStyle = stops(c.createRadialGradient(-3, -4, 0.3, 0, 0, 10), [
    [0, '#ffdfc4'],
    [0.23, '#ff8490'],
    [0.53, keep ? '#e02b51' : '#cb2044'],
    [0.88, '#721230'],
    [1, '#f26957'],
  ]);
  c.fill(heart);
  c.lineWidth = 0.86;
  c.setLineDash([0.7, 1.74]);
  c.scale(0.76, 0.76);
  c.strokeStyle = '#ffddb1da';
  c.stroke(heart);
  c.fillStyle = '#fffcdf';
  c.beginPath();
  c.ellipse(-5.4, -6.4, 2.92, 1.47, -0.38, 0, tau);
  c.fill();
  c.restore();
  spark(c, -5.43, -5.81, 3.8 + light * 8.2, '#fff092', 0.38 + light, 0.2);
}
// Satin gauze follows a moving cubic centreline. At each sample, the local
// normal, roll and taper give the two edges different motion and reflectivity.
function ribbon(
  c: C,
  points: [Point, Point, Point, Point],
  width: number,
  roll: number,
  reverse = false,
  lace = false
) {
  const N = 24;
  const spine = Array.from({ length: N + 1 }, (_, i) => curve(...points, i / N));
  const edges = spine.map((pt, i) => {
    const q = spine[Math.max(i - 1, 0)]!,
      r = spine[Math.min(i + 1, N)]!,
      u = i / N;
    const dx = r.x - q.x,
      dy = r.y - q.y,
      D = Math.max(0.1, Math.hypot(dx, dy));
    const twist = roll ? Math.sqrt(0.073 + 0.927 * Math.cos(u * roll - 0.5) ** 2) : 1;
    const taper = lace ? 0.54 + 0.46 * Math.sin(u * 2.25) : 0.89 + 0.128 * Math.sin(u * 3.14);
    const b = width * taper * twist * 0.5;
    return (f: number) => turn(pt, (-dy * b * f) / D, (dx * b * f) / D);
  });
  const top = edges.map((f) => f(-1)),
    bottom = edges.map((f) => f(1));
  c.save();
  c.beginPath();
  for (const [i, q] of top.concat([...bottom].reverse()).entries()) {
    if (i) c.lineTo(q.x, q.y);
    else c.moveTo(q.x, q.y);
  }
  c.closePath();
  const first = points[0],
    last = points[3];
  c.fillStyle = stops(
    c.createLinearGradient(first.x, first.y, last.x, last.y),
    reverse
      ? [
          [0, '#502137'],
          [0.29, '#ba5874'],
          [0.63, '#f7abb2'],
          [0.87, '#a63654'],
          [1, '#78253d'],
        ]
      : [
          [0, '#9a515e'],
          [0.17, '#ffdfce'],
          [0.32, '#fffdf4'],
          [0.55, '#f2ccc9'],
          [0.65, '#bf8494'],
          [0.85, '#fff6e5'],
          [1, '#ffe7d4'],
        ]
  );
  c.strokeStyle = '#621d3fbd';
  c.lineWidth = 1.2;
  c.stroke();
  c.fill();
  c.save();
  c.clip();
  for (let i = 1; i < N; i++) {
    const q = edges[i]!,
      r = edges[i - 1]!;
    track(c, [r(-1), q(1)], reverse ? '#ffe1c248' : '#9c526847', 0.51);
  }
  for (const d of [-0.77, -0.36, 0, 0.38, 0.72])
    track(
      c,
      edges.map((f) => f(d)),
      reverse ? '#fff0c63d' : d === 0 ? '#fff7e494' : '#ffe4d975',
      d === 0 ? 1.85 : 0.8
    );
  c.restore();
  track(c, top, reverse ? '#fec987' : '#fff7e3', 1.21);
  track(c, bottom, '#955934', 0.8);
  if (lace) {
    track(
      c,
      edges.map((f) => f(0.63)),
      '#83314598',
      0.83,
      [1.15, 2.03]
    );
    track(
      c,
      edges.map((f) => f(-0.74)),
      '#fffdf1eb',
      0.8,
      [1, 1.5]
    );
  }
  c.restore();
}
// Layered pinions, folded through the same wrist. Long flight feathers lead,
// then the smaller scalloped coverts catch up as the leading edge turns.
function feather(
  c: C,
  root: Point,
  tip: Point,
  bow: number,
  w: number,
  tint: number,
  shine: number
) {
  const L = Math.hypot(tip.x - root.x, tip.y - root.y),
    theta = Math.atan2(tip.y - root.y, tip.x - root.x);
  c.save();
  c.translate(root.x, root.y);
  c.rotate(theta);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(0.2 * L, -bow - 0.64 * w, 0.79 * L, -bow - w * 0.32, L, 0);
  c.bezierCurveTo(
    L * 0.93,
    -bow * 0.07 + w * 0.22,
    L * 0.86,
    w * 0.36 - bow * 0.29,
    L * 0.8,
    w * 0.38 - bow * 0.36
  );
  c.quadraticCurveTo(0.79 * L, w * 0.31 - bow * 0.36, 0.75 * L, w * 0.27 - bow * 0.39);
  c.bezierCurveTo(0.79 * L, w * 0.49 - bow * 0.38, L * 0.34, w - 0.91 * bow, 0, 0);
  c.closePath();
  c.fillStyle = stops(c.createLinearGradient(0.18 * L, w * 0.9, L, -w), [
    [0, tint > 0.5 ? '#bc7b8b' : '#82516f'],
    [0.29, tint > 0.5 ? '#ffdfcb' : '#e2a4ac'],
    [0.63, '#fff5e7'],
    [0.83, '#fffdf3'],
    [1, '#ffbda0'],
  ]);
  c.lineWidth = 1.16;
  c.strokeStyle = '#6f354fb5';
  c.stroke();
  c.fill();
  c.save();
  c.clip();
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(0.4 * L, -bow, 0.75 * L, -bow * 0.68, L, 0);
  c.lineTo(L, 2 * w);
  c.lineTo(0, 2 * w);
  c.closePath();
  c.fillStyle = '#b4668729';
  c.fill();
  c.beginPath();
  c.moveTo(L * 0.17, -bow * 0.42);
  c.quadraticCurveTo(L * 0.62, -bow * 1.18, L * 0.96, -0.35);
  c.strokeStyle = '#fffdf2d6';
  c.lineWidth = 0.8 + shine * 0.4;
  c.stroke();
  for (let k = 2; k < 10; k++) {
    const u = k / 11;
    c.beginPath();
    c.moveTo(L * u, -Math.sin(u * 3.14) * bow * 0.69);
    c.quadraticCurveTo(L * (u + 0.13), -bow * 0.57, L * (u + 0.24), w * 0.69);
    c.strokeStyle = k % 3 ? '#fef8df83' : '#ad57651c';
    c.lineWidth = 0.47;
    c.stroke();
  }
  c.restore();
  c.restore();
}
function side(c: C, t: number, keep: boolean, dir: number, open: number, light: number) {
  c.save();
  c.translate(dir * 52, -3);
  c.scale(dir, 1);
  const breath = Math.sin((t - 0.067 + dir * 0.018) * tau * 1.17);
  const flight = keep ? Math.sin((t + dir * 0.017) * tau * 1.34 - 0.5) : 0.18 * breath;
  const fan = clamp(open * (0.95 + 0.05 * breath));
  const yaw = 0.23 * (1 - fan) - 0.15 * flight;
  const tailPhase = t * tau + dir * 0.17;
  const reach = (keep ? 0.98 : 1) * (0.22 + 0.78 * fan);
  const heart = light * 0.75 + 0.25 * pulse(t, 0.6, 0.075);
  glow(c, 24, -6, 95, 85, '#ffb662', 0.23 * open);
  c.save();
  c.scale(reach, 1);
  const tail = 13 * breath + 7 * flight;
  // One broad folded gauze band and its wine-red lining respond to takeoff.
  if (!keep) {
    const lift = 8 * Math.sin(tailPhase - 0.91);
    ribbon(
      c,
      [p(1, 2), p(30, 5), p(2 + tail * 0.53, 45), p(30 + tail * 0.74, 58 - lift * 0.61)],
      12,
      2.77,
      true
    );
    ribbon(
      c,
      [p(0, 1), p(47, -5), p(19 + tail * 0.84, 57), p(77 + tail * 0.54, 30 + lift)],
      18,
      3.69,
      false,
      true
    );
  }
  c.save();
  c.rotate(yaw);
  if (keep) {
    for (let j = 5; j >= 0; j--) {
      const u = j / 5;
      const phase = t * tau * 1.4 - u * 0.45;
      const spread = (u - 0.24) * (0.74 + 0.28 * open);
      const tip = p(94 - u * 41 + Math.sin(phase) * 3, -52 + 89 * spread - 24 * Math.sin(phase));
      feather(c, p(0, 3), tip, 12 - 8 * u, 21 - u * 2, u, light);
    }
    for (let j = 0; j < 3; j++)
      feather(
        c,
        p(1, 1),
        p(52 - j * 8, -34 + j * 15 - 7 * flight),
        9 - j,
        13,
        0.36 + j * 0.22,
        light
      );
  } else {
    // The discard is dressed in gauze. The thread later opens into feathers
    // only on the one confirmed card that comes back to the hand.
    const bend = 5 * breath;
    const h = p(66 + 4 * Math.sin(tailPhase), -32 - bend);
    // The knot has an open loop between the folded inner lining and
    // the large gauze face. Its upper edge and its return do not move as a unit.
    ribbon(c, [p(3, 3), p(42, 24 - bend), p(79, 11 - 2 * bend), h], 18.9, 0.14, true, true);
    ribbon(c, [p(3, -2), p(21, -17 - bend), p(65, 13 - bend), h], 14, 0.18, false, true);
    ribbon(c, [p(0, 1), p(22, -33 - bend), p(48, -55 - 1.44 * bend), h], 22, 0, false, true);
    ribbon(
      c,
      [h, p(74, -19 - 1.27 * bend), p(61, -7 - bend), p(37, -7 - bend * 0.6)],
      14,
      0,
      false,
      true
    );
    ribbon(
      c,
      [p(0, 1), p(16, -12), p(28, -10 - bend * 0.78), p(52, -6 - bend * 1.2)],
      16,
      0,
      false,
      true
    );
    glow(c, 27, -18, 42, 22, '#fff3d4', 0.21 + light * 0.35, -0.48);
    spark(c, 47, -35 - bend, 3 + 3.2 * light, '#fed281', 0.51 + light, 0.19);
  }
  // Gilt chain draped below the lowest fold with two tiny anchor pearls.
  const edge = curve.bind(null, p(3, 8), p(13, 24), p(36, keep ? 32 : 45), p(48, 1 - flight * 4));
  const chain = Array.from({ length: 27 }, (_, i) => edge(i / 26));
  track(c, chain, '#65203ea0', 1.9);
  track(c, chain, gold(c, 1, 7, 37, 25), 1.37);
  for (const [j, q] of chain.entries()) {
    if (j % 3) continue;
    c.beginPath();
    c.arc(q.x, q.y, j === 15 ? 2.68 : 1.07, 0, tau);
    c.fillStyle = '#fff4d1';
    c.fill();
  }
  c.restore();
  c.restore();
  pin(c, heart, keep);
  c.restore();
}
export function wings(c: C, t: number, keep: boolean) {
  c.save();
  c.translate(180, 154);
  const open = fade(0.008, keep ? 0.228 : 0.255, t) * (1 - fade(keep ? 0.66 : 0.79, 0.968, t));
  if (open < 0.001) {
    c.restore();
    return;
  }
  c.globalAlpha = fade(0.008, 0.107, t) * (1 - fade(0.825, 0.972, t));
  const lead = keep ? 0.21 : 0.264;
  const light = pulse(t, lead, 0.091) + pulse(t, keep ? 0.67 : 0.783, 0.085) * 0.68;
  // True opening around the physical face, no duplicate card or tint over art.
  c.save();
  c.beginPath();
  c.rect(-179, -154, 358, 308);
  c.roundRect(-49, -69, 98, 138, 5);
  c.clip('evenodd');
  for (const d of [-1, 1]) glow(c, d * 53, -5, 106, 106, '#ffb674', 0.29 + light * 0.25);
  c.restore();
  c.lineWidth = 3.16;
  c.beginPath();
  c.roundRect(-50.8, -70.73, 101.6, 141.46, 7);
  c.strokeStyle = '#641e35';
  c.stroke();
  c.lineWidth = 2.1;
  c.strokeStyle = gold(c, -28, -64, 87, 133);
  c.stroke();
  c.beginPath();
  c.roundRect(-49.6, -69.42, 99.2, 138.84, 6);
  c.strokeStyle = '#ffe8c6';
  c.lineWidth = 0.91;
  c.stroke();
  for (const dir of [-1, 1]) {
    side(c, t, keep, dir, open, light);
    for (const { x, y, z, i } of flecks) {
      const dx = dir * (58 + 86 * x * open),
        dy = -53 + y * 128 - 44 * t + 4 * dir;
      const a = z * pulse(t, 0.17 + 0.6 * x, 0.17);
      if (i % 4 === 0) spark(c, dx, dy, 3.1 + z * 6.2, '#ffe6ab', a, 0.14);
      else glow(c, dx, dy, 1.8 + 2 * z, 2.4 + 1.3 * z, '#ffe09a', a);
    }
  }
  const shine = fade(lead - 0.09, lead + 0.31, t);
  spark(c, 49, 59 - 120 * shine, 9.72, '#fff190', Math.sin(Math.PI * shine), 0.18);
  c.restore();
}
