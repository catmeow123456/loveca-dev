import type { CardEffectSummaryPublicEvent } from './types.js';
import { describeEnergyActivation } from './energy-activation-summary.js';

export function isRecoverySummary(event: CardEffectSummaryPublicEvent) {
  return (
    event.effectKind === 'RECOVER_FROM_WAITING_ROOM' ||
    event.effectKind === 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM'
  );
}

export function recoveredSourceOnly(event: CardEffectSummaryPublicEvent): boolean {
  return (
    !!event.sourceCost &&
    !!event.sourceCard &&
    event.hiddenRecoveredCardCount === 0 &&
    event.recoveredCards.length === 1 &&
    event.recoveredCards[0]?.publicObjectId === event.sourceCard.publicObjectId
  );
}

/** 面板、对局记录与 AI 使用相同的公开回收结果。 */
export function describePublicRecovery(event: CardEffectSummaryPublicEvent): string {
  const cost =
    event.sourceCost?.kind === 'SEND_SOURCE_MEMBER_TO_WAITING_ROOM'
      ? '将自身送入休息室支付费用，'
      : '';
  const result = describeRecoveryResult(event);
  const followUp = event.energyActivation
    ? `。${describeEnergyActivation(event.energyActivation)}`
    : '';
  return cost + result + followUp;
}

function describeRecoveryResult(event: CardEffectSummaryPublicEvent): string {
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
      if (recoveredSourceOnly(event)) return '再将自身回收到手牌';
      if (event.sourceCost && count) return `回收 ${count} 张卡到手牌`;
      return count ? `从休息室将 ${count} 张卡加入手牌` : '未回收卡牌';
    }
  }
}
