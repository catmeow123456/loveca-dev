import { entranceTimeline } from '@/lib/cardEntranceTimeline';

export type Role = keyof typeof themes;
export const handoff = entranceTimeline.landingAt;
export const fold = handoff - 500;
export function getRepriseRole(id: string): Role | null {
  if (id === 'kanan-mari') return 'duo';
  return id !== 'duo' && Object.hasOwn(themes, id) ? (id as Role) : null;
}
// The wider pictures leave more room above the name. Close-ups keep both
// edges of the set in frame and seat the backdrop before the face appears.
const wideStage = {
  coverFirst: false,
  crop: {
    aspect: 1.776,
    from: 1.68,
    to: 0.75,
    seamLeft: 0.378,
    seamRight: 0.624,
    threshold: 0.08,
    middle: 0.52,
    inset: false,
  },
  framing: {
    ratio: 0.905,
    focus: 0.445,
    top: 0,
    margin: 0.36,
    label: 0.815,
    phoneLabel: 0.763,
    gap: 0.03,
    maxGap: 27,
  },
};
const closeUp = {
  coverFirst: true,
  crop: {
    aspect: 1672 / 941,
    from: 1.777,
    to: 0.83,
    seamLeft: 0.362,
    seamRight: 0.663,
    threshold: 0.5,
    middle: 0.48,
    inset: true,
  },
  framing: {
    ratio: 0.94,
    focus: 0.463,
    top: 7,
    margin: 0.343,
    label: 0.817,
    phoneLabel: 0.788,
    gap: 0.043,
    maxGap: 38,
  },
};

// Framing in units of table bounds. Match the eye line on this print when the
// plate resolves. Keep the art's own aspect, including Kaho's wider two layers.
export const themes = {
  kaho: {
    ...wideStage,
    bounce: '#86eaff',
    enter: 467,
    dx: 0.015,
    zoom: -0.057,
    tilt: -9,
    size: 0.883,
    mobile: 0.982,
    x: 0,
    y: 0.012,
    caption: 0.402,
    accent: '#85f5ff',
    gold: '#e0fbff',
    ink: '#050f2b',
    base: '#123869',
    match: '-P+',
    art: 1059.84 / 1137.78,
    aim: [0.797, 0.493, 0.397],
  },
  maki: {
    ...wideStage,
    bounce: '#ffad68',
    enter: 370,
    dx: 0.02,
    zoom: 0.019,
    tilt: 8,
    size: 0.99,
    mobile: 0.947,
    x: 0.009,
    y: 0.02,
    caption: 0.257,
    accent: '#ffa168',
    gold: '#ffdfa5',
    ink: '#210917',
    base: '#76243c',
    match: '-SEC',
    art: 1062 / 1482,
    aim: [0.938, 0.54, 0.503],
  },
  umi: {
    ...wideStage,
    bounce: '#fff4bd',
    enter: 467,
    dx: -0.012,
    zoom: -0.082,
    tilt: -9,
    size: 0.931,
    mobile: 0.949,
    x: 0,
    y: 0.014,
    caption: 0.304,
    accent: '#81d6ff',
    gold: '#fff0ba',
    ink: '#091e47',
    base: '#65a9e9',
    match: '-PP',
    art: 1060 / 1484,
    aim: [1.002, 0.5, 0.544],
  },
  duo: {
    ...wideStage,
    bounce: '#ffb262',
    enter: 368,
    dx: 0,
    zoom: -0.076,
    tilt: -9,
    size: 0.883,
    mobile: 0.963,
    x: 0,
    y: 0.021,
    caption: 0.348,
    accent: '#ffc25e',
    gold: '#fff3c0',
    ink: '#280817',
    base: '#8e1835',
    match: '-DUO',
    art: 1062 / 1480,
    aim: [1.066, 0.472, 0.537],
  },
  shiki: {
    ...closeUp,
    accent: '#66ffda',
    gold: '#b9fff2',
    bounce: '#84ffda',
    ink: '#011925',
    base: '#126168',
    match: '-PP',
    art: 1061 / 1483,
    aim: [0.976, 0.504, 0.5305],
    enter: 442,
    dx: 0.013,
    zoom: -0.044,
    tilt: -8,
    size: 0.962,
    mobile: 0.884,
    x: 0.028,
    y: 0.012,
    caption: 0.298,
  },
  kanon: {
    ...closeUp,
    accent: '#ff984b',
    gold: '#ffe8b6',
    bounce: '#ffad58',
    ink: '#270c2e',
    base: '#a73452',
    match: '-PP',
    art: 1060 / 1484,
    aim: [0.962, 0.499, 0.5342],
    enter: 389,
    dx: -0.059,
    zoom: -0.137,
    tilt: 10,
    size: 0.971,
    mobile: 0.929,
    x: -0.002,
    y: 0.016,
    caption: 0.294,
  },
  tomari: {
    ...closeUp,
    accent: '#a4d6ff',
    gold: '#fff0c1',
    bounce: '#beaaff',
    ink: '#10172e',
    base: '#5d6eab',
    match: '-P+',
    art: 1061 / 1483,
    aim: [0.964, 0.521, 0.527],
    enter: 548,
    dx: -0.018,
    zoom: 0.021,
    tilt: 7,
    size: 0.938,
    mobile: 0.902,
    x: 0.012,
    y: 0.006,
    caption: 0.295,
  },
  keke: {
    ...closeUp,
    accent: '#80dcff',
    gold: '#eaffd0',
    bounce: '#b9f8ff',
    ink: '#00334e',
    base: '#3288c2',
    match: '-N',
    art: 1060 / 1484,
    aim: [0.932, 0.496, 0.5077],
    enter: 530,
    dx: 0.063,
    zoom: -0.111,
    tilt: -11,
    size: 0.963,
    mobile: 0.902,
    x: 0.029,
    y: 0.01,
    caption: 0.304,
  },
  nozomi: {
    ...closeUp,
    accent: '#98f2ef',
    gold: '#eadaff',
    bounce: '#bdadff',
    ink: '#090733',
    base: '#402f73',
    aim: [0.962, 0.4628, 0.5236],
    enter: 541,
    dx: 0.017,
    zoom: -0.079,
    tilt: -10,
    size: 0.973,
    mobile: 0.91,
    x: -0.023,
    y: 0.007,
    caption: 0.294,
    match: '-P+',
    art: 1062 / 1482,
  },
  hanayo: {
    ...closeUp,
    accent: '#cdf69c',
    gold: '#fff4ba',
    bounce: '#ffd17e',
    ink: '#121127',
    base: '#5c6b8b',
    aim: [0.968, 0.5067, 0.523],
    enter: 484,
    dx: -0.05,
    zoom: -0.081,
    tilt: 9,
    size: 0.986,
    mobile: 0.863,
    x: -0.043,
    y: 0.01,
    caption: 0.279,
    match: '-P+',
    art: 1062 / 1482,
  },
  nico: {
    ...closeUp,
    accent: '#ff9ac1',
    gold: '#ffe399',
    bounce: '#ff9ab2',
    ink: '#18092e',
    base: '#452659',
    aim: [0.988, 0.5383, 0.4939],
    enter: 367,
    dx: -0.042,
    zoom: -0.119,
    tilt: 11,
    size: 0.968,
    mobile: 0.923,
    x: 0.013,
    y: 0.014,
    caption: 0.293,
    match: '-P+',
    art: 1062 / 1482,
  },
} as const;

export function composition(k: Role, w: number, h: number) {
  const th = themes[k];
  const fit = th.framing;
  const narrow = w < h * fit.ratio;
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
  const height = Math.min(space * th.size, (w * th.mobile) / th.art);
  const width = height * th.art;
  const topPad = clearance + space * th.y;
  const margin = (fit.top ? clearance : topPad) + Math.max(fit.top, (space - height) * fit.margin);
  const y = narrow
    ? Math.min(clearance + space * fit.focus, margin + height * 0.5)
    : topPad + height * 0.5;
  const x = w * 0.5 + width * th.x;
  const limit = narrow ? fit.phoneLabel : fit.label;
  const lift = Math.min(fit.maxGap, h * fit.gap);
  const labelY = Math.min(h * limit, y + height * th.caption + (narrow ? lift : 0));
  return { x, y, w: width, h: height, labelY, narrow, clearance };
}

/** The known print shares the illustration. All other compositions change edge-on. */
export function usesPrintedArt(role: Role, code: string) {
  return code.endsWith(themes[role].match);
}
