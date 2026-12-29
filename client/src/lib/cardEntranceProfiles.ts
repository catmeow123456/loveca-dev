import { entranceCards, matchesEntrancePrint } from '@game/shared/card-entrance';
import { palette, type Artist } from '../components/game/card-entrance/summer/stage';
import type { EntranceBlinkProfile } from './cardEntranceBlink';
import type { EntranceMotionTiming } from './cardEntranceArticulation';
import type { EntranceArmJoint } from './cardEntranceArmJoints';

/** Two registered atlas panels: repaired body plus an intact arm or second character. */
export interface EntranceArmLayers extends EntranceMotionTiming {
  /** Normalized atlas crops and placement within the composed portrait. */
  bodyCrop: readonly [number, number, number, number];
  /** Optional placement for a smaller back character in a wider duo composition. */
  bodyPlacement?: readonly [number, number, number, number];
  armCrop: readonly [number, number, number, number];
  armPlacement: readonly [number, number, number, number];
  /** Source pivot and alignment, in one portrait panel's normalized coordinates. */
  pivot: readonly [number, number];
  offset: readonly [number, number];
  angles: readonly [number, number];
  /** Separate wrist settling when the hand turns about its own contact point. */
  rotationMotion?: EntranceMotionTiming;
  /** Optional torso lead; absent preserves the hand's existing timing. */
  bodyMotion?: EntranceMotionTiming;
  bodyPivot: readonly [number, number];
  /** Composed portrait Y range where torso rotation fades into the fixed lower body. */
  bodyBlendY?: readonly [number, number];
  bodyAngle: number;
  bodyLift: number;
  /** Elbow tuck as the hand approaches its final pose. */
  armTravel?: readonly [number, number];
  /** Start nearer the final gesture without moving the shoulder attachment. */
  armTravelStart?: readonly [number, number];
  /** One or two real arm chains; hands and props retain the atlas rigid transform. */
  joints?: readonly EntranceArmJoint[];
  /** Pin the sleeve's shoulder; the radius must exclude the rigid hand and prop. */
  sleeveAnchor?: readonly [number, number, number];
  /** Let the repaired sleeve/torso cover the joint's attachment cap. */
  behindBody?: boolean;
  /** Long rigid props inherit the body's weight at the joint, not per vertex. */
  rigidBodyFollow?: boolean;
  /** A second character may lean independently instead of following the first body. */
  independentBody?: boolean;
  /** A stationary foreground from the same atlas, drawn after body and arm. */
  foreground?: {
    crop: readonly [number, number, number, number];
    placement: readonly [number, number, number, number];
  };
}
/** A connected limb; its soft boundary belongs in clothing or an actual joint. */
export interface EntranceAttachedPart extends EntranceMotionTiming {
  region: readonly (readonly [number, number])[];
  feather: number;
  pivot: readonly [number, number];
  angles: readonly [number, number];
}
export interface EntrancePortraitMotion extends EntranceMotionTiming {
  pivot: readonly [number, number];
  blendY: readonly [number, number];
  anchorX?: readonly [number, number];
  fixedCorner?: readonly [number, number, number, number];
  angle: number;
  travel: readonly [number, number];
  attachedPart?: EntranceAttachedPart;
}
/** Cosmetic profiles only; card abilities remain in the shared rules engine. */
export interface EntranceMeshProfile {
  armLayers?: EntranceArmLayers;
  /** Atlas people placed in a shared portrait, back to front, with independent settling. */
  portraitLayers?: readonly {
    crop: readonly [number, number, number, number];
    placement: readonly [number, number, number, number];
    motion: Omit<EntrancePortraitMotion, 'attachedPart'>;
  }[];
  /** Intact-image gesture alongside group sway; use atlas layers for detached limbs. */
  attachedPart?: EntranceAttachedPart;
  /** Intact portrait: head, hands and props share one move; blend only in soft clothing. */
  portraitMotion?: EntrancePortraitMotion;
  /** One slow local fabric rise/fall; the ellipse must exclude contact points and silhouette. */
  clothBreath?: {
    /** Center x/y and radius x/y in source UVs; zero displacement outside. */
    region: readonly [number, number, number, number];
    travel: readonly [number, number];
    start: number;
    duration: number;
  };
  /** UV mask: x fade start/end, y fade start/end. */
  hair: readonly [number, number, number, number];
  hairEnd: readonly [number, number];
  /** Optional right-side hair: x fade start/end, y start/end, y fade-out start/end. */
  rightHair?: readonly [number, number, number, number, number, number];
  hem: readonly [number, number, number, number];
  /** Stop cloth follow above exposed legs or a foreground object. */
  hemEnd?: readonly [number, number];
  /** Three softly joined upper-body regions; UV column transitions avoid faces. */
  groupSway?: {
    columns: readonly [number, number, number, number];
    amplitude: readonly [number, number, number];
    phase: readonly [number, number, number];
  };
  /** Upper body, hair, hem displacement multipliers. */
  strength: readonly [number, number, number];
}
export interface CardEntranceProfile {
  id: string;
  baseCode: string;
  name: string;
  /** Loaded on demand by the match's cosmetic preload manifest or by actual playback. */
  loadArt: () => Promise<{ default: string }>;
  /** Optional scenery. A failed import or decode still permits the portrait. */
  loadBackdrop?: CardEntranceProfile['loadArt'] & { readonly assetId?: string };
  blink?: { loadArt: () => Promise<{ default: string }>; faces: readonly EntranceBlinkProfile[] };
  center: string;
  mobileHeight: string;
  /** Wide source crops can fit the desktop without changing established portraits. */
  desktopHeight?: string;
  /** Keep wide source crops centered and their lower contact edge visible. */
  mobileTop?: string;
  artMask?: string;
  /** Preserve wider group artwork without stretching older portraits. */
  artAspectRatio?: string;
  nameLayout?: 'group' | 'long';
  /** Keep the shared skip button clear of artwork with a raised arm on mobile. */
  mobileSkipPosition?: 'below-name';
  light: string;
  mesh: EntranceMeshProfile;
}
export function defineEntranceProfiles(entries: readonly CardEntranceProfile[]) {
  const ids = new Set<string>(),
    codes = new Set<string>();
  for (const entry of entries) {
    if (!entry.id || !entry.baseCode || ids.has(entry.id) || codes.has(entry.baseCode))
      throw new Error(`Duplicate or empty entrance registration: ${entry.id}/${entry.baseCode}`);
    ids.add(entry.id);
    codes.add(entry.baseCode);
  }
  return entries;
}
// One group pose: the side portraits lean inward together and settle with Kotori.
const royalTrioTiming: EntranceMotionTiming = {
  start: 0.28,
  duration: 1.08,
  easing: 'smoothstep',
};

// The download plan can account for a scene before importing any artwork.
// Keep literal imports so the bundler emits only the registered assets.
function backdrop(assetId: string, load: CardEntranceProfile['loadArt']) {
  return Object.assign(load, { assetId });
}
const loadStadium = backdrop(
  'aqours-stadium',
  () => import('../components/game/card-entrance/aqours-stadium.png')
);
const loadFestival = backdrop(
  'aqours-festival',
  () => import('../components/game/card-entrance/aqours-festival.png')
);
const loadCloudCourt = backdrop(
  'umi-clouds',
  () => import('../components/game/card-entrance/umi-clouds.webp')
);
const loadMeadow = backdrop(
  'keke-meadow',
  () => import('../components/game/card-entrance/keke-meadow.webp')
);
const loadVelvet = backdrop(
  'velvet-circuit',
  () => import('../components/game/card-entrance/velvet-circuit.webp')
);
const loadCourse = backdrop(
  'lagoon-course',
  () => import('../components/game/card-entrance/lagoon-course.webp')
);
const loadReef = backdrop(
  'tropic-reef',
  () => import('../components/game/card-entrance/tropic-reef.webp')
);
const loadBayStage = backdrop(
  'bay-stage',
  () => import('../components/game/card-entrance/bay-stage.webp')
);
function summer(id: Artist) {
  return {
    id,
    baseCode: entranceCards[id],
    center: '-50%',
    mobileHeight: 'min(75%, 119vw)',
    artAspectRatio: '2 / 3',
    light: palette[id].rim + '85',
  };
}

export const cardEntranceProfiles = defineEntranceProfiles([
  {
    id: 'ginko',
    baseCode: entranceCards.ginko,
    name: '百生吟子',
    loadArt: () => import('../components/game/card-entrance/ginko.png'),
    loadBackdrop: backdrop(
      'ginko-moon',
      () => import('../components/game/card-entrance/ginko-moon.webp')
    ),
    center: '-52%',
    mobileHeight: 'min(78%, 115vw)',
    artAspectRatio: '1061 / 1482',
    light: '#80d7b96b',
    mesh: {
      portraitMotion: {
        start: 0,
        duration: 0.62,
        easing: 'smoothstep',
        pivot: [0.49, 0.79],
        blendY: [0.78, 0.95],
        angle: -0.014,
        travel: [0.003, 0],
      },
      hair: [0.27, 0.32, 0.32, 0.37],
      hairEnd: [0.47, 0.51],
      hem: [0.64, 0.82, 0.73, 0.86],
      hemEnd: [0.91, 0.98],
      strength: [0, 0.23, 0.55],
    },
  },
  {
    id: 'kanata',
    blink: {
      loadArt: () => import('../components/game/card-entrance/kanata-blink.png'),
      faces: [
        {
          start: 1.02,
          close: 0.065,
          hold: 0.045,
          open: 0.13,
          eyes: [
            {
              target: [648 / 1061, 252 / 1483, 98 / 1061, 61 / 1483],
              half: [520 / 1774, 140 / 887, 430 / 1774, 267 / 887],
              closed: [520 / 1774, 546 / 887, 430 / 1774, 267 / 887],
            },
            {
              target: [763 / 1061, 273 / 1483, 55 / 1061, 42 / 1483],
              half: [1125 / 1774, 230 / 887, 194 / 1774, 148 / 887],
              closed: [1125 / 1774, 636 / 887, 194 / 1774, 148 / 887],
            },
          ],
        },
      ],
    },
    loadArt: () => import('../components/game/card-entrance/kanata.png'),
    baseCode: entranceCards['kanata'],
    name: '近江彼方',
    center: '-62%',
    mobileHeight: '76%',
    light: '#efb79199',
    mesh: {
      hair: [0.35, 0.57, 0.2, 0.4],
      hairEnd: [0.63, 0.73],
      hem: [0.43, 0.75, 0.68, 0.88],
      // Hold the face still through the blink. Hair and fabric keep moving.
      strength: [0, 1, 1],
    },
  },
  {
    id: 'ren',
    blink: {
      loadArt: () => import('../components/game/card-entrance/ren-blink.png'),
      faces: [
        {
          start: 0.508,
          close: 0.048,
          hold: 0.029,
          open: 0.098,
          eyes: [
            {
              target: [480 / 1061, 280 / 1483, 102 / 1061, 76 / 1483],
              half: [370 / 1536, 206 / 1024, 340 / 1536, 253 / 1024],
              closed: [370 / 1536, 646 / 1024, 340 / 1536, 253 / 1024],
            },
            {
              target: [635 / 1061, 276 / 1483, 74 / 1061, 78 / 1483],
              half: [942 / 1536, 203 / 1024, 252 / 1536, 266 / 1024],
              closed: [942 / 1536, 643 / 1024, 252 / 1536, 266 / 1024],
            },
          ],
        },
      ],
    },
    loadArt: () => import('../components/game/card-entrance/ren.png'),
    baseCode: entranceCards['ren'],
    name: '叶月恋',
    center: '-56%',
    mobileHeight: 'min(76%, 123vw)',
    light: '#bda4ed99',
    mesh: {
      hair: [0.19, 0.339, 0.213, 0.376],
      hairEnd: [0.68, 0.785],
      hem: [0.23, 0.87, 0.692, 0.87],
      strength: [0, 0.84, 0.29],
    },
  },
  {
    id: 'shiki',
    blink: {
      loadArt: () => import('../components/game/card-entrance/shiki-blink.png'),
      faces: [
        {
          start: 0.927,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [390 / 1061, 246 / 1483, 108 / 1061, 70 / 1483],
              half: [350 / 1536, 205 / 1024, 345 / 1536, 224 / 1024],
              closed: [350 / 1536, 715 / 1024, 345 / 1536, 224 / 1024],
            },
            {
              target: [544 / 1061, 269 / 1483, 114 / 1061, 68 / 1483],
              half: [817 / 1536, 242 / 1024, 345 / 1536, 206 / 1024],
              closed: [817 / 1536, 752 / 1024, 345 / 1536, 206 / 1024],
            },
          ],
        },
      ],
    },
    loadArt: () => import('../components/game/card-entrance/shiki.png'),
    loadBackdrop: backdrop(
      'shiki-glasshouse',
      () => import('../components/game/card-entrance/shiki-glasshouse.webp')
    ),
    baseCode: entranceCards['shiki'],
    name: '若菜四季',
    center: '-52%',
    mobileHeight: 'min(76%, 126vw)',
    light: '#83c9c599',
    mesh: {
      hair: [0.26, 0.36, 0.12, 0.2],
      hairEnd: [0.29, 0.34],
      rightHair: [0.67, 0.74, 0.12, 0.2, 0.29, 0.34],
      hem: [0.82, 0.96, 0.69, 0.84],
      strength: [0, 0.78, 0.73],
      portraitMotion: {
        start: 0.09,
        duration: 0.508,
        easing: 'smoothstep',
        pivot: [0.489, 0.736],
        blendY: [0.67, 0.87],
        angle: -0.009,
        travel: [-0.002, 0],
        attachedPart: {
          region: [
            [-0.14, 0.356],
            [0.215, 0.361],
            [0.303, 0.398],
            [0.298, 0.48],
            [0.232, 0.543],
            [0.356, 0.705],
            [-0.07, 0.704],
          ],
          feather: 0.022,
          pivot: [0.243, 0.452],
          angles: [-0.059, 0.021],
          start: 0.125,
          duration: 0.57,
          easing: 'smoothstep',
        },
      },
    },
  },
  {
    id: 'next-step-trio',
    blink: {
      loadArt: () => import('../components/game/card-entrance/next-step-trio-blink.png'),
      faces: [
        {
          start: 0.629,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [158 / 1152, 347 / 1366, 87 / 1152, 79 / 1366],
              half: [103 / 1536, 210 / 1024, 214 / 1536, 194 / 1024],
              closed: [103 / 1536, 722 / 1024, 214 / 1536, 194 / 1024],
            },
            {
              target: [283 / 1152, 358 / 1366, 86 / 1152, 81 / 1366],
              half: [419 / 1536, 210 / 1024, 210 / 1536, 198 / 1024],
              closed: [419 / 1536, 722 / 1024, 210 / 1536, 198 / 1024],
            },
          ],
        },
        {
          start: 0.96,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [470 / 1152, 250 / 1366, 94 / 1152, 76 / 1366],
              half: [890 / 1536, 195 / 1024, 217 / 1536, 175 / 1024],
              closed: [890 / 1536, 707 / 1024, 217 / 1536, 175 / 1024],
            },
            {
              target: [608 / 1152, 259 / 1366, 90 / 1152, 77 / 1366],
              half: [1213 / 1536, 196 / 1024, 209 / 1536, 179 / 1024],
              closed: [1213 / 1536, 708 / 1024, 209 / 1536, 179 / 1024],
            },
          ],
        },
      ],
    },
    loadArt: () => import('../components/game/card-entrance/next-step-trio.png'),
    baseCode: entranceCards['next-step-trio'],
    name: '渡边曜&鬼冢夏美&大泽瑠璃乃',
    center: '-50%',
    mobileHeight: 'min(74%, 110vw)',
    loadBackdrop: backdrop(
      'lily-terrace',
      () => import('../components/game/card-entrance/lily-terrace.webp')
    ),
    artAspectRatio: '1152 / 1366',
    nameLayout: 'group',
    light: '#9bcfea88',
    mesh: {
      // The phone, bouquet and shoulders settle as one.
      hair: [0.08, 0.13, 0.29, 0.35],
      hairEnd: [0.4, 0.46],
      hem: [0.85, 0.98, 0.77, 0.86],
      rightHair: [0.91, 0.99, 0.23, 0.31, 0.68, 0.78],
      strength: [0, 0.29, 0.46],
    },
  },
  {
    id: 'hime',
    blink: {
      loadArt: () => import('../components/game/card-entrance/hime-blink.png'),
      faces: [
        {
          start: 0.719,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [332 / 1500, 193 / 1049, 81 / 1500, 65 / 1049],
              half: [634 / 1991, 153 / 789, 280 / 1991, 225 / 789],
              closed: [634 / 1991, 548 / 789, 280 / 1991, 225 / 789],
            },
            {
              target: [445 / 1500, 174 / 1049, 82 / 1500, 65 / 1049],
              half: [1023 / 1991, 104 / 789, 287 / 1991, 228 / 789],
              closed: [1023 / 1991, 500 / 789, 287 / 1991, 228 / 789],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards.hime,
    name: '安养寺姬芽',
    loadArt: () => import('../components/game/card-entrance/hime-layers.png'),
    loadBackdrop: loadMeadow,
    artAspectRatio: '747 / 1049',
    center: '-50%',
    mobileHeight: 'min(76%, 126vw)',
    light: '#eabfc477',
    mesh: {
      hair: [0, 0.01, 0.8, 0.9],
      hairEnd: [0.95, 1],
      rightHair: [0.91, 0.99, 0.49, 0.55, 0.66, 0.71],
      hem: [0.83, 0.98, 0.67, 0.82],
      strength: [0, 1.17, 0.37],
      armLayers: {
        bodyCrop: [0, 0, 0.498, 1],
        armCrop: [0.5, 0, 0.5, 1],
        armPlacement: [0, 0, 1, 1],
        pivot: [0.65, 0.652],
        offset: [0.157, 0.014],
        angles: [-0.23, -0.4],
        start: 0.184,
        duration: 0.578,
        easing: 'smoothstep',
        bodyMotion: { start: 0.057, duration: 0.514, easing: 'smoothstep' },
        bodyPivot: [0.54, 0.7],
        bodyBlendY: [0.7, 0.88],
        bodyAngle: -0.033,
        bodyLift: 0.002,
        rigidBodyFollow: true,
      },
    },
  },
  {
    id: 'lanzhu',
    blink: {
      loadArt: () => import('../components/game/card-entrance/lanzhu-blink.png'),
      faces: [
        {
          start: 0.647,
          close: 0.055,
          hold: 0.055,
          open: 0.11,
          eyes: [
            {
              target: [349 / 1500, 228 / 1049, 80 / 1500, 52 / 1049],
              half: [830 / 2172, 172 / 724, 270 / 2172, 176 / 724],
              closed: [830 / 2172, 519 / 724, 270 / 2172, 176 / 724],
            },
            {
              target: [442 / 1500, 194 / 1049, 72 / 1500, 57 / 1049],
              half: [1135 / 2172, 59 / 724, 260 / 2172, 206 / 724],
              closed: [1135 / 2172, 405 / 724, 260 / 2172, 206 / 724],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards.lanzhu,
    name: '钟岚珠',
    loadArt: () => import('../components/game/card-entrance/lanzhu-layers.png'),
    loadBackdrop: backdrop(
      'crimson-hall',
      () => import('../components/game/card-entrance/crimson-hall.webp')
    ),
    artAspectRatio: '830 / 1050',
    center: '-50%',
    mobileHeight: 'min(76%, 126vw)',
    light: '#e5a6ba77',
    mesh: {
      hair: [0.035, 0.1, 0.48, 0.54],
      hairEnd: [0.62, 0.68],
      rightHair: [0.92, 0.99, 0.44, 0.49, 0.64, 0.7],
      hem: [0.89, 1, 0.65, 0.83],
      strength: [0, 1.1, 0.65],
      armLayers: {
        bodyCrop: [0, 0, 0.552, 1],
        armCrop: [0.795, 0.25, 0.18, 0.33],
        armPlacement: [0.68, 0.25, 0.326, 0.33],
        pivot: [0.85, 0.51],
        offset: [0, 0],
        angles: [-0.46, -0.72],
        start: 0.12,
        duration: 0.609,
        easing: 'smoothstep',
        bodyMotion: { start: 0.035, duration: 0.466, easing: 'smoothstep' },
        bodyPivot: [0.55, 0.57],
        bodyAngle: 0.033,
        bodyLift: 0.003,
        sleeveAnchor: [0.7, 0.36, 0.095],
        armTravelStart: [-0.043, -0.031],
        armTravel: [-0.07, -0.05],
        rigidBodyFollow: true,
      },
    },
  },
  {
    id: 'eli',
    blink: {
      loadArt: () => import('../components/game/card-entrance/eli-blink.png'),
      faces: [
        {
          start: 0.788,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [249 / 1501, 306 / 1047, 88 / 1501, 77 / 1047],
              half: [608 / 1777, 207 / 885, 252 / 1777, 220 / 885],
              closed: [608 / 1777, 621 / 885, 252 / 1777, 220 / 885],
            },
            {
              target: [361 / 1501, 265 / 1047, 130 / 1501, 87 / 1047],
              half: [914 / 1777, 104 / 885, 354 / 1777, 237 / 885],
              closed: [914 / 1777, 518 / 885, 354 / 1777, 237 / 885],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards.eli,
    name: '绚濑绘里',
    loadArt: () => import('../components/game/card-entrance/eli-layers.png'),
    loadBackdrop: backdrop(
      'school-gates',
      () => import('../components/game/card-entrance/school-gates.webp')
    ),
    artAspectRatio: '1050.7 / 1047',
    center: '-50%',
    mobileHeight: 'min(74%, 100vw)',
    light: '#a9d9ef77',
    mesh: {
      hair: [0.18, 0.28, 0.33, 0.42],
      hairEnd: [0.59, 0.66],
      hem: [0.85, 0.98, 0.84, 0.95],
      strength: [0, 0.8, 0.4],
      armLayers: {
        bodyCrop: [0, 0, 0.7, 1],
        armCrop: [0.705, 0.325, 0.29, 0.355],
        armPlacement: [0.552, 0.363, 0.414286, 0.355],
        pivot: [0.62, 0.623],
        offset: [0, 0],
        angles: [0.14, -0.04],
        start: 0.144,
        duration: 0.625,
        easing: 'smoothstep',
        bodyMotion: { start: 0.048, duration: 0.492, easing: 'smoothstep' },
        bodyPivot: [0.55, 0.88],
        bodyBlendY: [0.8, 1.04],
        bodyAngle: -0.029,
        bodyLift: 0.0016,
        rigidBodyFollow: true,
      },
    },
  },
  {
    id: 'honoka',
    blink: {
      loadArt: () => import('../components/game/card-entrance/honoka-blink.png'),
      faces: [
        {
          start: 0.648,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [387 / 1500, 242 / 1049, 83 / 1500, 76 / 1049],
              half: [659 / 1900, 178 / 828, 275 / 1900, 252 / 828],
              closed: [659 / 1900, 566 / 828, 275 / 1900, 252 / 828],
            },
            {
              target: [497 / 1500, 202 / 1049, 75 / 1500, 77 / 1049],
              half: [1035 / 1900, 95 / 828, 254 / 1900, 261 / 828],
              closed: [1035 / 1900, 483 / 828, 254 / 1900, 261 / 828],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards.honoka,
    name: '高坂穗乃果',
    loadArt: () => import('../components/game/card-entrance/honoka-layers.png'),
    loadBackdrop: backdrop(
      'candy-astral',
      () => import('../components/game/card-entrance/candy-astral.webp')
    ),
    artAspectRatio: '1050 / 1049',
    center: '-50%',
    mobileHeight: 'min(74%, 100vw)',
    light: '#e3a2c877',
    mesh: {
      hair: [0.19, 0.29, 0.25, 0.34],
      hairEnd: [0.52, 0.58],
      hem: [0.42, 0.55, 0.73, 0.9],
      strength: [0, 0.581, 0.249],
      armLayers: {
        bodyCrop: [0, 0, 0.7, 1],
        armCrop: [0.74, 0, 0.22, 1],
        armPlacement: [0.581, 0, 0.314286, 1],
        pivot: [0.63, 0.63],
        offset: [0, 0],
        angles: [-0.052, 0.019],
        start: 0.167,
        duration: 0.568,
        easing: 'smoothstep',
        bodyMotion: { start: 0.038, duration: 0.475, easing: 'smoothstep' },
        bodyPivot: [0.51, 0.76],
        bodyBlendY: [0.78, 0.95],
        bodyAngle: -0.014,
        bodyLift: 0.002,
        behindBody: true,
        rigidBodyFollow: true,
        armTravel: [-0.002, -0.006],
      },
    },
  },
  {
    id: 'rin-hanayo',
    blink: {
      loadArt: () => import('../components/game/card-entrance/rin-hanayo-blink.png'),
      faces: [
        {
          start: 0.76,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [303 / 1774, 185 / 887, 98 / 1774, 78 / 887],
              half: [131 / 1414, 199 / 1113, 222 / 1414, 177 / 1113],
              closed: [131 / 1414, 741 / 1113, 222 / 1414, 177 / 1113],
            },
            {
              target: [406 / 1774, 257 / 887, 81 / 1774, 80 / 887],
              half: [376 / 1414, 337 / 1113, 175 / 1414, 173 / 1113],
              closed: [376 / 1414, 879 / 1113, 175 / 1414, 173 / 1113],
            },
          ],
        },
        {
          start: 1.16,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [1163.08 / 1774, 185.61 / 887, 103.84 / 1774, 83.78 / 887],
              half: [765.54 / 1414, 224.87 / 1113, 228.92 / 1414, 185.26 / 1113],
              closed: [765.54 / 1414, 766.87 / 1113, 228.92 / 1414, 185.26 / 1113],
            },
            {
              target: [1268.27 / 1774, 214.89 / 887, 114.46 / 1774, 93.22 / 887],
              half: [1028.74 / 1414, 282.34 / 1113, 252.52 / 1414, 205.32 / 1113],
              closed: [1028.74 / 1414, 824.34 / 1113, 252.52 / 1414, 205.32 / 1113],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['rin-hanayo'],
    name: '星空凛&小泉花阳',
    loadArt: () => import('../components/game/card-entrance/rin-hanayo-layers.png'),
    artAspectRatio: '1150 / 887',
    center: '-50%',
    mobileHeight: 'min(72%, 83vw)',
    nameLayout: 'group',
    light: '#e3c69b77',
    mesh: {
      hair: [0.2, 0.3, 0.24, 0.32],
      hairEnd: [0.43, 0.5],
      hem: [0.45, 0.65, 0.77, 0.9],
      strength: [0, 0.35, 0.35],
      armLayers: {
        bodyCrop: [0, 0, 0.36, 1],
        bodyPlacement: [0, 0, 0.555339, 1],
        armCrop: [0.386, 0, 0.614, 1],
        armPlacement: [0.052, 0, 0.947172, 1],
        // Both figures lean around their shared hand contact, keeping the embrace joined.
        pivot: [0.34, 0.79],
        offset: [0, 0],
        angles: [0.025, -0.018],
        start: 0.08,
        duration: 1.18,
        easing: 'smoothstep',
        bodyPivot: [0.34, 0.79],
        bodyBlendY: [0.86, 1.04],
        bodyAngle: 0.02,
        bodyLift: 0,
        independentBody: true,
      },
    },
  },
  {
    id: 'seras-bp8',
    baseCode: entranceCards['seras-bp8'],
    name: '赛拉丝·柳田·利林费尔德',
    loadArt: () => import('../components/game/card-entrance/seras-bp8.png'),
    center: '-52%',
    mobileHeight: 'min(76%, 111vw)',
    loadBackdrop: backdrop(
      'velour-roses',
      () => import('../components/game/card-entrance/velour-roses.webp')
    ),
    artAspectRatio: '1061 / 1483',
    light: '#c2578066',
    nameLayout: 'long',
    mesh: {
      // Head, cheek hand and the entire held mask share one rigid upper-body settling pose.
      portraitMotion: {
        start: 0.12,
        duration: 0.559,
        easing: 'smoothstep',
        pivot: [0.5, 0.7],
        blendY: [0.68, 0.86],
        angle: -0.024,
        travel: [-0.005, 0],
      },
      // Follow only the loose right hair tips, above the rigid mask and its hand.
      hair: [0, 0.01, 1.01, 1.02],
      hairEnd: [1.03, 1.04],
      rightHair: [0.86, 0.91, 0.14, 0.18, 0.24, 0.27],
      hem: [0.59, 0.83, 0.72, 0.82],
      hemEnd: [0.92, 0.98],
      strength: [0, 0.16, 0.28],
    },
  },
  {
    id: 'seras',
    blink: {
      loadArt: () => import('../components/game/card-entrance/seras-blink.png'),
      faces: [
        {
          start: 0.761,
          close: 0.055,
          hold: 0.069,
          open: 0.131,
          eyes: [
            {
              target: [390 / 1536, 287 / 1024, 103 / 1536, 77 / 1024],
              half: [365 / 1536, 245 / 1024, 358 / 1536, 249 / 1024],
              closed: [365 / 1536, 725 / 1024, 358 / 1536, 249 / 1024],
            },
            {
              target: [516 / 1536, 221 / 1024, 94 / 1536, 83 / 1024],
              half: [860 / 1536, 125 / 1024, 340 / 1536, 290 / 1024],
              closed: [860 / 1536, 605 / 1024, 340 / 1536, 290 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards.seras,
    name: '赛拉丝·柳田·利林费尔德',
    loadArt: () => import('../components/game/card-entrance/seras-layers.png'),
    loadBackdrop: backdrop(
      'seras-arcade',
      () => import('../components/game/card-entrance/seras-arcade.webp')
    ),
    artAspectRatio: '1136.64 / 1024',
    center: '-50%',
    mobileHeight: 'min(74%, 94vw)',
    light: '#d58c9b77',
    nameLayout: 'long',
    mesh: {
      hair: [0.26, 0.33, 0.34, 0.43],
      hairEnd: [0.63, 0.69],
      rightHair: [0.66, 0.74, 0.36, 0.45, 0.62, 0.69],
      hem: [0.75, 0.95, 0.77, 0.9],
      strength: [0, 0.94, 0.29],
      armLayers: {
        bodyCrop: [0, 0, 0.74, 1],
        armCrop: [0.79, 0.34, 0.19, 0.53],
        armPlacement: [0.47, 0.355, 0.231081, 0.477],
        pivot: [0.646, 0.805],
        offset: [0, 0],
        // Keep the support hand near the chin; the upper body leads a small lean.
        angles: [-0.047, 0.013],
        start: 0.109,
        duration: 0.612,
        easing: 'smoothstep',
        bodyMotion: { start: 0.017, duration: 0.502, easing: 'smoothstep' },
        bodyPivot: [0.52, 0.84],
        bodyBlendY: [0.88, 1.06],
        bodyAngle: -0.032,
        bodyLift: 0.001,
        rigidBodyFollow: true,
      },
    },
  },
  {
    id: 'kaho',
    blink: {
      loadArt: () => import('../components/game/card-entrance/kaho-blink.png'),
      faces: [
        {
          start: 0.905,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [359 / 1536, 370 / 1024, 98 / 1536, 101 / 1024],
              half: [355 / 1024, 509 / 1536, 164 / 1024, 176 / 1536],
              closed: [355 / 1024, 1281 / 1536, 164 / 1024, 176 / 1536],
            },
            {
              target: [429 / 1536, 229 / 1024, 89 / 1536, 104 / 1024],
              half: [493 / 1024, 263 / 1536, 166 / 1024, 187 / 1536],
              closed: [493 / 1024, 1037 / 1536, 166 / 1024, 187 / 1536],
            },
          ],
        },
      ],
    },
    mobileSkipPosition: 'below-name',
    baseCode: entranceCards.kaho,
    name: '日野下花帆',
    loadArt: () => import('../components/game/card-entrance/kaho-layers.png'),
    artAspectRatio: '1059.84 / 1137.78',
    center: '-50%',
    mobileHeight: 'min(74%, 105vw)',
    light: '#89c8dd77',
    loadBackdrop: backdrop(
      'kaho-lake',
      () => import('../components/game/card-entrance/kaho-lake.webp')
    ),
    mesh: {
      hair: [0.5, 0.59, 0.43, 0.5],
      hairEnd: [0.6, 0.66],
      rightHair: [0.62, 0.7, 0.26, 0.33, 0.44, 0.5],
      // This atlas includes another face below Kaho's head. Broad hair masks
      // also hit their necklines; keep both faces and necklaces undeformed.
      hem: [0.86, 0.98, 0.9, 0.99],
      strength: [0, 0, 0.3],
      armLayers: {
        bodyCrop: [0, 0, 0.69, 1],
        bodyPlacement: [0, 0.1, 1, 0.9],
        armCrop: [0.7, 0.05, 0.3, 0.24],
        armPlacement: [0.488, 0.067, 0.434783, 0.216],
        pivot: [0.902, 0.226],
        offset: [0, 0],
        angles: [-0.032, 0.079],
        start: 0.115,
        duration: 0.644,
        easing: 'smoothstep',
        bodyMotion: { start: 0.02, duration: 0.512, easing: 'smoothstep' },
        bodyPivot: [0.61, 0.72],
        bodyBlendY: [0.87, 1.02],
        bodyAngle: 0.0135,
        bodyLift: 0.0011,
        rigidBodyFollow: true,
      },
    },
  },
  {
    id: 'rurino',
    blink: {
      loadArt: () => import('../components/game/card-entrance/rurino-blink.png'),
      faces: [
        {
          start: 0.88,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [658 / 1199, 333 / 1312, 124 / 1199, 100 / 1312],
              half: [378 / 1536, 150 / 1024, 328 / 1536, 265 / 1024],
              closed: [378 / 1536, 605 / 1024, 328 / 1536, 265 / 1024],
            },
            {
              target: [820 / 1199, 357 / 1312, 131 / 1199, 101 / 1312],
              half: [838 / 1536, 194 / 1024, 331 / 1536, 255 / 1024],
              closed: [838 / 1536, 647 / 1024, 331 / 1536, 255 / 1024],
            },
          ],
        },
      ],
    },
    mobileSkipPosition: 'below-name',
    baseCode: entranceCards.rurino,
    name: '大泽瑠璃乃',
    loadArt: () => import('../components/game/card-entrance/rurino.png'),
    loadBackdrop: backdrop(
      'petal-well',
      () => import('../components/game/card-entrance/petal-well.webp')
    ),
    artAspectRatio: '1199 / 1312',
    center: '-50%',
    mobileHeight: 'min(76%, 110vw)',
    light: '#b3dfe977',
    mesh: {
      // Keep the face/choker intact; isolate the reaching arm at its loose sleeve.
      hair: [0, 0.01, 0.9, 0.99],
      hairEnd: [0.99, 1],
      rightHair: [0.81, 0.92, 0.27, 0.37, 0.53, 0.59],
      hem: [0.68, 0.74, 0.93, 0.99],
      strength: [0, 1.08, 0.4],
      portraitMotion: {
        start: 0.079,
        duration: 0.508,
        easing: 'smoothstep',
        pivot: [0.6, 0.69],
        blendY: [0.57, 0.76],
        anchorX: [0.28, 0.48],
        angle: -0.047,
        travel: [-0.007, -0.002],
        attachedPart: {
          start: 0.154,
          duration: 0.574,
          easing: 'smoothstep',
          pivot: [0.78, 0.63],
          region: [
            [0.72, 0.59],
            [0.85, 0.59],
            [1.08, 0.74],
            [1.08, 1.04],
            [0.73, 1.04],
            [0.71, 0.72],
          ],
          feather: 0.045,
          angles: [0.176, -0.017],
        },
      },
    },
  },
  {
    id: 'you',
    blink: {
      loadArt: () => import('../components/game/card-entrance/you-blink.png'),
      faces: [
        {
          start: 0.755,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [584 / 1061, 283 / 1483, 99 / 1061, 65 / 1483],
              half: [381 / 1774, 155 / 887, 357 / 1774, 234 / 887],
              closed: [381 / 1774, 598 / 887, 357 / 1774, 234 / 887],
            },
            {
              target: [731 / 1061, 299 / 1483, 96 / 1061, 79 / 1483],
              half: [910 / 1774, 179 / 887, 337 / 1774, 277 / 887],
              closed: [910 / 1774, 622 / 887, 337 / 1774, 277 / 887],
            },
          ],
        },
      ],
    },
    mobileSkipPosition: 'below-name',
    baseCode: entranceCards.you,
    name: '渡边曜',
    loadArt: () => import('../components/game/card-entrance/you.png'),
    loadBackdrop: loadReef,
    artAspectRatio: '1061 / 1483',
    center: '-50%',
    mobileHeight: 'min(76%, 123vw)',
    light: '#9bdbe577',
    mesh: {
      // Head and forehead hand share the torso. The full bottle follows one rigid arm region.
      hair: [0, 1, 0, 1],
      hairEnd: [0, 1],
      hem: [0, 1, 0, 1],
      strength: [0, 0, 0],
      portraitMotion: {
        start: 0.065,
        duration: 0.527,
        easing: 'smoothstep',
        pivot: [0.75, 0.58],
        blendY: [0.47, 0.65],
        fixedCorner: [0.25, 0.4, 0.27, 0.34],
        angle: 0.054,
        travel: [0.008, 0.001],
        attachedPart: {
          start: 0.134,
          duration: 0.526,
          easing: 'smoothstep',
          pivot: [0.755, 0.505],
          region: [
            [0.87, 0.2],
            [1.04, 0.2],
            [1.04, 0.62],
            [0.74, 0.62],
            [0.69, 0.5],
            [0.78, 0.44],
            [0.86, 0.37],
          ],
          feather: 0.018,
          angles: [-0.136, 0],
        },
      },
    },
  },
  {
    id: 'emma',
    blink: {
      loadArt: () => import('../components/game/card-entrance/emma-blink.png'),
      faces: [
        {
          start: 0.686,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [398 / 1024, 282 / 1536, 94 / 1024, 81 / 1536],
              half: [515 / 1774, 169 / 887, 278 / 1774, 240 / 887],
              closed: [515 / 1774, 636 / 887, 278 / 1774, 240 / 887],
            },
            {
              target: [543 / 1024, 307 / 1536, 95 / 1024, 82 / 1536],
              half: [958 / 1774, 187 / 887, 272 / 1774, 222 / 887],
              closed: [958 / 1774, 652 / 887, 272 / 1774, 222 / 887],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards.emma,
    name: '艾玛·维尔德',
    loadArt: () => import('../components/game/card-entrance/emma.png'),
    loadBackdrop: loadBayStage,
    artAspectRatio: '2 / 3',
    center: '-52%',
    mobileHeight: 'min(76%, 125vw)',
    light: '#9ee6b477',
    mesh: {
      hair: [0.3, 0.37, 0.26, 0.29],
      hairEnd: [0.33, 0.36],
      rightHair: [0.65, 0.7, 0.28, 0.31, 0.34, 0.36],
      hem: [0.26, 0.34, 0.67, 0.85],
      strength: [0, 0.94, 0.52],
      portraitMotion: {
        start: 0.069,
        duration: 0.491,
        easing: 'smoothstep',
        pivot: [0.48, 0.64],
        blendY: [0.63, 0.85],
        angle: -0.053,
        travel: [-0.006, -0.002],
        attachedPart: {
          start: 0.193,
          duration: 0.614,
          easing: 'smoothstep',
          pivot: [0.69, 0.56],
          feather: 0.025,
          region: [
            [0.77, 0.34],
            [1.05, 0.34],
            [1.05, 0.66],
            [0.79, 0.69],
            [0.68, 0.61],
            [0.68, 0.56],
          ],
          angles: [0.231, -0.041],
        },
      },
    },
  },
  {
    id: 'festival-trio',
    blink: {
      loadArt: () => import('../components/game/card-entrance/festival-trio-blink.png'),
      faces: [
        {
          start: 0.607,
          close: 0.047,
          hold: 0.028,
          open: 0.093,
          eyes: [
            {
              target: [323 / 1375, 285 / 1144, 81 / 1375, 67 / 1144],
              half: [91 / 1536, 327 / 1024, 158 / 1536, 131 / 1024],
              closed: [91 / 1536, 682 / 1024, 158 / 1536, 131 / 1024],
            },
            {
              target: [432 / 1375, 319 / 1144, 68 / 1375, 63 / 1144],
              half: [345 / 1536, 382 / 1024, 125 / 1536, 116 / 1024],
              closed: [345 / 1536, 737 / 1024, 125 / 1536, 116 / 1024],
            },
          ],
        },
        {
          start: 0.809,
          close: 0.047,
          hold: 0.028,
          open: 0.093,
          eyes: [
            {
              target: [617 / 1375, 281 / 1144, 77 / 1375, 65 / 1144],
              half: [550 / 1536, 353 / 1024, 169 / 1536, 143 / 1024],
              closed: [550 / 1536, 710 / 1024, 169 / 1536, 143 / 1024],
            },
            {
              target: [736 / 1375, 276 / 1144, 80 / 1375, 65 / 1144],
              half: [822 / 1536, 350 / 1024, 160 / 1536, 130 / 1024],
              closed: [822 / 1536, 706 / 1024, 160 / 1536, 130 / 1024],
            },
          ],
        },
        {
          start: 1.043,
          close: 0.047,
          hold: 0.028,
          open: 0.093,
          eyes: [
            {
              target: [930 / 1375, 266 / 1144, 96 / 1375, 96 / 1144],
              half: [1054 / 1536, 335 / 1024, 195 / 1536, 195 / 1024],
              closed: [1054 / 1536, 692 / 1024, 195 / 1536, 195 / 1024],
            },
            {
              target: [1043 / 1375, 267 / 1144, 97 / 1375, 95 / 1144],
              half: [1301 / 1536, 328 / 1024, 204 / 1536, 199 / 1024],
              closed: [1301 / 1536, 685 / 1024, 204 / 1536, 199 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['festival-trio'],
    name: '国木田花丸&优木雪菜&岚千砂都',
    loadArt: () => import('../components/game/card-entrance/festival-trio.png'),
    loadBackdrop: backdrop(
      'night-tide',
      () => import('../components/game/card-entrance/night-tide.webp')
    ),
    artAspectRatio: '1375 / 1144',
    center: '-50%',
    mobileHeight: 'min(70%, 78vw)',
    nameLayout: 'group',
    mobileSkipPosition: 'below-name',
    light: '#f7d88377',
    mesh: {
      attachedPart: {
        start: 0.124,
        duration: 0.523,
        easing: 'smoothstep',
        pivot: [0.107, 0.173],
        feather: 0.01,
        region: [
          [-0.1, -0.1],
          [0.145, -0.1],
          [0.145, 0.18],
          [-0.1, 0.18],
        ],
        angles: [0, 0.237],
      },
      // Raise just the waving hand. The three faces stay on the same plane.
      hair: [0.12, 0.2, 0.32, 0.38],
      hairEnd: [0.57, 0.65],
      rightHair: [0.92, 0.97, 0.31, 0.37, 0.48, 0.55],
      hem: [0.12, 0.28, 0.76, 0.95],
      strength: [0, 0.241, 0.12],
    },
  },
  {
    id: 'shizuku',
    blink: {
      loadArt: () => import('../components/game/card-entrance/shizuku-blink.png'),
      faces: [
        {
          start: 0.723,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [394 / 1061, 286 / 1483, 92 / 1061, 77 / 1483],
              half: [547 / 1774, 176 / 887, 246 / 1774, 206 / 887],
              closed: [547 / 1774, 621 / 887, 246 / 1774, 206 / 887],
            },
            {
              target: [539 / 1061, 301 / 1483, 93 / 1061, 78 / 1483],
              half: [991 / 1774, 197 / 887, 258 / 1774, 216 / 887],
              closed: [991 / 1774, 642 / 887, 258 / 1774, 216 / 887],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards.shizuku,
    name: '樱坂雫',
    loadArt: () => import('../components/game/card-entrance/shizuku.png'),
    loadBackdrop: backdrop(
      'azure-wings',
      () => import('../components/game/card-entrance/azure-wings.webp')
    ),
    artAspectRatio: '1061 / 1483',
    center: '-51%',
    mobileHeight: 'min(77%, 111vw)',
    mobileSkipPosition: 'below-name',
    light: '#8bc7ed77',
    mesh: {
      hair: [0.23, 0.34, 0.37, 0.46],
      hairEnd: [0.64, 0.71],
      rightHair: [0.73, 0.85, 0.27, 0.37, 0.54, 0.61],
      hem: [0.37, 0.56, 0.65, 0.8],
      strength: [0, 1.12, 0.2],
      portraitMotion: {
        start: 0.103,
        duration: 0.581,
        easing: 'smoothstep',
        pivot: [0.55, 0.66],
        blendY: [0.6, 0.8],
        angle: -0.024,
        travel: [-0.004, -0.001],
        attachedPart: {
          start: 0.27,
          duration: 0.559,
          easing: 'smoothstep',
          pivot: [0.68, 0.42],
          feather: 0.024,
          region: [
            [0.65, 0.41],
            [0.76, 0.4],
            [1.04, 0.63],
            [1.04, 0.79],
            [0.78, 0.79],
            [0.7, 0.56],
          ],
          angles: [0.041, 0],
        },
      },
    },
  },
  {
    id: 'kinako',
    blink: {
      loadArt: () => import('../components/game/card-entrance/kinako-blink.png'),
      faces: [
        {
          start: 0.612,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [594 / 1061, 478 / 1483, 72 / 1061, 60 / 1483],
              half: [553 / 1774, 230 / 887, 230 / 1774, 190 / 887],
              closed: [553 / 1774, 674 / 887, 230 / 1774, 190 / 887],
            },
            {
              target: [673 / 1061, 455 / 1483, 88 / 1061, 72 / 1483],
              half: [890 / 1774, 147 / 887, 291 / 1774, 238 / 887],
              closed: [890 / 1774, 590 / 887, 291 / 1774, 238 / 887],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards.kinako,
    name: '樱小路希奈子',
    loadArt: () => import('../components/game/card-entrance/kinako.png'),
    loadBackdrop: loadReef,
    artAspectRatio: '1061 / 1483',
    center: '-51%',
    mobileHeight: 'min(74%, 110vw)',
    mobileSkipPosition: 'below-name',
    light: '#f8d86f77',
    mesh: {
      hair: [0, 0.01, 0.9, 0.99],
      hairEnd: [0.99, 1],
      rightHair: [0.83, 0.91, 0.43, 0.46, 0.55, 0.58],
      hem: [0, 1, 0, 1],
      strength: [0, 1.27, 0],
      portraitMotion: {
        start: 0.036,
        duration: 0.476,
        easing: 'smoothstep',
        pivot: [0.65, 0.59],
        blendY: [0.53, 0.69],
        fixedCorner: [0.49, 0.57, 0.32, 0.37],
        angle: 0.049,
        travel: [0.01, -0.002],
        attachedPart: {
          start: 0.113,
          duration: 0.57,
          easing: 'smoothstep',
          pivot: [0.76, 0.57],
          feather: 0.018,
          region: [
            [0.78, 0.54],
            [1.04, 0.52],
            [1.04, 0.68],
            [0.76, 0.69],
            [0.71, 0.62],
          ],
          angles: [-0.193, 0.012],
        },
      },
    },
  },
  {
    id: 'mei',
    baseCode: entranceCards.mei,
    name: '米女芽衣',
    loadArt: () => import('../components/game/card-entrance/mei.png'),
    loadBackdrop: backdrop(
      'palm-cove',
      () => import('../components/game/card-entrance/palm-cove.webp')
    ),
    artAspectRatio: '1061 / 1483',
    center: '-51%',
    mobileHeight: 'min(77%, 110vw)',
    light: '#edb49477',
    mesh: {
      // The left-side hair mask would cross the gripping hand and glass stem.
      // Leave that side rigid with the torso; only the right loose lock follows.
      // Preserve the existing wink and the independent invitation gesture.
      hair: [0, 0.01, 0.9, 0.99],
      hairEnd: [1, 1.01],
      rightHair: [0.79, 0.87, 0.25, 0.28, 0.34, 0.37],
      hem: [0, 1, 0, 1],
      strength: [0, 0.8, 0],
      portraitMotion: {
        start: 0.073,
        duration: 0.462,
        easing: 'smoothstep',
        pivot: [0.48, 0.61],
        blendY: [0.6, 0.78],
        angle: 0.046,
        travel: [0.006, -0.002],
        attachedPart: {
          start: 0.233,
          duration: 0.511,
          easing: 'smoothstep',
          pivot: [0.66, 0.33],
          feather: 0.025,
          region: [
            [0.62, 0.3],
            [0.78, 0.31],
            [1.02, 0.4],
            [1.03, 0.63],
            [0.7, 0.63],
            [0.59, 0.45],
          ],
          angles: [0.152, -0.063],
        },
      },
    },
  },
  {
    id: 'maki',
    blink: {
      loadArt: () => import('../components/game/card-entrance/maki-blink.png'),
      faces: [
        {
          start: 0.835,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [414 / 1062, 265 / 1482, 101 / 1062, 70 / 1482],
              half: [238 / 1247, 353 / 1261, 281 / 1247, 195 / 1261],
              closed: [238 / 1247, 946 / 1261, 281 / 1247, 195 / 1261],
            },
            {
              target: [563 / 1062, 223 / 1482, 104 / 1062, 73 / 1482],
              half: [713 / 1247, 237 / 1261, 307 / 1247, 215 / 1261],
              closed: [713 / 1247, 828 / 1261, 307 / 1247, 215 / 1261],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards.maki,
    name: '西木野真姬',
    loadArt: () => import('../components/game/card-entrance/maki.png'),
    artAspectRatio: '1062 / 1482',
    center: '-50%',
    mobileHeight: 'min(75%, 108vw)',
    light: '#dfa3bc77',
    loadBackdrop: backdrop(
      'maki-harbor',
      () => import('../components/game/card-entrance/maki-harbor.webp')
    ),
    mesh: {
      // Keep glass/table stationary; the cheek and touching hand lean together.
      hair: [0, 0.01, 0.9, 0.99],
      hairEnd: [0.99, 1],
      rightHair: [0.7, 0.77, 0.27, 0.29, 0.33, 0.36],
      hem: [0, 1, 0, 1],
      strength: [0, 0.44, 0],
      portraitMotion: {
        start: 0.175,
        duration: 0.64,
        easing: 'smoothstep',
        pivot: [0.5, 0.39],
        blendY: [0.316, 0.405],
        angle: -0.017,
        travel: [-0.003, 0],
      },
    },
  },
  {
    id: 'hime-bp6',
    blink: {
      loadArt: () => import('../components/game/card-entrance/hime-bp6-blink.png'),
      faces: [
        {
          start: 0.82,
          close: 0.055,
          hold: 0.035,
          open: 0.11,
          eyes: [
            {
              target: [351 / 2168, 208 / 725, 67 / 2168, 62 / 725],
              half: [513 / 1774, 148 / 887, 335 / 1774, 280 / 887],
              closed: [513 / 1774, 590 / 887, 335 / 1774, 280 / 887],
            },
            {
              target: [458 / 2168, 175 / 725, 69 / 2168, 62 / 725],
              half: [963 / 1774, 47 / 887, 343 / 1774, 300 / 887],
              closed: [963 / 1774, 489 / 887, 343 / 1774, 300 / 887],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['hime-bp6'],
    name: '安养寺姬芽',
    loadArt: () => import('../components/game/card-entrance/hime-bp6-layers.png'),
    loadBackdrop: backdrop(
      'parfait-room',
      () => import('../components/game/card-entrance/parfait-room.webp')
    ),
    artAspectRatio: '900 / 925',
    center: '-50%',
    mobileHeight: 'min(74%, 92vw)',
    mobileSkipPosition: 'below-name',
    light: '#edb9d777',
    mesh: {
      hair: [0.16, 0.3, 0.52, 0.64],
      hairEnd: [0.85, 0.98],
      hem: [0, 1, 0, 1],
      strength: [0, 1.1, 0],
      armLayers: {
        bodyCrop: [0, 0, 800 / 2168, 1],
        bodyPlacement: [0, 0, 800 / 900, 725 / 925],
        armCrop: [865 / 2168, 0, 350 / 2168, 1],
        armPlacement: [0.62, 0.05, 350 / 900, 725 / 925],
        pivot: [0.8, 0.74],
        offset: [0, 0],
        angles: [0.044, -0.195],
        armTravel: [-0.015, -0.015],
        sleeveAnchor: [0.8, 0.74, 0.12],
        rigidBodyFollow: true,
        start: 0.222,
        duration: 0.609,
        easing: 'smoothstep',
        bodyMotion: { start: 0.074, duration: 0.564, easing: 'smoothstep' },
        bodyPivot: [0.52, 0.56],
        bodyBlendY: [0.6, 0.8],
        bodyAngle: 0.032,
        bodyLift: 0.003,
        foreground: {
          crop: [1300 / 2168, 0, 868 / 2168, 1],
          placement: [-0.04, 0.216, 868 / 900, 725 / 925],
        },
      },
    },
  },
  {
    id: 'nico-bp9',
    baseCode: entranceCards['nico-bp9'],
    name: '矢泽日香',
    loadArt: () => import('../components/game/card-entrance/nico-bp9.webp'),
    loadBackdrop: backdrop(
      'twilight-deck',
      () => import('../components/game/card-entrance/twilight-deck.webp')
    ),
    artAspectRatio: '862 / 1197',
    center: '-50%',
    mobileHeight: 'min(75%, 108vw)',
    light: '#ff7aaf80',
    // Keep the wink, crossed hands and cap rigid. Only the loose right
    // ponytail and the skirt follow the breeze on deck.
    mesh: {
      hair: [0.724, 0.216, 0.954, 0.417],
      hairEnd: [0.85, 0.395],
      hem: [0.13, 0.72, 0.94, 0.984],
      strength: [0.55, 0, 0.65],
    },
  },
  {
    id: 'nico',
    baseCode: entranceCards.nico,
    name: '矢泽日香',
    loadArt: () => import('../components/game/card-entrance/nico.png'),
    loadBackdrop: loadBayStage,
    artAspectRatio: '1062 / 1482',
    center: '-50%',
    mobileHeight: 'min(75%, 108vw)',
    light: '#f2a4cf77',
    mesh: {
      // Original wink stays intact. Shoulder ruffle and the overlapping left arm
      // follow the torso together; an independent arm mask shears the shoulder.
      hair: [0, 0.01, 0.9, 1],
      hairEnd: [0.99, 1],
      hem: [0.55, 0.82, 0.72, 0.94],
      strength: [0, 0, 1.155],
      portraitMotion: {
        start: 0.056,
        duration: 0.398,
        easing: 'smoothstep',
        pivot: [0.51, 0.64],
        blendY: [0.67, 0.87],
        angle: -0.033,
        travel: [0.003, 0],
      },
    },
  },
  {
    id: 'kotori',
    baseCode: entranceCards.kotori,
    name: '南琴梨',
    loadArt: () => import('../components/game/card-entrance/kotori.png'),
    loadBackdrop: backdrop(
      'orchard-hill',
      () => import('../components/game/card-entrance/orchard-hill.webp')
    ),
    artAspectRatio: '1062 / 1482',
    center: '-50%',
    mobileHeight: 'min(76%, 108vw)',
    light: '#eed28c77',
    mesh: {
      // Only the far-left trailing locks; exclude the sleeve, hand and alpaca.
      hair: [0.17, 0.28, 0.37, 0.43],
      hairEnd: [0.51, 0.57],
      hem: [0.2, 0.45, 0.68, 0.84],
      strength: [0, 1.47, 0.329],
      portraitMotion: {
        start: 0.097,
        duration: 0.557,
        easing: 'smoothstep',
        pivot: [0.61, 0.58],
        blendY: [0.62, 0.83],
        angle: 0.042,
        travel: [0.007, 0.001],
      },
    },
  },
  {
    id: 'riko',
    baseCode: entranceCards.riko,
    name: '樱内梨子',
    loadArt: () => import('../components/game/card-entrance/riko.png'),
    loadBackdrop: backdrop(
      'dawn-sheets',
      () => import('../components/game/card-entrance/dawn-sheets.webp')
    ),
    artAspectRatio: '1062 / 1482',
    center: '-50%',
    mobileHeight: 'min(76%, 108vw)',
    light: '#dfa8c477',
    mesh: {
      // Sleeping contacts stay fixed: head, crossed hands, hair, pillow and outline.
      // Chest is behind the arms; only the interior abdominal blanket breathes.
      hair: [0, 1, 0, 1],
      hairEnd: [0.99, 1],
      hem: [0, 1, 0, 1],
      strength: [0, 0, 0],
      clothBreath: {
        region: [0.415, 0.568, 0.14, 0.052],
        travel: [-0.0015, -0.002],
        start: 0.15,
        duration: 2.4,
      },
    },
  },
  {
    blink: {
      loadArt: () => import('../components/game/card-entrance/nozomi-blink.png'),
      faces: [
        {
          start: 0.72,
          close: 0.065,
          hold: 0.036,
          open: 0.119,
          eyes: [
            {
              // Crop below the atlas eyebrows; keep portrait brows and bangs untouched.
              target: [446 / 1062, 228 / 1482, 152 / 1062, 114 / 1482],
              half: [279 / 1536, 222 / 1024, 483 / 1536, 292 / 1024],
              closed: [279 / 1536, 700 / 1024, 483 / 1536, 292 / 1024],
            },
            {
              target: [598 / 1062, 212 / 1482, 156 / 1062, 123 / 1482],
              half: [763 / 1536, 175 / 1024, 546 / 1536, 269 / 1024],
              closed: [763 / 1536, 653 / 1024, 546 / 1536, 269 / 1024],
            },
          ],
        },
      ],
    },
    id: 'nozomi',
    baseCode: entranceCards.nozomi,
    name: '东条希',
    loadArt: () => import('../components/game/card-entrance/nozomi.png'),
    loadBackdrop: loadBayStage,
    artAspectRatio: '1062 / 1482',
    center: '-50%',
    mobileHeight: 'min(76%, 108vw)',
    light: '#ba9de177',
    mesh: {
      // Outer ponytail tips only; no forearm, glove, neck or bracelet in the masks.
      hair: [0.12, 0.2, 0.49, 0.55],
      hairEnd: [0.63, 0.68],
      rightHair: [0.9, 0.96, 0.58, 0.63, 0.8, 0.89],
      hem: [0.3, 0.6, 0.79, 0.97],
      strength: [0, 1.23, 0.65],
      portraitMotion: {
        start: 0.122,
        duration: 0.542,
        easing: 'smoothstep',
        pivot: [0.53, 0.61],
        blendY: [0.65, 0.84],
        angle: -0.014,
        travel: [0.002, -0.005],
      },
    },
  },
  {
    blink: {
      loadArt: () => import('../components/game/card-entrance/hanayo-blink.png'),
      faces: [
        {
          start: 0.866,
          close: 0.06,
          hold: 0.035,
          open: 0.105,
          eyes: [
            {
              target: [409 / 1062, 210 / 1482, 132 / 1062, 113 / 1482],
              half: [448 / 1774, 150 / 887, 385 / 1774, 270 / 887],
              closed: [448 / 1774, 557 / 887, 385 / 1774, 270 / 887],
            },
            {
              target: [585 / 1062, 218 / 1482, 120 / 1062, 105 / 1482],
              half: [965 / 1774, 155 / 887, 350 / 1774, 245 / 887],
              closed: [965 / 1774, 562 / 887, 350 / 1774, 245 / 887],
            },
          ],
        },
      ],
    },
    id: 'hanayo',
    baseCode: entranceCards.hanayo,
    name: '小泉花阳',
    loadArt: () => import('../components/game/card-entrance/hanayo.png'),
    loadBackdrop: loadBayStage,
    artAspectRatio: '1062 / 1482',
    center: '-50%',
    mobileHeight: 'min(76%, 108vw)',
    mobileSkipPosition: 'below-name',
    light: '#cce0a377',
    mesh: {
      // The crossed arm stays intact under the chin; articulate only the full glove
      // around its cuff. A wider arm mask would sweep through the cheek.
      hair: [0, 1, 0, 1],
      hairEnd: [0.99, 1],
      hem: [0.28, 0.55, 0.78, 0.96],
      strength: [0, 0, 1.24],
      portraitMotion: {
        start: 0.016,
        duration: 0.476,
        easing: 'smoothstep',
        pivot: [0.53, 0.61],
        blendY: [0.77, 0.94],
        angle: 0.021,
        travel: [0.001, -0.001],
        attachedPart: {
          start: 0.112,
          duration: 0.471,
          easing: 'smoothstep',
          pivot: [0.79, 0.3],
          feather: 0.012,
          region: [
            [0.755, 0.254],
            [0.82, 0.11],
            [1.07, 0.09],
            [1.08, 0.34],
            [0.77, 0.345],
          ],
          angles: [0.095, -0.04],
        },
      },
    },
  },
  {
    id: 'sumire-double',
    baseCode: entranceCards['sumire-double'],
    name: '平安名堇',
    loadArt: () => import('../components/game/card-entrance/sumire-double.png'),
    loadBackdrop: backdrop(
      'galaxy-pier',
      () => import('../components/game/card-entrance/galaxy-pier.webp')
    ),
    artAspectRatio: '1061 / 1483',
    center: '-50%',
    mobileHeight: '68vh',
    light: '#aaf48b99',
    mesh: {
      // One stage lean: the face and both hands stay with the upper body.
      // Only the outer curls trail; the palm overlapping the hair is excluded.
      hair: [0.11, 0.19, 0.25, 0.32],
      hairEnd: [0.43, 0.49],
      rightHair: [0.82, 0.9, 0.18, 0.24, 0.32, 0.36],
      hem: [0.22, 0.43, 0.56, 0.64],
      hemEnd: [0.7, 0.78],
      strength: [0, 1.86, 0.64],
      portraitMotion: {
        pivot: [0.56, 0.59],
        blendY: [0.56, 0.77],
        angle: 0.039,
        travel: [0.003, -0.001],
        start: 0.092,
        duration: 0.607,
        easing: 'smoothstep',
      },
    },
  },
  {
    id: 'chisato-natsumi',
    blink: {
      loadArt: () => import('../components/game/card-entrance/chisato-natsumi-blink.png'),
      faces: [
        {
          start: 0.624,
          close: 0.055,
          hold: 0.04,
          open: 0.12,
          eyes: [
            {
              target: [529 / 1061, 312 / 1483, 113 / 1061, 122 / 1483],
              half: [315 / 1536, 150 / 1024, 325 / 1536, 265 / 1024],
              closed: [315 / 1536, 660 / 1024, 325 / 1536, 265 / 1024],
            },
            {
              target: [687 / 1061, 340 / 1483, 134 / 1061, 150 / 1483],
              half: [770 / 1536, 297 / 1024, 338 / 1536, 206 / 1024],
              closed: [770 / 1536, 807 / 1024, 338 / 1536, 206 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['chisato-natsumi'],
    name: '岚千砂都＆鬼冢夏美',
    loadArt: () => import('../components/game/card-entrance/chisato-natsumi.png'),
    loadBackdrop: backdrop(
      'summer-scoop',
      () => import('../components/game/card-entrance/summer-scoop.webp')
    ),
    artAspectRatio: '1061 / 1483',
    center: '-50%',
    mobileHeight: '61vh',
    light: '#ffb6d799',
    nameLayout: 'group',
    mesh: {
      // Cheek contact and interlaced hands share the same rigid upper pose.
      // Soft follow is confined to Natsumi's outer tips and Chisato's ribbons.
      hair: [0.13, 0.24, 0.41, 0.49],
      hairEnd: [0.61, 0.69],
      rightHair: [0.89, 0.96, 0.41, 0.49, 0.58, 0.65],
      hem: [0, 1, 0, 1],
      strength: [0, 1.041, 0],
      portraitMotion: {
        pivot: [0.55, 0.87],
        blendY: [0.85, 0.98],
        angle: -0.021,
        travel: [-0.003, -0.001],
        start: 0.082,
        duration: 0.588,
        easing: 'smoothstep',
      },
    },
  },
  {
    id: 'kanan-mari',
    blink: {
      loadArt: () => import('../components/game/card-entrance/kanan-mari-blink.png'),
      faces: [
        {
          start: 0.833,
          close: 0.055,
          hold: 0.04,
          open: 0.12,
          eyes: [
            {
              target: [298 / 1062, 298 / 1480, 111 / 1062, 80 / 1480],
              half: [351 / 1536, 245 / 1024, 390 / 1536, 190 / 1024],
              closed: [351 / 1536, 731 / 1024, 390 / 1536, 190 / 1024],
            },
            {
              target: [434 / 1062, 273 / 1480, 97 / 1062, 80 / 1480],
              half: [912 / 1536, 196 / 1024, 333 / 1536, 188 / 1024],
              closed: [912 / 1536, 682 / 1024, 333 / 1536, 188 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['kanan-mari'],
    name: '松浦果南＆小原鞠莉',
    loadArt: () => import('../components/game/card-entrance/kanan-mari.png'),
    center: '-50%',
    mobileHeight: '66vh',
    light: '#a5e1f599',
    nameLayout: 'group',
    loadBackdrop: backdrop(
      'kanan-mari-winter',
      () => import('../components/game/card-entrance/kanan-mari-winter.webp')
    ),
    mesh: {
      // Heads, shoulder contact, the complete gift and gripping hands move together.
      // The only torso blend is below the gloves, across the soft skirt fabric.
      hair: [0.1, 0.23, 0.27, 0.36],
      hairEnd: [0.44, 0.51],
      rightHair: [0.89, 0.97, 0.18, 0.25, 0.32, 0.38],
      hem: [0.14, 0.29, 0.76, 0.82],
      hemEnd: [0.87, 0.94],
      strength: [0, 1.4, 0.77],
      portraitMotion: {
        pivot: [0.54, 0.8],
        blendY: [0.8, 0.96],
        angle: 0.015,
        travel: [0.003, 0],
        start: 0.025,
        duration: 0.512,
        easing: 'smoothstep',
      },
    },
  },
  {
    id: 'mia',
    baseCode: entranceCards.mia,
    name: '米娅·泰勒',
    mobileSkipPosition: 'below-name',
    loadArt: () => import('../components/game/card-entrance/mia.png'),
    center: '-50%',
    mobileHeight: 'min(76%, 108vw)',
    artAspectRatio: '1061 / 1483',
    light: '#a3e8cb77',
    mesh: {
      hair: [0.28, 0.4, 0.26, 0.3],
      hairEnd: [0.33, 0.36],
      hem: [0.07, 0.23, 0.58, 0.7],
      hemEnd: [0.89, 0.94],
      strength: [0, 0.35, 0.45],
      portraitMotion: {
        start: 0.15,
        duration: 1.12,
        easing: 'smoothstep',
        pivot: [0.53, 0.84],
        blendY: [0.85, 0.98],
        angle: -0.028,
        travel: [-0.002, -0.001],
        // Complete forearm, grip and water pistol; transition crosses only loose sleeve fabric.
        attachedPart: {
          region: [
            [0.7, 0.03],
            [1.08, 0.03],
            [1.08, 0.86],
            [0.8, 0.8],
            [0.79, 0.48],
            [0.69, 0.38],
          ],
          feather: 0.03,
          pivot: [0.78, 0.43],
          angles: [0, -0.055],
          start: 0.35,
          duration: 0.98,
          easing: 'smoothstep',
        },
      },
    },
  },
  {
    id: 'rina',
    blink: {
      loadArt: () => import('../components/game/card-entrance/rina-blink.png'),
      faces: [
        {
          start: 0.651,
          close: 0.055,
          hold: 0.04,
          open: 0.11,
          eyes: [
            {
              target: [467 / 1060, 286 / 1484, 101 / 1060, 92 / 1484],
              half: [160 / 1536, 140 / 1024, 400 / 1536, 300 / 1024],
              closed: [160 / 1536, 652 / 1024, 400 / 1536, 300 / 1024],
            },
            {
              target: [613 / 1060, 336 / 1484, 92 / 1060, 93 / 1484],
              half: [985 / 1536, 235 / 1024, 370 / 1536, 300 / 1024],
              closed: [985 / 1536, 747 / 1024, 370 / 1536, 300 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards.rina,
    name: '天王寺璃奈',
    loadArt: () => import('../components/game/card-entrance/rina.png'),
    center: '-50%',
    mobileHeight: 'min(76%, 110vw)',
    loadBackdrop: backdrop(
      'pastel-terminal',
      () => import('../components/game/card-entrance/pastel-terminal.webp')
    ),
    artAspectRatio: '1060 / 1484',
    light: '#cbb5fa88',
    mesh: {
      hair: [0.28, 0.38, 0.27, 0.31],
      hairEnd: [0.33, 0.35],
      hem: [0.22, 0.38, 0.67, 0.78],
      hemEnd: [0.96, 1],
      strength: [0, 0.25, 0.55],
      portraitMotion: {
        start: 0.126,
        duration: 0.533,
        easing: 'smoothstep',
        pivot: [0.5, 0.72],
        blendY: [0.7, 0.96],
        angle: 0.024,
        travel: [0.002, 0],
        // The raised hand and entire sleeve stay together; blend only at the cloth shoulder.
        attachedPart: {
          region: [
            [0, 0.25],
            [0.34, 0.25],
            [0.39, 0.33],
            [0.39, 0.52],
            [0.28, 0.6],
            [0, 0.6],
          ],
          feather: 0.025,
          pivot: [0.37, 0.37],
          angles: [0, -0.051],
          start: 0.27,
          duration: 0.544,
          easing: 'smoothstep',
        },
      },
    },
  },
  {
    id: 'umi',
    blink: {
      loadArt: () => import('../components/game/card-entrance/umi-blink.png'),
      faces: [
        {
          start: 1.012,
          close: 0.055,
          hold: 0.04,
          open: 0.11,
          eyes: [
            {
              target: [440 / 1060, 223 / 1484, 107 / 1060, 82 / 1484],
              half: [210 / 1536, 145 / 1024, 390 / 1536, 265 / 1024],
              closed: [210 / 1536, 650 / 1024, 390 / 1536, 265 / 1024],
            },
            {
              target: [588 / 1060, 252 / 1484, 92 / 1060, 72 / 1484],
              half: [970 / 1536, 195 / 1024, 330 / 1536, 260 / 1024],
              closed: [970 / 1536, 705 / 1024, 330 / 1536, 260 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['umi'],
    name: '园田海未',
    loadArt: () => import('../components/game/card-entrance/umi.png'),
    center: '-50%',
    mobileHeight: 'min(76%, 110vw)',
    artAspectRatio: '1060 / 1484',
    light: '#afdfff88',
    loadBackdrop: loadCloudCourt,
    mesh: {
      hair: [0.19, 0.3, 0.49, 0.53],
      hairEnd: [0.63, 0.69],
      hem: [0.2, 0.35, 0.7, 0.8],
      hemEnd: [0.9, 0.93],
      strength: [0, 1.07, 1.13],
      portraitMotion: {
        start: 0.025,
        duration: 0.528,
        easing: 'smoothstep',
        pivot: [0.53, 0.72],
        blendY: [0.8, 0.98],
        angle: -0.016,
        travel: [0.003, 0],
      },
      rightHair: [0.86, 0.94, 0.5, 0.53, 0.64, 0.69],
    },
  },
  {
    id: 'kanon',
    baseCode: entranceCards['kanon'],
    name: '涩谷香音',
    loadArt: () => import('../components/game/card-entrance/kanon.png'),
    loadBackdrop: backdrop(
      'kanon-rooftop',
      () => import('../components/game/card-entrance/kanon-rooftop.webp')
    ),
    center: '-50%',
    mobileHeight: 'min(76%, 110vw)',
    artAspectRatio: '1060 / 1484',
    light: '#ffc58988',
    mesh: {
      hair: [0.23, 0.31, 0.27, 0.3],
      hairEnd: [0.32, 0.34],
      hem: [0.18, 0.29, 0.69, 0.78],
      hemEnd: [0.91, 0.94],
      strength: [0, 1.42, 1.18],
      portraitMotion: {
        start: 0.011,
        duration: 0.435,
        easing: 'smoothstep',
        pivot: [0.49, 0.72],
        blendY: [0.82, 0.98],
        angle: 0.019,
        travel: [0.002, 0],
        attachedPart: {
          region: [
            [0.58, 0.31],
            [1.1, 0.31],
            [1.1, 0.64],
            [0.83, 0.64],
            [0.71, 0.49],
            [0.58, 0.42],
          ],
          pivot: [0.64, 0.38],
          angles: [0.051, -0.036],
          start: 0.082,
          duration: 0.416,
          easing: 'smoothstep',
          feather: 0.025,
        },
      },
      rightHair: [0.75, 0.83, 0.17, 0.21, 0.29, 0.32],
    },
    mobileSkipPosition: 'below-name',
  },
  {
    id: 'tomari',
    blink: {
      loadArt: () => import('../components/game/card-entrance/tomari-blink.png'),
      faces: [
        {
          start: 0.62,
          close: 0.055,
          hold: 0.04,
          open: 0.11,
          eyes: [
            {
              target: [384 / 1061, 231 / 1483, 75 / 1061, 74 / 1483],
              half: [210 / 1536, 213 / 1024, 360 / 1536, 250 / 1024],
              closed: [210 / 1536, 725 / 1024, 360 / 1536, 250 / 1024],
            },
            {
              target: [492 / 1061, 219 / 1483, 112 / 1061, 80 / 1483],
              half: [950 / 1536, 203 / 1024, 395 / 1536, 265 / 1024],
              closed: [950 / 1536, 715 / 1024, 395 / 1536, 265 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['tomari'],
    name: '鬼冢冬毬',
    loadArt: () => import('../components/game/card-entrance/tomari.png'),
    loadBackdrop: backdrop(
      'tomari-station',
      () => import('../components/game/card-entrance/tomari-station.webp')
    ),
    center: '-50%',
    mobileHeight: 'min(76%, 110vw)',
    artAspectRatio: '1061 / 1483',
    light: '#9de1db88',
    mesh: {
      hair: [0.11, 0.22, 0.14, 0.18],
      hairEnd: [0.23, 0.25],
      hem: [0.3, 0.42, 0.72, 0.8],
      hemEnd: [0.9, 0.94],
      strength: [0, 0.33, 0.42],
      portraitMotion: {
        start: 0.04,
        duration: 0.482,
        easing: 'smoothstep',
        pivot: [0.44, 0.68],
        blendY: [0.67, 0.94],
        angle: -0.012,
        travel: [-0.002, 0.001],
        attachedPart: {
          region: [
            [0.7, 0.11],
            [1, 0.11],
            [1, 0.4],
            [0.74, 0.4],
            [0.74, 0.26],
            [0.69, 0.21],
          ],
          pivot: [0.74, 0.2],
          angles: [0.024, -0.025],
          start: 0.176,
          duration: 0.517,
          easing: 'smoothstep',
          feather: 0.018,
        },
      },
      clothBreath: {
        region: [0.847, 0.828, 0.148, 0.091],
        travel: [0.002, -0.016],
        start: 0.224,
        duration: 1.052,
      },
    },
  },
  {
    id: 'kasumi',
    blink: {
      loadArt: () => import('../components/game/card-entrance/kasumi-blink.png'),
      faces: [
        {
          start: 0.697,
          close: 0.055,
          hold: 0.055,
          open: 0.11,
          eyes: [
            {
              target: [397 / 1060, 322 / 1484, 94 / 1060, 85 / 1484],
              half: [230 / 1536, 190 / 1024, 360 / 1536, 265 / 1024],
              closed: [230 / 1536, 702 / 1024, 360 / 1536, 265 / 1024],
            },
            {
              target: [534 / 1060, 291 / 1484, 97 / 1060, 85 / 1484],
              half: [995 / 1536, 185 / 1024, 345 / 1536, 270 / 1024],
              closed: [995 / 1536, 697 / 1024, 345 / 1536, 270 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['kasumi'],
    name: '中须霞',
    loadArt: () => import('../components/game/card-entrance/kasumi.png'),
    center: '-50%',
    mobileHeight: 'min(76%, 110vw)',
    loadBackdrop: backdrop(
      'kasumi-gallery',
      () => import('../components/game/card-entrance/kasumi-gallery.webp')
    ),
    artAspectRatio: '1060 / 1484',
    light: '#ffc58a88',
    mesh: {
      hair: [0.3, 0.35, 0.28, 0.31],
      hairEnd: [0.34, 0.36],
      hem: [0.17, 0.3, 0.68, 0.78],
      hemEnd: [0.96, 1],
      strength: [0, 0.22, 0.39],
      portraitMotion: {
        start: 0.06,
        duration: 0.519,
        easing: 'smoothstep',
        pivot: [0.512, 0.57],
        blendY: [0.592, 0.744],
        angle: -0.044,
        travel: [-0.002, 0.0008],
      },
    },
  },
  {
    id: 'nico-ai-seras',
    blink: {
      loadArt: () => import('../components/game/card-entrance/nico-ai-seras-blink.png'),
      faces: [
        {
          start: 0.617,
          close: 0.055,
          hold: 0.04,
          open: 0.11,
          eyes: [
            {
              target: [468 / 1061, 360 / 1482, 84 / 1061, 66 / 1482],
              half: [186 / 1536, 303 / 1024, 185 / 1536, 146 / 1024],
              closed: [186 / 1536, 815 / 1024, 185 / 1536, 146 / 1024],
            },
            {
              target: [571 / 1061, 357 / 1482, 77 / 1061, 65 / 1482],
              half: [465 / 1536, 287 / 1024, 186 / 1536, 146 / 1024],
              closed: [465 / 1536, 799 / 1024, 186 / 1536, 146 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['nico-ai-seras'],
    name: '矢泽日香&宫下爱&赛拉丝·柳田·利林费尔德',
    loadArt: () => import('../components/game/card-entrance/nico-ai-seras.png'),
    center: '-50%',
    mobileHeight: 'min(70%, 105vw)',
    loadBackdrop: backdrop(
      'carnival-parlor',
      () => import('../components/game/card-entrance/carnival-parlor.webp')
    ),
    artAspectRatio: '1061 / 1482',
    light: '#ead3ff88',
    mesh: {
      hair: [0.12, 0.19, 0.31, 0.35],
      hairEnd: [0.43, 0.49],
      hem: [0.12, 0.22, 0.73, 0.84],
      hemEnd: [0.94, 0.99],
      strength: [0, 0.1, 0.147],
    },
    mobileSkipPosition: 'below-name',
    nameLayout: 'group',
  },
  {
    id: 'kanan',
    baseCode: entranceCards['kanan'],
    name: '松浦果南',
    loadArt: () => import('../components/game/card-entrance/kanan.png'),
    center: '-50%',
    mobileHeight: 'min(76%, 110vw)',
    loadBackdrop: loadCourse,
    artAspectRatio: '1060 / 1484',
    light: '#82ddc688',
    mesh: {
      hair: [0.16, 0.27, 0.34, 0.4],
      hairEnd: [0.45, 0.49],
      hem: [0.14, 0.27, 0.53, 0.64],
      hemEnd: [0.75, 0.79],
      strength: [0, 0.65, 0.45],
      portraitMotion: {
        start: 0.052,
        duration: 0.473,
        easing: 'smoothstep',
        pivot: [0.53, 0.69],
        blendY: [0.8, 0.98],
        angle: -0.044,
        travel: [0, 0],
        attachedPart: {
          region: [
            [0.69, 0.03],
            [1.08, 0.03],
            [1.08, 0.48],
            [0.75, 0.5],
            [0.58, 0.47],
            [0.61, 0.38],
          ],
          pivot: [0.63, 0.42],
          angles: [0, -0.069],
          start: 0.113,
          duration: 0.474,
          easing: 'smoothstep',
          feather: 0.035,
        },
      },
    },
    mobileSkipPosition: 'below-name',
  },
  {
    id: 'hanamaru',
    blink: {
      loadArt: () => import('../components/game/card-entrance/hanamaru-blink.png'),
      faces: [
        {
          start: 0.858,
          close: 0.055,
          hold: 0.04,
          open: 0.11,
          eyes: [
            {
              target: [485 / 1060, 214 / 1484, 94 / 1060, 82 / 1484],
              half: [205 / 1536, 185 / 1024, 150 / 1536, 120 / 1024],
              closed: [205 / 1536, 697 / 1024, 150 / 1536, 120 / 1024],
            },
            {
              target: [630 / 1060, 234 / 1484, 95 / 1060, 80 / 1484],
              half: [1180 / 1536, 218 / 1024, 165 / 1536, 120 / 1024],
              closed: [1180 / 1536, 730 / 1024, 165 / 1536, 120 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['hanamaru'],
    name: '国木田花丸',
    loadArt: () => import('../components/game/card-entrance/hanamaru.png'),
    center: '-50%',
    mobileHeight: 'min(76%, 110vw)',
    loadBackdrop: loadCourse,
    artAspectRatio: '1060 / 1484',
    light: '#ffdc7888',
    mesh: {
      hair: [0.3, 0.4, 0.26, 0.29],
      hairEnd: [0.33, 0.36],
      hem: [0.28, 0.4, 0.81, 0.86],
      hemEnd: [0.92, 0.94],
      strength: [0, 0.45, 0.45],
      portraitMotion: {
        start: 0.061,
        duration: 0.486,
        easing: 'smoothstep',
        pivot: [0.58, 0.74],
        blendY: [0.78, 0.97],
        angle: 0.04,
        travel: [0, 0],
        attachedPart: {
          region: [
            [-0.08, 0.35],
            [0.33, 0.35],
            [0.56, 0.43],
            [0.6, 0.5],
            [0.42, 0.61],
            [-0.08, 0.64],
          ],
          pivot: [0.5, 0.5],
          angles: [0, 0.064],
          start: 0.175,
          duration: 0.465,
          easing: 'smoothstep',
          feather: 0.035,
        },
      },
    },
  },
  {
    id: 'keke',
    blink: {
      loadArt: () => import('../components/game/card-entrance/keke-blink.png'),
      faces: [
        {
          start: 0.921,
          close: 0.055,
          hold: 0.04,
          open: 0.11,
          eyes: [
            {
              target: [476 / 1060, 200 / 1484, 84 / 1060, 85 / 1484],
              half: [225 / 1536, 240 / 1024, 150 / 1536, 120 / 1024],
              closed: [225 / 1536, 752 / 1024, 150 / 1536, 120 / 1024],
            },
            {
              target: [610 / 1060, 247 / 1484, 75 / 1060, 78 / 1484],
              half: [1204 / 1536, 320 / 1024, 156 / 1536, 120 / 1024],
              closed: [1204 / 1536, 832 / 1024, 156 / 1536, 120 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['keke'],
    name: '唐可可',
    loadArt: () => import('../components/game/card-entrance/keke.png'),
    loadBackdrop: loadMeadow,
    center: '-50%',
    mobileHeight: 'min(76%, 110vw)',
    artAspectRatio: '1060 / 1484',
    light: '#a9dfff88',
    mesh: {
      hair: [0.29, 0.39, 0.22, 0.25],
      hairEnd: [0.27, 0.3],
      hem: [0.25, 0.41, 0.7, 0.8],
      hemEnd: [0.88, 0.92],
      strength: [0, 0.65, 1.42],
      portraitMotion: {
        start: 0.037,
        duration: 0.535,
        easing: 'smoothstep',
        pivot: [0.55, 0.73],
        blendY: [0.75, 0.94],
        angle: -0.018,
        travel: [-0.001, 0],
        attachedPart: {
          region: [
            [-0.1, 0.29],
            [0.27, 0.29],
            [0.39, 0.33],
            [0.39, 0.44],
            [0.3, 0.5],
            [-0.1, 0.53],
          ],
          pivot: [0.35, 0.36],
          angles: [-0.039, 0.043],
          start: 0.144,
          duration: 0.522,
          easing: 'smoothstep',
          feather: 0.028,
        },
      },
      clothBreath: {
        region: [0.283, 0.802, 0.213, 0.155],
        travel: [-0.011, -0.013],
        start: 0.225,
        duration: 1.2,
      },
    },
  },
  {
    id: 'sumire-pb2',
    blink: {
      loadArt: () => import('../components/game/card-entrance/sumire-pb2-blink.png'),
      faces: [
        {
          start: 0.835,
          close: 0.055,
          hold: 0.046,
          open: 0.11,
          eyes: [
            {
              target: [392 / 1060, 305 / 1484, 106 / 1060, 80 / 1484],
              half: [405 / 1536, 235 / 1024, 335 / 1536, 195 / 1024],
              closed: [405 / 1536, 758 / 1024, 335 / 1536, 195 / 1024],
            },
            {
              target: [545 / 1060, 288 / 1484, 94 / 1060, 79 / 1484],
              half: [914 / 1536, 165 / 1024, 293 / 1536, 215 / 1024],
              closed: [914 / 1536, 688 / 1024, 293 / 1536, 215 / 1024],
            },
          ],
        },
      ],
    },
    baseCode: entranceCards['sumire-pb2'],
    name: '平安名堇',
    loadArt: () => import('../components/game/card-entrance/sumire-pb2.png'),
    center: '-50%',
    mobileHeight: 'min(76%, 110vw)',
    loadBackdrop: backdrop(
      'sumire-veranda',
      () => import('../components/game/card-entrance/sumire-veranda.webp')
    ),
    artAspectRatio: '1060 / 1484',
    light: '#cce88888',
    mesh: {
      hair: [0.27, 0.32, 0.4, 0.45],
      hairEnd: [0.6, 0.67],
      hem: [0.24, 0.38, 0.72, 0.82],
      hemEnd: [0.95, 0.99],
      strength: [0, 1.38, 0.765],
      portraitMotion: {
        start: 0.045,
        duration: 0.633,
        easing: 'smoothstep',
        pivot: [0.501, 0.625],
        blendY: [0.64, 0.79],
        angle: 0.041,
        travel: [0.003, -0.002],
      },
      rightHair: [0.823, 0.927, 0.41, 0.504, 0.701, 0.77],
    },
  },
  {
    id: 'yoshiko',
    baseCode: entranceCards.yoshiko,
    name: '津岛善子',
    loadArt: () => import('../components/game/card-entrance/yoshiko.png'),
    center: '-50%',
    mobileHeight: 'min(76%, 108vw)',
    loadBackdrop: loadVelvet,
    artAspectRatio: '1062 / 1480',
    light: '#b5a0f077',
    mesh: {
      // Keep head, V hands and jacket rigid; only the skirt blends into the planted pose.
      hair: [0.23, 0.31, 0.37, 0.42],
      hairEnd: [0.45, 0.49],
      hem: [0.22, 0.38, 0.74, 0.83],
      hemEnd: [0.91, 0.96],
      strength: [0, 0.423, 0.722],
      portraitMotion: {
        start: 0.113,
        duration: 0.403,
        easing: 'smoothstep',
        pivot: [0.5, 0.67],
        blendY: [0.69, 0.84],
        angle: -0.025,
        travel: [0, 0],
      },
    },
  },
  {
    id: 'maki-bp8',
    baseCode: entranceCards['maki-bp8'],
    name: '西木野真姬',
    loadArt: () => import('../components/game/card-entrance/maki-bp8.png'),
    center: '-50%',
    mobileHeight: 'min(74%, 106vw)',
    loadBackdrop: backdrop(
      'scarlet-surprise',
      () => import('../components/game/card-entrance/scarlet-surprise.webp')
    ),
    artAspectRatio: '749 / 1050',
    light: '#ef9dbb77',
    mesh: {
      // Both gloves and the gift share one layer; the repaired torso remains behind them.
      hair: [0.14, 0.2, 0.32, 0.37],
      hairEnd: [0.5, 0.55],
      hem: [0.26, 0.4, 0.87, 0.94],
      strength: [0, 0.6, 0.25],
      armLayers: {
        bodyCrop: [0, 0, 0.5, 1],
        armCrop: [0.5, 0, 0.5, 1],
        armPlacement: [0, 0, 1, 1],
        pivot: [0.68, 0.57],
        offset: [0.073, -0.002],
        angles: [0.004, -0.004],
        start: 0.198,
        duration: 0.457,
        easing: 'smoothstep',
        bodyMotion: { start: 0.032, duration: 0.45, easing: 'smoothstep' },
        bodyPivot: [0.51, 0.79],
        bodyBlendY: [0.8, 0.96],
        bodyAngle: 0.019,
        bodyLift: 0.002,
        armTravelStart: [0.001, 0.01],
        armTravel: [-0.009, -0.023],
        joints: [
          {
            shoulder: [0.17, 0.65],
            elbow: [0.205, 0.855],
            wrist: [0.49, 0.73],
            shoulderFollow: 0.55,
            region: [
              [0, 0.55],
              [0.28, 0.55],
              [0.31, 0.72],
              [0.52, 0.68],
              [0.58, 0.8],
              [0.2, 0.93],
              [0.09, 0.86],
            ],
            feather: 0.018,
          },
          {
            // The upper arm is on the body panel; locate its shoulder above the elbow.
            shoulder: [0.73, 0.64],
            elbow: [0.61, 0.9],
            wrist: [0.81, 0.73],
            shoulderFollow: 0.65,
            region: [
              [0.6, 0.76],
              [0.76, 0.76],
              [0.86, 0.69],
              [0.95, 0.73],
              [0.83, 0.87],
              [0.61, 0.97],
              [0.53, 0.93],
              [0.54, 0.86],
            ],
            feather: 0.018,
          },
        ],
        rigidBodyFollow: true,
      },
    },
  },
  {
    id: 'dia-cl1',
    baseCode: entranceCards['dia-cl1'],
    name: '黑泽黛雅',
    loadArt: () => import('../components/game/card-entrance/dia-cl1.png'),
    center: '-50%',
    mobileHeight: 'min(75%, 108vw)',
    loadBackdrop: loadCloudCourt,
    artAspectRatio: '1061 / 1482',
    light: '#f7df9977',
    mesh: {
      // Shoulder follows the torso; a small elbow bend carries the intact forearm and hand.
      hair: [0.15, 0.25, 0.36, 0.43],
      hairEnd: [0.58, 0.65],
      hem: [0.4, 0.58, 0.79, 0.89],
      hemEnd: [0.97, 1],
      strength: [0, 1.2, 0.45],
      armLayers: {
        bodyCrop: [0, 0, 824 / 1499, 1],
        armCrop: [824 / 1499, 0, 675 / 1499, 1],
        armPlacement: [0, 0, 675 / 824, 1],
        pivot: [0.258, 0.833],
        offset: [-0.103, -0.128],
        angles: [0, 0],
        start: 0.234,
        duration: 0.54,
        easing: 'smoothstep',
        bodyMotion: { start: 0.068, duration: 0.51, easing: 'smoothstep' },
        bodyPivot: [0.55, 0.62],
        bodyBlendY: [0.73, 0.86],
        bodyAngle: -0.029,
        bodyLift: 0.002,
        joints: [
          {
            shoulder: [0.468, 0.555],
            elbow: [0.48, 0.724],
            wrist: [0.258, 0.833],
            rotation: { upper: 0, elbow: 0.096 },
            region: [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
            feather: 0.018,
          },
        ],
        rigidBodyFollow: true,
      },
    },
  },
  {
    id: 'royal-trio',
    baseCode: entranceCards['royal-trio'],
    name: '南琴梨&黑泽黛雅&徒町小铃',
    nameLayout: 'group',
    mobileSkipPosition: 'below-name',
    loadArt: () => import('../components/game/card-entrance/royal-trio.png'),
    center: '-50%',
    mobileHeight: 'min(73%, 105vw)',
    artAspectRatio: '613 / 855',
    light: '#d8e5b877',
    mesh: {
      // Full head/shoulder poses remain rigid; blend into soft skirts below the hands.
      hair: [0, 0.01, 0.99, 1],
      hairEnd: [0.99, 1],
      hem: [0, 0.01, 0.99, 1],
      strength: [0, 0, 0],
      portraitLayers: [
        {
          crop: [0, 0, 495 / 1983, 697 / 793],
          placement: [-0.375, 0.01, 0.98, 0.98],
          motion: {
            ...royalTrioTiming,
            pivot: [0.14, 0.71],
            blendY: [0.64, 0.91],
            angle: 0.04,
            travel: [0.003, -0.008],
          },
        },
        {
          crop: [995 / 1983, 0, 490 / 1983, 697 / 793],
          placement: [0.46, 0.045, 0.94, 0.94],
          motion: {
            ...royalTrioTiming,
            pivot: [0.85, 0.72],
            blendY: [0.66, 0.92],
            angle: -0.05,
            travel: [-0.012, 0.001],
          },
        },
        {
          // Preserve the original lower crop; exclude the generated extra thigh area.
          crop: [531 / 1983, 0, 455 / 1983, 697 / 793],
          placement: [0.0215, 0.015, 0.904, 0.985],
          motion: {
            ...royalTrioTiming,
            pivot: [0.55, 0.53],
            blendY: [0.38, 0.52],
            angle: 0.016,
            travel: [0, 0],
          },
        },
        {
          // An intact forearm over repaired hair; pivot lies inside the stationary cuff.
          crop: [1685 / 1983, 195 / 793, 110 / 1983, 225 / 793],
          placement: [0.245, 0.281, 0.183, 0.266],
          motion: {
            ...royalTrioTiming,
            start: 0.32,
            duration: 1.04,
            pivot: [0.332, 0.527],
            blendY: [1, 1.01],
            angle: 0.085,
            travel: [0, 0],
          },
        },
      ],
    },
  },
  {
    id: 'mari',
    baseCode: entranceCards.mari,
    name: '小原鞠莉',
    loadArt: () => import('../components/game/card-entrance/mari.png'),
    center: '-50%',
    mobileHeight: 'min(76%, 108vw)',
    loadBackdrop: loadVelvet,
    artAspectRatio: '749 / 1050',
    light: '#e3bcf777',
    mesh: {
      hair: [0.3, 0.38, 0.37, 0.44],
      hairEnd: [0.54, 0.6],
      hem: [0.3, 0.45, 0.79, 0.87],
      hemEnd: [0.97, 1],
      strength: [0, 0.529, 0.363],
      armLayers: {
        bodyCrop: [0, 0, 0.5, 1],
        armCrop: [0.5, 0, 0.5, 1],
        armPlacement: [0, 0, 1, 1],
        pivot: [0.47, 0.61],
        offset: [0.132, 0.006],
        angles: [-0.115, 0.017],
        start: 0.225,
        duration: 0.478,
        easing: 'smoothstep',
        bodyMotion: { start: 0.07, duration: 0.451, easing: 'smoothstep' },
        bodyPivot: [0.59, 0.69],
        bodyBlendY: [0.71, 0.86],
        bodyAngle: 0.012,
        bodyLift: 0.002,
        rigidBodyFollow: true,
      },
    },
  },
  {
    id: 'kosuzu',
    baseCode: entranceCards.kosuzu,
    name: '徒町小铃',
    loadArt: () => import('../components/game/card-entrance/kosuzu.png'),
    center: '-50%',
    mobileHeight: 'min(55%, 62vw)',
    desktopHeight: 'min(62%, 60vw)',
    mobileTop: '35%',
    artMask: 'linear-gradient(#000 88%, transparent 100%)',
    artAspectRatio: '1538 / 1023',
    light: '#c0d0a866',
    mesh: {
      // Sleeping close-up: keep both hand contacts and the closed face fixed.
      // Only far lower hair tips and the exposed right shoulder fabric breathe.
      hair: [0.14, 0.25, 0.84, 0.9],
      hairEnd: [0.96, 1],
      hem: [0, 0.01, 0.99, 1],
      strength: [0, 0.2, 0],
      clothBreath: {
        region: [1, 0.53, 0.16, 0.27],
        travel: [-0.012, -0.008],
        start: 0.18,
        duration: 1.5,
      },
    },
  },
  {
    id: 'natsumi',
    baseCode: entranceCards.natsumi,
    name: '鬼冢夏美',
    loadArt: () => import('../components/game/card-entrance/natsumi/viewfinder.png'),
    center: '-50%',
    mobileHeight: 'min(74%, 93vw)',
    desktopHeight: 'min(78%, 65vw)',
    artAspectRatio: '1062 / 1480',
    light: '#ffc59188',
    // Static portrait for reduced motion. The moving shot uses the same decoded artwork.
    mesh: {
      hair: [0, 0.25, 0.85, 1],
      hairEnd: [0.94, 1],
      hem: [0, 0.1, 0.9, 1],
      strength: [0, 0, 0],
    },
  },
  {
    id: 'izumi-bp9',
    baseCode: entranceCards['izumi-bp9'],
    name: '桂城泉',
    loadArt: () => import('../components/game/card-entrance/izumi-bp9.webp'),
    loadBackdrop: backdrop(
      'diner-sunset',
      () => import('../components/game/card-entrance/diner-sunset.webp')
    ),
    center: '-50%',
    mobileHeight: 'min(62%, 80vw)',
    artAspectRatio: '3 / 2',
    light: '#ffae6588',
    // A removable chrome cover, no deformable portrait.
    mesh: { hair: [0, 0, 1, 1], hairEnd: [1, 1], hem: [0, 0, 1, 1], strength: [0, 0, 0] },
  },
  {
    ...summer('dia-pb2'),
    name: '黑泽黛雅',
    loadArt: () => import('../components/game/card-entrance/dia-pb2.png'),
    loadBackdrop: loadStadium,
    mesh: {
      // The hand and face share no motion weight. Only the outer windward locks move.
      hair: [0.112, 0.167, 0.086, 0.24],
      hairEnd: [0.59, 0.668],
      rightHair: [0.68, 0.838, 0.443, 0.484, 0.599, 0.656],
      hem: [0.365, 1.08, 0.636, 0.82],
      strength: [0, 1.08, 0.78],
    },
  },
  {
    ...summer('ruby-pb2'),
    name: '黑泽露比',
    loadArt: () => import('../components/game/card-entrance/ruby-pb2.png'),
    loadBackdrop: loadStadium,
    mesh: {
      hair: [0.24, 0.351, 0.187, 0.306],
      hairEnd: [0.317, 0.349],
      rightHair: [0.625, 0.739, 0.15, 0.277, 0.327, 0.355],
      hem: [0.22, 0.86, 0.692, 0.854],
      strength: [0, 0.64, 0.84],
      clothBreath: {
        region: [0.543, 0.578, 0.15, 0.066],
        travel: [0.002, -0.005],
        start: 0.21,
        duration: 1.26,
      },
    },
    blink: {
      loadArt: () => import('../components/game/card-entrance/ruby-pb2-blink.png'),
      faces: [
        {
          start: 0.409,
          close: 0.05,
          hold: 0.042,
          open: 0.094,
          eyes: [
            {
              target: [377 / 1024, 271 / 1536, 135 / 1024, 96 / 1536],
              half: [136 / 1536, 62 / 1024, 534 / 1536, 378 / 1024],
              closed: [142 / 1536, 509 / 1024, 536 / 1536, 383 / 1024],
            },
            {
              target: [547 / 1024, 310 / 1536, 111 / 1024, 94 / 1536],
              half: [922 / 1536, 126 / 1024, 422 / 1536, 354 / 1024],
              closed: [930 / 1536, 581 / 1024, 418 / 1536, 355 / 1024],
            },
          ],
        },
      ],
    },
  },
  {
    ...summer('chika-pb2'),
    name: '高海千歌',
    loadArt: () => import('../components/game/card-entrance/chika-pb2.png'),
    loadBackdrop: backdrop(
      'aqours-garden',
      () => import('../components/game/card-entrance/aqours-garden.png')
    ),
    mesh: {
      // The grip, stems, bow, wrapping and flowers travel as one unit. No
      // weight on the cheek or the pointing hand. The soft join is inside the cuff.
      attachedPart: {
        pivot: [0.21, 0.483],
        region: [
          [0.012, 0.177],
          [0.282, 0.175],
          [0.359, 0.255],
          [0.339, 0.379],
          [0.301, 0.452],
          [0.292, 0.504],
          [0.122, 0.527],
          [0.016, 0.395],
        ],
        feather: 0.022,
        angles: [0.062, -0.018],
        start: 0.115,
        duration: 0.775,
        easing: 'smoothstep',
      },
      hair: [0.031, 0.14, 0.03, 0.083],
      hairEnd: [0.091, 0.101],
      hem: [0.47, 0.987, 0.652, 0.85],
      strength: [0, 0, 0.9],
      clothBreath: {
        region: [0.754, 0.477, 0.152, 0.042],
        travel: [-0.003, -0.004],
        start: 0.135,
        duration: 1.22,
      },
    },
  },
  {
    ...summer('kanan-pb2'),
    name: '松浦果南',
    loadArt: () => import('../components/game/card-entrance/kanan-pb2.png'),
    loadBackdrop: loadFestival,
    mesh: {
      // The thumb passes within eight source pixels of the hair. Enter from
      // outside and settle once; no reverse swing through that contour.
      attachedPart: {
        pivot: [0.733, 0.335],
        region: [
          [0.661, 0.104],
          [0.935, 0.144],
          [0.932, 0.315],
          [0.817, 0.365],
          [0.679, 0.35],
          [0.66, 0.264],
          [0.654, 0.202],
        ],
        feather: 0.007,
        angles: [0.098, 0.002],
        start: 0.124,
        duration: 0.733,
        easing: 'smoothstep',
      },
      hair: [0.236, 0.306, 0.185, 0.313],
      hairEnd: [0.369, 0.445],
      hem: [0.49, 0.946, 0.777, 0.94],
      strength: [0, 0.768, 0.316],
      clothBreath: {
        region: [0.823, 0.486, 0.06, 0.14],
        travel: [0.009, 0.003],
        start: 0.19,
        duration: 1.21,
      },
    },
  },
  {
    ...summer('yoshiko-pb2'),
    name: '津岛善子',
    loadArt: () => import('../components/game/card-entrance/yoshiko-pb2.png'),
    loadBackdrop: loadFestival,
    mesh: {
      // Keep both hands and the V at the eye unweighted. Move the suspended bow
      // edge and the loose base of the patterned sleeve.
      hair: [0.12, 0.219, 0.509, 0.617],
      hairEnd: [0.716, 0.82],
      hem: [0.586, 0.804, 0.64, 0.865],
      strength: [0, 0.56, 0.745],
      clothBreath: {
        region: [0.52, 0.67, 0.184, 0.09],
        travel: [0.005, 0.007],
        start: 0.258,
        duration: 1.18,
      },
    },
  },
]);
export function getCardEntranceProfile(code: string): CardEntranceProfile | undefined {
  return cardEntranceProfiles.find(({ baseCode }) => matchesEntrancePrint(baseCode, code));
}
