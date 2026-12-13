import { describe, expect, it } from 'vitest';
import { formatPublicBattleLogEvents } from '../../client/src/lib/publicBattleLogFormatter';
import { PL_S_PB1_008_LIVE_START_CHOOSE_PLAYER_LOOK_TOP_TWO_ARRANGE_ABILITY_ID as MARI } from '../../src/application/card-effects/ability-ids';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
} from '../../src/application/game-commands';
import { updatePlayer } from '../../src/domain/entities/game';
import { createPublicObjectId } from '../../src/online/projector';
import type { PublicEvent, Seat } from '../../src/online/types';
import { GamePhase, SubPhase, TurnType, ZoneType } from '../../src/shared/types/enums';
import {
  P1,
  P2,
  confirm,
  gameWith,
  live,
  liveZone,
  member,
  sessionFor,
  stage,
  start,
} from '../helpers/modifier-workflow-fixtures';

function log(events: readonly PublicEvent[], viewerSeat: Seat, filter: 'KEY' | 'ALL') {
  return formatPublicBattleLogEvents(events, {
    viewerSeat,
    filter,
    getCardData: () => undefined,
    getSeatLabel: (seat) => (seat === 'FIRST' ? 'P1' : 'P2'),
  });
}

describe('检视排序的公开日志', () => {
  it.each([false, true])(
    '后攻推进到先攻的 LIVE 成功检视，完成时替换排序中摘要（刷新 %s）',
    (refresh) => {
      const song = live('PL!-sd1-019-SD', 'start-dash');
      const ids = ['top', 'second', 'third', 'fourth'];
      const initial = liveZone(
        gameWith([song, ...ids.map((id) => member('PRIVATE-' + id, id))]),
        song
      );
      const game = updatePlayer(initial, P1, (player) => ({
        ...player,
        mainDeck: { ...player.mainDeck, cardIds: refresh ? ids.slice(0, 1) : ids },
        waitingRoom: { ...player.waitingRoom, cardIds: refresh ? ids.slice(1) : [] },
      }));
      const session = sessionFor({
        ...game,
        currentPhase: GamePhase.PERFORMANCE_PHASE,
        currentSubPhase: SubPhase.PERFORMANCE_JUDGMENT,
        currentTurnType: TurnType.SECOND_PLAYER_TURN,
        activePlayerIndex: 1,
        liveResolution: {
          ...game.liveResolution,
          performingPlayerId: P2,
          liveResults: new Map([[song.instanceId, true]]),
        },
      });
      const before = session.getCurrentPublicEventSeq();
      const entered = session.executeCommand(
        createConfirmStepCommand(P2, SubPhase.PERFORMANCE_JUDGMENT)
      );
      expect(entered.success, entered.error).toBe(true);
      const started = session.getPublicEventsSince(before);
      const returned = session.state!.inspectionZone.cardIds[0]!;
      const finished = confirm(session, P1, [returned]);
      expect(finished.success, finished.error).toBe(true);
      const events = session.getPublicEventsSince(before);
      const pending = { actorLabel: 'P1', effectSummary: { summaryStatus: 'STARTED' } };
      const done = {
        actorLabel: 'P1',
        effectSummary: { summaryStatus: 'COMPLETED', hiddenSelectedCardCount: 1 },
      };
      for (const viewer of ['FIRST', 'SECOND'] as const) {
        expect(
          log(started, viewer, 'KEY').filter((row) => row.type !== 'DeckRefreshed')
        ).toMatchObject([pending]);
        expect(
          log(events, viewer, 'KEY').filter((row) => row.type !== 'DeckRefreshed')
        ).toMatchObject([done]);
        const all = log(events, viewer, 'ALL');
        expect(all.filter((row) => row.effectSummary)).toMatchObject([pending, done]);
        for (const move of events.filter((e) => e.type === 'CardMovedPublic')) {
          expect(all.find((row) => row.eventIds.includes(move.eventId))?.actorLabel).toBe('P1');
        }
      }
      expect(started.some((e) => e.type === 'DeckRefreshed')).toBe(refresh);
      expect(started).toContainEqual(
        expect.objectContaining({ type: 'PlayerDeclared', actorSeat: 'SECOND' })
      );
      const moves = started.filter((e) => e.type === 'CardMovedPublic');
      expect(moves).toHaveLength(3);
      for (const move of moves) {
        expect(move).toMatchObject({
          actorSeat: 'FIRST',
          from: { zone: ZoneType.MAIN_DECK, ownerSeat: 'FIRST' },
          to: { zone: ZoneType.INSPECTION_ZONE },
          count: 1,
        });
        expect(move.card).toBeUndefined();
      }
      expect(JSON.stringify(started)).not.toContain('PRIVATE-');
      expect(JSON.stringify(events)).not.toContain(createPublicObjectId(returned));
      expect(JSON.stringify(events)).not.toContain('PRIVATE-' + returned);
    }
  );

  it('先攻检视后攻牌组时，检视者与区域归属保持独立', () => {
    const mari = member('PL!S-pb1-008-R', 'mari');
    const ids = ['one', 'two', 'three'];
    const game = gameWith([mari, ...ids.map((id) => member('PRIVATE-' + id, id, P2))]);
    const ready = updatePlayer(stage(game, [mari]), P2, (player) => ({
      ...player,
      mainDeck: { ...player.mainDeck, cardIds: ids },
    }));
    const session = sessionFor(start(ready, mari, MARI));
    const before = session.getCurrentPublicEventSeq();
    const choice = session.executeCommand(
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        undefined,
        'opponent'
      )
    );
    expect(choice.success, choice.error).toBe(true);
    const finished = confirm(session, P1, ['two']);
    expect(finished.success, finished.error).toBe(true);
    const events = session.getPublicEventsSince(before);
    const moves = events.filter((e) => e.type === 'CardMovedPublic');
    expect(moves).toHaveLength(4);
    for (const move of moves) {
      expect(move).toMatchObject({
        actorSeat: 'FIRST',
        from: { ownerSeat: 'SECOND' },
        to: { ownerSeat: 'SECOND' },
      });
    }
    expect(events.filter((e) => e.type === 'CardEffectSummary')).toMatchObject([
      { actorSeat: 'FIRST', summaryStatus: 'STARTED' },
      { actorSeat: 'FIRST', summaryStatus: 'COMPLETED', hiddenSelectedCardCount: 1 },
    ]);
    expect(JSON.stringify(events)).not.toContain('PRIVATE-two');
    expect(JSON.stringify(events)).not.toContain(createPublicObjectId('two'));
  });
});
