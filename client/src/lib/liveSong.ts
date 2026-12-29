import type { PlayerViewState, Seat } from '@game/online/types';
import { liveSongBases, type LiveSongWindow } from '@game/shared/live-song';
import { cardCodeMatchesBase } from '@game/shared/utils/card-code';
import { S_BP6_021_ON_CHEER_SEND_NO_BLADE_AQOURS_MEMBER_ADDITIONAL_CHEER_ABILITY_ID as ticketAbility } from '@game/application/card-effects/ability-ids';
import { CardType, ZoneType } from '@game/shared/types/enums';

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

/** Keep only the public selection and its position, never a previous view. */
export function miraiSelection(view: PlayerViewState | null) {
  const effect = view?.activeEffect;
  if (
    !view ||
    effect?.abilityId !== ticketAbility ||
    !effect.publicCardSelectionAutoAdvanceAt ||
    effect.revealedObjectIds?.length !== 1 ||
    !effect.sourceObjectId ||
    !effect.controllerSeat
  )
    return null;
  const id = effect.revealedObjectIds[0],
    source = effect.sourceObjectId,
    seat = effect.controllerSeat;
  const live = view.objects[source],
    selected = view.objects[id];
  if (
    live?.surface !== 'FRONT' ||
    live.abilitiesSuppressed ||
    !live.frontInfo ||
    !cardCodeMatchesBase(live.frontInfo.cardCode, 'PL!S-bp6-021') ||
    !Object.values(view.table.zones).some(
      (z) => z.zone === ZoneType.LIVE_ZONE && z.ownerSeat === seat && z.objectIds?.includes(source)
    ) ||
    selected?.surface !== 'FRONT' ||
    !selected.publiclyRevealed ||
    selected.frontInfo?.cardType !== CardType.MEMBER ||
    selected.ownerSeat !== seat
  )
    return null;
  const from = (view.table.zones.SHARED_RESOLUTION_ZONE?.objectIds ?? []).filter(
    (key) => view.objects[key]?.ownerSeat === seat
  );
  const index = from.indexOf(id);
  if (index < 0) return null;
  const { matchId, viewerSeat, seq } = view.match;
  return {
    matchId,
    viewerSeat,
    seq,
    effectId: effect.id,
    seat,
    from,
    stub: { id, index, code: selected.frontInfo.cardCode },
  };
}

/** Pair the public ticket with the actual fresh flips in this judgment.
 * Keep ordinary flips if the moved member was re-hidden in a refresh.
 * Neither the member cost nor the contents of the deck predict the lights. */
export function miraiTicket(
  before: ReturnType<typeof miraiSelection>,
  after: PlayerViewState | null,
  seat: Seat | null,
  added: readonly { objectId: string }[]
) {
  if (
    !before ||
    !after ||
    before.seat !== seat ||
    before.matchId !== after.match.matchId ||
    before.viewerSeat !== after.match.viewerSeat ||
    before.seq >= after.match.seq ||
    before.effectId === after.activeEffect?.id ||
    !added.length ||
    added.length > 4
  )
    return;
  const { id } = before.stub;
  const to = after.table.zones.SHARED_RESOLUTION_ZONE?.objectIds ?? [];
  if (
    to.includes(id) ||
    after.objects[id]?.surface !== 'FRONT' ||
    !Object.values(after.table.zones).some(
      (z) => z.zone === ZoneType.WAITING_ROOM && z.ownerSeat === seat && z.objectIds?.includes(id)
    ) ||
    !added.every(
      ({ objectId: key }) =>
        !before.from.includes(key) &&
        to.includes(key) &&
        after.objects[key]?.ownerSeat === seat &&
        after.objects[key]?.surface === 'FRONT' &&
        after.objects[key].publiclyRevealed
    )
  )
    return;
  return before.stub;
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
  if (result.kind === 'glass' && (!Number.isInteger(result.lost) || result.lost < 1)) return null;
  if (result.kind === 'door') {
    const waiting = zones.find((z) => z.zone === ZoneType.WAITING_ROOM && z.ownerSeat === seat);
    if (
      result.points < 1 ||
      result.points !== subjects.length ||
      new Set(subjects).size !== subjects.length ||
      !subjects.every(
        (id) =>
          id &&
          waiting?.objectIds?.includes(id) &&
          view.objects[id]?.surface === 'FRONT' &&
          view.objects[id].frontInfo?.cardType === CardType.LIVE
      )
    )
      return null;
  }
  if (
    result.kind === 'aurora' &&
    (subjects.length !== 3 ||
      new Set(subjects).size !== 3 ||
      !subjects.every((id) => id && view.objects[id]?.controllerSeat === seat))
  )
    return null;
  if (
    result.kind === 'aurora' ||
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
      : result.kind === 'door' ||
          result.kind === 'sunny' ||
          result.kind === 'spotlight' ||
          result.kind === 'polarity'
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
