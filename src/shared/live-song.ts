import type { SlotPosition } from './types/enums.js';

/** Art directions are shared across prints. These keys never grant a rules ability. */
export const liveSongBases = {
  sunny: 'PL!-bp8-024',
  polarity: 'PL!-bp9-019',
  attraction: 'PL!-bp9-019',
  aquarium: 'PL!S-bp7-022',
  spotlight: 'PL!N-bp8-031',
} as const;

/** Completed actions only. No draw identity, private order, or future choices. */
export type LiveSongResult =
  | { readonly kind: 'sunny'; readonly blades: number }
  | { readonly kind: 'polarity' }
  | { readonly kind: 'attraction'; readonly from: SlotPosition }
  | { readonly kind: 'aquarium' }
  | { readonly kind: 'spotlight'; readonly scored: boolean };

export interface LiveSongWindow {
  readonly result: LiveSongResult;
  readonly reprise?: true;
}
