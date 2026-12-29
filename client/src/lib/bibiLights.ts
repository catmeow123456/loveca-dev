import type { EffectFeedbackPublicEvent, PlayerViewState, Seat } from '@game/online';
import { HeartColor, OrientationState } from '../../../src/shared/types/enums';

export type BibiLight = {
  source: string;
  seat: Seat;
  opponents: readonly string[];
  song?: string;
};

const slots = ['LEFT', 'CENTER', 'RIGHT'] as const;
export function currentBibiLight(cue: BibiLight, view: PlayerViewState) {
  const { seat, source, song, opponents } = cue;
  const other = seat === 'FIRST' ? 'SECOND' : 'FIRST';
  const member = (owner: Seat, id: string) =>
    view.objects[id]?.surface === 'FRONT' &&
    slots.some((slot) => view.table.zones[`${owner}_MEMBER_${slot}`]?.slotMap?.[slot] === id);
  return (
    !view.match.entrance &&
    !view.match.endInfo &&
    member(seat, source) &&
    (!song ||
      (view.objects[song]?.surface === 'FRONT' &&
        view.table.zones[`${seat}_SUCCESS_ZONE`]?.objectIds?.includes(song))) &&
    opponents.length > 0 &&
    opponents.every(
      (id) =>
        member(other, id) &&
        view.objects[id].orientation === (song ? OrientationState.ACTIVE : OrientationState.WAITING)
    )
  );
}

/** A purple gain alone says nothing about a replacement. A genuine wait
 * has no target stat change, while a replaced wait shares its gain's event. */
export function bibiLight(event: EffectFeedbackPublicEvent, view: PlayerViewState) {
  const { actorSeat: seat, sourceObjectId: source, fieldAction: result } = event;
  if (
    !source ||
    !seat ||
    event.mode !== 'APPLIED' ||
    !result ||
    event.matchId !== view.match.matchId
  )
    return;
  let cue: BibiLight;
  if (result.kind === 'WAIT_OPPONENT') {
    cue = { seat, source, opponents: [result.objectId] };
  } else if (
    result.kind === 'WINTER_RETURN' &&
    event.targets.some(
      (target) =>
        target.objectId === source &&
        target.changes.some(
          (v) => v.kind === 'HEART' && v.color === HeartColor.PURPLE && v.delta === 2
        )
    )
  ) {
    cue = { seat, source, song: result.liveObjectId, opponents: result.objectIds };
  } else return;
  return currentBibiLight(cue, view) ? cue : undefined;
}
