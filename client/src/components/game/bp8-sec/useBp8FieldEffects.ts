import { useLayoutEffect, useRef } from 'react';
import { useGameStore } from '@/store/gameStore';
import { canPresentCardEntrance } from '@/lib/cardEntrancePolicy';
import { EffectImageCache } from '@/lib/effectImageCache';
import { collectBp8Cues, pendingBp8Return, type Bp8Sources } from '@/lib/bp8Sec';
import { consumePublicTransition } from '@/lib/publicTransition';
import type { RinCheer } from './cheer';
import { playBp8Cue, type PublicLift } from './playback';
import { releaseSea } from './sea';
import './bp8.css';

/** Share the ordinary board's visibility, movement ownership and flip clock.
 * No command dispatch, acknowledgment or access to the underlying GameSession. */
export function useBp8FieldEffects(board: HTMLElement | null, enabled: boolean) {
  const rinCheer = useRef<RinCheer | null>(null);
  useLayoutEffect(() => {
    if (!enabled || !board) return;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const cache = new EffectImageCache();
    const initial = useGameStore.getState();
    let cursor =
      initial.playerViewState &&
      initial.playerViewState.match.matchId === initial.publicBattleLog.matchId
        ? consumePublicTransition(null, initial.playerViewState, initial.publicBattleLog).cursor
        : null;
    let known: Bp8Sources = {};
    let active: (() => void)[] = [];
    let hold: { seq: number; release: () => void } | undefined;
    let reveal: PublicLift | undefined;
    const setLift = (visible?: PublicLift) => {
      reveal = visible;
    };
    function stop() {
      hold?.release();
      for (const finish of active) finish();
      active = [];
      reveal = undefined;
    }
    function reset() {
      stop();
      known = {};
      if (board) delete board.dataset.bp8Cheer;
      cache.clear();
    }
    const interrupt = () => {
      if (document.hidden) stop();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stop();
    };
    const unsubscribe = useGameStore.subscribe((state, previous) => {
      const { playerViewState: view, publicBattleLog: log } = state;
      if (view === previous.playerViewState && log === previous.publicBattleLog) return;
      if (
        !view ||
        log.matchId !== view.match.matchId ||
        !canPresentCardEntrance(state.getBattleSurfaceCapabilities())
      ) {
        cursor = null;
        reset();
        return;
      }
      const before = cursor?.view;
      const update = consumePublicTransition(cursor, view, log);
      cursor = update.cursor;
      if (update.reset || !before || view.match.endInfo) {
        reset();
        return;
      }
      if (update.waiting) {
        if (hold) {
          // Do not keep a sleeve hidden across another public action.
          if (hold.seq !== log.currentPublicSeq) stop();
          return;
        }
        if (!reveal || media.matches || document.hidden) return;
        const card = pendingBp8Return(before, view);
        if (!card || card.id !== reveal.card) return;
        // The visible hand count is already new. Keep the same sleeve reserved
        // briefly while its public event catches up, never infer a hidden card.
        const eventId = `bp8:hold:${log.currentPublicSeq}:${card.id}`;
        const anonymousHandSeat = view.match.viewerSeat !== card.seat ? card.seat : undefined;
        if (anonymousHandSeat) board.dataset.bp8Hand = 'incoming';
        state.addBattleAnimationOcclusions([
          {
            eventId,
            objectId: card.id,
            suppressDefaultMovement: true,
            anonymousHandSeat,
          },
        ]);
        const timer = window.setTimeout(() => {
          cursor = { view, epoch: log.presentationEpoch, publicSeq: log.currentPublicSeq };
          stop();
        }, 220);
        hold = {
          seq: log.currentPublicSeq,
          release: () => {
            window.clearTimeout(timer);
            hold = undefined;
            state.removeBattleAnimationOcclusion(eventId);
            delete board.dataset.bp8Hand;
          },
        };
        return;
      }
      if (!update.events.length) {
        if (hold) stop();
        return;
      }
      const previousReveal = reveal;
      stop();
      const cues = collectBp8Cues(before, view, update.events, known);
      const seat = view.match.activeSeat;
      if (seat && known.gold?.[seat]) board.dataset.bp8Cheer = seat;
      else delete board.dataset.bp8Cheer;
      if (media.matches || document.hidden || view.match.entrance) return;
      for (const cue of cues) {
        const finish = playBp8Cue(board, cue, view, cache, rinCheer, previousReveal, setLift);
        if (finish) active.push(finish);
      }
    });
    media.addEventListener('change', stop);
    window.addEventListener('resize', stop);
    document.addEventListener('visibilitychange', interrupt);
    window.addEventListener('keydown', escape);
    return () => {
      unsubscribe();
      reset();
      releaseSea();
      media.removeEventListener('change', stop);
      window.removeEventListener('resize', stop);
      document.removeEventListener('visibilitychange', interrupt);
      window.removeEventListener('keydown', escape);
    };
  }, [board, enabled]);
  return rinCheer;
}
