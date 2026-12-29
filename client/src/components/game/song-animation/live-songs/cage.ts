import {
  arc,
  beam,
  dot,
  ease,
  fade,
  filament,
  glint,
  light,
  mix,
  point,
  pulse,
  rand,
  shaft,
  sparks,
  stroke,
  tau,
  type Ink,
  type Point,
} from './paint';
import { land, reflect, wash, type Stage } from './stage';

const gold = '#ffda96',
  moon = '#a4fcf2';
function lattice(c: Ink, t: number, front: boolean) {
  const g = c.createLinearGradient(-0.61, 0, 0.61, 0);
  g.addColorStop(0, '#bd7040');
  g.addColorStop(0.28, '#ffe5a5');
  g.addColorStop(0.63, '#fffcda');
  g.addColorStop(0.84, '#f2ac5b');
  g.addColorStop(1, '#804027');
  const gap = ease(t, 0.28, 0.46);
  const pitch = front ? 1 : -1;
  c.save();
  for (let i = -5; i <= 5; i++) {
    const a = (i * Math.PI) / 10 + t * 0.105;
    const x = 0.52 * Math.sin(a);
    const foot = 0.52 + 0.073 * pitch * Math.cos(a);
    const swing = front && Math.abs(i) < 3;
    const y = swing ? -0.13 : foot;
    c.beginPath();
    c.moveTo(0, -0.717);
    c.bezierCurveTo(x * 0.36, -0.676, x, -0.53, x, -0.143);
    c.lineTo(x, y);
    stroke(c, g, 0.0078, 0.82);
    if (swing) {
      const pivot = 0.32;
      const end = pivot + (x - pivot) * Math.cos(gap * 2.32);
      c.beginPath();
      c.moveTo(end, y);
      c.lineTo(end, foot - gap * 0.07 * (0.32 - x));
      stroke(c, g, 0.009, 0.91);
    }
  }
  for (const y of [-0.119, -0.073, 0.515, 0.566]) {
    c.beginPath();
    c.ellipse(0, y, 0.532, 0.072, 0, front ? 0 : Math.PI, front ? Math.PI : tau);
    stroke(c, g, 0.012);
  }
  if (front) {
    const x = 0.32 - 0.638 * Math.cos(gap * 2.32);
    for (const y of [-0.086, 0.572]) {
      c.beginPath();
      c.moveTo(x, y - gap * 0.039);
      c.lineTo(0.33, y - 0.014);
      stroke(c, g, 0.012);
    }
    c.beginPath();
    c.arc(0, -0.79, 0.067, 0, tau);
    stroke(c, g, 0.014);
    dot(c, 0, -0.708, 0.042, gold);
    glint(c, point(x, 0.14), 0.086, gold);
  }
  c.restore();
}

function bird(c: Ink, p: Point, size: number, dir: number, turn: number, t: number) {
  c.save();
  c.translate(p.x, p.y);
  c.rotate(turn);
  c.scale(size * dir, size);
  const beat = Math.sin(t);
  const wing = point(-0.49, -0.31 - 0.65 * beat);
  const facet = (ink: string, ...points: Point[]) => {
    c.beginPath();
    for (const b of points) c.lineTo(b.x, b.y);
    c.closePath();
    c.fillStyle = ink;
    c.fill();
    stroke(c, '#fff9dc', 0.009, 0.87);
  };
  const body = point(0.05, 0.14),
    tail = point(-0.79, 0.157),
    head = point(0.42, -0.18);
  facet('#9ccacc', body, point(-0.02, -0.57 - 0.28 * beat), head);
  facet('#fff8d3', tail, body, head, point(0.67, -0.135), point(0.38, 0.011), point(0.2, 0.187));
  facet('#dc9f60', tail, point(-0.03, 0.024), point(-0.14, 0.208));
  facet('#ffe094', wing, point(-0.18, 0.105), point(0.256, 0.045));
  facet('#fffff4', wing, point(0.09, -0.12), point(0.256, 0.045));
  facet('#edb371', head, point(0.523, -0.13), point(0.335, -0.033));
  c.restore();
}
export function cage(s: Stage, t: number, count: number) {
  const { c, u, w, h, center } = s;
  const open = ease(t, 0.25, 0.47),
    up = ease(t, 0.41, 0.74);
  const k = fade(t, 0, 0.146, 0.472, 0.738);
  const p = point(
    center.x,
    center.y + u * (0.06 + (1 - ease(t, 0.02, 0.215)) * 0.19) - up * h * 0.51
  );
  wash(s, '#041e26', 0.79);
  const key = point(w * 0.67, h * 0.036);
  for (let i = 0; i < 11; i++) {
    const a = point(key.x + rand(i) * u, key.y - h * 0.12),
      b = point(w * rand(i + 8) * 0.62, h);
    shaft(c, a, b, u * (0.12 + 0.35 * rand(i + 15)), moon, 0.25);
    beam(c, a, b, 2, u * 0.06, moon, 0.081);
  }
  light(c, center, u * 1.77, u * 1.27, '#00b7a4', 0.39);
  light(c, p, u * 0.81, u * 0.8, '#ffbc5e', k * 0.36);
  reflect(s, center, moon, 1.3, gold);
  const draw = (front: boolean) => {
    c.save();
    c.globalAlpha = k * (front ? 1 : 0.37);
    c.translate(p.x, p.y);
    c.scale(u, u);
    if (front) {
      c.beginPath();
      c.moveTo(0, -0.86);
      c.lineTo(0, -h / u);
      stroke(c, gold, 0.0075, 0.8);
    }
    lattice(c, t, front);
    c.restore();
  };
  draw(false);
  for (let i = 0; i < Math.min(3, count); i++) {
    const side = i === 0 ? 1 : -1;
    const dir = i === 2 ? 0.12 : side;
    const q = ease(t, 0.279 + 0.051 * i, 0.605 + 0.043 * i);
    const path = (v: number) =>
      arc(
        point(center.x + dir * u * 0.167, center.y + u * (i === 2 ? -0.067 : 0.19)),
        point(center.x + u * dir * 1.06, center.y - u * (i === 2 ? 0.81 : i === 0 ? 0.53 : 0.19)),
        v,
        u * (i === 2 ? 0.18 : 0.43)
      );
    const body = path(q);
    const end = ease(t, 0.574 + 0.023 * i, 0.787 + 0.012 * i);
    const pos = arc(body, s.song, end, u * 0.25);
    const visible = fade(t, 0.061, 0.18, 0.748, 0.843);
    light(c, pos, u * 0.29, u * 0.23, gold, visible * 0.7);
    filament(c, path, q, 0.8, moon, 1.47, 1 - end);
    filament(c, (v) => arc(body, s.song, v, u * 0.25), end, 0.64, gold, 1.38, visible);
    c.save();
    c.globalAlpha *= visible;
    const span = u * mix(0.182, 0.315, open) * (1 - end * 0.79);
    bird(
      c,
      pos,
      span,
      side,
      -side * (0.165 + 0.17 * Math.sin((q + 0.18) * tau) - end * 0.41),
      t * 24 + i * 1.03
    );
    c.restore();
  }
  draw(true);
  for (let i = 0; i < 28; i++) {
    const z = rand(i + 15);
    const b = point(
      center.x + u * (rand(i) - 0.5) * 2.65,
      center.y + u * (z - 0.43 + Math.sin(i + t * 6) * 0.25 - t * 0.28)
    );
    glint(c, b, u * 0.035 * (1.23 - z), moon, open * (0.46 + 0.42 * Math.sin(i + t * 11)));
  }
  const lock = point(p.x - 0.28 * u, p.y + 0.17 * u);
  glint(c, lock, u * 0.114, gold, pulse(t, 0.315, 0.054));
  sparks(c, lock, (t - 0.29) / 0.38, u * 0.62, gold, 20);
  land(s, center, t, gold, 0.809);
}
