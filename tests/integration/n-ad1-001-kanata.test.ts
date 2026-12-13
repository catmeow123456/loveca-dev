import { describe, expect, it } from 'vitest';
import { formatPublicBattleLogEvents } from '../../client/src/lib/publicBattleLogFormatter';
import {
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import { N_AD1_001_AUTO_ON_CHEER_SEND_NO_BLADE_HEART_ADDITIONAL_CHEER_ABILITY_ID as AUTO } from '../../src/application/card-effects/ability-ids';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import { playMemberFromZoneToStageSlotWithReplacement } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID } from '../../src/application/card-effects/runtime/public-card-selection-confirmation';
import { revealCheerCardsFromMainDeck } from '../../src/application/effects/cheer';
import { selectRevealedCheerCardIds } from '../../src/application/effects/cheer-selection';
import {
  createAutoAdvancePublicCardSelectionCommand,
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { createHeartRequirement, type CardInstance } from '../../src/domain/entities/card';
import { registerCards, updatePlayer, type GameState } from '../../src/domain/entities/game';
import { addLiveModifier } from '../../src/domain/rules/live-modifiers';
import { createPublicObjectId } from '../../src/online/projector';
import type { PublicEvent } from '../../src/online/types';
import {
  BladeHeartEffect,
  GamePhase,
  HeartColor,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { createDecember13DraftCard } from '../helpers/december-13-draft-effects';
import {
  P1,
  P2,
  confirm,
  gameWith,
  hand,
  live,
  member,
  sessionFor,
  setState,
  stage,
} from '../helpers/modifier-workflow-fixtures';
import { confirmPublicSelectionIfNeeded } from '../helpers/public-card-selection-confirmation';

const kanata = createDecember13DraftCard('PL!N-ad1-001-AD', P1, 'kanata');

function setup(deck: CardInstance[], sources = [kanata]) {
  const state = stage(gameWith([...sources, ...deck]), sources);
  return updatePlayer(state, P1, (player) => ({
    ...player,
    mainDeck: { ...player.mainDeck, cardIds: deck.map((card) => card.instanceId) },
  }));
}

function cheer(state: GameState, count = 1, additional = false, playerId = P1) {
  const batch = revealCheerCardsFromMainDeck(state, playerId, count, { additional });
  return enqueueTriggeredCardEffects(batch.gameState, [TriggerCondition.ON_CHEER], {
    cheerEvents: [batch.cheerEvent],
  });
}

function uses(state: GameState) {
  return state.actionHistory.filter(
    (a) => a.payload.abilityId === AUTO && a.payload.step === 'ABILITY_USE'
  );
}

function events(state: GameState, type: TriggerCondition) {
  return state.eventLog.map((entry) => entry.event).filter((e) => e.eventType === type);
}

function grant(state: GameState) {
  return addLiveModifier(state, {
    kind: 'CHEER_CARD_BLADE_HEART_GRANT',
    playerId: P1,
    maxMemberCost: 9,
    heartColor: HeartColor.ORANGE,
  });
}

function expectPublicMovements(logs: readonly PublicEvent[], extra: string) {
  const moves = logs.filter((event) => event.type === 'CardMovedPublic');
  expect(moves).toMatchObject([
    {
      actorSeat: 'FIRST',
      card: { cardCode: 'target' },
      from: { zone: ZoneType.RESOLUTION_ZONE },
      to: { zone: ZoneType.WAITING_ROOM, ownerSeat: 'FIRST' },
    },
    {
      actorSeat: 'FIRST',
      card: { cardCode: extra },
      from: { zone: ZoneType.MAIN_DECK, ownerSeat: 'FIRST' },
      to: { zone: ZoneType.RESOLUTION_ZONE },
    },
  ]);
  for (const viewerSeat of ['FIRST', 'SECOND'] as const) {
    for (const filter of ['KEY', 'ALL'] as const) {
      const rows = formatPublicBattleLogEvents(logs, {
        viewerSeat,
        filter,
        getCardData: () => undefined,
        getSeatLabel: (seat) => (seat === 'FIRST' ? '甲' : '乙'),
      });
      expect(rows.filter((row) => row.type === 'CardMovedPublic')).toMatchObject([
        { actorLabel: '甲', cards: [{ cardCode: 'target' }] },
        { actorLabel: '甲', cards: [{ cardCode: extra }] },
      ]);
    }
  }
}

function performance(deck: CardInstance[]) {
  let now = 10_000;
  const session = createGameSession({ now: () => now });
  session.createGame('n-ad1-001-kanata', P1, 'P1', P2, 'P2');
  const song = live('song', 'song', { requirements: createHeartRequirement({ BLUE: 1 }) });
  const game = setup([member('set-draw'), ...deck]);
  setState(session, {
    ...hand(registerCards(game, [song]), [song]),
    isStarted: true,
    turnCount: 2,
    currentPhase: GamePhase.LIVE_SET_PHASE,
    currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
  });
  const execute = (command: GameCommand) => {
    const result = session.executeCommand(command);
    expect(result.success, result.error).toBe(true);
  };
  expect(session.manualOperationMode).toBe('RULES');
  execute(createSetLiveCardCommand(P1, 'song', true));
  execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
  return {
    session,
    execute,
    advance: () => {
      now = 12_000;
      execute(
        createAutoAdvancePublicCardSelectionCommand(P2, session.state!.activeEffect!.id, now)
      );
    },
  };
}

describe('PL!N-ad1-001 费用2「近江彼方」', () => {
  it('双方先看所选 LIVE，对手推进仍由己方移动并追加声援，DRAW 只结算一次', () => {
    const { session, execute, advance } = performance([
      live('target', 'target', { groupNames: ['Liella!'] }),
      member('extra', 'extra', P1, {
        bladeHearts: [
          { effect: BladeHeartEffect.DRAW },
          { effect: BladeHeartEffect.HEART, heartColor: HeartColor.BLUE },
        ],
      }),
      member('private-drawn'),
      member('deck-tail'),
    ]);
    const initial = session.state!;
    expect(initial.activeEffect).toMatchObject({
      abilityId: AUTO,
      sourceCardId: kanata.instanceId,
      selectableCardIds: ['target'],
      minSelectableCards: 0,
      maxSelectableCards: 1,
      confirmSelectionLabel: '放置入休息室',
      skipSelectionLabel: '不放置',
    });
    const seq = session.getCurrentPublicEventSeq();
    expect(confirm(session, P1, ['target']).success).toBe(true);
    const displayed = session.state!;
    expect(displayed.activeEffect).toMatchObject({
      stepId: PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID,
      publicCardSelectionAutoAdvanceAt: 12_000,
      revealedCardIds: ['target'],
    });
    expect(displayed.resolutionZone.revealedCardIds).toEqual(['target']);
    expect(displayed.players[0].waitingRoom.cardIds).toEqual([]);
    expect(uses(displayed)).toHaveLength(0);
    expect(events(displayed, TriggerCondition.ON_CHEER)).toHaveLength(1);
    expect(events(displayed, TriggerCondition.ON_REVEALED_CHEER_CARDS_MOVED)).toEqual([]);
    expect(session.getPublicEventsSince(seq).some((e) => e.type === 'CardMovedPublic')).toBe(false);
    for (const viewer of [P1, P2]) {
      const view = session.getPlayerViewState(viewer)!;
      expect(view.activeEffect).toMatchObject({
        revealedObjectIds: [createPublicObjectId('target')],
        publicCardSelectionAutoAdvanceAfterMs: 2_000,
      });
      expect(view.objects[createPublicObjectId('target')]?.surface).toBe('FRONT');
    }
    const retry = createAutoAdvancePublicCardSelectionCommand(
      P2,
      displayed.activeEffect!.id,
      12_000
    );
    expect(session.executeCommand(retry).success).toBe(false);
    advance();
    expect(session.executeCommand(retry).success).toBe(false);
    const done = session.state!;
    expect(done.activeEffect).toBeNull();
    expect(done.pendingAbilities).toEqual([]);
    expect(done.players[0].waitingRoom.cardIds).toEqual(['target']);
    expect(done.resolutionZone.revealedCardIds).toEqual(['extra']);
    expect(done.players[0].hand.cardIds).toEqual(['set-draw', 'private-drawn']);
    expect(uses(done)).toHaveLength(1);
    expect(events(done, TriggerCondition.ON_REVEALED_CHEER_CARDS_MOVED)).toMatchObject([
      {
        movedCardIds: ['target'],
        destination: 'WAITING_ROOM',
        cause: { playerId: P1, abilityId: AUTO, sourceCardId: 'kanata' },
      },
    ]);
    expect(events(done, TriggerCondition.ON_CHEER)).toMatchObject([
      { playerId: P1, revealedCardIds: ['target'], additional: false },
      { playerId: P1, revealedCardIds: ['extra'], additional: true, totalBlade: 1 },
    ]);
    const logs = session.getPublicEventsSince(seq);
    expect(JSON.stringify(logs)).not.toContain('private-drawn');
    expect(JSON.stringify(logs)).not.toContain('deck-tail');
    expectPublicMovements(logs, 'extra');
    expect(cheer(done).pendingAbilities).toEqual([]);
    expect(cheer({ ...done, turnCount: done.turnCount + 1 }).pendingAbilities).toHaveLength(1);
    execute(createSubmitJudgmentCommand(P1, new Map()));
    expect(session.state!.liveResolution.liveResults.get('song')).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toEqual(['set-draw', 'private-drawn']);
  });

  it('不限制团体或种类，只开放本次仍公开且没有有效判心的己方卡，放弃后仍可诱发', () => {
    const state = grant(
      setup([
        member('off-group', 'off-group', P1, { groupNames: ['Aqours'], cost: 10 }),
        live('song'),
        member('granted'),
        member('invalid', 'invalid', P1, { bladeHearts: null as never }),
        live('score', 'score', { bladeHearts: [{ effect: BladeHeartEffect.SCORE }] }),
        member('draw', 'draw', P1, { bladeHearts: [{ effect: BladeHeartEffect.DRAW }] }),
        member('drawn'),
        member('later'),
      ])
    );
    const opp = member('opp', 'opp', P2);
    const both = updatePlayer(registerCards(state, [opp]), P2, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: ['opp'] },
    }));
    const opponent = cheer(both, 1, false, P2);
    expect(opponent.pendingAbilities).toEqual([]);
    const queued = cheer(opponent, 6);
    const session = sessionFor(resolvePendingCardEffects(queued).gameState);
    expect(session.state!.activeEffect?.selectableCardIds).toEqual(['off-group', 'song']);
    for (const ids of [['off-group', 'song'], ['song', 'song'], ['granted'], ['later'], ['opp']]) {
      expect(confirm(session, P1, ids).success).toBe(false);
    }
    expect(confirm(session, P2, ['song']).success).toBe(false);
    expect(session.state!.activeEffect?.abilityId).toBe(AUTO);
    const seq = session.getCurrentPublicEventSeq();
    expect(confirm(session, P1, []).success).toBe(true);
    const done = session.state!;
    expect(done.activeEffect).toBeNull();
    expect(done.resolutionZone).toEqual(queued.resolutionZone);
    expect(done.players[0].waitingRoom.cardIds).toEqual([]);
    expect(events(done, TriggerCondition.ON_CHEER)).toHaveLength(2);
    expect(session.getPublicEventsSince(seq).some((e) => e.type === 'CardMovedPublic')).toBe(false);
    expect(uses(done)).toEqual([]);
    expect(cheer(done).pendingAbilities).toHaveLength(1);
  });

  it('无目标时正常进入判定，不消耗次数，追加声援不诱发', () => {
    const { session, execute } = performance([
      live('blue', 'blue', {
        bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.BLUE }],
      }),
      member('later'),
    ]);
    const done = session.state!;
    expect(done.activeEffect).toBeNull();
    expect(done.pendingAbilities).toEqual([]);
    expect(
      done.actionHistory.some(
        (a) => a.payload.abilityId === AUTO && a.payload.step === 'NO_REVEALED_CHEER_TARGET'
      )
    ).toBe(true);
    expect(uses(done)).toEqual([]);
    expect(cheer(done, 1, true).pendingAbilities).toEqual([]);
    expect(cheer(done).pendingAbilities).toHaveLength(1);
    execute(createSubmitJudgmentCommand(P1, new Map()));
    expect(session.state!.liveResolution.liveResults.get('song')).toBe(true);
  });

  it('两名彼方分别记次，前一张完成追加声援后下一张才重查目标', () => {
    const second = createDecember13DraftCard('PL!N-ad1-001', P1, 'second');
    const queued = cheer(
      setup([member('target'), live('extra'), member('last'), member('tail')], [kanata, second])
    );
    const session = sessionFor(resolvePendingCardEffects(queued).gameState);
    const order = session.state!.activeEffect!;
    expect(order.canResolveInOrder).toBe(true);
    const ordered = session.executeCommand(
      createConfirmEffectStepCommand(P1, order.id, undefined, undefined, true)
    );
    expect(ordered.success, ordered.error).toBe(true);
    expect(confirm(session, P1, ['target']).success).toBe(true);
    expect(session.state!.pendingAbilities).toMatchObject([{ sourceCardId: 'second' }]);
    confirmPublicSelectionIfNeeded(session);
    expect(session.state!.activeEffect).toMatchObject({
      sourceCardId: 'second',
      selectableCardIds: ['extra'],
    });
    expect(confirm(session, P1, ['extra']).success).toBe(true);
    confirmPublicSelectionIfNeeded(session);
    const done = session.state!;
    expect(uses(done).map((a) => a.payload.sourceCardId)).toEqual(['kanata', 'second']);
    expect(done.players[0].waitingRoom.cardIds).toEqual(['target', 'extra']);
    expect(done.resolutionZone.revealedCardIds).toEqual(['last']);
    expect(events(done, TriggerCondition.ON_CHEER)).toHaveLength(3);
    expect(done.pendingAbilities).toEqual([]);
    expect(done.activeEffect).toBeNull();
  });

  it.each(['不再公开', '离开处理区', '移出本次声援', '获得判心'])(
    '展示后%s，不移动、不计次或追加声援',
    (change) => {
      const { session, advance } = performance([member('target'), member('extra'), member('tail')]);
      expect(confirm(session, P1, ['target']).success).toBe(true);
      const state = session.state!;
      if (change === '获得判心') {
        setState(session, grant(state));
      } else if (change === '移出本次声援') {
        setState(session, {
          ...state,
          liveResolution: { ...state.liveResolution, firstPlayerCheerCardIds: [] },
        });
      } else {
        setState(session, {
          ...state,
          resolutionZone: {
            ...state.resolutionZone,
            ...(change === '不再公开' ? { revealedCardIds: [] } : { cardIds: [] }),
          },
        });
      }
      const seq = session.getCurrentPublicEventSeq();
      advance();
      expect(session.getPublicEventsSince(seq).some((e) => e.type === 'CardMovedPublic')).toBe(
        false
      );
      expect(session.state!.players[0].waitingRoom.cardIds).toEqual([]);
      expect(session.state!.players[0].mainDeck.cardIds).toEqual(['extra', 'tail']);
      expect(events(session.state!, TriggerCondition.ON_REVEALED_CHEER_CARDS_MOVED)).toEqual([]);
      expect(uses(session.state!)).toEqual([]);
      expect(session.state!.activeEffect?.selectableCardIds).toEqual([]);
      expect(confirm(session, P1, []).success).toBe(true);
      expect(session.state!.activeEffect).toBeNull();
    }
  );

  it('空库时先送入休息室再刷新，重复公开同一实体仍只有一个可移动目标', () => {
    const { session, advance } = performance([member('target')]);
    expect(confirm(session, P1, ['target']).success).toBe(true);
    const seq = session.getCurrentPublicEventSeq();
    advance();
    const done = session.state!;
    expect(events(done, TriggerCondition.ON_CHEER)).toMatchObject([
      { revealedCardIds: ['target'], additional: false },
      { revealedCardIds: ['target'], additional: true },
    ]);
    expect(events(done, TriggerCondition.ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK)).toMatchObject([
      { movedCardIds: ['target'], cause: { ruleAction: 'REFRESH' } },
    ]);
    expect(done.players[0].waitingRoom.cardIds).toEqual([]);
    expect(done.resolutionZone.cardIds).toEqual(['target']);
    expect(uses(done)).toHaveLength(1);
    const logs = session.getPublicEventsSince(seq);
    expectPublicMovements(logs, 'target');
    expect(
      logs.filter((event) => event.type === 'CardMovedPublic' || event.type === 'DeckRefreshed')
    ).toMatchObject([
      { type: 'CardMovedPublic', to: { zone: ZoneType.WAITING_ROOM } },
      { type: 'DeckRefreshed', ownerSeat: 'FIRST', movedCount: 1 },
      { type: 'CardMovedPublic', from: { zone: ZoneType.MAIN_DECK } },
    ]);
    expect(selectRevealedCheerCardIds(done, P1)).toEqual(['target']);
  });

  it('旧待机按触发时的来源计次，不占用同一实体重登后的次数', () => {
    const queued = cheer(setup([member('target'), member('extra'), member('next')]));
    const left = sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
      queued,
      P1,
      'kanata',
      enqueueTriggeredCardEffects
    )!.gameState;
    const returned = playMemberFromZoneToStageSlotWithReplacement(left, P1, {
      sourceZone: ZoneType.WAITING_ROOM,
      cardId: 'kanata',
      toSlot: SlotPosition.CENTER,
    })!.gameState;
    const session = sessionFor(resolvePendingCardEffects(returned).gameState);
    const oldLifecycle = queued.pendingAbilities[0]!.sourceLifecycleId;
    expect(oldLifecycle).toBeDefined();
    expect(session.state!.activeEffect?.sourceLifecycleId).toBe(oldLifecycle);
    expect(confirm(session, P1, ['target']).success).toBe(true);
    expect(session.state!.activeEffect?.sourceLifecycleId).toBe(oldLifecycle);
    confirmPublicSelectionIfNeeded(session);
    expect(uses(session.state!)).toMatchObject([{ payload: { sourceLifecycleId: oldLifecycle } }]);
    const next = cheer(session.state!);
    expect(next.pendingAbilities).toHaveLength(1);
    expect(next.pendingAbilities[0]!.sourceLifecycleId).not.toBe(oldLifecycle);
  });
});
