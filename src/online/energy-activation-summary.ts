import type { PublicEnergyActivation } from './types.js';

/** 条件与上限取本次结算的记录，避免按结算后的场面重新计算。 */
export function describeEnergyActivation(activation: PublicEnergyActivation): string {
  const { basis, conditionMet, requestedCount, actualCount } = activation;
  let reason: string;
  switch (basis.kind) {
    case 'SUCCESS_SCORE':
      reason = `成功区按 ${basis.score} 分计算（需 ${basis.threshold} 分）`;
      break;
    case 'SUCCESS_GROUP_COUNT':
      reason = `成功区的 ${basis.group} 卡按 ${basis.count} 张计算`;
      break;
    case 'RECOVERED_LIVE_SCORE':
      if (basis.score === null) return '未回收 LIVE，未激活能量';
      reason = basis.matchesGroup
        ? `回收的 ${basis.group} LIVE 为 ${basis.score} 分（需 ${basis.threshold} 分）`
        : `回收的 LIVE 不属于 ${basis.group}`;
      break;
  }
  if (!conditionMet) return `${reason}，未激活能量`;
  if (!actualCount) return `${reason}，没有待机能量可激活`;
  const shortfall = actualCount < requestedCount ? `（原定 ${requestedCount} 张）` : '';
  return `${reason}，激活 ${actualCount} 张能量${shortfall}`;
}
