import type { PlayerViewState } from '@game/online';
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
  const id =
    cue.izumiReplay?.targetObjectId ??
    cue.miraiReturn?.sourceObjectId ??
    cue.solitudeRain?.targetObjectId ??
    cue.rinaLiveSwap?.hostObjectId ??
    cue.shizukuRole?.hostObjectId;
  const target = id ? view.objects[id] : undefined;
  return target?.surface === 'FRONT' && target.ownerSeat !== view.match.viewerSeat;
}
