import { glow, fade, pulse, stops } from '../ren/light';
import { type Room, type Stage, point, spot } from './drape';
import { bokeh } from './optics';
export function linen(r: Room): Stage {
  const { w, h, scale: u, map, seeded } = r;
  const glass = map(0.187, 0.101);
  return (c, f, _, p, t) => {
    const drift = fade(58, 1288, t);
    const wake = fade(179, 773, t) * (1 - fade(936, 1524, t));
    const x = glass.x + 0.063 * w * drift;
    const y = Math.max(0.046 * h, glass.y);
    const tint = '#ffdeb2';
    c.save();
    const shade = stops(c.createLinearGradient(0, h * 0.371, w, h * 0.77), [
      [0, '#eea18900'],
      [0.51, '#833f5c25'],
      [1, '#52478564'],
    ]);
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
    const pillow = point(p, 0.667, 0.262);
    glow(
      c,
      pillow.x + u * 17,
      pillow.y + u * 38,
      p.w * 0.537,
      p.h * 0.507,
      '#653753',
      0.718,
      0.432
    );
    glow(c, p.x, p.y, p.w * 0.5, p.h * 0.545, '#542337', 0.549, 0.432);
    c.restore();
    c.save();
    c.globalCompositeOperation = 'screen';
    glow(c, x, y, 0.651 * h, h * 0.636, tint, 0.38 + 0.319 * wake);
    glow(c, glass.x, glass.y, u * 68, u * 82, '#fffcc2', 0.696 * pulse(t, 803, 278));
    c.restore();
    // Only the shadow of the passing curtain moves over the pillow.
    f.save();
    f.globalCompositeOperation = 'screen';
    const band = point(p, 0.304, 0.25 + 0.223 * drift);
    glow(f, band.x, band.y, p.w * 0.74, p.h * 0.089, tint, 0.172 * wake, 0.537);
    glow(f, band.x, band.y + 0.118 * p.h, p.w * 0.713, p.h * 0.058, tint, 0.128 * wake, 0.538);
    for (const d of seeded.slice(0, 49)) {
      const xx = w * (d.x * 0.789 - 0.087 + 0.052 * drift * d.f),
        yy = h * (d.y * 0.725 - 0.057 * d.r * drift);
      if (Math.hypot((xx - pillow.x) / p.w, (yy - pillow.y) / p.h) < 0.16) continue;
      const light = pulse(t, 181 + d.a * 1024, 327);
      if (d.f > 0.8) bokeh(f, xx, yy, u * (11 + 23 * d.x), '#fff9d1', light * 0.43);
      else spot(f, xx, yy, u * (0.86 + 1.679 * d.r), '#fffcea', light * 0.823);
    }
    f.restore();
    glow(f, p.x, p.labelY + p.h * 0.028, p.w * 0.644, p.h * 0.174, '#44223e', 0.79);
    glow(f, p.x, p.labelY, p.w * 0.429, p.h * 0.096, '#3b1938', 0.622);
  };
}
