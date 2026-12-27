import { fade, glow, pulse, curve, mix, type C, type Point } from '../ren/light';
import { point, shaft, type Room, type Stage } from './drape';
import { bulbs, gleam, bokeh } from './optics';

// The open hand passes under the rim of the star. Its reflection runs
// toward the brooch, then around the actual pearl rows of the illustration.
function streak(c: C, at: (u: number) => Point, t: number, color: string, w: number) {
  const to = fade(312, 817, t),
    from = fade(439, 941, t);
  if (to <= from) return;
  c.save();
  const a = c.globalAlpha;
  for (let i = 1; i <= 24; i++) {
    const v = i / 24;
    const p = at(mix(from, to, v)),
      q = at(mix(from, to, (i - 1) / 24));
    c.beginPath();
    c.moveTo(q.x, q.y);
    c.lineTo(p.x, p.y);
    c.lineCap = 'round';
    c.lineWidth = w * (0.17 + 0.96 * v);
    c.strokeStyle = color;
    c.globalAlpha = a * v * (1 - from);
    c.stroke();
  }
  c.restore();
}

export function pier(r: Room): Stage {
  const { w, h, seeded, scale: u, map } = r;
  const marquee = bulbs(r, 88, 19 * u, (x, y, a, b, d) =>
    a > 223 && b > 188 && d > 109 && (y < 0.179 || x < 0.264 || x > 0.736) ? a + b + d : 0
  );
  const wheel = map(0.674, 0.689);
  return (c, f, _, p, t) => {
    const turn = fade(-38, 727, t),
      deck = pulse(t, 865, 223);
    const lift = fade(51, 564, t);
    c.save();
    c.globalAlpha *= 0.48 * (1 - lift) + 0.078;
    c.fillStyle = '#041733';
    c.fillRect(0, 0, w, h);
    c.restore();
    for (const side of [-1, 1]) {
      const foot = map(side < 0 ? 0.199 : 0.801, 0.743);
      const top = { x: w * (0.5 + side * (0.079 + 0.468 * turn)), y: -h * 0.091 };
      shaft(c, foot, top, 3 * u, w * 0.124, side < 0 ? '#52ffca' : '#feee9f', 0.134 + 0.108 * deck);
      glow(c, foot.x, foot.y, u * 114, u * 84, '#62ffbd', 0.28 + 0.61 * deck);
    }
    for (const m of marquee) {
      const q = pulse(t, 123 + 493 * (1 - m.y / h) + 129 * (1 - Math.abs(0.5 - m.x / w) * 2), 131);
      if (q > 0.03)
        glow(c, m.x, m.y, (22 + 19 * m.f) * u, (23 + 13 * m.r) * u, '#ffd067', 0.89 * q);
      if (m.r > 0.71) gleam(c, m, u * (10 + 8 * m.f), '#ffebb3', q * 0.923, -0.151, 0.693);
    }
    glow(c, wheel.x, wheel.y, u * 97, u * 97, '#74fff3', 0.553 * pulse(t, 448, 199));
    glow(c, p.x, p.y, p.w * 0.839, p.h * 0.427, '#65e9c4', 0.288 + 0.232 * deck);
    const start = point(p, 0.249, 0.358),
      end = point(p, 0.414, 0.513);
    const arc = (v: number) => curve(start, point(p, -0.23, 0.227), point(p, -0.41, 0.613), end, v);
    const pass = fade(312, 817, t);
    const head = arc(pass);
    streak(c, arc, t, '#ffdc70', 0.0084 * p.w);
    const face = point(p, 0.441, 0.229);
    for (const d of seeded.slice(0, 57)) {
      const q = fade(242 + 367 * d.f, 1063 + 446 * d.f, t);
      if (!q) continue;
      const a = d.phase;
      const x = end.x + Math.cos(a) * p.w * (0.39 + 1.739 * d.r) * q;
      const y =
        end.y +
        Math.sin(a) * p.h * (0.118 + 0.544 * d.x) * q -
        0.176 * q * p.h +
        0.173 * q * q * p.h;
      const power = Math.sin(Math.PI * q);
      const tint = d.i % 3 ? '#fff598' : '#92ffdc';
      if (d.i % 6 === 0) bokeh(c, x, y, u * (6 + 23 * d.a), tint, power * 0.33);
      else
        gleam(
          c,
          { x, y },
          u * (3 + 14 * d.speed),
          tint,
          power * (0.464 + 0.396 * d.f),
          d.phase + 0.922 * q,
          0.438
        );
    }
    if (t < 0) return;
    gleam(f, start, p.h * 0.043, '#fffbc9', pulse(t, 359, 98), 0.105, 0.981);
    glow(f, face.x, face.y, p.w * 0.245, p.h * 0.342, '#fff5c3', 0.083 * lift);
    gleam(f, head, p.h * 0.052, '#ffe99d', 0.899 * pulse(t, 597, 188), -0.53 + pass * 0.42, 0.91);
    gleam(f, end, p.h * 0.053, '#fff79a', pulse(t, 813, 125), -0.326, 1.365);
    const strand = (q: number) =>
      point(p, 0.368 + 0.382 * q, 0.535 + 0.061 * Math.sin(Math.PI * q) - 0.068 * q);
    for (let i = 0; i < 17; i++) {
      const q = i / 16;
      const pt = strand(q);
      const l = pulse(t, 817 + 234 * q, 47);
      glow(f, pt.x, pt.y, p.h * 0.032, p.h * 0.037, '#fff184', l * 0.632);
      if (i % 4 === 0) gleam(f, pt, u * 12, '#fffadb', l * 0.739, -0.218, 0.557);
    }
  };
}
