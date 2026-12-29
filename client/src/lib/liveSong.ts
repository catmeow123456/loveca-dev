import type { PlayerViewState, Seat } from '@game/online/types';
import { liveSongBases, type LiveSongWindow } from '@game/shared/live-song';
import { cardCodeMatchesBase } from '@game/shared/utils/card-code';
import { ZoneType } from '@game/shared/types/enums';

/** The waterline accompanies a public flip only. It does not predict the
 * later three-card assignment or change the source of the cheer. */
export function hasAquarium(view: PlayerViewState | null, seat: Seat | null) {
  return !!view && !!seat && showsPublicSong(view, 'aquarium', seat);
}

export function showsPublicSong(
  view: PlayerViewState,
  kind: keyof typeof liveSongBases,
  seat?: Seat
) {
  return Object.values(view.table.zones).some(
    (zone) =>
      zone.zone === ZoneType.LIVE_ZONE &&
      (!seat || zone.ownerSeat === seat) &&
      zone.objectIds?.some((id) => {
        const o = view.objects[id];
        return (
          o?.surface === 'FRONT' &&
          !o.abilitiesSuppressed &&
          o.frontInfo &&
          cardCodeMatchesBase(o.frontInfo.cardCode, liveSongBases[kind])
        );
      })
  );
}

export interface LiveSongPresentation extends LiveSongWindow {
  readonly source: string;
  readonly seat: Seat;
  readonly opponent: boolean;
  readonly subjects: readonly (string | null)[];
  readonly focusSeat: Seat;
  readonly faces: readonly (string | null)[];
}

/** Freeze only the projection attached to this window. Never reconstruct targets
 * from a later log entry, a score total or the contents of either deck. */
export function getLiveSongPresentation(view: PlayerViewState): LiveSongPresentation | null {
  const wait = view.match.entrance;
  const cue = wait?.liveSong;
  const source = wait?.objectIds[0];
  if (!cue || !source) return null;
  const card = view.objects[source];
  const zones = Object.values(view.table.zones);
  const { result, subjectObjectIds: subjects } = cue;
  const base = liveSongBases[result.kind];
  if (
    !base ||
    card?.surface !== 'FRONT' ||
    !card.frontInfo ||
    !cardCodeMatchesBase(card.frontInfo.cardCode, base) ||
    !zones.some((z) => z.zone === ZoneType.LIVE_ZONE && z.objectIds?.includes(source))
  )
    return null;
  const seat = card.controllerSeat;
  let focusSeat = seat;
  if (
    result.kind === 'sunny' ||
    result.kind === 'polarity' ||
    result.kind === 'attraction' ||
    result.kind === 'spotlight'
  ) {
    if (
      !subjects[0] ||
      (result.kind === 'polarity' && !subjects[1]) ||
      !subjects.every(
        (id) =>
          id &&
          view.objects[id]?.surface === 'FRONT' &&
          zones.some(
            (z) =>
              z.zone === ZoneType.MEMBER_SLOT && z.slotMap && Object.values(z.slotMap).includes(id)
          )
      )
    )
      return null;
    if (
      result.kind === 'sunny' &&
      (subjects.length !== result.blades + 1 ||
        subjects.length < 2 ||
        subjects.length > 4 ||
        new Set(subjects).size !== subjects.length ||
        !subjects.every(
          (id, i) =>
            id &&
            view.objects[id].frontInfo &&
            zones.some(
              (z) =>
                z.zone === ZoneType.MEMBER_SLOT &&
                (z.ownerSeat === seat) === (i === 0) &&
                Object.values(z.slotMap ?? {}).includes(id)
            )
        ))
    )
      return null;
    focusSeat = view.objects[subjects[0]].controllerSeat;
  }
  const faces =
    result.kind === 'aquarium'
      ? subjects.map((id) => {
          if (!id) return null;
          const obj = view.objects[id];
          return obj &&
            obj.surface === 'FRONT' &&
            obj.publiclyRevealed &&
            zones.some((z) => z.zone === ZoneType.RESOLUTION_ZONE && z.objectIds?.includes(id))
            ? (obj.frontInfo?.cardCode ?? null)
            : null;
        })
      : result.kind === 'sunny' || result.kind === 'spotlight' || result.kind === 'polarity'
        ? subjects.map((id) => (id ? (view.objects[id]?.frontInfo?.cardCode ?? null) : null))
        : [];
  return {
    source,
    seat,
    opponent: seat !== view.match.viewerSeat,
    subjects,
    focusSeat,
    faces,
    result,
    reprise: cue.reprise,
  };
}
