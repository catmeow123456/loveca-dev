import {
  clamp,
  dot,
  ease,
  fade,
  glint,
  light,
  mix,
  point,
  pulse,
  rand,
  stroke,
  type Ink,
  type Point,
} from './paint';
import { land, reflect, wash, type Stage } from './stage';

// A single cut with a polished bevel and an uneven table. Each triangle below
// has the same vertices before and after impact, so no substitute sprite pops in.
const outline = [
  [0, -0.525],
  [0.149, -0.734],
  [0.314, -0.835],
  [0.56, -0.866],
  [0.76, -0.807],
  [0.938, -0.65],
  [1, -0.423],
  [0.964, -0.167],
  [0.841, 0.095],
  [0.604, 0.379],
  [0.269, 0.734],
  [0, 0.969],
  [-0.269, 0.734],
  [-0.604, 0.379],
  [-0.841, 0.095],
  [-0.964, -0.167],
  [-1, -0.423],
  [-0.938, -0.65],
  [-0.76, -0.807],
  [-0.56, -0.866],
  [-0.314, -0.835],
  [-0.149, -0.734],
].map(([x, y]) => point(x, y));
const inset = outline.map(({ x, y }, j) =>
  point(x * (0.72 + 0.18 * rand(j + 77)), y * (0.64 + 0.22 * rand(j + 62)) - 0.047)
);
const center = point(0.039, -0.052);
const facets = outline.flatMap((a, j) => {
  const next = (j + 1) % outline.length,
    b = outline[next],
    p = inset[j],
    q = inset[next];
  return [
    [a, b, p],
    [b, p, q],
    [p, q, center],
  ].map(([a, b, d], k) => ({
    a,
    b,
    d,
    k,
    x: (a.x + b.x + d.x) / 3,
    y: (a.y + b.y + d.y) / 3,
  }));
});
const ruby = [
  '#750527',
  '#d30a47',
  '#ff3060',
  '#41051d',
  '#ff87a5',
  '#92053d',
  '#ec0b43',
  '#41021c',
];
const side = [
  '#fa4172',
  '#870120',
  '#ffe1db',
  '#e9184e',
  '#ff8493',
  '#4f0125',
  '#ff003d',
  '#9a1040',
];

function crystal(c: Ink, p: Point, r: number, t: number, i: number) {
  const breakAt = 0.39 + 0.012 * i;
  const grow = ease(t, 0.015, 0.176),
    shatter = ease(t, breakAt, 0.827);
  const size = r * (0.85 + 0.15 * grow);
  const flash = pulse(t, breakAt, 0.061);
  const turn = (1 - grow) * 0.13 + (rand(i + 190) - 0.5) * 0.212;
  const gleam = ease(t, 0.052 + i * 0.023, 0.283 + i * 0.023);
  c.save();
  c.translate(p.x, p.y);
  c.rotate(turn);
  c.scale(size, size);
  const age = clamp((t - breakAt) / 0.49);
  for (const [j, f] of facets.entries()) {
    const k = j + i * 63;
    const b = rand(k + 7);
    const angle = Math.atan2(f.y, f.x) + 0.96 * (b - 0.5);
    const velocity = 1.83 + 3.49 * rand(k + 156);
    const travel = velocity * (1 - (1 - age) ** 2);
    c.save();
    if (age > 0) {
      c.translate(
        f.x + Math.cos(angle) * travel,
        f.y + Math.sin(angle) * travel * 0.83 + 1.39 * age * age
      );
      c.rotate((rand(k + 4) - 0.5) * age * 12);
      const span = (1 - shatter * 0.81) * (0.92 + 0.08 * Math.cos(age * 6));
      c.scale(span * Math.cos(age * (2 + 7 * b)), span);
      c.translate(-f.x, -f.y);
    }
    c.globalAlpha *= 1 - ease(age, 0.28 + b * 0.34, 0.99);
    c.beginPath();
    c.moveTo(f.a.x, f.a.y);
    c.lineTo(f.b.x, f.b.y);
    c.lineTo(f.d.x, f.d.y);
    c.closePath();
    const g = c.createLinearGradient(f.a.x, f.a.y, f.d.x, f.d.y);
    const highlights = pulse(f.x + 0.4 * f.y, mix(-1.1, 1.22, gleam), 0.231);
    const spark = age > 0 && Math.sin(k + age * 24) > 0.67;
    const pick = Math.floor(rand(j + 6) * 8);
    g.addColorStop(0, spark ? '#fff8fa' : f.k === 2 ? ruby[pick] : side[pick]);
    g.addColorStop(0.53, f.k === 2 ? ruby[(pick + 1) % 8] : side[(pick + 3) % 8]);
    g.addColorStop(1, f.k === 2 ? '#57001f' : ruby[(pick + 2) % 8]);
    c.fillStyle = g;
    c.fill();
    stroke(c, g, 0.014);
    stroke(c, '#ffe1e3', 0.009, 0.43 + flash * 0.5);
    c.fillStyle = '#fff4e8';
    c.globalAlpha *= clamp(0.66 * highlights + 0.44 * flash);
    c.fill();
    c.restore();
  }
  if (!age) {
    c.beginPath();
    outline.forEach((p, j) => (j === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)));
    c.closePath();
    stroke(c, '#ff3862', 0.063, 0.82);
    stroke(c, '#ffdcdf', 0.025);
    c.save();
    c.clip();
    const g = c.createLinearGradient(-0.43, -0.93, 0.37, 0.57);
    g.addColorStop(0, '#ffded9ab');
    g.addColorStop(0.24, '#ff465042');
    g.addColorStop(0.252, '#54001164');
    g.addColorStop(0.616, '#59041432');
    g.addColorStop(1, '#ff164880');
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    const x = mix(-1.46, 1.56, gleam);
    c.beginPath();
    c.moveTo(x - 0.64, 1);
    c.lineTo(x + 0.45, -1);
    stroke(c, '#ffedeb', 0.065, 0.65);
    c.restore();
    glint(c, point(-0.61, -0.742), 0.242, '#ffadb5', 0.81, -0.4);
    const cracks = [
      [-0.68, -0.763],
      [-0.25, -0.43],
      [-0.321, -0.29],
      [0.075, -0.18],
      [-0.083, 0.074],
      [0.291, 0.183],
      [0.215, 0.365],
      [0.475, 0.483],
    ];
    for (const [j, [x, y]] of cracks.entries()) {
      const next = cracks[j + 1];
      if (!next) break;
      const a = ease(t, 0.233 + j * 0.015, 0.259 + j * 0.015);
      if (!a) continue;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(mix(x, next[0], a), mix(y, next[1], a));
      if (j === 3 || j === 5) {
        c.moveTo(x, y);
        c.lineTo(x + 0.25 * a, y - 0.185 * a);
        c.lineTo(x + 0.45 * a, y - 0.194 * a);
      }
      stroke(c, '#450114', 0.058);
      stroke(c, '#ff8599', 0.037);
      stroke(c, '#fffbee', 0.017 + 0.028 * flash);
    }
  }
  c.restore();
}

export function glass(s: Stage, t: number, lost: number, scored: boolean) {
  const { w, h, c, u, cue } = s;
  const area = point(w * 0.5, h * (cue.opponent ? 0.596 : 0.344));
  const n = lost > 5 ? 1 : lost;
  const r = Math.min(u * 0.241, (w * 0.419) / (1.18 * n), n === 1 ? 76 : 62);
  const flash = pulse(t, 0.413, 0.062);
  const alpha = fade(t, 0, 0.136, 0.54, 0.92);
  wash(s, '#15051b', 0.76 * alpha);
  light(c, area, w * 0.52, h * 0.41, '#cd0535', (0.33 + flash * 0.37) * alpha);
  reflect(s, area, '#ff2448', 0.86 + flash * 2, '#ff557a', 0.63);
  c.save();
  c.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    const p = point(area.x + (i - (n - 1) / 2) * r * 2.47, area.y + (rand(i + 7) - 0.5) * r * 0.37);
    light(c, p, r * 2.3, r * 2.37, '#ff0e36', 0.33 + 0.44 * flash);
    crystal(c, p, r, t, i);
    light(c, p, 1.82 * r, 0.88 * r, '#ff5b8a', flash * 0.59, -0.23);
  }
  if (lost > 5 && t < 0.41) {
    c.font = 'bold ' + Math.round(r * 0.65) + 'px sans-serif';
    c.fillStyle = '#fff1ef';
    c.textAlign = 'center';
    c.fillText('×' + lost, area.x, area.y + r * 0.18);
  }
  c.globalCompositeOperation = 'lighter';
  if (t > 0.403)
    for (let i = 0; i < 55; i++) {
      const ang = rand(i) * 6.283;
      const d = (0.35 + rand(i + 65)) * u * ease(t, 0.403, 0.88);
      dot(
        c,
        area.x + d * Math.cos(ang),
        area.y + d * Math.sin(ang) * 0.57,
        1.92 * rand(i + 108),
        '#ffd7e0',
        alpha
      );
    }
  c.restore();
  if (scored) land(s, area, t, '#ff3866', 0.655);
}
