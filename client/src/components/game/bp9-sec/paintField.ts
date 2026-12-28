import type { Bp9Cue } from '@/lib/bp9Sec';
import type { StageLayout, C } from './drawing';
import { swap, grant } from './yoshiko';
import { gather } from './natsumi';
import { color, place, footlights } from './nijigasaki';
import { paintHasu } from './hasu';

export function paintField(c: C, cue: Bp9Cue, t: number, layout: StageLayout) {
  switch (cue.kind) {
    case 'zip':
    case 'stack':
    case 'unstack':
      return paintHasu(c, cue, t, layout);
    case 'swap':
      return swap(c, cue, t, layout);
    case 'grant':
      return grant(c, cue, t, layout);
    case 'gather':
    case 'give':
      return gather(c, cue, t, layout);
    case 'place':
      return place(c, cue, t, layout);
    case 'color':
      return color(c, cue, t, layout);
    case 'blade':
      return footlights(c, cue, t, layout);
  }
}
