import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import type { BattleAnimationEvent, BattleAnimationRect } from '@/lib/battleAnimationEvents';
import { CARE_MOVE_MS } from '@/lib/careMovementPresentation';
import { CareCardTrim } from './CareDecor';
import { KotoriRibbon } from './KotoriRibbon';

// Reuse the already decoded, confirmed choice. There is only one moving face.
function ChosenFace({ art, path }: { art: HTMLImageElement; path: string }) {
  const [fallback, setFallback] = useState(false);
  const paint = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return;
      const c = canvas.getContext('2d');
      if (!c || !art.complete || !art.naturalWidth) {
        setFallback(true);
        return;
      }
      try {
        c.drawImage(art, 0, 0, canvas.width, canvas.height);
      } catch {
        setFallback(true);
      }
    },
    [art]
  );
  return !fallback ? (
    <canvas
      ref={paint}
      data-chosen-face=""
      width={Math.min(art.naturalWidth, 480)}
      height={Math.min(art.naturalHeight, 672)}
      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
    />
  ) : (
    <img src={path} alt="" draggable={false} />
  );
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => {
  const p = clamp(x);
  return p * p * (3 - 2 * p);
};
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
function pose(rect: BattleAnimationRect, exactSize = false) {
  const width = Math.max(
    18,
    Math.min(exactSize ? Infinity : 132, rect.width, (rect.height * 5) / 7)
  );
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    width,
    height: (width * 7) / 5,
    rotation: rect.rotation ?? 0,
  };
}
/** An even-odd hole keeps the real receiving member in front throughout the flight. */
function receiverClip(rect: BattleAnimationRect): string {
  const l = rect.left,
    t = rect.top,
    r = l + rect.width,
    b = t + rect.height;
  const radius = Math.min(8, rect.width * 0.05);
  return (
    `M-200 -200H${window.innerWidth + 200}V${window.innerHeight + 200}H-200Z ` +
    `M${l + radius} ${t}H${r - radius}Q${r} ${t} ${r} ${t + radius}V${b - radius}` +
    `Q${r} ${b} ${r - radius} ${b}H${l + radius}Q${l} ${b} ${l} ${b - radius}V${t + radius}Q${l} ${t} ${l + radius} ${t}Z`
  );
}
const cubic = (a: number, b: number, c: number, d: number, t: number) =>
  (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;

/** Physical card and decoration share a single frame, source pose, destination and finish. */
export function CareCardFlight({
  event,
  imagePath,
  onDone,
  holdAt,
  timeScale = 1,
}: {
  event: Extract<BattleAnimationEvent, { kind: 'CARD_MOVE' }>;
  imagePath: string;
  onDone: () => void;
  holdAt?: number;
  timeScale?: number;
}) {
  const clipId = `care-receiver-${useId().replace(/:/g, '')}`;
  const clip = useRef<SVGPathElement>(null);
  const kotori =
    event.careMovement?.kind === 'KOTORI_KEEP' ? event.careMovement.kotoriSecSourceId : undefined;
  const chosen =
    kotori && event.render.surface === 'FRONT' ? event.careMovement?.chosenFace : undefined;
  const receiver = event.careMovement?.receiver;
  const ref = useRef<HTMLDivElement>(null),
    finish = useRef(onDone);
  useLayoutEffect(() => {
    finish.current = onDone;
  }, [onDone]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const kind = event.careMovement!.kind;
    const from = pose(event.fromRect, kind === 'AYUMU_GIVE'),
      to = pose(event.toRect, kind === 'AYUMU_GIVE');
    const receiverElement = receiver
      ? document.querySelector<HTMLElement>(`[data-object-id="${CSS.escape(receiver.objectId)}"]`)
      : null;
    const duration = CARE_MOVE_MS[kind],
      start = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const elapsed = holdAt ?? (now - start) * timeScale,
        p = clamp(elapsed / duration),
        t = smooth(p);
      if (holdAt === undefined && elapsed >= duration) {
        finish.current();
        return;
      }
      // Raise only the confirmed SEC keep, returning to the exact hand footprint.
      const arch = kotori ? Math.sin(Math.PI * t) : 0;
      const height = mix(from.height, to.height, t) * (1 + arch * 0.45),
        width = (height * 5) / 7;
      const tuck = kind === 'AYUMU_GIVE' && !!receiver;
      // Approach from the lower-left, then slide into the real offset energy footprint.
      // Occlusion begins on contact, never by switching z-index at the final frame.
      const x = tuck
        ? cubic(from.x, mix(from.x, to.x, 0.4), to.x - to.width * 0.65, to.x, t)
        : mix(from.x, to.x, t) +
          arch * Math.min(31, window.innerWidth * 0.046) * (to.x >= from.x ? 1 : -1);
      const y = tuck
        ? cubic(from.y, from.y - 12, to.y + to.height * 0.4, to.y, t)
        : mix(from.y, to.y, t) -
          arch * (to.y < from.y ? -103 : Math.min(41, window.innerHeight * 0.052)) -
          Math.sin(t * Math.PI) * Math.min(46, Math.abs(to.x - from.x) * 0.15 + 16);
      if (receiver && clip.current) {
        if (receiverElement && !receiverElement.isConnected) {
          finish.current();
          return;
        }
        const mask = receiverClip(receiverElement?.getBoundingClientRect() ?? receiver.rect);
        if (clip.current.getAttribute('d') !== mask) clip.current.setAttribute('d', mask);
      }
      el.style.width = `${width}px`;
      el.style.height = `${height}px`;
      el.style.left = `${x - width / 2}px`;
      el.style.top = `${y - height / 2}px`;
      el.style.opacity = String(kind === 'AYUMU_RETURN' ? 1 - 0.55 * smooth((p - 0.8) / 0.2) : 1);
      el.style.transform = `rotate(${mix(from.rotation, to.rotation, t) + arch * 6 * (2 * t - 1)}deg)`;
      el.style.setProperty(
        '--care-trim-opacity',
        String(smooth(p / 0.1) * (1 - smooth((p - 0.78) / 0.22)))
      );
      el.style.setProperty('--care-wing-angle', `${Math.sin(p * Math.PI * 5) * 10}deg`);
      el.style.setProperty('--care-bell-angle', `${Math.sin(p * Math.PI * 7) * 9 * (1 - p)}deg`);
      el.style.setProperty('--care-wrap-open', `${kind === 'AYUMU_RETURN' ? smooth(p) * 15 : 0}px`);
      el.style.setProperty(
        '--care-wrap-opacity',
        String(kind === 'AYUMU_RETURN' ? 1 - smooth((p - 0.2) / 0.65) : 1)
      );
      frame = requestAnimationFrame(draw);
    };
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [event, holdAt, timeScale, receiver, kotori]);
  return (
    <>
      {receiver && (
        <svg width="0" height="0" className="absolute" aria-hidden="true">
          <defs>
            <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
              <path ref={clip} clipRule="evenodd" />
            </clipPath>
          </defs>
        </svg>
      )}
      <div
        className="care-flight-occlusion"
        data-care-receiver={receiver?.objectId}
        style={receiver ? { clipPath: `url(#${clipId})` } : undefined}
      >
        <div
          ref={ref}
          className="care-flight-card"
          data-care-flight={event.careMovement!.kind}
          data-battle-card-move={event.render.objectId}
          aria-hidden="true"
        >
          <div className="care-flight-face">
            {chosen ? (
              <ChosenFace art={chosen} path={imagePath} />
            ) : (
              <img src={imagePath} alt="" draggable={false} />
            )}
          </div>
          {kotori ? (
            <KotoriRibbon
              sourceId={kotori}
              kind="KOTORI_KEEP"
              duration={CARE_MOVE_MS.KOTORI_KEEP}
              timeScale={timeScale}
              holdAt={holdAt}
            />
          ) : (
            <CareCardTrim kind={event.careMovement!.kind} />
          )}
        </div>
      </div>
    </>
  );
}
