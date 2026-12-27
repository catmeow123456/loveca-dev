import type { TakeScenePortrait } from '../scenePortrait';
import { useId, useLayoutEffect, useRef, type RefObject } from 'react';
import type { LandingPresentation } from '../CardLanding';
import { readLandingSite, type LandingLeadIn } from '../landingSite';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import type { DoubleRelaySource } from '@/lib/doubleRelayEntrance';
import { getBattleStageAnchor, getBattleWaitingRoomAnchor } from '@/lib/battleUiAnchors';
import { getLandingCardGeometry } from '@/lib/cardEntranceLanding';
import { cardEdges, bounce } from '../cardEdgeLight';
import { placeSky, skyLights, catchLight, palm } from './environment';
import { drawPortrait, type Site } from './portrait';
import { makePetals } from './petals';
import { scaleCanvas, fade, glow, pulse } from '../ren/light';
import { arrive, collect, leave, departed } from './timing';
import './night.css';

type Props = {
  profile: CardEntranceProfile;
  takeRig: TakeScenePortrait;
  presentation: LandingPresentation;
  image: HTMLImageElement;
  backdrop: HTMLImageElement | null;
  startedAt: number;
  leadInRef: RefObject<LandingLeadIn | null>;
  relay?: DoubleRelaySource;
  onDone: () => void;
  onPreludeDone?: () => void;
};

function StarName({ name }: { name: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <div className="ng-name">
      <span>{name}</span>
      <svg fill="none" viewBox="0 0 520 100" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}thread`}>
            <stop stopColor="#6bfdda" stopOpacity="0" />
            <stop offset=".65" stopColor="#a0ffe9" />
            <stop offset="1" stopColor="#ffefb3" />
          </linearGradient>
          <g id={`${id}hem`} stroke={`url(#${id}thread)`}>
            <path strokeWidth="1.7" d="M8 54 Q65 50 101 44C121 42 113 57 101 47 Q93 40 128 41" />
            <path d="M36 35 Q75 58 123 43 M132 71 Q185 88 245 83" />
            <path
              fill="#fff4bd"
              stroke="none"
              d="M126 31Q126 41 135 41 Q126 41 126 52 Q126 41 117 41Q126 41 126 31Z"
            />
            <path stroke="none" fill="#83f8e2" d="M88 41 l4 4 -4 4 -4 -4Z" />
          </g>
        </defs>
        <use href={`#${id}hem`} />
        <use href={`#${id}hem`} transform="translate(520 0) scale(-1 1)" />
        <g fill="#ffe3a2">
          {[0, 72, 144, 216, 288].map((n) => (
            <path
              key={n}
              transform={'rotate(' + n + ' 260 83)'}
              d="M260 83 Q251 75 259 73 L260 75L261 73Q269 75 260 83"
            />
          ))}
        </g>
        <circle cx="260" cy="83" r="2.6" fill="#fff" />
      </svg>
    </div>
  );
}

function originFor(s: DoubleRelaySource, bounds: DOMRect) {
  const id = getBattleStageAnchor(s.side, s.slot.toLowerCase() as 'left' | 'center' | 'right');
  const stage = document.querySelector(`[data-battle-ui-anchor="${id}"]`);
  // The mobile drawer is already sliding out when an entrance starts.
  if (!stage || stage.closest('.battle-mobile-drawer')) return null;
  const slot = stage.firstElementChild?.getBoundingClientRect();
  const room = document
    .querySelector('[data-battle-ui-anchor="' + getBattleWaitingRoomAnchor(s.side) + '"]')
    ?.getBoundingClientRect();
  if (!slot?.width || !slot.height || !room?.width || !room.height) return null;
  const g = getLandingCardGeometry(slot, s.orientation);
  return {
    ...g,
    x: g.x - bounds.left,
    y: g.y - bounds.top,
    rx: room.left + room.width / 2 - bounds.left,
    ry: room.top + room.height / 2 - bounds.top,
  };
}
// Preserve the public outgoing card during image decode, before the entrance clock starts.
export function WaitingFlower({ source }: { source: DoubleRelaySource }) {
  const el = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const s = originFor(source, new DOMRect()),
      image = el.current!;
    if (!s) return;
    Object.assign(image.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '54',
      left: s.x + 'px',
      top: s.y + 'px',
      width: s.width + 'px',
      height: s.height + 'px',
      transform: 'translate(-50%,-50%) rotate(' + s.rotation + 'deg)',
    });
    image.hidden = false;
  }, [source]);
  return <img ref={el} alt="" className="ng-origin" hidden src={source.imagePath} />;
}

export function GinkoNight({
  takeRig,
  presentation,
  profile,
  image,
  backdrop,
  startedAt,
  leadInRef,
  relay,
  onPreludeDone,
  onDone,
}: Props) {
  const base = useRef<HTMLDivElement>(null),
    foreground = useRef<HTMLDivElement>(null),
    callbacks = useRef({ onDone, onPreludeDone });
  useLayoutEffect(() => {
    callbacks.current = { onDone, onPreludeDone };
  }, [onDone, onPreludeDone]);
  useLayoutEffect(() => {
    const target = readLandingSite(presentation.target, true);
    const mount = target?.element.closest('.battle-mobile-drawer') ? null : target;
    const board =
      mount?.board ?? document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
    const rect = mount?.bounds ?? board?.getBoundingClientRect(),
      surface = leadInRef.current?.card;
    if (!rect?.width || !rect.height || !board || !surface) {
      callbacks.current.onDone();
      return;
    }
    const { width: w, height: h, top, left } = rect;
    // A narrow board may have the opponent's field folded. Form the card in the
    // centre only. CardLanding rechecks the real slot before any travel or impact.
    const fh = Math.min(h * 0.24, w * 0.54);
    const site: Site = mount ?? {
      bounds: rect,
      startX: 0,
      startY: 0,
      scale: 1,
      end: { x: left + w * 0.5, y: top + h * 0.42, width: (fh * 5) / 7, height: fh, rotation: 0 },
    };
    const source = relay ? originFor(relay, rect) : null;
    const world = base.current!,
      face = foreground.current!;
    const plate = world.querySelector('canvas')!,
      name = face.querySelector<HTMLElement>('.ng-name')!;
    const original = world.querySelector('img');
    for (const el of [world, face]) {
      Object.assign(el.style, {
        left: left + 'px',
        top: top + 'px',
        width: w + 'px',
        height: h + 'px',
      });
      el.hidden = false;
    }
    let artist: ReturnType<typeof drawPortrait> | undefined,
      raf = 0,
      released = false,
      disposed = false;
    const stop = () => {
      disposed = true;
      cancelAnimationFrame(raf);
      artist?.release();
      world.hidden = face.hidden = true;
    };
    const lost = () => {
      if (!disposed) {
        stop();
        callbacks.current.onDone();
      }
    };
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pref = () => {
      if (mq.matches) lost();
    };
    mq.addEventListener('change', pref);
    try {
      artist = drawPortrait(
        site,
        surface,
        !presentation.target.cardCode.endsWith('-SEC'),
        takeRig,
        image,
        !!relay,
        lost
      );
      const sky = placeSky(scaleCanvas(plate, w, h, 1.42), w, h, backdrop);
      const b = scaleCanvas(world.querySelector<HTMLCanvasElement>('.ng-light')!, w, h, 1.4);
      const f = scaleCanvas(face.querySelector<HTMLCanvasElement>('canvas')!, w, h, 1.8);
      const cards = cardEdges(board, rect, presentation.target.objectId);
      const petals = relay ? makePetals(w, h) : null;
      if (source && original) {
        original.hidden = false;
        Object.assign(original.style, {
          left: source.x + 'px',
          top: source.y + 'px',
          width: source.width + 'px',
          height: source.height + 'px',
        });
      }
      const frame = (now: number) => {
        if (disposed) return;
        const t = now - startedAt;
        try {
          if (t >= arrive + 170) {
            stop();
            return;
          }
          if (relay && t >= 0 && !released) {
            released = true;
            callbacks.current.onPreludeDone?.();
          }
          const enter = fade(relay ? -1310 : 0, relay ? -515 : 199, t),
            exit = fade(collect + 70, arrive + 148, t);
          const skyOpacity = fade(relay ? -1190 : 0, relay ? -125 : 295, t);
          world.style.opacity = String(1 - exit);
          plate.style.opacity = String(skyOpacity);
          world.style.setProperty('--night', String(0.87 * enter));
          name.style.opacity = String(
            fade(241, 461, t) * (1 - fade(collect - 128, collect + 67, t))
          );
          name.style.setProperty('--spread', String(1 - fade(210, 548, t)));
          b.clearRect(0, 0, w, h);
          f.clearRect(0, 0, w, h);
          if (!leadInRef.current || t >= arrive) {
            artist?.release();
            face.hidden = true;
          } else if (artist) {
            const pose = artist.draw(t);
            skyLights(b, sky, w, h, t, !!relay);
            const dest = palm(pose),
              rise = fade(relay ? -470 : 93, relay ? -80 : 555, t);
            glow(b, dest.x, dest.y, 0.431 * pose.h, 0.363 * pose.h, '#ffc591', 0.22 * rise);
            // A collapsed opponent area has no physical departure anchor. Keep
            // the public flower motif in the sky without inventing a card slot.
            if (petals && t < 980) petals(b, f, source ?? sky.moon, pose, t);
            if (source && original) {
              const q = fade(leave, departed, t);
              original.style.opacity = String(1 - fade(departed - 87, departed, t));
              original.style.transform =
                'translate(-50%,-50%) translate(' +
                (source.rx - source.x) * q +
                'px,' +
                (source.ry - source.y) * q +
                'px) rotate(' +
                source.rotation * (1 - q) +
                'deg) scale(' +
                (1 - 0.3 * q) +
                ')';
              original.style.filter = 'brightness(' + (1 + 0.31 * pulse(t, -1136, 92)) + ')';
              if (t < -496) bounce(b, cards, source, 0.54 * h, pulse(t, -957, 246), '#ff9bca');
            }
            catchLight(f, pose, t, !!relay);
            const endRelease = fade(collect - 65, arrive, t);
            bounce(
              b,
              cards,
              dest,
              h * 0.65,
              Math.max(enter * 0.3 * (1 - skyOpacity), endRelease * 0.81),
              '#ffbd7a'
            );
            bounce(
              b,
              cards,
              sky.moon,
              h * 1.16,
              0.6 * skyOpacity * (1 - skyOpacity + exit),
              '#98fcf6'
            );
            if (t > collect)
              glow(b, pose.x, pose.y, pose.w * 0.82, pose.h * 0.92, '#78fbd9', 0.32 * pose.flash);
          }
          raf = requestAnimationFrame(frame);
        } catch (e) {
          console.warn('Ginko entrance interrupted', e);
          lost();
        }
      };
      frame(performance.now());
    } catch (e) {
      console.warn('Ginko entrance interrupted', e);
      lost();
    }
    return () => {
      stop();
      mq.removeEventListener('change', pref);
    };
  }, [startedAt, takeRig, leadInRef, image, backdrop, presentation, relay]);
  return (
    <>
      <div className="ng-world" ref={base} hidden aria-hidden="true">
        <div className="ng-veil" />
        <canvas className="ng-vista" />
        {relay && <img hidden className="ng-origin" src={relay.imagePath} alt="" />}
        <canvas className="ng-light" />
      </div>
      <div
        className="ng-front"
        ref={foreground}
        hidden
        role="img"
        aria-label={`${profile.name}登场`}
      >
        <canvas />
        <StarName name={profile.name} />
      </div>
    </>
  );
}
