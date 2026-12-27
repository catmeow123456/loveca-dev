import { fade, pulse, glow } from '../ren/light';
import { point, type Stage, type Room } from './drape';
import { gleam } from './optics';
import { curtain } from './curtain';

export function nocturne(room: Room): Stage {
  const set = curtain(room, true);
  return (c, f, _, p, t) => {
    set(c, p, t);
    const cut = fade(376, 536, t) * (1 - fade(597, 813, t));
    const wake = pulse(t, 777, 114);
    const arc = fade(464, 856, t);
    const tip = point(p, 0.828 - arc * 0.607, 0.227 + 0.035 * arc);
    glow(f, tip.x, tip.y, p.w * 0.196, p.h * 0.021, '#bf78fe', 0.247 * cut, -0.125);
    const gaze = point(p, 0.547, 0.244);
    glow(f, gaze.x, gaze.y, p.w * 0.629, p.h * 0.005, '#ffbae2', 0.363 * pulse(t, 654, 66), -0.119);
    for (const side of [-1, 1]) {
      const v = point(p, 0.549 + side * 0.139, 0.248 - side * 0.013);
      gleam(f, v, p.h * 0.019, '#ffb3da', 0.974 * pulse(t, side > 0 ? 548 : 718, 76), -0.126, 0.91);
    }
    const hem = point(p, 0.462, 0.531);
    glow(f, hem.x, hem.y, p.w * 0.384, p.h * 0.14, '#ff3564', 0.139 * wake, -0.38);
    gleam(f, point(p, 0.546, 0.363), p.h * 0.016, '#ffa4ed', pulse(t, 844, 87), 0.369, 0.858);
    gleam(f, point(p, 0.661, 0.141), p.h * 0.025, '#ff819d', pulse(t, 1016, 109), 0.347, 0.72);
  };
}
