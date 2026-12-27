import type { EntranceMeshProfile } from '@/lib/cardEntranceProfiles';
import { glow, pulse, fade } from '../ren/light';
import { type Stage, type Room, point } from './drape';
import { gleam } from './optics';
import { spray } from './surf';
import { inlet, squirt } from './jet';

export function splash(r: Room, mesh: EntranceMeshProfile): Stage {
  return (c, f, _, p, t) => {
    inlet(r, c, p, t);
    spray(c, r, point(p, 0.717, 0.754), 1, p.w * 0.772, p.h * 0.185, t - 81, 19);
    const barrel = point(p, 0.207, 0.426);
    glow(
      f,
      barrel.x,
      barrel.y,
      p.w * 0.164,
      p.h * 0.053,
      '#8eedff',
      0.37 * pulse(t, 504, 168),
      0.293
    );
    gleam(f, barrel, p.h * 0.024, '#ddfffb', pulse(t, 489, 104), 0.311, 0.754);
    const hit = squirt(f, r, p, t, mesh, 'hanamaru');
    if (hit) {
      f.save();
      f.globalAlpha *= 1 - fade(1087, 1220, t);
      spray(
        f,
        r,
        { x: hit.x - r.w * 0.024, y: hit.y + 0.071 * p.h },
        1,
        Math.min(p.w * 0.412, r.w * 0.241),
        p.h * 0.12,
        hit.age,
        34
      );
      f.restore();
    }
    gleam(f, point(p, 0.862, 0.526), p.h * 0.013, '#fff6c2', pulse(t, 971, 139), -0.616, 0.73);
  };
}
