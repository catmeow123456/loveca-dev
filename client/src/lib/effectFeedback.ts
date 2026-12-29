import type {
  EffectFeedbackChange,
  EffectFeedbackPublicEvent,
  EffectFeedbackTarget,
  PublicEvent,
} from '@game/online';

export const EFFECT_FEEDBACK_DURATION_MS = 1250;
export const EFFECT_FEEDBACK_MAX_BATCH = 8;

export interface EffectFeedbackCursor {
  readonly context: string;
  readonly floor: number;
  readonly latest: number;
  readonly seen: readonly { id: string; seq: number }[];
}

/** Public-event sequence only: never pass the remote state revision (view.match.seq).
 * Initial attachment, rollback, seat switch and recovery epochs establish a fresh floor. */
export function consumeEffectFeedback(
  cursor: EffectFeedbackCursor | null,
  input: {
    readonly context: string;
    readonly currentPublicSeq: number;
    readonly events: readonly PublicEvent[];
  }
): { cursor: EffectFeedbackCursor; events: readonly EffectFeedbackPublicEvent[]; reset: boolean } {
  if (!cursor || cursor.context !== input.context || input.currentPublicSeq < cursor.latest) {
    return {
      cursor: {
        context: input.context,
        floor: input.currentPublicSeq,
        latest: input.currentPublicSeq,
        seen: [],
      },
      events: [],
      reset: true,
    };
  }
  const seen = new Map(cursor.seen.map((entry) => [entry.id, entry.seq]));
  const events: EffectFeedbackPublicEvent[] = [];
  for (const event of [...input.events].sort((a, b) => a.seq - b.seq)) {
    if (
      event.type !== 'EffectFeedback' ||
      // A winter receipt belongs to the numeric event. Nico's ordinary beam
      // shares this cursor so reconnects and backfill obey the same floor.
      (event.fieldAction &&
        event.fieldAction.kind !== 'WINTER_RETURN' &&
        event.fieldAction.kind !== 'WAIT_OPPONENT') ||
      event.seq <= cursor.floor ||
      event.seq > input.currentPublicSeq ||
      seen.has(event.eventId)
    )
      continue;
    seen.set(event.eventId, event.seq);
    events.push(event);
  }
  const entries = [...seen].map(([id, seq]) => ({ id, seq })).sort((a, b) => a.seq - b.seq);
  const droppedFloor = entries.length > 256 ? entries[entries.length - 257]!.seq : cursor.floor;
  return {
    cursor: {
      ...cursor,
      floor: Math.max(cursor.floor, droppedFloor),
      latest: input.currentPublicSeq,
      seen: entries.slice(-256),
    },
    events: events.slice(-EFFECT_FEEDBACK_MAX_BATCH),
    reset: false,
  };
}

export function isEffectFeedbackGain(change: EffectFeedbackChange): boolean {
  return (
    (change.kind === 'HEART' || change.kind === 'BLADE' || change.kind === 'COST') &&
    change.delta > 0
  );
}

/** Passive stat gains use the same target light as an explicit grant. */
export function hasEffectFeedbackGlow(
  mode: EffectFeedbackPublicEvent['mode'],
  changes: EffectFeedbackTarget['changes']
): boolean {
  return changes.some(
    (change) =>
      isEffectFeedbackGain(change) ||
      (mode === 'APPLIED' && change.kind !== 'COST' && change.delta !== 0)
  );
}

/** Updating a continuous value must not suggest that its source activated again. */
export function hasEffectFeedbackSourceGlow(
  mode: EffectFeedbackPublicEvent['mode'],
  changes: EffectFeedbackTarget['changes']
): boolean {
  return mode === 'APPLIED' && hasEffectFeedbackGlow(mode, changes);
}
