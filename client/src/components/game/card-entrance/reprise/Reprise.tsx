import type { TakeScenePortrait } from '../scenePortrait';
import { useRef, useLayoutEffect, type RefObject } from 'react';
import { type CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import { getMemberFrame } from '@/lib/cardFrame';
import { doubleRelayTimeline, type DoubleRelaySource } from '@/lib/doubleRelayEntrance';
import type { LandingPresentation } from '@/components/game/card-entrance/CardLanding';
import { readLandingSite, type LandingLeadIn } from '@/components/game/card-entrance/landingSite';
import { cardEdges, bounce } from '@/components/game/card-entrance/cardEdgeLight';
import { fade, glow, pulse, scaleCanvas } from '@/components/game/card-entrance/ren/light';
import { type Role, themes, composition, fold, handoff } from './roles';
import { openPortrait, type Site } from './portrait';
import { layout, type Stage } from './drape';
import { Caption } from './name';
import { doubleRibbons } from './relay';
import { shows } from './scenes';
import './room.css';

type Props = {
  id: Role;
  profile: CardEntranceProfile;
  image: HTMLImageElement;
  backdrop: HTMLImageElement | null;
  presentation: LandingPresentation;
  startedAt: number;
  takeRig: TakeScenePortrait;
  leadInRef: RefObject<LandingLeadIn | null>;
  sources: readonly DoubleRelaySource[];
  onDone: () => void;
};

export function Reprise({
  id: k,
  profile,
  image,
  backdrop,
  presentation,
  startedAt,
  takeRig,
  leadInRef,
  sources,
  onDone,
}: Props) {
  const back = useRef<HTMLDivElement>(null),
    front = useRef<HTMLDivElement>(null);
  const complete = useRef(onDone);
  useLayoutEffect(() => {
    complete.current = onDone;
  }, [onDone]);
  useLayoutEffect(() => {
    const target = readLandingSite(presentation.target, true);
    const site = target?.element.closest('.battle-mobile-drawer') ? null : target;
    const board =
      site?.board ?? document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
    const box = site?.bounds ?? board?.getBoundingClientRect();
    const card = leadInRef.current?.card;
    if (!board || !box?.width || !box.height || !card) return complete.current();
    const { width: w, height: h, top, left } = box,
      fh = Math.min(h * 0.24, w * 0.54);
    const edges = cardEdges(board, box, presentation.target.objectId);
    // A folded opponent field has no landing slot. Only form the public card in
    // the centre. CardLanding measures the actual stage again before flight.
    const origin: Site = site ?? {
      bounds: box,
      startX: 0,
      startY: 0,
      scale: 1,
      end: { x: left + w * 0.5, y: top + h * 0.42, width: (fh * 5) / 7, height: fh, rotation: 0 },
    };
    const b = back.current!,
      f = front.current!;
    const plate = b.querySelector<HTMLCanvasElement>('.rp-image')!;
    const title = f.querySelector<HTMLElement>('.rp-name')!;
    const veil = b.querySelector<HTMLElement>('.rp-veil')!;
    const palette = themes[k];
    const hero = composition(k, w, h),
      double = sources.length === 2,
      twoNames = k === 'duo' || k === 'chisato-natsumi';
    for (const el of [b, f]) {
      Object.assign(el.style, {
        top: top + 'px',
        left: left + 'px',
        width: w + 'px',
        height: h + 'px',
      });
      el.style.setProperty('--night', palette.ink);
      el.style.setProperty('--glint', palette.gold);
      el.style.setProperty('--accent', palette.accent);
      el.hidden = false;
    }
    const host = f.closest<HTMLElement>('.card-entrance-presentation');
    host?.style.setProperty('--rp-skip-clearance', hero.clearance + 'px');
    if (k === 'rina' && site && host) {
      // The four brackets follow the print. The ground light keeps its own plane.
      const { element, rect, end } = site;
      const print = getMemberFrame(element, rect, end.rotation)?.style;
      host.style.setProperty('--rina-slot-width', (print ?? rect).width + 'px');
      host.style.setProperty('--rina-slot-height', (print ?? rect).height + 'px');
      if (print) {
        const dx = print.left + print.width / 2 - end.x;
        const dy = print.top + print.height / 2 - end.y;
        host.style.setProperty(
          '--rina-slot-transform',
          `translate(-50%, -50%) translate(${dx}px, ${dy}px) ${print.transform}`
        );
      } else host.style.removeProperty('--rina-slot-transform');
    }
    title.style.top = hero.labelY + 'px';
    const names = profile.name.split('&');
    const longTrio = names.length === 3 && k === 'nico-ai-seras' && w < 681;
    const lineLength = longTrio
      ? Array.from('&' + names[2]).length
      : Array.from(profile.name).length;
    title.classList.toggle('rp-two-lines', longTrio);
    title.style.fontSize =
      Math.min(
        names.length === 3
          ? Math.min(43, (w * 0.876) / (lineLength * 1.066), h * (longTrio ? 0.047 : 0.059))
          : Infinity,
        h * (twoNames ? 0.052 : 0.062),
        w * (twoNames ? 0.071 : 0.094),
        twoNames ? 49 : 64,
        profile.nameLayout === 'long'
          ? Math.min(48, (w * 0.835) / (Array.from(profile.name).length * 1.09))
          : Infinity
      ) + 'px';
    let portrait: ReturnType<typeof openPortrait> | undefined;
    let stopped = false,
      raf = 0;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      portrait?.release();
      b.hidden = f.hidden = true;
    };
    const lost = () => {
      if (stopped) return;
      stop();
      complete.current();
    };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const pref = () => {
      if (mq.matches) lost();
    };
    mq.addEventListener('change', pref);
    try {
      portrait = openPortrait(
        origin,
        card,
        k,
        presentation.target.cardCode,
        takeRig,
        image,
        profile.mesh,
        backdrop,
        double,
        lost
      );
      const room = layout(scaleCanvas(plate, w, h, 1.34), w, h, k, backdrop);
      const behind = scaleCanvas(b.querySelector<HTMLCanvasElement>('.rp-mid')!, w, h, 1.32);
      const fore = scaleCanvas(f.querySelector('canvas')!, w, h, 1.67);
      let play: Stage | undefined;
      const deliver = double
        ? doubleRibbons(
            box,
            b,
            sources,
            hero,
            k === 'sumire-double' ? 'star' : k === 'chisato-natsumi' ? 'water' : 'gift'
          )
        : null;
      const open = double ? -doubleRelayTimeline.portraitAt : 0;
      const light = palette.bounce;
      const tick = (now: number) => {
        if (stopped) return;
        const t = now - startedAt;
        try {
          if (t >= handoff + 194) {
            stop();
            return;
          }
          play ??= shows[k](room, profile.mesh);
          if (t < open) {
            raf = requestAnimationFrame(tick);
            return;
          }
          const appear = fade(open, open + (double ? 626 : 288), t),
            sunset = fade(fold + 94, handoff + 164, t);
          // For opaque entrances, seat the background before exposing the face.
          const arrive = palette.coverFirst
            ? fade(0, 126, t)
            : fade(open, open + (double ? 460 : 216), t);
          b.style.opacity = String(1 - sunset);
          veil.style.opacity = String((palette.coverFirst ? arrive : appear) * (1 - 0.43 * sunset));
          plate.style.opacity = String(appear * (1 - 0.71 * sunset));
          title.style.opacity = String(fade(202, 475, t) * (1 - fade(fold - 119, fold + 41, t)));
          title.style.setProperty('--space', String(1 - fade(188, 580, t)));
          title.style.setProperty('--reveal', String(fade(200, 631, t)));
          behind.clearRect(0, 0, w, h);
          fore.clearRect(0, 0, w, h);
          if (!leadInRef.current || t >= handoff) {
            portrait?.release();
            f.hidden = true;
          } else if (portrait) {
            const p = portrait.draw(t);
            const pass = 1 - fade(fold + 32, handoff - 29, t);
            const load = double ? fade(-882, -147, t) : fade(28, 248, t);
            const stage = appear * pass;
            behind.globalAlpha = stage;
            fore.globalAlpha = pass * load;
            play(behind, fore, room, p, t);
            behind.globalAlpha = fore.globalAlpha = 1;
            if (deliver && t < 430) deliver(behind, fore, t);
            const flash = load * p.shine;
            if (flash > 0.008) {
              glow(
                behind,
                p.x,
                p.y,
                p.paperW * 1.21,
                p.paperH * 0.78,
                palette.accent,
                0.48 * flash
              );
            }
          }
          const lightOut = pulse(t, 1729, 139);
          // Reflect only when there is a visible piece of tabletop to receive light.
          // A covered card should never leave an empty outline in the sky.
          const incoming = (palette.coverFirst ? 2.4 * arrive : 3.28 * appear) * (1 - arrive);
          const outgoing = lightOut * fade(0.08, 0.59, sunset);
          bounce(
            behind,
            edges,
            { x: w * 0.5, y: h * 0.45 },
            h * 0.84,
            0.99 * outgoing + incoming,
            light
          );
          raf = requestAnimationFrame(tick);
        } catch (e) {
          console.error('Reprise frame', e);
          lost();
        }
      };
      // Sample the backdrop on a separate frame during a lead-in. The invitation,
      // Rina board or return flight keeps the screen until the actual stage opens.
      // Double relays have an earlier, negative opening time of their own.
      const now = performance.now();
      if (now - startedAt < open) {
        b.style.opacity = '0';
        title.style.opacity = '0';
        raf = requestAnimationFrame(tick);
      } else tick(now);
    } catch (e) {
      console.error('Reprise prepare', e);
      lost();
    }
    return () => {
      stop();
      mq.removeEventListener('change', pref);
    };
  }, [presentation, profile, image, k, backdrop, startedAt, takeRig, leadInRef, sources]);
  return (
    <>
      <div
        ref={back}
        data-stage={k}
        data-cover-first={themes[k].coverFirst || undefined}
        className="rp-back"
        hidden
        aria-hidden="true"
      >
        <div className="rp-veil" />
        <canvas className="rp-image" />
        <canvas className="rp-mid" />
        {sources.map((s, i) => (
          <img
            draggable={false}
            className="rp-source"
            alt=""
            key={s.objectId}
            hidden
            data-pass={i}
            src={s.imagePath}
          />
        ))}
      </div>
      <div
        ref={front}
        className="rp-front"
        data-stage={k}
        hidden
        role="img"
        aria-label={profile.name + '登场'}
      >
        <canvas />
        <Caption name={profile.name} k={k} />
      </div>
    </>
  );
}
