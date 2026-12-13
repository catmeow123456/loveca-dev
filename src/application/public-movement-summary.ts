import type { GameAction, GameState } from '../domain/entities/game.js';
import { getSeatForPlayer } from '../online/projector.js';
import type {
  CardEffectSummarySourceActionLabel,
  PublicCardInfo,
  PublicDrawSummary,
  PublicEventDraft,
  PublicEventSource,
  Seat,
} from '../online/types.js';
import { OrientationState, TriggerCondition, ZoneType } from '../shared/types/enums.js';
import { CardAbilityCategory } from './card-effects/ability-definition-types.js';
import { findCardAbilityDefinitionById } from './card-effects/definitions/lookup.js';
import { isPublicRevealDwellEffect } from './card-effects/runtime/public-reveal-dwell.js';

export type CardEffectSummaryDraft = Extract<PublicEventDraft, { type: 'CardEffectSummary' }>;

function discardMovementBatchId(gameId: string, firstSeq: number, owner: Seat) {
  return `${gameId}:movement-batch:${firstSeq}:${owner}`;
}

/** 显式移动和按区域差异得到的移动共用关联规则。推进展示的玩家可能并非效果控制者。 */
export function attachPublicMovementBatch(
  event: PublicEventDraft,
  summaries: readonly CardEffectSummaryDraft[],
  gameId: string,
  firstSeq: number
): PublicEventDraft {
  if (event.type !== 'CardMovedPublic' && event.type !== 'CardRevealedAndMoved') return event;
  const { from, to, card } = event;
  if (!to?.ownerSeat) return event;
  if (from?.zone === ZoneType.HAND && to.zone === ZoneType.WAITING_ROOM) {
    return { ...event, movementBatchId: discardMovementBatchId(gameId, firstSeq, to.ownerSeat) };
  }
  if (!card) return event;
  const mill = from?.zone === ZoneType.MAIN_DECK && to.zone === ZoneType.WAITING_ROOM;
  const recovery =
    from?.zone === ZoneType.WAITING_ROOM &&
    to.zone === ZoneType.HAND &&
    from.ownerSeat === to.ownerSeat;
  if (!mill && !recovery) return event;
  const batch = summaries.find((summary) => {
    if (!summary.movementBatchId || summary.actorSeat !== to.ownerSeat) return false;
    const cards = mill ? summary.milledCards : summary.recoveredCards;
    return cards?.some((item) => item.publicObjectId === card.publicObjectId);
  });
  return batch ? { ...event, movementBatchId: batch.movementBatchId } : event;
}

function sourceLabel(
  abilityId: string,
  triggerOrientation: unknown
): CardEffectSummarySourceActionLabel {
  const def = findCardAbilityDefinitionById(abilityId);
  if (def?.category === CardAbilityCategory.ACTIVATED) return '起动';
  switch (def?.triggerCondition) {
    case TriggerCondition.ON_ENTER_STAGE:
      return '登场';
    case TriggerCondition.ON_LEAVE_STAGE:
      return '离场';
    case TriggerCondition.ON_LIVE_START:
      return 'LIVE开始';
    case TriggerCondition.ON_LIVE_SUCCESS:
      return 'LIVE成功';
    case TriggerCondition.ON_MEMBER_STATE_CHANGED:
      return triggerOrientation === OrientationState.WAITING ? '转为待机' : '自动';
    case TriggerCondition.ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK:
      return def.waitingRoomToMainDeckCause === 'REFRESH' ? '卡组刷新' : '自动';
    default:
      return '自动';
  }
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isCardIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === 'string' && id.length > 0);
}

function isVisible(card: PublicCardInfo | undefined): card is PublicCardInfo {
  return card !== undefined;
}

function readEnergyCost(value: unknown): PublicDrawSummary['energyCost'] {
  if (!value || typeof value !== 'object' || !('kind' in value) || !('count' in value))
    return undefined;
  const { kind, count } = value;
  if ((kind !== 'TAP_ACTIVE_ENERGY' && kind !== 'RETURN_ENERGY') || !isCount(count) || count === 0)
    return undefined;
  return { kind, count };
}

interface Projection {
  readonly state: GameState;
  readonly source: PublicEventSource;
  readonly firstSeq: number;
  readonly summaryIndex: number;
  readonly visibleCard: (id: string) => PublicCardInfo | undefined;
  readonly revealedCard: (id: string) => PublicCardInfo;
}

/** 只投影明确标记的结算结果。动作中有完整的抽牌和候选列表，不能整体复制到公开事件。 */
export function projectMovementSummary(
  action: GameAction,
  projection: Projection
): CardEffectSummaryDraft | null {
  const { abilityId, sourceCardId, publicEffectSummary } = action.payload;
  if (!publicEffectSummary || typeof publicEffectSummary !== 'object') return null;
  const summary = publicEffectSummary as Record<string, unknown>;
  const { effectKind, summaryStatus } = summary;
  if (
    effectKind !== 'DIRECT_MILL_TOP' &&
    effectKind !== 'RECOVER_FROM_WAITING_ROOM' &&
    effectKind !== 'DRAW' &&
    effectKind !== 'DRAW_THEN_DISCARD'
  )
    return null;
  if (summaryStatus !== 'STARTED' && summaryStatus !== 'COMPLETED') return null;
  const { state, firstSeq, visibleCard } = projection;
  const actorSeat = action.playerId && getSeatForPlayer(state, action.playerId);
  if (!actorSeat || typeof abilityId !== 'string' || typeof sourceCardId !== 'string') return null;

  const sourceCard = visibleCard(sourceCardId);
  const common: CardEffectSummaryDraft = {
    type: 'CardEffectSummary',
    source: projection.source,
    actorSeat,
    // 能力 ID 可能包含印刷编号，不随隐藏来源公开。
    abilityId: sourceCard ? abilityId : effectKind,
    ...(sourceCard ? { sourceCard } : { sourceHidden: true }),
    effectKind,
    summaryStatus,
    sourceActionLabel: sourceLabel(abilityId, summary.triggerOrientation),
    ...(summary.sourceOrientationCost === 'WAITING' ? { sourceOrientationCost: 'WAITING' } : {}),
    recoveredCards: [],
    hiddenRecoveredCardCount: 0,
    noRecoveredCards: false,
  };

  if (effectKind === 'DIRECT_MILL_TOP') {
    const { milledCardIds, refreshCount, pendingAbilityId } = action.payload;
    const { requestedMillCount } = summary;
    if (
      summaryStatus !== 'COMPLETED' ||
      !isCardIds(milledCardIds) ||
      !isCount(refreshCount) ||
      !isCount(requestedMillCount) ||
      requestedMillCount === 0 ||
      milledCardIds.length > requestedMillCount
    )
      return null;
    const active = state.activeEffect;
    // 跨刷新时，同一实例可能重复移动或已洗回隐藏牌堆，只补充本次双方确实看过的牌。
    const revealed =
      isPublicRevealDwellEffect(active) &&
      active.id === pendingAbilityId &&
      active.abilityId === abilityId &&
      active.sourceCardId === sourceCardId
        ? new Set(active.revealedCardIds)
        : new Set<string>();
    return {
      ...common,
      movementBatchId: `${state.gameId}:mill:${firstSeq}:${projection.summaryIndex}`,
      requestedMillCount,
      waitingRoomCardCount: milledCardIds.length,
      refreshCount,
      milledCards: [...new Set(milledCardIds)]
        .map((id) => (revealed.has(id) ? projection.revealedCard(id) : visibleCard(id)))
        .filter(isVisible),
    };
  }

  const { summaryId } = summary;
  if (effectKind === 'RECOVER_FROM_WAITING_ROOM') {
    const { recoveryOutcome } = summary;
    const id = typeof summaryId === 'string' && summaryId.trim() ? summaryId : undefined;
    if (summaryStatus === 'STARTED') return id ? { ...common, summaryId: id } : null;
    if (
      recoveryOutcome === 'NO_TARGET' ||
      recoveryOutcome === 'DECLINED' ||
      recoveryOutcome === 'TARGET_INVALID'
    ) {
      // 展示后失效的动作仍含 selectedCardIds，不能将其投影为回收结果。
      return {
        ...common,
        ...(id ? { summaryId: id } : {}),
        recoveryOutcome,
        noRecoveredCards: true,
      };
    }
    const moved = action.payload.selectedCardIds;
    if (recoveryOutcome !== 'RECOVERED' || !id || !isCardIds(moved) || !moved.length) return null;
    const recoveredCards = moved.map(visibleCard).filter(isVisible);
    return {
      ...common,
      summaryId: id,
      recoveryOutcome,
      recoveredCards,
      hiddenRecoveredCardCount: moved.length - recoveredCards.length,
      movementBatchId: `${state.gameId}:recover:${firstSeq}:${projection.summaryIndex}`,
    };
  }

  const { requestedDrawCount, requestedDiscardCount } = summary;
  const { drawnCardIds, discardedCardIds } = action.payload;
  if (
    !isCount(requestedDrawCount) ||
    !isCardIds(drawnCardIds) ||
    drawnCardIds.length > requestedDrawCount
  )
    return null;
  const energyCost = readEnergyCost(summary.energyCost);
  const draw = {
    requestedCount: requestedDrawCount,
    actualCount: drawnCardIds.length,
    ...(energyCost ? { energyCost } : {}),
  };
  if (effectKind === 'DRAW') return summaryStatus === 'COMPLETED' ? { ...common, draw } : null;

  const discarded = summaryStatus === 'STARTED' ? [] : discardedCardIds;
  if (
    typeof summaryId !== 'string' ||
    !summaryId.trim() ||
    !isCount(requestedDiscardCount) ||
    !isCardIds(discarded) ||
    discarded.length > requestedDiscardCount
  )
    return null;
  return {
    ...common,
    summaryId,
    ...(discarded.length
      ? { movementBatchId: discardMovementBatchId(state.gameId, firstSeq, actorSeat) }
      : {}),
    draw: {
      ...draw,
      discard: {
        requestedCount: requestedDiscardCount,
        actualCount: discarded.length,
        cards: discarded.map(visibleCard).filter(isVisible),
      },
    },
  };
}
