import { publicBattleLogViews } from '../helpers/public-battle-log-views';
import { describe, expect, it } from 'vitest';
import {
  S_BP9_019_LIVE_START_ENTERED_OR_MOVED_AQOURS_GAIN_BLADE_ABILITY_ID as START,
  S_BP9_019_LIVE_SUCCESS_SIXTEEN_CHEER_SCORE_DRAW_ABILITY_ID as SUCCESS,
} from '../../src/application/card-effects/ability-ids';
import { createConfirmSubPhaseAction } from '../../src/application/actions';
import { GameService } from '../../src/application/game-service';
import { moveRevealedCheerCards } from '../../src/application/effects/cheer-selection';
import { emitGameEvent, updatePlayer } from '../../src/domain/entities/game';
import { createEnterLiveZoneEvent } from '../../src/domain/events/game-events';
import {
  getLiveCardScoreModifier,
  getMemberEffectiveBladeCount,
} from '../../src/domain/rules/live-modifiers';
import { projectPlayerViewState } from '../../src/online/projector';
import { FaceState, HeartColor, SubPhase, ZoneType } from '../../src/shared/types/enums';
import {
  confirm,
  gameWith,
  member,
  P1,
  P2,
  setState,
  stage,
} from '../helpers/modifier-workflow-fixtures';
import { checkPrints, cheer, daydream, judge, openLive } from '../helpers/s-bp9-aqours';

function setup(count: number) {
  const cards = [
    member('TEST-both', 'both', P1, {
      groupNames: ['Aqours'],
      blade: count - 6,
      hearts: [
        { color: HeartColor.RED, count: 2 },
        { color: HeartColor.GREEN, count: 1 },
        { color: HeartColor.BLUE, count: 2 },
        { color: HeartColor.GRAY, count: 3 },
      ],
    }),
    member('TEST-enter', 'enter', P1, { groupNames: ['Aqours'], blade: 2 }),
    member('TEST-other', 'other', P1, { blade: 2 }),
  ];
  const deck = Array.from({ length: count + 2 }, (_, i) => member('secret-' + i));
  const game = stage(gameWith([...cards, daydream(), ...deck]), cards);
  return openLive(
    updatePlayer(game, P1, (p) => ({
      ...p,
      positionMovedThisTurn: ['other', 'both', 'left-stage'],
      movedToStageThisTurn: ['both', 'enter', 'other'],
      mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
    }))
  );
}

function successWindow(count: number) {
  const session = setup(count);
  expect(session.state!.activeEffect?.abilityId).toBe(START);
  expect(getMemberEffectiveBladeCount(session.state!, P1, 'both')).toBe(count - 6);
  cheer(session);
  const state = session.state!;
  expect(getMemberEffectiveBladeCount(state, P1, 'both')).toBe(count - 5);
  expect(getMemberEffectiveBladeCount(state, P1, 'enter')).toBe(3);
  expect(getMemberEffectiveBladeCount(state, P1, 'other')).toBe(2);
  expect(state.liveResolution.firstPlayerCheerCardIds).toHaveLength(count);
  expect(judge(session)).toBe(true);
  expect(session.state!.liveResolution.playerScores.get(P1)).toBe(3);
  const moved = moveRevealedCheerCards(session.state!, P1, ['secret-0'], 'HAND')!;
  const success = new GameService().processAction(
    moved.gameState,
    createConfirmSubPhaseAction(P1, SubPhase.PERFORMANCE_JUDGMENT)
  );
  expect(success.success).toBe(true);
  setState(session, success.gameState);
  expect(session.state!.activeEffect?.abilityId).toBe(SUCCESS);
  expect(session.state!.activeEffect?.effectText).toContain('声援公开' + count + '张');
  return session;
}

describe('PL!S-bp9-019 分数3「白日梦战士」', () => {
  it('registers full start and success paragraphs for every print', () =>
    checkPrints('LIVE', [START, SUCCESS]));
  it.each([15, 16, 17])(
    'counts %i actual cheer reveals even after one leaves, scores the song and draws only at exactly 16',
    (count) => {
      const session = successWindow(count);
      expect(confirm(session, P1).success).toBe(true);
      const state = session.state!;
      expect(state.activeEffect).toBeNull();
      expect(state.pendingAbilities).toEqual([]);
      const bonus = Number(count >= 16);
      expect(getLiveCardScoreModifier(state.liveResolution, 'daydream')).toBe(bonus);
      expect(state.liveResolution.playerScores.get(P1)).toBe(3 + bonus);
      expect(state.players[0].hand.cardIds).toEqual(
        count === 16 ? ['secret-0', 'secret-16'] : ['secret-0']
      );
      const events = session.getPublicEventsSince(0);
      const feedback = events.filter((e) => e.type === 'EffectFeedback');
      expect(feedback).toHaveLength(1 + bonus);
      expect(feedback[0]).toMatchObject({
        actorSeat: 'FIRST',
        sourceObjectId: 'obj_daydream',
        targets: [
          { objectId: 'obj_both', changes: [{ kind: 'BLADE', delta: 1 }] },
          { objectId: 'obj_enter', changes: [{ kind: 'BLADE', delta: 1 }] },
        ],
      });
      if (bonus)
        expect(feedback[1]).toMatchObject({
          actorSeat: 'FIRST',
          sourceObjectId: 'obj_daydream',
          targets: [{ objectId: 'obj_daydream', changes: [{ kind: 'SCORE', delta: 1 }] }],
        });
      const draws = events.filter((e) => e.type === 'CardEffectSummary');
      expect(draws).toHaveLength(Number(count === 16));
      for (const logs of publicBattleLogViews(events)) {
        expect(logs.filter((entry) => entry.effectSummary?.kind === 'DRAW')).toHaveLength(
          Number(count === 16)
        );
      }
      if (count === 16)
        expect(draws[0]).toMatchObject({
          actorSeat: 'FIRST',
          abilityId: SUCCESS,
          sourceCard: { publicObjectId: 'obj_daydream' },
          effectKind: 'DRAW',
          draw: { requestedCount: 1, actualCount: 1 },
        });
      for (const seat of [P1, P2])
        expect(session.getPlayerRecoveryFrame(seat, 0)?.publicEvents).toEqual(events);
      expect(JSON.stringify(projectPlayerViewState(state, P2))).not.toContain('secret-' + count);
      expect(JSON.stringify(events)).not.toContain('secret-' + count);
    }
  );
  it('keeps the exact-16 draw through refresh without scoring a re-entered song', () => {
    const session = successWindow(16);
    const depleted = updatePlayer(session.state!, P1, (p) => ({
      ...p,
      waitingRoom: { ...p.waitingRoom, cardIds: p.mainDeck.cardIds },
      mainDeck: { ...p.mainDeck, cardIds: [] },
    }));
    setState(
      session,
      emitGameEvent(
        depleted,
        createEnterLiveZoneEvent('daydream', ZoneType.HAND, P1, P1, FaceState.FACE_UP)
      )
    );
    expect(confirm(session, P1).success).toBe(true);
    const state = session.state!;
    expect(state.players[0].hand.cardIds).toHaveLength(2);
    expect(state.players[0].waitingRoom.cardIds).toEqual([]);
    expect(
      state.actionHistory.some((a) => a.type === 'RULE_ACTION' && a.payload.type === 'REFRESH')
    ).toBe(true);
    const events = session.getPublicEventsSince(0);
    expect(events.filter((e) => e.type === 'DeckRefreshed')).toMatchObject([
      { ownerSeat: 'FIRST', movedCount: 2 },
    ]);
    expect(JSON.stringify(events)).not.toMatch(/secret-1[67]/);
    expect(getLiveCardScoreModifier(state.liveResolution, 'daydream')).toBe(0);
    expect(state.liveResolution.playerScores.get(P1)).toBe(3);
  });
});
