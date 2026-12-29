import type { LiveSongResult } from '@game/shared/live-song';
import bay from './bay.webp';
import galaxy from './galaxy.webp';

export const nightBackdrops = {
  dreamer: bay,
  door: galaxy,
  aurora: galaxy,
};
export function nightBackdrop(kind: LiveSongResult['kind']) {
  if (kind === 'dreamer' || kind === 'door' || kind === 'aurora') return nightBackdrops[kind];
}
export const loadNight = () => import('./night');
