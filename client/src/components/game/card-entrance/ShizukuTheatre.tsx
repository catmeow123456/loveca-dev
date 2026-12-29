import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { entranceTimeline } from '@/lib/cardEntranceTimeline';
import { getShizukuStackElement, roleProgress as p, type ShizukuRole } from '@/lib/shizukuRole';
import { HEART_ICON_SOURCE_BY_COLOR } from '@/lib/modifierIconAssets';
import { ShizukuRoleBookmark } from '@/components/card/ShizukuRoleMarker';
import { getRoleCue, type ShizukuRoleLayout } from './shizukuRoleCue';
export type { ShizukuRoleLayout } from './shizukuRoleCue';
import './shizukuTheatre.css';

type Point = { x: number; y: number };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A tapered cone with a soft cross-section, rather than a flat triangular fill. */
function TheatreBeam({
  from,
  to,
  width,
  opacity = 1,
}: {
  from: Point;
  to: Point;
  width: number;
  opacity?: number;
}) {
  const id = useId().replaceAll(':', '');
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI - 90;
  return (
    <g opacity={opacity} transform={`translate(${from.x} ${from.y}) rotate(${angle})`}>
      <defs>
        <filter id={`${id}-soft`} x="-30%" y="-5%" width="160%" height="110%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
        <linearGradient id={`${id}-length`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#e8f6ff" stopOpacity=".03" />
          <stop offset=".24" stopColor="#d1e9fa" stopOpacity=".1" />
          <stop offset=".82" stopColor="#d7efff" stopOpacity=".23" />
          <stop offset="1" stopColor="#d7efff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-edge`}>
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".2" stopColor="white" stopOpacity=".18" />
          <stop offset=".5" stopColor="white" />
          <stop offset=".8" stopColor="white" stopOpacity=".18" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask
          id={`${id}-mask`}
          maskUnits="userSpaceOnUse"
          x={-width / 2}
          y="0"
          width={width}
          height={length}
        >
          <rect x={-width / 2} width={width} height={length} fill={`url(#${id}-edge)`} />
        </mask>
      </defs>
      <path
        d={`M-1 0H1L${width / 2} ${length}H${-width / 2}Z`}
        fill={`url(#${id}-length)`}
        mask={`url(#${id}-mask)`}
        filter={`url(#${id}-soft)`}
      />
    </g>
  );
}

/** Export the same frame for the independent review controls. */
export function ShizukuEntranceLightScene({ elapsed: t }: { elapsed: number }) {
  const id = useId().replaceAll(':', '');
  const left = p(t, 0, 510),
    right = p(t, 140, 510);
  const alpha = p(t, 0, 180) * (1 - p(t, 1500, 450));
  return (
    <div className="shizuku-entrance-light" aria-hidden="true" style={{ opacity: alpha }}>
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none">
        <defs>
          <radialGradient id={`${id}-pool`}>
            <stop stopColor="#e5f3ff" stopOpacity=".2" />
            <stop offset=".45" stopColor="#bddef6" stopOpacity=".09" />
            <stop offset="1" stopColor="#bddef6" stopOpacity="0" />
          </radialGradient>
        </defs>
        <TheatreBeam
          from={{ x: 160, y: -80 }}
          to={{ x: mix(230, 485, left), y: 810 }}
          width={174}
        />
        <TheatreBeam
          from={{ x: 840, y: -80 }}
          to={{ x: mix(770, 515, right), y: 810 }}
          width={174}
          opacity={p(t, 140, 180) * 0.8}
        />
        <ellipse
          cx="500"
          cy="800"
          rx="165"
          ry="38"
          fill={`url(#${id}-pool)`}
          opacity={p(t, 230, 400)}
        />
      </svg>
    </div>
  );
}

export function ShizukuEntranceLight({
  startedAt,
  reduced,
}: {
  startedAt: number;
  reduced: boolean;
}) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    const tick = (now: number) => {
      const time = now - startedAt;
      setElapsed(time);
      if (time < entranceTimeline.portraitEnd) frame = requestAnimationFrame(tick);
    };
    tick(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [startedAt, reduced]);
  return reduced ? null : <ShizukuEntranceLightScene elapsed={elapsed} />;
}

/** Only the public card's image travels; the successful rules result has already committed. */
export function ShizukuRoleScene({
  source,
  layout,
  elapsed: t,
  reduced,
}: {
  source: ShizukuRole;
  layout: ShizukuRoleLayout;
  elapsed: number;
  reduced: boolean;
}) {
  const uid = useId().replaceAll(':', '');
  const { member, board, stacked } = layout;
  const cue = getRoleCue(layout, source.target.orientation, t);
  const { host: card, pile: stack, x, y, width, height, direction, shutter, sweep } = cue;
  const underCard = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    if (reduced) return;
    const element = getShizukuStackElement(source.sourceObjectId);
    if (!element) return;
    // An owned presentation effect leaves the real DOM styles and pile z-order
    // intact. Cancelling (skip, resize, teardown) restores the committed card.
    const animation = element.animate([{ opacity: 0 }], { duration: 1, fill: 'both' });
    animation.pause();
    animation.currentTime = 1;
    underCard.current = animation;
    return () => {
      animation.cancel();
      underCard.current = null;
    };
  }, [source.sourceObjectId, reduced]);
  useLayoutEffect(() => {
    const effect = underCard.current?.effect;
    if (!(effect instanceof KeyframeEffect)) return;
    effect.setKeyframes([
      {
        opacity: stack.opacity,
        transform: `translate(${stack.x - stacked.left - stacked.width / 2}px, ${stack.y - stacked.top - stacked.height / 2}px) rotate(${stack.rotation}deg) scale(${stack.width / stacked.width}, ${stack.height / stacked.height})`,
      },
    ]);
  }, [
    stack.x,
    stack.y,
    stack.width,
    stack.height,
    stack.rotation,
    stack.opacity,
    stacked,
    source.sourceObjectId,
    reduced,
  ]);
  const lamp = {
    x: card.x + direction * Math.min(board.width * 0.3, card.width * 3),
    y: board.top - Math.min(260, board.height * 0.32),
  };
  const arcSheen = Math.sin(Math.PI * shutter);
  const receive = p(t, 800, 190) * (1 - p(t, 1480, 290));
  const faceLeft = direction > 0 ? shutter * 100 : 0;
  const faceRight = direction < 0 ? shutter * 100 : 0;
  const hearts = source.hearts.flatMap((heart) =>
    Array.from({ length: heart.count }, () => heart.color)
  );
  const columns = hearts.length > 6 ? Math.ceil(hearts.length / 2) : Math.max(1, hearts.length);
  const rows = Math.ceil(hearts.length / columns);
  // The shared stage frame includes the member's turn. Lay out the scan and
  // the hearts in its unrotated print coordinates, keeping the seal on its marker.
  const print = member.frame?.style ?? {
    left: card.x,
    top: card.y,
    width: card.width,
    height: card.height,
    transform: `translate(-50%,-50%) rotate(${card.rotation}deg)`,
  };
  const size = Math.min(23, print.width * 0.19, (print.width * 0.85) / columns);
  // On the smallest upright cards the stack counter reaches the lower third.
  const heartY = Math.min(
    print.height * 0.67,
    print.height - (card.rotation ? 0 : 32) - size * (0.57 + (rows - 1) * 1.1)
  );
  const slot = layout.bookmark;
  const markerW = slot
    ? card.rotation
      ? slot.height
      : slot.width
    : Math.min(34, Math.max(20, card.width * 0.3));
  const r = (card.rotation * Math.PI) / 180;
  const dx = card.width * 0.47 - markerW / 2,
    dy = card.height * 0.5 - (card.rotation ? card.height * 0.04 : 36) - markerW * 0.45;
  const bookmark = slot
    ? { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2 }
    : {
        x: card.x + dx * Math.cos(r) - dy * Math.sin(r),
        y: card.y + dx * Math.sin(r) + dy * Math.cos(r),
      };
  if (reduced)
    return (
      <div
        className="shizuku-role-static"
        role="status"
        style={{
          left: Math.min(board.left + board.width - 96, Math.max(board.left + 96, card.x)),
          top: Math.max(board.top + 36, member.top - 10),
        }}
      >
        <span>
          <ShizukuRoleBookmark />
        </span>
        本次 LIVE · HEART 已替换
      </div>
    );
  return (
    <div
      className="shizuku-role-scene"
      aria-hidden="true"
      data-shizuku-role-phase={
        t < 340 ? 'source' : t < 1000 ? 'projection' : t < 1490 ? 'overlap' : 'settle'
      }
    >
      <div
        className="shizuku-role-wings"
        style={{
          left: board.left,
          top: board.top,
          width: board.width,
          height: board.height,
          opacity: cue.glow,
          background: `radial-gradient(ellipse ${card.width * 1.26}px ${card.height * 1.36}px at ${card.x - board.left}px ${card.y - board.top}px, #071a3606 14%, #071a3654 66%, #030a1e7d 100%)`,
        }}
      />
      <svg className="shizuku-role-spots" style={{ opacity: cue.glow }}>
        <defs>
          <radialGradient id={`${uid}-pool`}>
            <stop stopColor="#e4f9ff" stopOpacity=".59" />
            <stop offset=".32" stopColor="#79cdff" stopOpacity=".34" />
            <stop offset=".72" stopColor="#5a86e8" stopOpacity=".15" />
            <stop offset="1" stopColor="#5276c2" stopOpacity="0" />
          </radialGradient>
        </defs>
        <TheatreBeam
          from={lamp}
          to={{ x, y: y + height * 0.8 }}
          width={width * 2.35}
          opacity={1 - 0.48 * receive}
        />
        <TheatreBeam
          from={lamp}
          to={{ x, y: y + height * 0.64 }}
          width={width * 0.65}
          opacity={0.52 + 0.48 * cue.arc}
        />
        <ellipse
          cx={x}
          cy={y + height * 0.43}
          rx={width * 1.6}
          ry={width * 0.46}
          opacity={1 - 0.55 * receive}
          fill={`url(#${uid}-pool)`}
        />
        <ellipse
          cx={card.x}
          cy={card.y}
          rx={card.width * 1.46}
          ry={card.height * 1.25}
          fill={`url(#${uid}-pool)`}
          opacity={receive * 0.17}
        />
      </svg>
      <div
        className="shizuku-role-source-shadow"
        style={{
          left: x,
          top: y + height * 0.49,
          width,
          height: height * 0.14,
          opacity: cue.projection * (1 - cue.arc * 0.65),
          transform: `translate(-50%,-50%) scale(${mix(0.8, 1.16, cue.rise)})`,
        }}
      />
      <div
        className="shizuku-role-projection"
        style={{
          left: x,
          top: y,
          width,
          height,
          transform: `translate(-50%,-50%) perspective(720px) rotateZ(${cue.rotation}deg) rotateY(${cue.yaw}deg) rotateX(${cue.pitch}deg)`,
        }}
      >
        {cue.projection > 0 && (
          <div className="shizuku-role-source" style={{ opacity: cue.projection }}>
            {shutter < 1 && (
              <img
                src={source.imagePath}
                alt=""
                style={{ clipPath: `inset(0 ${faceRight}% 0 ${faceLeft}%)` }}
              />
            )}
            <div
              className="shizuku-source-sheen"
              style={{
                left: `${(direction > 0 ? shutter : 1 - shutter) * 100}%`,
                opacity: arcSheen,
              }}
            />
            <div
              className="shizuku-source-reflection"
              style={{
                opacity: 0.25 + Math.sin(cue.rise * Math.PI) * 0.68,
                transform: `translateX(${(cue.rise - 0.5) * 100}%)`,
              }}
            />
          </div>
        )}
        <div className="shizuku-role-sleeve" style={{ opacity: cue.rim }} />
      </div>
      <div
        className="shizuku-role-receive"
        style={{
          ...print,
          opacity: receive,
          transform: `${print.transform} scaleX(${direction})`,
        }}
      >
        <div
          className="shizuku-role-scan"
          style={{ left: `${110 - sweep * 155}%`, opacity: Math.sin(sweep * Math.PI) }}
        />
      </div>
      <div className="shizuku-role-hearts" style={print}>
        {hearts.map((color, i) => {
          const row = Math.floor(i / columns);
          const inRow = Math.min(columns, hearts.length - row * columns);
          const order = direction > 0 ? row * columns + inRow - 1 - (i % columns) : i;
          const cueAt = 1030 + order * Math.min(60, 260 / Math.max(1, hearts.length - 1));
          const show = p(t, cueAt, 148);
          const catchLight = Math.sin(Math.PI * show);
          const startX = print.width / 2 + ((i % columns) - (inRow - 1) / 2) * size * 1.1;
          return (
            <img
              key={i}
              className="shizuku-role-heart"
              src={HEART_ICON_SOURCE_BY_COLOR[color]}
              alt=""
              style={{
                left: startX,
                top: heartY + row * size * 1.1,
                width: size,
                height: size,
                opacity: show * (1 - p(t, 1530 + row * 26, 176)),
                transform: `translate(-50%,${-50 - catchLight * 27}%) scale(${mix(0.56, 1, show) + 0.38 * catchLight})`,
              }}
            />
          );
        })}
      </div>
      <div
        className="shizuku-role-seal"
        style={{
          left: bookmark.x,
          top: bookmark.y,
          width: markerW,
          height: markerW * 0.9,
          opacity: p(t, 1600, 160),
          transform: `translate(-50%,-50%) rotate(${card.rotation}deg)`,
        }}
      >
        <ShizukuRoleBookmark />
      </div>
    </div>
  );
}
