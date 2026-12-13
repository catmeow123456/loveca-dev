import { describe, expect, it } from 'vitest';
import {
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  GENERIC_ON_ENTER_SELF_POSITION_CHANGE_ABILITY_ID as ENTER,
  SP_AD1_002_AUTO_HIGH_COST_MEMBER_MOVED_GAIN_TWO_BLADE_ABILITY_ID as AUTO,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { moveMemberBetweenSlotsAndEnqueueTriggers } from '../../src/application/card-effects/runtime/member-slot-moved-triggers';
import { playMemberFromZoneToEmptySlot } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { returnStageMemberToHandAndEnqueueTriggers } from '../../src/application/card-effects/runtime/return-stage-member-to-hand';
import { selectCurrentLiveRevealedCheerCardIds } from '../../src/application/effects/cheer-selection';
import {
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
import {
  addLiveModifier,
  getMemberEffectiveBladeCount,
} from '../../src/domain/rules/live-modifiers';
import { createPublicObjectId } from '../../src/online/projector';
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
import {
  createDecember13DraftCard,
  getDecember13MemberData,
} from '../helpers/december-13-draft-effects';
import { gameWith, hand, live, member, P1, P2, stage } from '../helpers/modifier-workflow-fixtures';

const BASE = 'PL!SP-ad1-002';
const { LEFT, CENTER, RIGHT } = SlotPosition;
const shiki = createDecember13DraftCard(BASE, P1, 'shiki');
const partner = (id: string, cost: number, owner = P1) => member(id, id, owner, { cost, blade: 0 });
const blades = (game: GameState) => getMemberEffectiveBladeCount(game, P1, 'shiki');
const uses = (game: GameState) =>
  game.actionHistory.filter(
    ({ type, payload }) =>
      type === 'RESOLVE_ABILITY' && payload.abilityId === AUTO && payload.step === 'ABILITY_USE'
  );
const move = (game: GameState, id: string, slot: SlotPosition, player = P1) =>
  moveMemberBetweenSlotsAndEnqueueTriggers(game, player, id, slot, enqueueTriggeredCardEffects)!;

function play(cost = 15) {
  const ally = partner('ally', cost);
  const song = live('song', 'song', {
    requirements: createHeartRequirement({ [HeartColor.YELLOW]: 1 }),
  });
  const energy = Array.from({ length: 4 }, (_, index) =>
    createCardInstance(
      { cardType: CardType.ENERGY, cardCode: 'energy', name: '能量' },
      P1,
      'energy-' + index
    )
  );
  const deck = [P1, P2].flatMap((id) =>
    Array.from({ length: 8 }, (_, n) => member('private-filler', id + '-deck-' + n, id))
  );
  let game = stage(hand(gameWith([shiki, ally, song, ...energy, ...deck]), [shiki, song]), [ally]);
  for (const id of [P1, P2]) {
    game = updatePlayer(game, id, (p) => ({
      ...p,
      mainDeck: {
        ...p.mainDeck,
        cardIds: deck.filter((c) => c.ownerId === id).map((c) => c.instanceId),
      },
      energyZone:
        id === P1
          ? energy.reduce((zone, c) => addCardToStatefulZone(zone, c.instanceId), p.energyZone)
          : p.energyZone,
    }));
  }
  const session = createGameSession();
  session.restoreRuntimeState({
    authorityState: {
      ...game,
      isStarted: true,
      turnCount: 2,
      currentPhase: GamePhase.MAIN_PHASE,
      currentTurnType: TurnType.FIRST_PLAYER_TURN,
    },
    currentPublicSeq: 0,
  });
  function execute(command: GameCommand) {
    const result = session.executeCommand(command);
    expect(result.success, command.type + ' ' + result.error).toBe(true);
  }
  expect(session.manualOperationMode).toBe('RULES');
  execute(createPlayMemberToSlotCommand(P1, 'shiki', CENTER));
  expect(
    [...session.state!.players[0].energyZone.cardStates.values()].filter(
      (card) => card.orientation === OrientationState.WAITING
    )
  ).toHaveLength(4);
  expect(session.state!.activeEffect).toMatchObject({
    abilityId: ENTER,
    sourceCardId: 'shiki',
    selectableSlots: [LEFT, RIGHT],
    canSkipSelection: true,
  });
  const effectId = session.state!.activeEffect!.id;
  const choice = (slot: SlotPosition | null, player = P1) =>
    createConfirmEffectStepCommand(player, effectId, null, slot);
  return { session, execute, choice };
}

describe('PL!SP-ad1-002 费用4「若菜四季」', () => {
  it('各罕度分段登记，休息室不能委托自身站位变换', () => {
    const data = getDecember13MemberData(BASE);
    const [enter, auto] = data.cardTextCn!.split('\n\n');
    for (const code of [data.cardCode, BASE + '-R']) {
      const definitions = getCardAbilityDefinitionsForCardCode(code);
      expect(definitions).toHaveLength(2);
      expect(definitions).toContainEqual(
        expect.objectContaining({
          abilityId: ENTER,
          implemented: true,
          effectText: enter,
          delegatedOnEnterFromWaitingRoomPolicy: {
            decision: 'DENY',
            reason: 'SOURCE_MEMBER_POSITION_CHANGE',
          },
        })
      );
      expect(definitions).toContainEqual(
        expect.objectContaining({
          abilityId: AUTO,
          implemented: true,
          effectText: auto,
          observerOnly: true,
          perTurnLimit: 1,
        })
      );
    }
  });

  it.each([null, RIGHT])('登场可放弃或移到空位 %s，费用15成员未移动不触发', (slot) => {
    const { session, execute, choice } = play();
    expect(session.executeCommand(choice(LEFT, P2)).success).toBe(false);
    expect(session.executeCommand(choice(CENTER)).success).toBe(false);
    execute(choice(slot));
    expect(session.state!.players[0].memberSlots.slots[slot ?? CENTER]).toBe('shiki');
    expect(session.state!.players[0].memberSlots.slots[LEFT]).toBe('ally');
    expect(
      session.state!.eventLog.filter(
        ({ event }) => event.eventType === TriggerCondition.ON_MEMBER_SLOT_MOVED
      )
    ).toHaveLength(slot ? 1 : 0);
    expect(uses(session.state!)).toHaveLength(0);
    expect(blades(session.state!)).toBe(0);
    expect(
      session
        .getPublicEventsSince(0)
        .filter(
          (event) => event.type === 'CardMovedPublic' && event.from?.zone === ZoneType.MEMBER_SLOT
        )
    ).toHaveLength(slot ? 1 : 0);
    expect(session.state!.activeEffect).toBeNull();
    expect(session.executeCommand(choice(LEFT)).success).toBe(false);
  });

  it('登场交换绑定第二条移动，四季本人加刀并实际声援两张，LIVE 结算后清除、下回合可再触发', () => {
    const { session, execute, choice } = play();
    execute(choice(LEFT));
    const game = session.state!;
    expect(game.players[0].memberSlots.slots).toMatchObject({ LEFT: 'shiki', CENTER: 'ally' });
    const events = game.eventLog.filter(
      ({ event }) => event.eventType === TriggerCondition.ON_MEMBER_SLOT_MOVED
    );
    expect(events.map(({ event }) => event)).toMatchObject([
      { cardInstanceId: 'shiki', fromSlot: CENTER, toSlot: LEFT },
      { cardInstanceId: 'ally', fromSlot: LEFT, toSlot: CENTER },
    ]);
    expect(
      game.actionHistory.filter((a) => a.type === 'TRIGGER_ABILITY' && a.payload.abilityId === AUTO)
    ).toMatchObject([
      {
        playerId: P1,
        payload: {
          sourceCardId: 'shiki',
          sourceSlot: LEFT,
          movedCardId: 'ally',
          eventIds: [events[1]!.event.eventId],
        },
      },
    ]);
    expect(uses(game)).toHaveLength(1);
    expect(blades(game)).toBe(2);
    expect(getMemberEffectiveBladeCount(game, P1, 'ally')).toBe(0);
    expect(game.pendingAbilities).toEqual([]);
    expect(game.activeEffect).toBeNull();
    const logs = session.getPublicEventsSince(0);
    const objectId = createPublicObjectId('shiki');
    expect(logs.filter((e) => e.type === 'EffectFeedback' && e.mode === 'APPLIED')).toMatchObject([
      {
        actorSeat: 'FIRST',
        sourceObjectId: objectId,
        targets: [{ objectId, changes: [{ kind: 'BLADE', delta: 2 }] }],
      },
    ]);
    const moves = logs.filter(
      (e) => e.type === 'CardMovedPublic' && e.from?.zone === ZoneType.MEMBER_SLOT
    );
    expect(moves).toHaveLength(2);
    for (const [id, from, to] of [
      ['shiki', CENTER, LEFT],
      ['ally', LEFT, CENTER],
    ] as const) {
      const move = moves.find(
        (event) =>
          event.type === 'CardMovedPublic' &&
          event.card?.publicObjectId === createPublicObjectId(id)
      );
      expect(move).toMatchObject({
        actorSeat: 'FIRST',
        from: { ownerSeat: 'FIRST', zone: ZoneType.MEMBER_SLOT, slot: from },
        to: { ownerSeat: 'FIRST', zone: ZoneType.MEMBER_SLOT, slot: to },
      });
    }
    expect(JSON.stringify(logs)).not.toContain('private-filler');
    expect(JSON.stringify(logs)).not.toContain('deck-');
    expect(JSON.stringify(logs)).not.toContain('song');

    execute(createEndPhaseCommand(P1));
    execute(createEndPhaseCommand(P2));
    execute(createSetLiveCardCommand(P1, 'song', true));
    execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
    execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    expect(selectCurrentLiveRevealedCheerCardIds(session.state!, P1)).toEqual([
      P1 + '-deck-1',
      P1 + '-deck-2',
    ]);
    execute(createSubmitJudgmentCommand(P1, new Map()));
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
    expect(session.state!.liveResolution.liveResults.get('song')).toBe(true);
    execute(createConfirmStepCommand(P1, SubPhase.RESULT_FIRST_SUCCESS_EFFECTS));
    execute(createSubmitScoreCommand(P1));
    execute(createSubmitScoreCommand(P2));
    execute(createConfirmStepCommand(P1, SubPhase.RESULT_ANIMATION));
    execute(createSelectSuccessLiveCommand(P1, 'song'));
    execute(createConfirmStepCommand(P1, SubPhase.RESULT_SETTLEMENT));
    expect(blades(session.state!)).toBe(0);
    expect(session.state!.turnCount).toBe(3);
    const again = resolvePendingCardEffects(
      move(session.state!, 'ally', RIGHT).gameState
    ).gameState;
    expect(blades(again)).toBe(2);
    expect(uses(again).map((a) => a.payload.turnCount)).toEqual([2, 3]);
  });

  it('交换费用14成员不触发，其他效果提升至15后再移动才占用次数', () => {
    const { session, execute, choice } = play(14);
    execute(choice(LEFT));
    expect(uses(session.state!)).toHaveLength(0);
    expect(blades(session.state!)).toBe(0);
    const boosted = addLiveModifier(session.state!, {
      kind: 'MEMBER_COST',
      playerId: P1,
      memberCardId: 'ally',
      countDelta: 1,
    });
    const queued = move(boosted, 'ally', RIGHT).gameState;
    expect(queued.pendingAbilities).toHaveLength(1);
    const lowered = addLiveModifier(queued, {
      kind: 'MEMBER_COST_SET',
      playerId: P1,
      memberCardId: 'ally',
      setTo: 14,
    });
    expect(blades(resolvePendingCardEffects(lowered).gameState)).toBe(2);
  });

  it('对方舞台移动不计，己方两名达标成员交换及后续移动只触发一次', () => {
    const a = partner('a', 15),
      b = partner('b', 16),
      other = partner('other', 17, P2);
    const game = stage(stage(gameWith([shiki, a, b, other]), [shiki, a, b]), [other], P2);
    const opponent = move(game, 'other', RIGHT, P2).gameState;
    expect(opponent.pendingAbilities).toEqual([]);
    // The opposing player's effect can cause the movement on our stage.
    const swap = moveMemberBetweenSlotsAndEnqueueTriggers(
      opponent,
      P1,
      'b',
      CENTER,
      enqueueTriggeredCardEffects,
      { cause: { kind: 'CARD_EFFECT', playerId: P2, sourceCardId: 'other' } }
    )!;
    expect(swap.memberSlotMovedEvents).toHaveLength(2);
    expect(swap.gameState.pendingAbilities).toMatchObject([
      { sourceCardId: 'shiki', eventIds: [swap.memberSlotMovedEvents[0]!.eventId] },
    ]);
    const resolved = resolvePendingCardEffects(swap.gameState).gameState;
    expect(blades(resolved)).toBe(2);
    const second = move(resolved, 'b', LEFT).gameState;
    expect(second.pendingAbilities).toEqual([]);
    expect(uses(second)).toHaveLength(1);
    expect(blades(second)).toBe(2);
  });

  it('两张四季分别触发，手选一张确认后另一张自动续行', () => {
    const second = createCardInstance(
      { ...getDecember13MemberData(BASE), cardCode: BASE + '-R' },
      P1,
      'other-shiki'
    );
    const a = partner('a', 15);
    const game = stage(gameWith([shiki, second, a]), [shiki, second, a]);
    const queued = move(game, 'a', LEFT).gameState;
    expect(queued.pendingAbilities).toHaveLength(2);
    const session = createGameSession();
    session.restoreRuntimeState({
      authorityState: resolvePendingCardEffects(queued).gameState,
      currentPublicSeq: 0,
    });
    const confirm = (id?: string) =>
      session.executeCommand(
        createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, id)
      );
    expect(confirm('other-shiki').success).toBe(true);
    expect(session.state!.activeEffect).toMatchObject({
      sourceCardId: 'other-shiki',
      abilityId: AUTO,
      stepId: 'CONFIRM_ONLY_EFFECT',
    });
    expect(uses(session.state!)).toHaveLength(0);
    expect(confirm().success).toBe(true);
    expect(uses(session.state!).map((a) => a.payload.sourceCardId)).toEqual([
      'other-shiki',
      'shiki',
    ]);
    expect(blades(session.state!)).toBe(2);
    expect(getMemberEffectiveBladeCount(session.state!, P1, 'other-shiki')).toBe(2);
    expect(session.state!.pendingAbilities).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
  });

  it('旧待机不能给离场重登后的四季加刀，新对象仍可触发', () => {
    const a = partner('a', 15);
    const game = stage(gameWith([shiki, a]), [shiki, a]);
    const queued = move(game, 'a', RIGHT).gameState;
    const left = returnStageMemberToHandAndEnqueueTriggers(
      queued,
      P1,
      'shiki',
      enqueueTriggeredCardEffects
    )!.gameState;
    const reentered = playMemberFromZoneToEmptySlot(left, P1, {
      cardId: 'shiki',
      sourceZone: ZoneType.HAND,
      toSlot: LEFT,
    })!.gameState;
    const resolved = resolvePendingCardEffects(reentered).gameState;
    expect(blades(resolved)).toBe(0);
    expect(resolved.pendingAbilities).toEqual([]);
    const second = resolvePendingCardEffects(move(resolved, 'a', CENTER).gameState).gameState;
    expect(blades(second)).toBe(2);
  });
});
