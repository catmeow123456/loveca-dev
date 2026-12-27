import type { Bp67Cue } from '@/lib/bp67Sec';
import type { C } from '../bp9-sec/drawing';
import { reveal, skyline } from './horizon';
import { weave, morning, bookmark } from './threads';
import { beach } from './beach';
import { soda } from './soda';
import { cherry } from './cherry';
import { tide, sailing } from './water';
import type { Layout } from './layout';
export function paint(c: C, cue: Bp67Cue, t: number, l: Layout, echo: boolean) {
  switch (cue.kind) {
    case 'glass':
    case 'sunset':
      return reveal(c, cue, t, l);
    case 'tide':
    case 'dusk':
      return tide(c, t, l, cue.kind === 'dusk', echo);
    case 'signal':
    case 'relay':
      return sailing(c, t, l, cue.kind === 'signal');
    case 'wool':
      return weave(c, t, l, cue.color);
    case 'unwind':
      return weave(c, t, l);
    case 'morning':
      return morning(c, t, l);
    case 'bookmark':
      return bookmark(c, t, l, cue.top);
    case 'beach':
    case 'bounce':
      return beach(c, t, l, cue.kind === 'bounce');
    case 'ice':
    case 'fizz':
    case 'soda':
      return soda(c, t, l, cue.kind);
    case 'cherry':
      return cherry(c, t, l);
    case 'skyline':
      return skyline(c, t, l.source, echo);
  }
}
