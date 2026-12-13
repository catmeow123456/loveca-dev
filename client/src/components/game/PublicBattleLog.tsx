import { PresentationImage } from '@/components/excel/PresentationRoot';
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowDown, Info, ScrollText, X } from 'lucide-react';
import { useGameStore } from '@/store/gameStore';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import {
  formatPublicBattleLogEvents,
  type PublicBattleLogCardGroupView,
  type PublicBattleLogCardView,
  type PublicBattleLogEffectSummaryView,
  type PublicBattleLogFilter,
} from '@/lib/publicBattleLogFormatter';
import {
  captureLogPosition,
  restoreLogPosition,
  type LogPosition,
} from '@/lib/publicBattleLogReading';
import { cn } from '@/lib/utils';

interface PublicBattleLogContentProps {
  readonly active?: boolean;
}

export const PublicBattleLogButton = memo(function PublicBattleLogButton() {
  const canShowPublicBattleLog = useGameStore(
    (s) => s.getBattleSurfaceCapabilities().authority === 'REMOTE'
  );
  const unreadCount = useGameStore((s) => s.publicBattleLog.unreadCount);
  const isOpen = useGameStore((s) => s.publicBattleLog.isPanelOpen);
  const setOpen = useGameStore((s) => s.setPublicBattleLogPanelOpen);

  if (!canShowPublicBattleLog) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => setOpen(!isOpen)}
      className="battle-toolbar-control button-ghost relative inline-flex min-h-11 items-center justify-center gap-2 px-3"
      aria-label="对局日志"
      aria-expanded={isOpen}
      aria-controls="public-battle-log-panel"
      title="对局日志"
    >
      <ScrollText size={16} />
      <span className="hidden text-sm font-semibold sm:inline">对局日志</span>
      {unreadCount > 0 && (
        <span className="absolute -right-1.5 top-0 min-w-5 rounded-full bg-[var(--semantic-error)] px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-white shadow">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
});

export const PublicBattleLogPanel = memo(function PublicBattleLogPanel({
  docked,
}: {
  docked: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const canShowPublicBattleLog = useGameStore(
    (s) => s.getBattleSurfaceCapabilities().authority === 'REMOTE'
  );
  const isOpen = useGameStore((s) => s.publicBattleLog.isPanelOpen);
  const eventCount = useGameStore((s) => s.publicBattleLog.events.length);
  const setOpen = useGameStore((s) => s.setPublicBattleLogPanelOpen);

  if (!canShowPublicBattleLog || !isOpen) {
    return null;
  }

  return (
    <motion.aside
      id="public-battle-log-panel"
      role="region"
      aria-label="对局日志"
      data-docked={docked}
      initial={{ opacity: 0, x: docked ? 0 : -16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -16 }}
      transition={{ duration: reduceMotion ? 0 : 0.18 }}
      className="battle-side-panel overflow-hidden"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <ScrollText size={16} className="text-[var(--accent-primary)]" />
          <span className="truncate text-sm font-bold text-[var(--text-primary)]">对局日志</span>
          <span className="text-xs text-[var(--text-muted)]">{eventCount} 条公开事件</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="button-icon h-8 w-8 shrink-0"
          aria-label="关闭对局日志"
          title="关闭"
        >
          <X size={15} />
        </button>
      </div>
      <PublicBattleLogContent active={isOpen} />
    </motion.aside>
  );
});

export const PublicBattleLogContent = memo(function PublicBattleLogContent({
  active = true,
}: PublicBattleLogContentProps) {
  const matchId = useGameStore((s) => s.publicBattleLog.matchId);
  return active ? <BattleLogList key={matchId} /> : null;
});

function BattleLogList() {
  const events = useGameStore((s) => s.publicBattleLog.events);
  const historyIncomplete = useGameStore((s) => s.publicBattleLog.historyIncomplete);
  const isOpen = useGameStore((s) => s.publicBattleLog.isPanelOpen);
  const setFollowing = useGameStore((s) => s.setPublicBattleLogFollowing);
  const hasUnread = useGameStore((s) => s.publicBattleLog.unreadCount > 0);
  const loadState = useGameStore((s) => s.publicBattleLog.loadState);
  const error = useGameStore((s) => s.publicBattleLog.error);
  const getCardData = useGameStore((s) => s.getCardData);
  const getCardImagePath = useGameStore((s) => s.getCardImagePath);
  const getPlayerIdentityForSeat = useGameStore((s) => s.getPlayerIdentityForSeat);
  const viewerSeat = useGameStore((s) => s.playerViewState?.match.viewerSeat ?? null);
  const setCardDetail = useGameStore((s) => s.setCardDetail);
  const shouldUseHoverPreview = useMediaQuery('(min-width: 1024px)');
  const [filter, setFilter] = useState<PublicBattleLogFilter>('KEY');
  const [expandedEventIds, setExpandedEventIds] = useState<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);
  const position = useRef<LogPosition | null>(null);
  const restoredTop = useRef<number | null>(null);
  const [readingHistory, setReadingHistory] = useState(false);

  const items = useMemo(
    () =>
      formatPublicBattleLogEvents(events, {
        filter,
        getCardData,
        getSeatLabel: (seat) => getPlayerIdentityForSeat(seat)?.name ?? seat,
        viewerSeat,
      }),
    [events, filter, getCardData, getPlayerIdentityForSeat, viewerSeat]
  );

  // 移动端抽屉可能先挂载再打开，独立的公开记录页不依赖抽屉状态。
  useLayoutEffect(() => {
    if (isOpen) setFollowing(!readingHistory);
  }, [isOpen, readingHistory, setFollowing]);

  useLayoutEffect(() => {
    const view = scrollRef.current;
    if (!view) return;
    const restore = () => {
      view.scrollTop = restoreLogPosition(view, items, position.current);
      restoredTop.current = view.scrollTop;
    };
    restore();
    const observer = new ResizeObserver(restore);
    observer.observe(view);
    return () => observer.disconnect();
  }, [items, expandedEventIds, error, historyIncomplete]);

  const trackScroll = () => {
    const view = scrollRef.current;
    if (!view || view.scrollTop === restoredTop.current) return;
    restoredTop.current = null;
    position.current = captureLogPosition(view, items);
    setReadingHistory(position.current !== null);
  };

  const returnToLatest = () => {
    const view = scrollRef.current;
    if (!view) return;
    position.current = null;
    setReadingHistory(false);
    view.scrollTop = view.scrollHeight;
    view.focus({ preventScroll: true });
  };

  const showPublicEventCard = (card: PublicBattleLogCardView): void => {
    setCardDetail({
      kind: 'public-event-card',
      cardCode: card.cardCode,
      publicObjectId: card.publicObjectId,
    });
  };
  const hidePublicEventCard = (): void => {
    setCardDetail(null);
  };
  const publicEventCardInteraction = {
    shouldUseHoverPreview,
    showCard: showPublicEventCard,
    hideCard: hidePublicEventCard,
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] px-3 py-2">
        <div
          role="group"
          aria-label="日志筛选"
          className="inline-flex rounded border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-surface)_70%,transparent)] p-0.5"
        >
          {(['KEY', 'ALL'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                'min-h-8 rounded px-2.5 text-xs font-semibold transition-colors',
                filter === value
                  ? 'bg-[var(--accent-primary)] text-[var(--brand-card-white)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {value === 'KEY' ? '关键' : '全部'}
            </button>
          ))}
        </div>
        <span className="text-xs text-[var(--text-muted)]">{items.length} 行</span>
        {readingHistory && (
          <div className="ml-auto flex items-center gap-1.5">
            <span role="status" className="text-[11px] font-semibold text-[var(--accent-primary)]">
              {isOpen && hasUnread ? '有新事件' : ''}
            </span>
            <button
              type="button"
              className="inline-flex min-h-9 items-center gap-1 rounded bg-[var(--accent-primary)] px-2 text-xs font-semibold text-[var(--brand-card-white)]"
              onClick={returnToLatest}
            >
              <ArrowDown size={14} aria-hidden />
              回到最新
            </button>
          </div>
        )}
      </div>

      {historyIncomplete && (
        <div
          role="status"
          className="flex shrink-0 items-center gap-1.5 border-b border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
        >
          <Info size={14} aria-hidden />
          历史日志不完整，部分公开事件未载入
        </div>
      )}
      <div
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label="日志内容"
        onScroll={trackScroll}
        className="cute-scrollbar relative min-h-0 flex-1 space-y-2 overflow-y-auto p-2 [overflow-anchor:none]"
      >
        {items.map((item) => {
          const expanded = expandedEventIds.has(item.id);
          const visibleCardGroups = item.cardGroups.slice(0, 3);
          const visibleGroupedCardCount = visibleCardGroups.reduce(
            (total, group) => total + group.count,
            0
          );
          const hiddenPublicCardCount = expanded ? 0 : item.cards.length - visibleGroupedCardCount;
          const showCardArea =
            !item.effectSummary && (item.cards.length > 0 || item.hiddenCardCount > 0);

          return (
            <div
              key={item.id}
              data-seq={item.seq}
              data-end-seq={item.endSeq}
              className="rounded-md border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-surface)_74%,transparent)] p-2"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-normal text-[var(--text-muted)]">
                  #{item.seqLabel}
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">
                  {new Date(item.timestamp).toLocaleTimeString('zh-CN', {
                    hour12: false,
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
              <div className="line-clamp-2 text-xs font-semibold leading-snug text-[var(--text-primary)]">
                {item.title}
              </div>
              {item.detail && (
                <div className="mt-1 text-[11px] leading-snug text-[var(--text-muted)]">
                  {item.detail}
                </div>
              )}
              {item.effectSummary && (
                <PublicBattleLogEffectSummary
                  summary={item.effectSummary}
                  getCardImagePath={getCardImagePath}
                  interaction={publicEventCardInteraction}
                />
              )}
              {showCardArea && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {expanded
                    ? item.cards.map((card) => (
                        <PublicBattleLogCardChip
                          key={`${item.id}:${card.publicObjectId}`}
                          card={card}
                          imagePath={getCardImagePath(card.cardCode)}
                          interaction={publicEventCardInteraction}
                        />
                      ))
                    : visibleCardGroups.map((group) => (
                        <PublicBattleLogCardGroupChip
                          key={`${item.id}:group:${group.id}`}
                          group={group}
                          imagePath={getCardImagePath(group.cardCode)}
                          onOpen={() => {
                            if (group.count > 1 || item.cardGroups.length > 3) {
                              setExpandedEventIds((previous) => {
                                const next = new Set(previous);
                                next.add(item.id);
                                return next;
                              });
                              return;
                            }
                            const card = group.cards[0];
                            if (!card) {
                              return;
                            }
                            if (!shouldUseHoverPreview) {
                              showPublicEventCard(card);
                            }
                          }}
                          interaction={publicEventCardInteraction}
                        />
                      ))}
                  {item.hiddenCardCount > 0 && (
                    <span className="inline-flex min-h-8 items-center rounded border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_34%,transparent)] px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)]">
                      身份未公开{item.hiddenCardCount > 1 ? ` ×${item.hiddenCardCount}` : ''}
                    </span>
                  )}
                  {hiddenPublicCardCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedEventIds((previous) => {
                          const next = new Set(previous);
                          next.add(item.id);
                          return next;
                        })
                      }
                      className="min-h-9 rounded border border-[var(--border-subtle)] px-2 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      另有 {hiddenPublicCardCount} 张
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {items.length === 0 && (
          <div className="py-8 text-center text-sm text-[var(--text-muted)]">
            {loadState === 'loading'
              ? '正在读取公开日志'
              : filter === 'KEY'
                ? '暂无关键公开事件'
                : '暂无公开日志'}
          </div>
        )}
        {loadState === 'error' && error && (
          <div className="rounded border border-[color:color-mix(in_srgb,var(--semantic-error)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--semantic-error)_12%,transparent)] p-2 text-xs text-[var(--semantic-error)]">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}

interface PublicEventCardInteraction {
  readonly shouldUseHoverPreview: boolean;
  readonly showCard: (card: PublicBattleLogCardView) => void;
  readonly hideCard: () => void;
}

function PublicBattleLogEffectSummary({
  summary,
  getCardImagePath,
  interaction,
}: {
  readonly summary: PublicBattleLogEffectSummaryView;
  readonly getCardImagePath: (cardCode: string) => string;
  readonly interaction: PublicEventCardInteraction;
}) {
  const sourceCard = summary.sourceCard;
  const hasDiscardCost =
    summary.discardedCostCards.length > 0 || summary.hiddenDiscardedCostCardCount > 0;
  const selectedCardCount = summary.selectedCards.length + summary.hiddenSelectedCardCount;
  const hasSelectedCards = selectedCardCount > 0;
  const inspectCount = summary.actualInspectedCount ?? summary.requestedInspectCount;

  return (
    <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5">
      {summary.sentSourceToWaitingRoom && (
        <PublicBattleLogSummaryStepLabel>费用</PublicBattleLogSummaryStepLabel>
      )}
      {sourceCard ? (
        <PublicBattleLogCardThumb
          card={sourceCard}
          imagePath={getCardImagePath(sourceCard.cardCode)}
          interaction={interaction}
        />
      ) : (
        <span className="inline-flex h-12 w-9 items-center justify-center rounded border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_34%,transparent)] text-[9px] font-semibold text-[var(--text-muted)]">
          来源
        </span>
      )}
      {summary.draw ? (
        <>
          {summary.sourceOrientationCost === 'WAITING' && (
            <PublicBattleLogSummaryStepLabel>费用 · 待机</PublicBattleLogSummaryStepLabel>
          )}
          {summary.draw.count > 0 && (
            <PublicBattleLogSummaryStepLabel>
              → 抽 {summary.draw.count} 张
            </PublicBattleLogSummaryStepLabel>
          )}
          {(summary.draw.discardedCards.length > 0 || summary.draw.hiddenDiscardedCount > 0) && (
            <PublicBattleLogSummaryStepLabel>→ 弃置</PublicBattleLogSummaryStepLabel>
          )}
          {summary.draw.discardedCards.map((card) => (
            <PublicBattleLogCardThumb
              key={`discard-result:${card.publicObjectId}`}
              card={card}
              imagePath={getCardImagePath(card.cardCode)}
              interaction={interaction}
            />
          ))}
          {summary.draw.hiddenDiscardedCount > 0 && (
            <PublicBattleLogHiddenCardBadge count={summary.draw.hiddenDiscardedCount} />
          )}
        </>
      ) : summary.kind === 'DIRECT_MILL_TOP' ? (
        summary.milledCards.length > 0 && (
          <>
            <PublicBattleLogSummaryStepLabel>→ 休息室</PublicBattleLogSummaryStepLabel>
            {summary.milledCards.map((card) => (
              <PublicBattleLogCardThumb
                key={`milled:${card.publicObjectId}`}
                card={card}
                imagePath={getCardImagePath(card.cardCode)}
                interaction={interaction}
              />
            ))}
          </>
        )
      ) : summary.kind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND' ||
        summary.kind === 'ARRANGE_INSPECTED_DECK_TOP' ? (
        <>
          {summary.sourceOrientationCost === 'WAITING' && (
            <PublicBattleLogSummaryStepLabel>→ 待机</PublicBattleLogSummaryStepLabel>
          )}
          {summary.kind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND' && hasDiscardCost && (
            <>
              <PublicBattleLogSummaryStepLabel>→ 弃置</PublicBattleLogSummaryStepLabel>
              {summary.discardedCostCards.map((card) => (
                <PublicBattleLogCardThumb
                  key={`discard:${card.publicObjectId}`}
                  card={card}
                  imagePath={getCardImagePath(card.cardCode)}
                  interaction={interaction}
                />
              ))}
              {summary.hiddenDiscardedCostCardCount > 0 && (
                <PublicBattleLogHiddenCardBadge count={summary.hiddenDiscardedCostCardCount} />
              )}
            </>
          )}
          <PublicBattleLogSummaryStepLabel>
            → {inspectCount !== null ? `检视 ${inspectCount} 张` : '检视卡组顶'}
          </PublicBattleLogSummaryStepLabel>
          {summary.summaryStatus === 'STARTED' ? (
            <span className="inline-flex min-h-8 items-center rounded border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_34%,transparent)] px-2 text-[11px] font-semibold text-[var(--text-muted)]">
              {summary.kind === 'ARRANGE_INSPECTED_DECK_TOP' ? '排序中' : '处理中'}
            </span>
          ) : summary.kind === 'ARRANGE_INSPECTED_DECK_TOP' ? (
            <>
              {hasSelectedCards ? (
                <>
                  <PublicBattleLogSummaryStepLabel>
                    -&gt; 按顺序放回卡组顶{selectedCardCount}张
                  </PublicBattleLogSummaryStepLabel>
                  {summary.selectedCards.map((card) => (
                    <PublicBattleLogCardThumb
                      key={`top:${card.publicObjectId}`}
                      card={card}
                      imagePath={getCardImagePath(card.cardCode)}
                      interaction={interaction}
                    />
                  ))}
                  {summary.hiddenSelectedCardCount > 0 && (
                    <PublicBattleLogHiddenCardBadge count={summary.hiddenSelectedCardCount} />
                  )}
                </>
              ) : (
                summary.noSelectedCards && (
                  <PublicBattleLogSummaryStepLabel>
                    -&gt; 未放回卡组顶
                  </PublicBattleLogSummaryStepLabel>
                )
              )}
              {summary.waitingRoomCardCount !== null && summary.waitingRoomCardCount > 0 && (
                <span className="inline-flex min-h-7 items-center rounded border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_24%,transparent)] px-2 text-[11px] font-semibold text-[var(--text-muted)]">
                  余下{summary.waitingRoomCardCount}张入休息室
                </span>
              )}
            </>
          ) : (
            <>
              {hasSelectedCards ? (
                <span className="inline-flex max-w-full flex-wrap items-center gap-1.5">
                  <PublicBattleLogSummaryStepLabel>→ 入手</PublicBattleLogSummaryStepLabel>
                  {summary.selectedCards.map((card) => (
                    <PublicBattleLogCardThumb
                      key={`selected:${card.publicObjectId}`}
                      card={card}
                      imagePath={getCardImagePath(card.cardCode)}
                      interaction={interaction}
                    />
                  ))}
                  {summary.hiddenSelectedCardCount > 0 && (
                    <PublicBattleLogHiddenCardBadge count={summary.hiddenSelectedCardCount} />
                  )}
                </span>
              ) : (
                summary.noSelectedCards && (
                  <PublicBattleLogSummaryStepLabel>→ 未加入</PublicBattleLogSummaryStepLabel>
                )
              )}
              {summary.waitingRoomCardCount !== null && summary.waitingRoomCardCount > 0 && (
                <span className="inline-flex min-h-7 items-center rounded border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_24%,transparent)] px-2 text-[11px] font-semibold text-[var(--text-muted)]">
                  {hasSelectedCards ? '余下' : '全部'} {summary.waitingRoomCardCount} 张入休息室
                </span>
              )}
            </>
          )}
        </>
      ) : (
        <>
          {(summary.recoveredCards.length > 0 || summary.hiddenRecoveredCardCount > 0) && (
            <PublicBattleLogSummaryStepLabel>
              {summary.recoveredSourceOnly ? '→ 回收自身' : '→ 回收'}
            </PublicBattleLogSummaryStepLabel>
          )}
          {!summary.recoveredSourceOnly &&
            summary.recoveredCards.map((card) => (
              <PublicBattleLogCardThumb
                key={card.publicObjectId}
                card={card}
                imagePath={getCardImagePath(card.cardCode)}
                interaction={interaction}
              />
            ))}
          {summary.hiddenRecoveredCardCount > 0 && (
            <PublicBattleLogHiddenCardBadge count={summary.hiddenRecoveredCardCount} />
          )}
          {summary.activatedEnergyCount > 0 && (
            <PublicBattleLogSummaryStepLabel>
              激活 {summary.activatedEnergyCount} 张能量
            </PublicBattleLogSummaryStepLabel>
          )}
        </>
      )}
    </div>
  );
}

function PublicBattleLogSummaryStepLabel({ children }: { readonly children: ReactNode }) {
  return (
    <span className="inline-flex min-h-7 items-center rounded border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_28%,transparent)] px-2 text-[11px] font-bold text-[var(--text-secondary)]">
      {children}
    </span>
  );
}

function PublicBattleLogHiddenCardBadge({ count }: { readonly count: number }) {
  return (
    <span className="inline-flex h-12 min-w-9 items-center justify-center rounded border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_34%,transparent)] px-1 text-center text-[9px] font-semibold leading-tight text-[var(--text-muted)]">
      身份未公开{count > 1 ? ` ×${count}` : ''}
    </span>
  );
}

function PublicBattleLogCardThumb({
  card,
  imagePath,
  interaction,
}: {
  readonly card: PublicBattleLogCardView;
  readonly imagePath: string;
  readonly interaction: PublicEventCardInteraction;
}) {
  return (
    <button
      type="button"
      onMouseEnter={() => {
        if (interaction.shouldUseHoverPreview) {
          interaction.showCard(card);
        }
      }}
      onMouseLeave={() => {
        if (interaction.shouldUseHoverPreview) {
          interaction.hideCard();
        }
      }}
      onFocus={() => {
        if (interaction.shouldUseHoverPreview) {
          interaction.showCard(card);
        }
      }}
      onBlur={() => {
        if (interaction.shouldUseHoverPreview) {
          interaction.hideCard();
        }
      }}
      onClick={() => {
        if (!interaction.shouldUseHoverPreview) {
          interaction.showCard(card);
        }
      }}
      className="group h-12 w-9 overflow-hidden rounded border border-[var(--border-default)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_48%,transparent)] transition hover:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
      title={card.label}
      aria-label={card.label}
    >
      <PresentationImage
        src={imagePath}
        alt=""
        className="h-full w-full object-cover transition group-hover:scale-105"
        draggable={false}
      />
    </button>
  );
}

function PublicBattleLogCardGroupChip({
  group,
  imagePath,
  onOpen,
  interaction,
}: {
  readonly group: PublicBattleLogCardGroupView;
  readonly imagePath: string;
  readonly onOpen: () => void;
  readonly interaction: PublicEventCardInteraction;
}) {
  const previewCard = group.cards[0] ?? null;

  return (
    <button
      type="button"
      onClick={onOpen}
      onMouseEnter={() => {
        if (interaction.shouldUseHoverPreview && previewCard) {
          interaction.showCard(previewCard);
        }
      }}
      onMouseLeave={() => {
        if (interaction.shouldUseHoverPreview) {
          interaction.hideCard();
        }
      }}
      onFocus={() => {
        if (interaction.shouldUseHoverPreview && previewCard) {
          interaction.showCard(previewCard);
        }
      }}
      onBlur={() => {
        if (interaction.shouldUseHoverPreview) {
          interaction.hideCard();
        }
      }}
      className="min-h-10 max-w-full rounded border border-[var(--border-default)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_48%,transparent)] px-1.5 py-1 text-left text-[11px] leading-tight transition hover:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
    >
      <span className="flex max-w-[15rem] items-center gap-1.5 overflow-hidden">
        <span className="h-8 w-6 shrink-0 overflow-hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-overlay)]">
          <PresentationImage
            src={imagePath}
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-[var(--text-muted)]">
            {group.cardCode}
          </span>
          <span className="block truncate font-bold text-[var(--text-primary)]">
            「{group.name}」
          </span>
        </span>
        {group.count > 1 && (
          <span className="shrink-0 font-bold text-[var(--accent-primary)]">×{group.count}</span>
        )}
      </span>
    </button>
  );
}

function PublicBattleLogCardChip({
  card,
  imagePath,
  interaction,
}: {
  readonly card: PublicBattleLogCardView;
  readonly imagePath: string;
  readonly interaction: PublicEventCardInteraction;
}) {
  return (
    <button
      type="button"
      onMouseEnter={() => {
        if (interaction.shouldUseHoverPreview) {
          interaction.showCard(card);
        }
      }}
      onMouseLeave={() => {
        if (interaction.shouldUseHoverPreview) {
          interaction.hideCard();
        }
      }}
      onFocus={() => {
        if (interaction.shouldUseHoverPreview) {
          interaction.showCard(card);
        }
      }}
      onBlur={() => {
        if (interaction.shouldUseHoverPreview) {
          interaction.hideCard();
        }
      }}
      onClick={() => {
        if (!interaction.shouldUseHoverPreview) {
          interaction.showCard(card);
        }
      }}
      className="min-h-10 max-w-full rounded border border-[var(--border-default)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_48%,transparent)] px-1.5 py-1 text-left text-[11px] leading-tight transition hover:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
    >
      <span className="flex max-w-[15rem] items-center gap-1.5 overflow-hidden">
        <span className="h-8 w-6 shrink-0 overflow-hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-overlay)]">
          <PresentationImage
            src={imagePath}
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-[var(--text-muted)]">
            {card.cardCode}
          </span>
          <span className="block truncate font-bold text-[var(--text-primary)]">
            「{card.name}」
          </span>
        </span>
      </span>
    </button>
  );
}

export default PublicBattleLogPanel;
