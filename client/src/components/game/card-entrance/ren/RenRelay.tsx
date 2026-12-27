import { useLayoutEffect, useRef } from 'react';
import { SP_PB2_005_ON_ENTER_RELAY_STACK_REPLACED_LIELLA_MEMBER_BELOW_ABILITY_ID as RELAY } from '@game/application/card-effects/ability-ids';
import type { PlayerViewState } from '@game/online/types';
import { getRenRelay } from '@/lib/renRelay';
import { useGameStore } from '@/store/gameStore';
import { measure, paint } from './relayFlight';
import { relayDuration, tuck } from './timeline';
import { scaleCanvas } from './light';

export type RenLanding = {
  before: PlayerViewState;
  host: string;
  epoch: number;
};

/** The original entrance barrier owns all ACKs. This optional tail has no input layer. */
export function RenRelay({
  landing,
  view,
  enabled,
  onDone,
}: {
  landing: RenLanding;
  view: PlayerViewState;
  enabled: boolean;
  onDone: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const epoch = useGameStore((s) => s.publicBattleLog.presentationEpoch);
  const playing = useRef<PlayerViewState | null>(null);
  const { before, host } = landing;
  const waiting =
    view.match.entrance?.id === before.match.entrance?.id ||
    (view.activeEffect?.abilityId === RELAY && view.activeEffect.sourceObjectId === host);
  useLayoutEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    if (
      !enabled ||
      reduce.matches ||
      document.hidden ||
      view.match.endInfo ||
      epoch !== landing.epoch ||
      view.match.matchId !== before.match.matchId ||
      view.match.viewerSeat !== before.match.viewerSeat ||
      view.match.seq < before.match.seq ||
      (playing.current && playing.current !== view)
    ) {
      onDone();
      return;
    }
    if (waiting) return;

    const store = useGameStore.getState();
    const cue = getRenRelay(before, view, host);
    const site = cue && measure(document, cue);
    const layer = canvas.current;
    if (!cue || !site || !layer) {
      onDone();
      return;
    }
    playing.current = view;
    const { zone, image, geometry } = site;
    let frame = 0;
    let held = true;
    const release = () => {
      if (!held) return;
      held = false;
      zone.removeAttribute('data-ren-inbound');
      store.removeBattleAnimationOcclusion(cue.eventId);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      release();
      onDone();
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') stop();
    };
    zone.setAttribute('data-ren-inbound', '');
    store.addBattleAnimationOcclusions([
      { eventId: cue.eventId, objectId: cue.id, suppressDefaultMovement: true },
    ]);
    window.addEventListener('resize', stop);
    window.addEventListener('scroll', stop, true);
    document.addEventListener('visibilitychange', stop);
    window.addEventListener('keydown', keyboard);
    reduce.addEventListener('change', stop);
    const start = performance.now();
    let context: CanvasRenderingContext2D | undefined;
    const draw = (now: number) => {
      const t = Math.max(0, now - start);
      if (t >= relayDuration(cue.grant) || !zone.isConnected || !image.isConnected) return stop();
      if (!image.complete || !image.naturalWidth) {
        // Reuse the actual face rendered by PlayerArea, never request an unprojected card.
        if (t > 80) return stop();
      } else {
        try {
          context ??= scaleCanvas(layer, innerWidth, innerHeight, 1.8, 'card');
          paint(context, t, image, cue, geometry);
          if (t >= tuck - 23) release();
        } catch {
          return stop();
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', stop);
      window.removeEventListener('scroll', stop, true);
      document.removeEventListener('visibilitychange', stop);
      window.removeEventListener('keydown', keyboard);
      reduce.removeEventListener('change', stop);
      release();
    };
  }, [before, host, landing.epoch, view, waiting, enabled, epoch, onDone]);
  if (waiting) return null;
  return <canvas className="ren-relay" ref={canvas} aria-hidden="true" />;
}
