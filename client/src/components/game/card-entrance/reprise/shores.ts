import { fade, glow, pulse } from '../ren/light';
import { type Stage, type Room, point, spot } from './drape';
import { water, bokeh } from './optics';
import { shell } from './fireworks';

// Leave the middle of the water quiet. The larger pair travels up either
// side of the group, high enough to clear the raised hand even on a phone.
export function shores(r: Room): Stage {
  const { w, h, map, scale: u, phone, seeded } = r;
  const line = map(0.29, 0.537).y;
  const size = Math.min(0.293 * w, 0.283 * h);
  const setup = [
    {
      center: { x: w * (0.189 + 0.017 * phone), y: h * (0.343 - 0.132 * phone) },
      radius: size * 0.98,
      at: 351,
      hue: '#68dfff',
      tail: '#98ffef',
      seed: 326,
      far: false,
    },
    {
      center: { x: w * (0.812 - 0.055 * phone), y: h * (0.28 - 0.131 * phone) },
      radius: size * 1.104,
      at: 629,
      hue: '#ff6695',
      tail: '#ffe999',
      seed: 248,
      far: false,
    },
    {
      center: { x: w * 0.531, y: h * (0.157 + 0.067 * phone) },
      radius: size * 1.263,
      at: 889,
      hue: '#ffc85d',
      tail: '#fffbbe',
      seed: 189,
      far: false,
    },
  ];
  const fireworks = setup.map((v) => shell(r, v));
  const lights = [0.842, 0.861, 0.877, 0.896, 0.915].map((x, i) => map(x, 0.432 - i * 0.009));
  return (c, f, _, p, t) => {
    c.save();
    c.globalCompositeOperation = 'screen';
    for (const [i, pt] of lights.entries()) {
      const power = 0.617 + 0.123 * Math.sin(t * 0.006 + i);
      glow(c, pt.x, pt.y, 31 * u, 34 * u, '#ffb04c', power);
    }
    water(c, r, t, { x: lights[1].x, y: line }, h * 0.211, w * 0.124, '#ffbe55', 0.891, 27, 6);
    for (const [i, show] of fireworks.entries()) {
      show(c, t);
      const s = setup[i];
      water(
        c,
        r,
        t,
        { x: s.center.x, y: line },
        h * 0.285,
        w * 0.169,
        s.hue,
        0.883 * pulse(t, s.at + 165, 207),
        23,
        i * 24
      );
    }
    c.restore();
    const frost = point(p, 0.55, 0.69);
    glow(c, frost.x, frost.y, p.w * 0.869, p.h * 0.39, '#3acfdf', 0.181);
    for (const a of seeded.slice(0, 42)) {
      const power = pulse(t, 360 + a.x * 703, 176) * (1 - fade(1121, 1290, t));
      const x = w * a.y;
      const y = h * (0.157 + a.f * 0.613 + 0.071 * fade(62, 1366, t));
      if (a.i % 4 === 2 && Math.abs(x - p.x) > p.w * 0.416)
        bokeh(f, x, y, u * (6 + 17 * a.r), a.i % 3 === 0 ? '#ffbb6e' : '#fff8cb', 0.46 * power);
      else spot(c, x, y, u * (0.84 + 2.06 * a.r), '#fffde5', power);
    }
    const hand = point(p, 0.093, 0.096);
    glow(f, hand.x, hand.y, p.w * 0.146, p.h * 0.119, '#abf5ff', 0.196 * pulse(t, 446, 133));
  };
}
