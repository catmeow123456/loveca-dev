import { describe, expect, it } from 'vitest';
import {
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  S_AD2_001_ON_ENTER_NEXT_HAND_MEMBER_COST_REDUCTION_ABILITY_ID as ENTER,
  S_AD2_001_LIVE_START_DISCARD_OTHER_MEMBERS_GAIN_HEART_ABILITY_ID as START,
  S_BP7_005_ACTIVATED_DISCARD_TWO_DELEGATE_TWO_ON_ENTER_ABILITY_ID as YOU,
  HS_PB1_003_AUTO_HAND_TO_WAITING_GAIN_HEART_BLADE_ABILITY_ID as WATCHER,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { playMemberFromZoneToEmptySlot } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { returnStageMemberToHandAndEnqueueTriggers } from '../../src/application/card-effects/runtime/return-stage-member-to-hand';
import { playMembersFromWaitingRoomToEmptySlots } from '../../src/application/effects/member-state';
import {
  getHandMemberEffectiveCost,
  getHandMemberEffectivePlayCost,
} from '../../src/application/effects/play-member-cost';
import {
  createActivateAbilityCommand,
  createBeginSpecialMemberPlayCommand,
  createCancelSpecialMemberPlayCommand,
  createConfirmEffectChoiceCommand,
  createConfirmEffectStepCommand,
  createConfirmSpecialMemberPlayCommand,
  createConfirmStepCommand,
  createEndPhaseCommand,
  createPlayMemberToSlotCommand,
  createSelectSuccessLiveCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  createSubmitScoreCommand,
  GameCommandType,
  type GameCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { queryNormalMemberPlay } from '../../src/application/normal-member-play';
import {
  createCardInstance,
  createHeartRequirement,
  type CardInstance,
} from '../../src/domain/entities/card';
import { updatePlayer, type GameState } from '../../src/domain/entities/game';
import {
  addCardToStatefulZone,
  addMemberBelowMember,
  getActiveEnergyIds,
} from '../../src/domain/entities/zone';
import {
  addLiveModifier,
  getMemberEffectiveHeartIcons,
} from '../../src/domain/rules/live-modifiers';
import { createPublicObjectId } from '../../src/online/projector';
import {
  CardType,
  GamePhase,
  HeartColor,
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
import {
  choose,
  gameWith,
  hand,
  live,
  member,
  P1,
  P2,
  setState,
  stage,
} from '../helpers/modifier-workflow-fixtures';

const BASE = 'PL!S-ad2-001';
const { LEFT, CENTER, RIGHT } = SlotPosition;
const { GREEN, BLUE } = HeartColor;
const kanan = createDecember13DraftCard(BASE, P1, 'kanan');
const next = member('next', 'next', P1, { cost: 5 });
const later = member('later', 'later', P1, { cost: 4 });
const cost = member('discard', 'discard');
const secret = member('private-print', 'private-hand');
const ally = member('ally', 'ally', P1, { blade: 0, hearts: [] });
const partner = member('partner', 'partner', P1, { groupNames: ['Aqours'], blade: 0, hearts: [] });
const old = (fee = 13, group = 'Aqours') =>
  member('old', 'old', P1, { cost: fee, groupNames: [group] });

function setup(
  options: {
    readonly stage?: readonly CardInstance[];
    readonly hand?: readonly CardInstance[];
    readonly energy?: number;
    readonly costDelta?: number;
  } = {}
) {
  const onStage = options.stage ?? [old()];
  const inHand = options.hand ?? [kanan, next, later];
  const opponent = member('opponent', 'opponent', P2);
  const otherHand = member('other-hand', 'other-hand', P2, { cost: 5 });
  const energy = Array.from({ length: options.energy ?? 3 }, (_, n) =>
    createCardInstance({ cardCode: 'E', name: 'E', cardType: CardType.ENERGY }, P1, 'e' + n)
  );
  const deck = [P1, P2].flatMap((owner) =>
    Array.from({ length: 12 }, (_, i) => member('filler', owner + '-deck-' + i, owner))
  );
  let game = gameWith([...onStage, ...inHand, ...energy, opponent, otherHand, ...deck]);
  game = stage(hand(game, inHand), onStage);
  game = stage(hand(game, [otherHand], P2), [opponent], P2);
  for (const owner of [P1, P2]) {
    game = updatePlayer(game, owner, (p) => ({
      ...p,
      mainDeck: {
        ...p.mainDeck,
        cardIds: deck.filter((c) => c.ownerId === owner).map((c) => c.instanceId),
      },
      energyZone:
        owner === P1
          ? energy.reduce((zone, c) => addCardToStatefulZone(zone, c.instanceId), p.energyZone)
          : p.energyZone,
    }));
  }
  if (options.costDelta) {
    game = addLiveModifier(game, {
      kind: 'MEMBER_COST',
      playerId: P1,
      memberCardId: 'old',
      countDelta: options.costDelta,
      sourceCardId: 'old',
      abilityId: 'modify-replacement-cost',
    });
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
  expect(session.manualOperationMode).toBe('RULES');
  function execute(command: GameCommand) {
    const result = session.executeCommand(command);
    expect(result.success, command.type + ' ' + result.error).toBe(true);
  }
  const play = (card: string, slot: SlotPosition, relayMode?: 'NONE' | 'SINGLE') =>
    execute(createPlayMemberToSlotCommand(P1, card, slot, { relayMode }));
  const confirm = (card?: string) =>
    execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, card));
  return { session, execute, play, confirm };
}

function startLive(
  options: {
    entered?: boolean;
    color?: HeartColor;
    allies?: CardInstance[];
  } = {}
) {
  const color = options.color ?? GREEN;
  const song = live('song', 'song', {
    requirements: createHeartRequirement({ [color]: color === GREEN ? 4 : 3 }),
  });
  const entered = options.entered !== false;
  const context = setup({
    stage: [entered ? old() : kanan, ...(options.allies ?? [ally, partner])],
    hand: [...(entered ? [kanan] : []), song, live('second-song'), cost, secret],
  });
  const { session, execute, play } = context;
  if (entered) play('kanan', LEFT, 'SINGLE');
  execute(createEndPhaseCommand(P1));
  execute(createEndPhaseCommand(P2));
  execute(createSetLiveCardCommand(P1, 'song', true));
  execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  expect(session.state!.eventLog.map(({ event }) => event.eventType)).toContain(
    TriggerCondition.ON_LIVE_START
  );
  expect(session.state!.activeEffect).toMatchObject({
    abilityId: START,
    sourceCardId: 'kanan',
    canSkipSelection: true,
    confirmSelectionLabel: '支付费用',
    skipSelectionLabel: '不发动',
  });
  return context;
}

function leaveSource(game: GameState, reenter: boolean) {
  const left = returnStageMemberToHandAndEnqueueTriggers(
    game,
    P1,
    'kanan',
    enqueueTriggeredCardEffects
  )!;
  if (!reenter) return left.gameState;
  const returned = playMemberFromZoneToEmptySlot(left.gameState, P1, {
    cardId: 'kanan',
    toSlot: LEFT,
    sourceZone: ZoneType.HAND,
  })!;
  expect(returned.gameState.players[0].movedToStageThisTurn).toContain('kanan');
  return returned.gameState;
}

const paidDiscards = (game: GameState) =>
  game.actionHistory.filter((a) => a.type === 'PAY_COST' && a.payload.abilityId === START);
const grants = (game: GameState) =>
  game.liveResolution.liveModifiers.filter((m) => m.abilityId === START);

describe('PL!S-ad2-001 费用11「松浦果南」', () => {
  it('全罕度复用两个时点和完整的两段卡文', () => {
    const data = getDecember13MemberData(BASE);
    const [onEnter, liveStart] = data.cardTextCn!.split('\n\n');
    for (const print of [data.cardCode, BASE + '-SEC']) {
      const definitions = getCardAbilityDefinitionsForCardCode(print);
      expect(definitions).toHaveLength(2);
      expect(definitions).toContainEqual(
        expect.objectContaining({
          abilityId: ENTER,
          effectText: onEnter,
          triggerCondition: TriggerCondition.ON_ENTER_STAGE,
          queued: true,
          implemented: true,
        })
      );
      expect(definitions).toContainEqual(
        expect.objectContaining({
          abilityId: START,
          effectText: liveStart,
          triggerCondition: TriggerCondition.ON_LIVE_START,
          queued: true,
          implemented: true,
        })
      );
    }
  });

  it.each([
    [12, 0, 'Aqours', 5],
    [13, 0, 'Aqours', 3],
    [14, 0, 'Aqours', 3],
    [12, 1, 'Aqours', 3],
    [13, -1, 'Aqours', 5],
    [15, 0, 'Liella!', 5],
  ] as const)('按换手事件费用快照 %i + %i 及 %s 判断减费', (fee, costDelta, group, expected) => {
    const { session, play } = setup({ stage: [old(fee, group)], costDelta });
    play('kanan', LEFT, 'SINGLE');
    const game = session.state!;
    expect(game.eventLog.map(({ event }) => event)).toContainEqual(
      expect.objectContaining({
        eventType: TriggerCondition.ON_ENTER_STAGE,
        cardInstanceId: 'kanan',
        relayReplacements: [
          expect.objectContaining({ cardId: 'old', effectiveCost: fee + costDelta }),
        ],
      })
    );
    expect(game.players[0].waitingRoom.cardIds).toContain('old');
    expect(getHandMemberEffectivePlayCost(game, P1, 'next')).toBe(expected);
    expect(getHandMemberEffectiveCost(game, P1, 'next')).toBe(5);
    expect(getHandMemberEffectivePlayCost(game, P2, 'other-hand')).toBe(5);
    expect(game.activeEffect).toBeNull();
    expect(game.pendingAbilities).toEqual([]);
  });

  it('普通打出支付11，即使覆盖了高费 Aqours 也不触发', () => {
    const { session, play } = setup({ energy: 11 });
    play('kanan', LEFT, 'NONE');
    expect(getActiveEnergyIds(session.state!.players[0].energyZone)).toHaveLength(0);
    expect(getHandMemberEffectivePlayCost(session.state!, P1, 'next')).toBe(5);
    expect(session.state!.actionHistory.some((a) => a.payload.abilityId === ENTER)).toBe(false);
  });

  it('预览与实际支付一致，失败不消费，首次成功后费用恢复', () => {
    const { session, play } = setup();
    play('kanan', LEFT);
    const quote = session
      .getPlayerViewState(P1)!
      .permissions.availableCommands.find(
        (hint) => hint.command === GameCommandType.PLAY_MEMBER_TO_SLOT
      )?.params?.memberPlayQuotes;
    expect(quote).toContainEqual({
      sourceObjectId: createPublicObjectId('next'),
      targetSlot: RIGHT,
      enabled: true,
      relay: false,
      energyCost: 3,
    });
    expect(session.executeCommand(createPlayMemberToSlotCommand(P1, 'next', LEFT)).success).toBe(
      false
    );
    expect(getHandMemberEffectivePlayCost(session.state!, P1, 'next')).toBe(3);
    play('next', RIGHT);
    expect(getActiveEnergyIds(session.state!.players[0].energyZone)).toEqual([]);
    expect(session.state!.actionHistory.filter((a) => a.type === 'PAY_COST')).toMatchObject([
      {
        playerId: P1,
        payload: { sourceCardId: 'next', amount: 3, energyCardIds: ['e0', 'e1', 'e2'] },
      },
    ]);
    expect(getHandMemberEffectivePlayCost(session.state!, P1, 'later')).toBe(4);
  });

  it('费用先减2再换手，零能量打出也消费一次', () => {
    const { session, play } = setup({
      stage: [old(), member('small', 'small', P1, { cost: 3 })],
      energy: 0,
    });
    play('kanan', LEFT);
    expect(
      queryNormalMemberPlay(session.state!, { playerId: P1, cardId: 'next', targetSlot: CENTER })
    ).toMatchObject({
      ok: true,
      plan: { modifiedCost: 3, relayDiscount: 3, actualEnergyCost: 0 },
    });
    play('next', CENTER, 'SINGLE');
    expect(session.state!.actionHistory.some((a) => a.type === 'PAY_COST')).toBe(false);
    expect(getHandMemberEffectivePlayCost(session.state!, P1, 'later')).toBe(4);
  });

  it('打出低于2费的手牌成员降至零，不把剩余减费留给下一张', () => {
    const tiny = member('tiny', 'tiny', P1, { cost: 1 });
    const { session, play } = setup({ hand: [kanan, tiny, later], energy: 0 });
    play('kanan', LEFT);
    expect(getHandMemberEffectivePlayCost(session.state!, P1, 'tiny')).toBe(0);
    play('tiny', RIGHT);
    expect(getHandMemberEffectivePlayCost(session.state!, P1, 'later')).toBe(4);
  });

  it('同基础编号的另一罕度再次换手时，旧减费消费后单独产生新的减费', () => {
    const secondKanan = createCardInstance(
      { ...getDecember13MemberData(BASE), cardCode: 'PL!S-ad2-001-SEC', rare: 'SEC' },
      P1,
      'second-kanan'
    );
    const replacement = member('second-old', 'second-old', P1, {
      cost: 13,
      groupNames: ['Aqours'],
    });
    const { session, play } = setup({
      stage: [old(), replacement],
      hand: [kanan, secondKanan, next],
    });
    play('kanan', LEFT);
    expect(getHandMemberEffectivePlayCost(session.state!, P1, 'second-kanan')).toBe(9);
    play('second-kanan', CENTER);
    expect(
      queryNormalMemberPlay(session.state!, { playerId: P1, cardId: 'next', targetSlot: RIGHT })
    ).toMatchObject({
      ok: true,
      plan: {
        actualEnergyCost: 3,
        costModifiers: [{ id: ENTER, sourceCardId: 'second-kanan', amount: 2 }],
      },
    });
  });

  it('米娅特殊登场取消不消费，确认时在11费上减2实付9并消费', () => {
    const mia = member('PL!N-bp7-011-P', 'mia', P1, { cost: 13 });
    const { session, execute, play } = setup({ hand: [kanan, mia, later], energy: 9 });
    play('kanan', LEFT);
    const begin = () =>
      execute(
        createBeginSpecialMemberPlayCommand(
          P1,
          'mia',
          RIGHT,
          'N_BP7_011_WAITING_MEMBERS_COST_MINUS_TWO'
        )
      );
    begin();
    execute(createCancelSpecialMemberPlayCommand(P1, session.state!.pendingSpecialMemberPlay!.id));
    expect(getHandMemberEffectivePlayCost(session.state!, P1, 'later')).toBe(2);
    begin();
    execute(
      createConfirmSpecialMemberPlayCommand(P1, session.state!.pendingSpecialMemberPlay!.id, [])
    );
    expect(session.state!.players[0].memberSlots.slots[RIGHT]).toBe('mia');
    expect(getActiveEnergyIds(session.state!.players[0].energyZone)).toEqual([]);
    expect(session.state!.actionHistory.filter((a) => a.type === 'PAY_COST')).toMatchObject([
      { playerId: P1, payload: { sourceCardId: 'mia', amount: 9 } },
    ]);
    expect(getHandMemberEffectivePlayCost(session.state!, P1, 'later')).toBe(4);
  });

  it('来源离场、卡效从休息室及手牌直接登场都不消费减费', () => {
    const { session, play } = setup();
    play('kanan', LEFT);
    const returned = returnStageMemberToHandAndEnqueueTriggers(
      session.state!,
      P1,
      'kanan',
      enqueueTriggeredCardEffects
    )!;
    const fromWaiting = playMembersFromWaitingRoomToEmptySlots(returned.gameState, P1, [
      { cardId: 'old', toSlot: RIGHT },
    ])!;
    const fromHand = playMemberFromZoneToEmptySlot(fromWaiting.gameState, P1, {
      cardId: 'later',
      toSlot: LEFT,
      sourceZone: ZoneType.HAND,
    })!;
    expect(getHandMemberEffectivePlayCost(fromHand.gameState, P1, 'next')).toBe(3);
    expect(getHandMemberEffectivePlayCost(fromHand.gameState, P1, 'old')).toBeNull();
    setState(session, fromHand.gameState);
    play('next', CENTER);
    expect(getHandMemberEffectivePlayCost(session.state!, P1, 'kanan')).toBe(11);
  });

  it('渡边曜再次发动登场能力不能借用果南此前真实的换手', () => {
    const you = member('PL!S-bp7-005-SEC', 'you', P1, { groupNames: ['Aqours'], cost: 15 });
    const { session, execute, play, confirm } = setup({
      stage: [old(), you],
      hand: [kanan, next, later, cost, secret],
    });
    play('kanan', LEFT);
    play('next', RIGHT);
    execute(createActivateAbilityCommand(P1, 'you', YOU));
    execute(
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        undefined,
        undefined,
        ['discard', 'private-hand']
      )
    );
    confirm('kanan');
    execute(
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        undefined,
        'target-first'
      )
    );
    expect(
      session.state!.actionHistory.filter(
        (a) => a.type === 'RESOLVE_ABILITY' && a.payload.abilityId === ENTER
      )
    ).toMatchObject([{ payload: { amount: 2 } }, { payload: { amount: 0 } }]);
    expect(getHandMemberEffectivePlayCost(session.state!, P1, 'later')).toBe(4);
    confirm('old');
    confirm('you');
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.delegatedAbilitySequence ?? null).toBeNull();
  });

  it.each([GREEN, BLUE])(
    '弃手后必选同色 %s，两个其他成员各得一心并实际通过 LIVE，回合结束清理加成和未用减费',
    (color) => {
      const { session, execute, confirm } = startLive({ color });
      expect(session.getPlayerViewState(P1)!.activeEffect?.selectableObjectIds).toContain(
        createPublicObjectId('discard')
      );
      expect(JSON.stringify(session.getPlayerViewState(P2)!.activeEffect)).not.toMatch(
        /private-hand|private-print|obj_discard/
      );
      const before = session.getCurrentPublicEventSeq();
      const effectId = session.state!.activeEffect!.id;
      expect(
        session.executeCommand(createConfirmEffectStepCommand(P2, effectId, 'discard')).success
      ).toBe(false);
      expect(
        session.executeCommand(createConfirmEffectStepCommand(P1, effectId, 'other-hand')).success
      ).toBe(false);
      expect(paidDiscards(session.state!)).toHaveLength(0);
      confirm('discard');
      expect(session.state!.players[0].waitingRoom.cardIds).toContain('discard');
      expect(session.state!.players[0].hand.cardIds).not.toContain('discard');
      expect(session.state!.eventLog.map(({ event }) => event)).toContainEqual(
        expect.objectContaining({
          eventType: TriggerCondition.ON_ENTER_WAITING_ROOM,
          fromZone: ZoneType.HAND,
          toZone: ZoneType.WAITING_ROOM,
          controllerId: P1,
          cardInstanceIds: ['discard'],
        })
      );
      expect(paidDiscards(session.state!)).toMatchObject([
        { playerId: P1, payload: { sourceCardId: 'kanan', discardedHandCardIds: ['discard'] } },
      ]);
      expect(session.state!.activeEffect).toMatchObject({
        canSkipSelection: false,
        effectChoice: {
          publicConfirmation: true,
          minSelections: 1,
          maxSelections: 1,
          options: [{ id: GREEN }, { id: BLUE }],
        },
      });
      expect(session.state!.activeEffect!.selectableCardIds).toBeUndefined();
      for (const invalid of [[], [GREEN, BLUE], [HeartColor.YELLOW]]) {
        expect(
          session.executeCommand(
            createConfirmEffectChoiceCommand(P1, effectId, { selectedEffectOptionIds: invalid })
          ).success
        ).toBe(false);
      }
      expect(grants(session.state!)).toEqual([]);
      expect(choose(session, color).success).toBe(true);
      const state = session.state!;
      expect(state.activeEffect).toBeNull();
      expect(state.pendingAbilities).toEqual([]);
      expect(grants(state)).toEqual(
        ['ally', 'partner'].map((targetMemberCardId) => ({
          kind: 'HEART',
          target: 'TARGET_MEMBER',
          sourceCardId: 'kanan',
          targetMemberCardId,
          abilityId: START,
          playerId: P1,
          hearts: [{ color, count: 1 }],
        }))
      );
      for (const id of ['ally', 'partner']) {
        expect(getMemberEffectiveHeartIcons(state, P1, id)).toEqual([{ color, count: 1 }]);
      }
      expect(getMemberEffectiveHeartIcons(state, P1, 'kanan')).toEqual(
        getDecember13MemberData(BASE).hearts
      );
      const events = session.getPublicEventsSince(before);
      expect(JSON.stringify(events)).not.toMatch(/private-print|private-hand|deck-/);
      expect(
        events.filter((e) => e.type === 'CardMovedPublic' && e.from?.zone === ZoneType.HAND)
      ).toMatchObject([
        {
          actorSeat: 'FIRST',
          to: { zone: ZoneType.WAITING_ROOM },
          card: { publicObjectId: createPublicObjectId('discard') },
        },
      ]);
      expect(getHandMemberEffectivePlayCost(state, P1, 'private-hand')).toBe(7);
      execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
      execute(createSubmitJudgmentCommand(P1, new Map()));
      execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
      expect(session.state!.liveResolution.liveResults.get('song')).toBe(true);
      execute(createConfirmStepCommand(P1, SubPhase.RESULT_FIRST_SUCCESS_EFFECTS));
      execute(createSubmitScoreCommand(P1));
      execute(createSubmitScoreCommand(P2));
      execute(createConfirmStepCommand(P1, SubPhase.RESULT_ANIMATION));
      execute(createSelectSuccessLiveCommand(P1, 'song'));
      execute(createConfirmStepCommand(P1, SubPhase.RESULT_SETTLEMENT));
      expect(session.state!.turnCount).toBe(3);
      expect(grants(session.state!)).toEqual([]);
      expect(getMemberEffectiveHeartIcons(session.state!, P1, 'ally')).toEqual([]);
      expect(getHandMemberEffectivePlayCost(session.state!, P1, 'private-hand')).toBe(9);
      execute(createEndPhaseCommand(P1));
      execute(createEndPhaseCommand(P2));
      execute(createSetLiveCardCommand(P1, 'second-song', true));
      execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
      execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
      confirm('private-hand');
      expect(paidDiscards(session.state!)).toHaveLength(2);
      expect(session.state!.activeEffect).toBeNull();
      expect(grants(session.state!)).toEqual([]);
      expect(
        events.filter((e) => e.type === 'EffectFeedback' && e.mode === 'APPLIED')
      ).toMatchObject([
        {
          actorSeat: 'FIRST',
          sourceObjectId: createPublicObjectId('kanan'),
          targets: ['ally', 'partner'].map((id) => ({
            objectId: createPublicObjectId(id),
            changes: [{ kind: 'HEART', color, delta: 1 }],
          })),
        },
      ]);
    }
  );

  it('不发动时不弃手，完全相同的 LIVE 因少两颗绿心而失败', () => {
    const { session, execute, confirm } = startLive();
    confirm();
    expect(session.state!.players[0].hand.cardIds).toContain('discard');
    expect(paidDiscards(session.state!)).toEqual([]);
    expect(grants(session.state!)).toEqual([]);
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    execute(createSubmitJudgmentCommand(P1, new Map()));
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
    expect(session.state!.liveResolution.liveResults.get('song')).toBe(false);
  });

  it('没有手牌则无法支付费用，结算后不残留选择或待机', () => {
    const { session } = setup({ hand: [], stage: [kanan, ally] });
    const state = resolvePendingCardEffects(
      enqueueTriggeredCardEffects(session.state!, [TriggerCondition.ON_LIVE_START])
    ).gameState;
    expect(
      state.actionHistory.find((a) => a.type === 'RESOLVE_ABILITY' && a.payload.abilityId === START)
        ?.payload.step
    ).toBe('NO_HAND');
    expect(state.activeEffect).toBeNull();
    expect(state.pendingAbilities).toEqual([]);
    expect(paidDiscards(state)).toEqual([]);
    expect(grants(state)).toEqual([]);
  });

  it('弃手候选已离手时，旧选择不能支付或进入选色', () => {
    const { session, confirm } = startLive();
    const stale = updatePlayer(session.state!, P1, (p) => ({
      ...p,
      hand: { ...p.hand, cardIds: p.hand.cardIds.filter((id) => id !== 'discard') },
      mainDeck: { ...p.mainDeck, cardIds: [...p.mainDeck.cardIds, 'discard'] },
    }));
    setState(session, stale);
    const before = session.getCurrentPublicEventSeq();
    const command = createConfirmEffectStepCommand(P1, stale.activeEffect!.id, 'discard');
    expect(session.executeCommand(command).success).toBe(false);
    expect(session.getPublicEventsSince(before)).toEqual([]);
    expect(session.state!.activeEffect).toEqual(stale.activeEffect);
    expect(paidDiscards(session.state!)).toEqual([]);
    confirm();
    expect(session.state!.activeEffect).toBeNull();
  });

  it.each([false, true])('先支付费用，再检查触发时的来源本回合是否登场，离场重登 %s', (reenter) => {
    const { session, confirm } = startLive({ entered: false });
    if (reenter) setState(session, leaveSource(session.state!, true));
    confirm('discard');
    expect(session.state!.players[0].waitingRoom.cardIds).toContain('discard');
    expect(paidDiscards(session.state!)).toHaveLength(1);
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.pendingAbilities).toEqual([]);
    expect(grants(session.state!)).toEqual([]);
    expect(
      session.state!.actionHistory.filter((a) => a.payload.abilityId === START).at(-1)?.payload.step
    ).toBe('DISCARD_SOURCE_NOT_ENTERED_THIS_TURN');
  });

  it.each([false, true])(
    '本回合登场的果南触发后离场，保留原登场事实，仅排除旧对象，重登 %s',
    (reenter) => {
      const { session, confirm } = startLive();
      setState(session, leaveSource(session.state!, reenter));
      confirm('discard');
      expect(paidDiscards(session.state!)).toHaveLength(1);
      expect(choose(session, BLUE).success).toBe(true);
      const targets = grants(session.state!).map((modifier) =>
        'targetMemberCardId' in modifier ? modifier.targetMemberCardId : undefined
      );
      expect(targets).toEqual(reenter ? ['kanan', 'ally', 'partner'] : ['ally', 'partner']);
    }
  );

  it('没有其他舞台成员也须完成选色，不给自己、下方成员或对方加心，不退费用', () => {
    const { session, confirm } = startLive({ allies: [] });
    setState(
      session,
      updatePlayer(session.state!, P1, (p) => ({
        ...p,
        memberSlots: addMemberBelowMember(p.memberSlots, LEFT, 'old'),
        waitingRoom: {
          ...p.waitingRoom,
          cardIds: p.waitingRoom.cardIds.filter((id) => id !== 'old'),
        },
      }))
    );
    confirm('discard');
    expect(choose(session, BLUE).success).toBe(true);
    expect(session.state!.activeEffect).toBeNull();
    expect(grants(session.state!)).toEqual([]);
    expect(paidDiscards(session.state!)).toHaveLength(1);
    expect(
      session.state!.actionHistory.filter((a) => a.payload.abilityId === START).at(-1)?.payload
    ).toMatchObject({
      step: 'CHOOSE_HEART_NO_TARGET_AFTER_COST',
      targetMemberCardIds: [],
      heartBonus: [],
      selectedHeartColor: BLUE,
    });
    expect(
      session
        .getPublicEventsSince(0)
        .filter((e) => e.type === 'EffectFeedback' && e.mode === 'APPLIED')
    ).toEqual([]);
  });

  it('加心结算后来源离场不撤销，受益成员离场重登只清除该对象的加成', () => {
    const { session, confirm } = startLive();
    confirm('discard');
    expect(choose(session, GREEN).success).toBe(true);
    const sourceLeft = leaveSource(session.state!, false);
    expect(grants(sourceLeft)).toHaveLength(2);
    const allyLeft = returnStageMemberToHandAndEnqueueTriggers(
      sourceLeft,
      P1,
      'ally',
      enqueueTriggeredCardEffects
    )!;
    const returned = playMemberFromZoneToEmptySlot(allyLeft.gameState, P1, {
      cardId: 'ally',
      toSlot: CENTER,
      sourceZone: ZoneType.HAND,
    })!;
    expect(grants(returned.gameState)).toMatchObject([{ targetMemberCardId: 'partner' }]);
    expect(getMemberEffectiveHeartIcons(returned.gameState, P1, 'ally')).toEqual([]);
    expect(getMemberEffectiveHeartIcons(returned.gameState, P1, 'partner')).toEqual([
      { color: GREEN, count: 1 },
    ]);
  });

  it('弃手产生的新待机只在果南完成选色和发放后处理', () => {
    const watcher = member('PL!HS-pb1-003-R', 'watcher', P1, { cost: 15, groupNames: ['蓮ノ空'] });
    const { session, confirm } = startLive({ allies: [watcher] });
    confirm('discard');
    expect(session.state!.activeEffect?.abilityId).toBe(START);
    expect(session.state!.pendingAbilities.filter((p) => p.abilityId === WATCHER)).toHaveLength(1);
    expect(grants(session.state!)).toEqual([]);
    expect(choose(session, GREEN).success).toBe(true);
    expect(grants(session.state!)).toHaveLength(1);
    const resolved = session.state!.actionHistory.filter((a) => a.type === 'RESOLVE_ABILITY');
    const completed = resolved.findIndex(
      (a) => a.payload.step === 'CHOOSE_HEART_APPLY_OTHER_STAGE_MEMBERS'
    );
    expect(completed).toBeGreaterThanOrEqual(0);
    expect(resolved.findIndex((a) => a.payload.abilityId === WATCHER)).toBeGreaterThan(completed);
    expect(session.state!.pendingAbilities).toEqual([]);
  });
});
