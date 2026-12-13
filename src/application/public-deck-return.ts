import type { GameAction, GameState } from '../domain/entities/game.js';
import type { WaitingRoomCardsMovedToMainDeckEvent as ReturnEvent } from '../domain/events/game-events.js';
import { createPublicObjectId, getSeatForPlayer } from '../online/projector.js';
import type { PublicCardInfo, PublicEventDraft } from '../online/types.js';
import { TriggerCondition, ZoneType } from '../shared/types/enums.js';
import {
  indexPublicMoves,
  publicSourceActionLabel,
  type PublicMoveDraft,
} from './public-movement-summary.js';

type ReturnInfo = NonNullable<PublicMoveDraft['deckReturn']>;

function sameCards(ids: unknown, actual: readonly string[]): boolean {
  return (
    Array.isArray(ids) && ids.length === actual.length && actual.every((id) => ids.includes(id))
  );
}

/** 同次结算可以既支付费用又产生别的移动。费用必须能指向这笔入库本身。 */
function returnRole(
  event: ReturnEvent,
  actions: readonly GameAction[],
  active: GameState['activeEffect']
): ReturnInfo['role'] | undefined {
  const { cause, eventId, movedCardIds } = event;
  if (cause.kind !== 'CARD_EFFECT') return;
  const related = actions.filter(
    (action) =>
      action.playerId === cause.playerId && action.payload.sourceCardId === cause.sourceCardId
  );
  const procedure = related.filter(
    (a) => a.type === 'SPECIAL_MEMBER_PLAY' && a.payload.waitingRoomToMainDeckEventId === eventId
  );
  if (procedure.length)
    return procedure.length === 1 && sameCards(procedure[0]!.payload.movedCardIds, movedCardIds)
      ? 'SPECIAL_PLAY'
      : undefined;

  // 直接起动的确认窗口可能有实例编号，但动作没有排队编号。仍须核对窗口和实际移牌清单。
  const sameWindow =
    active &&
    active.id === cause.pendingAbilityId &&
    active.abilityId === cause.abilityId &&
    active.sourceCardId === cause.sourceCardId &&
    active.controllerId === cause.playerId;
  const matching = related.filter(
    ({ payload }) =>
      payload.abilityId === cause.abilityId &&
      (payload.pendingAbilityId === cause.pendingAbilityId ||
        (sameWindow &&
          payload.pendingAbilityId === undefined &&
          sameCards(payload.movedCardIds, movedCardIds)))
  );
  if (matching.some((a) => a.payload.publicEffectSummary)) return;
  const costs = matching.filter(
    (a) =>
      a.type === 'PAY_COST' &&
      (a.payload.waitingRoomCardsMovedToMainDeckEventId === eventId ||
        sameCards(a.payload.movedCardIds, movedCardIds))
  );
  if (costs.length) {
    const { waitingRoomCardsMovedToMainDeckEventId: ref, movedCardIds: paid } = costs[0]!.payload;
    return costs.length === 1 &&
      (ref === undefined || ref === eventId) &&
      (paid === undefined || sameCards(paid, movedCardIds))
      ? 'COST'
      : undefined;
  }

  const resolutions = matching.filter(({ type, payload }) => {
    if (type !== 'RESOLVE_ABILITY') return false;
    if (payload.movedCardIds !== undefined) return sameCards(payload.movedCardIds, movedCardIds);
    if (payload.movedCardId !== undefined)
      return movedCardIds.length === 1 && movedCardIds[0] === payload.movedCardId;
    return !!cause.pendingAbilityId;
  });
  return resolutions.length === 1 ? 'EFFECT' : undefined;
}

export function projectDeckReturns(
  previous: GameState,
  next: GameState,
  events: readonly PublicEventDraft[],
  firstSeq: number,
  visibleCard: (id: string) => PublicCardInfo | undefined
): ReadonlyMap<PublicEventDraft, PublicEventDraft> {
  const result = new Map<PublicEventDraft, PublicEventDraft>();
  const moves = indexPublicMoves(
    events,
    (m) => m.from?.zone === ZoneType.WAITING_ROOM && m.to?.zone === ZoneType.MAIN_DECK
  );
  if (!moves.size) return result;
  const returns = next.eventLog
    .slice(previous.eventLog.length)
    .flatMap(({ event }) =>
      event.eventType === TriggerCondition.ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK &&
      'movedCardIds' in event
        ? [event]
        : []
    );
  const seen = new Set<string>();
  for (const event of returns) {
    for (const id of event.movedCardIds) {
      if (seen.has(id)) moves.delete(createPublicObjectId(id));
      seen.add(id);
    }
  }

  const actions = next.actionHistory.slice(previous.actionHistory.length);
  let batch = 0;
  for (const event of returns) {
    const { cause, playerId, controllerId, movedCardIds } = event;
    if (
      cause.kind !== 'CARD_EFFECT' ||
      !cause.abilityId ||
      cause.playerId !== controllerId ||
      !movedCardIds.length
    )
      continue;
    const controllerSeat = getSeatForPlayer(next, controllerId);
    const owner = getSeatForPlayer(next, playerId);
    if (!owner || !controllerSeat) continue;
    const matched = movedCardIds.map((id) => moves.get(createPublicObjectId(id)));
    if (
      !matched.every(
        (move): move is PublicMoveDraft =>
          move?.from?.ownerSeat === owner && move.to?.ownerSeat === owner
      )
    )
      continue;
    const role = returnRole(event, actions, previous.activeEffect);
    const sourceCard = visibleCard(cause.sourceCardId);
    if (!role || !sourceCard) continue;
    const deckReturn: ReturnInfo = {
      sourceCard,
      controllerSeat,
      role,
      sourceActionLabel:
        role === 'SPECIAL_PLAY' ? '登场' : publicSourceActionLabel(cause.abilityId),
      destination: event.destination.kind,
    };
    const movementBatchId = `${next.gameId}:deck-return:${firstSeq}:${batch++}`;
    // 查表只附加元数据。发布仍按原公开事件顺序，绝不按 movedCardIds 的入库顺序发牌。
    for (const move of matched) result.set(move, { ...move, deckReturn, movementBatchId });
  }
  return result;
}
