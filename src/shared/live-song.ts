import type { HeartColor, SlotPosition } from './types/enums.js';

/** Art directions are shared across prints. These keys never grant a rules ability. */
export const liveSongBases = {
  polarity: 'PL!-bp9-019',
  attraction: 'PL!-bp9-019',
  spectrum: 'PL!N-bp7-025',
  dawn: 'PL!N-bp7-026',
  aquarium: 'PL!S-bp7-022',
  train: 'PL!S-bp7-020',
  spotlight: 'PL!N-bp8-031',
  shutter: 'PL!S-bp9-019',
  cage: 'PL!HS-bp5-020',
} as const;

/** Completed actions only. No draw identity, private order, or future choices. */
export type LiveSongResult =
  | { readonly kind: 'polarity' }
  | { readonly kind: 'attraction'; readonly from: SlotPosition }
  | { readonly kind: 'spectrum'; readonly colors: readonly HeartColor[] }
  | { readonly kind: 'dawn'; readonly count: number }
  | { readonly kind: 'aquarium' }
  | { readonly kind: 'train'; readonly signal: 'ready' | 'bottom' }
  | { readonly kind: 'spotlight'; readonly scored: boolean }
  | { readonly kind: 'shutter'; readonly count: number; readonly drew: boolean }
  | { readonly kind: 'cage'; readonly count: number };

export interface LiveSongWindow {
  readonly result: LiveSongResult;
  readonly reprise?: true;
}
