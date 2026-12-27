import type { PlayerViewState, PublicEvent } from '@game/online';

export interface PublicTransitionCursor {
  view: PlayerViewState;
  epoch: number;
  publicSeq: number;
}

/** The log may arrive after a remote snapshot. Never compare a public seq with
 * a room revision, and never replay historical data on reconnect or re-enable. */
export function consumePublicTransition(
  previous: PublicTransitionCursor | null,
  view: PlayerViewState,
  log: {
    presentationEpoch: number;
    currentPublicSeq: number;
    cursorSeq: number;
    events: readonly PublicEvent[];
  }
) {
  const next: PublicTransitionCursor = {
    view,
    epoch: log.presentationEpoch,
    publicSeq: log.currentPublicSeq,
  };
  if (
    !previous ||
    previous.view.match.viewerSeat !== view.match.viewerSeat ||
    previous.view.match.matchId !== view.match.matchId ||
    previous.epoch !== next.epoch ||
    previous.publicSeq > next.publicSeq ||
    previous.view.match.seq > view.match.seq
  ) {
    return { cursor: next, reset: true, waiting: false, events: [] };
  }
  if (next.publicSeq === previous.publicSeq)
    return { cursor: next, reset: false, waiting: false, events: [] };
  if (log.cursorSeq < next.publicSeq)
    return {
      cursor: previous,
      reset: false,
      waiting: true,
      events: [],
    };
  const events = log.events.filter(
    (e) => e.matchId === view.match.matchId && e.seq > previous.publicSeq && e.seq <= next.publicSeq
  );
  return { cursor: next, reset: false, waiting: false, events };
}
