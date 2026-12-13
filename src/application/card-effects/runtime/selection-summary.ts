import type { GameState } from '../../../domain/entities/game.js';
import type { EnergyActivationBasis, RecoveryOutcome } from '../../../online/types.js';

const selectionNames = {
  DRAW_THEN_DISCARD: 'draw',
  RECOVER_FROM_WAITING_ROOM: 'recover',
  SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM: 'self-recover',
} as const;
type SelectionKind = keyof typeof selectionNames;
type RecoverySelection = 'RECOVER_FROM_WAITING_ROOM' | 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM';

interface RecoveryResult {
  readonly recoveredCardIds: readonly string[];
  readonly recoveryOutcome: RecoveryOutcome;
  readonly noRecoveredCards: boolean;
  readonly energyActivation?: {
    readonly basis: EnergyActivationBasis;
    readonly requestedCount: number;
  };
}

/** 费用以支付结果为准。成员下方连带移动的卡不计入来源费用。 */
export function paidSourceMemberCost(
  sourceCardId: string,
  movedToWaitingRoomCardIds: readonly string[]
) {
  return movedToWaitingRoomCardIds.includes(sourceCardId)
    ? ({ sourceCost: 'SEND_SOURCE_MEMBER_TO_WAITING_ROOM' } as const)
    : {};
}

/** 关联一次选择的开始和完成，不使用候选、来源实例或内部待处理能力 ID。 */
export function startSelectionSummary<K extends SelectionKind>(game: GameState, effectKind: K) {
  return {
    effectKind,
    summaryStatus: 'STARTED',
    summaryId: `${game.gameId}:${selectionNames[effectKind]}:${game.actionSequence + 1}`,
  } as const;
}

/** 只用实际移动结果判断回收成功。独立后续效果不受回收数量限制。 */
export function completeRecoverySummary(
  metadata: Readonly<Record<string, unknown>> | undefined,
  effectKind: RecoverySelection,
  recoveredCardIds: readonly string[],
  emptyOutcome: Exclude<RecoveryOutcome, 'RECOVERED'>,
  energyActivation?: RecoveryResult['energyActivation']
) {
  return completeSelectionSummary(metadata, effectKind, {
    recoveredCardIds,
    recoveryOutcome: recoveredCardIds.length ? 'RECOVERED' : emptyOutcome,
    noRecoveredCards: recoveredCardIds.length === 0,
    ...(energyActivation ? { energyActivation } : {}),
  });
}

/** 共享收尾函数也供复合效果调用。只有显式开启了该类摘要的选择才能在此完成。 */
export function completeSelectionSummary(
  metadata: Readonly<Record<string, unknown>> | undefined,
  ...[effectKind, result]: ['DRAW_THEN_DISCARD'] | [RecoverySelection, RecoveryResult]
) {
  const context = metadata?.publicEffectSummaryContext;
  if (
    !context ||
    typeof context !== 'object' ||
    !('effectKind' in context) ||
    context.effectKind !== effectKind ||
    !('summaryStatus' in context) ||
    context.summaryStatus !== 'STARTED' ||
    !('summaryId' in context) ||
    typeof context.summaryId !== 'string' ||
    !context.summaryId.trim()
  )
    return {};
  return {
    publicEffectSummary: { ...context, ...result, effectKind, summaryStatus: 'COMPLETED' },
  };
}
