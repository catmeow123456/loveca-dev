import { ZoneType } from '../shared/types/enums.js';
import {
  describeEnergyPlacement,
  isEnergyPlacementMove,
  type EnergyPlacementMove,
} from './energy-placement.js';
import type { CardMovedPublicEvent, PublicCardInfo, PublicEvent, Seat } from './types.js';

type DeckReturnMove = CardMovedPublicEvent & {
  readonly card: PublicCardInfo;
  readonly deckReturn: NonNullable<CardMovedPublicEvent['deckReturn']>;
  readonly movementBatchId: string;
  readonly to: { readonly zone: ZoneType.MAIN_DECK; readonly ownerSeat: Seat };
};
export type EffectMove = EnergyPlacementMove | DeckReturnMove;

function isDeckReturnMove(event: PublicEvent): event is DeckReturnMove {
  return (
    event.type === 'CardMovedPublic' &&
    !!event.deckReturn &&
    !!event.card &&
    !!event.movementBatchId?.trim() &&
    event.from?.zone === ZoneType.WAITING_ROOM &&
    event.to?.zone === ZoneType.MAIN_DECK &&
    !!event.to.ownerSeat &&
    event.from.ownerSeat === event.to.ownerSeat
  );
}

export function isEffectMove(event: PublicEvent): event is EffectMove {
  return isEnergyPlacementMove(event) || isDeckReturnMove(event);
}

export function effectMoveSource(move: EffectMove) {
  return isDeckReturnMove(move) ? move.deckReturn : move.energyPlacement;
}

/** 同批能量可分给双方。回库只合并同一玩家的同一笔入库，计数以收到的明细为准。 */
export function groupEffectMoves(events: readonly PublicEvent[]): EffectMove[][] {
  const groups = new Map<string, EffectMove[]>();
  for (const event of events) {
    if (!isEffectMove(event)) continue;
    const { sourceCard, controllerSeat, sourceActionLabel } = effectMoveSource(event);
    const key = JSON.stringify([
      event.matchId,
      event.movementBatchId,
      sourceCard.publicObjectId,
      controllerSeat,
      sourceActionLabel,
      isDeckReturnMove(event)
        ? [event.to.ownerSeat, event.deckReturn.role, event.deckReturn.destination]
        : event.energyPlacement.orientation,
    ]);
    const group = groups.get(key) ?? [];
    group.push(event);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function describeEffectMoves(
  moves: readonly EffectMove[],
  seatLabel: (seat: Seat) => string = (seat) => (seat === 'FIRST' ? '先攻' : '后攻')
) {
  const first = moves[0]!;
  const { sourceCard, controllerSeat, sourceActionLabel } = effectMoveSource(first);
  if (!isDeckReturnMove(first)) {
    return {
      sourceCard,
      controllerSeat,
      label: `${sourceActionLabel}效果`,
      detail: describeEnergyPlacement(moves.filter(isEnergyPlacementMove), seatLabel),
    };
  }
  const { role, destination } = first.deckReturn;
  const owner = first.to.ownerSeat;
  const label = {
    SPECIAL_PLAY: '特殊登场',
    COST: sourceActionLabel === '起动' ? '起动费用' : `${sourceActionLabel}效果的费用`,
    EFFECT: `${sourceActionLabel}效果`,
  }[role];
  const other = owner !== controllerSeat;
  const target = other ? '其主卡组' : '主卡组';
  const end = {
    TOP: `放到${target}顶`,
    BOTTOM: `放到${target}底`,
    SHUFFLED_BOTTOM: `混洗后放到${target}底`,
    POSITION: `放到${target}的指定位置`,
  }[destination];
  return {
    sourceCard,
    controllerSeat,
    label,
    detail: `将${other ? seatLabel(owner) : ''}休息室的 ${moves.length} 张卡${end}`,
  };
}
