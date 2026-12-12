import { describe, expect, it } from 'vitest';
import {
  confirmActiveEffectStep,
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  PR_ON_ENTER_FEWER_THAN_THREE_RETURN_SELF_ABILITY_ID as RETURN_SELF,
  S_BP7_005_ACTIVATED_DISCARD_TWO_DELEGATE_TWO_ON_ENTER_ABILITY_ID as DELEGATE,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { getWaitingRoomDelegatableOnEnterDefinitions } from '../../src/application/card-effects/runtime/delegatable-definitions';
import { moveMemberBetweenSlotsAndEnqueueTriggers } from '../../src/application/card-effects/runtime/member-slot-moved-triggers';
import { playMemberFromZoneToEmptySlot } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { returnStageMemberToHandAndEnqueueTriggers } from '../../src/application/card-effects/runtime/return-stage-member-to-hand';
import {
  createActivateAbilityCommand,
  createConfirmEffectStepCommand,
  createPlayMemberToSlotCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { createCardInstance, type MemberCardData } from '../../src/domain/entities/card';
import { updatePlayer, type GameState } from '../../src/domain/entities/game';
import {
  addCardToStatefulZone,
  addEnergyBelowMember,
  addMemberBelowMember,
} from '../../src/domain/entities/zone';
import {
  CardType,
  GamePhase,
  OrientationState,
  SlotPosition,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { getBaseCardCode } from '../../src/shared/utils/card-code';
import { getPrCardDefinition } from '../fixtures/pr-dec12';
import { gameWith, hand, member, P1, P2, stage } from '../helpers/modifier-workflow-fixtures';

const lanzhu = getPrCardDefinition('PL!N-PR-044-PR');
const kanan = getPrCardDefinition('PL!S-PR-051-PR');
const margarete = getPrCardDefinition('PL!SP-PR-039-PR');
const { LEFT, CENTER, RIGHT } = SlotPosition;
const { ON_ENTER_STAGE, ON_LEAVE_STAGE, ON_ENTER_HAND, ON_ENTER_WAITING_ROOM } = TriggerCondition;

function energy(id: string) {
  return createCardInstance({ cardCode: id, name: id, cardType: CardType.ENERGY }, P1, id);
}

function rulesSession(game: GameState) {
  const session = createGameSession();
  session.restoreRuntimeState({
    authorityState: { ...game, isStarted: true, currentPhase: GamePhase.MAIN_PHASE, turnCount: 2 },
    currentPublicSeq: 0,
  });
  expect(session.manualOperationMode).toBe('RULES');
  return session;
}

function play(data: MemberCardData, others: number, available = 9) {
  const source = createCardInstance(data, P1, 'source');
  const partners = Array.from({ length: others }, (_, i) => member(`partner-${i}`));
  const opponent = member('opponent', 'opponent', P2);
  const cards = Array.from({ length: available }, (_, i) => energy(`e${i}`));
  const game = gameWith([source, ...partners, opponent, ...cards, member('tail')]);
  const state = stage(stage(hand(game, [source]), partners), [opponent], P2);
  const session = rulesSession(
    updatePlayer(state, P1, (player) => ({
      ...player,
      mainDeck: { ...player.mainDeck, cardIds: ['tail'] },
      energyZone: cards.reduce(
        (zone, card) => addCardToStatefulZone(zone, card.instanceId),
        player.energyZone
      ),
    }))
  );
  const result = session.executeCommand(createPlayMemberToSlotCommand(P1, 'source', RIGHT));
  return { result, game: session.state! };
}

function enter(game: GameState, cardId: string, toSlot: SlotPosition) {
  const entered = playMemberFromZoneToEmptySlot(game, P1, {
    cardId,
    sourceZone: ZoneType.HAND,
    toSlot,
  })!;
  return enqueueTriggeredCardEffects(entered.gameState, [ON_ENTER_STAGE], {
    enterStageEvents: [entered.enterStageEvent],
  });
}

function events(game: GameState) {
  return game.eventLog
    .map(({ event }) => event)
    .filter(({ eventType }) =>
      [ON_ENTER_STAGE, ON_LEAVE_STAGE, ON_ENTER_HAND, ON_ENTER_WAITING_ROOM].includes(eventType)
    );
}

describe.each([lanzhu, kanan, margarete])('$cardCode 费用9「$name」', (data) => {
  it('覆盖基础编号全部罕度，且不从休息室委托回手', () => {
    for (const code of [data.cardCode, `${getBaseCardCode(data.cardCode)}-UNSEEN`]) {
      expect(getCardAbilityDefinitionsForCardCode(code)).toEqual([
        expect.objectContaining({
          abilityId: RETURN_SELF,
          triggerCondition: ON_ENTER_STAGE,
          implemented: true,
          queued: true,
          effectText: data.cardTextCn,
        }),
      ]);
      expect(getWaitingRoomDelegatableOnEnterDefinitions(code)).toEqual([]);
    }
  });

  it.each([1, 2])('支付9点登场，己方另有%i人，忽略对方人数且不退费', (others) => {
    const { result, game } = play(data, others);
    expect(result.success, result.error).toBe(true);
    const [player, opponent] = game.players;
    expect(
      [...player.energyZone.cardStates.values()].filter(
        ({ orientation }) => orientation === OrientationState.WAITING
      )
    ).toHaveLength(9);
    expect(opponent.memberSlots.slots[LEFT]).toBe('opponent');
    expect(player.memberSlots.slots[LEFT]).toBe('partner-0');
    const returned = others === 1;
    expect(player.hand.cardIds).toEqual(returned ? ['source'] : []);
    expect(player.memberSlots.slots[RIGHT]).toBe(returned ? null : 'source');
    expect(events(game).map(({ eventType }) => eventType)).toEqual(
      returned ? [ON_ENTER_STAGE, ON_LEAVE_STAGE, ON_ENTER_HAND] : [ON_ENTER_STAGE]
    );
    expect(
      game.actionHistory.filter(
        ({ type, payload }) => type === 'TRIGGER_ABILITY' && payload.abilityId === RETURN_SELF
      )
    ).toHaveLength(1);
    expect(game.activeEffect).toBeNull();
    expect(game.pendingAbilities).toEqual([]);
  });
});

describe('不足三人回手的来源与结算时点', () => {
  const source = createCardInstance(kanan, P1, 'source');

  it('能量不足时登场失败，不产生登场或移动事件', () => {
    const { result, game } = play(kanan, 0, 8);
    expect(result.success).toBe(false);
    expect(events(game)).toEqual([]);
    expect(game.players[0].hand.cardIds).toEqual(['source']);
  });

  it('入队时三人，结算时两人，换位后只回收本体，下方成员整批入休、能量回能量卡组', () => {
    const other = member('other');
    const leaving = member('leaving');
    const game = gameWith([source, other, leaving, member('a'), member('b'), energy('e')]);
    const queued = enter(stage(hand(game, [source]), [other, leaving]), 'source', RIGHT);
    expect(queued.pendingAbilities).toMatchObject([{ abilityId: RETURN_SELF, mandatory: true }]);
    const stacked = updatePlayer(queued, P1, (p) => ({
      ...p,
      memberSlots: addEnergyBelowMember(
        addMemberBelowMember(addMemberBelowMember(p.memberSlots, RIGHT, 'a'), RIGHT, 'b'),
        RIGHT,
        'e'
      ),
    }));
    const left = returnStageMemberToHandAndEnqueueTriggers(
      stacked,
      P1,
      'leaving',
      enqueueTriggeredCardEffects
    )!.gameState;
    const moved = moveMemberBetweenSlotsAndEnqueueTriggers(
      left,
      P1,
      'source',
      CENTER,
      enqueueTriggeredCardEffects
    )!.gameState;
    const done = resolvePendingCardEffects(moved).gameState;
    const [player] = done.players;
    expect(player.hand.cardIds).toEqual(['leaving', 'source']);
    expect(player.waitingRoom.cardIds).toEqual(['a', 'b']);
    expect(player.energyDeck.cardIds).toEqual(['e']);
    expect(player.memberSlots.slots[CENTER]).toBeNull();
    expect(player.memberSlots.memberBelow[CENTER]).toEqual([]);
    expect(player.memberSlots.energyBelow[CENTER]).toEqual([]);
    expect(events(done).slice(events(moved).length)).toMatchObject([
      {
        eventType: ON_LEAVE_STAGE,
        cardInstanceId: 'source',
        fromSlot: CENTER,
        toZone: ZoneType.HAND,
      },
      { eventType: ON_ENTER_HAND, cardInstanceIds: ['source'], fromZone: ZoneType.MEMBER_SLOT },
      {
        eventType: ON_ENTER_WAITING_ROOM,
        cardInstanceIds: ['a', 'b'],
        fromZone: ZoneType.MEMBER_SLOT,
      },
    ]);
    expect(done.pendingAbilities).toEqual([]);
  });

  it('另一名成员补满舞台后，两段已待机的能力都不再回手', () => {
    const another = createCardInstance(margarete, P1, 'another');
    const partner = member('partner');
    const game = stage(hand(gameWith([source, another, partner]), [source, another]), [partner]);
    const queued = enter(enter(game, 'source', CENTER), 'another', RIGHT);
    const order = resolvePendingCardEffects(queued).gameState;
    const selected = confirmActiveEffectStep(order, P1, order.activeEffect!.id, 'source');
    expect(selected.activeEffect?.effectText).toBe(
      `${kanan.cardTextCn}（自己舞台上有3名成员，条件未满足，不放回手牌。）`
    );
    const done = confirmActiveEffectStep(selected, P1, selected.activeEffect!.id);
    expect(done.players[0].hand.cardIds).toEqual([]);
    expect(events(done)).toEqual(events(queued));
    expect(done.activeEffect).toBeNull();
    expect(done.pendingAbilities).toEqual([]);
  });

  it('同一实体离场后重登，旧待机不回收新对象', () => {
    const queued = enter(hand(gameWith([source]), [source]), 'source', LEFT);
    const left = returnStageMemberToHandAndEnqueueTriggers(
      queued,
      P1,
      'source',
      enqueueTriggeredCardEffects
    )!.gameState;
    const reentered = playMemberFromZoneToEmptySlot(left, P1, {
      cardId: 'source',
      sourceZone: ZoneType.HAND,
      toSlot: LEFT,
    })!;
    const done = resolvePendingCardEffects(reentered.gameState).gameState;
    expect(done.players[0].memberSlots.slots[LEFT]).toBe('source');
    expect(done.players[0].hand.cardIds).toEqual([]);
    expect(events(done)).toEqual(events(reentered.gameState));
    expect(done.pendingAbilities).toEqual([]);
  });

  it('两名成员同时待机时，手动选择先确认，顺序发动直接续行，逐次重算人数', () => {
    const another = createCardInstance(lanzhu, P1, 'another');
    const game = hand(gameWith([source, another]), [source, another]);
    const queued = enter(enter(game, 'source', LEFT), 'another', RIGHT);
    const order = resolvePendingCardEffects(queued).gameState;
    const selected = confirmActiveEffectStep(order, P1, order.activeEffect!.id, 'another');
    expect(selected.activeEffect?.effectText).toBe(
      `${lanzhu.cardTextCn}（自己舞台上有2名成员，条件满足，将此成员放回手牌。）`
    );
    expect(selected.players[0].hand.cardIds).toEqual([]);
    const manual = confirmActiveEffectStep(selected, P1, selected.activeEffect!.id);
    const ordered = confirmActiveEffectStep(order, P1, order.activeEffect!.id, null, null, true);
    expect(manual.players[0].hand.cardIds).toEqual(['another', 'source']);
    expect(ordered.players[0].hand.cardIds).toEqual(['source', 'another']);
    for (const done of [manual, ordered]) {
      expect(
        done.actionHistory
          .filter(
            ({ type, payload }) =>
              type === 'RESOLVE_ABILITY' &&
              payload.abilityId === RETURN_SELF &&
              payload.returnedToHand
          )
          .map(({ payload }) => payload.memberCount)
      ).toEqual([2, 1]);
      expect(done.activeEffect).toBeNull();
      expect(done.pendingAbilities).toEqual([]);
    }
  });

  it('渡边曜令果南先发动，果南回手后继续曜的能力，不伪造登场', () => {
    const you = member('PL!S-bp7-005-P', 'you', P1, { cost: 15, groupNames: ['Aqours'] });
    const discards = [member('one'), member('two')];
    const game = gameWith([you, source, ...discards, member('tail')]);
    const state = stage(hand(game, discards), [source, you]);
    const session = rulesSession(
      updatePlayer(state, P1, (p) => ({
        ...p,
        mainDeck: { ...p.mainDeck, cardIds: ['tail'] },
      }))
    );
    function confirm(card?: string, option?: string, cards?: string[]) {
      const result = session.executeCommand(
        createConfirmEffectStepCommand(
          P1,
          session.state!.activeEffect!.id,
          card,
          undefined,
          undefined,
          option,
          cards
        )
      );
      expect(result.success, result.error).toBe(true);
    }
    expect(session.executeCommand(createActivateAbilityCommand(P1, 'you', DELEGATE)).success).toBe(
      true
    );
    confirm(undefined, undefined, ['one', 'two']);
    confirm('source');
    confirm(undefined, 'target-first');
    expect(session.state!.players[0].hand.cardIds).toEqual(['source']);
    expect(session.state!.activeEffect?.sourceCardId).toBe('you');
    confirm('one');
    confirm('you');
    const done = session.state!;
    expect(done.players[0].memberSlots.memberBelow[CENTER]).toEqual(['one']);
    expect(done.delegatedAbilitySequence).toBeNull();
    expect(done.activeEffect).toBeNull();
    expect(events(done).map(({ eventType }) => eventType)).toEqual([
      ON_ENTER_WAITING_ROOM,
      ON_LEAVE_STAGE,
      ON_ENTER_HAND,
    ]);
  });
});
