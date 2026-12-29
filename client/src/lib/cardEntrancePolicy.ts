import type { PlayerViewState, ViewMemberModifierDelta } from '@game/online';
import { HeartColor } from '@game/shared/types/enums';
import { izumiBp9Sec } from '@game/shared/card-entrance';
import type { BattleSurfaceCapabilities } from '../store/battleSurfaceCapabilities';

export function canPresentCardEntrance(
  capabilities: Pick<BattleSurfaceCapabilities, 'surface' | 'isReadOnly'>
) {
  return (
    !capabilities.isReadOnly &&
    ['LOCAL_DEBUG', 'REMOTE_DEBUG', 'SOLITAIRE', 'ONLINE'].includes(capabilities.surface)
  );
}

/** Keep an already open mobile drawer still while an effect follows its public cards.
 * Otherwise the player measures the outgoing drawer for one frame, then loses it. */
export function tracksOpponentCards(view: PlayerViewState | null): boolean {
  const cue = view?.match.entrance;
  if (!view || !cue) return false;
  if (cue.liveSong) {
    const ids =
      cue.liveSong.result.kind === 'spotlight' || cue.liveSong.result.kind === 'sunny'
        ? cue.liveSong.subjectObjectIds
        : cue.objectIds;
    return ids.some((key) => {
      const obj = key && view.objects[key];
      return obj && obj.surface === 'FRONT' && obj.controllerSeat !== view.match.viewerSeat;
    });
  }
  const id =
    cue.izumiReplay?.targetObjectId ??
    cue.miraiReturn?.sourceObjectId ??
    cue.solitudeRain?.targetObjectId ??
    cue.rinaLiveSwap?.hostObjectId ??
    cue.shizukuRole?.hostObjectId ??
    cue.objectIds?.find((key) => {
      const card = view.objects[key];
      return (
        card?.surface === 'FRONT' &&
        card.frontInfo?.cardCode === izumiBp9Sec &&
        card.ownerSeat !== view.match.viewerSeat
      );
    });
  const target = id ? view.objects[id] : undefined;
  return target?.surface === 'FRONT' && target.ownerSeat !== view.match.viewerSeat;
}

/** Withhold only the row currently explained by this viewer's entrance cue.
 * Skipping locally restores the total even while the other seat is watching. */
export function visibleMemberModifiers(
  delta: ViewMemberModifierDelta | undefined,
  id: string | undefined,
  match: Pick<PlayerViewState['match'], 'entrance' | 'viewerSeat'> | null
): ViewMemberModifierDelta | undefined {
  const cue = match?.entrance;
  if (!delta || !id || !match || !cue?.waitingSeats.includes(match.viewerSeat)) return delta;
  if (
    cue.liveSong?.result.kind === 'sunny' &&
    cue.liveSong.subjectObjectIds[0] === id &&
    delta.bladeDelta !== undefined
  )
    return { ...delta, bladeDelta: delta.bladeDelta - cue.liveSong.result.blades };
  if (cue.miraiReturn?.targetMemberObjectIds.includes(id)) return { ...delta, bladeDelta: 0 };
  if (
    cue.liveSong?.result.kind === 'polarity' &&
    cue.liveSong.subjectObjectIds.includes(id) &&
    delta.heartDeltas
  ) {
    const index = delta.heartDeltas.findIndex((h) => h.color === HeartColor.PINK && h.count > 0);
    if (index >= 0)
      return {
        ...delta,
        heartDeltas: delta.heartDeltas.flatMap((h, i) =>
          i !== index ? [h] : h.count === 1 ? [] : [{ ...h, count: h.count - 1 }]
        ),
      };
  }
  const rain = cue.solitudeRain;
  if (
    cue.shizukuRole?.hostObjectId === id ||
    (rain?.targetObjectId === id && rain.convertedHeartCount > 0)
  )
    return { ...delta, heartDeltas: [] };
  return delta;
}
