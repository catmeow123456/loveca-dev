import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { createCardEntranceMesh } from '@/lib/cardEntranceMesh';
import { entranceTimeline as timing } from '@/lib/cardEntranceTimeline';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import type { EntranceStageTarget } from '@/lib/cardEntranceLanding';
import { readLandingSite, type LandingLeadIn } from '../landingSite';
import { waitingReturnTimeline as back } from '@/lib/waitingReturnEntrance';
import {
  smooth,
  framing,
  portraitPose,
  flightPose,
  poseTransform,
  gatherAt,
  titleFrame,
  type Pose,
} from './motion';
import { createFestival } from './festival';
import { rimLight } from './portraitLight';
import { makeSleeve, paintFlightShadow } from './sleeve';
import './summer.css';

type Props = {
  profile: CardEntranceProfile;
  image: HTMLImageElement;
  print: HTMLImageElement;
  target: EntranceStageTarget;
  leadInRef: RefObject<LandingLeadIn | null>;
  startedAt: number;
  hasReturn: boolean;
  onDone: () => void;
};
const px = (v: number) => v + 'px';
export function MiaSummer({
  profile,
  image,
  print,
  target,
  leadInRef,
  startedAt,
  hasReturn,
  onDone,
}: Props) {
  const scene = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLCanvasElement>(null);
  const field = useRef<HTMLCanvasElement>(null);
  const costume = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const root = scene.current;
    const meshCanvas = art.current;
    const bg = field.current;
    const panel = costume.current;
    const label = title.current;
    const lead = leadInRef.current;
    const board = document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
    const bounds = board?.getBoundingClientRect();
    const pref = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (
      !root ||
      !meshCanvas ||
      !bg ||
      !panel ||
      !label ||
      !lead ||
      !board ||
      !bounds?.width ||
      !bounds.height ||
      pref.matches
    )
      return done.current();

    let raf = 0;
    let disposed = false;
    let mesh: ReturnType<typeof createCardEntranceMesh> = null;
    let sleeve: ReturnType<typeof makeSleeve> | undefined;
    const abort = () => {
      if (!disposed) done.current();
    };
    pref.addEventListener('change', abort);
    meshCanvas.addEventListener('webglcontextlost', abort);
    try {
      const { w, h, artHeight } = framing(bounds);
      const { left, top } = bounds;
      const base = { x: left, y: top, height: artHeight };
      // A relay may still be rotating the outgoing card. Never size the portrait
      // from its transient bounding box. Read the landing geometry only at gather.
      const slot = board.querySelector<HTMLElement>(
        `[data-battle-ui-anchor*="-stage-"] [data-object-id="${CSS.escape(target.objectId)}"]`
      );
      const artWidth = (artHeight * image.naturalWidth) / image.naturalHeight;
      Object.assign(root.style, { width: px(w), height: px(h), left: px(left), top: px(top) });
      Object.assign(panel.style, { width: px(artWidth), height: px(artHeight) });
      const paint = createFestival(bg, board, bounds, slot);
      mesh = createCardEntranceMesh(meshCanvas, image, profile.mesh, undefined, rimLight);
      if (!mesh) throw new Error('Cannot initialize portrait renderer');
      sleeve = makeSleeve(lead.card, print, bounds, target.cardCode);
      const evening = (t: number, pose: Pose) => {
        if (t >= timing.landingAt + timing.flight) {
          root.style.display = 'none';
          return;
        }
        const light = smooth(0, 152, t) * (1 - smooth(1470, 2240, t));
        root.style.setProperty('--dusk', String(light));
        paint(t, pose);
      };
      // The common landing clock takes over both the card and the light at takeoff.
      lead.paintFlight = (site, shadow, elapsed) => {
        panel.style.visibility = 'hidden';
        label.style.opacity = '0';
        const pose = flightPose(site, elapsed);
        sleeve?.paint(pose, site.end);
        if (shadow) paintFlightShadow(shadow, site.end, elapsed, pose);
        evening(timing.landingAt + elapsed, pose);
      };
      let site: ReturnType<typeof readLandingSite> | undefined;
      const tick = (now: number) => {
        const t = now - startedAt;
        if (disposed || !leadInRef.current || t >= timing.landingAt) return;
        try {
          if (t >= 0) {
            if (t >= gatherAt && site === undefined) site = readLandingSite(target, true);
            if (site === null) root.style.opacity = String(1 - smooth(gatherAt, 1670, t));
            const pose = portraitPose(t, bounds, site);
            const mark = titleFrame(t);
            label.style.opacity = String(mark.opacity);
            label.style.transform = `translate(-50%,${px(10 * (1 - mark.opacity))})`;
            label.style.setProperty('--line', String(mark.line));
            // At the thin edge switch faces in one frame. Never overlap printed faces.
            if (pose.front) {
              panel.style.visibility = 'hidden';
            } else {
              panel.style.opacity = String(
                smooth(hasReturn ? back.end - back.portraitAt : 85, hasReturn ? 287 : 242, t)
              );
              panel.style.transform = poseTransform(pose, base);
              panel.style.setProperty('--seal', String(pose.film));
              panel.style.borderRadius = px(artWidth * 0.046 * pose.film);
              mesh?.draw(t * 0.001, false);
            }
            if (site) sleeve?.paint(pose, site.end);
            evening(t, pose);
          }
          raf = requestAnimationFrame(tick);
        } catch {
          abort();
        }
      };
      raf = requestAnimationFrame(tick);
    } catch {
      abort();
    }
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      pref.removeEventListener('change', abort);
      meshCanvas.removeEventListener('webglcontextlost', abort);
      delete lead.paintFlight;
      mesh?.dispose();
      sleeve?.dispose();
    };
  }, [profile, image, print, target, leadInRef, startedAt, hasReturn]);
  return (
    <div
      className="mia-summer"
      ref={scene}
      data-testid="card-entrance"
      aria-label={profile.name + '登场'}
    >
      <div className="mia-evening" />
      <canvas className="mia-festival" ref={field} />
      <div className="mia-costume" ref={costume}>
        <div className="mia-card-matte" />
        <canvas className="mia-art" ref={art} />
      </div>
      <div ref={title} className="mia-title">
        <span>{profile.name}</span>
        <div className="mia-hana" aria-hidden="true">
          <i />
          <svg width="26" height="26" viewBox="-13 -13 26 26">
            {[0, 90, 180, 270].map((a) => (
              <path
                key={a}
                transform={'rotate(' + a + ')'}
                d="M0 -1.8 Q-6.6 -5 -3.7 -10.5 Q-1 -12 0 -9 Q1 -12 3.7 -10.5 Q6.6 -5 0 -1.8Z"
              />
            ))}
            <circle cx="0" cy="0" r="1.4" fill="#fff8c4" />
          </svg>
          <i />
        </div>
      </div>
    </div>
  );
}
