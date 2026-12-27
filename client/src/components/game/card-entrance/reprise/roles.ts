import { entranceTimeline } from '@/lib/cardEntranceTimeline';

export type Role = 'kaho' | 'maki' | 'umi' | 'duo';
export const handoff = entranceTimeline.landingAt;
export const fold = handoff - 500;
export function getRepriseRole(id: string): Role | null {
  return id === 'kanan-mari' ? 'duo' : id === 'kaho' || id === 'maki' || id === 'umi' ? id : null;
}
// Framing in units of table bounds. Match the eye line on this print when the
// plate resolves. Keep the art's own aspect, including Kaho's wider two layers.
export const themes = {
  kaho: {
    accent: '#85f5ff',
    gold: '#e0fbff',
    ink: '#050f2b',
    base: '#123869',
    match: '-P+',
    art: 1059.84 / 1137.78,
    aim: [0.797, 0.493, 0.397],
  },
  maki: {
    accent: '#ffa168',
    gold: '#ffdfa5',
    ink: '#210917',
    base: '#76243c',
    match: '-SEC',
    art: 1062 / 1482,
    aim: [0.938, 0.54, 0.503],
  },
  umi: {
    accent: '#81d6ff',
    gold: '#fff0ba',
    ink: '#091e47',
    base: '#65a9e9',
    match: '-PP',
    art: 1060 / 1484,
    aim: [1.002, 0.5, 0.544],
  },
  duo: {
    accent: '#ffc25e',
    gold: '#fff3c0',
    ink: '#280817',
    base: '#8e1835',
    match: '-DUO',
    art: 1062 / 1480,
    aim: [1.066, 0.472, 0.537],
  },
} as const;

export function composition(k: Role, w: number, h: number) {
  const narrow = w < h * 0.905,
    r = themes[k].art;
  // Reserve the part of the board occupied by the phase bar.
  const bounds = document
    .querySelector<HTMLElement>('[data-battle-ui-anchor=battle-board]')
    ?.getBoundingClientRect();
  const bar = document
    .querySelector<HTMLElement>('.battle-desktop-toolbar')
    ?.getBoundingClientRect();
  const clearance =
    bar && bounds ? Math.min(h * 0.208, Math.max(0, bar.bottom - bounds.top) + 4) : 0;
  const space = h - clearance;
  const focus = { kaho: 0.883, maki: 0.99, umi: 0.931, duo: 0.883 }[k];
  const height = Math.min(
    space * focus,
    (w * { kaho: 0.982, maki: 0.947, umi: 0.949, duo: 0.963 }[k]) / r
  );
  const width = height * r;
  const topPad = clearance + space * { kaho: 0.012, maki: 0.02, duo: 0.021, umi: 0.014 }[k];
  const y = narrow
    ? Math.min(
        clearance + space * 0.445,
        topPad + height * 0.5 + Math.max(0, (space - height) * 0.36)
      )
    : topPad + height * 0.5;
  const x = w * 0.5 + width * { kaho: 0, maki: 0.009, umi: 0, duo: 0 }[k];
  const labelY = Math.min(
    h * (narrow ? 0.763 : 0.815),
    y +
      height * { kaho: 0.402, maki: 0.257, duo: 0.348, umi: 0.304 }[k] +
      (narrow ? Math.min(27, h * 0.03) : 0)
  );
  return { x, y, w: width, h: height, labelY, narrow, clearance };
}

/** The known print shares the illustration. All other compositions change edge-on. */
export function usesPrintedArt(role: Role, code: string) {
  return code.endsWith(themes[role].match);
}
