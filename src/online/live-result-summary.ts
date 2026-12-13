import { GameEndReason, ZoneType } from '../shared/types/enums.js';
import type { PublicEvent, Seat } from './types.js';

/** 面板与对局记录只读当次公开事实，避免从残缺的日志推算比分、累计张数或胜者。 */
export function describeLiveResult(
  event: PublicEvent,
  seat: (seat: Seat) => string = (s) => (s === 'FIRST' ? '先攻' : '后攻'),
  cardName: (code: string) => string = (code) => code
): { title: string; detail: string | null; actorSeat?: Seat } | null {
  if (event.type === 'PhaseStarted') {
    if (event.matchResult) {
      const { turn, winnerSeat, successCounts, reason } = event.matchResult;
      const outcome = winnerSeat ? `${seat(winnerSeat)}赢得本局` : '本局平局';
      const earlyEnd =
        reason === GameEndReason.OPPONENT_SURRENDER ? '提前结束（认输或判负）。' : '';
      return {
        title: `第 ${turn} 回合 · ${outcome}`,
        detail: `${earlyEnd}成功 LIVE · ${seat('FIRST')} ${successCounts.FIRST} 张，${seat('SECOND')} ${successCounts.SECOND} 张`,
        actorSeat: winnerSeat ?? undefined,
      };
    }
    if (event.turnStart !== undefined) {
      return {
        title: `第 ${event.turnStart} 回合开始`,
        detail: event.activeSeat ? `由${seat(event.activeSeat)}先行动` : null,
        actorSeat: event.activeSeat ?? undefined,
      };
    }
  }
  if (event.type === 'PlayerDeclared') {
    // 主动认输与排位判负共用宣言，公开事件不含具体判负原因。
    if (event.declarationType === 'SURRENDER') {
      return {
        title: `${event.actorSeat ? seat(event.actorSeat) : '玩家'}告负`,
        detail: '认输或判负',
        actorSeat: event.actorSeat,
      };
    }
    if (event.liveScore) {
      const { turn, scores } = event.liveScore;
      return {
        title: `第 ${turn} 回合 · LIVE 得分`,
        detail: `${seat('FIRST')} ${scores.FIRST} 分，${seat('SECOND')} ${scores.SECOND} 分`,
      };
    }
    if (event.declarationType === 'SCORE_SUBMITTED' || event.declarationType === 'CONFIRM_SCORE') {
      const player = event.actorSeat ? seat(event.actorSeat) : '玩家';
      const value = typeof event.publicValue === 'number' ? ` ${event.publicValue} 分` : '';
      return {
        title: `${player} 确认 LIVE 得分${value}`,
        detail: null,
        actorSeat: event.actorSeat,
      };
    }
  }
  if (
    event.type === 'CardMovedPublic' &&
    event.successLiveCount !== undefined &&
    event.from?.zone === ZoneType.LIVE_ZONE &&
    event.to?.zone === ZoneType.SUCCESS_ZONE &&
    event.to.ownerSeat &&
    event.from.ownerSeat === event.to.ownerSeat
  ) {
    const song = event.card ? `《${cardName(event.card.cardCode)}》` : ` ${event.count ?? 1} 张卡`;
    return {
      title: `${seat(event.to.ownerSeat)} 将${song}放入成功 LIVE 区`,
      detail: `累计 ${event.successLiveCount} 张成功 LIVE`,
      actorSeat: event.to.ownerSeat,
    };
  }
  return null;
}
