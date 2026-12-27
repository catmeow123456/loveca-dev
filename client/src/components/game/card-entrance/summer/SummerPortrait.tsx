import type { TakeScenePortrait } from '../scenePortrait';
import { useLayoutEffect, useRef, type RefObject, type CSSProperties } from 'react';
import type { LandingPresentation } from '../CardLanding';
import { readLandingSite, type LandingLeadIn } from '../landingSite';
import { fade, scaleCanvas } from './light';
import { initial, drawPortrait } from './portrait';
import { palette, arrive, collect, type Artist, type SummerProfile } from './stage';
import { screen, reflectors, reflect, installScenery, showStadium } from './arena';
import { lanternSet, showNight } from './lanterns';
import { showGarden } from './garden';
import './summer.css';
type Props = {
  presentation: LandingPresentation;
  profile: SummerProfile;
  image: HTMLImageElement;
  takeRig: TakeScenePortrait;
  backdrop: HTMLImageElement | null;
  startedAt: number;
  leadInRef: RefObject<LandingLeadIn | null>;
  onDone: () => void;
};
function Name({ name, id }: { name: string; id: Artist }) {
  return (
    <div className="aq-name" data-stage={id}>
      <span>{name}</span>
      <svg viewBox="0 0 520 92" aria-hidden="true" fill="none" preserveAspectRatio="none">
        <defs>
          <linearGradient id="aq-fade">
            <stop stopColor="currentColor" stopOpacity={0} />
            <stop offset=".88" stopColor="currentColor" />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
          <g id="aq-bar">
            <path d="M1,48 C37,48 84,45 119,41 L126,42 Q91,47 1,48" fill="url(#aq-fade)" />
            <path d="M33,52 Q108,51 121,47" stroke="url(#aq-fade)" strokeWidth=".95" />
            <path
              d="M136,33 Q137.5,40 146,41 Q137,42 136,50 Q135,42 126,41 Q135,40 136,33Z"
              fill="currentColor"
            />
            <path d="M166,78 Q210,76 243,80.4" stroke="url(#aq-fade)" strokeWidth=".95" />
          </g>
        </defs>
        <use href="#aq-bar" transform="translate(-15,0)" />
        <use href="#aq-bar" transform="translate(535,0) scale(-1,1)" />
        {id === 'chika-pb2' ? (
          <g fill="currentColor">
            {[0, 60, 120, 180, 240, 300].map((a) => (
              <ellipse
                key={a}
                cx="260"
                cy="73.5"
                rx="2.3"
                ry="4.7"
                transform={'rotate(' + a + ' 260 80)'}
              />
            ))}
            <circle cx={260} cy={80} r={2.6} fill="#fff" />
          </g>
        ) : id === 'kanan-pb2' || id === 'yoshiko-pb2' ? (
          <g stroke="currentColor" strokeWidth="1.3">
            <path d="M238 80Q246 80 249 76C255 69 268 88 273 84C284 77 261 70 258 79C254 90 234 80 248 76C259 74 268 89 275 82Q277 80 282 80" />
            <circle cx="260" cy="80" r="2" fill="#fff" />
          </g>
        ) : (
          <>
            <path d="M249,80 L260,75 271,80 260,85Z" stroke="currentColor" strokeWidth="1.3" />
            <path d="M257,80 L260,77 263,80 260,83Z" fill="#fff" />
          </>
        )}
      </svg>
    </div>
  );
}
export function SummerPortrait({
  profile,
  presentation,
  image,
  takeRig,
  backdrop,
  startedAt,
  leadInRef,
  onDone,
}: Props) {
  const back = useRef<HTMLDivElement>(null),
    front = useRef<HTMLDivElement>(null),
    done = useRef(onDone);
  const id = profile.id,
    colors = palette[id];
  useLayoutEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useLayoutEffect(() => {
    const mount = readLandingSite(presentation.target, true),
      surface = leadInRef.current?.card;
    const board =
      mount?.board ?? document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
    const bounds = mount?.bounds ?? board?.getBoundingClientRect();
    if (!bounds?.width || !board || !surface) {
      done.current();
      return;
    }
    const { width: w, height: h, left, top } = bounds;
    // In the folded layout there is no target. The shared player decides if a
    // real flight is possible at take-off. The portrait remains available.
    const height = Math.min(h * 0.255, w * 0.54);
    const site = mount ?? {
      bounds,
      startX: 0,
      startY: 0,
      scale: 1,
      end: { x: left + w * 0.5, y: top + h * 0.42, width: (height * 5) / 7, height, rotation: 0 },
    };
    const base = back.current!,
      layer = front.current!;
    const plate = base.querySelector<HTMLCanvasElement>('.aq-panorama')!;
    const name = layer.querySelector<HTMLElement>('.aq-name')!;
    for (const el of [base, layer]) {
      Object.assign(el.style, {
        left: left + 'px',
        top: top + 'px',
        width: w + 'px',
        height: h + 'px',
      });
      el.hidden = false;
    }
    const k = initial(id, w, h, image.naturalWidth / image.naturalHeight),
      s = screen(w, h, k.h, id);
    name.style.top = Math.min(h * 0.817, k.y + k.h * 0.302) + 'px';
    const alt =
      (id === 'dia-pb2' || id === 'ruby-pb2') && presentation.target.cardCode.endsWith('-R');
    let artist: ReturnType<typeof drawPortrait> | undefined,
      frame = 0;
    const hide = () => {
      cancelAnimationFrame(frame);
      artist?.release();
      base.hidden = layer.hidden = true;
    };
    const lost = () => {
      hide();
      done.current();
    };
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => {
      if (reduce.matches) lost();
    };
    reduce.addEventListener('change', change);
    try {
      artist = drawPortrait(site, surface, alt, profile, image, takeRig, lost);
      const frontC = scaleCanvas(layer.querySelector('canvas')!, w, h, 1.65),
        desk = scaleCanvas(base.querySelector<HTMLCanvasElement>('.aq-lights')!, w, h, 1.23);
      const cards = reflectors(board, bounds, presentation.target.objectId);
      const lamps = id === 'kanan-pb2' || id === 'yoshiko-pb2' ? lanternSet() : null;
      installScenery(scaleCanvas(plate, w, h, 1.3), s, backdrop);
      const tick = (now: number) => {
        try {
          const t = Math.max(0, now - startedAt);
          if (t >= arrive + 142) {
            hide();
            return;
          }
          const open = fade(0, 184, t),
            out = fade(collect + 133, arrive + 136, t);
          base.style.opacity = String(open * (1 - out));
          name.style.opacity = String(
            fade(262, 495, t) * (1 - fade(collect - 87, collect + 91, t))
          );
          name.style.setProperty('--spread', String(1 - fade(224, 587, t)));
          if (!leadInRef.current || t >= arrive) {
            artist?.release();
            layer.hidden = true;
          } else if (artist) {
            const pose = artist.draw(t);
            frontC.clearRect(0, 0, w, h);
            desk.clearRect(0, 0, w, h);
            const paint = id === 'chika-pb2' ? showGarden : showStadium;
            const key = lamps
              ? showNight(desk, frontC, s, pose, t, plate, lamps)
              : paint(desk, frontC, s, pose, t, plate);
            reflect(desk, cards, h, key, t);
          }
          frame = requestAnimationFrame(tick);
        } catch (e) {
          console.error(e);
          lost();
        }
      };
      tick(performance.now());
    } catch (e) {
      console.error(e);
      lost();
    }
    return () => {
      reduce.removeEventListener('change', change);
      hide();
    };
  }, [id, presentation, profile, startedAt, image, takeRig, backdrop, leadInRef]);
  const css = {
    '--ink': colors.ink,
    '--tint': colors.tint,
    '--edge': colors.edge,
    '--name': colors.light,
  } as CSSProperties;
  return (
    <>
      <div
        ref={back}
        data-testid="card-entrance"
        data-stage={id}
        className="aq-back"
        style={css}
        aria-label={profile.name + '登场'}
      >
        <div className="aq-dusk" />
        <canvas className="aq-panorama" />
        <canvas className="aq-lights" />
      </div>
      <div ref={front} className="aq-front" aria-hidden="true" style={css}>
        <canvas />
        <Name name={profile.name} id={id} />
      </div>
    </>
  );
}
