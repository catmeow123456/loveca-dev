import { describe, expect, it } from 'vitest';
import { enqueueTriggeredCardEffects } from '../../src/application/card-effect-runner';
import {
  SP_BP9_009_ACTIVATED_GATHER_CARDS_BELOW_ABILITY_ID as GATHER,
  SP_BP9_009_AUTO_LIELLA_ENTER_TRANSFER_BELOW_ABILITY_ID as TRANSFER,
  SP_BP9_009_CONTINUOUS_CENTER_THREE_BELOW_LIELLA_YELLOW_HEART_ABILITY_ID as CENTER,
  SP_BP9_004_AUTO_LIELLA_BELOW_RECOVER_LIVE_ABILITY_ID as SUMIRE,
  HS_BP9_007_AUTO_RECOVER_HIGH_SCORE_HASUNOSORA_LIVE_ABILITY_ID as GINKO,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { getGrantedActivatedAbilityDefinitions } from '../../src/application/card-effects/runtime/granted-member-below-abilities';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import { playMemberFromZoneToStageSlotWithReplacement } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { moveMemberBetweenSlots } from '../../src/application/effects/member-state';
import {
  createActivateAbilityCommand,
  createAutoAdvancePublicCardSelectionCommand,
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createEndPhaseCommand,
  createPlayMemberToSlotCommand,
  createSetLiveCardCommand,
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
import { updatePlayer, type GameState } from '../../src/domain/entities/game';
import {
  addCardToStatefulZone,
  addEnergyBelowMember,
  addMemberBelowMember,
  removeMemberBelowMember,
} from '../../src/domain/entities/zone';
import {
  collectLiveModifiers,
  countEffectiveStageHeartColor,
} from '../../src/domain/rules/live-modifiers';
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
import row from '../fixtures/sp-bp9-009-natsumi.json';
import { MEMBER as sumireRow } from '../fixtures/sp-bp9-sumire-seishun-hoppers.json';
import { gameWith, hand, live, member, P1, P2, stage } from '../helpers/modifier-workflow-fixtures';
import { publicBattleLogViews } from '../helpers/public-battle-log-views';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const { LEFT, CENTER: MID, RIGHT } = SlotPosition;
const natsumi = (id = 'summer') =>
  member(row.cardCode, id, P1, {
    ...row,
    name: row.nameCn,
    cardText: row.cardTextCn,
    hearts: row.hearts as HeartIcon[],
    bladeHearts: row.bladeHearts as BladeHearts,
  });
const sumire = member(sumireRow.cardCode, 'sumire', P1, {
  ...sumireRow,
  cardType: CardType.MEMBER,
  name: sumireRow.nameCn,
  hearts: sumireRow.hearts as HeartIcon[],
});
const liella = (id: string) => member('test-' + id, id, P1, { groupNames: ['Liella!'], cost: 1 });
const song = live('test-song', 'song', { groupNames: ['蓮ノ空'], score: 4 });
const ren = member('PL!SP-pb2-005-PP', 'ren', P1, { groupNames: ['Liella!'], cost: 20 });
const energy = (id: string) =>
  createCardInstance({ name: '能量', cardCode: 'LL-E-001-SD', cardType: CardType.ENERGY }, P1, id);
const yellow = (g: GameState) =>
  countEffectiveStageHeartColor(g, P1, HeartColor.YELLOW, collectLiveModifiers(g));

function setup(
  options: {
    own?: CardInstance[];
    below?: [SlotPosition, CardInstance][];
    inHand?: CardInstance[];
    marked?: boolean;
    energyCount?: number;
    waiting?: CardInstance[];
  } = {}
) {
  const {
    own = [liella('left'), natsumi()],
    below = [],
    inHand = [],
    energyCount = 3,
    waiting = [],
  } = options;
  const energies = Array.from({ length: energyCount }, (_, i) => energy('e' + i));
  const deck = Array.from({ length: 18 }, (_, i) => member('deck' + i));
  const other = member('other', 'other', P2, { groupNames: ['Liella!'] });
  let state = gameWith([
    ...own,
    ...below.map(([, card]) => card),
    ...inHand,
    ...energies,
    ...waiting,
    ...deck,
    other,
    member('p2-deck', 'p2-deck', P2),
  ]);
  state = hand(stage(stage(state, own), [other], P2), inHand);
  state = updatePlayer(state, P1, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
    waitingRoom: { ...p.waitingRoom, cardIds: waiting.map((c) => c.instanceId) },
    energyZone: energies.reduce((z, c) => addCardToStatefulZone(z, c.instanceId), p.energyZone),
    memberSlots: below.reduce(
      (s, [slot, c]) =>
        c.data.cardType === CardType.ENERGY
          ? addEnergyBelowMember(s, slot, c.instanceId)
          : addMemberBelowMember(s, slot, c.instanceId),
      p.memberSlots
    ),
  }));
  state = updatePlayer(state, P2, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: ['p2-deck'] },
  }));
  let now = 100;
  const session = createGameSession({ now: () => now });
  const restore = (authorityState: GameState) =>
    session.restoreRuntimeState({ authorityState, currentPublicSeq: 0 });
  restore({
    ...state,
    isStarted: true,
    currentPhase: GamePhase.MAIN_PHASE,
    currentSubPhase: SubPhase.NONE,
    currentTurnType: TurnType.FIRST_PLAYER_TURN,
    turnCount: 2,
    energyActivePhaseSkips: options.marked
      ? [{ playerId: P1, energyCardId: 'e0', sourceCardId: 'marker', abilityId: 'marker' }]
      : [],
  });
  expect(session.manualOperationMode).toBe('RULES');
  const current = () => session.state!;
  const execute = (cmd: GameCommand) => {
    const r = session.executeCommand(cmd);
    expect(r.success, r.error).toBe(true);
  };
  const activate = (id = 'summer', instance?: string) =>
    session.executeCommand(createActivateAbilityCommand(P1, id, GATHER, instance));
  const play = (id: string) => execute(createPlayMemberToSlotCommand(P1, id, RIGHT));
  const select = (ids: string[], who = P1) =>
    session.executeCommand(
      createConfirmEffectStepCommand(
        who,
        current().activeEffect!.id,
        undefined,
        undefined,
        undefined,
        undefined,
        ids
      )
    );
  const selectEnergy = (id: string) =>
    session.executeCommand(createConfirmEffectStepCommand(P1, current().activeEffect!.id, id));
  const recover = () => {
    execute(createConfirmEffectStepCommand(P1, current().activeEffect!.id, 'song'));
    expect(current().players[0].hand.cardIds).not.toContain('song');
    const e = current().activeEffect!;
    now = e.publicCardSelectionAutoAdvanceAt!;
    execute(createAutoAdvancePublicCardSelectionCommand(P2, e.id, now));
    expect(current().players[0].hand.cardIds).toContain('song');
  };
  const slots = () => current().players[0].memberSlots;
  const placements = () =>
    current()
      .eventLog.map((r) => r.event)
      .filter((e) => e.eventType === TriggerCondition.ON_MEMBER_PLACED_BELOW_MEMBER);
  const paid = () =>
    current()
      .actionHistory.filter((a) => a.type === 'PAY_COST')
      .map((a) => a.payload.energyCardIds);
  const grants = () =>
    getGrantedActivatedAbilityDefinitions(current(), P1, 'ren').map((x) => x.abilityInstanceId);
  const events = () => session.getPublicEventsSince(0);
  return {
    session,
    current,
    restore,
    execute,
    activate,
    play,
    select,
    selectEnergy,
    recover,
    slots,
    placements,
    paid,
    grants,
    events,
  };
}
function reenter(game: GameState, id: string, slot: SlotPosition) {
  const left = sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
    game,
    P1,
    id,
    enqueueTriggeredCardEffects
  )!.gameState;
  return playMemberFromZoneToStageSlotWithReplacement(left, P1, {
    cardId: id,
    sourceZone: ZoneType.WAITING_ROOM,
    toSlot: slot,
  })!.gameState;
}

describe('PL!SP-bp9-009 费用15「鬼冢夏美」', () => {
  it('全罕度三段完整卡文及普通登场费用，自身登场不会重复放置', () => {
    const segments = row.cardTextCn.split('\n\n');
    for (const rare of [...VALID_RARITIES, 'P＋', 'FUTURE']) {
      const defs = getCardAbilityDefinitionsForCardCode('PL!SP-bp9-009-' + rare);
      expect(defs.map((d) => d.abilityId)).toEqual([CENTER, TRANSFER, GATHER]);
      expect(defs.every((d) => d.implemented)).toBe(true);
      expect(defs.map((d) => d.effectText)).toEqual(segments);
      expect(defs[2].activatedUi?.text).toBe(segments[2]);
    }
    expectMemberPlayAtPrintedCost(natsumi().data);
  });
  it('中央动态计算所有类型的下方卡，含自己，排除对手和异团，换位不重新叠卡', () => {
    const t = setup({
      own: [liella('left'), natsumi(), member('other-group')],
      below: [
        [MID, energy('below')],
        [MID, liella('a')],
        [MID, song],
      ],
    });
    expect(yellow(t.current())).toBe(4);
    const targets = collectLiveModifiers(t.current()).filter((x) => x.abilityId === CENTER);
    expect(targets).toMatchObject([
      { targetMemberCardId: 'left' },
      { targetMemberCardId: 'summer' },
    ]);
    const swapped = moveMemberBetweenSlots(t.current(), P1, 'summer', LEFT)!.gameState;
    expect(yellow(swapped)).toBe(2);
    expect(yellow(moveMemberBetweenSlots(swapped, P1, 'summer', MID)!.gameState)).toBe(4);
    expect(t.placements()).toEqual([]);
  });
  it.each([2, 3])('下方共 %i 张时走完整规则判定，验证4黄需求', (n) => {
    const concert = live('yellow', 'yellow', {
      requirements: createHeartRequirement({ [HeartColor.YELLOW]: 4 }),
    });
    const t = setup({
      below: [
        [MID, energy('below')],
        [MID, liella('a')],
        ...(n === 3 ? [[MID, song] as [SlotPosition, CardInstance]] : []),
      ],
      inHand: [concert],
    });
    t.execute(createEndPhaseCommand(P1));
    t.execute(createEndPhaseCommand(P2));
    t.execute(createSetLiveCardCommand(P1, 'yellow', true));
    t.execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
    t.execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
    t.execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    t.execute(createSubmitJudgmentCommand(P1, new Map()));
    expect(t.current().liveResolution.liveResults.get('yellow')).toBe(n === 3);
  });
  it('登场后可选部分转移，按新宿主触发一次堇，能量与 LIVE 不生成成员或能量区放置事件', () => {
    const t = setup({
      inHand: [sumire],
      below: [
        [MID, liella('a')],
        [MID, liella('b')],
        [MID, song],
        [MID, energy('below')],
        [MID, member('keep')],
      ],
      waiting: [live('song-wait', 'recover')],
    });
    t.play('sumire');
    expect(t.current().activeEffect).toMatchObject({
      abilityId: TRANSFER,
      minSelectableCards: 0,
      maxSelectableCards: 5,
    });
    expect(t.select(['a'], P2).success).toBe(false);
    for (const ids of [['a', 'a'], ['a', 'e0'], ['summer']])
      expect(t.select(ids).success).toBe(false);
    expect(t.placements()).toEqual([]);
    expect(t.select(['b', 'below', 'song', 'a']).success).toBe(true);
    expect(t.slots().memberBelow[MID]).toEqual(['keep']);
    expect(t.slots().memberBelow[RIGHT]).toEqual(['b', 'song', 'a']);
    expect(t.slots().energyBelow[RIGHT]).toEqual(['below']);
    expect(yellow(t.current())).toBe(2);
    expect(t.placements()).toMatchObject(
      ['b', 'a'].map((movedCardId) => ({
        movedCardId,
        hostCardId: 'sumire',
        fromZone: ZoneType.MEMBER_SLOT,
        cause: { sourceCardId: 'summer', abilityId: TRANSFER },
      }))
    );
    expect(
      t
        .current()
        .eventLog.some((e) => e.event.eventType === TriggerCondition.ON_ENERGY_PLACED_BELOW_MEMBER)
    ).toBe(false);
    expect(t.current().activeEffect?.abilityId).toBe(SUMIRE);
    expect(
      t
        .current()
        .actionHistory.filter((a) => a.type === 'TRIGGER_ABILITY' && a.payload.abilityId === SUMIRE)
    ).toHaveLength(1);
    t.execute(createConfirmEffectStepCommand(P1, t.current().activeEffect!.id, 'recover'));
    expect(t.current().activeEffect?.revealedCardIds).toEqual(['recover']);
  });
  it('转移全部时跟随登场成员当前区域，其他成员与其下方卡不受影响', () => {
    const t = setup({
      inHand: [liella('new')],
      below: [
        [LEFT, member('keep')],
        [MID, liella('a')],
        [MID, energy('below')],
      ],
    });
    t.play('new');
    expect(t.current().activeEffect?.stepText).toContain('test-new');
    t.restore(moveMemberBetweenSlots(t.current(), P1, 'new', LEFT)!.gameState);
    expect(t.select(['a', 'below']).success).toBe(true);
    expect(t.slots().memberBelow).toEqual({ [LEFT]: ['a'], [MID]: [], [RIGHT]: ['keep'] });
    expect(t.slots().energyBelow[LEFT]).toEqual(['below']);
    expect(t.placements()).toMatchObject([
      { movedCardId: 'a', hostCardId: 'new', targetSlot: LEFT },
    ]);
    expect(t.current().activeEffect).toBeNull();
  });
  it('部分候选已失效时整批不移动，保留尚在来源下方的卡', () => {
    const t = setup({
      inHand: [liella('new')],
      below: [
        [MID, liella('a')],
        [MID, liella('b')],
      ],
    });
    t.play('new');
    t.restore(
      updatePlayer(t.current(), P1, (p) => ({
        ...p,
        memberSlots: removeMemberBelowMember(p.memberSlots, MID, 'b'),
        waitingRoom: { ...p.waitingRoom, cardIds: ['b'] },
      }))
    );
    expect(t.select(['a', 'b']).success).toBe(true);
    expect(t.slots().memberBelow[MID]).toEqual(['a']);
    expect(t.slots().memberBelow[RIGHT]).toEqual([]);
    expect(t.placements()).toEqual([]);
    expect(t.current().activeEffect).toBeNull();
  });
  it('不转移、异团登场和无下方卡都不产生放置事件', () => {
    const t = setup({ inHand: [liella('new')], below: [[MID, liella('a')]] });
    t.play('new');
    expect(t.select([]).success).toBe(true);
    expect(t.slots().memberBelow[MID]).toEqual(['a']);
    expect(t.current().activeEffect).toBeNull();
    expect(t.placements()).toEqual([]);
    const other = setup({ inHand: [member('non', 'non', P1, { cost: 1 })], below: [[MID, song]] });
    other.play('non');
    expect(other.current().actionHistory.some((a) => a.payload.abilityId === TRANSFER)).toBe(false);
    const empty = setup({ inHand: [liella('new')] });
    empty.play('new');
    expect(empty.current().activeEffect).toBeNull();
    expect(empty.placements()).toEqual([]);
  });
  it.each(['summer', 'new'])('来源或登场目标 %s 离场重登不继承旧转移', (id) => {
    const t = setup({ inHand: [liella('new')], below: [[MID, liella('a')]] });
    t.play('new');
    t.restore(reenter(t.current(), id, id === 'summer' ? MID : RIGHT));
    expect(t.select(['a']).success).toBe(true);
    expect(t.slots().memberBelow[RIGHT]).toEqual([]);
    expect(t.placements()).toEqual([]);
    expect(t.current().activeEffect).toBeNull();
  });
  it('起动从两侧收齐不同类型，实付选择的能量，公开移动与次数按实际来源记录', () => {
    const t = setup({
      own: [liella('left'), natsumi(), member('right')],
      marked: true,
      below: [
        [LEFT, liella('a')],
        [MID, member('existing')],
        [RIGHT, song],
        [RIGHT, energy('below')],
      ],
    });
    expect(t.activate().success).toBe(true);
    expect(t.paid()).toEqual([]);
    expect(t.selectEnergy('below').success).toBe(false);
    expect(t.select(['e1', 'e2']).success).toBe(false);
    expect(t.selectEnergy('e2').success).toBe(true);
    expect(t.paid()).toEqual([['e2']]);
    expect(t.slots().memberBelow).toEqual({
      [LEFT]: [],
      [MID]: ['existing', 'a', 'song'],
      [RIGHT]: [],
    });
    expect(t.slots().energyBelow[MID]).toEqual(['below']);
    expect(t.slots().energyBelow[RIGHT]).toEqual([]);
    expect(yellow(t.current())).toBe(4);
    expect(t.activate().success).toBe(false);
    expect(t.placements()).toMatchObject([
      {
        movedCardId: 'a',
        hostCardId: 'summer',
        cause: { abilityId: GATHER, sourceCardId: 'summer' },
      },
    ]);
    const moves = t
      .events()
      .filter(
        (e) =>
          e.type === 'CardMovedPublic' &&
          e.from?.zone === ZoneType.MEMBER_SLOT &&
          e.to?.zone === ZoneType.MEMBER_SLOT
      );
    expect(moves).toHaveLength(3);
    for (const id of ['a', 'song', 'below'])
      expect(
        moves.find(
          (event) => event.type === 'CardMovedPublic' && event.card?.publicObjectId === 'obj_' + id
        )
      ).toMatchObject({
        actorSeat: 'FIRST',
        from: { slot: id === 'a' ? LEFT : RIGHT },
        to: { slot: MID },
      });
    for (const logs of publicBattleLogViews(t.events())) {
      expect(logs.filter((e) => e.title.includes('支付 1 张能量'))).toMatchObject([
        { actorLabel: '先攻' },
      ]);
    }
    for (const p of [P1, P2]) {
      const view = t.session.getPlayerViewState(p)!;
      expect(view.objects.obj_e2.orientation).toBe(OrientationState.WAITING);
      expect(view.objects.obj_e0.orientation).toBe(OrientationState.ACTIVE);
      expect(view.objects.obj_a).toBeDefined();
    }
    const after = reenter(t.current(), 'summer', MID);
    expect(after.players[0].waitingRoom.cardIds).toEqual(
      expect.arrayContaining(['a', 'song', 'existing'])
    );
    expect(after.players[0].energyDeck.cardIds).toContain('below');
    t.restore(after);
    expect(t.activate().success).toBe(true);
  });
  it('无能量不可起动，其他成员无下方卡仍可支付，不产生放置事件', () => {
    expect(setup({ energyCount: 0 }).activate().success).toBe(false);
    const t = setup({ below: [[MID, member('a')]] });
    expect(t.activate().success).toBe(true);
    expect(t.paid()).toEqual([['e0']]);
    expect(t.placements()).toEqual([]);
    expect(t.slots().memberBelow[MID]).toEqual(['a']);
    expect(t.activate().success).toBe(false);
  });
  it('收集吟子按实际成为下方卡的事件回收，原效果结算完才开启选择', () => {
    const t = setup({
      below: [[LEFT, member('PL!HS-bp9-007-P', 'ginko', P1, { groupNames: ['蓮ノ空'] })]],
      waiting: [song],
    });
    expect(t.activate().success).toBe(true);
    expect(t.current().activeEffect?.abilityId).toBe(GINKO);
    expect(t.slots().memberBelow[MID]).toEqual(['ginko']);
    t.recover();
    expect(t.current().activeEffect).toBeNull();
    expect(t.activate().success).toBe(false);
  });
  it('恋作为真实宿主，授予的两份起动独立计次，不授予额外常时或自动能力', () => {
    const t = setup({
      own: [liella('left'), ren],
      below: [
        [LEFT, song],
        [MID, natsumi('n1')],
        [MID, natsumi('n2')],
      ],
    });
    const [first, second] = t.grants();
    expect(first).toBeTruthy();
    expect(second).not.toBe(first);
    expect(t.activate('ren').success).toBe(false);
    expect(t.activate('ren', 'forged').success).toBe(false);
    expect(t.activate('ren', first).success).toBe(true);
    expect(t.slots().memberBelow[MID]).toEqual(['n1', 'n2', 'song']);
    expect(yellow(t.current())).toBe(0);
    expect(t.activate('ren', first).success).toBe(false);
    expect(t.activate('ren', second).success).toBe(true);
    expect(t.paid()).toEqual([['e0'], ['e1']]);
    expect(
      t
        .current()
        .actionHistory.filter((a) => a.payload.step === 'ABILITY_USE')
        .map((a) => a.payload)
    ).toMatchObject(
      [first, second].map((abilityInstanceId) => ({
        abilityInstanceId,
        sourceCardId: 'ren',
        abilityId: GATHER,
      }))
    );
  });
  it('能量选择中移除授予卡后不消耗能量，另一份授予不代替原实例', () => {
    const t = setup({
      own: [liella('left'), ren],
      marked: true,
      below: [
        [LEFT, song],
        [MID, natsumi('n1')],
        [MID, natsumi('n2')],
      ],
    });
    const [first, second] = t.grants();
    expect(t.activate('ren', first).success).toBe(true);
    t.restore(
      updatePlayer(t.current(), P1, (p) => ({
        ...p,
        memberSlots: removeMemberBelowMember(p.memberSlots, MID, 'n1'),
        waitingRoom: { ...p.waitingRoom, cardIds: ['n1'] },
      }))
    );
    expect(t.selectEnergy('e1').success).toBe(true);
    expect(t.paid()).toEqual([]);
    expect(t.slots().memberBelow[LEFT]).toEqual(['song']);
    expect(t.activate('ren', second).success).toBe(true);
    expect(t.selectEnergy('e1').success).toBe(true);
    expect(t.paid()).toEqual([['e1']]);
    expect(t.slots().memberBelow[MID]).toEqual(['n2', 'song']);
  });
});
