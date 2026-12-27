import { glow, fade, pulse, stops, clamp } from '@/components/game/card-entrance/ren/light';
import { point, type Stage, type Room } from './drape';
import { gleam, bulbs, bokeh } from './optics';

export function winter(room: Room): Stage {
  const { w, h, map, u, seeded } = room;
  const candles = bulbs(room, 58, Math.max(9, 25 * u), (x, y, r, g, b) =>
    y < 0.768 && (x < 0.323 || x > 0.724) && r > 131 && r > 1.05 * b ? g / 158 : 0
  );
  const stone = map(0.193, 0.745),
    tree = map(0.139, 0.574),
    right = map(0.955, 0.446);
  return (back, front, _env, p, t) => {
    const rel = t / 1000,
      focus = 1 - fade(1217, 1404, t);
    const meet = pulse(t, -182, 196),
      light = pulse(t, 484, 114),
      returnLight = pulse(t, 900, 261);
    const box = point(p, 0.55, 0.523);
    const unit = Math.min(p.h * 0.00158, u * 1.64);
    const open = fade(-622, 91, t);
    const depart = 1 - fade(1306, 1508, t);
    glow(back, w * 0.5, h * 0.44, w * 0.55, h * 0.748, '#00193c', 0.485 - 0.177 * open);
    if (t < 590) {
      back.save();
      back.globalAlpha *= 0.47 * (1 - fade(-120, 552, t));
      back.fillStyle = stops(back.createLinearGradient(0, 0, 0, h), [
        [0, '#060f33'],
        [0.573, '#12365fd1'],
        [0.927, '#1d0c2b40'],
      ]);
      back.fillRect(0, 0, w, h);
      back.restore();
    }
    // Snow is outside. It stays behind the panes and fades at the sill.
    for (const s of seeded) {
      const y = (s.y + rel * (0.086 + 0.064 * s.speed) + 1) % 1;
      const x =
        w * (0.135 + 0.716 * s.x) +
        Math.sin(rel * 0.97 + s.phase) * u * (4 + 11 * s.f) +
        14 * rel * u;
      const local = y * h;
      if (local > stone.y || local < h * 0.072) continue;
      const size = u * (0.91 + 2.67 * s.r * s.r);
      const alpha =
        fade(0.07, 0.137, y) *
        fade(stone.y, stone.y - h * 0.16, local) *
        (0.29 + 0.386 * s.a) *
        (0.69 + 0.31 * open);
      glow(back, x, local, size, size * 1.21, '#e2f8ff', alpha);
    }
    // Each filament lights once as the pulse from the present reaches it.
    const heat = fade(66, 661, t) * (0.684 + 0.316 * returnLight);
    const drift = fade(-523, 231, t);
    for (const s of candles) {
      const distance = Math.hypot((s.x - p.x) / w, (s.y - p.y) / h);
      const beat = pulse(t, 453 + distance * 705 + s.f * 88, 127);
      const sparkT = 0.5 + 0.5 * Math.cos(s.phase + 3.6 * rel);
      const fire = clamp(
        (0.123 * drift + heat * (0.146 + 0.185 * sparkT) + beat * 0.666) * s.level
      );
      const size = (11 + s.r * 19) * (1 + 0.54 * beat) * u;
      glow(back, s.x, s.y, size, size, '#ff9f2e', fire * 0.883);
      glow(back, s.x, s.y, size * 0.197, size * 0.197, '#fffbd2', fire);
      if (s.r > 0.785 && beat > 0.02)
        gleam(back, s, size * 0.44, '#ffef91', beat * s.level * 0.632, 0.066, 0.75);
    }
    glow(back, tree.x, tree.y, h * 0.273, h * 0.4, '#ff9126', 0.094 + 0.184 * heat);
    glow(back, right.x, right.y, h * 0.369, h * 0.473, '#ff7028', 0.213 * heat);
    for (const [x, tint] of [
      [tree.x, '#ff9d3f'],
      [right.x, '#ff781f'],
      [box.x, '#ffbc50'],
    ] as const) {
      const bounce = x === box.x ? 0.45 * meet + 0.53 * light : 0.064 + heat * 0.33;
      glow(back, x, stone.y + 0.034 * h, 0.087 * w, 0.186 * h, tint, bounce);
      glow(back, x, stone.y, 0.16 * w, 0.021 * h, tint, bounce * 0.93);
    }
    if (focus < 0.01) return;
    const spread = fade(46, 601, t),
      color = 0.38 * spread + 0.42 * light;
    glow(back, p.x, p.y, 0.738 * p.w, 0.665 * p.h, '#fda15a', color * focus);
    for (const dir of [-1, 1]) {
      const x = p.x + p.w * 0.379 * dir;
      glow(
        back,
        x,
        p.y - p.h * 0.126,
        p.h * 0.203,
        p.h * 0.321,
        dir > 0 ? '#f88a23' : '#ffad62',
        (0.16 * spread + 0.25 * returnLight) * focus
      );
    }
    if (t > 0) {
      // The velvet knot, the two brooches and gold edging carry this reflection.
      // The pair of source cards is handled separately and is never invented.
      const ember = pulse(t, 102, 153) + 0.67 * pulse(t, 466, 132);
      glow(front, box.x, box.y, p.w * 0.182, p.h * 0.122, '#ffb034', 0.401 * ember);
      gleam(front, box, (17 + 16 * light) * unit, '#ffdf80', 0.74 * light + 0.447 * ember, -0.153);
      for (const [x, y, peak, r] of [
        [0.464, 0.424, 655, 13],
        [0.629, 0.412, 724, 14],
        [0.256, 0.682, 767, 10],
        [0.735, 0.701, 820, 8],
        [0.237, 0.09, 878, 13],
        [0.55, 0.069, 935, 12],
        [0.781, 0.097, 981, 8],
      ]) {
        const shine = pulse(t, peak, 105);
        gleam(front, point(p, x, y), r * unit, '#ffdfa2', 0.89 * shine * focus, 0.16);
      }
      // Thin metallic speckles on the box only.
      for (const s of seeded.slice(0, 34)) {
        const q = point(p, 0.442 + 0.194 * s.x, 0.628 + 0.065 * s.y);
        const flash = pulse(t, 440 + 455 * s.x, 77);
        glow(front, q.x, q.y, 1.97 * unit, 1.71 * unit, '#fff2b1', flash * s.r * 0.971);
      }
    }
    for (const [x, y, r, force] of [
      [0.97, 0.35, 43, 0.3],
      [0.995, 0.428, 61, 0.334],
      [0.917, 0.526, 29, 0.297],
      [0.087, 0.786, 54, 0.211],
      [0.029, 0.831, 96, 0.246],
    ]) {
      bokeh(
        front,
        w * x + 1.8 * u * Math.sin(x + rel),
        h * y,
        r * unit,
        '#ffbf62',
        force * (0.06 + 0.912 * heat) * depart
      );
    }
  };
}
