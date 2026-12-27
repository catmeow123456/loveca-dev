import { fade, mix, pulse, spark, glow, stops, type C } from '../card-entrance/ren/light';

type Pose = { x: number; y: number; width: number; rotation: number };

/** Travel the same arc in either direction, respecting the actual energy orientation. */
export function giftPose(
  from: Pose,
  to: Pose,
  returning: boolean,
  p: number,
  viewportWidth: number
) {
  const energy = returning ? to : from;
  const under = returning ? from : to;
  const dx = under.x - energy.x;
  const dy = under.y - energy.y;
  const vertical = fade(0.24, 0.81, Math.abs(dy) / Math.max(1, Math.hypot(dx, dy)));
  const direction = Math.sign(dx || 1);
  // On a wide board let the farther destination lead, giving paired presents
  // different arcs without inserting an extra wait into either movement.
  const lane = direction * Math.tanh((under.x - viewportWidth / 2) / (under.width * 1.5));
  const r = returning ? 1 - p : p + 0.101 * lane * (1 - vertical) * Math.sin(Math.PI * p);
  const t = fade(0, 1, r);
  const lift = Math.sin(Math.PI * t);
  // On a portrait board separate the bows horizontally before they rise together.
  const stride = mix(t + 0.075 * lift, fade(0, 0.55, r), vertical);
  return {
    x: mix(energy.x, under.x, stride) - under.width * 0.3 * lift,
    y: mix(energy.y, under.y, t) - under.width * (0.149 - 0.22 * lane) * lift * (1 - vertical),
    width: mix(energy.width, under.width, t) * (1 + 0.094 * lift),
    angle:
      mix(energy.rotation, under.rotation, fade(0, 0.59, r)) - direction * (7 - 4 * lane) * lift,
    tilt: direction * 8 * lift,
    // The bead trails acceleration and changes side as the moving card brakes.
    pendulum:
      direction *
      (returning ? -1 : 1) *
      (0.38 * pulse(p, 0.29, 0.126) -
        0.225 * pulse(p, 0.57, 0.095) +
        0.062 * pulse(p, 0.72, 0.061)),
    fold: returning ? 1 - fade(0.47, 0.76, p) : fade(0.043, 0.355, p),
    tie: returning ? 1 - fade(0.39, 0.66, p) : fade(0.186, 0.427, p),
    shine: pulse(p, returning ? 0.389 : 0.521, 0.106),
    contact: pulse(r, mix(0.8, 0.73, vertical), 0.106) * fade(0.02, 0.1, p) * (1 - fade(0.9, 1, p)),
    alpha:
      fade(0.016, 0.139, p) * (1 - fade(returning ? 0.665 : 0.75, returning ? 0.792 : 0.923, p)),
  };
}

type Motion = ReturnType<typeof giftPose>;

function patch(c: C, path: string, fill: string | CanvasGradient, edge?: string) {
  const shape = new Path2D(path);
  c.fillStyle = fill;
  c.fill(shape);
  if (edge) {
    c.lineWidth = 0.8;
    c.strokeStyle = edge;
    c.stroke(shape);
  }
}

/** One fan of crimped translucent paper, with adjacent folds facing opposite ways. */
function pleats(c: C, fold: number, shine: number) {
  c.save();
  c.translate(49, 0);
  c.scale(0.94 - fold * 0.27, 1.16 - fold * 0.28);
  c.rotate(0.18 * (1 - fold));
  const points = [
    [28, -29],
    [31, -18],
    [27, -10],
    [32, -1],
    [29, 7],
    [34, 16],
    [31, 26],
  ];
  const colors = ['#fdd0cdca', '#703f7169', '#f7b8c599', '#ffe7beeb', '#b06e9fa9', '#ffece4ab'];
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i],
      [x2, y2] = points[i + 1];
    const base = (i - 3) * 3.2;
    const g = stops(c.createLinearGradient(1, 0, x1, y1), [
      [0, '#4a233eac'],
      [0.28, '#f0ab82a8'],
      [0.55, colors[i]],
      [0.89, colors[(i + 1) % colors.length]],
      [1, '#ffe6bacc'],
    ]);
    patch(c, `M0 ${base} L${x1} ${y1}L${x2} ${y2}L0 ${base + 3.5}Z`, g, '#ffeed796');
  }
  c.fillStyle = stops(c.createLinearGradient(0, -10, 0, 10), [
    [0, '#422135'],
    [0.23, '#ffb275'],
    [0.48, '#fff0af'],
    [0.61, '#d7764a'],
    [1, '#67372c'],
  ]);
  c.fillRect(2, -10, 5, 20);
  spark(c, 4, -7, 9, '#ffe286', shine, 0.18);
  c.restore();
}

function wrapper(c: C, m: Motion, p: number) {
  const { fold } = m;
  c.save();
  c.beginPath();
  c.roundRect(-50, -70, 100, 140, 6);
  c.clip();
  c.globalAlpha *= fold;
  const tint = stops(c.createLinearGradient(-52, -53, 43, 62), [
    [0, '#ffe9af9c'],
    [0.18, '#f3ad8696'],
    [0.46, '#632558b8'],
    [0.79, '#9845808f'],
    [1, '#ffbb81a6'],
  ]);
  c.fillStyle = tint;
  c.fillRect(-51, -71, 102, 142);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.translate(50 * (1 - fold), 0);
    const sheen = stops(c.createLinearGradient(7, -7, 54, 8), [
      [0, '#e883ad21'],
      [0.27, '#ffddc869'],
      [0.63, '#e7b8dda6'],
      [0.92, '#8632696b'],
      [1, '#ffb966'],
    ]);
    patch(c, 'M50 -70 L17 -43 L3 -34 L49 -4 L16 40 L50 71 Z', sheen, '#ffcda47d');
    patch(c, 'M50 -70 L4 -39 L48 -6 Z', '#fff6df42', '#ffecbc91');
    patch(c, 'M48 4 L14 37 L51 70 Z', '#43114f31', '#ffe69b80');
    patch(c, 'M47 -3 L50 35 L29 30 Z', '#fff7d446');
    c.restore();
  }
  // The sliding reflection is clipped to the foil, leaving the centre see-through.
  const x = mix(-122, 115, p);
  const streak = stops(c.createLinearGradient(x - 28, -17, x + 26, 9), [
    [0, '#fff1d300'],
    [0.45, '#ffe6b27d'],
    [0.53, '#fff9dfca'],
    [0.58, '#ffd7c760'],
    [1, '#fcb29d00'],
  ]);
  c.fillStyle = streak;
  c.fillRect(-51, -71, 102, 142);
  c.lineWidth = 2.6;
  c.strokeStyle = '#ffdd91';
  c.stroke();
  c.restore();
}

function ribbon(c: C, m: Motion) {
  const { tie, shine } = m;
  if (tie < 0.004) return;
  const silk = stops(c.createLinearGradient(0, -9, 0, 9), [
    [0, '#f6b78a'],
    [0.1, '#602f63'],
    [0.33, '#392242'],
    [0.72, '#221229'],
    [0.91, '#673a6c'],
    [1, '#fcce92'],
  ]);
  const loose = 1 - fade(0, 0.76, tie);
  c.save();
  c.translate(50 * loose, 0);
  c.rotate(-0.6 * loose);
  c.fillStyle = silk;
  c.fillRect(0, -9, 52 * (1 - loose), 18);
  c.globalAlpha *= fade(0, 0.47, tie);
  c.scale(0.87 + 0.13 * tie, 0.62 + 0.38 * tie);
  const tail = stops(c.createLinearGradient(0, 0, 23, 21), [
    [0, '#160e1e'],
    [0.57, '#734263'],
    [0.72, '#482048'],
    [1, '#2a1331'],
  ]);
  patch(c, 'M1 4 Q13 11 32 24L21 22L19 34Q6 18 -1 8Z', tail, '#f6b178');
  c.rotate(0.33 * loose);
  const plum = stops(c.createLinearGradient(1, 8, 26, -17), [
    [0, '#40203b'],
    [0.29, '#8a4774'],
    [0.45, '#e08894'],
    [0.58, '#71416c'],
    [0.88, '#381937'],
    [1, '#2c1734'],
  ]);
  patch(c, 'M0 -2 C8 -10 13 -17 27 -22 Q37 -11 32 4 Q23 12 0 4Z', plum, '#ffc189');
  patch(c, 'M2 0 Q23 -9 27 -21 Q35 -12 29 3 Q24 8 2 0Z', '#160f21be');
  patch(c, 'M5 0 Q25 8 30 3 Q19 12 5 2Z', '#faa390be');
  c.fillStyle = '#ffcd97';
  c.fillRect(31, -9, 2, 17);
  glow(c, 21, -15, 14, 4, '#ff9e85', 0.56 * shine, -0.48);
  c.restore();
}

function bell(c: C, m: Motion) {
  const { tie, pendulum, shine } = m;
  const bound = fade(0.55, 0.93, tie);
  if (bound < 0.01) return;
  c.save();
  c.globalAlpha *= bound;
  c.scale(0.84 + 0.16 * bound, 0.84 + 0.16 * bound);
  c.fillStyle = stops(c.createLinearGradient(-6, 0, 6, 0), [
    [0, '#170c21'],
    [0.38, '#b3607f'],
    [0.58, '#8c406e'],
    [1, '#331838'],
  ]);
  c.beginPath();
  c.roundRect(-6, -9, 12, 17, 4);
  c.fill();
  c.rotate(pendulum);
  c.strokeStyle = '#ffe3a2';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 6, 4, 0, Math.PI * 2);
  c.stroke();
  c.translate(0, 18);
  const gold = stops(c.createRadialGradient(-5, -7, 0, 0, 0, 13), [
    [0, '#ffffff'],
    [0.16, '#fff6bc'],
    [0.38, '#ffd264'],
    [0.62, '#d46d1f'],
    [0.78, '#9c3918'],
    [0.91, '#ffc357'],
    [1, '#ffeeb7'],
  ]);
  c.save();
  c.shadowColor = '#2c0819aa';
  c.shadowBlur = 7;
  c.shadowOffsetY = 3;
  c.beginPath();
  c.arc(0, 0, 12.4, 0, Math.PI * 2);
  c.fillStyle = gold;
  c.fill();
  c.restore();
  patch(c, 'M-12 -1 Q0 4 12 -1L12 1 Q0 7 -12 1Z', '#ffdb72', '#a84413');
  c.fillStyle = '#522115';
  c.beginPath();
  c.arc(0, 5, 2.4, 0, Math.PI * 2);
  c.fill();
  c.fillRect(-0.96, 6, 1.92, 6);
  spark(c, -6, -7, 15, '#fff9a1', shine, 0.18);
  c.restore();
}

/** Local paint, fixed resolution. The real energy face and this overlay share one transform. */
export function paintGift(c: C, m: Motion, p: number) {
  c.setTransform(
    c.canvas.width / 200,
    0,
    0,
    c.canvas.height / 210,
    c.canvas.width / 2,
    c.canvas.height / 2
  );
  c.clearRect(-100, -105, 200, 210);
  if (m.alpha <= 0) return;
  c.globalAlpha = m.alpha;
  glow(c, -45, 0, 56, 87, '#ef7b78', 0.49);
  glow(c, 49, 0, 55, 81, '#ffad76', 0.44);
  glow(c, 0, 43, 98, 67, '#ff913a', 0.18 + 0.23 * m.shine);
  wrapper(c, m, p);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    pleats(c, m.fold, m.shine);
    ribbon(c, m);
    c.restore();
  }
  bell(c, m);
}
