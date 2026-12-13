import type { GameAction, GameState } from '../domain/entities/game.js';
import { getSeatForPlayer } from '../online/projector.js';
import type { PublicCardInfo, PublicEventDraft } from '../online/types.js';
import { ZoneType } from '../shared/types/enums.js';
import type { CardEffectSummaryDraft, MovementProjection } from './public-movement-summary.js';

/** 仅用于当前提交内去重。内部实例集合不写入公开事件或玩家视图。 */
export interface InspectionProjection {
  readonly summary: CardEffectSummaryDraft;
  readonly moves: PublicEventDraft[];
  readonly coveredCardIds: readonly string[];
}

function ids(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string' && !!id)
    : [];
}

/** 从检视和移动的实际结果生成公开明细。牌堆刷新时，不能从前后区域直接推断检视来源。 */
export function projectInspection(
  action: GameAction,
  previous: GameState,
  { state, source, visibleCard, revealedCard }: MovementProjection
): InspectionProjection | null {
  const { abilityId, sourceCardId, publicEffectSummary } = action.payload;
  if (!publicEffectSummary || typeof publicEffectSummary !== 'object') return null;
  const data = publicEffectSummary as Record<string, unknown>;
  const {
    effectKind,
    summaryStatus,
    summaryId,
    sourceActionLabel,
    requestedInspectCount,
    actualInspectedCount,
  } = data;
  if (
    effectKind !== 'DISCARD_LOOK_TOP_SELECT_TO_HAND' ||
    typeof summaryId !== 'string' ||
    !summaryId.trim() ||
    (summaryStatus !== 'STARTED' && summaryStatus !== 'COMPLETED') ||
    typeof requestedInspectCount !== 'number' ||
    !Number.isSafeInteger(requestedInspectCount) ||
    typeof actualInspectedCount !== 'number' ||
    !Number.isSafeInteger(actualInspectedCount) ||
    actualInspectedCount < 0 ||
    actualInspectedCount > requestedInspectCount ||
    typeof abilityId !== 'string' ||
    typeof sourceCardId !== 'string' ||
    !action.playerId
  )
    return null;
  const seat = getSeatForPlayer(state, action.playerId);
  if (!seat) return null;
  const starting = summaryStatus === 'STARTED';
  const sourceCard =
    data.sourceWasInWaitingRoom === true ? revealedCard(sourceCardId) : visibleCard(sourceCardId);
  const inspected = starting ? ids(action.payload.inspectedCardIds) : [];
  const selected = starting ? [] : ids(data.selectedCardIds);
  const remaining = starting ? [] : ids(data.waitingRoomCardIds);
  // 回手时只接受上一帧已经公开的检视牌。不能因为同一提交稍后又使用该卡就反推选牌。
  const revealed =
    previous.inspectionContext?.selectionSummaryId === summaryId
      ? previous.inspectionZone.revealedCardIds
      : [];
  const selectedCards = selected.filter((id) => revealed.includes(id)).map(revealedCard);
  const hiddenSelectedCardCount = selected.length - selectedCards.length;
  const costs = ids(data.discardedCostCardIds);
  const discardedCostCards = data.hideDiscardedCost
    ? []
    : costs.map(visibleCard).filter((card): card is PublicCardInfo => card !== undefined);
  const hiddenDiscardedCostCardCount = costs.length - discardedCostCards.length;
  const summary: CardEffectSummaryDraft = {
    type: 'CardEffectSummary',
    source,
    actorSeat: seat,
    summaryId,
    summaryStatus,
    effectKind,
    abilityId: sourceCard ? abilityId : effectKind,
    ...(sourceCard ? { sourceCard } : { sourceHidden: true }),
    sourceActionLabel:
      sourceActionLabel === '起动' ||
      sourceActionLabel === '离场' ||
      sourceActionLabel === 'LIVE成功' ||
      sourceActionLabel === 'LIVE开始'
        ? sourceActionLabel
        : '登场',
    ...(data.sourceOrientationCost === 'WAITING' ? { sourceOrientationCost: 'WAITING' } : {}),
    ...(data.activationCostWaived === true ? { activationCostWaived: true } : {}),
    recoveredCards: [],
    noRecoveredCards: false,
    hiddenRecoveredCardCount: 0,
    discardedCostCards,
    hiddenDiscardedCostCardCount,
    inspectSourceZone: ZoneType.MAIN_DECK,
    requestedInspectCount,
    actualInspectedCount,
    selectedCards,
    hiddenSelectedCardCount,
    noSelectedCards: !starting && selected.length === 0,
    waitingRoomCardCount: remaining.length,
  };
  const moves: PublicEventDraft[] = [];
  const move = (from: ZoneType, to: ZoneType, card?: PublicCardInfo, count = 1) => {
    if (!count) return;
    moves.push({
      type: 'CardMovedPublic',
      source,
      actorSeat: seat,
      inspectionSummaryId: summaryId,
      from: { zone: from, ownerSeat: seat },
      to: { zone: to, ownerSeat: seat },
      ...(card ? { card } : { count }),
    });
  };
  if (starting) {
    for (const card of discardedCostCards) move(ZoneType.HAND, ZoneType.WAITING_ROOM, card);
    move(ZoneType.HAND, ZoneType.WAITING_ROOM, undefined, hiddenDiscardedCostCardCount);
    move(ZoneType.MAIN_DECK, ZoneType.INSPECTION_ZONE, undefined, inspected.length);
  } else {
    for (const card of selectedCards) move(ZoneType.INSPECTION_ZONE, ZoneType.HAND, card);
    move(ZoneType.INSPECTION_ZONE, ZoneType.HAND, undefined, hiddenSelectedCardCount);
    for (const id of remaining)
      move(ZoneType.INSPECTION_ZONE, ZoneType.WAITING_ROOM, visibleCard(id));
  }
  return {
    summary,
    moves,
    coveredCardIds: starting ? [...costs, ...inspected] : [...selected, ...remaining],
  };
}
