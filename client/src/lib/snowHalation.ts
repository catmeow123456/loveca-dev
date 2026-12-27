import type { PlayerViewState, Seat } from '@game/online/types';
import { cardCodeMatchesBase } from '@game/shared/utils/card-code';
import { HeartColor, ZoneType } from '@game/shared/types/enums';
import { PL_BP8_023_LIVE_START_LOW_COST_NO_BLADE_HEART_GAIN_ORANGE_ABILITY_ID } from '@game/application/card-effects/ability-ids';

/** Cosmetic selection only: the authority has already resolved both provenance and effective color. */
export function hasSnowHalationIgnition(grantAbilityId: string | undefined, color: HeartColor) {
  return (
    grantAbilityId === PL_BP8_023_LIVE_START_LOW_COST_NO_BLADE_HEART_GAIN_ORANGE_ABILITY_ID &&
    color === HeartColor.ORANGE
  );
}

export interface SnowHalationAward {
  readonly id: string;
  readonly seat: Seat;
  readonly delta: number;
}

export function getSnowHalationPresentation(view: PlayerViewState): SnowHalationAward[] | null {
  const wait = view.match.entrance;
  const delta = wait?.snowHalationSuccess?.scoreBonus;
  if (!wait?.objectIds.length || !delta || delta <= 0 || !Number.isFinite(delta)) return null;
  const awards = [...new Set(wait.objectIds)].flatMap((id) => {
    const card = view.objects[id];
    return card?.surface === 'FRONT' &&
      card.frontInfo &&
      cardCodeMatchesBase(card.frontInfo.cardCode, 'PL!-bp8-023') &&
      Object.values(view.table.zones).some(
        (zone) => zone.zone === ZoneType.LIVE_ZONE && zone.objectIds?.includes(id)
      )
      ? [{ id, delta, seat: card.controllerSeat }]
      : [];
  });
  return awards.length ? awards : null;
}
