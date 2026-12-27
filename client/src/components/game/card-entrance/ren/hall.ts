import { wing } from './wing';
import { glow, seed, stops, spark, scaleCanvas, type C } from './light';

// A single curved conservatory window. Lines follow the same vanishing curve,
// points of light on the terrace each have a softer streak on the dark floor.
export function paintGlass(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  art: number,
  sy: number,
  material: HTMLCanvasElement
) {
  const c = scaleCanvas(canvas, w, h, 1.25);
  const rand = seed(84);
  const unit = art / 900;
  const narrow = w < h * 0.9;
  const span = Math.min(w * 0.64, art * 0.93);
  const horizon = Math.min(0.66 * h, sy + 0.58 * art);
  const width = Math.max(w, 2 * span);
  c.save();
  c.translate(w * 0.5, horizon);
  c.scale(unit, unit);
  const R = span / unit,
    W = width / unit,
    top = horizon / unit,
    bottom = (h - horizon) / unit;
  const sky = stops(c.createLinearGradient(0, -Math.max(630, top), 0, 98), [
    [0, '#080d27'],
    [0.29, '#132458'],
    [0.56, '#3958a3'],
    [0.74, '#9688cc'],
    [0.86, '#ffbda7'],
    [0.94, '#6a5586'],
    [1, '#111030'],
  ]);
  c.fillStyle = sky;
  c.fillRect(-W, -top, W * 2, top + bottom);
  glow(c, 175, -268, 680, 485, '#6bacff', 0.64, -0.38);
  glow(c, -225, -134, 450, 132, '#ffe3c9', 0.8, -0.12);
  // Irregular high, thin clouds at dusk.
  for (let i = 0; i < 59; i++) {
    const x = (rand() * 2 - 1) * R,
      y = -330 + 0.12 * x + rand() * 300;
    glow(
      c,
      x,
      y,
      65 + rand() * 320,
      3 + rand() * 23,
      i % 3 ? '#6446af' : '#ffe8e1',
      0.035 + 0.2 * rand(),
      -0.12
    );
  }
  for (let i = 0; i < 152; i++) {
    const x = (rand() * 2 - 1) * R,
      y = -top + rand() * (top - 85);
    const size = rand() ** 3 * 2 + 0.48;
    c.fillStyle = 'rgba(248,244,255,' + (0.19 + 0.63 * rand()) + ')';
    c.beginPath();
    c.arc(x, y, size * 0.66, 0, Math.PI * 2);
    c.fill();
    if (size > 1.82) glow(c, x, y, size * 4, size * 4, '#d9e6ff', 0.33);
  }
  // Beyond the glass, distant silhouettes, then a row of small warm houselights.
  for (let layer = 0; layer < 2; layer++) {
    let cursor = -R * 1.24;
    while (cursor < R * 1.24) {
      const size = 6 + rand() * 33,
        max = layer ? 36 : 69,
        roof = -(12 + rand() ** 2 * max);
      c.fillStyle = layer ? '#101939dc' : '#40345578';
      c.fillRect(cursor, roof, size, 40 - roof);
      if (layer && rand() > 0.44) c.fillRect(cursor + size * 0.2, roof - 7, size * 0.34, 11);
      cursor += size;
    }
  }
  c.fillStyle = stops(c.createLinearGradient(0, -25, 0, bottom), [
    [0, '#151733'],
    [0.12, '#262344'],
    [0.65, '#171736'],
    [1, '#080f22'],
  ]);
  c.fillRect(-W, -20, 2 * W, bottom + 21);
  for (let n = 0; n < 90; n++) {
    const x = (rand() - 0.5) * R * 2,
      y = -29 - 52 * rand() ** 2,
      a = 0.32 + 0.61 * rand();
    const color = ['#ffcb93', '#d5ddff', '#f6a6a0', '#8fbfff', '#ffdfb3'][n % 5];
    const r = 1 + rand() ** 3 * 4;
    glow(c, x, y, r * 4, r * 4, color, a * 0.8);
    glow(c, x, y, r, r, '#fffde9', a);
    glow(c, x * 0.99, 24, r * 1.7, 42 + 72 * rand(), color, a * 0.4, -0.018);
  }
  // Bell-shaped panes in deep blue and a fine brass edge. The slender muntins
  // are part of one broad arch, never a radial burst around the character.
  const bend = (x: number) => 0.00032 * x * x;
  const glassRadius = narrow ? 255 : Math.min(507, R * 0.86);
  const crown = -536;
  function arc(y: number, amount: number, thick: number, col: string) {
    c.beginPath();
    for (let i = 0; i <= 88; i++) {
      const x = R * 1.16 * (i / 44 - 1);
      c.lineTo(x, y + bend(x) * amount);
    }
    c.lineWidth = thick;
    c.strokeStyle = col;
    c.stroke();
  }
  function jamb(x: number, b: number) {
    const cap = -top - 5;
    const z = 0.028 * x;
    c.save();
    c.transform(1, 0, z / -cap, 1, x, 0);
    const high = stops(c.createLinearGradient(-b, 0, b, 0), [
      [0, '#151738'],
      [0.25, '#30426d'],
      [0.46, '#101a44'],
      [0.83, '#191b3c'],
      [1, '#6d628a'],
    ]);
    c.fillStyle = high;
    c.fillRect(-b, cap, 2 * b, -cap + 5);
    c.fillStyle = x > 0 ? '#ffddaa95' : '#cdf3ffac';
    c.fillRect(x > 0 ? -b : b - 1, cap, 1.15, -cap);
    c.fillStyle = '#060c2390';
    c.fillRect(-b, 0, 2 * b, 233);
    c.restore();
  }
  for (const side of [-1, 1]) {
    const a = side * glassRadius;
    for (const [pos, sz] of [
      [0.48, 3.5],
      [0.75, 2.7],
      [1, 12],
      [1.048, 2],
      [1.28, 21],
    ]) {
      jamb(a * pos, sz);
    }
  }
  arc(crown + 102, 1.36, 10, '#122044');
  arc(crown + 109, 1.36, 1.6, '#baa899ab');
  arc(crown + 118, 1.36, 1.1, '#f9d6a659');
  arc(-132, 0.38, 4.5, '#28264d');
  arc(-135, 0.38, 1.3, '#ffe6bdba');
  arc(0, 0.26, 15, '#111429');
  arc(-10, 0.26, 2, '#eadaca91');
  arc(14, 0.26, 1.5, '#788fc955');
  // Segmented highlights near the foot of the glass follow the reflections.
  for (const side of [-1, 1]) {
    for (let n = 0; n < 12; n++) {
      const x = side * (86 + n * (glassRadius / 10) + rand() * 5);
      glow(c, x, 1 + bend(x) * 0.26, 2.6, 27, '#f8bd84', 0.52);
      glow(c, x, -5 + bend(x) * 0.26, 12, 8, '#ffb987', 0.38);
    }
  }
  const shade = stops(c.createLinearGradient(-R, 0, R, 0), [
    [0, '#060e24fa'],
    [0.17, '#080d28d9'],
    [0.39, '#0a123011'],
    [0.62, '#080f3400'],
    [0.84, '#050b1ec8'],
    [1, '#080b23fa'],
  ]);
  c.fillStyle = shade;
  c.fillRect(-W, -top, W * 2, top + bottom + 2);
  // Through-glass shafts from one high, warm key light above the right wing.
  c.globalCompositeOperation = 'screen';
  const keyX = narrow ? 190 : 325;
  for (const [x, size, a] of [
    [-626, 207, 12],
    [-440, 51, 18],
    [-387, 185, 38],
    [-116, 78, 32],
    [35, 240, 32],
    [274, 31, 16],
    [316, 93, 13],
  ]) {
    const dx = keyX + 0.36 * x;
    const beam = stops(c.createLinearGradient(0, -top, 0, 115), [
      [0, '#ffe2be' + (a + 28).toString(16)],
      [0.62, '#cee1ff' + a.toString(16).padStart(2, '0')],
      [1, '#f0e4ff00'],
    ]);
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(dx, -top);
    c.lineTo(dx + size * 0.5, -top);
    c.lineTo(x + size, 125);
    c.lineTo(x, 125);
    c.fill();
  }
  glow(c, keyX, -top + 28, 298, 222, '#ffc18c', 0.65);
  glow(c, keyX - 84, -top + 54, 317, 87, '#fff2c6', 0.35, -0.77);
  glow(c, 0, -280, 400, 421, '#7d7bff', 0.22);
  // Depth of field: only the centre pane is clear.
  for (let n = 0; n < 34; n++) {
    const s = n % 2 ? 1 : -1;
    const x = s * (0.37 + 0.58 * rand()) * R,
      y = -top + rand() * (top + bottom);
    const r = 2 + rand() ** 2 * 16;
    const col = ['#f4b76b', '#8698f8', '#e0c5fb'][n % 3];
    glow(c, x, y, r * 1.25, r * 1.25, col, 0.24);
    c.strokeStyle = col + '32';
    c.lineWidth = Math.max(1, r * 0.13);
    c.beginPath();
    c.arc(x, y, r * 0.76, 0, Math.PI * 2);
    c.stroke();
  }
  for (const [dx, y, z] of [
    [-0.58, -354, 7],
    [-0.43, -280, 4],
    [0.6, -195, 6],
    [0.76, -133, 4],
  ])
    spark(c, dx * R, y, z, '#e3edff', 0.75, 0.18);
  c.restore();
  wing(c, w * 0.5 - art * 0.393, sy + art * 0.363, unit, material, 920, 0.62, -1);
  // Keep the live table visible beyond the central bank of windows.
  c.save();
  c.globalCompositeOperation = 'destination-in';
  c.translate(w / 2, sy + art * 0.39);
  c.scale(span, art * 0.76);
  const fade = stops(c.createRadialGradient(0, 0, 0, 0, 0, 1), [
    [0, '#ffffff'],
    [0.32, '#ffffff'],
    [0.56, '#fffffff5'],
    [0.77, '#ffffff89'],
    [1, '#ffffff00'],
  ]);
  c.fillStyle = fade;
  c.fillRect(-4, -4, 8, 8);
  c.restore();
}

export function embers(
  c: C,
  w: number,
  h: number,
  span: number,
  y: number,
  t: number,
  energy: number
) {
  const local = seed(629);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 65; i++) {
    const u = t / 1000,
      lane = i % 2 ? -1 : 1;
    const depth = local();
    const x = w / 2 + lane * span * (0.29 + local() * 0.91) + u * (16 + depth * 24);
    const z = y + (0.5 - local()) * h * 0.89 - u * (9 + depth * 24);
    const r = 1 + depth ** 3 * 10;
    const a = energy * (0.46 + 0.42 * Math.sin(2 * u + local() * 6.28));
    const tint = ['#ffd39a', '#ffd5bf', '#a6caff', '#c9b9ff'][i % 4];
    if (i % 8 === 1) spark(c, x, z, r * 0.91 + 1.5, tint, 0.82 * a, 0.07 + u * 0.13);
    else glow(c, x, z, r, r, tint, 0.62 * a);
  }
  c.restore();
}
