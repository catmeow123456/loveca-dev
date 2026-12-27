import { glow, fade, pulse, stops } from '../ren/light';
import { type Stage, type Room, point } from './drape';
import { gleam, bokeh } from './optics';

// A white tablecloth meets the flat base of the crockery. Contact shadows
// stay with the dishes until the whole place setting turns into the print.
export function berry(r: Room): Stage {
  const { w, h, scale: u, seeded, map } = r;
  const window = map(0.693, 0.132);
  return (c, f, _, p, t) => {
    const serve = fade(73, 534, t) * (1 - fade(1204, 1441, t));
    const warm = pulse(t, 832, 366);
    const pot = point(p, 0.809, 0.663);
    const spoon = point(p, 0.752, 0.334);
    const dish = point(p, 0.514, 0.762);
    glow(c, window.x, window.y, w * 0.48, h * 0.69, '#fff9bd', 0.44 + 0.167 * warm);
    glow(c, window.x, window.y, Math.hypot(w, h) * 0.689, w * 0.16, '#fffddd', 0.221, -0.994);
    for (const a of seeded.slice(0, 18)) {
      const x = w * (a.x - 0.047 * t * 0.001);
      const y = h * (a.y * 0.79 + 0.099 - 0.069 * fade(0, 1449, t));
      bokeh(c, x, y, (2 + a.r * 11) * u, '#fffadd', 0.2 + 0.49 * pulse(t, 238 + 1119 * a.f, 167));
    }
    c.save();
    c.globalAlpha *= serve;
    glow(c, dish.x, dish.y, p.w * 0.801, p.h * 0.122, '#fff6ed', 0.63);
    glow(c, dish.x - p.w * 0.065, dish.y + 0.023 * p.h, p.w * 0.514, p.h * 0.082, '#5e284d', 0.71);
    for (const [x, y, width] of [
      [0.186, 0.742, 0.14],
      [0.486, 0.772, 0.225],
      [0.802, 0.775, 0.162],
    ]) {
      const pt = point(p, x, y);
      glow(c, pt.x, pt.y, p.w * width, p.h * 0.032, '#5c1436', 0.745);
    }
    c.restore();

    f.save();
    f.globalAlpha *= serve;
    // Two loose curls above the opening, on different parts of their rise.
    for (let i = 0; i < 2; i++) {
      const heat = t * 0.00233 + i * 2.1;
      const s = p.w * 0.029;
      f.save();
      f.translate(pot.x + (i - 0.5) * 1.1 * s, pot.y);
      f.scale(s, s);
      f.strokeStyle = stops(f.createLinearGradient(0, 0, 0, -4.6), [
        [0, '#fffcf300'],
        [0.16, '#fffcf388'],
        [0.54, '#fffff156'],
        [1, '#ffffff00'],
      ]);
      f.beginPath();
      for (let j = 0; j <= 26; j++) {
        const b = j / 26;
        f.lineTo((0.16 + 0.427 * b) * Math.sin(b * 6 - heat) - 0.62 * b, -4.65 * b);
      }
      f.lineWidth = 0.147;
      f.stroke();
      f.lineWidth = 0.48;
      f.globalAlpha *= 0.31;
      f.stroke();
      f.restore();
    }
    gleam(f, spoon, u * 14, '#fff7ad', pulse(t, 739, 114), -0.344, 0.72);
    gleam(f, point(p, 0.61, 0.562), u * 19, '#ffcb8c', pulse(t, 924, 111), 0.027, 0.85);
    gleam(f, point(p, 0.394, 0.596), u * 11, '#ffdfad', pulse(t, 1056, 91), -0.12, 0.8);
    f.restore();
  };
}
