import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import type { EntranceStageTarget } from '@/lib/cardEntranceLanding';
import { createCardEntranceMesh } from '@/lib/cardEntranceMesh';
import { entranceTimeline as time } from '@/lib/cardEntranceTimeline';
import { readLandingSite, type LandingLeadIn } from '../landingSite';
import { lighting } from './light';
import { portraitLight, trioProjection } from './portraitLight';
import { dressPrint } from './sleeve';
import {
  layout,
  phase,
  position,
  printEdge,
  printReveal,
  px,
  smooth,
  transform,
  travelPose,
  type ScenicId,
} from './motion';
import { closeUpLighting } from './closeUp';
import './scenic.css';

interface Props {
  id: ScenicId;
  afterFusion: boolean;
  profile: CardEntranceProfile;
  image: HTMLImageElement;
  blink: HTMLImageElement | null;
  startedAt: number;
  target: EntranceStageTarget;
  leadInRef: RefObject<LandingLeadIn | null>;
  onDone: () => void;
}

/** The portrait and the actual print share one pose up to the existing landing clock. */
export function ScenicPortrait({
  id,
  afterFusion,
  profile,
  image,
  blink,
  startedAt,
  target,
  leadInRef,
  onDone,
}: Props) {
  const framed = id === 'kosuzu';
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLCanvasElement>(null);
  const under = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const name = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const stage = root.current,
      art = canvas.current,
      shell = panel.current,
      back = under.current,
      front = over.current,
      title = name.current;
    const board = document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
    const bounds = board?.getBoundingClientRect();
    const lead = leadInRef.current;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (
      !stage ||
      !art ||
      !shell ||
      !paper.current ||
      !back ||
      !front ||
      !title ||
      !board ||
      !bounds?.width ||
      !bounds.height ||
      !lead ||
      media.matches
    )
      return done.current();

    let mesh: ReturnType<typeof createCardEntranceMesh> = null;
    let print: ReturnType<typeof dressPrint> | undefined;
    let raf = 0,
      stopped = false;
    const end = () => {
      if (!stopped) done.current();
    };
    try {
      const v = layout(id, bounds);
      const { view, w, h, left, top, frameHeight: base } = v;
      Object.assign(stage.style, { width: px(w), height: px(h), left: px(left), top: px(top) });
      stage.style.setProperty('--glint', view.glint);
      stage.style.setProperty('--shadow', view.shadow);
      stage.style.setProperty('--ink', view.ink);
      stage.style.setProperty('--tint', view.tint);
      Object.assign(title.style, { top: px(v.nameTop), fontSize: px(v.nameSize) });
      Object.assign(shell.style, { width: px(base * 0.715), height: px(base) });
      const factor = window.devicePixelRatio < 1.42 ? 1.32 : 1;
      Object.assign(art.style, { width: px(v.width * factor), height: px(v.height * factor) });
      mesh = createCardEntranceMesh(
        art,
        image,
        profile.mesh,
        profile.blink && blink ? { image: blink, faces: profile.blink.faces } : undefined,
        portraitLight(id),
        id === 'royal-trio' ? trioProjection : ''
      );
      if (!mesh) return end();
      media.addEventListener('change', end);
      art.addEventListener('webglcontextlost', end);
      const cast = (framed ? closeUpLighting : lighting)(
        v,
        board,
        target.objectId,
        back,
        front,
        paper.current
      );
      print = dressPrint(lead.card, v);
      lead.paintFlight = (site, shadow, elapsed) => {
        shell.style.visibility = 'hidden';
        title.style.opacity = '0';
        const pose = travelPose(v, site, elapsed);
        print?.paint(pose, site, 1, elapsed, shadow);
        if (elapsed >= time.flight) {
          stage.style.display = 'none';
          return;
        }
        const t = time.landingAt + elapsed;
        const f = phase(id, t, afterFusion);
        stage.style.setProperty('--focus', String(f.focus));
        cast(t, f, pose);
      };
      let site: ReturnType<typeof readLandingSite> | undefined;
      const frame = (now: number) => {
        if (stopped || !leadInRef.current) return;
        const ms = now - startedAt;
        if (ms >= time.landingAt) return;
        try {
          if (ms >= 0) {
            const f = phase(id, ms, afterFusion);
            if (ms >= view.gather && site === undefined) {
              site = readLandingSite(target, true);
              if (site) shell.style.width = px((base * site.end.width) / site.end.height);
            }
            if (site === null) {
              stage.style.opacity = String(1 - smooth(framed ? 1490 : view.gather, 1710, ms));
              if (framed) {
                f.visible *= 1 - smooth(1200, 1490, ms);
                f.cut = 0;
                f.register = 0;
              }
            }
            const { p, artScale, dx, dy } = position(v, f, site);
            const { cut, reflection } = printReveal(target.cardCode, site ? f.cut : 0);
            stage.style.setProperty('--focus', String(f.focus));
            title.style.opacity = String(f.title);
            title.style.setProperty('--line', String(f.line));
            title.style.transform = `translate(-50%,-50%) translateY(${px((1 - f.title) * 9)})`;
            if (cut < 1) {
              shell.style.opacity = String(f.visible);
              shell.style.transform = transform(p, base, left, top);
              const crop = site ? f.crop : 0;
              const edge = printEdge(cut, view.direction);
              shell.style.setProperty('--close', String(framed || site ? f.mount : 0));
              shell.style.setProperty('--reflection', String(reflection));
              if (framed) {
                shell.style.setProperty('--gloss', String((1 - f.entry) * 0.92 + 0.08));
                shell.style.setProperty('--seal', String(site ? f.register : 0));
              } else
                shell.style.clipPath = `inset(${-14 * (1 - crop)}% ${-102 * (1 - crop)}% round ${4.55 * crop}% / ${3.22 * crop}%)`;
              art.style.transform = `translate(-50%,-50%) translate3d(${px(dx)},${px(dy)},0) scale(${artScale / factor})`;
              shell.style.setProperty('--edge', String(edge.center) + '%');
              shell.style.setProperty('--angle', String(edge.angle) + 'deg');
              shell.style.setProperty(
                '--shine',
                String(smooth(0, 0.187, cut) * (1 - smooth(0.85, 1, cut)))
              );
              mesh?.draw(ms * 0.001, false);
            } else shell.style.visibility = 'hidden';
            if (site) print?.paint(p, site, cut, ms - time.landingAt, null, reflection);
            cast(ms, f, p, site === null);
          }
          raf = requestAnimationFrame(frame);
        } catch {
          end();
        }
      };
      raf = requestAnimationFrame(frame);
    } catch {
      end();
    }
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      delete lead.paintFlight;
      media.removeEventListener('change', end);
      art.removeEventListener('webglcontextlost', end);
      print?.dispose();
      mesh?.dispose();
    };
  }, [id, afterFusion, profile, image, blink, startedAt, target, leadInRef, framed]);
  const details = (
    <>
      <canvas ref={over} className="scenic-front" />
      <div ref={name} className="scenic-name" aria-label={profile.name}>
        <div className="scenic-script" aria-hidden="true">
          {profile.name.split('&').map((s, i) => (
            <span key={s}>
              {i > 0 && <i>&amp;</i>}
              <b>{s}</b>
            </span>
          ))}
        </div>
        <div className="scenic-ornament" aria-hidden="true">
          <i />
          <svg viewBox="-18 -10 36 20">
            {id === 'kosuzu' ? (
              <path d="M-17 -1 Q-10 -7 -1 0 Q-8 5 -17 -1M0 1Q9 -10 17 -4Q13 4 0 1" />
            ) : id === 'rin-hanayo' ? (
              <path
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                d="M0 0 C19 -20 19 20 0 0 C-19 -20 -19 20 0 0 Z"
              />
            ) : (
              <path d="M-13 -6L-6 0 0 -8 6 0 13 -6 10 4 -10 4 ZM-9 6H9V8H-9Z" />
            )}
          </svg>
          <i />
        </div>
      </div>
    </>
  );
  return (
    <div
      className="scenic-portrait"
      data-piece={id}
      data-testid="card-entrance"
      ref={root}
      aria-label={profile.name + '登场'}
    >
      <div className="scenic-veil" />
      <canvas ref={under} className="scenic-back" />
      <div ref={panel} className="scenic-panel">
        <div className="scenic-paper">
          <canvas ref={paper} />
        </div>
        <canvas ref={canvas} className="scenic-art" />
        {framed && details}
        <div className="scenic-shine" />
        <div className="scenic-cover" />
      </div>
      {!framed && details}
    </div>
  );
}
