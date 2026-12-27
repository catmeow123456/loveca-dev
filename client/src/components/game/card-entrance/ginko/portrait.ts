import { createCardEntranceMesh } from '@/lib/cardEntranceMesh';
import { landingTransform, type LandingSite } from '../landingSite';
import { fade, pulse, clamp, mix } from '../ren/light';
import { arrive, collect } from './timing';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import light from './portrait.glsl?raw';

type Mesh = NonNullable<ReturnType<typeof createCardEntranceMesh>>;
type Rig = { canvas: HTMLCanvasElement; mesh: Mesh };

function disposeGPU(canvas: HTMLCanvasElement, mesh: Mesh) {
  mesh.dispose();
  const gl = canvas.getContext('webgl');
  if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
}

function makeRig(
  image: HTMLImageElement,
  profile: CardEntranceProfile,
  relay: boolean
): Rig | null {
  const canvas = document.createElement('canvas');
  try {
    const mesh = createCardEntranceMesh(
      canvas,
      image,
      profile.mesh,
      undefined,
      light.replaceAll('IS_RELAY', relay ? '1.0' : '0.0')
    );
    return mesh ? { mesh, canvas } : null;
  } catch {
    canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
}

// Only after decoding the public entrance. Upload before starting the existing clock.
// At most one owner: abort frees an unclaimed rig, the portrait frees a claimed one.
export function prepareGinkoPortrait(
  image: HTMLImageElement,
  profile: CardEntranceProfile,
  relay: boolean,
  signal: AbortSignal
) {
  let rig = signal.aborted ? null : makeRig(image, profile, relay);
  const release = () => {
    if (rig) disposeGPU(rig.canvas, rig.mesh);
    rig = null;
  };
  if (rig) {
    const { canvas, mesh } = rig;
    canvas.style.cssText =
      'position:fixed;top:0;left:-1200px;width:480px;height:672px;visibility:hidden;pointer-events:none';
    try {
      document.body.appendChild(canvas);
      mesh.draw(-0.27, false);
    } catch {
      release();
    } finally {
      canvas.remove();
      canvas.removeAttribute('style');
    }
    signal.addEventListener('abort', release, { once: true });
  }
  let claimed = false;
  return () => {
    if (signal.aborted) return null;
    // A second mount (e.g. React Strict Mode) cannot reuse a released context.
    if (claimed) return makeRig(image, profile, relay);
    claimed = true;
    signal.removeEventListener('abort', release);
    const result = rig;
    rig = null;
    return result;
  };
}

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
function initial(w: number, h: number, aspect: number) {
  const narrow = w < h * 0.9;
  const ah = Math.min(h * (narrow ? 0.884 : 1.045), (w * (narrow ? 0.957 : 0.924)) / aspect);
  const aw = ah * aspect;
  return {
    w: aw,
    h: ah,
    x: w * 0.5 + aw * (narrow ? 0.014 : 0.052),
    y: h * (narrow ? 0.483 : 0.513),
  };
}
const node = (name: string, parent: HTMLElement) => {
  const el = document.createElement('div');
  el.className = 'ng-' + name;
  parent.appendChild(el);
  return el;
};
// For the same composition, align the printed eye-line to the last portrait
// pose. An alternate outfit instead passes through a true edge-on turn.
export function drawPortrait(
  site: Site,
  flight: HTMLDivElement,
  alternate: boolean,
  takeRig: ReturnType<typeof prepareGinkoPortrait>,
  image: HTMLImageElement,
  relay: boolean,
  lost: () => void
) {
  const { bounds, end, scale, startX, startY } = site;
  const tone = { edge: '#f4cd88', ink: '#112346', light: '#fff4c4', rim: '#84e9d9' };
  const {
    w: aw,
    h: ah,
    x,
    y,
  } = initial(bounds.width, bounds.height, image.naturalWidth / image.naturalHeight);
  const rig = takeRig();
  const paper = flight.querySelector('img')!,
    frame = node('plate', flight),
    matte = node('matte', frame),
    canvas = rig?.canvas ?? document.createElement('canvas');
  canvas.className = 'ng-figure';
  frame.appendChild(canvas);
  const foil = node('foil', flight);
  if (!alternate) foil.classList.add('ng-coat');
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
    mesh = rig?.mesh ?? null,
    handed = false;
  const release = () => {
    if (handed) return;
    handed = true;
    canvas.removeEventListener('webglcontextlost', lost);
    if (mesh) disposeGPU(canvas, mesh);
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
    if (mesh) canvas.addEventListener('webglcontextlost', lost);
    else {
      const cover = document.createElement('img');
      cover.src = image.currentSrc || image.src;
      cover.className = 'ng-figure';
      cover.style.maskImage =
        'linear-gradient(transparent, #000 7.5%, #000 70%, transparent 99%), linear-gradient(to right, #000 92%, #000a 98%, transparent)';
      cover.style.maskComposite = 'intersect';
      // Roll off the cut edge of the brim in the no-WebGL path as well.
      cover.style.clipPath =
        'polygon(0 0, 81% 0, 81% 9%, 89% 11%, 94% 14%, 97% 17%, 99% 20%, 99% 26%, 97% 29%, 94% 32%, 89% 34%, 85% 36%, 100% 50%, 100% 100%, 0 100%)';
      canvas.replaceWith(cover);
      figure = cover;
    }
  } catch (e) {
    release();
    throw e;
  }
  const draw = (t: number): Pose => {
    const settle = 1 - (1 - fade(relay ? -200 : 0, relay ? 377 : 512, t)) ** 2;
    const gather = fade(collect, arrive - 29, t),
      turn = fade(collect + 54, arrive - 64, t);
    const scaleY = ((scale * end.height) / ah) ** gather * mix(relay ? 0.995 : 1.054, 1, settle);
    const scaleX =
      scaleY * mix(1, (end.width * ah) / (end.height * aw), fade(collect + 25, arrive - 64, t));
    const px = mix(x + aw * (relay ? 0.003 : 0.024) * (1 - settle), bounds.width * 0.5, gather),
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
        flight.style.opacity = String(fade(relay ? -246 : 42, relay ? 28 : 295, t));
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
          mesh?.draw(Math.max(-0.27, t * 0.001), false);
          figure.style.transform = `scale(${mesh ? 1 / oversample : 1})`;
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
          foil.style.backgroundImage = `linear-gradient(160.8deg,transparent ${line - 11}%,${tone.rim}69 ${line - 4.6}%,${tone.light}dd ${line - 1.6}%,#fff ${line + 0.15}%,${tone.light}ee ${line + 1.2}%,${tone.rim}7d ${line + 4.5}%,transparent ${line + 10}%)`;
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
