import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import type { EntranceAssetId } from '@game/shared/card-entrance';
import { entranceTimeline } from '@/lib/cardEntranceTimeline';

export const arrive = entranceTimeline.landingAt;
export const collect = arrive - 490;
// Ruby closes her eyes as soon as the fully lit face is visible. The
// body's small residual movement does not affect the eye patch.
export const summerPortrait = { enter: 205, fadeAt: collect } as const;

export type Tone = {
  /** Fixed branch in portrait.glsl. Keep it independent of registration order. */
  shader: number;
  /** Offset and scale at which the drawing meets the eyes on this print. */
  align: readonly [number, number, number];
  rim: string;
  light: string;
  ink: string;
  edge: string;
  tint: string;
  offset: number;
  scale: number;
};
export const palette = {
  'dia-pb2': {
    shader: 0,
    align: [0.001, -0.002, 0.969],
    rim: '#81cdff',
    light: '#e3f7ff',
    ink: '#06102d',
    edge: '#a7deff',
    tint: '#5e9cff',
    offset: -0.048,
    scale: 0.945,
  },
  'ruby-pb2': {
    shader: 1,
    align: [0.033, 0.006, 0.932],
    rim: '#fd909e',
    light: '#fff1d1',
    ink: '#240f29',
    edge: '#ffd6b2',
    tint: '#ff9589',
    offset: 0.018,
    scale: 0.934,
  },
  'chika-pb2': {
    shader: 2,
    align: [-0.027, 0.037, 0.974],
    rim: '#ffbb50',
    light: '#fff7c5',
    ink: '#0f3938',
    edge: '#fbeb94',
    tint: '#ffff92',
    offset: -0.033,
    scale: 0.904,
  },
  'kanan-pb2': {
    shader: 3,
    align: [-0.015, 0.018, 0.994],
    rim: '#ff9652',
    light: '#ffeac2',
    ink: '#0c2032',
    edge: '#8feadf',
    tint: '#ff7961',
    offset: -0.014,
    scale: 0.919,
  },
  'yoshiko-pb2': {
    shader: 4,
    align: [0.065, -0.032, 0.966],
    rim: '#ac95ff',
    light: '#f0deff',
    ink: '#140c28',
    edge: '#ebbdff',
    tint: '#8462ff',
    offset: 0.069,
    scale: 0.911,
  },
} as const satisfies Partial<Record<EntranceAssetId, Tone>>;

export type Artist = keyof typeof palette;
export type SummerProfile = CardEntranceProfile & { id: Artist };
export function isSummerProfile(profile: CardEntranceProfile): profile is SummerProfile {
  return Object.hasOwn(palette, profile.id);
}
