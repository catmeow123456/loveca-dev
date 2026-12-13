import type { GameState } from '../domain/entities/game.js';
import { getPlayerIdForSeat, getSeatForPlayer } from '../online/projector.js';
import type {
  CardMovedPublicEvent,
  PhaseStartedPublicEvent,
  PlayerDeclaredPublicEvent,
  Seat,
} from '../online/types.js';
import { GamePhase, ZoneType } from '../shared/types/enums.js';

export function projectPhaseMilestones(
  previous: GameState | null,
  next: GameState
): Pick<PhaseStartedPublicEvent, 'turnStart' | 'matchResult'> {
  // 开局在换牌时已将回合数设为 1，之后只在跨回合时增加。双方各有一次活跃阶段。
  if (
    next.currentPhase === GamePhase.ACTIVE_PHASE &&
    next.turnCount > 0 &&
    (previous?.currentPhase === GamePhase.MULLIGAN_PHASE ||
      next.turnCount > (previous?.turnCount ?? 0))
  ) {
    return { turnStart: next.turnCount };
  }

  const end = next.endInfo;
  if (next.currentPhase !== GamePhase.GAME_END || !next.isEnded || !end) return {};
  const winnerSeat = end.winnerId === null ? null : getSeatForPlayer(next, end.winnerId);
  if (end.winnerId !== null && !winnerSeat) return {};
  return {
    matchResult: {
      turn: end.finalTurnCount,
      reason: end.reason,
      winnerSeat,
      successCounts: {
        FIRST: next.players[0].successZone.cardIds.length,
        SECOND: next.players[1].successZone.cardIds.length,
      },
    },
  };
}

/** 无胜者时，最后一次确认可能在同个命令内清空当轮分数并进入下回合。 */
export function projectScoreConfirmation(
  previous: GameState,
  next: GameState,
  actor: Seat
): Pick<PlayerDeclaredPublicEvent, 'publicValue' | 'liveScore'> {
  const playerId = getPlayerIdForSeat(previous, actor);
  const confirmation = next.actionHistory
    .slice(previous.actionHistory.length)
    .find(
      (action) =>
        action.type === 'LIVE_JUDGMENT' &&
        action.playerId === playerId &&
        action.payload.action === 'CONFIRM_SCORE'
    );
  const score = confirmation?.payload.adjustedScore;
  if (typeof score !== 'number' || !Number.isFinite(score)) return {};

  const otherId = getPlayerIdForSeat(previous, actor === 'FIRST' ? 'SECOND' : 'FIRST');
  const { scoreConfirmedBy, playerScores } = previous.liveResolution;
  const otherScore = playerScores.get(otherId);
  if (
    scoreConfirmedBy.includes(playerId) ||
    !scoreConfirmedBy.includes(otherId) ||
    otherScore === undefined ||
    !Number.isFinite(otherScore)
  ) {
    return { publicValue: score };
  }
  return {
    publicValue: score,
    liveScore: {
      turn: previous.turnCount,
      scores:
        actor === 'FIRST'
          ? { FIRST: score, SECOND: otherScore }
          : { FIRST: otherScore, SECOND: score },
    },
  };
}

export function getSuccessLiveCount(
  previous: GameState,
  next: GameState,
  cardId: string,
  { from, to }: Pick<CardMovedPublicEvent, 'from' | 'to'>
): number | undefined {
  if (
    from?.zone !== ZoneType.LIVE_ZONE ||
    to?.zone !== ZoneType.SUCCESS_ZONE ||
    !to.ownerSeat ||
    from.ownerSeat !== to.ownerSeat
  ) {
    return;
  }
  const index = to.ownerSeat === 'FIRST' ? 0 : 1;
  const cards = next.players[index].successZone.cardIds;
  if (previous.players[index].liveZone.cardIds.includes(cardId) && cards.includes(cardId)) {
    return cards.length;
  }
  return undefined;
}
