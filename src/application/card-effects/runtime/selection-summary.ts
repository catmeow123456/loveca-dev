import type { GameState } from '../../../domain/entities/game.js';
import type { RecoveryOutcome } from '../../../online/types.js';

const selectionNames = {
  DRAW_THEN_DISCARD: 'draw',
  RECOVER_FROM_WAITING_ROOM: 'recover',
} as const;
type SelectionKind = keyof typeof selectionNames;

/** 关联一次选择的开始和完成，不使用候选、来源实例或内部待处理能力 ID。 */
export function startSelectionSummary<K extends SelectionKind>(game: GameState, effectKind: K) {
  return {
    effectKind,
    summaryStatus: 'STARTED',
    summaryId: `${game.gameId}:${selectionNames[effectKind]}:${game.actionSequence + 1}`,
  } as const;
}

/** 共享收尾函数也供复合效果调用。只有显式开启了该类摘要的选择才能在此完成。 */
export function completeSelectionSummary(
  metadata: Readonly<Record<string, unknown>> | undefined,
  ...[effectKind, result]:
    | ['DRAW_THEN_DISCARD']
    | ['RECOVER_FROM_WAITING_ROOM', { readonly recoveryOutcome: RecoveryOutcome }]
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
