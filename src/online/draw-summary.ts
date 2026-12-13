import type { CardEffectSummaryPublicEvent } from './types.js';

/** 日志面板、历史记录与 AI 共用同一份公开结果，不从手牌净变化推算抽弃。 */
export function describePublicDraw(event: CardEffectSummaryPublicEvent): string {
  const draw = event.draw;
  if (!draw) return '抽牌效果';
  const parts: string[] = [];
  if (event.sourceOrientationCost === 'WAITING') parts.push('以自身待机为费用');
  if (draw.energyCost) {
    const { kind, count } = draw.energyCost;
    parts.push(
      kind === 'TAP_ACTIVE_ENERGY'
        ? `支付 ${count} 点能量`
        : `将 ${count} 张能量放回能量卡组支付费用`
    );
  }
  if (draw.requestedCount > 0) {
    const result = draw.actualCount ? `抽取 ${draw.actualCount} 张卡` : '未抽到卡';
    parts.push(result + shortfall(draw));
  }
  if (draw.discard) {
    if (event.summaryStatus === 'STARTED') parts.push('等待确认弃牌');
    else {
      const result = draw.discard.actualCount
        ? `弃置 ${draw.discard.actualCount} 张手牌`
        : '未弃置手牌';
      parts.push(result + shortfall(draw.discard));
    }
  }
  return parts.join('，');
}

function shortfall({
  requestedCount,
  actualCount,
}: {
  requestedCount: number;
  actualCount: number;
}) {
  return actualCount < requestedCount ? `（原定 ${requestedCount} 张）` : '';
}
