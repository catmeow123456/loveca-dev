import {
  type C,
  type Point,
  fade,
  beam,
  clamp,
  flare,
  glow,
  seed,
  pulse,
  mix,
  spark,
  stops,
} from './light';
import { camera, type Studio, type Illumination } from './arena';
import { collect } from './stage';
import { pos, type Pose } from './portrait';

// On the windward side of the tableau each leafy shoot bows as a unit.
// Individual blades follow by a few degrees. Near ones are out of focus.
function leaf(
  c: C,
  x: number,
  y: number,
  sz: number,
  theta: number,
  roll: number,
  light: number,
  alpha: number
) {
  if (alpha < 0.02) return;
  c.save();
  c.translate(x, y);
  c.rotate(theta);
  c.scale(sz, sz * roll);
  c.globalAlpha *= clamp(alpha);
  const tip = light > 0.68 ? '#fcff92' : light > 0.34 ? '#beef60' : '#5bac48';
  const base = light > 0.68 ? '#94c83f' : light > 0.34 ? '#4db561' : '#137460';
  c.fillStyle = stops(c.createLinearGradient(-1, 0, 1, 0), [
    [0, base],
    [0.56, light > 0.602 ? '#c6f061' : '#65c347'],
    [1, tip],
  ]);
  c.beginPath();
  c.moveTo(-1, 0.08);
  c.bezierCurveTo(-0.67, -0.452, 0.05, -0.57, 1, -0.14);
  c.bezierCurveTo(0.07, 0.39, -0.37, 0.647, -1, 0.08);
  c.closePath();
  c.fill();
  c.fillStyle = '#fff98881';
  c.beginPath();
  c.moveTo(-0.91, 0.074);
  c.quadraticCurveTo(-0.09, -0.14, 1, -0.14);
  c.quadraticCurveTo(-0.18, -0.07, -0.91, 0.074);
  c.fill();
  c.restore();
}

function bokeh(c: C, point: Point, r: number, a: number, tint: string) {
  if (r < 0.5 || a < 0.003) return;
  c.save();
  c.translate(point.x, point.y);
  c.globalAlpha *= clamp(a);
  c.fillStyle = stops(c.createRadialGradient(0, 0, 0, 0, 0, r), [
    [0, tint + '93'],
    [0.65, tint + '7d'],
    [0.84, tint + 'a6'],
    [1, tint + '00'],
  ]);
  c.fillRect(-r, -r, r * 2, r * 2);
  c.restore();
}

export function showGarden(
  c: C,
  fore: C,
  s: Studio,
  k: Pose,
  t: number,
  scenery: HTMLCanvasElement
): Illumination {
  const { w, h, ah } = s;
  const point = camera(s, scenery, t);
  const sun = point(w > h ? 0.856 : 0.822, 0.125);
  const life = fade(0, 316, t) * (1 - fade(collect - 31, collect + 242, t));
  const light = 0.77 + 0.23 * Math.cos((t - 356) * 0.0068);
  const season = fade(47, 1354, t),
    gust = fade(164, 1028, t);
  const rng = seed(2375);
  c.save();
  c.globalCompositeOperation = 'screen';
  glow(c, sun.x, sun.y, 0.424 * ah, 0.39 * ah, '#ffe599', 0.89 * life * light);
  glow(c, sun.x, sun.y, 0.158 * ah, 0.119 * ah, '#fffbdd', 0.857 * life);
  for (let i = 0; i < 5; i++) {
    const slope = 0.2 + i * 0.173 + 0.069 * Math.sin(t * 0.0019 + 0.49 * i);
    beam(
      c,
      sun,
      { x: sun.x - slope * ah, y: sun.y + ah },
      ah * 0.009,
      ah * (0.055 + 0.11 * rng()),
      '#ffed9a',
      life * (0.28 + 0.3 * light)
    );
  }
  for (let i = 0; i < 105; i++) {
    const u = 0.558 + rng() * 0.364,
      v = 0.651 + rng() * 0.061,
      ph = rng() * 6.283,
      sz = rng();
    const p = point(u, v);
    const l = pulse(Math.sin(t * 0.0038 + ph), 0, 0.24) * life;
    if (l < 0.038) continue;
    glow(c, p.x, p.y, ah * (0.002 + 0.005 * sz), ah * 0.0016, '#fffce6', l);
    if (i % 8 === 0) spark(c, p.x, p.y, ah * 0.0068, '#fffce3', l, 0.235);
  }
  c.restore();
  // Fragments detached by one crosswind. Strong parallax at the frame edges.
  const scatter = seed(713);
  for (let i = 0; i < 14; i++) {
    const u = scatter(),
      v = scatter(),
      turn = scatter() * 6.28,
      near = scatter();
    const speed = 0.19 + 0.26 * near;
    const x = (u - 0.5) * w * 1.33 + w * 0.5 + ah * speed * (0.437 - season);
    const y =
      h * (0.09 + v * 0.578) +
      ah * (0.113 * season + (0.017 + 0.035 * near) * Math.sin(turn + gust * 3.533));
    const theta = -0.67 + turn + 0.633 * Math.sin(season * 3.18 + turn);
    const z = Math.cos(turn + gust * 4.15);
    const edge = fade(0.219, 0.37, Math.abs(x - w * 0.5) / ah);
    const r = ah * (0.006 + 0.023 * near ** 3);
    const layer = near > 0.72 ? fore : c;
    leaf(layer, x, y, r, theta, z, 0.25 + near * 0.75, life * (near > 0.62 ? edge : 0.71));
  }
  fore.save();
  fore.globalCompositeOperation = 'screen';
  const soft = seed(86);
  for (let n = 0; n < 46; n++) {
    const u = soft(),
      v = soft(),
      ph = soft() * 6.28,
      depth = soft(),
      side = n % 2 ? 1 : -1;
    const x = w * 0.5 + side * (0.247 * ah + 0.42 * w * u) - 0.072 * ah * depth * gust;
    const y =
      h * (0.125 + v * 0.737) + ah * depth * (Math.cos(ph + t * 0.002) * 0.017 - 0.043 * season);
    const a =
      life *
      (0.17 + 0.38 * depth) *
      (0.18 + 0.82 * pulse(Math.sin(ph + t * 0.0022), 0, 0.56)) *
      fade(0.191, 0.36, Math.abs(x - w * 0.5) / ah);
    const r = ah * (0.003 + 0.054 * depth ** 4);
    bokeh(fore, { x, y }, r, a, n % 3 === 1 ? '#fcfba8' : n % 3 === 2 ? '#ddffcb' : '#fff5be');
  }
  const bud = pos(k, 0.197, 0.279),
    hat = pos(k, 0.719, 0.068);
  const settle = pulse(t, 361, 127),
    touch = pulse(t, 834, 165);
  glow(fore, hat.x, hat.y, 0.169 * ah, 0.067 * ah, '#fff2a3', settle * 0.47, -0.31);
  glow(fore, bud.x, bud.y, 0.108 * ah, 0.088 * ah, '#ffae42', touch * 0.298);
  const end = { x: sun.x - 0.526 * ah, y: sun.y + 0.42 * ah };
  beam(fore, sun, end, 0.014 * ah, 0.123 * ah, '#fff3ba', life * 0.296);
  flare(fore, sun, ah * 0.099, '#fff2b9', life * light * 0.94, -0.284);
  // A lens echo crosses the warm brim and reappears at the bouquet.
  const focus = 0.63 + 0.06 * season;
  bokeh(
    fore,
    { x: mix(bud.x, sun.x, focus), y: mix(bud.y, sun.y, focus) + 0.168 * ah },
    ah * 0.032,
    settle * 0.095,
    '#ffdd7b'
  );
  for (const [i, [x, y]] of [
    [0.155, 0.243],
    [0.261, 0.255],
    [0.199, 0.304],
  ].entries()) {
    const q = pos(k, x, y);
    glow(fore, q.x, q.y, ah * 0.02, ah * 0.021, '#fffed7', 0.634 * pulse(t, 738 + i * 77, 84));
  }
  if (k.flash > 0.003)
    flare(fore, pos(k, 0.57, 0.424), ah * 0.164, '#ffcc6f', 0.61 * k.flash, -0.33);
  fore.restore();
  return {
    source: t > collect ? { x: k.x, y: k.y } : sun,
    intensity:
      0.85 * pulse(t, 147, 139) * (1 - fade(140, 320, t)) + 0.87 * pulse(t, collect + 380, 135),
    hue: '#ffe584',
  };
}
