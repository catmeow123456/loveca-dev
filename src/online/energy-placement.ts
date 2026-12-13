import { OrientationState, ZoneType } from '../shared/types/enums.js';
import type { CardMovedPublicEvent, PublicCardInfo, PublicEvent, Seat } from './types.js';

export type EnergyPlacementMove = CardMovedPublicEvent & {
  readonly card: PublicCardInfo;
  readonly energyPlacement: NonNullable<CardMovedPublicEvent['energyPlacement']>;
  readonly movementBatchId: string;
  readonly to: { readonly zone: ZoneType.ENERGY_ZONE; readonly ownerSeat: Seat };
};

export function isEnergyPlacementPath(event: Pick<CardMovedPublicEvent, 'from' | 'to'>): boolean {
  return (
    event.to?.zone === ZoneType.ENERGY_ZONE &&
    !!event.to.ownerSeat &&
    event.from?.ownerSeat === event.to.ownerSeat &&
    (event.from.zone === ZoneType.ENERGY_DECK ||
      (event.from.zone === ZoneType.MEMBER_SLOT && event.from.overlayIndex !== undefined))
  );
}

export function isEnergyPlacementMove(event: PublicEvent): event is EnergyPlacementMove {
  return (
    event.type === 'CardMovedPublic' &&
    !!event.energyPlacement &&
    !!event.card &&
    !!event.movementBatchId?.trim() &&
    isEnergyPlacementPath(event)
  );
}

/** 统计本次实际收到的移牌。断线或分页仅拿到部分记录时，不补猜另一方的数量。 */
export function groupEnergyPlacementMoves(events: readonly PublicEvent[]): EnergyPlacementMove[][] {
  const groups = new Map<string, EnergyPlacementMove[]>();
  for (const event of events) {
    if (!isEnergyPlacementMove(event)) continue;
    const { sourceCard, controllerSeat, orientation, sourceActionLabel } = event.energyPlacement;
    const key = JSON.stringify([
      event.matchId,
      event.movementBatchId,
      sourceCard.publicObjectId,
      controllerSeat,
      orientation,
      sourceActionLabel,
    ]);
    const group = groups.get(key) ?? [];
    group.push(event);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function describeEnergyPlacement(
  moves: readonly EnergyPlacementMove[],
  seatLabel: (seat: Seat) => string = (seat) => (seat === 'FIRST' ? '先攻' : '后攻')
): string {
  const first = moves.filter((move) => move.to.ownerSeat === 'FIRST').length;
  const second = moves.length - first;
  const energy =
    moves[0]!.energyPlacement.orientation === OrientationState.WAITING ? '待机能量' : '活跃能量';
  if (first === second) return `双方各放置 ${first} 张${energy}`;
  return (['FIRST', 'SECOND'] as const)
    .flatMap((seat) => {
      const count = seat === 'FIRST' ? first : second;
      return count ? [`${seatLabel(seat)}放置 ${count} 张${energy}`] : [];
    })
    .join('，');
}
