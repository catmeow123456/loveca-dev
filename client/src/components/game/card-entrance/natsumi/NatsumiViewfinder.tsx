import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { EntranceStageTarget } from '@/lib/cardEntranceLanding';
import { getMemberFrame } from '@/lib/cardFrame';
import { entranceTimeline } from '@/lib/cardEntranceTimeline';
import { landingTransform, readLandingSite, type LandingLeadIn } from '../landingSite';
import { box, smooth } from '../../bp9-sec/drawing';
import { paintViewfinder } from './viewfinder';

interface Props {
  image: HTMLImageElement;
  name: string;
  startedAt: number;
  target: EntranceStageTarget;
  leadInRef: RefObject<LandingLeadIn | null>;
  onDone: () => void;
}

export function NatsumiViewfinder({ image, name, startedAt, target, leadInRef, onDone }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const board = document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
    const bounds = board?.getBoundingClientRect();
    const layer = canvas.current;
    const c = layer?.getContext('2d');
    if (!layer || !c || !board || !bounds?.width || !bounds.height || !leadInRef.current)
      return done.current();

    const { width: w, height: h, left, top } = bounds;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    layer.width = Math.round(w * d);
    layer.height = Math.round(h * d);
    Object.assign(layer.style, {
      width: w + 'px',
      height: h + 'px',
      left: left + 'px',
      top: top + 'px',
    });
    c.setTransform(d, 0, 0, d, 0, 0);
    c.lineCap = 'round';
    c.lineJoin = 'round';

    // The lamp only needs the silhouettes of rendered sleeves, including anonymous backs.
    const receivers = Array.from(
      board.querySelectorAll<HTMLElement>(
        '[data-battle-ui-anchor*="-stage-"] > :first-child, [data-battle-ui-anchor$="-deck"] .battle-card-mini:not(.opacity-50)'
      )
    ).flatMap((el) => {
      const r = el.getBoundingClientRect();
      if (
        !r.width ||
        r.width >= r.height ||
        el.querySelector(`[data-object-id="${CSS.escape(target.objectId)}"]`)
      )
        return [];
      const receiver = box(
        r.left + r.width / 2 - left,
        r.top + r.height / 2 - top,
        r.width,
        r.height
      );
      return [{ ...receiver, frame: getMemberFrame(el, r) }];
    });
    const layout = { w, h, receivers, light: document.documentElement.dataset.theme === 'light' };
    let site: ReturnType<typeof readLandingSite> | undefined;
    let frame = 0;
    const paint = (now: number) => {
      const t = now - startedAt;
      if (t < 0) {
        frame = requestAnimationFrame(paint);
        return;
      }
      c.clearRect(0, 0, w, h);
      if (t >= entranceTimeline.landingAt + entranceTimeline.travel + 90) return;
      try {
        if (t >= 1360 && site === undefined) site = readLandingSite(target, true);
        const origin = site
          ? box(
              site.end.x + site.startX - left,
              site.end.y + site.startY - top,
              site.end.width * site.scale,
              site.end.height * site.scale
            )
          : null;
        const { border, shutter } = paintViewfinder(c, image, name, t, layout, origin);
        // CardLanding takes back this very node and resets the clip at takeoff.
        const lead = leadInRef.current;
        if (lead && site && shutter > 0) {
          const turn = smooth(shutter, 0.86, 1);
          Object.assign(lead.card.style, {
            left: border.x + left + 'px',
            top: border.y + top + 'px',
            width: border.w + 'px',
            height: border.h + 'px',
            opacity: '1',
            transform: landingTransform(0, 0, 7 * turn, (site.end.rotation - 6) * turn, 1),
            clipPath: `inset(0 0 ${(1 - shutter) * 100}% 0)`,
          });
          lead.card.style.setProperty('--entrance-cut', shutter * 100 + '%');
        }
      } catch {
        done.current();
        return;
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [image, name, startedAt, target, leadInRef]);
  return (
    <canvas
      ref={canvas}
      className="fixed pointer-events-none"
      data-natsumi-viewfinder=""
      aria-hidden="true"
    />
  );
}
