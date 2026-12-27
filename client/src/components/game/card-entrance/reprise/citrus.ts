import { glow, fade, pulse, stops, type C } from '../ren/light';
import { type Room, type Stage, point, shaft } from './drape';
import { gleam, water, bokeh } from './optics';

// A few leaflets above the lens sway in the same gust. They cut through
// the shaft from the top-right fronds but stay clear of the eye line.
function palm(c: C, x: number, y: number, span: number, t: number) {
  c.save();
  c.translate(x, y);
  c.scale(span, span);
  c.rotate(0.028 * Math.sin(t * 0.0034 + 0.44));
  const tint = stops(c.createLinearGradient(0, 0, -0.85, 0.66), [
    [0, '#0d3443'],
    [0.46, '#165345'],
    [0.799, '#538651'],
    [1, '#9ac95d'],
  ]);
  for (let i = 0; i < 9; i++) {
    const f = i / 9;
    c.save();
    c.translate(-0.037 * i, 0.023 * i);
    c.rotate(-0.22 + 0.595 * f + 0.043 * Math.sin(t * 0.0031 - f * 2.3));
    const h = 0.622 + 0.36 * Math.cos(f * 3.25),
      w = -0.52 + 0.282 * f;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(w * 0.26, h * 0.52, w * 0.85, h * 0.42, w, h);
    c.bezierCurveTo(w * 0.96, h * 0.34, w * 0.62, h * 0.32, 0, 0);
    c.fillStyle = tint;
    c.fill();
    c.restore();
  }
  c.restore();
}

export function citrus(r: Room): Stage {
  const { w, h, scale: u, map, seeded, phone } = r;
  const light = map(0.817, 0.026),
    sea = map(0.85, 0.523);
  const from = { x: Math.min(w, light.x), y: Math.max(-h * 0.03, light.y) };
  return (c, f, _, p, t) => {
    const breeze = fade(162, 889, t),
      warm = pulse(t, 772, 253);
    c.save();
    c.globalCompositeOperation = 'screen';
    const sun = 0.406 + 0.32 * breeze + 0.249 * warm;
    glow(c, from.x, from.y, h * 0.47, h * 0.48, '#fff8ac', sun);
    for (const d of seeded.slice(0, 9)) {
      const goal = point(p, 0.29 + 0.49 * d.a - 0.35 * breeze, 0.705 + d.f * 0.257);
      shaft(
        c,
        from,
        goal,
        d.x * 18 * u,
        (24 + d.r * 87) * u,
        '#fff8cf',
        (0.065 + 0.21 * d.x) * sun
      );
    }
    water(c, r, t, sea, h * 0.131, w * 0.173, '#fff9d2', 0.927, 38, 23);
    glow(c, p.x, p.y - p.h * 0.187, p.w * 1.12, p.h * 0.48, '#35c8f6', 0.402);
    c.restore();
    palm(c, w * (1.052 - 0.027 * phone), -0.088 * h, Math.min(w * 0.46, h * 0.52), t);
    const glass = point(p, 0.201, 0.256),
      hand = point(p, 0.799, 0.518);
    const lens = point(p, 0.447 + 0.173 * fade(341, 524, t), 0.084);
    f.save();
    f.globalCompositeOperation = 'screen';
    glow(f, glass.x, glass.y, 49 * u, 66 * u, '#9bff58', 0.269 + 0.285 * pulse(t, 963, 175));
    gleam(f, glass, 13 * u, '#e5ffa4', pulse(t, 951, 103), -0.25, 0.765);
    gleam(f, lens, 17.1 * u, '#8dffff', pulse(t, 431, 82), -0.185, 1.06);
    glow(f, hand.x, hand.y, 103 * u, 74 * u, '#ffe182', warm * 0.365);
    for (const d of seeded.slice(36, 46)) {
      const y = h * (0.159 + 0.872 * d.y - 0.133 * breeze),
        x = from.x - (y - from.y) * (0.67 + d.f * 0.541);
      if (Math.abs(x - p.x) < p.w * 0.327) continue;
      bokeh(
        f,
        x,
        y,
        (10 + 19 * d.x) * u,
        d.i % 2 ? '#ffddb4' : '#a5ffff',
        sun * (0.213 + 0.144 * d.f)
      );
    }
    f.restore();
    // The moving shadow only belongs to the sand and the counter.
    glow(c, p.x, p.labelY + h * 0.039, p.w * 0.76, h * 0.256, '#083857', 0.797);
    glow(c, p.x, p.labelY + h * 0.053, p.w * 0.69, h * 0.198, '#071f42', 0.939);
  };
}
