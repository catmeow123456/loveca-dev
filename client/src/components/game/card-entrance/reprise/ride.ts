import { pulse, glow } from '../ren/light';
import { type Room, type Stage, point } from './drape';
import { gleam } from './optics';
import { lagoon, foam, spray } from './surf';
export function ride(r: Room): Stage {
  const { scale: u } = r;
  return (c, f, _, p, t) => {
    lagoon(r, c, p, t);
    const crest = point(p, 0.79, 0.803);
    glow(c, crest.x, crest.y, p.w * 0.7, p.h * 0.284, '#ffffff', pulse(t, 601, 205) * 0.72);
    spray(c, r, point(p, 0.255, 0.626), -1, p.w * 0.696, p.h * 0.297, t - 107, 16);
    spray(c, r, crest, 1, p.w * 0.716, p.h * 0.52, t - 344, 70);
    spray(f, r, point(p, 0.882, 0.827), 1, p.w * 0.499, p.h * 0.294, t - 489, 24);
    foam(f, r, p, t, 0.175, 0.171);
    gleam(f, point(p, 0.161, 0.332), 13.54 * u, '#fff881', pulse(t, 421, 106), -0.118, 0.976);
    gleam(f, point(p, 0.805, 0.213), 13 * u, '#fff2b0', pulse(t, 972, 85), -0.193, 0.72);
  };
}
