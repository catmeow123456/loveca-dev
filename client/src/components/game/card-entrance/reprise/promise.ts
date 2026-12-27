import { fade, glow, pulse, stops, curve, type C, type Point } from '../ren/light';
import { type Stage, type Room, point, shaft } from './drape';
import { gleam, bokeh, bulbs } from './optics';

function leaf(c: C, at: Point, r: number, angle: number, flip: number) {
  c.save();
  c.translate(at.x, at.y);
  c.rotate(angle);
  c.scale(r, Math.max(0.18, Math.abs(flip)) * r);
  c.fillStyle = stops(c.createLinearGradient(0, -0.517, 0, 0.518), [
    [0, '#56a557'],
    [0.483, '#90c748'],
    [0.501, '#efffb2'],
    [1, '#beeb61'],
  ]);
  c.beginPath();
  c.moveTo(-1, 0);
  c.bezierCurveTo(-0.114, -0.711, 0.57, -0.38, 1, 0);
  c.bezierCurveTo(0.2, 0.582, -0.469, 0.599, -1, 0);
  c.fill();
  c.restore();
}

export function promise(r: Room): Stage {
  const { w, h, map, seeded, scale: u } = r;
  const sun = map(0.049, 0.056);
  const glass = bulbs(r, 4, 39 * u, (x, y, red, g, b) =>
    x > 0.545 && x < 0.805 && y > 0.284 && y < 0.586 && b > 192 && g > 216 && red > 208 ? g : 0
  );
  return (c, f, _, p, t) => {
    const breeze = fade(-124, 1476, t);
    const catchLight = pulse(t, 783, 187);
    glow(c, sun.x, sun.y, w * 0.613, h * 0.796, '#fff59a', 0.473 + 0.231 * catchLight);
    for (let i = 0; i < 4; i++) {
      shaft(
        c,
        sun,
        { x: w * (0.56 + 0.256 * i + 0.113 * breeze), y: h },
        u * 11,
        w * (i % 2 ? 0.081 : 0.031),
        '#fffcc9',
        0.257 + 0.112 * catchLight
      );
    }
    for (const a of glass)
      gleam(c, a, u * (7 + 6 * a.r), '#fff1bc', 0.88 * pulse(t, 367 + a.f * 641, 115));
    for (const a of seeded.slice(0, 15)) {
      const x = (a.x * 1.23 - 0.331 + breeze * 0.292) * w;
      const y = (a.y * 0.637 + 0.059 + 0.161 * breeze + 0.054 * Math.sin(t * 0.0047 + a.phase)) * h;
      const angle = a.phase + t * 0.0026;
      leaf(c, { x, y }, (4 + 8 * a.r) * u, angle * 0.66, Math.sin(angle));
      if (a.f > 0.55) bokeh(c, x + u * 33, y - u * 14, u * (7 + 16 * a.a), '#ffefaa', 0.561);
    }
    // One leaf slows above the open hand before leaving on the next gust.
    // It approaches from behind the actor; the crossover is in free space.
    const sail = fade(774, 1465, t);
    const hand = point(p, 0.878, 0.345);
    const close = curve(
      point(p, 0.473, -0.146),
      point(p, 0.793, 0.279),
      point(p, 1.092, 0.029),
      hand,
      fade(-60, 791, t)
    );
    const far = curve(
      hand,
      point(p, 0.696, 0.234),
      point(p, 1.038, 0.37),
      point(p, 1.362, 0.64),
      sail
    );
    const at = t < 791 ? close : far;
    const size = u * (8 + 12 * breeze + 15 * sail);
    leaf(t < 445 ? c : f, at, size, 1.432 + t * 0.0046, Math.cos(t * 0.0051 - 0.852));
    glow(f, at.x, at.y, size * 3.21, size * 2.64, '#ffffb6', catchLight * 0.18);
    gleam(f, hand, 10 * u, '#fffcc9', 0.351 * catchLight, -0.37, 0.62);
  };
}
