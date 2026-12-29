import type { SlotPosition } from './types/enums.js';

/** Art directions are shared across prints. These keys never grant a rules ability. */
export const liveSongBases = {
  sunny: 'PL!-bp8-024',
  dreamer: 'PL!S-bp2-022',
  door: 'PL!-bp3-022',
  aurora: 'PL!HS-bp5-018',
  glass: 'PL!S-bp6-024',
  polarity: 'PL!-bp9-019',
  attraction: 'PL!-bp9-019',
  aquarium: 'PL!S-bp7-022',
  spotlight: 'PL!N-bp8-031',
} as const;

/** Completed actions only. No draw identity, private order, or future choices. */
export type LiveSongResult =
  | { readonly kind: 'sunny'; readonly blades: number }
  | { readonly kind: 'dreamer' }
  | { readonly kind: 'door'; readonly points: number }
  | { readonly kind: 'aurora' }
  | { readonly kind: 'glass'; readonly lost: number; readonly scored: boolean }
  | { readonly kind: 'polarity' }
  | { readonly kind: 'attraction'; readonly from: SlotPosition }
  | { readonly kind: 'aquarium' }
  | { readonly kind: 'spotlight'; readonly scored: boolean };

/** Only scores applied to this very LIVE object. Team-wide scores have a
 * separate presentation and do not participate in the reprise check. */
export function liveSongScore(result: LiveSongResult): number | undefined {
  switch (result.kind) {
    case 'door':
      return result.points;
    case 'dreamer':
      return 2;
    case 'aurora':
    case 'aquarium':
      return 1;
    case 'glass':
      return result.scored ? 1 : 0;
    default:
      return undefined;
  }
}

export interface LiveSongWindow {
  readonly result: LiveSongResult;
  readonly reprise?: true;
}
