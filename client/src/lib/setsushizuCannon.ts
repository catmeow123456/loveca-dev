import { N_PR_045_CONTINUOUS_SUCCESS_ZONE_REPLACEMENT_ABILITY_ID as CANNON } from '@game/application/card-effects/ability-ids';
import type { PlayerViewState } from '@game/online/types';
import { getPublicStageMemberTarget } from './cardEntranceLanding';

export const isSetsushizuEffect = (effect: PlayerViewState['activeEffect']) =>
  effect?.abilityId === CANNON;

/** Only the opponent receives the temporary, sorted faces. Shooter sees card backs. */
export function getSetsushizuCannon(view: PlayerViewState, imagePath: (code: string) => string) {
  const wait = view.match.entrance;
  const shot = wait?.setsushizuCannon;
  const effect = view.activeEffect;
  if (
    !wait ||
    !shot ||
    !effect ||
    !isSetsushizuEffect(effect) ||
    shot.energyCount < 1 ||
    effect.sourceObjectId !== shot.sourceObjectId ||
    !wait.waitingSeats.includes(view.match.viewerSeat)
  )
    return;
  const target = getPublicStageMemberTarget(view, shot.sourceObjectId);
  if (!target || !effect.controllerSeat) return;
  const receiver = effect.controllerSeat !== view.match.viewerSeat;
  const revealed = receiver ? effect.revealedObjectIds : undefined;
  if (receiver && revealed?.length !== shot.energyCount) return;
  const faces: string[] = [];
  for (const id of revealed ?? []) {
    const object = view.objects[id];
    if (
      object?.surface !== 'FRONT' ||
      !object.frontInfo ||
      object.ownerSeat !== effect.controllerSeat
    )
      return;
    faces.push(imagePath(object.frontInfo.cardCode));
  }
  return {
    target,
    receiver,
    sourceUrl: imagePath(target.cardCode),
    shizukuUrl: shot.shizukuCode ? imagePath(shot.shizukuCode) : undefined,
    count: shot.energyCount,
    faces,
  };
}
export type SetsushizuSource = NonNullable<ReturnType<typeof getSetsushizuCannon>>;
