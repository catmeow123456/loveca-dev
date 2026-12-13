import type { CardEffectSummaryPublicEvent } from './types.js';

/** 面板、对局记录与 AI 使用相同的公开回收结果。 */
export function describePublicRecovery(event: CardEffectSummaryPublicEvent): string {
  if (event.summaryStatus === 'STARTED') return '等待确认休息室回收结果';
  switch (event.recoveryOutcome) {
    case 'DECLINED':
      return '选择不回收卡牌';
    case 'NO_TARGET':
      return '休息室中没有符合条件的卡';
    case 'TARGET_INVALID':
      return '所选卡已不符合条件，未加入手牌';
    default: {
      const count = event.recoveredCards.length + event.hiddenRecoveredCardCount;
      return count ? `从休息室将 ${count} 张卡加入手牌` : '未回收卡牌';
    }
  }
}
