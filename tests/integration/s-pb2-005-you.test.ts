import { describe, expect, it } from 'vitest';
import {
  ABILITY_ORDER_SELECTION_ID,
  confirmActiveEffectStep,
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  S_PB2_005_AUTO_ON_CHEER_AQOURS_LIVE_ADDITIONAL_CHEER_ABILITY_ID as AUTO,
  S_PB2_005_LIVE_SUCCESS_TEN_REVEALED_CHEER_DRAW_ONE_ABILITY_ID as LIVE_SUCCESS,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { getAbilitySourceLifecycleId } from '../../src/application/card-effects/runtime/ability-source-lifecycle';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import { playMemberFromZoneToStageSlotWithReplacement } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { moveRevealedCheerCardsAndEnqueueTriggers } from '../../src/application/card-effects/runtime/revealed-cheer-movement-triggers';
import { revealCheerCardsFromMainDeck } from '../../src/application/effects/cheer';
import {
  createConfirmStepCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import {
  createCardInstance,
  createHeartRequirement,
  type CardInstance,
} from '../../src/domain/entities/card';
import {
  emitGameEvent,
  registerCards,
  updatePlayer,
  type GameState,
} from '../../src/domain/entities/game';
import { createLiveSuccessEvent } from '../../src/domain/events/game-events';
import {
  BladeHeartEffect,
  GamePhase,
  HeartColor,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { getPb2CardDefinition } from '../fixtures/s-pb2-dec05';
import {
  confirm,
  gameWith,
  hand,
  live,
  liveZone,
  member,
  P1,
  P2,
  sessionFor,
  stage,
} from '../helpers/modifier-workflow-fixtures';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const AUTO_TEXT =
  '【自动】【１回合１次】自己进行声援时，因声援被公开的自己的卡片中存在『Aqours』的LIVE卡的场合，追加进行２张卡片的声援。';
const LIVE_SUCCESS_TEXT = '【LIVE成功时】因声援被公开的自己的卡片大于等于１０张的场合，抽１张卡。';
const youData = getPb2CardDefinition('PL!S-pb2-005-R');
const you = createCardInstance(youData, P1, 'you');
const aqoursLive = createCardInstance(getPb2CardDefinition('PL!S-pb2-040-L'), P1, 'aqours-live');

function gameWithDeck(deck: readonly CardInstance[], sources: readonly CardInstance[] = [you]) {
  return updatePlayer(stage(gameWith([...sources, ...deck]), sources), P1, (player) => ({
    ...player,
    mainDeck: { ...player.mainDeck, cardIds: deck.map((card) => card.instanceId) },
  }));
}

function enqueueCheer(game: GameState, count: number, playerId = P1, additional = false) {
  const reveal = revealCheerCardsFromMainDeck(game, playerId, count, { additional });
  return {
    game: enqueueTriggeredCardEffects(reveal.gameState, [TriggerCondition.ON_CHEER], {
      cheerEvents: [reveal.cheerEvent],
    }),
    event: reveal.cheerEvent,
  };
}

function confirmCurrent(game: GameState) {
  expect(game.activeEffect?.metadata?.confirmOnlyPendingAbility).toBe(true);
  return confirmActiveEffectStep(game, P1, game.activeEffect!.id);
}

function autoUses(game: GameState) {
  return game.actionHistory.filter(
    (action) => action.payload.abilityId === AUTO && action.payload.step === 'ABILITY_USE'
  );
}

function cheerEvents(game: GameState) {
  return game.eventLog.flatMap(({ event }) =>
    event.eventType === TriggerCondition.ON_CHEER && 'revealedCardIds' in event ? [event] : []
  );
}

function leaveStage(game: GameState) {
  return sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
    game,
    P1,
    you.instanceId,
    enqueueTriggeredCardEffects
  )!.gameState;
}

describe('PL!S-pb2-005 费用10「渡边曜」', () => {
  it('按基础编号登记两个完整段落，并按印刷费用从手牌登场', () => {
    for (const code of [youData.cardCode, 'PL!S-pb2-005-P+']) {
      expect(getCardAbilityDefinitionsForCardCode(code)).toEqual([
        expect.objectContaining({ abilityId: AUTO, effectText: AUTO_TEXT, perTurnLimit: 1 }),
        expect.objectContaining({ abilityId: LIVE_SUCCESS, effectText: LIVE_SUCCESS_TEXT }),
      ]);
    }
    expectMemberPlayAtPrintedCost(youData);
  });

  it.each([true, false])(
    '真实规则模式按追加蓝判心决定 LIVE 成败，并只在成功后检查十张门槛 (%s)',
    (hasAdditionalBlue) => {
      const bladePartner = member('blade-partner', 'blade-partner', P1, { blade: 3 });
      const song = live('own-song', 'own-song', {
        requirements: createHeartRequirement({ [HeartColor.BLUE]: 2 }),
      });
      const ordinaryAqoursLive = live('ordinary-aqours-live', 'ordinary-aqours-live', {
        groupNames: ['Aqours'],
        bladeHearts: [{ effect: BladeHeartEffect.DRAW }],
      });
      const extraBlue = member('extra-blue', 'extra-blue', P1, {
        bladeHearts: hasAdditionalBlue
          ? [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.BLUE }]
          : [],
      });
      const extraDraw = member('extra-draw', 'extra-draw', P1, {
        bladeHearts: [{ effect: BladeHeartEffect.DRAW }],
      });
      const normalCards = [
        ordinaryAqoursLive,
        ...Array.from({ length: 7 }, (_, index) => member(`normal-${index + 2}`)),
      ];
      const deck = [
        member('draw-from-live-set'),
        ...normalCards,
        member('draw-from-normal'),
        extraBlue,
        extraDraw,
        member('draw-from-additional'),
        member('draw-from-success'),
        member('reserve'),
      ];
      const session = sessionFor({
        ...hand(registerCards(gameWithDeck(deck, [you, bladePartner]), [song]), [song]),
        isStarted: true,
        turnCount: 2,
        currentPhase: GamePhase.LIVE_SET_PHASE,
        currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
      });
      function execute(command: GameCommand) {
        const result = session.executeCommand(command);
        expect(result.success, result.error).toBe(true);
      }

      expect(session.manualOperationMode).toBe('RULES');
      execute(createSetLiveCardCommand(P1, song.instanceId, true));
      execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
      execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
      execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
      expect(session.state!.activeEffect).toMatchObject({ abilityId: AUTO });
      expect(cheerEvents(session.state!)[0]).toMatchObject({
        totalBlade: 8,
        revealedCardIds: normalCards.map((card) => card.instanceId),
      });
      expect(session.state!.players[0].hand.cardIds).toEqual([
        'draw-from-live-set',
        'draw-from-normal',
      ]);
      expect(session.state!.liveResolution.firstPlayerCheerCardIds).toEqual(
        normalCards.map((card) => card.instanceId)
      );
      expect(confirm(session, P1).success).toBe(true);
      expect(cheerEvents(session.state!)).toEqual([
        expect.objectContaining({ totalBlade: 8, automated: true, additional: false }),
        expect.objectContaining({
          automated: true,
          additional: true,
          revealedCardIds: ['extra-blue', 'extra-draw'],
        }),
      ]);
      expect(session.state!.players[0].hand.cardIds).toEqual([
        'draw-from-live-set',
        'draw-from-normal',
        'draw-from-additional',
      ]);
      expect(autoUses(session.state!)).toHaveLength(1);

      execute(createSubmitJudgmentCommand(P1, new Map()));
      expect(session.state!.liveResolution.liveResults.get(song.instanceId)).toBe(
        hasAdditionalBlue
      );
      execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
      if (!hasAdditionalBlue) {
        expect(session.state!.activeEffect?.abilityId).not.toBe(LIVE_SUCCESS);
        expect(session.state!.players[0].mainDeck.cardIds[0]).toBe('draw-from-success');
        return;
      }
      expect(session.state!.activeEffect).toMatchObject({
        abilityId: LIVE_SUCCESS,
        effectText: `${LIVE_SUCCESS_TEXT}（本次自己因声援公开10张，满足条件，实际抽1张卡。）`,
      });
      expect(confirm(session, P1).success).toBe(true);
      expect(session.state!.players[0].hand.cardIds).toEqual([
        'draw-from-live-set',
        'draw-from-normal',
        'draw-from-additional',
        'draw-from-success',
      ]);
      expect(session.state!.pendingAbilities).toEqual([]);
    }
  );

  it('后续普通声援和重复事件不再次使用同一来源', () => {
    const game = gameWithDeck([
      aqoursLive,
      member('extra-1'),
      member('extra-2'),
      member('next-normal'),
      member('reserve'),
    ]);
    const { game: queued, event } = enqueueCheer(game, 1);
    const enqueueOriginalAgain = (state: GameState) =>
      enqueueTriggeredCardEffects(state, [TriggerCondition.ON_CHEER], { cheerEvents: [event] });
    expect(enqueueOriginalAgain(queued).pendingAbilities).toEqual(queued.pendingAbilities);
    const open = resolvePendingCardEffects(queued).gameState;
    expect(open.activeEffect?.effectText).toBe(
      `${AUTO_TEXT}（当前自己声援公开的『Aqours』LIVE卡有1张，满足条件，实际追加进行2张卡片的声援。）`
    );
    const state = enqueueCheer(confirmCurrent(open), 1).game;
    expect(cheerEvents(state).map((event) => [event.additional, event.revealedCardIds])).toEqual([
      [false, ['aqours-live']],
      [true, ['extra-1', 'extra-2']],
      [false, ['next-normal']],
    ]);
    expect(state.activeEffect).toBeNull();
    expect(autoUses(state)).toHaveLength(1);
    expect(enqueueOriginalAgain(state).pendingAbilities).toEqual([]);
  });

  it('非 Aqours LIVE、Aqours 成员、对手声援和独立追加事件均不能满足或诱发第一段', () => {
    const opponentLive = createCardInstance(aqoursLive.data, P2, 'opponent-aqours-live');
    const initial = registerCards(
      gameWithDeck([
        live('other-group-live'),
        member('aqours-member', 'aqours-member', P1, { groupNames: ['Aqours'] }),
        aqoursLive,
        member('reserve'),
      ]),
      [opponentLive]
    );
    const game = updatePlayer(initial, P2, (player) => ({
      ...player,
      mainDeck: { ...player.mainDeck, cardIds: [opponentLive.instanceId] },
    }));
    const opponentsCheer = enqueueCheer(game, 1, P2).game;
    expect(opponentsCheer.pendingAbilities).toEqual([]);
    expect(enqueueCheer(gameWithDeck([aqoursLive]), 1, P1, true).game.pendingAbilities).toEqual([]);
    const queued = enqueueCheer(opponentsCheer, 2).game;
    const confirmed = confirmCurrent(resolvePendingCardEffects(queued).gameState);
    expect(cheerEvents(confirmed).some((event) => event.additional)).toBe(false);
    expect(autoUses(confirmed)).toHaveLength(1);
    expect(enqueueCheer(confirmed, 1).game.pendingAbilities).toEqual([]);
  });

  it('按结算顺序读取先结算且已移出处理区的追加声援，短库报告并追加实际一张', () => {
    const game = gameWithDeck([member('ordinary'), aqoursLive, member('last')]);
    const queued = enqueueCheer(game, 1).game;
    const afterEarlierAdditional = enqueueCheer(queued, 1, P1, true).game;
    const afterMove = moveRevealedCheerCardsAndEnqueueTriggers(
      afterEarlierAdditional,
      P1,
      [aqoursLive.instanceId],
      'HAND',
      {
        id: 'earlier-effect',
        abilityId: 'test:earlier-effect',
        sourceCardId: you.instanceId,
        controllerId: P1,
      }
    )!.gameState;
    const open = resolvePendingCardEffects(afterMove).gameState;
    expect(open.activeEffect?.effectText).toContain('有1张，满足条件，实际追加进行1张');
    const done = confirmCurrent(open);
    expect(cheerEvents(done).at(-1)).toMatchObject({ totalBlade: 2, revealedCardIds: ['last'] });
    expect(autoUses(done)).toHaveLength(1);
  });

  it('两个实体分别计次，顺序发动后只有两个追加批次', () => {
    const anotherYou = createCardInstance(
      { ...youData, cardCode: 'PL!S-pb2-005-P+' },
      P1,
      'another-you'
    );
    const deck = [aqoursLive, ...Array.from({ length: 5 }, (_, index) => member(`deck-${index}`))];
    const queued = enqueueCheer(gameWithDeck(deck, [you, anotherYou]), 1).game;
    const open = resolvePendingCardEffects(queued).gameState;
    expect(open.activeEffect?.abilityId).toBe(ABILITY_ORDER_SELECTION_ID);
    const done = confirmActiveEffectStep(open, P1, open.activeEffect!.id, null, undefined, true);
    expect(autoUses(done).map((action) => action.payload.sourceCardId)).toEqual([
      'you',
      'another-you',
    ]);
    expect(cheerEvents(done).filter((event) => event.additional)).toHaveLength(2);
    expect(done.pendingAbilities).toEqual([]);
    expect(done.activeEffect).toBeNull();
  });

  it('来源离场再登场保留既有诱发及独立的新生命周期次数', () => {
    const deck = [aqoursLive, ...Array.from({ length: 6 }, (_, index) => member(`deck-${index}`))];
    const queued = enqueueCheer(gameWithDeck(deck), 1).game;
    const previousLifecycle = queued.pendingAbilities[0]?.sourceLifecycleId;
    const reentered = playMemberFromZoneToStageSlotWithReplacement(leaveStage(queued), P1, {
      sourceZone: ZoneType.WAITING_ROOM,
      cardId: you.instanceId,
      toSlot: SlotPosition.CENTER,
    })!;
    const currentLifecycle = getAbilitySourceLifecycleId(reentered.gameState, AUTO, you.instanceId);
    expect(currentLifecycle).not.toBe(previousLifecycle);
    const first = confirmCurrent(resolvePendingCardEffects(reentered.gameState).gameState);
    const next = enqueueCheer(first, 1).game;
    const done = confirmCurrent(resolvePendingCardEffects(next).gameState);
    expect(autoUses(done).map((action) => action.payload.sourceLifecycleId)).toEqual([
      previousLifecycle,
      currentLifecycle,
    ]);
  });

  it.each([9, 10])('成功段以自己实际公开 %i 张判门槛，计入已移走的牌且不计对手', (count) => {
    const deck = [
      ...Array.from({ length: count }, (_, index) => member(`own-cheer-${index}`)),
      member('success-draw'),
      member('reserve'),
    ];
    const song = live('success-song');
    const opponentCards = [
      member('opponent-1', 'opponent-1', P2),
      member('opponent-2', 'opponent-2', P2),
    ];
    const initial = liveZone(registerCards(gameWithDeck(deck), [song, ...opponentCards]), song);
    const game = updatePlayer(initial, P2, (player) => ({
      ...player,
      mainDeck: { ...player.mainDeck, cardIds: opponentCards.map((card) => card.instanceId) },
    }));
    const ordinary = revealCheerCardsFromMainDeck(game, P1, count - 2);
    const extra = revealCheerCardsFromMainDeck(ordinary.gameState, P1, 2, { additional: true });
    const moved = moveRevealedCheerCardsAndEnqueueTriggers(
      extra.gameState,
      P1,
      ['own-cheer-0'],
      'HAND',
      {
        id: 'test-move-cheer',
        abilityId: 'test:move-cheer',
        sourceCardId: you.instanceId,
        controllerId: P1,
      }
    )!.gameState;
    const opponent = revealCheerCardsFromMainDeck(moved, P2, 20).gameState;
    expect(cheerEvents(opponent).at(-1)).toMatchObject({
      playerId: P2,
      revealedCardIds: ['opponent-1', 'opponent-2'],
    });
    const successEvent = createLiveSuccessEvent(P1, [song.instanceId], 4);
    const succeeded = {
      ...opponent,
      liveResolution: {
        ...opponent.liveResolution,
        liveResults: new Map([[song.instanceId, true]]),
      },
    };
    const queued = enqueueTriggeredCardEffects(
      emitGameEvent(succeeded, successEvent),
      [TriggerCondition.ON_LIVE_SUCCESS],
      { liveSuccessEvents: [successEvent] }
    );
    const open = resolvePendingCardEffects(leaveStage(queued)).gameState;
    expect(open.activeEffect?.effectText).toContain(`本次自己因声援公开${count}张`);
    const done = confirmCurrent(open);
    expect(done.players[0].hand.cardIds).toEqual(
      count === 10 ? ['own-cheer-0', 'success-draw'] : ['own-cheer-0']
    );
    expect(done.pendingAbilities).toEqual([]);
  });
});
