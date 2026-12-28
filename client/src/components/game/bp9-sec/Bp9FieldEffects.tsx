import { effectPixelRatio } from '@/lib/effectPixelRatio';
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGameStore, type BattleAnimationOcclusion } from '@/store/gameStore';
import { bp9PlayTime, consumeBp9Transition, type Bp9Cue } from '@/lib/bp9Sec';
import ingredients from '../card-entrance/diner/cheeseburger.webp';
import { dinerReturnSurface } from '@/lib/hasuDiner';
import type { FeedbackPresentation } from '@/lib/effectFeedbackPresentation';
import { canPresentCardEntrance } from '@/lib/cardEntrancePolicy';
import type { EffectImageCache } from '@/lib/effectImageCache';
import { useFieldEffectAssets } from '../useFieldEffectAssets';
import { type Box } from './drawing';
import { measureField, revealedHandOrigin } from './field';

export type Bp9Badge = 'gather' | 'color' | 'blade' | 'diner';

interface Play {
  surfaceSince?: number;
  concurrent: number;
  key: string;
  cue: Bp9Cue;
  side: 'self' | 'opponent';
  origin?: Box;
  feedback: string[];
}

function FieldCanvas({
  play,
  finish,
  cache,
}: {
  play: Play;
  finish: (key: string) => void;
  cache: EffectImageCache;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const end = useRef(finish);
  useLayoutEffect(() => {
    end.current = finish;
  }, [finish]);
  useLayoutEffect(() => {
    const { cue, side, origin, key } = play;
    const layer = canvas.current;
    const c = layer?.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => end.current(key);
    if (!layer || !c || reduce.matches || document.hidden) return stop();
    const images = new Map<string, HTMLImageElement>();
    const layout = measureField(cue, side, images, origin);
    if (!layout) return stop();
    layout.concurrent = play.concurrent;
    const store = useGameStore.getState();
    const cards =
      'flights' in cue
        ? cue.flights
        : cue.kind === 'place'
          ? [cue]
          : cue.kind === 'stack' && cue.ride
            ? [cue.ride]
            : [];
    const owned = cards.map(({ id }) => ({
      eventId: key + ':' + id,
      objectId: id,
      suppressDefaultMovement: true,
    }));
    const releaseCards = () => {
      for (const entry of owned.splice(0)) store.removeBattleAnimationOcclusion(entry.eventId);
    };
    const d = effectPixelRatio(
      layout.w,
      layout.h,
      cards.length || cue.kind === 'stack' ? 'card' : 'light'
    );
    layer.width = Math.round(layout.w * d);
    layer.height = Math.round(layout.h * d);
    c.setTransform(d, 0, 0, d, 0, 0);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    let disposed = false,
      frame = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stop();
    };
    const onScroll = () => {
      if (cue.kind !== 'grant') stop();
    };
    const onVisibility = () => {
      if (document.hidden) stop();
    };
    const abort = () => {
      if (!disposed) stop();
    };
    const timer = window.setTimeout(abort, 350);
    let releaseTimer: number | undefined;
    const surface =
      cue.kind === 'stack' && cue.tier && store.playerViewState
        ? dinerReturnSurface(store.playerViewState, cue.source)
        : undefined;
    const gate = key + ':return';
    const release = () => {
      if (releaseTimer === undefined) return;
      window.clearTimeout(releaseTimer);
      releaseTimer = undefined;
      store.removeBattleAnimationOcclusion(gate);
    };
    if (surface) {
      // Same local surface handoff as the other movement effects. Never send an ACK.
      store.addBattleAnimationOcclusions([{ eventId: gate, objectId: '', effectSurface: surface }]);
      const elapsed = play.surfaceSince === undefined ? 0 : performance.now() - play.surfaceSince;
      releaseTimer = window.setTimeout(
        release,
        Math.max(0, (cue.kind === 'stack' && cue.tier === 3 ? 1120 : 480) - elapsed)
      );
      window.addEventListener('pointerdown', release, { once: true });
    }
    window.addEventListener('resize', stop);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisibility);
    reduce.addEventListener('change', stop);
    if (owned.length) store.addBattleAnimationOcclusions(owned);
    const load = async () => {
      const codes = new Set(cards.map((card) => card.print));
      const loads = Array.from(codes, async (code) => {
        const image = await cache.load(store.getCardImagePath(code));
        if (!disposed) images.set(code, image);
      });
      if (cue.kind === 'stack' && cue.tier > 0)
        loads.push(
          cache.load(ingredients).then((image) => {
            if (!disposed) layout.ingredients = image;
          })
        );
      const [{ paintField }] = await Promise.all([import('./paintField'), ...loads]);
      if (disposed) return;
      window.clearTimeout(timer);
      const start = performance.now();
      const draw = (now: number) => {
        if (disposed) return;
        const t = Math.max(0, now - start);
        if (t >= bp9PlayTime(cue)) return stop();
        // The real bottom edge must already be visible while the final ingredients land.
        if (cue.kind === 'stack' && cue.ride && t >= 704 && owned.length) releaseCards();
        try {
          // A public cheer strip can still be sliding into position after the choice.
          const current = cue.kind === 'grant' ? measureField(cue, side, images) : layout;
          if (!current) return stop();
          c.clearRect(0, 0, current.w, current.h);
          c.save();
          paintField(c, cue, t, current);
          c.restore();
        } catch {
          return stop();
        }
        frame = requestAnimationFrame(draw);
      };
      draw(start);
    };
    void load().catch(abort);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener('resize', stop);
      window.removeEventListener('pointerdown', release);
      release();
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      reduce.removeEventListener('change', stop);
      releaseCards();
    };
  }, [play, cache]);
  return (
    <canvas
      ref={canvas}
      className="pointer-events-none fixed inset-0 h-full w-full"
      style={{ zIndex: play.cue.kind === 'grant' ? 97 : 47 }}
      aria-hidden="true"
      data-bp9-effect={play.cue.kind}
    />
  );
}

/** Nonblocking companions to the existing result badges. No private controller or command access. */
export function useBp9FieldEffects(enabled: boolean) {
  const allowed = useGameStore((s) => canPresentCardEntrance(s.getBattleSurfaceCapabilities()));
  const [plays, setPlays] = useState<Play[]>([]);
  const cache = useFieldEffectAssets('bp9', enabled && allowed);
  useLayoutEffect(() => {
    if (!enabled || !allowed) return;
    // Subscribe before the next board paint. This also lets us measure a publicly
    // revealed hand card on the old table, before it moves out of that hand.
    const { playerViewState: initial, publicBattleLog: baseline } = useGameStore.getState();
    let cursor =
      initial && initial.match.matchId === baseline.matchId
        ? consumeBp9Transition(null, initial, baseline).cursor
        : null;
    let known: { id: string; box: Box } | null = null;
    let releaseHold: (() => void) | undefined;
    let heldSurfaceAt: number | undefined;
    const clear = () => setPlays((old) => (old.length ? [] : old));
    const unsubscribe = useGameStore.subscribe((state, previous) => {
      const { playerViewState: view, publicBattleLog: log } = state;
      if (view === previous.playerViewState && log === previous.publicBattleLog) return;
      if (
        !view ||
        view.match.matchId !== log.matchId ||
        !canPresentCardEntrance(state.getBattleSurfaceCapabilities())
      ) {
        releaseHold?.();
        cursor = null;
        known = null;
        clear();
        return;
      }
      const before = cursor?.view;
      if (before && before === previous.playerViewState && before !== view) {
        const shown = before.activeEffect?.revealedObjectIds?.[0];
        known =
          shown &&
          before.activeEffect?.controllerSeat === before.match.viewerSeat &&
          before.objects[shown]?.surface === 'FRONT'
            ? { id: shown, box: revealedHandOrigin(shown) }
            : null;
      }
      const result = consumeBp9Transition(cursor, view, log);
      cursor = result.cursor;
      if (result.reset || view.match.entrance || view.match.endInfo || document.hidden) {
        releaseHold?.();
        known = null;
        clear();
        return;
      }
      if (result.reserve?.length || result.surface) {
        if (releaseHold) return;
        // The positions are public. Wait briefly for a split log, without playing
        // an ordinary move first or flashing a return panel over the animation.
        const holds: BattleAnimationOcclusion[] = (result.reserve ?? []).map((id) => ({
          eventId: `bp9:hold:${log.currentPublicSeq}:${id}`,
          objectId: id,
          suppressDefaultMovement: true,
        }));
        if (result.surface) {
          heldSurfaceAt = performance.now();
          holds.push({
            eventId: 'bp9:hold:return:' + log.currentPublicSeq,
            objectId: '',
            effectSurface: result.surface,
          });
        }
        state.addBattleAnimationOcclusions(holds);
        const expire = () => {
          cursor = { view, epoch: log.presentationEpoch, publicSeq: log.currentPublicSeq };
          releaseHold?.();
        };
        const interrupt = (e: KeyboardEvent) => {
          if (e.key === 'Escape') expire();
        };
        const timer = window.setTimeout(expire, 220);
        if (result.surface) {
          window.addEventListener('pointerdown', expire, { once: true });
          window.addEventListener('keydown', interrupt);
        }
        releaseHold = () => {
          window.clearTimeout(timer);
          window.removeEventListener('pointerdown', expire);
          window.removeEventListener('keydown', interrupt);
          heldSurfaceAt = undefined;
          releaseHold = undefined;
          for (const hold of holds) state.removeBattleAnimationOcclusion(hold.eventId);
        };
        return;
      }
      const surfaceSince = heldSurfaceAt;
      releaseHold?.();
      if (!result.events.length) return;
      const feedback = result.events.flatMap((e) =>
        e.type === 'EffectFeedback' ? [e.eventId] : []
      );
      const next: Play[] = result.cues.map((cue) => ({
        key: `bp9:${log.presentationEpoch}:${log.currentPublicSeq}:${cue.source}:${cue.kind}`,
        cue,
        surfaceSince,
        feedback,
        concurrent: result.cues.length,
        side: view.match.viewerSeat === cue.seat ? 'self' : 'opponent',
        origin:
          cue.kind === 'place' && cue.from === 'HAND' && known?.id === cue.id
            ? known.box
            : undefined,
      }));
      known = null;
      if (next.length) setPlays(next);
      else clear();
    });
    return () => {
      unsubscribe();
      releaseHold?.();
      clear();
    };
  }, [enabled, allowed]);

  const finish = (key: string) => setPlays((old) => old.filter((p) => p.key !== key));
  const overlay = plays.map((play) => {
    const canvas = <FieldCanvas key={play.key} play={play} finish={finish} cache={cache} />;
    return play.cue.kind === 'grant' ? createPortal(canvas, document.body, play.key) : canvas;
  });
  const badge = (item: FeedbackPresentation): Bp9Badge | undefined => {
    if (item.source) return;
    const [change] = item.target.changes;
    for (const { cue, feedback } of plays) {
      if (!feedback.includes(item.event.eventId)) continue;
      if (
        cue.kind === 'stack' &&
        cue.tier === 3 &&
        cue.source === item.target.objectId &&
        item.target.changes.length === 4 &&
        item.target.changes.every((c) => (c.kind === 'BLADE' || c.kind === 'HEART') && c.delta > 0)
      )
        return 'diner';
      if (item.target.changes.length !== 1) continue;
      if (
        cue.kind === 'gather' &&
        change.kind === 'HEART' &&
        change.color === 'YELLOW' &&
        change.delta === 1 &&
        cue.lit.some((m) => m.id === item.target.objectId)
      )
        return 'gather';
      if (cue.source !== item.target.objectId) continue;
      if (
        cue.kind === 'color' &&
        cue.earned &&
        change.kind === 'HEART' &&
        change.color === cue.color
      )
        return 'color';
      if (cue.kind === 'blade' && change.kind === 'BLADE' && change.delta === cue.n) return 'blade';
    }
  };
  return { overlay, badge };
}
