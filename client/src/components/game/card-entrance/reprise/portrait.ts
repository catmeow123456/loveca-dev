import { createCardEntranceMesh } from '@/lib/cardEntranceMesh';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import { landingTransform, type LandingSite } from '@/components/game/card-entrance/landingSite';
import { mix, clamp, fade, pulse } from '@/components/game/card-entrance/ren/light';
import { composition, themes, usesPrintedArt, handoff, fold, type Role } from './roles';
import base from './materials.glsl?raw';
import lake from './lake.glsl?raw';
import bay from './bay.glsl?raw';
import clouds from './clouds.glsl?raw';
import winter from './winter.glsl?raw';
import leaf from './leaf.glsl?raw';
import sunlight from './sunlight.glsl?raw';
import snow from './snow.glsl?raw';
import breeze from './breeze.glsl?raw';

import auroraLight from './aurora.glsl?raw';
import petalsLight from './petals.glsl?raw';
import fireworksLight from './fireworks.glsl?raw';
const material: Record<Role, string> = {
  kaho: lake,
  maki: bay,
  umi: clouds,
  duo: winter,
  shiki: leaf,
  kanon: sunlight,
  tomari: snow,
  keke: breeze,
  nozomi: auroraLight,
  hanayo: petalsLight,
  nico: fireworksLight,
};
// Lift midtones on the lit side. Preserve the ink and avoid clipping pale
// fabric, skin, the iris and the glass to the same solid white value.
const shoulder = `
vec3 neutral=color.rgb * (1.-bottom*.32) * mix(vec3(.55,.65,.75),vec3(1.),appear);
vec3 extra=col-neutral;
vec3 reflectance=clamp(vec3(1.)-.82*neutral,.15,1.);
vec3 highlightTail=max(vec3(0.),extra)*reflectance;
col=neutral+min(vec3(0.),extra)+highlightTail/(vec3(1.)+highlightTail*.83);
color=vec4(col,alpha);`;
type Rig = {
  canvas: HTMLCanvasElement;
  mesh: NonNullable<ReturnType<typeof createCardEntranceMesh>>;
};
function free({ mesh, canvas }: Rig) {
  mesh.dispose();
  const gl = canvas.getContext('webgl');
  if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
}
export function prepareReprisePortrait(
  k: Role,
  profile: CardEntranceProfile,
  image: HTMLImageElement,
  blink: HTMLImageElement | null,
  signal: AbortSignal
) {
  const prepare = (): Rig | null => {
    const canvas = document.createElement('canvas');
    try {
      const eyes =
        blink && profile.blink
          ? {
              image: blink,
              faces: profile.blink.faces,
            }
          : undefined;
      const mesh = createCardEntranceMesh(
        canvas,
        image,
        profile.mesh,
        eyes,
        base + '\n' + material[k] + shoulder
      );
      if (!mesh) return null;
      canvas.style.cssText =
        'position:fixed;top:0;left:-1700px;width:432px;height:590px;visibility:hidden;pointer-events:none';
      document.body.appendChild(canvas);
      mesh.draw(0, false);
      return { canvas, mesh };
    } catch (e) {
      console.warn('Portrait mesh unavailable', e);
      canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
      return null;
    } finally {
      canvas.remove();
      canvas.removeAttribute('style');
    }
  };
  let rig = signal.aborted ? null : prepare(),
    used = false;
  const release = () => {
    if (rig) free(rig);
    rig = null;
  };
  signal.addEventListener('abort', release, { once: true });
  return () => {
    if (signal.aborted) return null;
    if (used) return prepare();
    used = true;
    signal.removeEventListener('abort', release);
    const result = rig;
    rig = null;
    return result;
  };
}

function node(n: string, parent: HTMLElement) {
  const el = document.createElement('div');
  el.className = 'rp-' + n;
  parent.appendChild(el);
  return el;
}
function still(k: Role, source: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  const W = (canvas.width = 1060),
    H = (canvas.height = k === 'kaho' ? 1138 : 1482);
  const c = canvas.getContext('2d')!;
  if (k === 'kaho') {
    c.drawImage(source, 0, 0, 0.69 * 1536, 1024, 0, H * 0.1, W, H * 0.9);
    c.drawImage(
      source,
      1536 * 0.7,
      1024 * 0.05,
      1536 * 0.3,
      1024 * 0.24,
      W * 0.488,
      H * 0.067,
      0.434783 * W,
      0.216 * H
    );
  } else c.drawImage(source, 0, 0, W, H);
  return canvas;
}
export type Site = Pick<LandingSite, 'bounds' | 'end' | 'scale' | 'startX' | 'startY'>;
export type Pose = ReturnType<typeof composition> & {
  gather: number;
  shine: number;
  paperW: number;
  paperH: number;
  rotate: number;
  animated: boolean;
};
export function openPortrait(
  site: Site,
  flight: HTMLDivElement,
  k: Role,
  code: string,
  take: ReturnType<typeof prepareReprisePortrait>,
  art: HTMLImageElement,
  scene: HTMLImageElement | null,
  duet: boolean,
  lost: () => void
) {
  const { bounds, end, scale, startX, startY } = site;
  const { width: w, height: h } = bounds;
  const role = themes[k],
    match = usesPrintedArt(k, code);
  const hero = composition(k, w, h);
  const rig = take();
  const image = flight.querySelector('img')!;
  const frame = node('frame', flight),
    matte = node('matte', frame);
  const canvas = rig?.canvas ?? still(k, art);
  const film = node('film', flight);
  frame.appendChild(canvas);
  canvas.className = 'rp-art';
  const zoom = hero.h / end.height;
  // Composite at portrait resolution. Otherwise the crop mask quantizes the
  // whole illustration to a 100px slot before the zoom is applied.
  const size = Math.max(1, zoom);
  const aHeight = hero.h * (rig ? 1 / 0.91 : 1),
    aWidth = aHeight * role.art;
  const os = Math.min(
    1.48,
    2.25 / (devicePixelRatio || 1),
    Math.sqrt(1550000 / (aWidth * aHeight))
  );
  const rectHeight = Math.round(aHeight * os),
    rectWidth = Math.round(aWidth * os);
  Object.assign(canvas.style, {
    width: rectWidth + 'px',
    height: rectHeight + 'px',
    left: '50%',
    top: '50%',
  });
  flight.dataset.studio = k;
  flight.dataset.render = rig ? 'webgl' : 'still';
  flight.dataset.transition = match ? 'light' : 'turn';
  Object.assign(flight.style, {
    left: end.x + 'px',
    top: end.y + 'px',
    width: end.width * size + 'px',
    height: end.height * size + 'px',
    opacity: '0',
    boxShadow: 'none',
    borderRadius: '0px',
  });
  flight.style.setProperty('--rim', role.gold);
  flight.style.setProperty('--shadow', role.ink);
  if (scene) matte.style.backgroundImage = 'url("' + scene.src + '")';
  else matte.style.background = role.base;
  image.style.visibility = 'hidden';
  if (rig) canvas.addEventListener('webglcontextlost', lost);
  let handed = false;
  function release() {
    if (handed) return;
    handed = true;
    if (rig) {
      canvas.removeEventListener('webglcontextlost', lost);
      free(rig);
    }
    frame.remove();
    film.remove();
    flight.style.width = end.width + 'px';
    flight.style.height = end.height + 'px';
    flight.style.boxShadow =
      flight.style.borderRadius =
      image.style.visibility =
      image.style.clipPath =
        '';
    flight.style.removeProperty('--rim');
    flight.style.removeProperty('--shadow');
  }
  function draw(t: number): Pose {
    const enter = 1 - fade(duet ? -25 : 0, role.enter, t);
    const settle = enter * enter;
    const gather = fade(fold, handoff - 30, t),
      bend = Math.sin(gather * Math.PI);
    const show = fade(fold + 20, fold + 177, t);
    const align = fade(fold - 10, fold + 202, t);
    const scale1 = zoom * (scale / zoom) ** gather;
    const az = role.zoom;
    const push = 1 + az * settle;
    const magnify = scale1 * push;
    const heroX = hero.x + hero.w * settle * role.dx;
    const cx = mix(heroX, w * 0.5, gather),
      cy = mix(hero.y, h * 0.42, gather);
    const px = cx + bounds.left - end.x,
      py = cy + bounds.top - end.y;
    const yawRate = fade(fold + 54, handoff - 76, t);
    const turn = match ? 0 : yawRate < 0.5 ? yawRate * 180 : (yawRate - 1) * 180;
    const roll = (end.rotation - 6) * gather;
    const tilt = 7 * gather;
    const yaw = turn - tilt * 0.6 + (!match ? 0 : role.tilt * bend);
    const cardOnly = match ? yawRate >= 0.985 : yawRate >= 0.5;
    const shine = pulse(t, fold + 244, 99);
    const [factor, ex, ey] = role.aim;
    const artScale = mix(1, factor, align);
    const ax = (ex - 0.5) * align,
      ay = (ey - 0.5) * align;
    if (!handed) {
      if (t >= handoff - 14) {
        release();
        flight.style.opacity = '1';
        flight.style.transform = landingTransform(startX, startY, 7, end.rotation - 6, scale);
      } else {
        flight.style.opacity = String(
          role.coverFirst ? fade(126, 282, t) : fade(duet ? -60 : 30, duet ? 162 : 270, t)
        );
        flight.style.transform =
          'translate(-50%,-50%) translate(' +
          px +
          'px,' +
          py +
          'px) perspective(800px) rotateZ(' +
          roll +
          'deg) rotateX(' +
          tilt +
          'deg) rotateY(' +
          yaw +
          'deg) scale(' +
          magnify / size +
          ')';
        flight.style.borderRadius = show * 6 + '% / ' + show * 4.28 + '%';
        if (show > 0)
          flight.style.boxShadow =
            '0 ' +
            show * 9 +
            'px ' +
            show * 27 +
            'px ' +
            role.ink +
            'a8,0 0 ' +
            show * 19 +
            'px ' +
            role.accent +
            '82';
        matte.style.opacity = String(show);
        // Move the whole art into its print crop. No independent face morph or
        // shared-alpha dissolve; a single boundary owns every visible pixel.
        if (!cardOnly) {
          rig?.mesh.draw(Math.max(0, t / 1000), false);
          canvas.style.transform =
            'translate(-50%,-50%) translate(' +
            ax * end.width * size +
            'px,' +
            ay * end.height * size +
            'px) scale(' +
            (artScale * size * aHeight) / rectHeight / zoom +
            ')';
          if (!rig) {
            canvas.style.maskImage =
              'linear-gradient(#000 68%,rgba(0,0,0,' +
              (k === 'kaho' ? fade(1484, 1602, t) : align) +
              ') 99%)' +
              (k === 'kaho' || k === 'maki' || k === 'kanon' || k === 'tomari'
                ? ',linear-gradient(to right,rgba(0,0,0,' +
                  align +
                  '),black 8%, black 83%,rgba(0,0,0,' +
                  align +
                  '))'
                : '');
            canvas.style.maskComposite = 'intersect';
          }
        }
        frame.style.visibility = cardOnly ? 'hidden' : 'visible';
        image.style.visibility = match
          ? yawRate > 0.035
            ? 'visible'
            : 'hidden'
          : cardOnly
            ? 'visible'
            : 'hidden';
        film.style.opacity = String(
          fade(fold + 75, fold + 159, t) * (1 - fade(handoff - 144, handoff - 39, t))
        );
        const crop = (1 - align) * 42;
        // The closed hem of the dress is not part of the silhouette above
        // the sleeve. Seat it before the bottom of the matte becomes opaque.
        const foot = Math.min(crop, 19 * (1 - fade(fold + 32, fold + 121, t)));
        frame.style.overflow = t >= fold + 180 ? 'hidden' : 'visible';
        if (!match) {
          frame.style.clipPath = `inset(-${crop}% -${crop}% -${foot}% round ${show * 5}%)`;
          film.style.setProperty('--line', yawRate * 150 - 25 + '%');
        } else {
          const amount = clamp((yawRate - 0.05) / 0.895);
          const rises = k === 'kaho';
          const rim = (rises ? 1 - amount : amount) * 149 - 24;
          const p = rim + 13,
            q = rim - 13;
          if (rises) {
            // This wider source ends above the print's rules text. Bring the
            // real bottom edge up through the lake before the crop could show.
            frame.style.clipPath = `polygon(-${crop}% -${crop}%,${100 + crop}% -${crop}%,${100 + crop}% ${q + crop * 0.74}%,-${crop}% ${p + crop * 0.74}%)`;
            image.style.clipPath = `polygon(0 ${p - 0.45}%,100% ${q - 0.45}%,100% 100%,0 100%)`;
          } else {
            frame.style.clipPath = `polygon(-${crop}% ${p - crop * 0.74}%,${100 + crop}% ${q - crop * 0.74}%,${100 + crop}% ${100 + foot}%,-${crop}% ${100 + foot}%)`;
            image.style.clipPath = `polygon(0 0,100% 0,100% ${q + 0.45}%,0 ${p + 0.45}%)`;
          }
          film.style.setProperty('--line', (rim + 13) / 1.26 + '%');
        }
      }
    }
    const ah = end.height * magnify * artScale;
    return {
      ...hero,
      x: cx + ax * end.width * magnify,
      y: cy + ay * end.height * magnify,
      w: ah * role.art,
      h: ah,
      gather,
      shine,
      paperW: end.width * magnify,
      paperH: end.height * magnify,
      rotate: roll,
      animated: !!rig,
    };
  }
  return { draw, release };
}
