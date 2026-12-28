import { useContext, useLayoutEffect, useEffect, useRef } from 'react';
import type { PlayerViewState } from '@game/online';
import { useGameStore, type PublicBattleLogState } from '@/store/gameStore';
import { canPresentCardEntrance } from '@/lib/cardEntrancePolicy';
import { effectPixelRatio } from '@/lib/effectPixelRatio';
import { onEffectIdle } from '@/lib/effectIdle';
import { consumePublicTransition, type PublicTransitionCursor } from '@/lib/publicTransition';
import {
  bp67Duration,
  collectBp67Cues,
  hasFieldMember,
  pendingEnergyReturn,
  type Bp67Cue,
} from '@/lib/bp67Sec';
import { EffectLoadingContext } from '../EffectLoadingProvider';
import { measure, stillVisible } from './layout';
import { holdEnergy, isEnergyReturn } from './energy';
import './field.css';

type Playing = { cue: Bp67Cue; stop: () => void };
type Props = { enabled: boolean; view: PlayerViewState | null; log: PublicBattleLogState };

// Cover a short snapshot/log split without ever turning an upright card
// back down when a late log finally arrives.
function waitForLog(before: PlayerViewState, view: PlayerViewState) {
  const targets = pendingEnergyReturn(before, view);
  const pose = targets && holdEnergy(view, targets.seat, targets.ids);
  let held = targets?.ids ?? [];
  const release = () => {
    window.clearTimeout(timer);
    pose?.release();
    const ids = held;
    held = [];
    return ids;
  };
  const timer = pose ? window.setTimeout(release, 220) : undefined;
  return { seq: view.match.seq, release };
}

function play(
  playing: Set<Playing>,
  cue: Bp67Cue,
  view: PlayerViewState,
  host: HTMLElement,
  delay: number,
  echo: boolean,
  held?: readonly string[]
) {
  const start = performance.now();
  const duration = bp67Duration[cue.kind] * (echo ? 0.71 : 1);
  let disposed = false,
    frame = 0;
  const canvas = document.createElement('canvas');
  const pose =
    isEnergyReturn(cue) && (!held || cue.ids.every((id) => held.includes(id)))
      ? holdEnergy(view, cue.seat, cue.ids)
      : null;
  const stop = () => {
    disposed = true;
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    pose?.release();
    canvas.remove();
    playing.delete(entry);
  };
  const entry = { cue, stop };
  playing.add(entry);
  // The still background belongs to the existing reveal panel. Freeze it
  // without another animation frame until the panel closes or loses its source.
  const panel = cue.kind === 'glass' || cue.kind === 'sunset';
  let timer = window.setTimeout(stop, 350);
  // Do not hold a pose on a slow or failed import.
  void import('./paint')
    .then(({ paint }) => {
      if (disposed || performance.now() - start > 350) return stop();
      window.clearTimeout(timer);
      timer = window.setTimeout(stop, panel ? 4500 : delay + duration + 420);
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
            if (pose && isEnergyReturn(cue)) pose.draw(cue.kind, t);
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
  const waiting = useRef<ReturnType<typeof waitForLog> | null>(null);
  useLayoutEffect(() => {
    if (!active) return;
    const stop = () => {
      waiting.current?.release();
      for (const p of plays.current) p.stop();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stop();
    };
    const onEnergyInput = (e: Event) => {
      if (
        !(e.target instanceof Element) ||
        !e.target.closest('[data-presenting-orientation="bp67"]')
      )
        return;
      waiting.current?.release();
      for (const p of plays.current) if (isEnergyReturn(p.cue)) p.stop();
    };
    const onScroll = () => {
      waiting.current?.release();
      for (const p of plays.current)
        if (p.cue.kind !== 'glass' && p.cue.kind !== 'sunset') p.stop();
    };
    window.addEventListener('pointerdown', onEnergyInput, true);
    window.addEventListener('focusin', onEnergyInput, true);
    window.addEventListener('resize', stop);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', stop);
    return () => {
      window.removeEventListener('pointerdown', onEnergyInput, true);
      window.removeEventListener('focusin', onEnergyInput, true);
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
    const pending = waiting.current;
    if (last && view && step?.waiting && !reset && !document.hidden) {
      if (!pending) waiting.current = waitForLog(last.view, view);
      else if (pending.seq !== view.match.seq) pending.release();
      return;
    }
    waiting.current = null;
    const held = pending?.release();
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
      play(plays.current, cue, view, root.current, delay, echo, held);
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
