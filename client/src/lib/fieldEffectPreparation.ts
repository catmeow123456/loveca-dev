import type { PlayerViewState } from '@game/online/types';
import { ZoneType } from '@game/shared/types/enums';
import { bp8FieldPrints } from './bp8Sec';
import { bp9FieldPrints } from './bp9Sec';
import { izumiBp9Sec } from '@game/shared/card-entrance';
import { himeBp9Sec } from './hasuDiner';

/** Resource hints only. Do not turn any hint into a cue or follow a hidden zone. */
export function fieldEffectPreparation(
  view: PlayerViewState,
  family: 'bp8' | 'bp9',
  smart: boolean
) {
  if (view.match.endInfo) return null;
  const face = (id: string) => {
    const object = view.objects[id];
    return object?.surface === 'FRONT' && object.frontInfo ? [object.frontInfo.cardCode] : [];
  };
  const zones = Object.values(view.table.zones);
  const stage = zones
    .filter((z) => z.zone === ZoneType.MEMBER_SLOT)
    .flatMap((z) => Object.values(z.slotMap ?? {}).flatMap((id) => (id ? face(id) : [])));
  const revealed = (view.activeEffect?.revealedObjectIds ?? []).flatMap(face);
  if (family === 'bp9') {
    const source = view.activeEffect?.sourceObjectId;
    const hime =
      source &&
      face(source)[0] === himeBp9Sec &&
      zones.some((z) => z.zone === ZoneType.WAITING_ROOM && z.objectIds?.includes(source));
    if (!hime && !stage.some((code) => bp9FieldPrints.includes(code))) return null;
    return {
      sea: false,
      diner: smart && stage.includes(izumiBp9Sec),
      prints: smart
        ? [...new Set([...revealed, ...stage, ...(hime ? [himeBp9Sec] : [])])]
        : revealed,
    };
  }
  const own = zones.find((z) => z.zone === ZoneType.HAND && z.ownerSeat === view.match.viewerSeat);
  const sea =
    stage.includes(bp8FieldPrints.karin) ||
    !!own?.objectIds?.some(
      (id) =>
        view.objects[id]?.ownerSeat === view.match.viewerSeat &&
        face(id)[0] === bp8FieldPrints.karin
    );
  if (!sea && !stage.includes(bp8FieldPrints.rin)) return null;
  return { sea, prints: revealed };
}
