import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { createCardEntranceMesh } from '@/lib/cardEntranceMesh';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import type { EntranceStageTarget } from '@/lib/cardEntranceLanding';
import { landingTransform, readLandingSite, type LandingLeadIn } from '../landingSite';
import { kanataFrame, sunsetEnd } from './kanataTimeline';
import { sunsetField } from './sunsetField';
import './kanataSunset.css';

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const px = (n: number) => `${n}px`;

export function KanataSunset({
  profile,
  image,
  blinkImage,
  startedAt,
  target,
  leadInRef,
  onDone,
}: {
  profile: CardEntranceProfile;
  image: HTMLImageElement;
  blinkImage: HTMLImageElement | null;
  startedAt: number;
  target: EntranceStageTarget;
  leadInRef: RefObject<LandingLeadIn | null>;
  onDone: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLCanvasElement>(null);
  const portraitRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<HTMLCanvasElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const stage = stageRef.current;
    const veil = veilRef.current;
    const field = fieldRef.current;
    const portrait = portraitRef.current;
    const art = artRef.current;
    const title = titleRef.current;
    if (!stage || !veil || !field || !portrait || !art || !title) return done.current();
    let frame = 0;
    let mesh: ReturnType<typeof createCardEntranceMesh> = null;
    let disposed = false;
    const abort = () => {
      if (!disposed) done.current();
    };
    // The shared preference is sampled at mount. If the OS hides the flight
    // mid-scene, release the real slot instead of completing an invisible trip.
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches) return abort();
    motion.addEventListener('change', abort);
    art.addEventListener('webglcontextlost', abort);
    try {
      const board = document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
      let site: ReturnType<typeof readLandingSite> | undefined;
      const box = board?.getBoundingClientRect();
      if (!board || !box?.width || !box.height) throw new Error('Missing tabletop');
      const { width: w, height: h } = box;
      const desktop = w >= 680;
      const height = Math.min(h * (desktop ? 0.89 : 0.79), w * (desktop ? 1.22 : 1.69));
      const width = (height * image.naturalWidth) / image.naturalHeight;
      Object.assign(stage.style, {
        left: px(box.left),
        top: px(box.top),
        width: px(w),
        height: px(h),
      });
      Object.assign(portrait.style, { width: px(width), height: px(height) });
      const drawSun = sunsetField(field, box, desktop, board, target.objectId);
      mesh = createCardEntranceMesh(
        art,
        image,
        profile.mesh,
        profile.blink && blinkImage ? { image: blinkImage, faces: profile.blink.faces } : undefined
      );
      if (!mesh) throw new Error('Missing portrait renderer');
      const centerX = w * 0.5;
      const fullY = h * (desktop ? 0.511 : 0.5);
      const faceBias = desktop ? -0.106 : -0.092;
      const faceX = centerX + width * (faceBias + 0.174);
      const faceY = fullY - height * 0.305;
      const draw = (now: number) => {
        if (disposed) return;
        const t = Math.max(0, now - startedAt);
        if (t >= sunsetEnd) {
          stage.style.visibility = 'hidden';
          return;
        }
        const f = kanataFrame(t);
        // A reused slot may still be turning upright when the portrait first appears.
        // Read its geometry once at pullback, after the previous member has left.
        if (f.pull > 0 && site === undefined) site = readLandingSite(target, true);
        // A closed opponent drawer has no destination. Fade the entire scene before
        // CardLanding releases the presentation, without flying towards another slot.
        if (site === null) stage.style.opacity = String(1 - f.pull);
        veil.style.opacity = String(f.focus);
        title.style.opacity = String(f.label);
        title.style.transform = `translate(-50%, ${px((1 - f.label) * 9)})`;
        title.style.setProperty('--reveal', String(f.line));
        const flight = leadInRef.current?.card;
        if (!flight || (site && f.cut >= 1)) portrait.style.visibility = 'hidden';
        if (flight && site !== null) {
          const size = lerp(
            height * f.approach,
            site ? site.end.height * site.scale : height,
            f.pull
          );
          const x = lerp(centerX + width * (faceBias + (1 - f.open) * 0.043), centerX, f.pull);
          const y = lerp(fullY + (1 - f.open) * height * 0.01, h * 0.42, f.pull);
          const tilt = 7 * f.turn;
          const rotation = ((site?.end.rotation ?? 0) - 6) * f.turn;
          if (f.cut < 1) {
            portrait.style.transform = landingTransform(x, y, tilt, rotation, size / height);
            portrait.style.borderRadius = px(((7 * height) / size) * f.tuck);
            portrait.style.opacity = String(f.opacity);
            portrait.style.setProperty('--tuck', String(f.tuck));
            portrait.style.setProperty('--glint', String(f.glint));
            // Only the SEC has a measured registration between the eyes on both images.
            if (target.cardCode.endsWith('-SEC')) {
              art.style.transform = `translate(${-8.34 * f.align}%, ${1.18 * f.align}%)`;
            }
            mesh?.draw(t / 1000, false);
          }
          if (site && f.cut > 0) {
            const { end } = site;
            // The opaque printed face replaces the portrait along one moving edge.
            // Use the actual flight surface so the card never fades in a second time.
            Object.assign(flight.style, {
              left: px(end.x),
              top: px(end.y),
              width: px(end.width),
              height: px(end.height),
              opacity: '1',
              transform: landingTransform(
                x + box.left - end.x,
                y + box.top - end.y,
                tilt,
                rotation,
                size / end.height
              ),
              clipPath:
                f.cut >= 1
                  ? ''
                  : `polygon(-5% -20%,105% -20%,105% ${f.cut * 128 - 19}%,-5% ${f.cut * 128 - 6}%)`,
            });
            flight.style.setProperty('--entrance-cut', String(f.cut));
            portrait.style.setProperty('--entrance-cut', String(f.cut));
          }
        }
        drawSun(t, f.focus, faceX, faceY, site?.end);
        frame = requestAnimationFrame(tick);
      };
      function tick(now: number) {
        try {
          draw(now);
        } catch {
          abort();
        }
      }
      frame = requestAnimationFrame(tick);
    } catch {
      abort();
    }
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', abort);
      art.removeEventListener('webglcontextlost', abort);
      mesh?.dispose();
    };
  }, [image, profile, blinkImage, target, startedAt, leadInRef]);
  return (
    <div
      ref={stageRef}
      className="kanata-sunset"
      data-testid="card-entrance"
      aria-label={profile.name + '登场'}
    >
      <div ref={veilRef} className="kanata-sunset-veil" />
      <canvas ref={fieldRef} className="kanata-sunset-field" />
      <div ref={portraitRef} className="kanata-sunset-crop">
        <div className="kanata-sunset-print" />
        <canvas ref={artRef} className="kanata-sunset-art" />
        <div className="kanata-sunset-lens" />
      </div>
      <div ref={titleRef} className="kanata-sunset-title">
        <span>{profile.name}</span>
        <div className="kanata-sunset-line" aria-hidden="true">
          <i />
          <b />
          <i />
        </div>
      </div>
    </div>
  );
}
