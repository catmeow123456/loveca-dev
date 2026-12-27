import { glow, pulse } from '../ren/light';
import { type Room, type Stage, point } from './drape';
import { gleam } from './optics';
import { lagoon, foam, spray } from './surf';
export function wake(r: Room): Stage {
  const { scale: u } = r;
  return (c, f, _, p, t) => {
    lagoon(r, c, p, t);
    const l = point(p, 0.08, 0.556),
      h = point(p, 0.944, 0.734);
    spray(c, r, h, 1, p.w * 0.601, p.h * 0.427, t - 219, 7);
    spray(f, r, l, -1, p.w * 0.584, p.h * 0.238, t - 211, 68);
    foam(f, r, p, t, 0.033, 0.299);
    const lamp = point(p, 0.932, 0.32);
    glow(f, lamp.x, lamp.y, 72 * u, 99 * u, '#ffcb4a', 0.294 * pulse(t, 982, 197));
    gleam(f, point(p, 0.563, 0.098), 17.8 * u, '#ffffc9', pulse(t, 514, 101), -0.34, 0.77);
    gleam(f, lamp, 14 * u, '#ffed9c', pulse(t, 1014, 85), 0.273, 0.938);
  };
}
