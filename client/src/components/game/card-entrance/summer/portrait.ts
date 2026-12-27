import { createCardEntranceMesh } from '@/lib/cardEntranceMesh';
import { landingTransform, type LandingSite } from '../landingSite';
import { fade, pulse, clamp, mix } from './light';
import { arrive, collect, palette, summerPortrait, type Artist, type SummerProfile } from './stage';
import light from './portrait.glsl?raw';

export type Pose = {
  w: number;
  h: number;
  x: number;
  y: number;
  turn: number;
  gather: number;
  flash: number;
};
export type Site = Pick<LandingSite, 'bounds' | 'startX' | 'startY' | 'end' | 'scale'>;
export function initial(id: Artist, w: number, h: number, aspect: number) {
  const tone = palette[id],
    narrow = w < h * 0.86;
  const usable = h < 425 ? Math.min(h * tone.scale, (h - 54) * 1.023) : h * tone.scale;
  const ah = Math.min(
    usable,
    (w * (narrow ? (id === 'yoshiko-pb2' ? 0.902 : 0.934) : 0.976)) / aspect
  );
  const aw = ah * aspect;
  const x = w * 0.5 + aw * tone.offset * (narrow ? 0.63 : 1);
  const safety =
    h < 425
      ? 61
      : Math.min(
          id === 'chika-pb2' || id === 'yoshiko-pb2' || id === 'kanan-pb2' ? 72 : 58,
          0.135 * h
        );
  const y = Math.max(h * (narrow ? 0.483 : 0.525), safety + 0.483 * ah);
  return { x, y, w: aw, h: ah };
}
export const pos = (k: Pose, u: number, v: number) => ({
  x: k.x + k.w * (u - 0.5),
  y: k.y + k.h * (v - 0.5),
});
const node = (name: string, parent: HTMLElement) => {
  const el = document.createElement('div');
  el.className = 'aq-' + name;
  parent.appendChild(el);
  return el;
};
// For the same composition, align the printed eye-line to the last portrait
// pose. An alternate outfit instead passes through a true edge-on turn.
export function drawPortrait(
  site: Site,
  flight: HTMLDivElement,
  alternate: boolean,
  profile: SummerProfile,
  image: HTMLImageElement,
  blink: HTMLImageElement | null,
  lost: () => void
) {
  const { bounds, end, scale, startX, startY } = site;
  const id = profile.id,
    tone = palette[id],
    dia = id === 'dia-pb2';
  const {
    w: aw,
    h: ah,
    x,
    y,
  } = initial(id, bounds.width, bounds.height, image.naturalWidth / image.naturalHeight);
  const paper = flight.querySelector('img')!,
    frame = node('plate', flight),
    matte = node('matte', frame),
    canvas = document.createElement('canvas');
  canvas.className = 'aq-figure';
  frame.appendChild(canvas);
  const foil = node('foil', flight);
  // Give finely inked strands room to antialias on 1x desktop screens.
  const sampling = devicePixelRatio < 1.35 ? Math.min(1.5, 1088 / ah) : 1;
  const oversample = Math.max(1, sampling);
  const box = (oversample * 100) / 0.91;
  Object.assign(canvas.style, {
    width: box + '%',
    height: box + '%',
    left: (100 - box) * 0.5 + '%',
    top: (100 - box) * 0.5 + '%',
  });
  for (const el of [frame, foil]) {
    el.style.setProperty('--edge', tone.edge);
    el.style.setProperty('--ink', tone.ink);
  }
  let figure: HTMLElement = canvas,
    mesh: ReturnType<typeof createCardEntranceMesh> = null,
    handed = false;
  const release = () => {
    if (handed) return;
    handed = true;
    canvas.removeEventListener('webglcontextlost', lost);
    mesh?.dispose();
    mesh = null;
    frame.remove();
    foil.remove();
    flight.style.boxShadow =
      flight.style.borderRadius =
      paper.style.visibility =
      paper.style.clipPath =
        '';
  };
  try {
    Object.assign(flight.style, {
      left: end.x + 'px',
      top: end.y + 'px',
      width: aw + 'px',
      height: ah + 'px',
      boxShadow: 'none',
      borderRadius: '0',
      opacity: '0',
    });
    paper.style.visibility = 'hidden';
    try {
      mesh = createCardEntranceMesh(
        canvas,
        image,
        profile.mesh,
        blink && profile.blink ? { image: blink, faces: profile.blink.faces } : undefined,
        light.replaceAll('ARTIST_INDEX', tone.shader + '.0')
      );
    } catch {
      // Keep the continuous handoff on devices that cannot compile this shader.
      mesh = null;
    }
    if (mesh) canvas.addEventListener('webglcontextlost', lost);
    else {
      const cover = document.createElement('img');
      cover.src = image.currentSrc || image.src;
      cover.className = 'aq-figure';
      cover.style.maskImage = dia
        ? 'linear-gradient(transparent 0%,black 6%,black 71%,transparent 97%)'
        : 'linear-gradient(black 72%,transparent 98%)';
      canvas.replaceWith(cover);
      figure = cover;
    }
  } catch (e) {
    release();
    throw e;
  }
  const draw = (t: number): Pose => {
    const settle = 1 - (1 - fade(29, dia ? 492 : 563, t)) ** 2;
    const gather = fade(collect, arrive - 29, t),
      turn = fade(collect + 54, arrive - 64, t);
    const scaleY = ((scale * end.height) / ah) ** gather * mix(dia ? 1.041 : 0.938, 1, settle);
    const scaleX =
      scaleY * mix(1, (end.width * ah) / (end.height * aw), fade(collect + 25, arrive - 64, t));
    const px = mix(x + aw * (dia ? 0.031 : -0.042) * (1 - settle), bounds.width * 0.5, gather),
      py = mix(y, bounds.height * 0.42, gather);
    const tilt = 7 * gather,
      roll = (end.rotation - 6) * gather;
    const flip = alternate ? (turn < 0.5 ? turn * 180 : (turn - 1) * 180) : 0;
    const yaw = -tilt * 0.6 + flip - (alternate ? 0 : 9) * Math.sin(gather * Math.PI);
    const cardOnly = alternate ? turn >= 0.5 : turn >= 0.981;
    if (!handed) {
      if (t >= arrive - 15) {
        release();
        Object.assign(flight.style, {
          width: end.width + 'px',
          height: end.height + 'px',
          opacity: '1',
          transform: landingTransform(startX, startY, 7, end.rotation - 6, scale),
        });
      } else {
        flight.style.opacity = String(fade(48, summerPortrait.enter, t));
        flight.style.transform = `translate(-50%,-50%) translate(${bounds.left + px - end.x}px,${bounds.top + py - end.y}px) perspective(860px) rotateZ(${roll}deg) rotateX(${tilt}deg) rotateY(${yaw}deg) scale(${scaleX},${scaleY})`;
        const bevel = fade(collect + 21, collect + 148, t);
        flight.style.borderRadius = bevel * 5.7 + '% / ' + bevel * 4.07 + '%';
        if (bevel > 0)
          flight.style.boxShadow =
            '0 ' +
            bevel * 10 +
            'px ' +
            bevel * 38 +
            'px #070c29a1,0 0 ' +
            bevel * 28 +
            'px ' +
            tone.edge +
            '68';
        matte.style.opacity = String(fade(collect + 18, collect + 118, t));
        if (!cardOnly) {
          mesh?.draw(t * 0.001, false);
          const align = fade(collect + 15, collect + 184, t);
          const [dx, dy, fit] = tone.align;
          const density = mesh ? oversample : 1;
          figure.style.transform = `translate(${(100 * dx * align) / density}%,${(100 * dy * align) / density}%) scale(${mix(1, fit, align) / density})`;
        }
        paper.style.visibility = (alternate ? cardOnly : turn > 0.06) ? 'visible' : 'hidden';
        frame.style.visibility = cardOnly ? 'hidden' : 'visible';
        const sheen = alternate ? turn : clamp((turn - 0.066) / 0.875);
        foil.style.opacity = String(
          fade(collect + 50, collect + 138, t) * (1 - fade(arrive - 140, arrive - 22, t))
        );
        foil.style.setProperty('--sheen', sheen * 137 - 67 + '%');
        if (!alternate) {
          // Both masks meet on one line under an opaque highlight. The real
          // card is fully opaque before the sleeve starts to leave the centre.
          const edge = 152 * sheen - 26;
          frame.style.clipPath = `polygon(0 ${edge + 12}%,100% ${edge - 12}%,100% 100%,0 100%)`;
          paper.style.clipPath = `polygon(0 0,100% 0,100% ${edge - 11.6}%,0 ${edge + 12.4}%)`;
          const line = (edge + 12) / 1.24;
          foil.style.backgroundImage = `linear-gradient(160.8deg,transparent ${line - 16}%,${tone.rim}8c ${line - 7}%,${tone.light} ${line - 3}%,#fff ${line + 1}%,${tone.light} ${line + 3}%,${tone.rim}88 ${line + 8}%,transparent ${line + 19}%)`;
        }
      }
    }
    return {
      w: aw * scaleX,
      h: ah * scaleY,
      x: px,
      y: py,
      turn,
      gather,
      flash: pulse(t, collect + 226, 71),
    };
  };
  return { draw, release };
}
