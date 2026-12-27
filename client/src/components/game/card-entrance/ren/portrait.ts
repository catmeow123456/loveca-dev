import { createCardEntranceMesh } from '@/lib/cardEntranceMesh';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import { entranceTimeline } from '@/lib/cardEntranceTimeline';
import { landingTransform, type LandingSite } from '../landingSite';
import light from './light.glsl?raw';
import { fade, mix, pulse, clamp } from './light';
import { renPortrait } from './timeline';

export const arrive = entranceTimeline.landingAt;
export const collect = renPortrait.fadeAt;
export function initialPose(w: number, h: number) {
  const narrow = w < h * 0.9;
  const ah = Math.min((narrow ? 0.964 : 0.929) * h, w * 1.397),
    aw = (ah * 1061) / 1483;
  return {
    aw,
    ah,
    x: w * 0.5 - aw * (narrow ? 0.013 : 0.048),
    y: h * (narrow ? 0.424 : 0.447) + ah * 0.096,
  };
}

function node(name: string, parent: HTMLElement) {
  const el = document.createElement('div');
  el.className = name;
  parent.appendChild(el);
  return el;
}
export function portrait(
  site: Pick<LandingSite, 'bounds' | 'end' | 'scale' | 'startX' | 'startY'>,
  flight: HTMLDivElement,
  kimono: boolean,
  profile: CardEntranceProfile,
  image: HTMLImageElement,
  blink: HTMLImageElement | null,
  lost: () => void
) {
  const { bounds, end, scale, startX, startY } = site;
  const { aw, ah, x, y } = initialPose(bounds.width, bounds.height);
  const paper = flight.querySelector('img')!;
  const frame = node('ren-plate', flight),
    matte = node('ren-matte', frame);
  const canvas = document.createElement('canvas');
  canvas.className = 'ren-figure';
  frame.appendChild(canvas);
  const foil = node('ren-coat', flight);
  let figure: HTMLElement = canvas;
  let mesh: ReturnType<typeof createCardEntranceMesh> = null;
  let released = false;
  const giveBack = () => {
    if (released) return;
    released = true;
    canvas.removeEventListener('webglcontextlost', lost);
    mesh?.dispose();
    mesh = null;
    frame.remove();
    foil.remove();
    flight.style.boxShadow = '';
    flight.style.borderRadius = '';
    paper.style.visibility = '';
    paper.style.clipPath = '';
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
        light
      );
    } catch {
      // Some WebGL 1 devices expose a context but cannot link this lighting shader.
      mesh = null;
    }
    if (mesh) {
      canvas.addEventListener('webglcontextlost', lost);
    } else {
      // Keep the same reveal, timing and physical print even without WebGL.
      const cover = document.createElement('img');
      cover.src = image.currentSrc || image.src;
      cover.className = 'ren-figure';
      cover.style.maskImage = 'linear-gradient(black 73%,transparent 96%)';
      canvas.replaceWith(cover);
      figure = cover;
    }
  } catch (err) {
    giveBack();
    throw err;
  }
  const draw = (t: number) => {
    const come = 1 - (1 - fade(54, renPortrait.enter, t)) ** 2;
    const gather = fade(collect, arrive - 34, t),
      turn = fade(collect + 77, arrive - 82, t);
    const finalH = scale * end.height,
      sz = Math.pow(finalH / ah, gather) * mix(0.946, 1, come);
    const posX = mix(x + aw * 0.052 * (1 - come), bounds.width * 0.5, gather),
      posY = mix(y, bounds.height * 0.42, gather);
    const tilt = 7 * gather,
      roll = -6 * gather + end.rotation * gather;
    const pivot = kimono ? (turn < 0.5 ? turn * 180 : (turn - 1) * 180) : 0;
    const yaw = -tilt * 0.6 + pivot - (kimono ? 0 : 6) * Math.sin(gather * Math.PI);
    const cut = kimono ? turn >= 0.5 : turn >= 0.98;
    const showCard = kimono ? cut : turn > 0.09;
    if (!released) {
      if (t >= arrive - 17) {
        giveBack();
        Object.assign(flight.style, {
          width: end.width + 'px',
          height: end.height + 'px',
          transform: landingTransform(startX, startY, 7, end.rotation - 6, scale),
          opacity: '1',
        });
      } else {
        flight.style.opacity = String(fade(65, 282, t));
        flight.style.transform =
          'translate(-50%,-50%) translate(' +
          (bounds.left + posX - end.x) +
          'px,' +
          (bounds.top + posY - end.y) +
          'px) perspective(800px) rotateZ(' +
          roll +
          'deg) rotateX(' +
          tilt +
          'deg) rotateY(' +
          yaw +
          'deg) scale(' +
          sz +
          ')';
        flight.style.borderRadius =
          fade(collect + 42, collect + 165, t) * 5.7 +
          '% / ' +
          fade(collect + 42, collect + 165, t) * 4.07 +
          '%';
        const depth = fade(collect + 60, collect + 190, t);
        if (depth > 0)
          flight.style.boxShadow =
            '0 ' +
            9 * depth +
            'px ' +
            32 * depth +
            'px #030b28b8,0 0 ' +
            28 * depth +
            'px #ffd9a96b';
        matte.style.opacity = String(fade(collect + 38, collect + 149, t));
        if (!cut) {
          mesh?.draw(t * 0.001, false);
          // The PP print has a slightly lower eye line and tighter shoulders.
          const align = fade(collect + 36, collect + 204, t);
          figure.style.transform =
            'translate(' +
            0.78 * align +
            '%,' +
            2 * align +
            '%) scale(' +
            (1 - align * 0.022) +
            ')';
        }
        paper.style.visibility = showCard ? 'visible' : 'hidden';
        if (kimono) frame.style.visibility = cut ? 'hidden' : 'visible';
        else {
          // Use mutually exclusive sides of one moving opaque foil cut, never two faces.
          const edge = 160 * clamp((turn - 0.09) / 0.87) - 28;
          frame.style.clipPath =
            'polygon(0 ' + (edge + 7) + '%,100% ' + (edge - 22) + '%,100% 100%,0 100%)';
          paper.style.clipPath =
            'polygon(0 0,100% 0,100% ' + (edge - 21.7) + '%,0 ' + (edge + 7.3) + '%)';
          if (cut) frame.style.visibility = 'hidden';
        }
        const glint = kimono ? turn : clamp((turn - 0.09) / 0.87);
        foil.style.opacity = String(
          fade(collect + 65, collect + 159, t) * (1 - fade(arrive - 119, arrive - 23, t))
        );
        foil.style.setProperty('--sheen', glint * 135 - 64 + '%');
        if (!kimono && showCard) {
          const edge = 160 * glint - 28;

          foil.style.backgroundImage =
            'linear-gradient(168.3deg, transparent ' +
            ((edge + 1) * 0.77 - 12) +
            '%,#e4ecff91 ' +
            ((edge + 1) * 0.77 - 5) +
            '%,#fff5d7 ' +
            ((edge + 1) * 0.77 + 4.3) +
            '%,#ffedd6 ' +
            ((edge + 1) * 0.77 + 6.1) +
            '%,#ffe1b45e ' +
            ((edge + 1) * 0.77 + 14) +
            '%, transparent ' +
            ((edge + 1) * 0.77 + 23) +
            '%)';
        }
      }
    }
    return {
      w: aw * sz,
      h: ah * sz,
      x: posX,
      y: posY,
      turn,
      gather,
      flash: pulse(t, collect + 219, 63),
    };
  };
  return { draw, dispose: giveBack };
}
