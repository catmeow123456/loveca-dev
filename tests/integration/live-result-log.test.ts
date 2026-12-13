import { describe, expect, it } from 'vitest';
import { formatPublicBattleLogEvents } from '../../client/src/lib/publicBattleLogFormatter';
import {
  createConfirmStepCommand,
  createEndPhaseCommand,
  createMulliganCommand,
  createSelectSuccessLiveCommand,
  createSubmitScoreCommand,
  createSurrenderCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createGameSession, type GameSession } from '../../src/application/game-session';
import { updatePlayer } from '../../src/domain/entities/game';
import type { PublicEvent, Seat } from '../../src/online/types';
import {
  GameEndReason,
  GameMode,
  GamePhase,
  SubPhase,
  ZoneType,
} from '../../src/shared/types/enums';
import { deck } from '../helpers/ai-battle-fixture';
import {
  gameWith,
  hand,
  live,
  liveZone,
  member,
  P1,
  P2,
  sessionFor,
} from '../helpers/modifier-workflow-fixtures';

function run(session: GameSession, ...commands: GameCommand[]) {
  const before = session.getCurrentPublicEventSeq();
  for (const command of commands) {
    const result = session.executeCommand(command);
    expect(result.success, result.error).toBe(true);
  }
  return session.getPublicEventsSince(before);
}

function scoreWindow(scores: [number, number], counts: [number, number]) {
  const first = live('song-a');
  const second = { ...live('song-b'), ownerId: P2 };
  const scored = [P1, P2].map((ownerId, i) =>
    Array.from({ length: counts[i]! }, (_, j) => ({ ...live(`prior-${i}-${j}`), ownerId }))
  );
  const hidden = member('hidden-hand');
  // 结算时留有牌库，避免清理中的 LIVE 立即被规则刷新洗回。
  const tops = [P1, P2].map((ownerId) => member('hidden-deck', 'hidden-top-' + ownerId, ownerId));
  const game = gameWith([first, second, hidden, ...tops, ...scored.flat()]);
  let state = hand(liveZone(liveZone(game, first), second), [hidden]);
  for (const [index, player] of state.players.entries()) {
    state = updatePlayer(state, player.id, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: [tops[index]!.instanceId] },
      successZone: { ...p.successZone, cardIds: scored[index]!.map((card) => card.instanceId) },
    }));
  }
  return sessionFor({
    ...state,
    isStarted: true,
    turnCount: 6,
    currentPhase: GamePhase.LIVE_RESULT_PHASE,
    currentSubPhase: SubPhase.RESULT_SCORE_CONFIRM,
    liveResolution: {
      ...state.liveResolution,
      isInLive: true,
      liveResults: new Map([
        [first.instanceId, true],
        [second.instanceId, true],
      ]),
      playerScores: new Map([
        [P1, scores[0]],
        [P2, scores[1]],
      ]),
    },
  });
}

function rows(events: readonly PublicEvent[], viewerSeat: Seat, filter: 'KEY' | 'ALL') {
  return formatPublicBattleLogEvents(events, {
    viewerSeat,
    filter,
    getCardData: () => undefined,
    getSeatLabel: (seat) => (seat === 'FIRST' ? '甲' : '乙'),
  });
}

describe('回合与 LIVE 结算公开日志', () => {
  it('换牌后开始首回合，双方各进活跃阶段只报一次', () => {
    const session = createGameSession();
    session.createGame('round', P1, '甲', P2, '乙');
    expect(session.initializeGame(deck(), deck()).success).toBe(true);
    run(
      session,
      createMulliganCommand(P1, []),
      createMulliganCommand(P2, []),
      createEndPhaseCommand(P1)
    );
    const phases = session.getPublicEventsSince(0).filter((e) => e.type === 'PhaseStarted');
    expect(phases.filter((e) => e.phase === GamePhase.ACTIVE_PHASE)).toHaveLength(2);
    expect(phases.filter((e) => e.turnStart)).toMatchObject([
      { phase: GamePhase.ACTIVE_PHASE, turnStart: 1, activeSeat: 'FIRST' },
    ]);
  });

  it('同分且双方均差一张获胜，先记录调整后的分数和清理，再开始下一回合', () => {
    const session = scoreWindow([5, 2], [2, 2]);
    expect(session.setManualOperationMode('FREE').success).toBe(true);
    const early = run(session, createSubmitScoreCommand(P1));
    expect(early.some((e) => e.type === 'PlayerDeclared' && e.liveScore)).toBe(false);
    const events = run(session, createSubmitScoreCommand(P2, 5));
    expect(session.state!.turnCount).toBe(7);
    expect(session.state!.liveResolution.playerScores.size).toBe(0);
    expect(events.filter((e) => e.type === 'PlayerDeclared' && e.liveScore)).toMatchObject([
      {
        actorSeat: 'SECOND',
        publicValue: 5,
        liveScore: { turn: 6, scores: { FIRST: 5, SECOND: 5 } },
      },
    ]);
    const starts = events.filter((e) => e.type === 'PhaseStarted' && e.turnStart);
    expect(starts).toMatchObject([{ turnStart: 7 }]);
    const cleanup = events.filter(
      (e) =>
        e.type === 'CardMovedPublic' &&
        e.from?.zone === ZoneType.LIVE_ZONE &&
        e.to?.zone === ZoneType.WAITING_ROOM
    );
    expect(cleanup).toHaveLength(2);
    expect(cleanup.at(-1)!.seq).toBeLessThan(starts[0]!.seq);
    expect(events.some((e) => e.type === 'CardMovedPublic' && e.successLiveCount)).toBe(false);
  });

  it('零分同分可以由双方分别选择成功 LIVE，累计各自张数', () => {
    const session = scoreWindow([0, 0], [1, 0]);
    const events = run(
      session,
      createSubmitScoreCommand(P2),
      createSubmitScoreCommand(P1),
      createConfirmStepCommand(P1, SubPhase.RESULT_ANIMATION),
      createConfirmStepCommand(P2, SubPhase.RESULT_ANIMATION),
      createSelectSuccessLiveCommand(P1, 'song-a'),
      createSelectSuccessLiveCommand(P2, 'song-b')
    );
    expect(events.filter((e) => e.type === 'PlayerDeclared' && e.liveScore)).toMatchObject([
      { actorSeat: 'FIRST', liveScore: { turn: 6, scores: { FIRST: 0, SECOND: 0 } } },
    ]);
    expect(events.filter((e) => e.type === 'CardMovedPublic' && e.successLiveCount)).toMatchObject([
      { to: { ownerSeat: 'FIRST' }, successLiveCount: 2 },
      { to: { ownerSeat: 'SECOND' }, successLiveCount: 1 },
    ]);
    expect(events.some((e) => e.type === 'PhaseStarted' && e.matchResult)).toBe(false);
  });

  it('双方视角都能单独读取比分和终局增量，取得第三张成功 LIVE 后才宣告胜者', () => {
    const session = scoreWindow([2, 5], [1, 2]);
    const early = run(session, createSubmitScoreCommand(P2));
    const scores = run(session, createSubmitScoreCommand(P1));
    run(session, createConfirmStepCommand(P2, SubPhase.RESULT_ANIMATION));
    expect(session.state!.isEnded).toBe(false);
    const end = run(session, createSelectSuccessLiveCommand(P2, 'song-b'));
    expect(session.state!.isEnded).toBe(true);
    expect(scores.filter((e) => e.type === 'PlayerDeclared')).toMatchObject([
      { liveScore: { turn: 6, scores: { FIRST: 2, SECOND: 5 } } },
    ]);
    expect(end.filter((e) => e.type === 'CardMovedPublic')).toMatchObject([
      { successLiveCount: 3, card: { cardCode: 'song-b' } },
    ]);
    expect(end.filter((e) => e.type === 'PhaseStarted')).toMatchObject([
      {
        matchResult: {
          turn: 6,
          winnerSeat: 'SECOND',
          reason: GameEndReason.VICTORY_CONDITION,
          successCounts: { FIRST: 1, SECOND: 3 },
        },
      },
    ]);
    expect(JSON.stringify(session.getPublicEventsSince(0))).not.toContain('hidden-');
    for (const seat of ['FIRST', 'SECOND'] as const) {
      expect(rows(early, seat, 'KEY')).toHaveLength(0);
      expect(rows(scores, seat, 'KEY')).toHaveLength(1);
      expect(rows(end, seat, 'KEY')).toMatchObject([
        { actorLabel: '乙', cards: [{ cardCode: 'song-b' }] },
        { actorLabel: '乙', type: 'PhaseStarted' },
      ]);
      for (const filter of ['KEY', 'ALL'] as const) {
        const final = rows(end, seat, filter).at(-1)!;
        expect(final.title).toContain('乙');
        expect(final.keyEvent).toBe(true);
      }
    }
  });

  it('对墙打最后一个确认由系统发出时只记录一次双方分数', () => {
    const session = scoreWindow([4, 1], [0, 0]);
    session.gameMode = GameMode.SOLITAIRE;
    const events = run(session, createSubmitScoreCommand(P1));
    expect(events.filter((e) => e.type === 'PlayerDeclared' && e.liveScore)).toMatchObject([
      {
        source: 'SYSTEM',
        declarationType: 'CONFIRM_SCORE',
        liveScore: { turn: 6, scores: { FIRST: 4, SECOND: 1 } },
      },
    ]);
  });

  it('认输时不依据成功区领先方或未确认分数推断赢家', () => {
    const session = scoreWindow([8, 2], [2, 0]);
    const events = run(session, createSurrenderCommand(P1));
    expect(events.filter((e) => e.type === 'PhaseStarted')).toMatchObject([
      {
        matchResult: {
          turn: 6,
          reason: GameEndReason.OPPONENT_SURRENDER,
          winnerSeat: 'SECOND',
          successCounts: { FIRST: 2, SECOND: 0 },
        },
      },
    ]);
    expect(events.some((e) => e.type === 'PlayerDeclared' && e.liveScore)).toBe(false);
  });
});
