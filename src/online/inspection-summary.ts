import type { CardEffectSummaryPublicEvent } from './types.js';

/** 只有双方都可见的事实。没有选牌时不推断是否存在合法目标或玩家是否主动放弃。 */
export function describePublicInspection(event: CardEffectSummaryPublicEvent): string {
  const parts: string[] = [];
  const discarded =
    (event.discardedCostCards?.length ?? 0) + (event.hiddenDiscardedCostCardCount ?? 0);
  if (event.activationCostWaived) parts.push('免付发动费用');
  if (event.sourceOrientationCost === 'WAITING') parts.push('以自身待机为费用');
  if (discarded) parts.push(`弃置 ${discarded} 张手牌支付费用`);
  const actual = event.actualInspectedCount ?? event.requestedInspectCount;
  const requested = event.requestedInspectCount;
  if (actual !== undefined) {
    const shortfall =
      requested !== undefined && requested > actual ? `（原定 ${requested} 张）` : '';
    parts.push((actual ? `检视卡组顶 ${actual} 张` : '未检视到卡') + shortfall);
  }
  if (event.summaryStatus === 'STARTED') {
    parts.push('等待选牌结算');
  } else {
    const hidden = event.hiddenSelectedCardCount ?? 0;
    const count = (event.selectedCards?.length ?? 0) + hidden;
    const visibility = hidden
      ? hidden === count
        ? '（身份未公开）'
        : `（其中 ${hidden} 张身份未公开）`
      : '';
    parts.push(count ? `将 ${count} 张卡加入手牌${visibility}` : '没有卡加入手牌');
    if (event.waitingRoomCardCount) {
      parts.push(`${count ? '余下' : '全部'} ${event.waitingRoomCardCount} 张送入休息室`);
    }
  }
  return parts.join('，');
}
