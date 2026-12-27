import type { TakeScenePortrait } from '../scenePortrait';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { LandingPresentation } from '../CardLanding';
import './portrait.css';
import { readLandingSite, type LandingLeadIn } from '../landingSite';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import { fade, scaleCanvas } from './light';
import { initialPose, portrait, arrive, collect } from './portrait';
import { paintGlass } from './hall';
import { createWingTexture } from './wing';
import { catchLight, onTable, reflectors } from './catch';
type Props = {
  presentation: LandingPresentation;
  profile: CardEntranceProfile;
  image: HTMLImageElement;
  takeRig: TakeScenePortrait;
  startedAt: number;
  leadInRef: RefObject<LandingLeadIn | null>;
  onDone: () => void;
};

function Name({ name }: { name: string }) {
  return (
    <div className="ren-name">
      {name}
      <svg viewBox="0 0 480 86" fill="none" aria-hidden="true" preserveAspectRatio="none">
        <defs>
          <linearGradient id="ren-glint">
            <stop stopColor="#f5c796" stopOpacity="0" />
            <stop offset=".77" stopColor="#ffddb1" />
            <stop offset="1" stopColor="#ffffec" />
          </linearGradient>
          <g id="ren-serif">
            <path d="M0 41.5L117 40.7 119 41.5 117 42.3Z" fill="url(#ren-glint)" />
            <path
              d="M130 32Q131 41 138 41.5Q131 42 130 51Q129 42 122 41.5Q129 41 130 32"
              fill="#ffedbf"
            />
            <path
              d="M100 45L117 45L120 47M100 38L117 38L120 36"
              stroke="url(#ren-glint)"
              strokeWidth=".66"
            />
          </g>
        </defs>
        <use href="#ren-serif" />
        <use href="#ren-serif" transform="translate(480,0) scale(-1,1)" />
        <path d="M164 81L227 80 231 81 227 82Z" fill="url(#ren-glint)" />
        <path d="M316 81L253 80 249 81 253 82Z" fill="url(#ren-glint)" />
        <path d="M240 76L245 81 240 86 235 81Z" fill="#ffe3ab" />
      </svg>
    </div>
  );
}
export function RenPortrait({
  presentation,
  profile,
  image,
  takeRig,
  startedAt,
  onDone,
  leadInRef,
}: Props) {
  const back = useRef<HTMLDivElement>(null),
    front = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useLayoutEffect(() => {
    const mount = readLandingSite(presentation.target, true),
      surface = leadInRef.current?.card;
    const bounds =
      mount?.bounds ??
      document.querySelector('[data-battle-ui-anchor="battle-board"]')?.getBoundingClientRect();
    if (!bounds?.width || !surface) {
      done.current();
      return;
    }
    // Folded opponent stage on mobile: form the print at the centre. CardLanding
    // remeasures, and declines flight/contact if the target remains unmounted.
    const height = Math.min(0.255 * bounds.height, 0.54 * bounds.width);
    const site = mount ?? {
      bounds,
      scale: 1,
      startX: 0,
      startY: 0,
      end: {
        x: bounds.x + bounds.width * 0.5,
        y: bounds.y + bounds.height * 0.42,
        width: (height * 5) / 7,
        height,
        rotation: 0,
      },
    };
    const base = back.current!,
      layer = front.current!;
    const { width: w, height: h, left, top } = site.bounds;
    const panes = base.querySelector<HTMLCanvasElement>('.ren-window')!,
      rim = base.querySelector<HTMLCanvasElement>('.ren-table')!;
    const trail = layer.querySelector('canvas')!,
      name = layer.querySelector<HTMLElement>('.ren-name')!;
    for (const section of [base, layer])
      Object.assign(section.style, {
        left: left + 'px',
        top: top + 'px',
        width: w + 'px',
        height: h + 'px',
      });
    base.hidden = false;
    layer.hidden = false;
    const { ah, y } = initialPose(w, h);
    name.style.top = Math.min(h * 0.825, y + ah * 0.286) + 'px';
    const kimono = presentation.target.cardCode.endsWith('-R');
    let artist: ReturnType<typeof portrait> | undefined,
      frame = 0;
    const stop = () => {
      cancelAnimationFrame(frame);
      artist?.dispose();
      base.hidden = true;
      layer.hidden = true;
    };
    const lost = () => {
      stop();
      done.current();
    };
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => {
      if (query.matches) lost();
    };
    query.addEventListener('change', change);
    try {
      artist = portrait(site, surface, kimono, image, takeRig, lost);
      const cards = mount
        ? reflectors(mount.board, mount.bounds, presentation.target.objectId)
        : [];
      const glints = scaleCanvas(trail, w, h, 1.55),
        desk = scaleCanvas(rim, w, h, 1.04);
      const velvet = createWingTexture();
      paintGlass(panes, w, h, ah, y - 0.5 * ah, velvet);
      const tick = (now: number) => {
        try {
          const t = Math.max(0, now - startedAt);
          if (t > arrive + 164) {
            stop();
            return;
          }
          const fadeIn = fade(0, 245, t),
            out = fade(collect + 108, arrive + 160, t);
          base.style.opacity = String(fadeIn * (1 - out));
          panes.style.opacity = String(fade(16, 406, t) * (1 - fade(collect - 24, arrive + 91, t)));
          panes.style.transform =
            'scale(' + (1 + 0.048 * (1 - fade(0, 890, t)) - 0.038 * out) + ')';
          name.style.opacity = String(
            fade(287, 518, t) * (1 - fade(collect - 82, collect + 125, t))
          );
          if (!leadInRef.current || t >= arrive) {
            artist?.dispose();
            layer.hidden = true;
          } else if (artist) {
            const pose = artist.draw(t);
            const key = catchLight(glints, w, h, ah, pose, t, kimono, velvet);
            onTable(desk, w, h, cards, t, key);
          }
          frame = requestAnimationFrame(tick);
        } catch (e) {
          console.error(e);
          lost();
        }
      };
      tick(performance.now());
    } catch (err) {
      console.error(err);
      lost();
    }
    return () => {
      query.removeEventListener('change', change);
      stop();
    };
  }, [profile, image, takeRig, presentation, startedAt, leadInRef]);
  return (
    <>
      <div
        className="ren-back"
        data-testid="card-entrance"
        aria-label={profile.name + '登场'}
        ref={back}
      >
        <div className="ren-night" />
        <canvas className="ren-window" />
        <canvas className="ren-table" />
      </div>
      <div className="ren-front" aria-hidden="true" ref={front}>
        <canvas />
        <Name name={profile.name} />
      </div>
    </>
  );
}
