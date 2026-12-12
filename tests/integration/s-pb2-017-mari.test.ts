import { describe, expect, it } from 'vitest';
import { enqueueTriggeredCardEffects } from '../../src/application/card-effect-runner';
import {
  S_PB2_017_GRANTED_OPPONENT_PERFORMANCE_END_CLEAR_REMAINING_HEARTS_ABILITY_ID as GRANTED,
  S_PB2_017_ON_ENTER_DRAW_OR_GAIN_BLUE_HEART_ABILITY_ID as ON_ENTER,
  N_BP8_029_LIVE_SUCCESS_RED_REMAINING_HEART_SCORE_CLEAR_ABILITY_ID as CIRCLE,
} from '../../src/application/card-effects/ability-ids';
import {
  getCardAbilityDefinitionById,
  getCardAbilityDefinitionsForCardCode,
} from '../../src/application/card-effects/definitions/lookup';
import { getStageMemberLifecycleId } from '../../src/application/card-effects/runtime/ability-source-lifecycle';
import { moveMemberBetweenSlotsAndEnqueueTriggers } from '../../src/application/card-effects/runtime/member-slot-moved-triggers';
import { playMemberFromZoneToEmptySlot } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { returnStageMemberToHandAndEnqueueTriggers } from '../../src/application/card-effects/runtime/return-stage-member-to-hand';
import {
  createAutoAdvancePublicEffectChoiceCommand,
  createConfirmEffectChoiceCommand,
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createEndPhaseCommand,
  createPlayMemberToSlotCommand,
  createSelectSuccessLiveCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  createSubmitScoreCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { createCardInstance, createHeartRequirement } from '../../src/domain/entities/card';
import { updatePlayer, type GameState } from '../../src/domain/entities/game';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import { DARK_HEXTECH_RULES_VERSION } from '../../src/domain/hextech/catalog';
import { GAME_STATE_SCHEMA_VERSION } from '../../src/server/services/replay-constants';
import {
  rehydrateAuthorityGameState,
  serializeReplayPayload,
} from '../../src/server/services/replay-payload-serialization';
import { getMemberEffectiveHeartIcons } from '../../src/domain/rules/live-modifiers';
import {
  CardType,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  TurnType,
  ZoneType,
} from '../../src/shared/types/enums';
import { getPb2CardDefinition } from '../fixtures/s-pb2-dec12';
import {
  gameWith,
  hand,
  live,
  member,
  P1,
  P2,
  setState,
  stage,
} from '../helpers/modifier-workflow-fixtures';

const DRAW = 'draw-one';
const GAIN = 'gain-blue-heart-and-auto';
const END = TriggerCondition.ON_PERFORMANCE_PHASE_END;

function blueHearts(game: GameState) {
  return getMemberEffectiveHeartIcons(game, P1, 'mari')
    .filter(({ color }) => color === HeartColor.BLUE)
    .reduce((total, heart) => total + heart.count, 0);
}

function setup({ second = false, partner = true, repeat = false } = {}) {
  const print = second ? 'PL!S-pb2-017-R' : 'PL!S-pb2-017-P+';
  const mari = createCardInstance(getPb2CardDefinition(print), P1, 'mari');
  const riko = member('TEST-RIKO', 'riko', P1, {
    name: '桜内梨子',
    unitName: partner ? '「GuiltyKiss」' : 'AZALEA',
    cardText: '『Guilty Kiss』',
    hearts: [],
  });
  const opponent = member('TEST-OPPONENT', 'opponent', P2, {
    unitName: 'Guilty Kiss',
    hearts: [
      { color: HeartColor.RED, count: 8 },
      { color: HeartColor.GREEN, count: 3 },
    ],
  });
  const ownLive = repeat
    ? live('PL!S-pb2-042-L', 'own', {
        name: 'New Romantic Sailors',
        score: 8,
        requirements: createHeartRequirement({ RED: 2, GREEN: 2, BLUE: 8, RAINBOW: 6 }),
      })
    : live('TEST-BLUE', 'own', { score: 2, requirements: createHeartRequirement({ BLUE: 3 }) });
  const otherLive = createCardInstance(
    live('PL!N-bp8-029-L', 'circle', {
      name: 'Circle of Love',
      score: 1,
      requirements: createHeartRequirement({ RED: 2, RAINBOW: 1 }),
    }).data,
    P2,
    'circle'
  );
  const energy = Array.from({ length: 13 }, (_, i) =>
    createCardInstance(
      { cardCode: 'TEST-ENERGY', cardType: CardType.ENERGY, name: '能量' },
      P1,
      `energy-${i}`
    )
  );
  const deck = [P1, P2].flatMap((id) =>
    Array.from({ length: 10 }, (_, i) => member('TEST-DECK', `${id}-deck-${i}`, id))
  );
  let game = gameWith([mari, riko, opponent, ownLive, otherLive, ...energy, ...deck]);
  game = stage(stage(hand(hand(game, [mari, ownLive]), [otherLive], P2), [riko]), [opponent], P2);
  for (const id of [P1, P2]) {
    game = updatePlayer(game, id, (p) => ({
      ...p,
      mainDeck: {
        ...p.mainDeck,
        cardIds: deck.filter((card) => card.ownerId === id).map((card) => card.instanceId),
      },
      energyZone:
        id === P1
          ? energy.reduce((zone, c) => addCardToStatefulZone(zone, c.instanceId), p.energyZone)
          : p.energyZone,
    }));
  }
  let now = 5000;
  const session = createGameSession({ now: () => now });
  session.restoreRuntimeState({
    authorityState: {
      ...game,
      turnCount: 2,
      isStarted: true,
      currentPhase: GamePhase.MAIN_PHASE,
      firstPlayerIndex: second ? 1 : 0,
      currentTurnType: second ? TurnType.SECOND_PLAYER_TURN : TurnType.FIRST_PLAYER_TURN,
    },
    currentPublicSeq: 0,
  });
  const execute = (command: GameCommand) => {
    const result = session.executeCommand(command);
    expect(result.success, `${command.type} ${result.error ?? ''}`).toBe(true);
  };
  expect(session.manualOperationMode).toBe('RULES');
  execute(createPlayMemberToSlotCommand(P1, mari.instanceId, SlotPosition.CENTER));
  expect(
    [...session.state!.players[0].energyZone.cardStates.values()].filter(
      (entry) => entry.orientation === OrientationState.WAITING
    )
  ).toHaveLength(13);

  function choose(option: string, beforeResolve?: () => void) {
    const effect = session.state!.activeEffect!;
    expect(effect).toMatchObject({
      abilityId: ON_ENTER,
      canSkipSelection: false,
      effectChoice: { mode: 'SINGLE' },
    });
    const before = session.state!;
    execute(createConfirmEffectChoiceCommand(P1, effect.id, { selectedEffectOptionIds: [option] }));
    const revealed = session.state!.activeEffect!;
    expect(revealed.effectChoice?.selectedOptionIds).toEqual([option]);
    expect(session.state!.liveResolution.liveModifiers).toEqual(
      before.liveResolution.liveModifiers
    );
    expect(session.state!.players[0].hand.cardIds).toEqual(before.players[0].hand.cardIds);
    const deadline = revealed.publicEffectChoiceAutoAdvanceAt!;
    const advance = createAutoAdvancePublicEffectChoiceCommand(P2, effect.id, deadline);
    expect(session.executeCommand(advance).success).toBe(false);
    beforeResolve?.();
    now = deadline;
    execute(advance);
    expect(session.executeCommand(advance).success).toBe(false);
  }
  function startLive(own = true, other = true) {
    execute(createEndPhaseCommand(P1));
    if (!second) execute(createEndPhaseCommand(P2));
    const order = second ? [P2, P1] : [P1, P2];
    for (const [index, id] of order.entries()) {
      if (id === P1 ? own : other)
        execute(createSetLiveCardCommand(id, id === P1 ? 'own' : 'circle', true));
      execute(
        createConfirmStepCommand(
          id,
          index === 0 ? SubPhase.LIVE_SET_FIRST_PLAYER : SubPhase.LIVE_SET_SECOND_PLAYER
        )
      );
    }
  }
  function judge(id: string) {
    execute(createConfirmStepCommand(id, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    execute(createSubmitJudgmentCommand(id, new Map()));
    const judged = session.state!;
    execute(createConfirmStepCommand(id, SubPhase.PERFORMANCE_JUDGMENT));
    return judged;
  }
  function repeatOnEnter() {
    execute(
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        undefined,
        undefined,
        ['riko', 'mari']
      )
    );
    execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, 'mari'));
    choose(GAIN);
    expect(session.state!.delegatedAbilitySequence).toBeNull();
  }
  return { session, execute, choose, startLive, judge, repeatOnEnter };
}

function leave(game: GameState) {
  return returnStageMemberToHandAndEnqueueTriggers(game, P1, 'mari', enqueueTriggeredCardEffects)!
    .gameState;
}

function leaveAndReenter(game: GameState) {
  return playMemberFromZoneToEmptySlot(leave(game), P1, {
    cardId: 'mari',
    sourceZone: ZoneType.HAND,
    toSlot: SlotPosition.RIGHT,
  })!.gameState;
}

describe('PL!S-pb2-017 费用13「小原鞠莉」', () => {
  it('全罕度仅原生登记完整登场段，授予的自动能力独立查找', () => {
    for (const code of ['PL!S-pb2-017-P+', 'PL!S-pb2-017-R', 'PL!S-pb2-017-OTHER']) {
      expect(getCardAbilityDefinitionsForCardCode(code)).toEqual([
        expect.objectContaining({
          abilityId: ON_ENTER,
          effectText: getPb2CardDefinition('PL!S-pb2-017-R').cardTextCn,
        }),
      ]);
    }
    expect(getCardAbilityDefinitionById(GRANTED)).toMatchObject({
      category: 'AUTO',
      triggerCondition: END,
      queued: true,
      implemented: true,
      effectText: '【自动】对方的表演阶段结束时，对方失去所有剩余HEART。',
    });
  });

  it('自己、对方的同组成员和其他成员卡文中的组名均不满足“其他成员”条件', () => {
    const { session } = setup({ partner: false });
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.pendingAbilities).toEqual([]);
    expect(session.state!.players[0].hand.cardIds).toEqual(['own']);
    expect(session.state!.liveResolution.liveModifiers).toEqual([]);
  });

  it('不可跳过、选多项或伪造选项，抽一分支不授予能力，对方成功时仍能按余心加分', () => {
    const { session, choose, execute, startLive, judge } = setup();
    const id = session.state!.activeEffect!.id;
    for (const ids of [[], [DRAW, GAIN], ['other']]) {
      expect(
        session.executeCommand(
          createConfirmEffectChoiceCommand(P1, id, { selectedEffectOptionIds: ids })
        ).success
      ).toBe(false);
    }
    choose(DRAW);
    expect(session.state!.players[0].hand.cardIds).toEqual(['own', `${P1}-deck-0`]);
    expect(session.state!.liveResolution.liveModifiers).toEqual([]);
    startLive(false);
    judge(P2);
    expect(session.state!.eventLog.some(({ event }) => event.eventType === END)).toBe(false);
    expect(session.state!.activeEffect?.abilityId).toBe(CIRCLE);
    execute(createConfirmEffectStepCommand(P2, session.state!.activeEffect!.id));
    expect(session.state!.liveResolution.playerScores.get(P2)).toBe(4);
  });

  it.each([false, true])(
    '先后攻均在对方判定后、LIVE成功前清空余心，且不改己方或必要HEART (后攻 %s)',
    (second) => {
      const { session, execute, choose, startLive, judge } = setup({ second });
      choose(GAIN);
      expect(blueHearts(session.state!)).toBe(3);
      expect(session.state!.players[0].hand.cardIds).toEqual(['own']);
      startLive();
      const own = !second ? judge(P1) : null;
      const opponent = judge(P2);
      expect(opponent.liveResolution.liveResults.get('circle')).toBe(true);
      expect(opponent.liveResolution.playerRemainingHearts.get(P2)!.length).toBeGreaterThan(0);
      expect(session.state!.liveResolution.playerRemainingHearts.get(P2)).toEqual([]);
      expect(session.state!.liveResolution.playerLiveJudgmentHearts.get(P2)).toEqual(
        opponent.liveResolution.playerLiveJudgmentHearts.get(P2)
      );
      const judged = own ?? judge(P1);
      expect(judged.liveResolution.liveResults.get('own')).toBe(true);
      expect(session.state!.liveResolution.playerRemainingHearts.get(P1)).toEqual(
        judged.liveResolution.playerRemainingHearts.get(P1)
      );
      expect(judged.liveResolution.playerRemainingHearts.get(P1)!.length).toBeGreaterThan(0);

      if (!second) execute(createConfirmStepCommand(P1, SubPhase.RESULT_FIRST_SUCCESS_EFFECTS));
      const events = session.state!.eventLog.map(({ event }) => event);
      expect(events.filter((event) => event.eventType === END)).toEqual([
        expect.objectContaining({ performerId: P2 }),
      ]);
      expect(events.findIndex((event) => event.eventType === END)).toBeLessThan(
        events.findIndex((event) => event.eventType === TriggerCondition.ON_LIVE_SUCCESS)
      );
      expect(session.state!.activeEffect?.abilityId).toBe(CIRCLE);
      execute(createConfirmEffectStepCommand(P2, session.state!.activeEffect!.id));
      expect(session.state!.liveResolution.playerScores.get(P2)).toBe(1);
      execute(
        createConfirmStepCommand(
          P2,
          second ? SubPhase.RESULT_FIRST_SUCCESS_EFFECTS : SubPhase.RESULT_SECOND_SUCCESS_EFFECTS
        )
      );
      if (second) execute(createConfirmStepCommand(P1, SubPhase.RESULT_SECOND_SUCCESS_EFFECTS));
      execute(createSubmitScoreCommand(P1));
      execute(createSubmitScoreCommand(P2));
      expect(session.state!.liveResolution.liveWinnerIds).toEqual([P1]);
      execute(createConfirmStepCommand(P1, SubPhase.RESULT_ANIMATION));
      execute(createSelectSuccessLiveCommand(P1, 'own'));
      execute(createConfirmStepCommand(P1, SubPhase.RESULT_SETTLEMENT));
      expect(session.state!.liveResolution.liveModifiers).toEqual([]);
      expect(blueHearts(session.state!)).toBe(2);
    }
  );

  it('对方跳过表演时不触发，在己方真实演出判定后也不清空己方余心', () => {
    const { session, choose, startLive, judge } = setup();
    choose(GAIN);
    startLive(true, false);
    const judged = judge(P1);
    expect(session.state!.eventLog.some(({ event }) => event.eventType === END)).toBe(false);
    expect(session.state!.liveResolution.playerRemainingHearts.get(P1)).toEqual(
      judged.liveResolution.playerRemainingHearts.get(P1)
    );
    expect(session.state!.currentPhase).toBe(GamePhase.LIVE_RESULT_PHASE);
  });

  it.each([true, false])(
    '来源离场重登，旧选择或旧授予都不能作用于新实例 (选择展示中 %s)',
    (duringChoice) => {
      const { session, choose, startLive, judge } = setup();
      const reenter = () => setState(session, leaveAndReenter(session.state!));
      choose(GAIN, duringChoice ? reenter : undefined);
      if (!duringChoice) {
        expect(blueHearts(session.state!)).toBe(3);
        reenter();
      }
      expect(session.state!.players[0].memberSlots.slots.RIGHT).toBe('mari');
      expect(blueHearts(session.state!)).toBe(2);
      expect(session.state!.liveResolution.liveModifiers).toEqual([]);
      startLive(false);
      judge(P2);
      expect(session.state!.eventLog.some(({ event }) => event.eventType === END)).toBe(false);
      expect(session.state!.liveResolution.playerRemainingHearts.get(P2)!.length).toBeGreaterThan(
        0
      );
    }
  );

  it('换位后授予仍然有效，己方没有 LIVE 也会清除对方余心', () => {
    const { session, choose, startLive, judge } = setup({ second: true });
    choose(GAIN);
    const moved = moveMemberBetweenSlotsAndEnqueueTriggers(
      session.state!,
      P1,
      'mari',
      SlotPosition.RIGHT,
      enqueueTriggeredCardEffects
    )!;
    setState(session, moved.gameState);
    expect(blueHearts(session.state!)).toBe(3);
    startLive(false);
    judge(P2);
    expect(session.state!.liveResolution.playerRemainingHearts.get(P2)).toEqual([]);
    expect(session.state!.activeEffect?.abilityId).toBe(CIRCLE);
  });

  it('触发时受黑暗海克斯抑制，已结算的蓝心仍保留，对方的余心也未受影响', () => {
    const { session, choose, startLive, judge } = setup();
    choose(GAIN);
    startLive(false);
    const game = session.state!;
    setState(session, {
      ...game,
      hextech: {
        rulesVersion: DARK_HEXTECH_RULES_VERSION,
        owned: [],
        silencedMembers: [
          {
            sourceInstanceId: 'silence',
            memberCardId: 'mari',
            playerId: P1,
            lifecycleId: getStageMemberLifecycleId(game, 'mari'),
            turn: game.turnCount,
          },
        ],
      },
    });
    const before = judge(P2);
    expect(session.state!.actionHistory).toContainEqual(
      expect.objectContaining({
        type: 'SUPPRESS_ABILITY',
        payload: expect.objectContaining({ abilityId: GRANTED }),
      })
    );
    expect(session.state!.liveResolution.playerRemainingHearts.get(P2)).toEqual(
      before.liveResolution.playerRemainingHearts.get(P2)
    );
    expect(blueHearts(session.state!)).toBe(3);
  });

  it('后攻表演时才重发并获得自动能力，不追溯已结束的对方表演', () => {
    const { session, choose, execute, startLive, judge, repeatOnEnter } = setup({
      second: true,
      repeat: true,
    });
    choose(DRAW);
    startLive();
    const opponent = judge(P2);
    repeatOnEnter();
    expect(blueHearts(session.state!)).toBe(3);
    judge(P1);
    expect(session.state!.liveResolution.playerRemainingHearts.get(P2)).toEqual(
      opponent.liveResolution.playerRemainingHearts.get(P2)
    );
    expect(session.state!.activeEffect?.abilityId).toBe(CIRCLE);
    execute(createConfirmEffectStepCommand(P2, session.state!.activeEffect!.id));
    expect(session.state!.liveResolution.playerScores.get(P2)).toBe(4);
  });

  it.each([true, false])(
    'New Romantic Sailors 重发登场产生独立实例，手选或顺序发动后续行 (顺序 %s)',
    (ordered) => {
      const { session, choose, execute, startLive, judge, repeatOnEnter } = setup({ repeat: true });
      choose(GAIN);
      startLive();
      repeatOnEnter();
      expect(blueHearts(session.state!)).toBe(4);
      expect(
        session.state!.eventLog.filter(
          ({ event }) => event.eventType === TriggerCondition.ON_ENTER_STAGE
        )
      ).toHaveLength(1);
      judge(P1);
      const before = judge(P2);
      // Resume from an authority checkpoint with the original timing, copies and order.
      const checkpoint = serializeReplayPayload(
        session.state!,
        'AUTHORITY_GAME_STATE',
        GAME_STATE_SCHEMA_VERSION
      );
      session.restoreRuntimeState({
        authorityState: rehydrateAuthorityGameState(checkpoint),
        currentPublicSeq: 0,
      });
      const order = session.state!;
      expect(order.currentPhase).toBe(GamePhase.PERFORMANCE_PHASE);
      expect(order.currentSubPhase).toBe(SubPhase.NONE);
      expect(order.liveResolution.playerRemainingHearts.get(P2)).toEqual(
        before.liveResolution.playerRemainingHearts.get(P2)
      );
      expect(
        order.eventLog.some(({ event }) => event.eventType === TriggerCondition.ON_LIVE_SUCCESS)
      ).toBe(false);
      expect(order.pendingAbilities).toHaveLength(2);
      const index = order.eventLog.findIndex(({ event }) => event.eventType === END);
      expect(
        enqueueTriggeredCardEffects(order, [END], { triggerEventLogStartIndex: index })
          .pendingAbilities
      ).toEqual(order.pendingAbilities);
      expect(new Set(order.pendingAbilities.map((pending) => pending.abilityInstanceId)).size).toBe(
        2
      );
      const options = order.activeEffect!.selectableOptions!;
      expect(options).toHaveLength(2);
      if (ordered) {
        execute(
          createConfirmEffectStepCommand(P1, order.activeEffect!.id, undefined, undefined, true)
        );
      } else {
        execute(
          createConfirmEffectStepCommand(
            P1,
            order.activeEffect!.id,
            undefined,
            undefined,
            undefined,
            options[1].id
          )
        );
        expect(session.state!.activeEffect).toMatchObject({
          abilityId: GRANTED,
          stepId: 'CONFIRM_ONLY_EFFECT',
          effectText: getCardAbilityDefinitionById(GRANTED).effectText,
        });
        // Once triggered, both effects resolve even when the grant is subsequently removed.
        setState(session, leave(session.state!));
        execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id));
      }
      const done = session.state!;
      const clears = done.actionHistory.filter(
        (action) => action.payload.step === 'CLEAR_OPPONENT_REMAINING_HEARTS'
      );
      expect(clears.map(({ payload }) => payload.pendingAbilityId)).toEqual(
        ordered ? [options[0].id, options[1].id] : [options[1].id, options[0].id]
      );
      expect(clears.map(({ payload }) => payload.lostTotalCount)).toEqual([8, 0]);
      expect(done.currentPhase).toBe(GamePhase.LIVE_RESULT_PHASE);
      expect(done.liveResolution.playerRemainingHearts.get(P2)).toEqual([]);
      expect(done.eventLog.filter(({ event }) => event.eventType === END)).toHaveLength(1);
      expect(done.activeEffect?.abilityId).toBe(CIRCLE);
      execute(createConfirmEffectStepCommand(P2, done.activeEffect!.id));
      expect(session.state!.pendingAbilities).toEqual([]);
      expect(session.state!.checkTimingContext).toBeNull();
    }
  );
});
