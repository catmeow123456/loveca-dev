import type { AnyCardData } from '@game/domain/entities/card';
import { HEXTECH_RARITY_LABELS } from '@game/domain/hextech/catalog';
import { CardType, GameEndReason, GamePhase, SubPhase, ZoneType } from '@game/shared/types/enums';
import {
  describeBattleLogDeclaration,
  describeHextechDeclaration,
  getBattleLogZoneName,
} from '@game/online/battle-log-declaration';
import { describeBattleLogFlow } from '@game/online/battle-log-flow';
import { describePublicDraw } from '@game/online/draw-summary';
import {
  describeEffectMoves,
  groupEffectMoves,
  isEffectMove,
  type EffectMove,
} from '@game/online/effect-moves';
import { describePublicInspection } from '@game/online/inspection-summary';
import { describeLiveResult } from '@game/online/live-result-summary';
import {
  describePublicRecovery,
  isRecoverySummary,
  recoveredSourceOnly,
} from '@game/online/recovery-summary';
import type {
  CardEffectSummaryKind,
  CardEffectSummarySourceActionLabel,
  PublicCardInfo,
  PublicEvent,
  PublicZoneRef,
  Seat,
} from '@game/online';
import { getCardLocalizedInfo } from './cardLocalization';

export type PublicBattleLogFilter = 'KEY' | 'ALL';

export interface PublicBattleLogCardView {
  readonly publicObjectId: string;
  readonly cardCode: string;
  readonly name: string;
  readonly label: string;
}

export interface PublicBattleLogCardGroupView {
  readonly id: string;
  readonly cardCode: string;
  readonly name: string;
  readonly label: string;
  readonly count: number;
  readonly cards: readonly PublicBattleLogCardView[];
}

export interface PublicBattleLogEffectSummaryView {
  readonly kind: CardEffectSummaryKind;
  readonly summaryStatus: 'STARTED' | 'COMPLETED';
  readonly sourceCard: PublicBattleLogCardView | null;
  readonly sourceActionLabel: CardEffectSummarySourceActionLabel;
  readonly draw: {
    readonly count: number;
    readonly discardedCards: readonly PublicBattleLogCardView[];
    readonly hiddenDiscardedCount: number;
  } | null;
  readonly sourceOrientationCost: 'WAITING' | null;
  readonly sentSourceToWaitingRoom: boolean;
  readonly recoveredSourceOnly: boolean;
  readonly activatedEnergyCount: number;
  readonly recoveredCards: readonly PublicBattleLogCardView[];
  readonly hiddenRecoveredCardCount: number;
  readonly noRecoveredCards: boolean;
  readonly discardedCostCards: readonly PublicBattleLogCardView[];
  readonly hiddenDiscardedCostCardCount: number;
  readonly inspectSourceZone: string | null;
  readonly requestedInspectCount: number | null;
  readonly actualInspectedCount: number | null;
  readonly selectedCards: readonly PublicBattleLogCardView[];
  readonly hiddenSelectedCardCount: number;
  readonly noSelectedCards: boolean;
  readonly waitingRoomCardCount: number | null;
  readonly milledCards: readonly PublicBattleLogCardView[];
  readonly requestedMillCount: number | null;
  readonly refreshCount: number;
}

export interface PublicBattleLogEventView {
  readonly id: string;
  readonly eventIds: readonly string[];
  readonly seq: number;
  readonly endSeq: number;
  readonly seqLabel: string;
  readonly timestamp: number;
  readonly type: PublicEvent['type'] | 'PublicBattleLogGroup';
  readonly keyEvent: boolean;
  readonly title: string;
  readonly detail: string | null;
  readonly actorLabel: string;
  readonly cards: readonly PublicBattleLogCardView[];
  readonly cardGroups: readonly PublicBattleLogCardGroupView[];
  readonly hiddenCardCount: number;
  readonly effectSummary?: PublicBattleLogEffectSummaryView;
}

interface PublicBattleLogFormatterOptions {
  readonly getCardData: (cardCode: string) => AnyCardData | undefined;
  readonly getSeatLabel: (seat: Seat) => string;
  readonly viewerSeat?: Seat | null;
}

export function isKeyPublicBattleLogEvent(event: PublicEvent): boolean {
  if (event.type === 'PhaseStarted') return event.turnStart !== undefined || !!event.matchResult;
  if (event.type === 'PlayerDeclared')
    return (
      !!event.liveScore ||
      event.declarationType === 'SURRENDER' ||
      event.declarationType === 'SETSUSHIZU_CANNON' ||
      (event.paidEnergyCount ?? 0) > 0
    );

  if (event.type === 'CardEffectSummary') {
    return true;
  }

  if (event.type === 'CardMovedPublic') {
    return !isHiddenDeckToInspectionMove(event);
  }

  return (
    event.type === 'CardRevealed' ||
    event.type === 'CardRevealedAndMoved' ||
    event.type === 'CardsInspectedSummary' ||
    event.type === 'DeckRefreshed'
  );
}

export function formatPublicBattleLogEvent(
  event: PublicEvent,
  options: PublicBattleLogFormatterOptions
): PublicBattleLogEventView {
  if (event.type === 'EffectFeedback') return buildSingleEventView(event, options);
  return formatPublicBattleLogEvents([event], { ...options, filter: 'ALL' })[0]!;
}

export function formatPublicBattleLogEvents(
  events: readonly PublicEvent[],
  options: PublicBattleLogFormatterOptions & { readonly filter?: PublicBattleLogFilter }
): readonly PublicBattleLogEventView[] {
  const filter = options.filter ?? 'ALL';
  const sortedEvents = events
    .filter((event) => event.type !== 'EffectFeedback')
    .sort((left, right) => left.seq - right.seq);
  const skippedIndexes = new Set<number>([
    ...findDuplicateRevealMoveIndexes(sortedEvents),
    ...(filter === 'KEY' ? findSupersededStartedSummaryIndexes(sortedEvents) : []),
    ...(filter === 'KEY' ? findCardEffectSummaryMoveIndexes(sortedEvents) : []),
  ]);
  const items: PublicBattleLogEventView[] = [];
  const seatName = (seat: Seat) => formatSeatName(seat, options);
  const songName = (code: string) =>
    getPublicCardName(options.getCardData(code), code) ?? '未收录卡牌';
  const effectMoves = new Map<PublicEvent, EffectMove[]>();
  if (filter === 'KEY') {
    for (const group of groupEffectMoves(sortedEvents)) {
      for (const move of group) effectMoves.set(move, group);
    }
  }

  for (let index = 0; index < sortedEvents.length; index += 1) {
    if (skippedIndexes.has(index)) {
      continue;
    }

    const event = sortedEvents[index]!;
    let view: PublicBattleLogEventView;

    const next = sortedEvents[index + 1];
    if (
      filter === 'KEY' &&
      event.type === 'PlayerDeclared' &&
      event.declarationType === 'SURRENDER' &&
      next?.type === 'PhaseStarted' &&
      next.matchResult?.reason === GameEndReason.OPPONENT_SURRENDER &&
      next.matchId === event.matchId &&
      next.seq === event.seq + 1
    )
      continue;

    const result = describeLiveResult(event, seatName, songName);
    const moves = effectMoves.get(event);
    if (result) {
      const length =
        event.type === 'PhaseStarted' ? milestoneLength(sortedEvents, index, event, filter) : 1;
      const grouped = sortedEvents.slice(index, index + length);
      index += length - 1;
      const path =
        filter === 'ALL' && event.type === 'CardMovedPublic'
          ? formatMovePathDetail(event, options)
          : null;
      view = buildView({
        ...result,
        events: grouped,
        options,
        type: event.type,
        keyEvent: isKeyPublicBattleLogEvent(event),
        detail: path ? `${result.detail}。${path}` : result.detail,
        cards: formatEventCards(grouped, options),
        hiddenCardCount: event.type === 'CardMovedPublic' && !event.card ? (event.count ?? 1) : 0,
      });
    } else if (
      event.type === 'PhaseStarted' ||
      event.type === 'SubPhaseStarted' ||
      event.type === 'WindowStatusChanged'
    ) {
      if (filter === 'KEY') continue;
      const flow = describeBattleLogFlow(sortedEvents, index, seatName);
      const length = flow?.length ?? 1;
      view = buildView({
        events: sortedEvents.slice(index, index + length),
        options,
        type: event.type,
        keyEvent: false,
        title: flow?.title ?? '对局流程更新',
        detail: flow?.detail ?? null,
        actorSeat: flow?.actorSeat,
        cards: [],
        hiddenCardCount: 0,
      });
      index += length - 1;
    } else if (moves) {
      if (moves[0] !== event) continue;
      view = buildEffectMoveView(moves, options, filter);
    } else if (event.type === 'CardsInspectedSummary') {
      const group = buildCardsInspectedGroup(sortedEvents, index, skippedIndexes, options);
      view = group.view;
      for (const consumedIndex of group.consumedIndexes) {
        skippedIndexes.add(consumedIndex);
      }
    } else if (isHiddenDeckToInspectionMove(event)) {
      const group = buildHiddenInspectionMoveGroup(sortedEvents, index, skippedIndexes, options);
      view = group.view;
      for (const consumedIndex of group.consumedIndexes) {
        skippedIndexes.add(consumedIndex);
      }
    } else if (isInspectionResultMove(event)) {
      const group = buildInspectionResultGroup(sortedEvents, index, skippedIndexes, options);
      view = group.view;
      for (const consumedIndex of group.consumedIndexes) {
        skippedIndexes.add(consumedIndex);
      }
    } else if (isCardMoveLikeEvent(event)) {
      const group = buildAdjacentMoveGroup(sortedEvents, index, skippedIndexes, options);
      view = group.view;
      for (const consumedIndex of group.consumedIndexes) {
        skippedIndexes.add(consumedIndex);
      }
    } else {
      view = buildSingleEventView(event, options);
    }

    if (filter === 'ALL' || view.keyEvent) {
      items.push(view);
    }
  }

  return items;
}

function milestoneLength(
  events: readonly PublicEvent[],
  index: number,
  phase: Extract<PublicEvent, { type: 'PhaseStarted' }>,
  filter: PublicBattleLogFilter
): number {
  const adjacent = (offset: number) => {
    const event = events[index + offset];
    return event?.matchId === phase.matchId && event.seq === phase.seq + offset ? event : undefined;
  };
  const step = adjacent(1);
  const length = step?.type === 'SubPhaseStarted' ? 2 : 1;
  const tail = adjacent(length);
  if (phase.matchResult) return tail?.type === 'WindowStatusChanged' ? length + 1 : length;
  // 回合开始时只合并完整的空步骤和关闭通知，保留新增操作与待确认窗口。
  if (
    filter === 'ALL' &&
    phase.turnStart !== undefined &&
    phase.phase === GamePhase.ACTIVE_PHASE &&
    step?.type === 'SubPhaseStarted' &&
    step.subPhase === SubPhase.NONE &&
    step.activeSeat === phase.activeSeat &&
    step.source === phase.source &&
    step.actorSeat === phase.actorSeat &&
    tail?.type === 'WindowStatusChanged' &&
    tail.source === phase.source &&
    tail.actorSeat === phase.actorSeat &&
    tail.status === 'CLOSED' &&
    !tail.windowType &&
    !tail.window &&
    !tail.actingSeat &&
    !tail.waitingSeats.length
  )
    return 3;
  return 1;
}

function getEventCards(event: PublicEvent): readonly PublicCardInfo[] {
  if (event.type === 'CardMovedPublic') {
    return event.card ? [event.card] : [];
  }
  if (event.type === 'CardRevealed' || event.type === 'CardRevealedAndMoved') {
    return [event.card];
  }
  if (event.type === 'CardEffectSummary') {
    return [
      event.sourceCard,
      ...event.recoveredCards,
      ...(event.discardedCostCards ?? []),
      ...(event.selectedCards ?? []),
      ...(event.milledCards ?? []),
      ...(event.draw?.discard?.cards ?? []),
    ].filter((card): card is PublicCardInfo => Boolean(card));
  }
  return [];
}

function getPublicCardName(
  data: AnyCardData | undefined,
  cardCode: string,
  publicObjectId?: string
): string | undefined {
  if (!data) return undefined;
  const { nameCn, nameJp } = getCardLocalizedInfo(data);
  return [nameCn, nameJp].find(
    (name): name is string => !!name && name !== cardCode && name !== publicObjectId
  );
}

function formatPublicCard(
  card: PublicCardInfo,
  getCardData: (cardCode: string) => AnyCardData | undefined
): PublicBattleLogCardView {
  const { cardCode, publicObjectId } = card;
  const name = getPublicCardName(getCardData(cardCode), cardCode, publicObjectId) ?? '未收录卡牌';
  return {
    publicObjectId,
    cardCode,
    name,
    label: `${cardCode}「${name}」`,
  };
}

function buildCardsInspectedGroup(
  events: readonly PublicEvent[],
  index: number,
  skippedIndexes: ReadonlySet<number>,
  options: PublicBattleLogFormatterOptions
): { readonly view: PublicBattleLogEventView; readonly consumedIndexes: readonly number[] } {
  const event = events[index]!;
  if (event.type !== 'CardsInspectedSummary') {
    throw new Error('Expected CardsInspectedSummary event');
  }

  const consumedIndexes = [index];
  let hiddenMoveCount = 0;

  for (
    let cursor = index + 1;
    cursor < events.length && hiddenMoveCount < event.count;
    cursor += 1
  ) {
    const candidate = events[cursor]!;
    if (
      isHardGroupingBoundary(candidate) ||
      (candidate.type === 'CardMovedPublic' && candidate.inspectionSummaryId)
    ) {
      break;
    }
    if (skippedIndexes.has(cursor)) {
      continue;
    }
    if (!isHiddenDeckToInspectionMove(candidate)) {
      continue;
    }
    if (
      candidate.actorSeat !== event.actorSeat ||
      candidate.from?.zone !== event.sourceZone ||
      candidate.from?.ownerSeat !== event.ownerSeat ||
      candidate.to?.ownerSeat !== event.ownerSeat
    ) {
      continue;
    }
    consumedIndexes.push(cursor);
    hiddenMoveCount += getPublicEventCardCount(candidate);
  }

  const actorSeat = event.ownerSeat ?? event.actorSeat;
  const title = formatActionTitle(event, formatInspectionAction(event.sourceZone, event.count), {
    subjectSeat: actorSeat,
    options,
  });
  const sourceLabel = event.ownerSeat
    ? formatZoneRef({ zone: event.sourceZone, ownerSeat: event.ownerSeat }, options)
    : formatZoneName(event.sourceZone);

  return {
    consumedIndexes,
    view: buildView({
      events: consumedIndexes.map((consumedIndex) => events[consumedIndex]!),
      options,
      type: 'CardsInspectedSummary',
      keyEvent: true,
      title,
      detail: `来源：${sourceLabel}`,
      cards: [],
      hiddenCardCount: event.count,
      actorSeat,
    }),
  };
}

function buildHiddenInspectionMoveGroup(
  events: readonly PublicEvent[],
  index: number,
  skippedIndexes: ReadonlySet<number>,
  options: PublicBattleLogFormatterOptions
): { readonly view: PublicBattleLogEventView; readonly consumedIndexes: readonly number[] } {
  const first = events[index]!;
  const consumedIndexes = [index];
  let count = getPublicEventCardCount(first);

  for (let cursor = index + 1; cursor < events.length; cursor += 1) {
    const candidate = events[cursor]!;
    if (skippedIndexes.has(cursor) || isHardGroupingBoundary(candidate)) {
      break;
    }
    if (!isSameHiddenInspectionMove(first, candidate)) {
      break;
    }
    consumedIndexes.push(cursor);
    count += getPublicEventCardCount(candidate);
  }

  const sourceZone = first.type === 'CardMovedPublic' ? first.from?.zone : ZoneType.MAIN_DECK;
  const title = formatActionTitle(first, formatInspectionAction(sourceZone, count), {
    subjectSeat: first.actorSeat ?? getMoveOwnerSeat(first),
    options,
  });
  const detail =
    first.type === 'CardMovedPublic' && first.from
      ? `来源：${formatZoneRef(first.from, options)}`
      : null;

  return {
    consumedIndexes,
    view: buildView({
      events: consumedIndexes.map((consumedIndex) => events[consumedIndex]!),
      options,
      type: 'PublicBattleLogGroup',
      keyEvent: true,
      title,
      detail,
      cards: [],
      hiddenCardCount: count,
      actorSeat: first.actorSeat ?? getMoveOwnerSeat(first),
    }),
  };
}

function buildInspectionResultGroup(
  events: readonly PublicEvent[],
  index: number,
  skippedIndexes: ReadonlySet<number>,
  options: PublicBattleLogFormatterOptions
): { readonly view: PublicBattleLogEventView; readonly consumedIndexes: readonly number[] } {
  const first = events[index]!;
  const consumedIndexes = [index];

  for (let cursor = index + 1; cursor < events.length; cursor += 1) {
    const candidate = events[cursor]!;
    if (skippedIndexes.has(cursor) || isHardGroupingBoundary(candidate)) {
      break;
    }
    if (!isSameInspectionResultContext(first, candidate)) {
      break;
    }
    consumedIndexes.push(cursor);
  }

  const groupedEvents = consumedIndexes.map((consumedIndex) => events[consumedIndex]!);
  const cards = formatEventCards(groupedEvents, options);
  const hiddenCardCount = groupedEvents.reduce((total, event) => {
    return total + (getEventCards(event).length > 0 ? 0 : getPublicEventCardCount(event));
  }, 0);
  const destinationSummaries = summarizeInspectionDestinations(groupedEvents);
  const totalCount = groupedEvents.reduce(
    (total, event) => total + getPublicEventCardCount(event),
    0
  );
  const title =
    destinationSummaries.length > 1
      ? formatActionTitle(first, '处理检视结果', {
          subjectSeat: first.actorSeat ?? getMoveOwnerSeat(first),
          options,
        })
      : formatActionTitle(
          first,
          formatSingleInspectionResultAction(groupedEvents[0]!, totalCount),
          {
            subjectSeat: first.actorSeat ?? getMoveOwnerSeat(first),
            options,
          }
        );

  return {
    consumedIndexes,
    view: buildView({
      events: groupedEvents,
      options,
      type: 'PublicBattleLogGroup',
      keyEvent: true,
      title,
      detail: destinationSummaries.join('，') || null,
      cards,
      hiddenCardCount,
      actorSeat: first.actorSeat ?? getMoveOwnerSeat(first),
    }),
  };
}

function buildEffectMoveView(
  moves: readonly EffectMove[],
  options: PublicBattleLogFormatterOptions,
  filter: PublicBattleLogFilter
): PublicBattleLogEventView {
  const first = moves[0]!;
  const seat = (s: Seat) => formatSeatName(s, options);
  const { sourceCard, controllerSeat, label, detail } = describeEffectMoves(moves, seat);
  const source = formatPublicCard(sourceCard, options.getCardData);
  return buildView({
    events: moves,
    options,
    type: first.type,
    keyEvent: true,
    title: `${seat(controllerSeat)} 「${source.name}」${label}`,
    detail: filter === 'KEY' ? detail : `${detail}。${formatMovePathDetail(first, options)}`,
    cards: filter === 'KEY' ? [source] : formatEventCards(moves, options),
    hiddenCardCount: 0,
    actorSeat: controllerSeat,
  });
}

function buildAdjacentMoveGroup(
  events: readonly PublicEvent[],
  index: number,
  skippedIndexes: ReadonlySet<number>,
  options: PublicBattleLogFormatterOptions
): { readonly view: PublicBattleLogEventView; readonly consumedIndexes: readonly number[] } {
  const first = events[index]!;
  const consumedIndexes = [index];

  for (let cursor = index + 1; cursor < events.length; cursor += 1) {
    const candidate = events[cursor]!;
    if (skippedIndexes.has(cursor) || isHardGroupingBoundary(candidate)) {
      break;
    }
    if (!canMergeMoveEvents(first, candidate)) {
      break;
    }
    consumedIndexes.push(cursor);
  }

  const groupedEvents = consumedIndexes.map((consumedIndex) => events[consumedIndex]!);
  if (groupedEvents.every(isEffectMove)) {
    return { consumedIndexes, view: buildEffectMoveView(groupedEvents, options, 'ALL') };
  }
  const cards = formatEventCards(groupedEvents, options);
  const hiddenCardCount = groupedEvents.reduce((total, event) => {
    return total + (getEventCards(event).length > 0 ? 0 : getPublicEventCardCount(event));
  }, 0);
  const count = groupedEvents.reduce((total, event) => total + getPublicEventCardCount(event), 0);
  const subjectSeat = getEventSubjectSeat(first);
  const action = formatMoveAction(groupedEvents, count, hiddenCardCount, options);
  const title = formatActionTitle(first, action, {
    subjectSeat,
    options,
  });
  const detail = formatMovePathDetail(first, options);

  return {
    consumedIndexes,
    view: buildView({
      events: groupedEvents,
      options,
      type: first.type,
      keyEvent: true,
      title,
      detail,
      cards,
      hiddenCardCount,
      actorSeat: subjectSeat,
    }),
  };
}

function buildSingleEventView(
  event: Exclude<PublicEvent, { type: 'PhaseStarted' | 'SubPhaseStarted' | 'WindowStatusChanged' }>,
  options: PublicBattleLogFormatterOptions
): PublicBattleLogEventView {
  const cards = formatEventCards([event], options);
  const actorSeat = getEventSubjectSeat(event);

  switch (event.type) {
    case 'EffectFeedback':
      return buildView({
        events: [event],
        options,
        type: event.type,
        keyEvent: false,
        title: '成员心／刀反馈',
        detail: null,
        cards: [],
        hiddenCardCount: 0,
        actorSeat,
      });
    case 'CardRevealed': {
      // 对手也可以推进表演流程，实际翻牌的是 LIVE 区所属玩家。
      const liveOwner =
        event.reason === 'PERFORMANCE_REVEAL' && event.from?.zone === ZoneType.LIVE_ZONE
          ? event.from.ownerSeat
          : undefined;
      const subjectSeat = liveOwner ?? actorSeat;
      const { cardCode, publicObjectId } = event.card;
      const data = liveOwner ? options.getCardData(cardCode) : undefined;
      const song =
        data?.cardType === CardType.LIVE && getPublicCardName(data, cardCode, publicObjectId);
      const action = song ? `翻开 LIVE《${song}》` : '公开 1 张卡';
      return buildView({
        events: [event],
        options,
        type: event.type,
        keyEvent: true,
        title: formatActionTitle(event, action, { subjectSeat, options }),
        detail: event.from ? `来源：${formatZoneRef(event.from, options)}` : null,
        cards,
        hiddenCardCount: 0,
        actorSeat: subjectSeat,
      });
    }
    case 'CardsInspectedSummary':
    case 'CardMovedPublic':
    case 'CardRevealedAndMoved':
      return buildAdjacentMoveGroup([event], 0, new Set(), options).view;
    case 'HextechSelectionStarted':
      return buildView({
        events: [event],
        options,
        type: event.type,
        keyEvent: true,
        title: `T${event.turn} 海克斯选择`,
        detail: `系统随机：${HEXTECH_RARITY_LABELS[event.rarity]}色海克斯`,
        cards: [],
        hiddenCardCount: 0,
      });
    case 'HextechAcquired':
      return buildView({
        events: [event],
        options,
        type: event.type,
        keyEvent: true,
        title: `${formatSeatName(event.ownerSeat, options)} 取得「${event.name}」`,
        detail: event.rulesText,
        cards: [],
        hiddenCardCount: 0,
        actorSeat: event.ownerSeat,
      });
    case 'DeckRefreshed':
      return buildView({
        events: [event],
        options,
        type: event.type,
        keyEvent: true,
        title: `${formatSeatName(event.ownerSeat, options)} 牌库刷新`,
        detail: `休息室 ${event.movedCount} 张洗入主卡组，刷新后主卡组 ${event.mainDeckCountAfter} 张`,
        cards,
        hiddenCardCount: 0,
        actorSeat: event.ownerSeat,
      });
    case 'CardEffectSummary': {
      const sourceCard = event.sourceCard
        ? formatPublicCard(event.sourceCard, options.getCardData)
        : null;
      const recoveredCards = event.recoveredCards.map((card) =>
        formatPublicCard(card, options.getCardData)
      );
      const discardedCostCards = (event.discardedCostCards ?? []).map((card) =>
        formatPublicCard(card, options.getCardData)
      );
      const selectedCards = (event.selectedCards ?? []).map((card) =>
        formatPublicCard(card, options.getCardData)
      );
      const milledCards = (event.milledCards ?? []).map((card) =>
        formatPublicCard(card, options.getCardData)
      );
      const hiddenDiscardedCostCardCount = event.hiddenDiscardedCostCardCount ?? 0;
      const hiddenSelectedCardCount = event.hiddenSelectedCardCount ?? 0;
      const recoveredCount = recoveredCards.length + event.hiddenRecoveredCardCount;
      const selectedCount = selectedCards.length + hiddenSelectedCardCount;
      const sourceActionLabel = getCardEffectSummarySourceActionLabel(event);
      const discard = event.draw?.discard;
      const draw = event.draw
        ? {
            count: event.draw.actualCount,
            discardedCards: (discard?.cards ?? []).map((card) =>
              formatPublicCard(card, options.getCardData)
            ),
            hiddenDiscardedCount: discard
              ? Math.max(0, discard.actualCount - discard.cards.length)
              : 0,
          }
        : null;
      let action: string = sourceActionLabel;
      let detail: string | null;
      const inspection =
        event.effectKind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND' && !!event.summaryId;
      if (
        inspection ||
        event.effectKind === 'DIRECT_MILL_TOP' ||
        draw ||
        isRecoverySummary(event)
      ) {
        action = sourceCard
          ? `「${sourceCard.name}」${sourceActionLabel}效果`
          : `${sourceActionLabel}效果（来源未公开）`;
        if (inspection) detail = describePublicInspection(event);
        else if (draw) detail = describePublicDraw(event);
        else if (isRecoverySummary(event)) detail = describePublicRecovery(event);
        else detail = formatDirectMillTopSummaryDetail(event);
      } else if (event.effectKind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND') {
        detail = formatDiscardLookTopSelectSummaryDetail({
          summaryStatus: event.summaryStatus,
          actualInspectedCount: event.actualInspectedCount ?? null,
          requestedInspectCount: event.requestedInspectCount ?? null,
          selectedCount,
          noSelectedCards: event.noSelectedCards === true,
          waitingRoomCardCount: event.waitingRoomCardCount ?? null,
        });
      } else if (event.effectKind === 'ARRANGE_INSPECTED_DECK_TOP') {
        detail = formatArrangeInspectedDeckTopSummaryDetail({
          summaryStatus: event.summaryStatus,
          actualInspectedCount: event.actualInspectedCount ?? null,
          requestedInspectCount: event.requestedInspectCount ?? null,
          topDeckCount: selectedCount,
          noTopDeckCards: event.noSelectedCards === true,
          waitingRoomCardCount: event.waitingRoomCardCount ?? null,
        });
      } else {
        detail = event.noRecoveredCards
          ? '未回收卡牌'
          : recoveredCount > 0
            ? `回收 ${recoveredCount} 张卡`
            : null;
      }

      return buildView({
        events: [event],
        options,
        type: event.type,
        keyEvent: true,
        title: formatActionTitle(event, action, {
          subjectSeat: actorSeat,
          options,
        }),
        detail,
        cards,
        hiddenCardCount:
          event.hiddenRecoveredCardCount +
          (draw?.hiddenDiscardedCount ?? 0) +
          hiddenDiscardedCostCardCount +
          (event.effectKind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND' ||
          event.effectKind === 'ARRANGE_INSPECTED_DECK_TOP'
            ? 0
            : hiddenSelectedCardCount),
        actorSeat,
        effectSummary: {
          kind: event.effectKind,
          summaryStatus: event.summaryStatus,
          sourceCard,
          sourceActionLabel,
          draw,
          sourceOrientationCost: event.sourceOrientationCost ?? null,
          sentSourceToWaitingRoom: event.sourceCost?.kind === 'SEND_SOURCE_MEMBER_TO_WAITING_ROOM',
          recoveredSourceOnly: recoveredSourceOnly(event),
          activatedEnergyCount: event.energyActivation?.actualCount ?? 0,
          recoveredCards,
          hiddenRecoveredCardCount: event.hiddenRecoveredCardCount,
          noRecoveredCards: event.noRecoveredCards,
          discardedCostCards,
          hiddenDiscardedCostCardCount,
          inspectSourceZone: event.inspectSourceZone ?? null,
          requestedInspectCount: event.requestedInspectCount ?? null,
          actualInspectedCount: event.actualInspectedCount ?? null,
          selectedCards,
          hiddenSelectedCardCount,
          noSelectedCards: event.noSelectedCards === true,
          waitingRoomCardCount: event.waitingRoomCardCount ?? null,
          milledCards,
          requestedMillCount: event.requestedMillCount ?? null,
          refreshCount: event.refreshCount ?? 0,
        },
      });
    }
    case 'PlayerDeclared': {
      const seatName = (seat: Seat) => formatSeatName(seat, options);
      const hextech = describeHextechDeclaration(event, seatName);
      const declaration = hextech ?? describeBattleLogDeclaration(event, seatName);
      return buildView({
        events: [event],
        options,
        type: event.type,
        keyEvent: !!hextech || isKeyPublicBattleLogEvent(event),
        title: declaration?.title ?? '玩家操作',
        detail: declaration?.detail ?? null,
        cards,
        hiddenCardCount: 0,
        actorSeat,
      });
    }
  }
}

function getCardEffectSummarySourceActionLabel(
  event: Extract<PublicEvent, { type: 'CardEffectSummary' }>
): CardEffectSummarySourceActionLabel {
  if (event.sourceActionLabel) {
    return event.sourceActionLabel;
  }
  return event.effectKind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND' ? '登场' : '起动';
}

function buildView(input: {
  readonly events: readonly PublicEvent[];
  readonly options: PublicBattleLogFormatterOptions;
  readonly type: PublicBattleLogEventView['type'];
  readonly keyEvent: boolean;
  readonly title: string;
  readonly detail: string | null;
  readonly cards: readonly PublicBattleLogCardView[];
  readonly hiddenCardCount: number;
  readonly actorSeat?: Seat;
  readonly effectSummary?: PublicBattleLogEffectSummaryView;
}): PublicBattleLogEventView {
  const eventIds = input.events.map((event) => event.eventId);
  const seqs = input.events.map((event) => event.seq);
  const firstEvent = input.events[0]!;
  const minSeq = Math.min(...seqs);
  const maxSeq = Math.max(...seqs);

  return {
    id: eventIds.join('|'),
    eventIds,
    seq: minSeq,
    endSeq: maxSeq,
    seqLabel: formatSeqLabel(seqs),
    timestamp: firstEvent.timestamp,
    type: input.type,
    keyEvent: input.keyEvent,
    title: input.title,
    detail: input.detail,
    actorLabel: input.actorSeat ? formatSeatName(input.actorSeat, input.options) : '规则处理',
    cards: input.cards,
    cardGroups: groupCardsByCode(input.cards),
    hiddenCardCount: input.hiddenCardCount,
    ...(input.effectSummary ? { effectSummary: input.effectSummary } : {}),
  };
}

function findDuplicateRevealMoveIndexes(events: readonly PublicEvent[]): Set<number> {
  const skippedIndexes = new Set<number>();

  for (let index = 0; index < events.length; index += 1) {
    const event = events[index]!;
    if (event.type !== 'CardMovedPublic' || !event.card || event.inspectionSummaryId) {
      continue;
    }

    const previous = events[index - 1];
    if (
      previous?.type === 'CardRevealedAndMoved' &&
      previous.movementBatchId === event.movementBatchId &&
      previous.card.publicObjectId === event.card.publicObjectId &&
      sameZoneRef(previous.from, event.from) &&
      sameZoneRef(previous.to, event.to)
    ) {
      skippedIndexes.add(index);
    }
  }

  return skippedIndexes;
}

function findSupersededStartedSummaryIndexes(events: readonly PublicEvent[]): Set<number> {
  const skippedIndexes = new Set<number>();
  const completedSummaries = events.filter(
    (event): event is Extract<PublicEvent, { type: 'CardEffectSummary' }> =>
      event.type === 'CardEffectSummary' &&
      (Boolean(event.summaryId) || isInspectionEffectSummary(event)) &&
      event.summaryStatus === 'COMPLETED'
  );

  for (let index = 0; index < events.length; index += 1) {
    const event = events[index]!;
    if (event.type !== 'CardEffectSummary' || event.summaryStatus !== 'STARTED') {
      continue;
    }
    if (
      completedSummaries.some(
        (summary) =>
          summary.seq > event.seq &&
          summary.matchId === event.matchId &&
          summary.effectKind === event.effectKind &&
          summary.actorSeat === event.actorSeat &&
          (event.summaryId?.trim()
            ? summary.summaryId === event.summaryId
            : !summary.summaryId &&
              isInspectionEffectSummary(event) &&
              summary.seq - event.seq <= 96 &&
              isSameInspectionSummaryThread(event, summary))
      )
    ) {
      skippedIndexes.add(index);
    }
  }

  return skippedIndexes;
}

function findCardEffectSummaryMoveIndexes(events: readonly PublicEvent[]): Set<number> {
  const skippedIndexes = new Set<number>();
  const summaries = events.filter(
    (event): event is Extract<PublicEvent, { type: 'CardEffectSummary' }> =>
      event.type === 'CardEffectSummary' && (!event.draw || !!event.draw.discard?.cards.length)
  );

  for (let index = 0; index < events.length; index += 1) {
    const event = events[index]!;
    if (summaries.some((summary) => shouldHideEventForCardEffectSummary(event, summary, events))) {
      skippedIndexes.add(index);
    }
  }

  return skippedIndexes;
}

function shouldHideEventForCardEffectSummary(
  event: PublicEvent,
  summary: Extract<PublicEvent, { type: 'CardEffectSummary' }>,
  events: readonly PublicEvent[]
): boolean {
  // 只合并同一次检视明确标记的费用及去向。相邻效果、普通手动检视和其他玩家的移动均保留。
  if (event.type === 'CardMovedPublic' && event.inspectionSummaryId) {
    return (
      summary.effectKind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND' &&
      event.inspectionSummaryId === summary.summaryId &&
      event.matchId === summary.matchId &&
      event.actorSeat === summary.actorSeat &&
      event.from?.ownerSeat === summary.actorSeat &&
      event.to?.ownerSeat === summary.actorSeat &&
      (event.from?.zone !== ZoneType.INSPECTION_ZONE || summary.summaryStatus === 'COMPLETED')
    );
  }
  if (summary.effectKind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND' && summary.summaryId) return false;
  if (
    summary.sourceCost &&
    isCardMoveLikeEvent(event) &&
    event.from?.zone === ZoneType.MEMBER_SLOT &&
    event.to?.zone === ZoneType.WAITING_ROOM
  ) {
    return (
      event.matchId === summary.matchId &&
      !!summary.sourceCost.movementBatchId.trim() &&
      event.movementBatchId === summary.sourceCost.movementBatchId &&
      event.from.ownerSeat === summary.actorSeat &&
      event.to.ownerSeat === summary.actorSeat &&
      !!summary.sourceCard &&
      summary.sourceCard.publicObjectId === event.card?.publicObjectId
    );
  }
  if (summary.draw || isRecoverySummary(summary)) {
    // 批次相同也只合并同方向且已公示的结果牌，保留费用、相邻结算与未公开移动。
    const recovery = isRecoverySummary(summary);
    const cards = recovery ? summary.recoveredCards : summary.draw?.discard?.cards;
    return (
      summary.summaryStatus === 'COMPLETED' &&
      !!summary.movementBatchId?.trim() &&
      event.matchId === summary.matchId &&
      isCardMoveLikeEvent(event) &&
      event.from?.zone === (recovery ? ZoneType.WAITING_ROOM : ZoneType.HAND) &&
      (!recovery || event.from.ownerSeat === summary.actorSeat) &&
      event.to?.zone === (recovery ? ZoneType.HAND : ZoneType.WAITING_ROOM) &&
      event.to.ownerSeat === summary.actorSeat &&
      event.movementBatchId === summary.movementBatchId &&
      !!cards?.some((card) => card.publicObjectId === event.card?.publicObjectId)
    );
  }
  // 代结算命令的操作者可能不是效果控制者。只按权威批次折叠本次牌顶移动。
  if (summary.effectKind === 'DIRECT_MILL_TOP') {
    return (
      summary.summaryStatus === 'COMPLETED' &&
      !!summary.movementBatchId?.trim() &&
      isCardMoveLikeEvent(event) &&
      isDeckToWaitingRoomMove(event) &&
      event.movementBatchId === summary.movementBatchId
    );
  }

  if (event.actorSeat !== summary.actorSeat) {
    return false;
  }

  if (summary.effectKind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND') {
    return shouldHideEventForDiscardLookTopSelectSummary(event, summary, events);
  }

  if (summary.effectKind === 'ARRANGE_INSPECTED_DECK_TOP') {
    return shouldHideEventForArrangeInspectedDeckTopSummary(event, summary, events);
  }

  return false;
}

function shouldHideEventForDiscardLookTopSelectSummary(
  event: PublicEvent,
  summary: Extract<PublicEvent, { type: 'CardEffectSummary' }>,
  events: readonly PublicEvent[]
): boolean {
  if (event.seq === summary.seq) {
    return false;
  }

  const isStarted = summary.summaryStatus === 'STARTED';
  const isCompleted = summary.summaryStatus === 'COMPLETED';
  const isNearbyBeforeSummary = event.seq < summary.seq && summary.seq - event.seq <= 32;
  const isNearbyAfterSummary = event.seq > summary.seq && event.seq - summary.seq <= 32;

  if (event.type === 'CardsInspectedSummary') {
    return isStarted
      ? isNearbyAfterSummary && isWithinInspectionSummaryBudget(event, summary, events, 'AFTER')
      : isCompleted &&
          isNearbyBeforeSummary &&
          isWithinInspectionSummaryBudget(event, summary, events, 'BEFORE');
  }

  if (event.type !== 'CardMovedPublic') {
    return false;
  }

  if (isDiscardLookTopCostMove(event, summary)) {
    return isStarted ? isNearbyAfterSummary : isCompleted && isNearbyBeforeSummary;
  }

  if (
    !event.card &&
    (event.from?.zone === ZoneType.MAIN_DECK || event.from?.zone === ZoneType.ENERGY_DECK) &&
    event.to?.zone === ZoneType.INSPECTION_ZONE
  ) {
    return isStarted
      ? isNearbyAfterSummary && isWithinHiddenInspectionMoveBudget(event, summary, events, 'AFTER')
      : isCompleted &&
          isNearbyBeforeSummary &&
          isWithinHiddenInspectionMoveBudget(event, summary, events, 'BEFORE');
  }

  if (isInspectionResultMove(event)) {
    return (
      isCompleted &&
      isNearbyAfterSummary &&
      isDiscardLookTopInspectionResultMove(event, summary, events)
    );
  }

  return false;
}

function shouldHideEventForArrangeInspectedDeckTopSummary(
  event: PublicEvent,
  summary: Extract<PublicEvent, { type: 'CardEffectSummary' }>,
  events: readonly PublicEvent[]
): boolean {
  if (event.seq === summary.seq) {
    return false;
  }

  const isStarted = summary.summaryStatus === 'STARTED';
  const isCompleted = summary.summaryStatus === 'COMPLETED';
  const isNearbyBeforeSummary = event.seq < summary.seq && summary.seq - event.seq <= 32;
  const isNearbyAfterSummary = event.seq > summary.seq && event.seq - summary.seq <= 32;

  if (event.type === 'CardsInspectedSummary') {
    return isStarted
      ? isNearbyAfterSummary && isWithinInspectionSummaryBudget(event, summary, events, 'AFTER')
      : isCompleted &&
          isNearbyBeforeSummary &&
          isWithinInspectionSummaryBudget(event, summary, events, 'BEFORE');
  }

  if (event.type !== 'CardMovedPublic') {
    return false;
  }

  if (
    !event.card &&
    (event.from?.zone === ZoneType.MAIN_DECK || event.from?.zone === ZoneType.ENERGY_DECK) &&
    event.to?.zone === ZoneType.INSPECTION_ZONE
  ) {
    return isStarted
      ? isNearbyAfterSummary && isWithinHiddenInspectionMoveBudget(event, summary, events, 'AFTER')
      : isCompleted &&
          isNearbyBeforeSummary &&
          isWithinHiddenInspectionMoveBudget(event, summary, events, 'BEFORE');
  }

  if (event.from?.zone !== ZoneType.INSPECTION_ZONE || !isCompleted || !isNearbyAfterSummary) {
    return false;
  }

  if (
    event.to?.zone === ZoneType.MAIN_DECK &&
    isWithinInspectionResultMainDeckBudget(event, summary, events)
  ) {
    return true;
  }

  return (
    event.to?.zone === ZoneType.WAITING_ROOM &&
    isWithinInspectionResultWaitingRoomBudget(event, summary, events)
  );
}

function isInspectionEffectSummary(
  event: Extract<PublicEvent, { type: 'CardEffectSummary' }>
): boolean {
  return (
    event.effectKind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND' ||
    event.effectKind === 'ARRANGE_INSPECTED_DECK_TOP'
  );
}

function isSameInspectionSummaryThread(
  left: Extract<PublicEvent, { type: 'CardEffectSummary' }>,
  right: Extract<PublicEvent, { type: 'CardEffectSummary' }>
): boolean {
  return (
    left.actorSeat === right.actorSeat &&
    left.abilityId === right.abilityId &&
    left.sourceCard?.publicObjectId === right.sourceCard?.publicObjectId &&
    left.discardedCostCards?.map((card) => card.publicObjectId).join(',') ===
      right.discardedCostCards?.map((card) => card.publicObjectId).join(',') &&
    (left.hiddenDiscardedCostCardCount ?? 0) === (right.hiddenDiscardedCostCardCount ?? 0)
  );
}

function isWithinInspectionSummaryBudget(
  event: Extract<PublicEvent, { type: 'CardsInspectedSummary' }>,
  summary: Extract<PublicEvent, { type: 'CardEffectSummary' }>,
  events: readonly PublicEvent[],
  direction: 'BEFORE' | 'AFTER'
): boolean {
  const actualInspectedCount = summary.actualInspectedCount;
  if (actualInspectedCount === undefined) {
    return true;
  }
  let inspectedCount = 0;
  for (const candidate of getInspectionCandidatesInSummaryDirection(events, summary, direction)) {
    if (candidate.type !== 'CardsInspectedSummary') {
      continue;
    }
    if (
      candidate.actorSeat !== summary.actorSeat ||
      candidate.sourceZone !== (summary.inspectSourceZone ?? ZoneType.MAIN_DECK)
    ) {
      continue;
    }
    inspectedCount += candidate.count;
    if (candidate.eventId === event.eventId) {
      return inspectedCount <= actualInspectedCount;
    }
    if (inspectedCount >= actualInspectedCount) {
      return false;
    }
  }
  return false;
}

function isWithinHiddenInspectionMoveBudget(
  event: Extract<PublicEvent, { type: 'CardMovedPublic' }>,
  summary: Extract<PublicEvent, { type: 'CardEffectSummary' }>,
  events: readonly PublicEvent[],
  direction: 'BEFORE' | 'AFTER'
): boolean {
  const actualInspectedCount = summary.actualInspectedCount;
  if (actualInspectedCount === undefined) {
    return event.from?.zone === (summary.inspectSourceZone ?? ZoneType.MAIN_DECK);
  }
  let inspectedCount = 0;
  for (const candidate of getInspectionCandidatesInSummaryDirection(events, summary, direction)) {
    if (!isHiddenDeckToInspectionMove(candidate)) {
      continue;
    }
    if (
      candidate.actorSeat !== summary.actorSeat ||
      candidate.from?.zone !== (summary.inspectSourceZone ?? ZoneType.MAIN_DECK)
    ) {
      continue;
    }
    inspectedCount += getPublicEventCardCount(candidate);
    if (candidate.eventId === event.eventId) {
      return inspectedCount <= actualInspectedCount;
    }
    if (inspectedCount >= actualInspectedCount) {
      return false;
    }
  }
  return false;
}

function getInspectionCandidatesInSummaryDirection(
  events: readonly PublicEvent[],
  summary: Extract<PublicEvent, { type: 'CardEffectSummary' }>,
  direction: 'BEFORE' | 'AFTER'
): readonly PublicEvent[] {
  const candidates = events.filter((event) =>
    direction === 'BEFORE'
      ? event.seq < summary.seq && summary.seq - event.seq <= 32
      : event.seq > summary.seq && event.seq - summary.seq <= 32
  );
  return direction === 'BEFORE'
    ? [...candidates].sort((left, right) => right.seq - left.seq)
    : [...candidates].sort((left, right) => left.seq - right.seq);
}

function isDiscardLookTopInspectionResultMove(
  event: Extract<PublicEvent, { type: 'CardMovedPublic' }>,
  summary: Extract<PublicEvent, { type: 'CardEffectSummary' }>,
  events: readonly PublicEvent[]
): boolean {
  const toZone = event.to?.zone;
  if (
    toZone === ZoneType.HAND &&
    event.card &&
    summary.selectedCards?.some((card) => card.publicObjectId === event.card?.publicObjectId)
  ) {
    return true;
  }
  if (
    toZone === ZoneType.HAND &&
    event.from?.zone === ZoneType.INSPECTION_ZONE &&
    !event.card &&
    isWithinInspectionResultHandBudget(event, summary, events)
  ) {
    return true;
  }
  return (
    toZone === ZoneType.WAITING_ROOM &&
    event.from?.zone === ZoneType.INSPECTION_ZONE &&
    isWithinInspectionResultWaitingRoomBudget(event, summary, events)
  );
}

function isWithinInspectionResultHandBudget(
  event: Extract<PublicEvent, { type: 'CardMovedPublic' }>,
  summary: Extract<PublicEvent, { type: 'CardEffectSummary' }>,
  events: readonly PublicEvent[]
): boolean {
  const selectedCount =
    (summary.selectedCards?.length ?? 0) + (summary.hiddenSelectedCardCount ?? 0);
  if (selectedCount <= 0) {
    return false;
  }
  let movedCount = 0;
  for (const candidate of events
    .filter(
      (candidate) =>
        candidate.seq > summary.seq &&
        candidate.seq - summary.seq <= 32 &&
        candidate.type === 'CardMovedPublic' &&
        candidate.actorSeat === summary.actorSeat &&
        candidate.from?.zone === ZoneType.INSPECTION_ZONE &&
        candidate.to?.zone === ZoneType.HAND
    )
    .sort((left, right) => left.seq - right.seq)) {
    movedCount += getPublicEventCardCount(candidate);
    if (candidate.eventId === event.eventId) {
      return movedCount <= selectedCount;
    }
    if (movedCount >= selectedCount) {
      return false;
    }
  }
  return false;
}

function isWithinInspectionResultMainDeckBudget(
  event: Extract<PublicEvent, { type: 'CardMovedPublic' }>,
  summary: Extract<PublicEvent, { type: 'CardEffectSummary' }>,
  events: readonly PublicEvent[]
): boolean {
  const topDeckCount =
    (summary.selectedCards?.length ?? 0) + (summary.hiddenSelectedCardCount ?? 0);
  if (topDeckCount <= 0) {
    return false;
  }
  let movedCount = 0;
  for (const candidate of events
    .filter(
      (candidate) =>
        candidate.seq > summary.seq &&
        candidate.seq - summary.seq <= 32 &&
        candidate.type === 'CardMovedPublic' &&
        candidate.actorSeat === summary.actorSeat &&
        candidate.from?.zone === ZoneType.INSPECTION_ZONE &&
        candidate.to?.zone === ZoneType.MAIN_DECK
    )
    .sort((left, right) => left.seq - right.seq)) {
    movedCount += getPublicEventCardCount(candidate);
    if (candidate.eventId === event.eventId) {
      return movedCount <= topDeckCount;
    }
    if (movedCount >= topDeckCount) {
      return false;
    }
  }
  return false;
}

function isWithinInspectionResultWaitingRoomBudget(
  event: Extract<PublicEvent, { type: 'CardMovedPublic' }>,
  summary: Extract<PublicEvent, { type: 'CardEffectSummary' }>,
  events: readonly PublicEvent[]
): boolean {
  const waitingRoomCardCount = summary.waitingRoomCardCount;
  if (waitingRoomCardCount === undefined) {
    return true;
  }
  let movedCount = 0;
  for (const candidate of events
    .filter(
      (candidate) =>
        candidate.seq > summary.seq &&
        candidate.seq - summary.seq <= 32 &&
        candidate.type === 'CardMovedPublic' &&
        candidate.actorSeat === summary.actorSeat &&
        candidate.from?.zone === ZoneType.INSPECTION_ZONE &&
        candidate.to?.zone === ZoneType.WAITING_ROOM
    )
    .sort((left, right) => left.seq - right.seq)) {
    movedCount += getPublicEventCardCount(candidate);
    if (candidate.eventId === event.eventId) {
      return movedCount <= waitingRoomCardCount;
    }
    if (movedCount >= waitingRoomCardCount) {
      return false;
    }
  }
  return false;
}

function isDiscardLookTopCostMove(
  event: Extract<PublicEvent, { type: 'CardMovedPublic' }>,
  summary: Extract<PublicEvent, { type: 'CardEffectSummary' }>
): boolean {
  return (
    event.from?.zone === ZoneType.HAND &&
    event.to?.zone === ZoneType.WAITING_ROOM &&
    Boolean(
      event.card &&
      summary.discardedCostCards?.some((card) => card.publicObjectId === event.card?.publicObjectId)
    )
  );
}

function formatEventCards(
  events: readonly PublicEvent[],
  options: PublicBattleLogFormatterOptions
): readonly PublicBattleLogCardView[] {
  return events.flatMap((event) =>
    getEventCards(event).map((card) => formatPublicCard(card, options.getCardData))
  );
}

function groupCardsByCode(
  cards: readonly PublicBattleLogCardView[]
): readonly PublicBattleLogCardGroupView[] {
  const groups: PublicBattleLogCardGroupView[] = [];
  const groupIndexByCode = new Map<string, number>();

  for (const card of cards) {
    const existingIndex = groupIndexByCode.get(card.cardCode);
    if (existingIndex !== undefined) {
      const existing = groups[existingIndex]!;
      groups[existingIndex] = {
        ...existing,
        count: existing.count + 1,
        cards: [...existing.cards, card],
      };
      continue;
    }

    groupIndexByCode.set(card.cardCode, groups.length);
    groups.push({
      id: card.cardCode,
      cardCode: card.cardCode,
      name: card.name,
      label: card.label,
      count: 1,
      cards: [card],
    });
  }

  return groups;
}

function getPublicEventCardCount(event: PublicEvent): number {
  if (event.type === 'CardsInspectedSummary') {
    return event.count;
  }
  if (event.type === 'CardMovedPublic') {
    return event.card ? 1 : (event.count ?? 1);
  }
  if (event.type === 'CardRevealed' || event.type === 'CardRevealedAndMoved') {
    return 1;
  }
  if (event.type === 'DeckRefreshed') {
    return event.movedCount;
  }
  if (event.type === 'CardEffectSummary') {
    return (
      event.recoveredCards.length +
      event.hiddenRecoveredCardCount +
      (event.discardedCostCards?.length ?? 0) +
      (event.hiddenDiscardedCostCardCount ?? 0) +
      (event.selectedCards?.length ?? 0) +
      (event.hiddenSelectedCardCount ?? 0)
    );
  }
  return 0;
}

function formatMoveAction(
  events: readonly PublicEvent[],
  count: number,
  hiddenCardCount: number,
  options: PublicBattleLogFormatterOptions
): string {
  const first = events[0]!;
  const firstCard = getEventCards(first)[0];
  const firstCardName = firstCard ? formatPublicCard(firstCard, options.getCardData).name : null;
  const fromZone = getMoveFrom(first)?.zone;
  const toZone = getMoveTo(first)?.zone;
  // 同批可能混有仅公开数量的移动，不能把整批都描述为公开。
  const hasPublicCards = hiddenCardCount < count;
  const allPublic = hiddenCardCount === 0;

  if (fromZone === ZoneType.HAND && toZone === ZoneType.MEMBER_SLOT) {
    return count === 1 && firstCardName ? `登场「${firstCardName}」` : `登场 ${count} 张成员`;
  }
  if (fromZone === ZoneType.WAITING_ROOM && toZone === ZoneType.MEMBER_SLOT) {
    return `从休息室登场 ${count} 张成员`;
  }
  if (fromZone === ZoneType.ENERGY_DECK && toZone === ZoneType.ENERGY_ZONE) {
    return `放置 ${count} 张能量`;
  }
  if (fromZone === ZoneType.HAND && toZone === ZoneType.LIVE_ZONE) {
    if (allPublic) return `明置 ${count} 张 LIVE`;
    if (!hasPublicCards) return `盖放 ${count} 张 LIVE`;
  }
  if (fromZone === ZoneType.LIVE_ZONE && toZone === ZoneType.HAND && !hasPublicCards) {
    return `收回 ${count} 张盖放 LIVE`;
  }
  if (toZone === ZoneType.HAND) {
    if (fromZone === ZoneType.WAITING_ROOM) {
      return `从休息室加入 ${count} 张手牌`;
    }
    if (fromZone === ZoneType.LIVE_ZONE) {
      return `从 LIVE 区加入 ${count} 张手牌`;
    }
    if (fromZone === ZoneType.SUCCESS_ZONE) {
      return `从成功 LIVE 区加入 ${count} 张手牌`;
    }
    if (fromZone === ZoneType.RESOLUTION_ZONE) {
      return `从解决区加入 ${count} 张手牌`;
    }
    if (fromZone === ZoneType.MAIN_DECK) {
      return `抽 ${count} 张卡`;
    }
    return `加入 ${count} 张手牌`;
  }
  if (toZone === ZoneType.WAITING_ROOM) {
    if (fromZone === ZoneType.HAND) {
      return `将 ${count} 张手牌放置入休息室`;
    }
    if (fromZone === ZoneType.LIVE_ZONE) {
      return `将 LIVE 区 ${count} 张卡放置入休息室`;
    }
    if (fromZone === ZoneType.MEMBER_SLOT) {
      return count === 1 && firstCardName
        ? `将「${firstCardName}」放置入休息室`
        : `将成员区 ${count} 张卡放置入休息室`;
    }
    if (fromZone === ZoneType.RESOLUTION_ZONE) {
      return `将解决区 ${count} 张卡放置入休息室`;
    }
    if (fromZone === ZoneType.MAIN_DECK) {
      return `将卡组顶 ${count} 张卡放置入休息室`;
    }
    return `将 ${count} 张卡放置入休息室`;
  }
  const revealed = events.every((event) => event.type === 'CardRevealedAndMoved');
  const actor = getEventSubjectSeat(first);
  const zoneLabel = (ref?: PublicZoneRef) => {
    const name = ref && getBattleLogZoneName(ref.zone);
    if (!name) return undefined;
    const owner =
      ref?.ownerSeat && ref.ownerSeat !== actor
        ? `${formatSeatName(ref.ownerSeat, options)}的`
        : '';
    return owner + (ref?.zone === ZoneType.LIVE_ZONE ? ` ${name}` : name);
  };
  const from = zoneLabel(getMoveFrom(first));
  const to = zoneLabel(getMoveTo(first));
  if (from && to && fromZone !== toZone) {
    if (
      revealed ||
      (allPublic && fromZone === ZoneType.MAIN_DECK && toZone === ZoneType.RESOLUTION_ZONE)
    ) {
      return `从${from}公开 ${count} 张卡并移至${to}`;
    }
    return `将 ${count} 张卡从${from}移至${to}`;
  }
  if (toZone === ZoneType.RESOLUTION_ZONE && allPublic) return `公开 ${count} 张卡`;
  if (revealed) return `公开并移动 ${count} 张卡`;
  return `移动 ${count} 张卡`;
}

function formatInspectionAction(sourceZone: string | undefined, count: number): string {
  if (sourceZone === ZoneType.ENERGY_DECK) {
    return `检视能量卡组顶 ${count} 张`;
  }
  if (sourceZone === ZoneType.MAIN_DECK || !sourceZone) {
    return `检视卡组顶 ${count} 张`;
  }
  return `检视${formatZoneName(sourceZone)} ${count} 张`;
}

function formatDirectMillTopSummaryDetail(
  event: Extract<PublicEvent, { type: 'CardEffectSummary' }>
): string {
  // 刷新后同一张卡可能再次移动，公开卡片只展示一次，张数按结算结果计算。
  const count = event.waitingRoomCardCount ?? 0;
  const parts = [
    count === 0
      ? '没有卡从卡组顶送入休息室'
      : event.refreshCount
        ? `从卡组顶累计送入休息室 ${count} 张卡`
        : `将卡组顶 ${count} 张卡送入休息室`,
  ];
  if (count > 0 && event.requestedMillCount !== undefined && count < event.requestedMillCount) {
    parts.push(`原定 ${event.requestedMillCount} 张`);
  }
  if (event.refreshCount) parts.push(`期间卡组刷新 ${event.refreshCount} 次`);
  return parts.join('，');
}

function formatDiscardLookTopSelectSummaryDetail(input: {
  readonly summaryStatus: 'STARTED' | 'COMPLETED';
  readonly requestedInspectCount: number | null;
  readonly actualInspectedCount: number | null;
  readonly selectedCount: number;
  readonly noSelectedCards: boolean;
  readonly waitingRoomCardCount: number | null;
}): string {
  const inspectCount = input.requestedInspectCount ?? input.actualInspectedCount;
  const parts: string[] = [];
  if (inspectCount !== null) {
    parts.push(`检视卡组顶 ${inspectCount} 张`);
  }
  if (input.summaryStatus === 'STARTED') {
    parts.push('处理中');
  } else if (input.noSelectedCards || input.selectedCount === 0) {
    parts.push('未加入');
  } else {
    parts.push(`加入 ${input.selectedCount} 张卡`);
  }
  if (
    input.summaryStatus === 'COMPLETED' &&
    input.waitingRoomCardCount !== null &&
    input.waitingRoomCardCount > 0
  ) {
    parts.push(`余下 ${input.waitingRoomCardCount} 张放置入休息室`);
  }
  return parts.join('，');
}

function formatArrangeInspectedDeckTopSummaryDetail(input: {
  readonly summaryStatus: 'STARTED' | 'COMPLETED';
  readonly requestedInspectCount: number | null;
  readonly actualInspectedCount: number | null;
  readonly topDeckCount: number;
  readonly noTopDeckCards: boolean;
  readonly waitingRoomCardCount: number | null;
}): string {
  const inspectCount = input.actualInspectedCount ?? input.requestedInspectCount;
  const parts: string[] = [];
  if (inspectCount !== null) {
    parts.push(`检视卡组顶 ${inspectCount} 张`);
  }
  if (input.summaryStatus === 'STARTED') {
    parts.push('排序中');
  } else if (input.topDeckCount > 0) {
    parts.push(`按顺序放回卡组顶 ${input.topDeckCount} 张`);
  } else if (input.noTopDeckCards) {
    parts.push('未放回卡组顶');
  }
  if (
    input.summaryStatus === 'COMPLETED' &&
    input.waitingRoomCardCount !== null &&
    input.waitingRoomCardCount > 0
  ) {
    parts.push(`余下 ${input.waitingRoomCardCount} 张放置入休息室`);
  }
  return parts.join('，');
}

function formatSingleInspectionResultAction(event: PublicEvent, count: number): string {
  const toZone = getMoveTo(event)?.zone;
  if (toZone === ZoneType.HAND) {
    return `从检视结果加入 ${count} 张手牌`;
  }
  if (toZone === ZoneType.WAITING_ROOM) {
    return `将检视结果 ${count} 张放置入休息室`;
  }
  if (toZone === ZoneType.MAIN_DECK || toZone === ZoneType.ENERGY_DECK) {
    return `将 ${count} 张检视牌放回卡组`;
  }
  return `处理 ${count} 张检视牌`;
}

function summarizeInspectionDestinations(events: readonly PublicEvent[]): readonly string[] {
  const counts = new Map<string, number>();
  const labels = new Map<string, string>();

  for (const event of events) {
    const toZone = getMoveTo(event)?.zone ?? 'UNKNOWN';
    counts.set(toZone, (counts.get(toZone) ?? 0) + getPublicEventCardCount(event));
    labels.set(toZone, formatInspectionDestinationLabel(toZone));
  }

  return [...counts.entries()].map(([zone, count]) => `${count} 张${labels.get(zone) ?? '移动'}`);
}

function formatInspectionDestinationLabel(zone: string): string {
  switch (zone) {
    case ZoneType.HAND:
      return '加入手牌';
    case ZoneType.WAITING_ROOM:
      return '放置入休息室';
    case ZoneType.MAIN_DECK:
    case ZoneType.ENERGY_DECK:
      return '放回卡组';
    case ZoneType.RESOLUTION_ZONE:
      return '移至解决区';
    default:
      return `移动到${formatZoneName(zone)}`;
  }
}

function formatActionTitle(
  event: PublicEvent,
  action: string,
  input: {
    readonly subjectSeat?: Seat;
    readonly options: PublicBattleLogFormatterOptions;
  }
): string {
  if (event.source === 'SYSTEM') {
    const subject = input.subjectSeat ? formatSeatName(input.subjectSeat, input.options) : null;
    return subject ? `规则处理：${subject}${action}` : `规则处理：${action}`;
  }
  const subject = input.subjectSeat ? formatSeatName(input.subjectSeat, input.options) : '未知玩家';
  return `${subject} ${action}`;
}

function formatMovePathDetail(
  event: PublicEvent,
  options: PublicBattleLogFormatterOptions
): string | null {
  const from = getMoveFrom(event);
  const to = getMoveTo(event);
  if (!from && !to) {
    return null;
  }
  return `来源：${formatZoneRef(from, options)} -> ${formatZoneRef(to, options)}`;
}

function getMoveFrom(event: PublicEvent): PublicZoneRef | undefined {
  if (event.type === 'CardMovedPublic' || event.type === 'CardRevealedAndMoved') {
    return event.from;
  }
  if (event.type === 'CardRevealed') {
    return event.from;
  }
  return undefined;
}

function getMoveTo(event: PublicEvent): PublicZoneRef | undefined {
  if (event.type === 'CardMovedPublic' || event.type === 'CardRevealedAndMoved') {
    return event.to;
  }
  return undefined;
}

function getMoveOwnerSeat(event: PublicEvent): Seat | undefined {
  return getMoveTo(event)?.ownerSeat ?? getMoveFrom(event)?.ownerSeat;
}

function getEventSubjectSeat(event: PublicEvent): Seat | undefined {
  if (
    isCardMoveLikeEvent(event) &&
    event.to?.zone === ZoneType.ENERGY_ZONE &&
    event.from?.zone === ZoneType.ENERGY_DECK &&
    event.to.ownerSeat
  ) {
    return event.to.ownerSeat;
  }
  // 公开展示可由对手推进。回手明细的主语是获得这张卡的玩家。
  if (
    isCardMoveLikeEvent(event) &&
    event.from?.zone === ZoneType.WAITING_ROOM &&
    event.to?.zone === ZoneType.HAND &&
    event.to.ownerSeat &&
    event.from.ownerSeat === event.to.ownerSeat
  )
    return event.to.ownerSeat;
  if (event.actorSeat) {
    return event.actorSeat;
  }
  if (event.type === 'DeckRefreshed') {
    return event.ownerSeat;
  }
  if (event.type === 'CardsInspectedSummary') {
    return event.ownerSeat;
  }
  if (event.type === 'WindowStatusChanged') {
    return event.actingSeat ?? event.waitingSeats[0];
  }
  return getMoveOwnerSeat(event);
}

function isCardMoveLikeEvent(
  event: PublicEvent
): event is Extract<PublicEvent, { type: 'CardMovedPublic' | 'CardRevealedAndMoved' }> {
  return event.type === 'CardMovedPublic' || event.type === 'CardRevealedAndMoved';
}

function isDeckToWaitingRoomMove(
  event: Extract<PublicEvent, { type: 'CardMovedPublic' | 'CardRevealedAndMoved' }>
): boolean {
  return event.from?.zone === ZoneType.MAIN_DECK && event.to?.zone === ZoneType.WAITING_ROOM;
}

function isHiddenDeckToInspectionMove(
  event: PublicEvent
): event is Extract<PublicEvent, { type: 'CardMovedPublic' }> {
  return (
    event.type === 'CardMovedPublic' &&
    !event.card &&
    (event.from?.zone === ZoneType.MAIN_DECK || event.from?.zone === ZoneType.ENERGY_DECK) &&
    event.to?.zone === ZoneType.INSPECTION_ZONE
  );
}

function isInspectionResultMove(event: PublicEvent): boolean {
  return isCardMoveLikeEvent(event) && getMoveFrom(event)?.zone === ZoneType.INSPECTION_ZONE;
}

function isSameHiddenInspectionMove(left: PublicEvent, right: PublicEvent): boolean {
  return (
    isHiddenDeckToInspectionMove(left) &&
    isHiddenDeckToInspectionMove(right) &&
    left.matchId === right.matchId &&
    left.inspectionSummaryId === right.inspectionSummaryId &&
    left.source === right.source &&
    left.actorSeat === right.actorSeat &&
    sameZoneRef(left.from, right.from) &&
    sameZoneRef(left.to, right.to)
  );
}

function isSameInspectionResultContext(left: PublicEvent, right: PublicEvent): boolean {
  return (
    isInspectionResultMove(left) &&
    isInspectionResultMove(right) &&
    left.matchId === right.matchId &&
    (left.type === 'CardMovedPublic' ? left.inspectionSummaryId : undefined) ===
      (right.type === 'CardMovedPublic' ? right.inspectionSummaryId : undefined) &&
    left.source === right.source &&
    left.actorSeat === right.actorSeat &&
    getMoveFrom(left)?.ownerSeat === getMoveFrom(right)?.ownerSeat
  );
}

function canMergeMoveEvents(left: PublicEvent, right: PublicEvent): boolean {
  return (
    isCardMoveLikeEvent(left) &&
    isCardMoveLikeEvent(right) &&
    !(right.type === 'CardMovedPublic' && right.successLiveCount !== undefined) &&
    left.matchId === right.matchId &&
    left.movementBatchId === right.movementBatchId &&
    (left.type === 'CardMovedPublic' ? left.inspectionSummaryId : undefined) ===
      (right.type === 'CardMovedPublic' ? right.inspectionSummaryId : undefined) &&
    !isInspectionResultMove(left) &&
    !isInspectionResultMove(right) &&
    !isHiddenDeckToInspectionMove(left) &&
    !isHiddenDeckToInspectionMove(right) &&
    left.source === right.source &&
    left.actorSeat === right.actorSeat &&
    sameZoneRef(getMoveFrom(left), getMoveFrom(right)) &&
    sameZoneRef(getMoveTo(left), getMoveTo(right))
  );
}

function isHardGroupingBoundary(event: PublicEvent): boolean {
  return (
    event.type === 'PhaseStarted' ||
    event.type === 'SubPhaseStarted' ||
    event.type === 'WindowStatusChanged' ||
    event.type === 'PlayerDeclared' ||
    event.type === 'DeckRefreshed' ||
    event.type === 'CardEffectSummary'
  );
}

function sameZoneRef(left?: PublicZoneRef, right?: PublicZoneRef): boolean {
  return (
    left?.zone === right?.zone && left?.ownerSeat === right?.ownerSeat && left?.slot === right?.slot
  );
}

function formatSeqLabel(seqs: readonly number[]): string {
  const sortedSeqs = [...new Set(seqs)].sort((left, right) => left - right);
  const ranges: string[] = [];
  let rangeStart = sortedSeqs[0]!;
  let previous = sortedSeqs[0]!;

  for (const seq of sortedSeqs.slice(1)) {
    if (seq === previous + 1) {
      previous = seq;
      continue;
    }
    ranges.push(rangeStart === previous ? String(rangeStart) : `${rangeStart}-${previous}`);
    rangeStart = seq;
    previous = seq;
  }

  ranges.push(rangeStart === previous ? String(rangeStart) : `${rangeStart}-${previous}`);
  return ranges.join('/');
}

function formatZoneRef(
  ref: PublicZoneRef | undefined,
  options: PublicBattleLogFormatterOptions
): string {
  if (!ref) {
    return '未知区域';
  }
  const owner = ref.ownerSeat ? formatZoneOwnerLabel(ref.ownerSeat, options) : '';
  return `${owner}${formatZoneName(ref.zone)}`;
}

function formatZoneName(zone: string): string {
  return getBattleLogZoneName(zone) ?? '未知区域';
}

function formatZoneOwnerLabel(seat: Seat, options: PublicBattleLogFormatterOptions): string {
  if (options.viewerSeat) {
    return seat === options.viewerSeat ? '你的' : '对手的';
  }
  return seat === 'FIRST' ? '先攻' : '后攻';
}

function formatSeatName(seat: Seat, options: PublicBattleLogFormatterOptions): string {
  const label = options.getSeatLabel(seat).trim();
  if (label && label !== seat) {
    return label;
  }
  return seat === 'FIRST' ? '先攻' : '后攻';
}
