import { publicBattleLogViews } from '../helpers/public-battle-log-views';
import { describe, expect, it } from 'vitest';
import { enqueueTriggeredCardEffects } from '../../src/application/card-effect-runner';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import { playMemberFromZoneToStageSlotWithReplacement } from '../../src/application/card-effects/runtime/play-member-to-stage';
import {
  HS_BP9_005_ACTIVATED_WAIT_LOW_COST_OPPONENT_GAIN_BLADE_ABILITY_ID as RURINO,
  HS_BP9_007_ACTIVATED_STACK_SELF_BELOW_HASUNOSORA_ABILITY_ID as STACK,
  HS_BP9_007_AUTO_RECOVER_HIGH_SCORE_HASUNOSORA_LIVE_ABILITY_ID as RECOVER,
  HS_PR_046_ON_ENTER_MILL_FIVE_TO_TEN_ABILITY_ID as HIME,
  PL_BP8_009_ACTIVATED_PAY_TWO_ENERGY_STACK_HAND_MEMBER_BELOW_ABILITY_ID as NICO,
  S_CL1_009_ACTIVATED_SELF_SACRIFICE_RECOVER_MEMBER_ABILITY_ID as MAIKA,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import {
  createActivateAbilityCommand,
  createAutoAdvancePublicCardSelectionCommand,
  createAutoAdvancePublicRevealCommand,
  createConfirmEffectStepCommand,
  createPlayMemberToSlotCommand,
  createEndPhaseCommand,
  createSetLiveCardCommand,
  createConfirmStepCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import {
  createCardInstance,
  createHeartRequirement,
  type BladeHearts,
  type CardInstance,
  type HeartIcon,
} from '../../src/domain/entities/card';
import { emitGameEvent, updatePlayer, type GameState } from '../../src/domain/entities/game';
import { createEnterWaitingRoomEvent } from '../../src/domain/events/game-events';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import {
  addMemberCostLiveModifierForMember,
  countEffectiveStageHeartColor,
  getMemberEffectiveBladeCount,
  collectLiveModifiers,
} from '../../src/domain/rules/live-modifiers';
import { addMemberWaitProtectionUntilLiveEnd } from '../../src/domain/rules/member-wait-protections';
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
import { VALID_RARITIES } from '../../src/shared/utils/card-code';
import rows from '../fixtures/december-22-hasunosora.json';
import { gameWith, hand, live, member, P1, P2, stage } from '../helpers/modifier-workflow-fixtures';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const ids = {
  'PL!HS-PR-046': [HIME],
  'PL!HS-bp9-005': [RURINO],
  'PL!HS-bp9-007': [STACK, RECOVER],
  'PL!HS-bp9-012': [MAIKA],
};
function draft(base: keyof typeof rows, id: string) {
  const row = rows[base];
  return member(row.cardCode, id, P1, {
    ...row,
    cardType: CardType.MEMBER,
    name: row.nameCn,
    cardText: row.cardTextCn,
    hearts: row.hearts as HeartIcon[],
    bladeHearts: (row.bladeHearts ?? []) as BladeHearts,
  });
}
const hime = draft('PL!HS-PR-046', 'hime');
const rurino = draft('PL!HS-bp9-005', 'rurino');
const maika = draft('PL!HS-bp9-012', 'maika');
const ginko = draft('PL!HS-bp9-007', 'ginko');
const hasuLive = live('test-hasu', 'song', { groupNames: ['蓮ノ空'], score: 4 });
const target = member('test-aqours', 'target', P2, { cost: 2, groupNames: ['Aqours'] });
const highCost = member('test-other', 'expensive', P2, { cost: 3 });
const deckCards = (n: number) => Array.from({ length: n }, (_, i) => member('deck-' + i));
const belowEvent = TriggerCondition.ON_MEMBER_PLACED_BELOW_MEMBER;

function reenter(game: GameState, cardId: string, slot = SlotPosition.LEFT, playerId = P1) {
  const left = sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
    game,
    playerId,
    cardId,
    enqueueTriggeredCardEffects
  )!.gameState;
  return playMemberFromZoneToStageSlotWithReplacement(left, playerId, {
    cardId,
    sourceZone: ZoneType.WAITING_ROOM,
    toSlot: slot,
  })!.gameState;
}

function setup(
  options: {
    own?: CardInstance[];
    opponent?: CardInstance[];
    hand?: CardInstance[];
    waiting?: CardInstance[];
    deck?: CardInstance[];
    count?: number;
    marked?: boolean;
  } = {}
) {
  const {
    own = [],
    opponent = [],
    hand: cards = [],
    waiting = [],
    deck = deckCards(8),
    count = 3,
  } = options;
  const energy = Array.from({ length: count }, (_, i) =>
    createCardInstance({ name: 'Energy', cardCode: 'E', cardType: CardType.ENERGY }, P1, 'e' + i)
  );
  const otherDeck = [
    member('other-deck', 'other-deck', P2),
    member('other-tail', 'other-tail', P2),
  ];
  const initial = gameWith([
    ...own,
    ...opponent,
    ...cards,
    ...waiting,
    ...deck,
    ...energy,
    ...otherDeck,
  ]);
  let state = hand(stage(stage(initial, own), opponent, P2), cards);
  state = updatePlayer(state, P1, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
    waitingRoom: { ...p.waitingRoom, cardIds: waiting.map((c) => c.instanceId) },
    energyZone: energy.reduce((zone, c) => addCardToStatefulZone(zone, c.instanceId), p.energyZone),
  }));
  state = updatePlayer(state, P2, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: otherDeck.map((c) => c.instanceId) },
  }));
  state = {
    ...state,
    currentPhase: GamePhase.MAIN_PHASE,
    currentSubPhase: SubPhase.NONE,
    currentTurnType: TurnType.FIRST_PLAYER_TURN,
    isStarted: true,
    turnCount: 2,
    energyActivePhaseSkips: options.marked
      ? [{ playerId: P1, energyCardId: 'e0', sourceCardId: 'marker', abilityId: 'marker' }]
      : [],
  };
  let now = 1000;
  const session = createGameSession({ now: () => now });
  const restore = (authorityState: GameState) =>
    session.restoreRuntimeState({ authorityState, currentPublicSeq: 0 });
  restore(state);
  expect(session.manualOperationMode).toBe('RULES');
  const current = () => session.state!;
  const activate = (source: string, id: string) =>
    session.executeCommand(createActivateAbilityCommand(P1, source, id));
  const select = (id?: string, player = P1) =>
    session.executeCommand(createConfirmEffectStepCommand(player, current().activeEffect!.id, id));
  const selectMany = (ids: string[]) =>
    session.executeCommand(
      createConfirmEffectStepCommand(
        P1,
        current().activeEffect!.id,
        undefined,
        undefined,
        undefined,
        undefined,
        ids
      )
    );
  const choose = (number: number) =>
    session.executeCommand(
      createConfirmEffectStepCommand(
        P1,
        current().activeEffect!.id,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        number
      )
    );
  function advance() {
    const effect = current().activeEffect!;
    const deadline = effect.publicRevealAutoAdvanceAt ?? effect.publicCardSelectionAutoAdvanceAt!;
    const cmd = effect.publicRevealGeneration
      ? createAutoAdvancePublicRevealCommand(P2, effect.id, deadline, effect.publicRevealGeneration)
      : createAutoAdvancePublicCardSelectionCommand(P2, effect.id, deadline);
    expect(session.executeCommand(cmd).success).toBe(false);
    now = deadline;
    const result = session.executeCommand(cmd);
    expect(result.success, result.error).toBe(true);
    expect(session.executeCommand(cmd).success).toBe(false);
  }
  const events = () => session.getPublicEventsSince(0);
  const publicPayments = () =>
    events().filter((e) => e.type === 'PlayerDeclared' && e.paidEnergyCount);
  const recoveries = () =>
    events().filter(
      (e) =>
        (e.type === 'CardMovedPublic' || e.type === 'CardRevealedAndMoved') &&
        e.from?.zone === ZoneType.WAITING_ROOM &&
        e.to?.zone === ZoneType.HAND
    );
  const triggers = () => current().eventLog.filter(({ event }) => event.eventType === belowEvent);
  const summaries = () => events().filter((e) => e.type === 'CardEffectSummary');
  const paid = () =>
    current()
      .actionHistory.filter((a) => a.type === 'PAY_COST')
      .map((a) => a.payload.energyCardIds);
  return {
    session,
    current,
    activate,
    select,
    selectMany,
    choose,
    advance,
    events,
    publicPayments,
    recoveries,
    triggers,
    summaries,
    paid,
    restore,
  };
}

it.each(Object.keys(rows) as (keyof typeof rows)[])('%s 全罕度、完整卡文与普通登场费用', (base) => {
  const text = rows[base].cardTextCn.split('\n\n');
  const defs = getCardAbilityDefinitionsForCardCode(base);
  expect(defs.map((d) => d.abilityId)).toEqual(ids[base]);
  expect(defs.map((d) => d.effectText)).toEqual(text);
  for (const [index, def] of defs.entries()) {
    expect(def.implemented).toBe(true);
    expect(def.baseCardCodes).toContain(base);
    if (def.category === 'ACTIVATED') expect(def.activatedUi?.text).toBe(text[index]);
  }
  for (const rare of [...VALID_RARITIES, 'P＋', 'FUTURE'])
    expect(getCardAbilityDefinitionsForCardCode(base + '-' + rare)).toEqual(defs);
  expectMemberPlayAtPrintedCost(draft(base, 'draft').data);
});

it('锦上舞香先离场，再选择刚支付的自己，双方只看到实际回收结果', () => {
  const t = setup({ own: [maika], waiting: [hasuLive] });
  expect(t.activate('maika', MAIKA).success).toBe(true);
  expect(t.current().players[0].memberSlots.slots.LEFT).toBeNull();
  expect(t.current().activeEffect?.selectableCardIds).toEqual(['maika']);
  expect(
    t.current().eventLog.some(({ event }) => event.eventType === TriggerCondition.ON_LEAVE_STAGE)
  ).toBe(true);
  expect(t.select('song').success).toBe(false);
  expect(t.select('maika').success).toBe(true);
  expect(t.current().players[0].waitingRoom.cardIds).toContain('maika');
  for (const p of [P1, P2])
    expect(t.session.getPlayerViewState(p)?.activeEffect?.revealedObjectIds).toEqual([
      createPublicObjectId('maika'),
    ]);
  t.advance();
  expect(t.current().players[0].hand.cardIds).toEqual(['maika']);
  expect(t.recoveries()).toMatchObject([
    { actorSeat: 'FIRST', card: { cardCode: maika.data.cardCode } },
  ]);
  expect(t.summaries()).toMatchObject([
    {
      actorSeat: 'FIRST',
      sourceCard: { cardCode: maika.data.cardCode },
      summaryStatus: 'STARTED',
      sourceCost: { kind: 'SEND_SOURCE_MEMBER_TO_WAITING_ROOM' },
    },
    {
      actorSeat: 'FIRST',
      summaryStatus: 'COMPLETED',
      recoveredCards: [{ cardCode: maika.data.cardCode }],
    },
  ]);
});

describe('百生吟子', () => {
  it('休息室起动、特殊能量实付、只限莲之空宿主，独立自动回收并续行', () => {
    const other = member('other');
    const t = setup({
      own: [maika, other],
      waiting: [
        ginko,
        hasuLive,
        live('low', 'low', { score: 3, groupNames: ['蓮ノ空'] }),
        live('non-hasu'),
      ],
      count: 4,
      marked: true,
    });
    expect(t.activate('ginko', STACK).success).toBe(true);
    expect(t.selectMany(['e1', 'e1', 'e2']).success).toBe(false);
    expect(t.selectMany(['e1', 'e3', 'invalid']).success).toBe(false);
    expect(t.paid()).toEqual([]);
    expect(t.publicPayments()).toEqual([]);
    expect(t.selectMany(['e1', 'e3', 'e2']).success).toBe(true);
    expect(t.publicPayments()).toMatchObject([{ actorSeat: 'FIRST', paidEnergyCount: 3 }]);
    for (const logs of publicBattleLogViews(t.events())) {
      expect(logs.filter((entry) => entry.title.includes('支付 3 张能量'))).toMatchObject([
        { actorLabel: '先攻' },
      ]);
    }
    expect(t.paid()).toEqual([['e1', 'e3', 'e2']]);
    expect(t.current().activeEffect?.selectableCardIds).toEqual(['maika']);
    expect(t.select('other').success).toBe(false);
    expect(t.triggers()).toHaveLength(0);
    expect(t.select('maika').success).toBe(true);
    expect(t.triggers()).toMatchObject([
      {
        event: {
          fromZone: ZoneType.WAITING_ROOM,
          movedCardId: 'ginko',
          hostCardId: 'maika',
          cause: { abilityId: STACK },
        },
      },
    ]);
    expect(
      t
        .current()
        .actionHistory.filter(
          (a) => a.type === 'TRIGGER_ABILITY' && a.payload.abilityId === RECOVER
        )
    ).toHaveLength(1);
    expect(t.current().activeEffect).toMatchObject({
      abilityId: RECOVER,
      sourceCardId: 'ginko',
      selectableCardIds: ['song'],
    });
    expect(t.current().players[0].memberSlots.memberBelow.LEFT).toEqual(['ginko']);
    expect(t.events()).toContainEqual(
      expect.objectContaining({
        type: 'CardMovedPublic',
        actorSeat: 'FIRST',
        card: expect.objectContaining({ cardCode: ginko.data.cardCode }),
        from: expect.objectContaining({ zone: ZoneType.WAITING_ROOM }),
        to: expect.objectContaining({ zone: ZoneType.MEMBER_SLOT, slot: SlotPosition.LEFT }),
      })
    );
    for (const p of [P1, P2])
      expect(t.session.getPlayerViewState(p)?.objects.obj_ginko?.surface).toBe('FRONT');
    expect(t.select().success).toBe(false);
    expect(t.select('low').success).toBe(false);
    expect(t.select('song').success).toBe(true);
    expect(t.current().players[0].hand.cardIds).toEqual([]);
    t.advance();
    expect(t.current().players[0].hand.cardIds).toEqual(['song']);
    expect(t.recoveries()).toMatchObject([
      { actorSeat: 'FIRST', card: { cardCode: hasuLive.data.cardCode } },
    ]);
    expect(t.current().pendingAbilities).toEqual([]);
    expect(t.current().activeEffect).toBeNull();
    expect(t.summaries()).toMatchObject([
      {
        actorSeat: 'FIRST',
        sourceActionLabel: '自动',
        sourceCard: { cardCode: ginko.data.cardCode },
        summaryStatus: 'STARTED',
      },
      {
        actorSeat: 'FIRST',
        abilityId: RECOVER,
        summaryStatus: 'COMPLETED',
        recoveredCards: [{ cardCode: hasuLive.data.cardCode }],
      },
    ]);
    expect(t.activate('ginko', STACK).success).toBe(false);
  });
  it('由矢泽日香从手牌置于非莲之空成员下方，也只诱发一次', () => {
    const nico = member('PL!-bp8-009-SEC', 'nico', P1, { groupNames: ["μ's"] });
    const t = setup({ own: [nico], hand: [ginko], waiting: [hasuLive] });
    expect(t.activate('ginko', STACK).success).toBe(false);
    expect(t.activate('nico', NICO).success).toBe(true);
    expect(t.select('ginko').success).toBe(true);
    expect(t.triggers()).toMatchObject([
      {
        event: {
          fromZone: ZoneType.HAND,
          movedCardId: 'ginko',
          hostCardId: 'nico',
          cause: { abilityId: NICO },
        },
      },
    ]);
    expect(t.current().activeEffect?.abilityId).toBe(RECOVER);
    expect(t.select('song').success).toBe(true);
    t.advance();
    expect(t.current().players[0].hand.cardIds).toEqual(['song']);
    expect(t.current().activeEffect).toBeNull();
  });
  it('检视卡组时先展示，置于成员下方且其余卡进入休息室后才选择回收', () => {
    const host = member('LL-bp8-001-R+', 'host', P1, { cost: 15 });
    const t = setup({ hand: [host], deck: [ginko, hasuLive, ...deckCards(7)], count: 15 });
    expect(
      t.session.executeCommand(createPlayMemberToSlotCommand(P1, 'host', SlotPosition.CENTER))
        .success
    ).toBe(true);
    expect(t.select('ginko').success).toBe(true);
    expect(t.triggers()).toHaveLength(0);
    expect(t.current().players[0].waitingRoom.cardIds).toEqual([]);
    t.advance();
    expect(t.triggers()).toMatchObject([
      { event: { fromZone: ZoneType.MAIN_DECK, movedCardId: 'ginko', hostCardId: 'host' } },
    ]);
    expect(t.current().activeEffect).toMatchObject({
      abilityId: RECOVER,
      selectableCardIds: ['song'],
    });
    expect(t.select('song').success).toBe(true);
    t.advance();
    expect(t.current().players[0].hand.cardIds).toEqual(['song']);
    expect(t.current().activeEffect).toBeNull();
  });
  it('特殊能量选择期间重入休息室，取消支付且未放置', () => {
    const t = setup({ own: [maika], waiting: [ginko], marked: true, count: 4 });
    expect(t.activate('ginko', STACK).success).toBe(true);
    t.restore(
      emitGameEvent(t.current(), createEnterWaitingRoomEvent(['ginko'], ZoneType.HAND, P1, P1))
    );
    expect(t.selectMany(['e1', 'e2', 'e3']).success).toBe(true);
    expect(t.current().activeEffect).toBeNull();
    expect(t.paid()).toEqual([]);
    expect(t.publicPayments()).toEqual([]);
    expect(t.triggers()).toHaveLength(0);
  });
  it('无宿主保留支付但不产生移动事件，无回收目标则结束自动能力', () => {
    const absent = setup({ waiting: [ginko, hasuLive] });
    expect(absent.activate('ginko', STACK).success).toBe(true);
    expect(absent.paid()).toEqual([['e0', 'e1', 'e2']]);
    expect(absent.publicPayments()).toMatchObject([{ actorSeat: 'FIRST', paidEnergyCount: 3 }]);
    expect(absent.triggers()).toHaveLength(0);
    expect(absent.current().activeEffect).toBeNull();
    const empty = setup({ waiting: [ginko], own: [maika] });
    expect(empty.activate('ginko', STACK).success).toBe(true);
    expect(empty.select('maika').success).toBe(true);
    expect(empty.triggers()).toHaveLength(1);
    expect(empty.current().activeEffect).toBeNull();
    expect(empty.current().pendingAbilities).toEqual([]);
    expect(empty.summaries()).toMatchObject([{ abilityId: RECOVER, noRecoveredCards: true }]);
  });
  it('宿主重登或回收目标在展示中重入休息室，不移动新对象', () => {
    const staleHost = setup({ own: [maika], waiting: [ginko, hasuLive] });
    expect(staleHost.activate('ginko', STACK).success).toBe(true);
    staleHost.restore(reenter(staleHost.current(), 'maika'));
    expect(staleHost.select('maika').success).toBe(true);
    expect(staleHost.triggers()).toHaveLength(0);
    expect(staleHost.current().activeEffect).toBeNull();
    const t = setup({ own: [maika], waiting: [ginko, hasuLive] });
    expect(t.activate('ginko', STACK).success).toBe(true);
    expect(t.select('maika').success).toBe(true);
    expect(t.select('song').success).toBe(true);
    t.restore(
      emitGameEvent(t.current(), createEnterWaitingRoomEvent(['song'], ZoneType.HAND, P1, P1))
    );
    t.advance();
    expect(t.current().players[0].hand.cardIds).toEqual([]);
    expect(t.current().activeEffect).toBeNull();
    expect(t.recoveries()).toEqual([]);
    expect(t.summaries()).toMatchObject([{ abilityId: RECOVER, noRecoveredCards: true }]);
  });
  it('错区、能量不足、重入休息室的来源不产生放置或自动能力', () => {
    expect(setup({ own: [ginko] }).activate('ginko', STACK).success).toBe(false);
    expect(setup({ waiting: [ginko], count: 2 }).activate('ginko', STACK).success).toBe(false);
    const t = setup({ own: [maika], waiting: [ginko, hasuLive] });
    expect(t.activate('ginko', STACK).success).toBe(true);
    t.restore(
      emitGameEvent(t.current(), createEnterWaitingRoomEvent(['ginko'], ZoneType.HAND, P1, P1))
    );
    expect(t.select('maika').success).toBe(true);
    expect(t.triggers()).toHaveLength(0);
    expect(t.current().activeEffect).toBeNull();
    expect(t.current().players[0].waitingRoom.cardIds).toContain('ginko');
  });
});

describe('大泽瑠璃乃', () => {
  it('实付1能量，待机对手活跃费用2成员才加两刀，每个舞台对象每回合一次', () => {
    const t = setup({ own: [rurino], opponent: [target, highCost], marked: true });
    expect(t.activate('rurino', RURINO).success).toBe(true);
    expect(t.select('e2').success).toBe(true);
    expect(t.paid()).toEqual([['e2']]);
    expect(t.publicPayments()).toMatchObject([{ actorSeat: 'FIRST', paidEnergyCount: 1 }]);
    for (const logs of publicBattleLogViews(t.events())) {
      expect(logs.filter((entry) => entry.title.includes('支付 1 张能量'))).toMatchObject([
        { actorLabel: '先攻' },
      ]);
    }
    expect(t.current().activeEffect?.selectableCardIds).toEqual(['target']);
    expect(t.select('expensive').success).toBe(false);
    expect(t.select('target', P2).success).toBe(false);
    expect(t.select('target').success).toBe(true);
    expect(t.current().players[1].memberSlots.cardStates.get('target')?.orientation).toBe(
      OrientationState.WAITING
    );
    expect(t.current().eventLog.map(({ event }) => event)).toMatchObject([
      {
        eventType: TriggerCondition.ON_MEMBER_STATE_CHANGED,
        cause: { playerId: P1, abilityId: RURINO },
      },
    ]);
    expect(getMemberEffectiveBladeCount(t.current(), P1, 'rurino')).toBe(2);
    expect(t.activate('rurino', RURINO).success).toBe(false);
    for (const p of [P1, P2]) {
      const objects = t.session.getPlayerViewState(p)!.objects;
      expect(objects.obj_e2.orientation).toBe(OrientationState.WAITING);
      expect(objects.obj_e0.orientation).toBe(OrientationState.ACTIVE);
      expect(objects.obj_target.orientation).toBe(OrientationState.WAITING);
    }
    expect(t.events()).toContainEqual(
      expect.objectContaining({
        type: 'EffectFeedback',
        actorSeat: 'FIRST',
        sourceObjectId: 'obj_rurino',
        targets: expect.arrayContaining([
          expect.objectContaining({
            objectId: 'obj_rurino',
            changes: [{ kind: 'BLADE', delta: 2 }],
          }),
        ]),
      })
    );
    t.restore(reenter(t.current(), 'rurino'));
    expect(getMemberEffectiveBladeCount(t.current(), P1, 'rurino')).toBe(0);
    expect(t.activate('rurino', RURINO).success).toBe(true);
    expect(t.select('e1').success).toBe(true);
    expect(t.current().activeEffect).toBeNull();
    expect(t.current().actionHistory.filter((a) => a.payload.step === 'ABILITY_USE')).toHaveLength(
      2
    );
  });
  it.each(['target', 'rurino'])('%s 在支付后重登，待机与两刀分别核对原对象', (cardId) => {
    const t = setup({ own: [rurino], opponent: [target] });
    expect(t.activate('rurino', RURINO).success).toBe(true);
    t.restore(reenter(t.current(), cardId, SlotPosition.LEFT, cardId === 'target' ? P2 : P1));
    expect(t.select('target').success).toBe(true);
    expect(t.current().activeEffect).toBeNull();
    expect(t.current().players[1].memberSlots.cardStates.get('target')?.orientation).toBe(
      cardId === 'target' ? OrientationState.ACTIVE : OrientationState.WAITING
    );
    expect(getMemberEffectiveBladeCount(t.current(), P1, 'rurino')).toBe(0);
  });
  it('选择后对方有效费用提升至3，保留实付记录且不待机或加刀', () => {
    const t = setup({ own: [rurino], opponent: [target] });
    expect(t.activate('rurino', RURINO).success).toBe(true);
    expect(t.publicPayments()).toMatchObject([{ actorSeat: 'FIRST', paidEnergyCount: 1 }]);
    t.restore(
      addMemberCostLiveModifierForMember(t.current(), {
        playerId: P2,
        sourceCardId: 'target',
        memberCardId: 'target',
        abilityId: 'test-cost',
        countDelta: 1,
      })!.gameState
    );
    expect(t.select('target').success).toBe(true);
    expect(t.current().activeEffect).toBeNull();
    expect(t.current().players[1].memberSlots.cardStates.get('target')?.orientation).toBe(
      OrientationState.ACTIVE
    );
    expect(getMemberEffectiveBladeCount(t.current(), P1, 'rurino')).toBe(0);
  });
  it.each(['before', 'after'])('保护生效 %s，实付费用保留，不改变朝向也不加刀', (when) => {
    const t = setup({ own: [rurino], opponent: [target] });
    function protect() {
      t.restore(
        addMemberWaitProtectionUntilLiveEnd(t.current(), {
          affectedPlayerId: P2,
          sourceCardId: 'target',
          abilityId: 'protect',
        })
      );
    }
    if (when === 'before') protect();
    expect(t.activate('rurino', RURINO).success).toBe(true);
    if (when === 'after') {
      protect();
      expect(t.select('target').success).toBe(true);
    }
    expect(t.paid()).toEqual([['e0']]);
    expect(t.current().activeEffect).toBeNull();
    expect(t.current().players[1].memberSlots.cardStates.get('target')?.orientation).toBe(
      OrientationState.ACTIVE
    );
    expect(getMemberEffectiveBladeCount(t.current(), P1, 'rurino')).toBe(0);
    expect(t.activate('rurino', RURINO).success).toBe(false);
  });
  it('不足1能量不能起动，来源重登后不能沿用旧费用选择', () => {
    expect(setup({ own: [rurino], count: 0 }).activate('rurino', RURINO).success).toBe(false);
    const t = setup({ own: [rurino], opponent: [target], marked: true });
    expect(t.activate('rurino', RURINO).success).toBe(true);
    t.restore(reenter(t.current(), 'rurino', SlotPosition.LEFT));
    expect(t.select('e1').success).toBe(true);
    expect(t.paid()).toEqual([]);
    expect(t.publicPayments()).toEqual([]);
    expect(t.current().activeEffect).toBeNull();
  });
});

describe('安养寺姬芽', () => {
  const play = (
    deck: CardInstance[],
    extraHand: CardInstance[] = [],
    waiting: CardInstance[] = []
  ) => {
    const t = setup({ hand: [hime, ...extraHand], deck, waiting, count: 13 });
    const execute = (cmd: GameCommand) => {
      const result = t.session.executeCommand(cmd);
      expect(result.success, result.error).toBe(true);
    };
    execute(createPlayMemberToSlotCommand(P1, 'hime', SlotPosition.CENTER));
    expect(t.current().activeEffect).toMatchObject({
      abilityId: HIME,
      numericInput: { min: 5, max: 10, integerOnly: true },
    });
    const pink = () =>
      countEffectiveStageHeartColor(
        t.current(),
        P1,
        HeartColor.PINK,
        collectLiveModifiers(t.current())
      );
    const blade = () => getMemberEffectiveBladeCount(t.current(), P1, 'hime');
    return { ...t, execute, pink, blade };
  };
  it('两个门槛均满足时先获得桃心和刀，再私下弃1；六次声援和3桃心LIVE判定生效', () => {
    const song = live('test-pink', 'pink', {
      requirements: createHeartRequirement({ [HeartColor.PINK]: 3 }),
    });
    const deck: CardInstance[] = deckCards(17);
    deck.splice(5, 0, hasuLive);
    const t = play(deck, [song, member('secret-discard'), member('secret-stays')]);
    for (const n of [4, 11, 6.5]) expect(t.choose(n).success).toBe(false);
    expect(t.current().players[0].waitingRoom.cardIds).toEqual([]);
    expect(t.choose(6).success).toBe(true);
    const moved = deck.slice(0, 6).map((c) => c.instanceId);
    expect(t.current().players[0].waitingRoom.cardIds).toEqual(moved);
    expect(
      t
        .current()
        .eventLog.map((r) => r.event)
        .filter((e) => e.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM)
    ).toMatchObject([
      {
        fromZone: ZoneType.MAIN_DECK,
        cardInstanceIds: moved,
        cause: { abilityId: HIME, playerId: P1 },
      },
    ]);
    expect(t.pink()).toBe(1);
    for (const p of [P1, P2])
      expect(t.session.getPlayerViewState(p)?.activeEffect?.revealedObjectIds).toEqual(
        moved.map(createPublicObjectId)
      );
    t.advance();
    expect(t.pink()).toBe(3);
    expect(t.blade()).toBe(6);
    expect(t.session.getPlayerViewState(P1)?.activeEffect?.selectableObjectIds).toHaveLength(3);
    expect(t.session.getPlayerViewState(P2)?.activeEffect?.selectableObjectIds).toBeUndefined();
    expect(JSON.stringify(t.events())).not.toContain('secret-');
    expect(t.select().success).toBe(false);
    expect(t.select('deck-0').success).toBe(false);
    expect(t.select('secret-discard').success).toBe(true);
    expect(t.current().players[0].waitingRoom.cardIds).toEqual([...moved, 'secret-discard']);
    expect(t.current().activeEffect).toBeNull();
    expect(t.summaries()).toMatchObject([
      {
        abilityId: HIME,
        actorSeat: 'FIRST',
        summaryStatus: 'COMPLETED',
        waitingRoomCardCount: 6,
        requestedMillCount: 6,
        refreshCount: 0,
      },
    ]);
    for (const logs of publicBattleLogViews(t.events())) {
      expect(logs.filter((entry) => entry.effectSummary?.kind === 'DIRECT_MILL_TOP')).toMatchObject(
        [{ eventIds: expect.arrayContaining([t.summaries()[0]!.eventId]) }]
      );
    }
    expect(JSON.stringify(t.events())).not.toContain('secret-stays');
    expect(t.events()).toContainEqual(
      expect.objectContaining({
        actorSeat: 'FIRST',
        card: expect.objectContaining({ cardCode: 'secret-discard' }),
        to: expect.objectContaining({ zone: ZoneType.WAITING_ROOM }),
      })
    );
    t.execute(createEndPhaseCommand(P1));
    t.execute(createEndPhaseCommand(P2));
    t.execute(createSetLiveCardCommand(P1, 'pink', true));
    t.execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
    t.execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
    t.execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    expect(t.current().liveResolution.firstPlayerCheerCardIds).toHaveLength(6);
    t.execute(createSubmitJudgmentCommand(P1, new Map()));
    expect(t.current().liveResolution.liveResults.get('pink')).toBe(true);
  });
  it('仅成员达标，不计既存休息室LIVE；仅LIVE达标则只弃手，不要求空手支付', () => {
    const members = play(deckCards(11), [maika], [hasuLive]);
    expect(members.choose(10).success).toBe(true);
    members.advance();
    expect(members.pink()).toBe(3);
    expect(members.current().players[0].hand.cardIds).toEqual(['maika']);
    expect(members.current().activeEffect).toBeNull();
    for (const hand of [[], [maika]]) {
      const t = play([hasuLive, ...deckCards(6)], hand, [ginko]);
      expect(t.choose(5).success).toBe(true);
      t.advance();
      expect(t.pink()).toBe(1);
      expect(t.blade()).toBe(5);
      if (hand.length) expect(t.select('maika').success).toBe(true);
      expect(t.current().activeEffect).toBeNull();
      expect(t.current().players[0].hand.cardIds).toEqual([]);
    }
  });
  it('堆墓跨刷新只发一批，重复移入照计，留在隐藏卡组的牌不再展示', () => {
    const t = play(deckCards(4), [maika], [ginko]);
    expect(t.choose(7).success).toBe(true);
    const moved = t
      .current()
      .eventLog.filter(({ event }) => event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM);
    expect(moved).toHaveLength(1);
    const after = t.current().players[0];
    expect(after.waitingRoom.cardIds).toHaveLength(3);
    expect(after.mainDeck.cardIds).toHaveLength(2);
    expect(new Set(t.current().activeEffect?.revealedCardIds)).toEqual(
      new Set(after.waitingRoom.cardIds)
    );
    for (const p of [P1, P2]) {
      const view = t.session.getPlayerViewState(p)!;
      expect(new Set(view.activeEffect?.revealedObjectIds)).toEqual(
        new Set(after.waitingRoom.cardIds.map(createPublicObjectId))
      );
      for (const id of after.mainDeck.cardIds)
        expect(view.objects[createPublicObjectId(id)]?.surface).not.toBe('FRONT');
    }
    expect(t.summaries()).toMatchObject([
      { waitingRoomCardCount: 7, refreshCount: 1, requestedMillCount: 7 },
    ]);
    t.advance();
    expect(t.blade()).toBe(6);
    expect(t.current().activeEffect).toBeNull();
  });
  it('最后一张触发刷新后无需空展示，旧来源重登不继承自身奖励但仍须弃手', () => {
    const refreshed = play(deckCards(5), [maika]);
    expect(refreshed.choose(5).success).toBe(true);
    expect(refreshed.current().activeEffect).toBeNull();
    expect(refreshed.pink()).toBe(3);
    const t = play([hasuLive, ...deckCards(9)], [maika]);
    expect(t.choose(6).success).toBe(true);
    t.restore(reenter(t.current(), 'hime', SlotPosition.CENTER));
    t.advance();
    expect(t.pink()).toBe(1);
    expect(t.select('maika').success).toBe(true);
    expect(t.current().players[0].hand.cardIds).toEqual([]);
  });
});
