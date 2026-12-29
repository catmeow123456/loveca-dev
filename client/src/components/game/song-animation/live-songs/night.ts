import type { Stage } from './stage';
import { land, reflect, wash } from './stage';
import { dreamer } from './dreamer';
import { door } from './door';
import { aurora } from './aurora';
import { glass } from './glass';

export function night(s: Stage, t: number, sky?: HTMLImageElement) {
  const { result, reprise } = s.cue;
  if (reprise) {
    const color =
      result.kind === 'dreamer'
        ? '#ffc468'
        : result.kind === 'door'
          ? '#9adfff'
          : result.kind === 'glass'
            ? '#ff4065'
            : '#8fffd5';
    wash(s, '#07092a', 0.42);
    reflect(s, s.song, color, 0.97);
    land(s, s.center, t, color, 0.55);
    return;
  }
  switch (result.kind) {
    case 'dreamer':
      return dreamer(s, t, sky);
    case 'door':
      return door(s, t, sky);
    case 'aurora':
      return aurora(s, t, sky);
    case 'glass':
      return glass(s, t, result.lost, result.scored);
  }
}
