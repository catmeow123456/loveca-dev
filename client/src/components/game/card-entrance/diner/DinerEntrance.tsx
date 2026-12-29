import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { effectPixelRatio } from '@/lib/effectPixelRatio';
import { getMemberFrame } from '@/lib/cardFrame';
import { entranceTimeline } from '@/lib/cardEntranceTimeline';
import type { EntranceStageTarget } from '@/lib/cardEntranceLanding';
import { landingTransform, readLandingSite, type LandingLeadIn } from '../landingSite';
import {
  beam,
  box,
  dot,
  gloss,
  halo,
  max,
  min,
  mix,
  out,
  p,
  rim,
  rng,
  sin,
  smooth,
  time,
  u,
  withAlpha,
} from '../../bp9-sec/drawing';
import { dinerSign, steam, tray } from './counter';
import './diner.css';

interface Props {
  lid: HTMLImageElement;
  backdrop: HTMLImageElement | null;
  name: string;
  startedAt: number;
  target: EntranceStageTarget;
  leadInRef: RefObject<LandingLeadIn | null>;
  onDone: () => void;
}

export function DinerEntrance({
  lid,
  backdrop,
  name,
  startedAt,
  target,
  leadInRef,
  onDone,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLImageElement>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const layer = canvas.current,
      bg = room.current,
      dome = cover.current;
    const c = layer?.getContext('2d');
    const measured = readLandingSite(target, true);
    const board =
      measured?.board ??
      document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
    const bounds = measured?.bounds ?? board?.getBoundingClientRect();
    if (
      !layer ||
      !bg ||
      !dome ||
      !c ||
      !board ||
      !bounds?.width ||
      !bounds.height ||
      !leadInRef.current
    )
      return done.current();
    // The opponent's mobile drawer may be folded. Show the public reveal, never a flight to a guessed slot.
    const site =
      measured &&
      measured.rect.left + measured.rect.width > bounds.left &&
      measured.rect.left < bounds.right &&
      measured.rect.top + measured.rect.height > bounds.top &&
      measured.rect.top < bounds.bottom
        ? measured
        : null;
    const { left, top, width: w, height: h } = bounds;
    const d = effectPixelRatio(w, h, 'card');
    layer.width = Math.round(w * d);
    layer.height = Math.round(h * d);
    c.setTransform(d, 0, 0, d, 0, 0);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const stage = { left: left + 'px', top: top + 'px', width: w + 'px', height: h + 'px' };
    Object.assign(layer.style, stage);
    Object.assign(bg.style, stage);
    const art = backdrop;
    const roomW = art ? max(w, (h * art.naturalWidth) / art.naturalHeight) : max(w, h * 1.78);
    const roomH = art ? (roomW * art.naturalHeight) / art.naturalWidth : roomW / 1.78;
    const cx = w * 0.5;
    const ox = cx - roomW * 0.513,
      oy = h * 0.147 - roomH * 0.147;
    if (art)
      Object.assign(bg.style, {
        backgroundImage: 'url("' + art.src + '")',
        backgroundSize: roomW + 'px ' + roomH + 'px',
        backgroundPosition: ox + 'px ' + oy + 'px',
      });
    const height = min(w * 0.81, h * 0.515);
    const width = height * (site ? site.end.width / site.end.height : 5 / 7);
    const foot = h * 0.459 + height * 0.5;
    const plateY = foot + height * 0.029;
    const plateW = min(width * 1.91, w * 0.96);
    const sign = dinerSign(name);
    const signWidth = min(w * 0.84, max(222, plateW * 0.98), h * 0.65);
    Object.assign(dome.style, {
      left: left + cx + 'px',
      top: top + plateY + 'px',
      width: plateW + 'px',
      height: (plateW * 2) / 3 + 'px',
    });
    const sleeves = Array.from(
      board.querySelectorAll<HTMLElement>('[data-battle-ui-anchor*="-stage-"] > :first-child')
    ).flatMap((el) => {
      if (el.querySelector(`[data-object-id="${CSS.escape(target.objectId)}"]`)) return [];
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return [];
      const sleeve = box(
        r.left - left + r.width / 2,
        r.top - top + r.height / 2,
        r.width,
        r.height
      );
      return [{ ...sleeve, frame: getMemberFrame(el, r) }];
    });
    let frame = 0;
    const paint = (now: number) => {
      const t = now - startedAt;
      if (t < 0) {
        frame = requestAnimationFrame(paint);
        return;
      }
      const lift = smooth(t, 338, 801);
      const reveal = out(u(t, 414, 897));
      const handoff = smooth(t, 1350, entranceTimeline.landingAt);
      const lights = time(t, 0, 294, 1350, 1830);
      const exit = smooth(t, 1370, 1710);
      const flash = time(t, 368, 550, 570, 878);
      const counter = time(t, 15, 195, 1420, 1715);
      const sweep = u(t, 46, 388);
      const cartX =
        cx + plateW * (-1.35 * (1 - sweep) ** 3 + 0.025 * sin(Math.PI * sweep) + 0.31 * exit);
      c.clearRect(0, 0, w, h);
      bg.style.opacity = String(lights);
      if (!site && t >= 1710) {
        done.current();
        return;
      }
      if (t >= 1950) {
        dome.style.opacity = '0';
        return;
      }
      try {
        // Keep the reflected lights tied to the actual pendant positions, even when the sides crop.
        for (const [i, f] of [0.236, 0.513, 0.796].entries()) {
          const x = ox + roomW * f;
          if (x < -0.2 * w || x > w * 1.2) continue;
          const strength = time(t, i * 42, 210 + i * 42, 1340, 1810);
          const y = oy + roomH * 0.147;
          beam(
            c,
            p(x, y),
            p(mix(x, cx, 0.12), plateY + height * 0.18),
            height * 0.06,
            height * 0.41,
            '#ffc371',
            0.46 * strength
          );
          halo(c, x, y, height * 0.32, height * 0.22, '#ffad44', strength * 0.68);
          halo(c, x, y, height * 0.194, height * 0.045, '#fff9cb', strength * 0.9);
        }
        for (const b of sleeves) {
          const power = time(t, 0, 105, 136, 455) * 0.69 + time(t, 1430, 1670, 1710, 1950) * 0.79;
          rim(c, b, '#ffc172', power, b.x < cx ? 1 : -1);
        }
        halo(
          c,
          cx,
          foot - height * 0.4,
          height * 0.96,
          height * 0.8,
          '#ff8628',
          lights * (0.34 + 0.39 * flash)
        );
        halo(
          c,
          cx,
          foot - height * 0.32,
          height * 0.56,
          height * 0.64,
          '#ffedb9',
          lights * (0.39 + 0.41 * flash)
        );
        const trayY = plateY + h * 0.09 * exit;
        withAlpha(c, counter, () => {
          halo(c, cartX, trayY, plateW * 0.85, plateW * 0.21, '#ff9935', 0.67);
          tray(c, cartX, trayY, plateW * (1 - 0.11 * exit), u(t, 350, 1160));
          halo(c, cartX, trayY - 4, width * 0.72, width * 0.09, '#3c1511', 0.78);
          halo(c, cartX, trayY + 2, width * 0.9, width * 0.13, '#fff18f', 0.86 * flash);
          steam(c, cx, trayY, plateW, u(t, 338, 1350));
        });
        // The cover is the only layer in front of the sleeve. Lifting it exposes the same node that lands.
        if (t < 845) {
          dome.style.opacity = String(time(t, 30, 157, 615, 792));
          dome.style.transform = `translate(-50%,-85%) translate(${cartX - cx + plateW * 0.47 * lift}px,${trayY - plateY - h * 0.66 * lift * lift - plateW * 0.12 * lift}px) rotate(${-5 * (1 - sweep) + lift * 19}deg)`;
        } else dome.style.opacity = '0';
        const lead = leadInRef.current;
        if (lead && t >= 414) {
          const cw = mix(
            width * (0.64 + 0.36 * reveal),
            site ? site.end.width * site.scale : width,
            handoff
          );
          const ch = mix(
            height * (0.64 + 0.36 * reveal),
            site ? site.end.height * site.scale : height,
            handoff
          );
          const raised = height * 0.028 * sin(Math.PI * u(t, 532, 852));
          const fy = mix(
            plateY - height * 0.529 * reveal - raised,
            site ? site.end.y + site.startY - top : foot - height * 0.5,
            handoff
          );
          const fx = site ? mix(cx, site.end.x + site.startX - left, handoff) : cx;
          Object.assign(lead.card.style, {
            width: cw + 'px',
            height: ch + 'px',
            left: left + fx + 'px',
            top: top + fy + 'px',
            opacity: String(smooth(t, 414, 515) * (site ? 1 : 1 - exit)),
            transform: landingTransform(
              0,
              0,
              mix(66 * (1 - reveal), site ? 7 : 0, handoff),
              mix(-9 * (1 - reveal), site ? site.end.rotation - 6 : 0, handoff),
              1
            ),
          });
          lead.card.style.setProperty('--diner-foil', u(t, 630, 1270) * 200 - 65 + '%');
          lead.card.style.setProperty('--diner-lit', String(time(t, 425, 685, 1310, 1670)));
          gloss(
            c,
            fx - cw * 0.5,
            fy - ch * 0.452,
            cw * 0.108,
            '#ffe293',
            time(t, 745, 842, 881, 1120),
            1.8,
            0.1
          );
          gloss(
            c,
            fx + cw * 0.5,
            fy + ch * 0.311,
            cw * 0.064,
            '#ffc173',
            time(t, 984, 1080, 1090, 1280),
            1.4
          );
        }
        for (let i = 0; i < 29; i++) {
          const phase = u(t, 340 + 390 * rng(i + 34), 1230 + 450 * rng(i + 19));
          const a = time(phase, 0, 0.19, 0.7, 1);
          if (!a) continue;
          const x = cx + (i % 2 ? -1 : 1) * width * (0.32 + rng(i + 13) * 0.8 + 0.35 * phase);
          const y = foot - height * phase * (0.43 + rng(i + 11));
          const r = height * (0.0018 + 0.0044 * rng(i + 66));
          halo(c, x, y, r * 4, r * 4, '#ffb448', 0.69 * a);
          dot(c, x, y, r, '#fff2bb', a);
        }
        const label = time(t, 648, 855, 1330, 1560);
        withAlpha(c, label, () => {
          const y = foot + signWidth * (0.19 + 0.09 * (1 - label));
          halo(c, cx, y, signWidth * 0.56, signWidth * 0.14, '#ff6926', 0.68);
          c.drawImage(sign, cx - signWidth * 0.5, y - signWidth / 9.6, signWidth, signWidth / 4.8);
        });
      } catch {
        done.current();
        return;
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [lid, backdrop, name, target, startedAt, leadInRef]);
  return (
    <>
      <div className="diner-room" ref={room} aria-hidden="true" />
      <canvas
        ref={canvas}
        className="fixed pointer-events-none"
        data-diner-entrance=""
        aria-hidden="true"
      />
      <img className="diner-cover" ref={cover} alt="" src={lid.src} />
    </>
  );
}
