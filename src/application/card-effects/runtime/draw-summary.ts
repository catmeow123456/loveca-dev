import type { GameState } from '../../../domain/entities/game.js';
import { OrientationState } from '../../../shared/types/enums.js';

/** 只接受已支付的费用。不携带抽到的卡、候选手牌或内部能力实例 ID。 */
export interface DrawSummaryCosts {
  readonly sourceOrientationCost?: 'WAITING';
  readonly energyCost?: {
    readonly kind: 'TAP_ACTIVE_ENERGY' | 'RETURN_ENERGY';
    readonly count: number;
  };
}

type DrawStep = DrawSummaryCosts & { readonly requestedDrawCount: number } & (
    | { readonly effectKind: 'DRAW' }
    | {
        readonly effectKind: 'DRAW_THEN_DISCARD';
        readonly requestedDiscardCount: number;
        readonly triggerOrientation?: unknown;
      }
  );

/** 抽牌数量由动作的 drawnCardIds 决定。单步直接完成，多步把返回值保留至选牌结束。 */
export function drawSummary(game: GameState, step: DrawStep) {
  const common = {
    requestedDrawCount: step.requestedDrawCount,
    ...(step.sourceOrientationCost ? { sourceOrientationCost: step.sourceOrientationCost } : {}),
    ...(step.energyCost ? { energyCost: step.energyCost } : {}),
  };
  if (step.effectKind === 'DRAW') {
    return { ...common, effectKind: step.effectKind, summaryStatus: 'COMPLETED' } as const;
  }
  return {
    ...common,
    effectKind: step.effectKind,
    summaryStatus: 'STARTED',
    // 同一能力可能反复选择同一分支，以本次抽牌动作区分每段结算。
    summaryId: `${game.gameId}:draw:${game.actionSequence + 1}`,
    requestedDiscardCount: step.requestedDiscardCount,
    ...(step.triggerOrientation === OrientationState.WAITING
      ? { triggerOrientation: step.triggerOrientation }
      : {}),
  } as const;
}

/** 包括无手牌或目标失效时委托方自行结束选择的路径。 */
export function completeDrawDiscardSummary(
  metadata: Readonly<Record<string, unknown>> | undefined
) {
  const context = metadata?.publicEffectSummaryContext;
  if (
    !context ||
    typeof context !== 'object' ||
    !('effectKind' in context) ||
    context.effectKind !== 'DRAW_THEN_DISCARD'
  )
    return {};
  return { publicEffectSummary: { ...context, summaryStatus: 'COMPLETED' } };
}
