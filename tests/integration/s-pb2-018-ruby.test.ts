import { describe, expect, it } from 'vitest';
import { S_PB2_018_ON_ENTER_BOTH_RECOVER_LIVES_ABILITY_ID as ABILITY } from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID } from '../../src/application/card-effects/runtime/public-card-selection-confirmation';
import {
  createAutoAdvancePublicCardSelectionCommand,
  createConfirmEffectStepCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { createCardInstance } from '../../src/domain/entities/card';
import { emitGameEvent, updatePlayer, type GameState } from '../../src/domain/entities/game';
import { createEnterWaitingRoomEvent } from '../../src/domain/events/game-events';
import { createPublicObjectId } from '../../src/online/projector';
import { GamePhase, TriggerCondition, ZoneType } from '../../src/shared/types/enums';
import { getDecember02MemberData } from '../helpers/december-02-draft-effects';
import {
  confirm,
  gameWith,
  live,
  member,
  P1,
  P2,
  start,
} from '../helpers/modifier-workflow-fixtures';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const BASE = 'PL!S-pb2-018';
const TEXT =
  '【登场】从自己的休息室将至多２张『CYaRon！』的LIVE卡加入手牌。此后，对方从自身的休息室将至多２张LIVE卡加入手牌。';
const printed = getDecember02MemberData(BASE);

function setup(ownHasTargets = true, opponentHasTargets = true) {
  const ruby = createCardInstance(printed, P1, 'ruby');
  const own = [
    live('cyaron-a', 'cyaron-a', { unitName: 'CYaRon！' }),
    live('cyaron-b', 'cyaron-b', { unitName: '「CYaRon!」' }),
    live('cyaron-c', 'cyaron-c', { unitName: 'CYaRon!' }),
    live('other-unit', 'other-unit', { unitName: 'Guilty Kiss' }),
    member('cyaron-member', 'cyaron-member', P1, { unitName: 'CYaRon!' }),
  ];
  const opposite = [
    createCardInstance(live('opponent-live-a').data, P2, 'opponent-live-a'),
    createCardInstance(live('opponent-live-b').data, P2, 'opponent-live-b'),
    member('opponent-member', 'opponent-member', P2),
  ];
  let game = gameWith([ruby, ...own, ...opposite]);
  game = updatePlayer(game, P1, (player) => ({
    ...player,
    mainDeck: { ...player.mainDeck, cardIds: [ruby.instanceId] },
    waitingRoom: {
      ...player.waitingRoom,
      cardIds: (ownHasTargets ? own : own.slice(3)).map((card) => card.instanceId),
    },
  }));
  game = updatePlayer(game, P2, (player) => ({
    ...player,
    waitingRoom: {
      ...player.waitingRoom,
      cardIds: (opponentHasTargets ? opposite : opposite.slice(2)).map((card) => card.instanceId),
    },
  }));
  return start(
    { ...game, currentPhase: GamePhase.MAIN_PHASE, isStarted: true, turnCount: 2 },
    ruby,
    ABILITY,
    TriggerCondition.ON_ENTER_STAGE
  );
}

function timedSession(game: GameState) {
  let now = 10_000;
  const session = createGameSession({ now: () => now });
  session.restoreRuntimeState({ authorityState: game, currentPublicSeq: 0 });
  return {
    session,
    passTime: (newTime: number) => {
      now = newTime;
    },
  };
}

describe('PL!S-pb2-018 费用15「黑泽露比」', () => {
  it('按基础编号登记完整效果且可在规则模式按原费用登场', () => {
    expect(getCardAbilityDefinitionsForCardCode(`${BASE}-UNSEEN`)).toEqual([
      expect.objectContaining({ abilityId: ABILITY, effectText: TEXT, baseCardCodes: [BASE] }),
    ]);
    expectMemberPlayAtPrintedCost(printed);
  });

  it('双方按顺序各自选择，仅各自选择的卡在公开展示到期后移入手牌', () => {
    const { session, passTime } = timedSession(setup());
    expect(session.state!.activeEffect).toMatchObject({
      controllerId: P1,
      awaitingPlayerId: P1,
      selectableCardIds: ['cyaron-a', 'cyaron-b', 'cyaron-c'],
      confirmSelectionLabel: '加入手牌',
      skipSelectionLabel: '不加入',
    });
    for (const ids of [
      ['cyaron-a', 'cyaron-a'],
      ['cyaron-a', 'cyaron-b', 'cyaron-c'],
      ['other-unit'],
      ['cyaron-member'],
    ])
      expect(confirm(session, P1, ids).success).toBe(false);
    expect(confirm(session, P2, ['cyaron-a']).success).toBe(false);
    expect(confirm(session, P1, ['cyaron-a', 'cyaron-b']).success).toBe(true);
    const firstReveal = session.state!.activeEffect!;
    expect(firstReveal.stepId).toBe(PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID);
    expect(firstReveal.publicCardSelectionAutoAdvanceAt).toBe(12_300);
    expect(session.state!.players[0].waitingRoom.cardIds).toContain('cyaron-a');
    expect(session.state!.players[0].hand.cardIds).toEqual([]);
    for (const player of [P1, P2]) {
      const projection = session.getPlayerViewState(player)!;
      expect(projection.activeEffect?.revealedObjectIds).toEqual(
        ['cyaron-a', 'cyaron-b'].map(createPublicObjectId)
      );
      expect(projection.objects[createPublicObjectId('cyaron-a')]?.surface).toBe('FRONT');
    }
    const firstAdvance = createAutoAdvancePublicCardSelectionCommand(P2, firstReveal.id, 12_300);
    expect(session.executeCommand(firstAdvance).success).toBe(false);
    passTime(12_300);
    expect(session.executeCommand(firstAdvance).success).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toEqual(['cyaron-a', 'cyaron-b']);
    expect(session.state!.activeEffect).toMatchObject({
      controllerId: P1,
      awaitingPlayerId: P2,
      selectableCardIds: ['opponent-live-a', 'opponent-live-b'],
    });
    expect(session.getPlayerViewState(P2)?.activeEffect?.selectableObjectIds).toEqual(
      ['opponent-live-a', 'opponent-live-b'].map(createPublicObjectId)
    );
    expect(confirm(session, P1, ['opponent-live-b']).success).toBe(false);
    expect(confirm(session, P2, ['opponent-live-b']).success).toBe(true);
    const secondReveal = session.state!.activeEffect!;
    expect(secondReveal.publicCardSelectionAutoAdvanceAt).toBe(14_300);
    expect(session.getPlayerViewState(P1)?.activeEffect?.revealedObjectIds).toEqual([
      createPublicObjectId('opponent-live-b'),
    ]);
    expect(session.state!.players[1].hand.cardIds).toEqual([]);
    expect(session.executeCommand(firstAdvance).success).toBe(false);
    passTime(14_300);
    const advance = createAutoAdvancePublicCardSelectionCommand(P1, secondReveal.id, 14_300);
    expect(session.executeCommand(advance).success).toBe(true);
    expect(session.executeCommand(advance).success).toBe(false);
    expect(session.state!.players[1].hand.cardIds).toEqual(['opponent-live-b']);
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.pendingAbilities).toEqual([]);
    expect(
      session
        .state!.eventLog.map(({ event }) => event)
        .filter((event) => event.eventType === TriggerCondition.ON_ENTER_HAND)
    ).toMatchObject([
      { cardInstanceId: 'cyaron-a', controllerId: P1 },
      { cardInstanceId: 'cyaron-b', controllerId: P1 },
      { cardInstanceId: 'opponent-live-b', controllerId: P2 },
    ]);
  });

  it('零选和无目标直接让下一位选择或结束', () => {
    const { session } = timedSession(setup());
    expect(confirm(session, P1, []).success).toBe(true);
    expect(session.state!.activeEffect?.awaitingPlayerId).toBe(P2);
    expect(confirm(session, P2).success).toBe(true);
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.players.every((player) => player.hand.cardIds.length === 0)).toBe(true);
    expect(setup(false).activeEffect?.awaitingPlayerId).toBe(P2);
    expect(setup(false, false).activeEffect).toBeNull();
  });

  it('选中对象公开期间再次进入休息室时整批失效，对方仍可选择', () => {
    const { session } = timedSession(setup());
    expect(confirm(session, P1, ['cyaron-a', 'cyaron-b']).success).toBe(true);
    const stale = emitGameEvent(
      session.state!,
      createEnterWaitingRoomEvent(['cyaron-a'], ZoneType.HAND, P1, P1)
    );
    const restored = timedSession(stale);
    restored.passTime(12_300);
    const atDeadline = createAutoAdvancePublicCardSelectionCommand(
      P2,
      stale.activeEffect!.id,
      12_300
    );
    expect(restored.session.executeCommand(atDeadline).success).toBe(true);
    expect(restored.session.state!.players[0].hand.cardIds).toEqual([]);
    expect(restored.session.state!.players[0].waitingRoom.cardIds).toEqual(
      session.state!.players[0].waitingRoom.cardIds
    );
    expect(restored.session.state!.activeEffect?.awaitingPlayerId).toBe(P2);
  });
});
