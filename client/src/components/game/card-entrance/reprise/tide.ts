import type { EntranceMeshProfile } from '@/lib/cardEntranceProfiles';
import { fade, glow, pulse } from '../ren/light';
import { type Stage, type Room, point } from './drape';
import { gleam } from './optics';
import { spray } from './surf';
import { inlet, squirt } from './jet';

export function tide(r: Room, mesh: EntranceMeshProfile): Stage {
  return (c, f, _, p, t) => {
    inlet(r, c, p, t);
    const origin = point(p, 0.248, 0.737);
    const wind = fade(0, 494, t);
    spray(c, r, origin, -1, p.w * 0.807, p.h * 0.167, t - 126, 11);
    spray(c, r, point(p, 0.726, 0.729), 1, p.w * 0.453, p.h * 0.109, t - 314, 23);
    const sweep = point(p, 0.183 + 0.554 * wind, 0.508 - 0.229 * wind);
    glow(
      f,
      sweep.x,
      sweep.y,
      p.w * 0.332,
      p.h * 0.086,
      '#a8fff0',
      0.21 * pulse(t, 403, 183),
      -0.405
    );
    gleam(f, point(p, 0.229, 0.621), p.h * 0.02, '#fffa9e', pulse(t, 344, 87), -0.354, 0.622);
    squirt(f, r, p, t, mesh, 'kanan');
    gleam(
      f,
      point(p, 0.54, 0.095),
      p.h * 0.018,
      '#ffeab7',
      0.76 * pulse(t, 1039, 98),
      -0.179,
      0.619
    );
  };
}
