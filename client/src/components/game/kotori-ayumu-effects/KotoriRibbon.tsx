import { appendCardFrame, getMemberFrame, type MemberFrame } from '@/lib/cardFrame';
import { useRef, useLayoutEffect } from 'react';
import {
  glow,
  fade,
  pulse,
  clamp,
  spark,
  scaleCanvas,
  mix,
  seed,
  type C,
  type Point,
} from '../card-entrance/ren/light';
import { bounce, cardEdges } from '../card-entrance/cardEdgeLight';
import { wings } from './lace';

const rng = seed(948);
const dust = Array.from({ length: 18 }, (_, i) => ({
  i,
  r: rng(),
  a: rng() * Math.PI * 2,
  u: rng(),
  s: rng(),
}));
function illumination(
  c: C,
  w: number,
  h: number,
  cards: ReturnType<typeof cardEdges>,
  source: DOMRect | undefined,
  box: DOMRect,
  t: number,
  keep: boolean,
  frame?: MemberFrame
) {
  c.clearRect(0, 0, w, h);
  const cx = box.left + box.width * 0.5,
    cy = box.top + box.height * 0.5;
  const rise = fade(0.015, 0.195, t) * (1 - fade(0.78, 0.968, t));
  const flash = pulse(t, 0.27, 0.12) + 0.46 * pulse(t, 0.73, 0.13);
  const u = Math.min(119, Math.max(56, box.width));
  const here = { x: cx, y: cy };
  c.save();
  c.globalAlpha = rise;
  // The moving object's soft shadow sits below it, beside a warm light pool from the lamp.
  glow(c, cx, cy + 23, u * 3.24, u * 2.64, '#1e071e', 0.89);
  glow(c, cx, cy + 30, u * 1.94, u * 1.73, '#2b0c29', 0.76);
  glow(c, cx + u * 0.24, cy - u * 0.27, u * 2.07, u * 1.72, '#cb3850', 0.32);
  glow(c, cx + u * 0.23, cy - u * 0.45, u * 1.76, u * 1.02, '#ffb25e', 0.4 + 0.11 * flash, -0.07);
  for (const q of dust) {
    const a = q.a + 0.12 * t;
    const x = cx + Math.cos(a) * u * (1 + q.r * 0.97),
      y = cy + Math.sin(a) * u * (0.41 + q.s * 0.85) - t * 27;
    const r = 1.2 + Math.pow(q.s, 3) * 10;
    glow(c, x, y, r * 2.4, r * 2.4, '#fca55f', 0.64 * q.s);
    c.fillStyle = '#ffd994';
    c.globalAlpha = rise * q.u * 0.51;
    c.beginPath();
    c.arc(x, y, r * 0.67, 0, 6.29);
    c.fill();
    c.globalAlpha = rise;
  }
  c.restore();
  bounce(c, cards, here, u * 3, 0.98 * rise, '#ffbd80');
  if (source?.width) {
    const origin = { x: source.left + source.width * 0.5, y: source.top + source.height * 0.5 };
    const reach = Math.min(142, source.width);
    const a = keep ? 0.76 * pulse(t, 0.61, 0.225) : pulse(t, 0.13, 0.157);
    const dx = cx - origin.x,
      dy = cy - origin.y;
    const n = fade(0.02, 0.34, t);
    if (!keep && n < 1) {
      const bulb = (f: number): Point => ({
        x: mix(origin.x, cx, f),
        y: mix(origin.y, cy, f) - Math.sin(Math.PI * f) * Math.min(77, Math.hypot(dx, dy) * 0.154),
      });
      for (let j = 0; j < 16; j++) {
        const f = clamp(n - j * 0.022),
          p = bulb(f);
        glow(
          c,
          p.x,
          p.y,
          reach * 0.28,
          reach * 0.29,
          '#ffae70',
          0.18 * (1 - j / 16) * Math.sin(Math.PI * n)
        );
      }
      const tip = bulb(n);
      spark(c, tip.x, tip.y, reach * 0.116, '#ffd67f', Math.sin(Math.PI * n), 0.13);
    }
    const lit = Math.min(1, a * 1.43) * fade(0, 0.12, t) * (1 - fade(0.8, 0.998, t));
    glow(c, origin.x, origin.y, reach, reach * 0.82, '#ff915c', 0.38 * lit);
    c.save();
    c.globalAlpha = lit;
    c.strokeStyle = '#ffe69b';
    c.shadowColor = '#ff7b42';
    c.shadowBlur = 11;
    c.lineWidth = 2.57;
    c.beginPath();
    appendCardFrame(c, source.left, source.top, source.width, source.height, 6, frame);
    c.stroke();
    c.restore();
    bounce(c, cards, origin, reach * 1.63, 0.9 * lit, '#ffb775');
  }
}
interface Props {
  kind: 'KOTORI_DISCARD' | 'KOTORI_KEEP';
  duration: number;
  timeScale?: number;
  holdAt?: number;
  sourceId: string;
}
/** Both canvases are decorations of the same moving public card. */
export function KotoriRibbon({ kind, sourceId, timeScale = 1, holdAt, duration }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current!,
      card = canvas.parentElement!;
    const wrap = card.parentElement!,
      board = document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
    const keep = kind === 'KOTORI_KEEP',
      mq = matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) return;
    const w = window.innerWidth,
      h = window.innerHeight;
    const light = document.createElement('canvas');
    light.setAttribute('aria-hidden', 'true');
    light.className = 'gauze-light';
    Object.assign(light.style, {
      position: 'fixed',
      inset: '0',
      width: w + 'px',
      height: h + 'px',
      pointerEvents: 'none',
      zIndex: '-1',
      maxWidth: 'none',
    });
    const c = canvas.getContext('2d');
    if (!c || !light.getContext('2d')) return;
    const density = 2.2;
    canvas.width = 360 * density;
    canvas.height = Math.ceil(308 * density);
    c.setTransform(canvas.width / 360, 0, 0, canvas.height / 308, 0, 0);
    const low = scaleCanvas(light, w, h, 1.35),
      cards = board ? cardEdges(board, new DOMRect()) : [];
    const lamp = board?.querySelector<HTMLElement>(
      '[data-battle-ui-anchor*="-stage-"] [data-object-id="' + CSS.escape(sourceId) + '"]'
    );
    const frame = getMemberFrame(lamp);
    const begin = performance.now();
    // Keep reflected light in screen space, outside the animated transform of the card.
    wrap.prepend(light);
    let raf = 0;
    const release = () => {
      cancelAnimationFrame(raf);
      light.remove();
      canvas.hidden = true;
    };
    const tick = (now: number) => {
      if (mq.matches || !card.isConnected || w !== window.innerWidth || h !== window.innerHeight) {
        release();
        return;
      }
      const t = clamp((holdAt ?? (now - begin) * timeScale) / duration);
      if (t >= 1) {
        release();
        return;
      }
      c.clearRect(0, 0, 360, 308);
      wings(c, t, keep);
      illumination(
        low,
        w,
        h,
        cards,
        lamp?.getBoundingClientRect(),
        card.getBoundingClientRect(),
        t,
        keep,
        frame
      );
      if (holdAt === undefined) raf = requestAnimationFrame(tick);
    };
    canvas.hidden = false;
    raf = requestAnimationFrame(tick);
    return release;
  }, [kind, sourceId, timeScale, holdAt, duration]);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="gauze-studio"
      data-care-trim={kind}
      style={{
        position: 'absolute',
        left: '-130%',
        top: '-60%',
        width: '360%',
        height: '220%',
        pointerEvents: 'none',
        maxWidth: 'none',
        zIndex: 1,
      }}
    />
  );
}
