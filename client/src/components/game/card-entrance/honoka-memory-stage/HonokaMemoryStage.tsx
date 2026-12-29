import { memo, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import { CardEffectText } from '@/components/card/CardEffectText';
import { MODIFIER_ICON_SOURCE } from '@/lib/modifierIconAssets';
import {
  hasMemoryPresentation,
  memoryDuration,
  mix,
  progress,
  type MemoryLayout,
  type HonokaMemoryCue,
} from './honokaMemoryTimeline';
import {
  along,
  flight,
  planHonokaMemory,
  illuminate,
  wave,
  ease,
  type ImagePlan,
  type Plan,
} from './honokaMemoryLight';
import { MemoryFeathers } from './MemoryFeathers';

import './honokaMemoryStage.css';

function Sheet({ f, t }: { f: ImagePlan; t: number }) {
  const { face, width, height, initial, spread, offset } = f;
  const p = flight(f, t),
    lift = ease(t, 180 + offset, 345),
    end = ease(t, 1135, 257);
  const q = along(f, p),
    ang = spread * 6.3;
  const size =
    mix(initial, width > 139 ? 0.994 : 1, p) + 0.022 * wave(t, 534 + offset, 90) - 0.019 * end;
  const alpha = ease(t, offset, 131) * (1 - end) * 0.908;
  const angle = ang * lift + (-20 - 4 * spread) * (1 - lift);
  const a = progress(t, offset + 350, 468);
  return (
    <div
      className="honoka-day-memory"
      data-memory={face.objectId}
      style={{
        left: f.end.x,
        top: f.end.y,
        width,
        height,
        opacity: alpha,
        transform:
          'translate3d(' +
          (q.x - f.end.x - width / 2) +
          'px,' +
          (q.y - f.end.y - height / 2 - end * 3) +
          'px,0) perspective(610px) rotateZ(' +
          angle +
          'deg) rotateY(' +
          mix(-20, spread * -6, p) +
          'deg) rotateX(' +
          mix(57, 4, p) +
          'deg) scale(' +
          size +
          ')',
      }}
    >
      <div className="honoka-day-glass">
        <img
          src={face.image}
          draggable="false"
          alt={face.name}
          style={
            face.landscape
              ? { width: height, height: width, transform: 'translate(-50%,-50%) rotate(-90deg)' }
              : { width, height }
          }
        />
        <span className="honoka-day-leaf" style={{ opacity: (1 - lift) * 0.48 + 0.165 }} />
        <i
          style={{
            transform: 'translateX(' + mix(-82, 84, a) + '%)',
            opacity: Math.sin(a * Math.PI) * 0.73,
          }}
        />
      </div>
      <span className="honoka-day-corner" />
    </div>
  );
}
function Caustic({ plan, t }: { plan: Plan; t: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current?.getContext('2d');
    if (c) illuminate(c, plan, t);
  }, [plan, t]);
  const { field, density } = plan;
  return (
    <canvas
      ref={ref}
      className="honoka-day-pass"
      aria-hidden="true"
      width={Math.ceil(field.width * density)}
      height={Math.ceil(field.height * density)}
      style={{ left: field.x, top: field.y, width: field.width, height: field.height }}
    />
  );
}
const Grants = memo(function Grants({ cue }: { cue: HonokaMemoryCue }) {
  return (
    <>
      {cue.scoreGranted && (
        <div className="honoka-memory-reward honoka-day-medal" aria-label="LIVE 分数 +1">
          <small>LIVE</small>
          <CardEffectText as="span" text="[スコア]" />
          <b>+1</b>
        </div>
      )}
      {cue.heartGranted && (
        <div
          className="honoka-memory-reward honoka-day-medal honoka-day-heart"
          aria-label="此成员 ALL 心 +1"
        >
          <small>此成员</small>
          <img src={MODIFIER_ICON_SOURCE.heart_all} alt="ALL 心" />
          <b>+1</b>
        </div>
      )}
      {cue.recoveryReady && !cue.heartGranted && !cue.scoreGranted && (
        <div className="honoka-day-medal honoka-day-choice">选择 1 张 μ’s 卡回到手牌</div>
      )}
    </>
  );
});
function Wings({ p, t }: { p: Plan; t: number }) {
  const { member: m, a, unit, compact, b } = p;
  const enter = ease(t, 379, 338),
    fade = ease(t, 965, 365),
    pulse = wave(t, 721, 180);
  const span = p.folded
    ? 72 * p.scale
    : Math.min(
        (compact ? 122 : 147) * unit,
        b.width * 0.278,
        (compact ? 0.817 : 0.886) * m.width + 7
      );
  const alpha = ease(t, 400, 168) * (1 - fade) * 0.9;
  return (
    <>
      {[-1, 1].map((side) => {
        const x = side * (p.folded ? p.badgeEdge : m.width * 0.5 - 3);
        return (
          <div
            key={side}
            aria-hidden="true"
            className="honoka-day-eruption"
            style={{
              top: a.y + m.height * 0.069,
              left: a.x + x,
              width: span,
              opacity: alpha,
              transform:
                'translateY(-67%) scaleX(' +
                side +
                ') rotate(' +
                mix(31, 0, enter) +
                'deg) scale(' +
                (0.42 + 0.571 * enter + 0.04 * pulse) +
                ')',
            }}
          >
            <MemoryFeathers />
          </div>
        );
      })}
      {!p.folded && (
        <div
          className="honoka-day-member"
          aria-hidden="true"
          style={{
            ...(m.frame?.style ?? {
              left: m.x - 2,
              top: m.y - 2,
              width: m.width + 4,
              height: m.height + 4,
            }),
            opacity: alpha * (0.65 + 0.35 * pulse),
          }}
        />
      )}
    </>
  );
}
type Props = { cue: HonokaMemoryCue; elapsed: number; reduced: boolean; layout: MemoryLayout };
export function HonokaMemoryStage({ cue, elapsed: t, reduced, layout }: Props) {
  const p = useMemo(
    () => planHonokaMemory(cue, layout, globalThis.devicePixelRatio),
    [cue, layout]
  );
  if (!hasMemoryPresentation(cue) || t >= memoryDuration(cue, reduced)) return null;
  const { member: m, b, a, faces, origin, scale, labelX, labelY } = p;
  const lit = cue.scoreGranted || cue.heartGranted;
  const show = ease(t, 15, 200) * (1 - ease(t, 1120, 280));
  const rise = reduced ? 1 : ease(t, 546, 138);
  const alpha = reduced ? 1 : rise * (1 - ease(t, 1168, 226));
  const { x, y } = p.lens;
  const back = {
    '--h-x': x - b.x + 'px',
    '--h-y': y - b.y + 'px',
    left: b.x,
    top: b.y,
    width: b.width,
    height: b.height,
    opacity: show,
  } as CSSProperties;
  return (
    <div
      className="honoka-memory-presentation"
      aria-label="穗乃果回忆舞台"
      data-part={cue.part}
      data-reduced={reduced}
      data-direction={p.sign}
      data-folded={p.folded}
    >
      {!reduced && (
        <>
          <div className="honoka-day-dusk" style={back} aria-hidden="true" />
          {lit && (
            <div
              className="honoka-day-gold"
              aria-hidden="true"
              style={{
                left: a.x,
                top: a.y,
                width: p.unit * 520,
                height: m.height * 2.5,
                opacity: ease(t, 239, 330) * (1 - ease(t, 1030, 320)),
              }}
            />
          )}
          {!p.fromEdge &&
            faces.map(({ face, start }, i) => (
              <div
                key={face.objectId}
                className="honoka-day-origin"
                aria-hidden="true"
                style={{
                  left: start.x,
                  top: start.y,
                  width: layout.memoryPositions?.[i]?.width ?? layout.success.width * 0.88,
                  height: layout.memoryPositions?.[i]?.height ?? layout.success.height * 0.5,
                  opacity: wave(t, 124 + i * 53, 141),
                }}
              />
            ))}
          <Caustic plan={p} t={t} />
          {lit && <Wings p={p} t={t} />}
          {faces.map((f) => (
            <Sheet key={f.face.objectId} f={f} t={t} />
          ))}
          {!p.fromEdge && (
            <div
              className="honoka-day-beacon"
              aria-hidden="true"
              style={{
                left: origin.x,
                top: origin.y,
                width: layout.success.width,
                opacity: wave(t, 172, 79),
              }}
            />
          )}
        </>
      )}
      <div
        className="honoka-memory-reward-row honoka-day-grants"
        style={{
          left: labelX,
          top: labelY,
          opacity: alpha,
          transform:
            'translate(-50%,-50%) translateY(' +
            p.sign * (1 - rise) * -8 +
            'px) scale(' +
            scale * (0.93 + 0.07 * rise) +
            ')',
        }}
      >
        <Grants cue={cue} />
      </div>
    </div>
  );
}
