import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import type { BattleAnimationEvent, BattleAnimationRect } from '@/lib/battleAnimationEvents';
import { applyMemberFrame, getMemberFrame, type MemberFrame } from '@/lib/cardFrame';
import { measureAnonymousHandBack } from '@/lib/recoveryCardMotion';
import { CARE_MOVE_MS } from '@/lib/careMovementPresentation';
import { CareCardTrim } from './CareDecor';
import { KotoriRibbon } from './KotoriRibbon';
import { giftPose, paintGift } from './ayumuGift';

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
function receiverClip(rect: BattleAnimationRect, frame?: MemberFrame): string {
  const outside = `M-200 -200H${window.innerWidth + 200}V${window.innerHeight + 200}H-200Z `;
  if (frame) {
    // The CSS rim and the SVG hole use the same four projected corners.
    // Trim each side in print units so the corner rounding turns with the card.
    const { width, height, borderRadius } = frame.style;
    const points = frame.corners.map(({ x, y }) => ({
      x: rect.left + x * rect.width,
      y: rect.top + y * rect.height,
    }));
    const hole = points.map((corner, i) => {
      const along = (edge: number, length: number) => {
        const next = points[edge % 4];
        const fraction = Math.min(0.5, borderRadius / length);
        return `${mix(corner.x, next.x, fraction)} ${mix(corner.y, next.y, fraction)}`;
      };
      const start = along(i + 3, i % 2 ? width : height);
      const end = along(i + 1, i % 2 ? height : width);
      return `${i ? 'L' : 'M'}${start}Q${corner.x} ${corner.y} ${end}`;
    });
    return outside + hole.join('') + 'Z';
  }
  const l = rect.left,
    t = rect.top,
    r = l + rect.width,
    b = t + rect.height;
  const radius = Math.min(8, rect.width * 0.05);
  return (
    outside +
    `M${l + radius} ${t}H${r - radius}Q${r} ${t} ${r} ${t + radius}V${b - radius}` +
    `Q${r} ${b} ${r - radius} ${b}H${l + radius}Q${l} ${b} ${l} ${b - radius}V${t + radius}Q${l} ${t} ${l + radius} ${t}Z`
  );
}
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
  const kind = event.careMovement!.kind;
  const isGift = kind === 'AYUMU_GIVE' || kind === 'AYUMU_RETURN';
  const receiver = event.careMovement?.receiver;
  const foil = useRef<HTMLCanvasElement>(null);
  const edge = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null),
    finish = useRef(onDone);
  useLayoutEffect(() => {
    finish.current = onDone;
  }, [onDone]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const paint = foil.current?.getContext('2d');
    const anonymousDraw = kind === 'AYUMU_DRAW' && event.anonymousHandSeat !== undefined;
    const from = pose(event.fromRect, isGift);
    const destination = pose(event.toRect, isGift);
    const viewport = { width: innerWidth, height: innerHeight };
    const receiverElement = receiver
      ? document.querySelector<HTMLElement>(
          `[data-battle-ui-anchor*="-stage-"] [data-object-id="${CSS.escape(receiver.objectId)}"]`
        )
      : null;
    const energy = kind === 'AYUMU_GIVE' ? from : destination;
    const duration = CARE_MOVE_MS[kind],
      start = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const elapsed = holdAt ?? (now - start) * timeScale,
        p = clamp(elapsed / duration),
        t = smooth(p);
      if (
        (holdAt === undefined && elapsed >= duration) ||
        (isGift && (innerWidth !== viewport.width || innerHeight !== viewport.height))
      ) {
        finish.current();
        return;
      }
      const back = anonymousDraw ? measureAnonymousHandBack() : null;
      if (anonymousDraw && !back) {
        finish.current();
        return;
      }
      const to = back ? pose(back, true) : destination;
      const gift = isGift ? giftPose(from, to, kind === 'AYUMU_RETURN', p, viewport.width) : null;
      const arch = kotori ? Math.sin(Math.PI * t) : 0;
      const height = gift ? gift.width * 1.4 : mix(from.height, to.height, t) * (1 + arch * 0.45),
        width = (height * 5) / 7;
      const x =
        gift?.x ??
        mix(from.x, to.x, t) +
          arch * Math.min(31, window.innerWidth * 0.046) * (to.x >= from.x ? 1 : -1);
      const y =
        gift?.y ??
        mix(from.y, to.y, t) -
          arch * (to.y < from.y ? -103 : Math.min(41, window.innerHeight * 0.052)) -
          Math.sin(t * Math.PI) * Math.min(46, Math.abs(to.x - from.x) * 0.15 + 16);
      if (receiver && clip.current) {
        // The member covers the energy on the way in *and* the way out. Sample the
        // painted bounds so a rested member masks a landscape, not a portrait.
        const rect = receiverElement?.getBoundingClientRect();
        if (!receiverElement?.isConnected || !rect?.width || !rect.height) {
          finish.current();
          return;
        }
        const member = getMemberFrame(receiverElement, rect);
        const mask = receiverClip(rect, member);
        if (clip.current.getAttribute('d') !== mask) clip.current.setAttribute('d', mask);
        if (gift && edge.current) {
          if (member) {
            applyMemberFrame(edge.current, member);
          } else {
            Object.assign(edge.current.style, {
              top: rect.top + 'px',
              left: rect.left + 'px',
              width: rect.width + 'px',
              height: rect.height + 'px',
              transform: '',
              borderRadius: '',
            });
          }
          const nearLeft = energy.x < receiver.rect.left + receiver.rect.width / 2;
          const nearBottom = energy.y > receiver.rect.top + receiver.rect.height / 2;
          const turned = member && member.corners[0].x > 0.5;
          const style = edge.current.style;
          style.setProperty('--gift-light-x', (turned ? !nearBottom : nearLeft) ? '6%' : '94%');
          style.setProperty('--gift-light-y', (turned ? nearLeft : nearBottom) ? '92%' : '8%');
          style.opacity = String(gift.contact);
        }
      }
      el.style.width = `${width}px`;
      el.style.height = `${height}px`;
      el.style.left = `${x - width / 2}px`;
      el.style.top = `${y - height / 2}px`;
      el.style.transform = gift
        ? `perspective(800px) rotate(${gift.angle}deg) rotateY(${gift.tilt}deg)`
        : `rotate(${mix(from.rotation, to.rotation, t) + arch * 6 * (2 * t - 1)}deg)`;
      if (gift) {
        el.style.setProperty('--gift-light', String(gift.alpha * (0.54 + 0.35 * gift.shine)));
        if (paint) paintGift(paint, gift, p);
      } else {
        el.style.setProperty(
          '--care-trim-opacity',
          String(smooth(p / 0.1) * (1 - smooth((p - 0.78) / 0.22)))
        );
        el.style.setProperty('--care-wing-angle', `${Math.sin(p * Math.PI * 5) * 10}deg`);
      }
      if (holdAt === undefined) frame = requestAnimationFrame(draw);
    };
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [event, holdAt, timeScale, receiver, kotori, kind, isGift]);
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
          ) : isGift ? (
            <canvas
              ref={foil}
              width={480}
              height={504}
              className="ayumu-wrap"
              data-care-trim={kind}
            />
          ) : kind === 'KOTORI_KEEP' ? (
            <CareCardTrim kind={kind} />
          ) : null}
        </div>
      </div>
      {receiver && <div ref={edge} aria-hidden="true" className="ayumu-contact" />}
    </>
  );
}
