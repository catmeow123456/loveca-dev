import {
  clamp,
  curve,
  fade,
  glow,
  mix,
  pulse,
  ribbon,
  seed,
  spark,
  stops,
  type C,
  type Point,
} from '../card-entrance/ren/light';
import { gleam } from '../card-entrance/reprise/optics';

export type Lamp = Point & { size: number; seatOnly?: boolean };
const rose = '#ff4989',
  frost = '#91edff',
  iris = '#bb7bff';
const rand = seed(9022);
const flakes = Array.from({ length: 33 }, (_, i) => ({
  x: rand(),
  y: rand() - 0.5,
  size: rand(),
  phase: rand() * 6.28,
  star: i % 4 === 0,
}));

function snow(c: C, p: Point, r: number, alpha: number, turn: number) {
  if (alpha < 0.01 || r < 1) return;
  c.save();
  c.globalAlpha *= clamp(alpha);
  c.translate(p.x, p.y);
  c.rotate(turn);
  glow(c, 0, 0, 1.68 * r, 1.68 * r, '#5ad1ff', 0.67);
  c.scale(r, r);
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    c.moveTo(0, 0);
    c.lineTo(0, -1);
    c.moveTo(-0.25, -0.79);
    c.lineTo(0, -0.544);
    c.lineTo(0.25, -0.79);
    if (r > 10) {
      c.moveTo(-0.117, -0.903);
      c.lineTo(0, -0.783);
      c.lineTo(0.117, -0.903);
      c.moveTo(0, -0.413);
      c.lineTo(0.168, -0.286);
      c.lineTo(0.36, -0.205);
    }
    c.rotate(Math.PI / 3);
  }
  c.lineWidth = Math.max(0.064, 1.17 / r);
  c.strokeStyle = '#f6ffff';
  c.stroke();
  c.restore();
}

function gem(c: C, p: Point, r: number, a: number, angle: number) {
  if (a < 0.01 || r < 1) return;
  c.save();
  c.translate(p.x, p.y);
  c.globalAlpha *= clamp(a);
  c.rotate(angle);
  glow(c, 0, 0, 2.06 * r, 2.06 * r, iris, 0.92);
  c.scale(r, r);
  c.beginPath();
  c.moveTo(0, 0.89);
  c.bezierCurveTo(-0.42, 0.52, -1, 0.12, -1, -0.343);
  c.bezierCurveTo(-1, -0.966, -0.29, -1.119, 0, -0.604);
  c.bezierCurveTo(0.29, -1.119, 1, -0.966, 1, -0.343);
  c.bezierCurveTo(1, 0.12, 0.42, 0.52, 0, 0.89);
  c.closePath();
  c.fillStyle = stops(c.createLinearGradient(-0.29, -0.92, 0.33, 0.94), [
    [0, '#f8dbff'],
    [0.24, '#c35bec'],
    [0.53, '#7d229e'],
    [0.84, '#a33fd7'],
    [1, '#ffbefa'],
  ]);
  c.fill();
  c.lineWidth = 0.088;
  c.strokeStyle = '#fff9ff';
  c.stroke();
  c.clip();
  c.fillStyle = '#ecbaff6f';
  c.beginPath();
  c.moveTo(-1, -0.32);
  c.lineTo(-0.633, -0.153);
  c.lineTo(0, 0.89);
  c.lineTo(0.561, -0.143);
  c.lineTo(1, -0.354);
  c.lineTo(0, 1.16);
  c.lineTo(-1.16, 0);
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.ellipse(-0.58, -0.566, 0.18, 0.071, -0.527, 0, Math.PI * 2);
  c.fill();
  spark(c, 0, 0.014, 0.43, '#ffffff', 0.92);
  c.restore();
}

function light(
  c: C,
  path: (k: number) => Point,
  from: number,
  to: number,
  s: number,
  hue: string,
  a: number
) {
  if (to <= from || a < 0.004) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  ribbon(c, path, from, to, 0.105 * s, [hue + '00', hue + '57', hue + 'a0'], a);
  ribbon(c, path, from, to, 0.035 * s, [hue + '36', hue, hue + 'df'], a);
  ribbon(c, path, from, to, 0.009 * s, [hue + '73', '#fff6fa', '#ffffff'], a);
  c.restore();
}

function outgoing(c: C, t: number, source: Lamp, opponent: Lamp, winter: boolean) {
  const s = source.size;
  const dx = opponent.x - source.x,
    dy = opponent.y - source.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  // Stop outside the still-upright card. In the ordinary branch the real
  // card is already turning, so follow its centre and let the light go out.
  const end = opponent.seatOnly
    ? 1
    : 1 - Math.min(0.436, (opponent.size * (winter ? 1.087 : 0.064)) / distance);
  const at = (k: number, offset: number) => ({
    x: source.x + dx * k + (dy / distance) * offset,
    y: source.y + dy * k - (dx / distance) * offset,
  });
  const start = at(Math.min(end * 0.44, (s * 0.514) / distance), 0);
  const stop = at(end, 0);
  if (t > 727) return stop;
  const middle = at(end * 0.67, s * 0.175),
    shoulder = at(end * 0.23, -s * 0.207);
  const path = (k: number) => curve(start, shoulder, middle, stop, k);
  const head = fade(0, winter ? 197 : 114, t);
  const tail = fade(winter ? 229 : 149, winter ? 422 : 392, t);
  const atTip = path(head);
  const shine = fade(0, 41, t) * (1 - fade(winter ? 198 : 183, winter ? 332 : 496, t));
  glow(c, start.x, start.y, s * 1.13, s * 0.88, rose, pulse(t, 85, 89) * 0.58);
  light(c, path, tail, head, s, rose, shine);
  glow(c, atTip.x, atTip.y, s * 0.55, s * 0.59, rose, 0.873 * shine);
  gleam(c, atTip, 0.185 * s, '#ffa19d', shine, -0.083);
  if (!winter && !opponent.seatOnly) {
    const f = fade(90, 189, t) * (1 - fade(192, 560, t));
    const arc = fade(98, 517, t);
    for (const side of [-1, 1]) {
      const angle = arc * 1.53 - 0.582 + (side < 0 ? Math.PI : 0);
      const x = stop.x + 0.587 * s * Math.cos(angle),
        y = stop.y + 0.41 * s * Math.sin(angle);
      glow(c, x, y, s * 0.462, s * 0.149, rose, 0.81 * f, angle + 1.57);
      spark(c, x, y, s * 0.122, '#ffd5b0', f, angle);
    }
  } else if (winter) {
    const ice = fade(168, 312, t) * (1 - fade(459, 724, t));
    glow(c, stop.x, stop.y, s * 0.68, s * 0.56, '#7894ff', 0.64 * ice);
    snow(c, stop, s * (0.118 + 0.161 * ice), ice, 0.00076 * t);
  }
  return stop;
}

function answer(c: C, t: number, s: number, stopsAt: Point[], live: Lamp, up: number) {
  // One gust touches the nearer crystal on its way to the far one.
  const middle = stopsAt.reduce((far, v) =>
    Math.abs(v.x - live.x) > Math.abs(far.x - live.x) ? v : far
  );
  const reach = Math.hypot(middle.x - live.x, middle.y - live.y);
  const glowAt = fade(185, 369, t) * (1 - fade(528, 893, t));
  const path = (k: number) =>
    curve(
      live,
      { x: mix(live.x, middle.x, 0.18), y: live.y + up * 1.43 * s },
      { x: mix(live.x, middle.x, 0.743), y: middle.y - up * 0.152 * s },
      middle,
      k
    );
  const angle = Math.atan2(middle.y - live.y, middle.x - live.x);
  const core = path(0.48);
  glow(c, core.x, core.y, reach * 0.843, s * 1.112, '#16285e', 0.647 * glowAt, angle);
  glow(c, core.x, core.y, reach * 0.595, s * 0.579, '#3e98f6', 0.414 * glowAt, angle);
  glow(c, live.x, live.y, live.size * 1.582, live.size * 1.295, '#5e83ff', 0.756 * glowAt);
  glow(c, live.x, live.y, live.size * 1.151, live.size * 0.326, frost, 0.91 * glowAt);
  gleam(c, live, live.size * 0.259, frost, glowAt, 0, 1.4);
  snow(c, live, live.size * (0.24 + 0.174 * glowAt), glowAt, 0.00081 * t);
  const head = fade(223, 569, t);
  const tail = fade(376, 758, t);
  light(c, path, tail, head, s * 0.72, frost, 0.816 * glowAt);
  for (const sign of [-1, 1]) {
    const edge = (k: number) => {
      const at = path(k);
      const drift =
        sign * Math.sin(Math.PI * k) * s * (0.16 + 0.19 * Math.cos(5.3 * k + t * 0.006));
      return { x: at.x - drift * Math.sin(angle), y: at.y + drift * Math.cos(angle) };
    };
    light(c, edge, tail, head, s * 0.248, frost, 0.622 * glowAt);
  }
  const tip = path(head);
  glow(c, tip.x, tip.y, s * 0.63, s * 0.38, '#b4f4ff', 0.637 * glowAt, angle);
  spark(c, tip.x, tip.y, s * 0.118, '#c5ffff', glowAt, angle);
  for (const a of flakes) {
    const k = (t - 178 - 306 * a.x) / 480;
    if (k < 0 || k > 1) continue;
    const pos = path(k);
    const env = Math.sin(Math.PI * k);
    const x = pos.x + env * s * (a.y * 1.17 + 0.18 * Math.sin(a.phase + k * 4.9));
    const y = pos.y + env * s * 0.74 * Math.cos(a.phase + k * 2.1);
    if (a.star) snow(c, { x, y }, s * (0.055 + 0.083 * a.size), env, a.phase + k);
    else
      glow(
        c,
        x,
        y,
        s * (0.015 + 0.049 * a.size),
        s * (0.015 + 0.049 * a.size),
        '#ebffff',
        0.89 * env
      );
  }
}
function returnLight(c: C, t: number, source: Lamp, stopsAt: Point[], live?: Lamp) {
  const s = source.size;
  const up = Math.sign(stopsAt[0].y - source.y) || -1;
  if (live) answer(c, t, s, stopsAt, live, up);
  // Two facets per grant, irrespective of the number of opponents.
  for (const side of [-1, 1]) {
    const from = stopsAt[side === 1 ? stopsAt.length - 1 : 0];
    const k = fade(516, 893, t);
    const settle = fade(920, 1157, t);
    const anchor = {
      x: source.x + side * s * (0.234 - 0.176 * settle),
      y: source.y + up * s * (source.seatOnly ? 0.027 - 0.216 * settle : 0.528 - 0.497 * settle),
    };
    const arc = (f: number) =>
      curve(
        from,
        { x: from.x + side * 0.678 * s, y: from.y + up * s * 0.186 },
        { x: anchor.x + side * 0.604 * s, y: anchor.y + up * s * 0.793 },
        anchor,
        f
      );
    const a = fade(468, 620, t) * (1 - fade(999, 1187, t));
    const pos = arc(k);
    const bloom = fade(653, 858, t);
    light(c, arc, fade(607, 1008, t), k, s, frost, 0.785 * a * (1 - bloom));
    light(c, arc, fade(607, 1008, t), k, s, iris, 0.803 * a * bloom);
    glow(c, pos.x, pos.y, s * 0.437, s * 0.47, iris, 0.72 * a);
    snow(c, pos, s * 0.185, a * (1 - bloom), 1.6 * k);
    gem(
      c,
      pos,
      s * (0.128 + 0.067 * bloom) * (1 - 0.62 * settle),
      a * bloom,
      side * (0.337 - 0.264 * k)
    );
  }
  const impact = fade(1034, 1141, t) * (1 - fade(1141, 1456, t));
  glow(c, source.x, source.y, s * 1.17, s * 1.34, '#ae52ff', 0.737 * impact);
  gleam(c, source, s * 0.221, '#efbeff', 0.93 * impact);
  if (impact < 0.01) return;
  for (const a of flakes.slice(0, 11)) {
    const r = s * (0.246 + fade(1085, 1486, t) * (0.278 + 0.323 * a.x));
    spark(
      c,
      source.x + r * Math.cos(a.phase),
      source.y + 1.154 * r * Math.sin(a.phase),
      s * (0.026 + 0.069 * a.size),
      frost,
      impact,
      a.phase
    );
  }
}

export function draw(
  c: C,
  t: number,
  source: Lamp,
  opponents: Lamp[],
  live: Lamp | undefined,
  winter: boolean
) {
  const tips = opponents
    .map((other) => outgoing(c, t, source, other, winter))
    .sort((a, b) => a.x - b.x);
  if (winter && t > 167) returnLight(c, t, source, tips, live);
}
