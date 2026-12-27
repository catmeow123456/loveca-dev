import { useContext, useLayoutEffect, useEffect, useRef } from 'react';
import type { PlayerViewState } from '@game/online';
import { useGameStore, type PublicBattleLogState } from '@/store/gameStore';
import { canPresentCardEntrance } from '@/lib/cardEntrancePolicy';
import { effectPixelRatio } from '@/lib/effectPixelRatio';
import { onEffectIdle } from '@/lib/effectIdle';
import { consumePublicTransition, type PublicTransitionCursor } from '@/lib/publicTransition';
import { bp67Duration, collectBp67Cues, hasFieldMember, type Bp67Cue } from '@/lib/bp67Sec';
import { EffectLoadingContext } from '../EffectLoadingProvider';
import { measure, stillVisible } from './layout';
import './field.css';

type Playing = { cue: Bp67Cue; stop: () => void };
type Props = { enabled: boolean; view: PlayerViewState | null; log: PublicBattleLogState };

function play(
  playing: Set<Playing>,
  cue: Bp67Cue,
  view: PlayerViewState,
  host: HTMLElement,
  delay: number,
  echo: boolean
) {
  const start = performance.now();
  const duration = bp67Duration[cue.kind] * (echo ? 0.71 : 1);
  let disposed = false,
    frame = 0;
  const canvas = document.createElement('canvas');
  const stop = () => {
    disposed = true;
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    canvas.remove();
    playing.delete(entry);
  };
  const entry = { cue, stop };
  playing.add(entry);
  // The still background belongs to the existing reveal panel. Freeze it
  // without another animation frame until the panel closes or loses its source.
  const panel = cue.kind === 'glass' || cue.kind === 'sunset';
  const timer = window.setTimeout(stop, panel ? 4500 : delay + duration + 420);
  // Do not prolong a choice or reserve a card while waiting for the drawing module.
  void import('./paint')
    .then(({ paint }) => {
      if (disposed || performance.now() - start > 350) return stop();
      const c = canvas.getContext('2d');
      const bounds = measure(cue, view, host);
      if (!bounds || !c) return stop();
      const { layout, left, top, inline } = bounds;
      const { width, height } = layout;
      const d = effectPixelRatio(width, height);
      canvas.width = Math.round(width * d);
      canvas.height = Math.round(height * d);
      canvas.dataset.bp67Effect = cue.kind;
      canvas.setAttribute('aria-hidden', 'true');
      if (!inline)
        Object.assign(canvas.style, {
          position: 'absolute',
          left: left + 'px',
          top: top + 'px',
          width: width + 'px',
          height: height + 'px',
        });
      bounds.host.appendChild(canvas);
      c.setTransform(d, 0, 0, d, -left * d, -top * d);
      c.lineJoin = 'round';
      c.lineCap = 'round';
      const ready = performance.now() + delay;
      const draw = (now: number) => {
        if (disposed || !canvas.isConnected) return stop();
        const t = (now - ready) / duration;
        if (t >= 1 && !inline) return stop();
        if (t >= 0) {
          try {
            if (now - ready <= 550) bounds.refresh?.();
            c.clearRect(left, top, width, height);
            c.save();
            paint(c, cue, Math.min(t, 1), layout, echo);
            c.restore();
          } catch {
            return stop();
          }
        }
        if (t < 1) frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    })
    .catch(stop);
}

/** This layer never occludes cards, waits for input or acknowledges commands. */
export function Bp67FieldEffects({ enabled, view, log }: Props) {
  const allowed = useGameStore((s) => canPresentCardEntrance(s.getBattleSurfaceCapabilities()));
  const { paused, hidden } = useContext(EffectLoadingContext);
  const active = !!(
    enabled &&
    allowed &&
    !hidden &&
    view &&
    !view.match.endInfo &&
    hasFieldMember(view)
  );
  const warm = active && !paused;
  useEffect(() => {
    if (warm) return onEffectIdle(() => void import('./paint').catch(() => {}));
  }, [warm]);
  const root = useRef<HTMLDivElement>(null);
  const cursor = useRef<PublicTransitionCursor | null>(null);
  const plays = useRef(new Set<Playing>());
  const seen = useRef(new Set<string>());
  useLayoutEffect(() => {
    if (!active) return;
    const stop = () => {
      for (const p of plays.current) p.stop();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stop();
    };
    const onScroll = () => {
      for (const p of plays.current)
        if (p.cue.kind !== 'glass' && p.cue.kind !== 'sunset') p.stop();
    };
    window.addEventListener('resize', stop);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', stop);
    return () => {
      window.removeEventListener('resize', stop);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', stop);
      stop();
    };
  }, [active]);
  useLayoutEffect(() => {
    const last = cursor.current;
    const step =
      view && active && view.match.matchId === log.matchId
        ? consumePublicTransition(last, view, log)
        : null;
    cursor.current = step?.cursor ?? null;
    const reset =
      !step || step.reset || !view || !last || last.view.match.turnCount !== view.match.turnCount;
    if (reset) seen.current.clear();
    for (const p of plays.current) if (reset || !view || !stillVisible(p.cue, view)) p.stop();
    if (
      !root.current ||
      !last ||
      !step ||
      step.reset ||
      !view ||
      !step.events.length ||
      document.hidden
    )
      return;
    const cues = collectBp67Cues(last.view, view, step.events);
    for (const cue of cues) {
      if (!stillVisible(cue, view)) continue;
      for (const old of plays.current)
        if (old.cue.kind === cue.kind && old.cue.source === cue.source) old.stop();
      const paired = (kind: Bp67Cue['kind']) =>
        cues.some((s) => s.kind === kind && s.source === cue.source);
      const delay =
        cue.kind === 'relay' && paired('signal')
          ? 215
          : cue.kind === 'fizz' && paired('ice')
            ? 285
            : 0;
      const repeat = cue.kind === 'sunset' || cue.kind === 'tide' || cue.kind === 'dusk';
      const tag = cue.source + (cue.kind === 'sunset' ? ':reveal' : ':result');
      const echo = repeat && seen.current.has(tag);
      if (repeat) seen.current.add(tag);
      // Bound the total number of backing stores in unusual simultaneous batches.
      if (plays.current.size >= 4) plays.current.values().next().value?.stop();
      play(plays.current, cue, view, root.current, delay, echo);
    }
  }, [active, log, view]);
  return (
    <div
      ref={root}
      className="pointer-events-none fixed inset-0 z-[47] overflow-hidden"
      aria-hidden="true"
    />
  );
}
