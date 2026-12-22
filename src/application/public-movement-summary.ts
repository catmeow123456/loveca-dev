import type { GameAction, GameState } from '../domain/entities/game.js';
import { getSeatForPlayer } from '../online/projector.js';
import type {
  CardEffectSummarySourceActionLabel,
  EnergyActivationBasis,
  PublicEnergyActivation,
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
export type PublicMoveDraft = Extract<PublicEventDraft, { type: 'CardMovedPublic' }>;

/** 只索引实际会发出的明牌移动。同一实例多次匹配时不能据此断定是哪一步。 */
export function indexPublicMoves(
  events: readonly PublicEventDraft[],
  matches: (move: PublicMoveDraft) => boolean
) {
  const moves = new Map<string, PublicMoveDraft | null>();
  for (const event of events) {
    if (event.type !== 'CardMovedPublic' || !event.card || !matches(event)) continue;
    const id = event.card.publicObjectId;
    moves.set(id, moves.has(id) || event.movementBatchId ? null : event);
  }
  return moves;
}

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
  if (
    from?.zone === ZoneType.MEMBER_SLOT &&
    to.zone === ZoneType.WAITING_ROOM &&
    from.ownerSeat === to.ownerSeat
  ) {
    // 仅标记支付费用的来源。成员下方随之离场的卡仍是单独的公开移动。
    const cost = summaries.find(
      (summary) =>
        summary.summaryStatus === 'STARTED' &&
        summary.actorSeat === to.ownerSeat &&
        summary.sourceCost?.kind === 'SEND_SOURCE_MEMBER_TO_WAITING_ROOM' &&
        summary.sourceCard?.publicObjectId === card.publicObjectId
    )?.sourceCost;
    return cost ? { ...event, movementBatchId: cost.movementBatchId } : event;
  }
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

export function publicSourceActionLabel(
  abilityId: string,
  triggerOrientation?: unknown
): CardEffectSummarySourceActionLabel {
  const def = findCardAbilityDefinitionById(abilityId);
  if (def?.category === CardAbilityCategory.ACTIVATED) return '起动';
  switch (def?.triggerCondition) {
    case TriggerCondition.ON_ENTER_STAGE:
      return def.onEnterStageTriggerFilter?.excludeEnteredCardAsSource ? '自动' : '登场';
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

/** 只投影已结算的条件和数量，不复制能量实例、待选列表或内部卡效配置。 */
function projectEnergyActivation(
  input: unknown,
  action: GameAction,
  recoveredCardVisible: boolean
): PublicEnergyActivation | undefined {
  if (!input || typeof input !== 'object' || !('basis' in input) || !('requestedCount' in input))
    return;
  const { conditionMet, activatedEnergyCardIds } = action.payload;
  const { requestedCount } = input;
  if (
    typeof conditionMet !== 'boolean' ||
    !isCount(requestedCount) ||
    !isCardIds(activatedEnergyCardIds) ||
    activatedEnergyCardIds.length > requestedCount ||
    (!conditionMet && requestedCount !== 0) ||
    !input.basis ||
    typeof input.basis !== 'object'
  )
    return;
  const { kind, score, threshold, group, count, matchesGroup } = input.basis as Record<
    string,
    unknown
  >;
  let basis: EnergyActivationBasis;
  if (kind === 'SUCCESS_SCORE' && isCount(score) && isCount(threshold)) {
    basis = { kind, score, threshold };
  } else if (kind === 'SUCCESS_GROUP_COUNT' && typeof group === 'string' && isCount(count)) {
    basis = { kind, group, count };
  } else if (
    kind === 'RECOVERED_LIVE_SCORE' &&
    typeof group === 'string' &&
    typeof matchesGroup === 'boolean' &&
    isCount(threshold) &&
    (score === null || (recoveredCardVisible && isCount(score)))
  ) {
    basis = { kind, group, matchesGroup, score, threshold };
  } else return;
  return { basis, conditionMet, requestedCount, actualCount: activatedEnergyCardIds.length };
}

function readEnergyCost(value: unknown): PublicDrawSummary['energyCost'] {
  if (!value || typeof value !== 'object' || !('kind' in value) || !('count' in value))
    return undefined;
  const { kind, count } = value;
  if ((kind !== 'TAP_ACTIVE_ENERGY' && kind !== 'RETURN_ENERGY') || !isCount(count) || count === 0)
    return undefined;
  return { kind, count };
}

export interface MovementProjection {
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
  projection: MovementProjection
): CardEffectSummaryDraft | null {
  const { abilityId, sourceCardId, publicEffectSummary } = action.payload;
  if (!publicEffectSummary || typeof publicEffectSummary !== 'object') return null;
  const summary = publicEffectSummary as Record<string, unknown>;
  const { effectKind, summaryStatus } = summary;
  if (
    effectKind !== 'DIRECT_MILL_TOP' &&
    effectKind !== 'RECOVER_FROM_WAITING_ROOM' &&
    effectKind !== 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM' &&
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
    sourceActionLabel:
      effectKind === 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM'
        ? '起动'
        : publicSourceActionLabel(abilityId, summary.triggerOrientation),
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
  if (
    effectKind === 'RECOVER_FROM_WAITING_ROOM' ||
    effectKind === 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM'
  ) {
    const { recoveryOutcome } = summary;
    const id = typeof summaryId === 'string' && summaryId.trim() ? summaryId : undefined;
    const cost =
      summary.sourceCost === 'SEND_SOURCE_MEMBER_TO_WAITING_ROOM' && id
        ? ({ kind: summary.sourceCost, movementBatchId: `${id}:cost` } as const)
        : undefined;
    const recovery = {
      ...common,
      ...(id ? { summaryId: id } : {}),
      ...(cost ? { sourceCost: cost } : {}),
    };
    if (summaryStatus === 'STARTED') return id ? recovery : null;
    if (
      recoveryOutcome !== 'RECOVERED' &&
      recoveryOutcome !== 'NO_TARGET' &&
      recoveryOutcome !== 'DECLINED' &&
      recoveryOutcome !== 'TARGET_INVALID'
    )
      return null;
    // 展示后失效的动作也可能含 selectedCardIds。仅投影实际回手的结果。
    const moved = recoveryOutcome === 'RECOVERED' ? summary.recoveredCardIds : [];
    if (!isCardIds(moved) || (recoveryOutcome === 'RECOVERED' && (!id || !moved.length)))
      return null;
    const recoveredCards = moved.map(visibleCard).filter(isVisible);
    const energyActivation = projectEnergyActivation(
      summary.energyActivation,
      action,
      recoveredCards.length > 0
    );
    return {
      ...recovery,
      recoveryOutcome,
      recoveredCards,
      hiddenRecoveredCardCount: moved.length - recoveredCards.length,
      noRecoveredCards: moved.length === 0,
      ...(energyActivation ? { energyActivation } : {}),
      ...(moved.length
        ? { movementBatchId: `${state.gameId}:recover:${firstSeq}:${projection.summaryIndex}` }
        : {}),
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

/** Only a resolved declaration or an actual energy payment can annotate a public command. */
export function projectAbilityDeclaration(
  before: GameState,
  after: GameState,
  playerId: string,
  declarationType: string
) {
  if (declarationType !== 'ACTIVATE_ABILITY' && declarationType !== 'EFFECT_STEP_CONFIRMED')
    return {};
  const payer = before.players.find((player) => player.id === playerId);
  if (!payer) return {};
  let paidEnergyCount = 0;
  for (const action of after.actionHistory.slice(before.actionHistory.length)) {
    if (action.playerId !== playerId) continue;
    const { publicDeclaration, energyCount, abilityId, energyCardIds } = action.payload;
    if (
      action.type === 'RESOLVE_ABILITY' &&
      publicDeclaration === 'SETSUSHIZU_CANNON' &&
      typeof energyCount === 'number'
    ) {
      return { declarationType: publicDeclaration, publicValue: energyCount };
    }
    if (
      action.type !== 'PAY_COST' ||
      typeof abilityId !== 'string' ||
      findCardAbilityDefinitionById(abilityId)?.category !== CardAbilityCategory.ACTIVATED ||
      !Array.isArray(energyCardIds)
    )
      continue;
    paidEnergyCount += new Set(
      energyCardIds.filter(
        (id) => payer.energyZone.cardStates.get(id)?.orientation === OrientationState.ACTIVE
      )
    ).size;
  }
  return paidEnergyCount ? { paidEnergyCount } : {};
}
