import { describe, expect, it } from 'vitest';
import { enqueueTriggeredCardEffects } from '../../src/application/card-effect-runner';
import {
  PR_LIVE_START_MILL_BOTTOM_LIVE_REPLACE_SELF_ABILITY_ID as ABILITY,
  HS_BP8_014_ON_ENTER_OTHER_HASUNOSORA_DRAW_ONE_ABILITY_ID as HIME_ENTER,
  HS_BP8_014_LEAVE_STAGE_DISCARD_TWO_ABILITY_ID as HIME_LEAVE,
  HS_PB1_009_ON_HASUNOSORA_ENTER_GAIN_BLADE_ABILITY_ID as KAHO_AUTO,
  N_BP7_011_AUTO_DECK_TO_WAITING_DISCARD_ONE_RECOVER_SELF_ABILITY_ID as MIA,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { getStageMemberLifecycleId } from '../../src/application/card-effects/runtime/ability-source-lifecycle';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import {
  enqueueCardEffectPlacementTriggersWithStageSnapshot,
  playMemberFromZoneToStageSlotWithReplacement,
} from '../../src/application/card-effects/runtime/play-member-to-stage';
import { PUBLIC_REVEAL_DWELL_STEP_ID } from '../../src/application/card-effects/runtime/public-reveal-dwell';
import { returnStageMemberToHandAndEnqueueTriggers } from '../../src/application/card-effects/runtime/return-stage-member-to-hand';
import { selectCurrentLiveRevealedCheerCardIds } from '../../src/application/effects/cheer-selection';
import {
  getHandMemberEffectiveCost,
  getHandMemberEffectivePlayCost,
} from '../../src/application/effects/play-member-cost';
import {
  createConfirmEffectStepCommand,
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
import { updatePlayer } from '../../src/domain/entities/game';
import {
  addEnergyBelowMember,
  addMemberBelowMember,
  addCardToZone,
  removeCardFromZone,
} from '../../src/domain/entities/zone';
import { createPublicObjectId } from '../../src/online/projector';
import {
  CardType,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { getPrCardDefinition } from '../fixtures/pr-dec12';
import {
  advanceReveal,
  confirm,
  gameWith,
  hand,
  live,
  member,
  P1,
  P2,
  sessionFor,
  setState,
  stage,
} from '../helpers/modifier-workflow-fixtures';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const prints = ['PL!HS-PR-049-PR', 'PL!S-PR-052-PR'] as const;
const { LEFT, CENTER, RIGHT } = SlotPosition;
const cheap = member('private-four', 'candidate', P1, { cost: 4, blade: 5 });
const expensive = member('private-five', 'expensive', P1, { cost: 5 });
const hime = (id: string) => member('PL!HS-bp8-014-N', id, P1, { cost: 2, groupNames: ['蓮ノ空'] });
const kaho = member('PL!HS-pb1-009-P+', 'kaho', P1, { cost: 15, blade: 4, groupNames: ['蓮ノ空'] });
const source = (code: string, id = 'source') =>
  createCardInstance(getPrCardDefinition(code), P1, id);

function setup(
  options: {
    code?: string;
    otherMembers?: readonly CardInstance[];
    handCards?: readonly CardInstance[];
    bottom?: CardInstance | null;
    short?: boolean;
    below?: boolean;
    newMembers?: readonly string[];
  } = {}
) {
  const performer = source(options.code ?? prints[0]);
  const song = live('song', 'song', {
    requirements: createHeartRequirement({ [HeartColor.RED]: 1 }),
  });
  const bottom = options.bottom === undefined ? live('bottom') : options.bottom;
  const deck = [
    member('draw'),
    ...(options.short ? [] : Array.from({ length: 9 }, (_, i) => member('cheer-' + i))),
    ...(bottom ? [bottom] : []),
  ];
  const stageCards = [performer, ...(options.otherMembers ?? [])];
  const handCards = [song, ...(options.handCards ?? [cheap, expensive, live('private-live')])];
  const below = options.below
    ? [
        member('below-member'),
        createCardInstance(
          { cardType: CardType.ENERGY, name: '能量', cardCode: 'energy' },
          P1,
          'below-energy'
        ),
      ]
    : [];
  const game = stage(
    hand(gameWith([...deck, ...stageCards, ...handCards, ...below]), handCards),
    stageCards
  );
  const session = sessionFor({
    ...updatePlayer(game, P1, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
      memberSlots: options.below
        ? addEnergyBelowMember(
            addMemberBelowMember(p.memberSlots, LEFT, 'below-member'),
            LEFT,
            'below-energy'
          )
        : p.memberSlots,
      movedToStageThisTurn: ['source', ...(options.newMembers ?? [])],
    })),
    isStarted: true,
    turnCount: 2,
    currentPhase: GamePhase.LIVE_SET_PHASE,
    currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
  });
  function execute(command: GameCommand) {
    const result = session.executeCommand(command);
    expect(result.success, result.error).toBe(true);
    return session.state!;
  }
  expect(session.manualOperationMode).toBe('RULES');
  execute(createSetLiveCardCommand(P1, song.instanceId, true));
  execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  const choose = (id?: string | null, slot?: SlotPosition, playerId = P1, ordered?: boolean) =>
    createConfirmEffectStepCommand(playerId, session.state!.activeEffect!.id, id, slot, ordered);
  const advance = () => {
    expect(session.state!.activeEffect?.stepId).toBe(PUBLIC_REVEAL_DWELL_STEP_ID);
    const result = advanceReveal(session);
    expect(result.success, result.error).toBe(true);
    return session.state!;
  };
  const events = () => session.state!.eventLog.map(({ event }) => event);
  const triggers = (id: string) =>
    session.state!.actionHistory.filter(
      (a) => a.type === 'TRIGGER_ABILITY' && a.payload.abilityId === id
    );
  return { session, choose, execute, advance, events, triggers };
}

describe('费用4「徒町小铃」与「黑泽黛雅」LIVE开始时送底、置底与待机登场', () => {
  it.each(prints)('%s 真实支付登场，命中后先公开再置底，私密选手牌，待机成员不参与声援', (code) => {
    const data = getPrCardDefinition(code);
    expectMemberPlayAtPrintedCost(data);
    expect(getCardAbilityDefinitionsForCardCode(code)).toEqual([
      expect.objectContaining({ abilityId: ABILITY, implemented: true, effectText: data.cardText }),
    ]);
    const { session, choose, execute, advance, events } = setup({
      code,
      otherMembers: [member('other')],
      below: true,
    });
    expect(session.state!.activeEffect).toMatchObject({
      abilityId: ABILITY,
      effectText: data.cardText,
    });
    expect(session.state!.players[0].memberSlots.slots[LEFT]).toBe('source');
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['bottom']);
    for (const playerId of [P1, P2]) {
      const view = session.getPlayerViewState(playerId)!;
      expect(view.activeEffect?.revealedObjectIds).toEqual([createPublicObjectId('bottom')]);
      expect(view.objects[createPublicObjectId('bottom')]?.surface).toBe('FRONT');
    }
    expect(confirm(session, P1).success).toBe(false);
    const moved = advance();
    expect(moved.players[0].mainDeck.cardIds.at(-1)).toBe('source');
    expect(moved.players[0].memberSlots.slots[LEFT]).toBeNull();
    expect(moved.players[0].movedToStageThisTurn).not.toContain('source');
    expect(moved.players[0].waitingRoom.cardIds).toEqual(['bottom', 'below-member']);
    expect(moved.players[0].energyDeck.cardIds).toEqual(['below-energy']);
    expect(moved.activeEffect).toMatchObject({
      selectableCardIds: ['candidate'],
      canSkipSelection: true,
      skipSelectionLabel: '不登场',
    });
    expect(session.getPlayerViewState(P1)!.activeEffect?.selectableObjectIds).toHaveLength(1);
    const opponent = session.getPlayerViewState(P2)!;
    expect(opponent.activeEffect?.selectableObjectIds).toBeUndefined();
    expect(JSON.stringify(opponent)).not.toContain('private-four');
    expect(opponent.objects[createPublicObjectId('source')]?.surface).not.toBe('FRONT');
    for (const command of [
      choose('private-live'),
      choose('expensive'),
      choose('candidate', undefined, P2),
      choose('candidate', RIGHT),
    ]) {
      expect(session.executeCommand(command).success).toBe(false);
    }
    const selected = execute(choose('candidate'));
    expect(selected.activeEffect?.selectableSlots).toEqual([LEFT, CENTER, RIGHT]);
    expect(JSON.stringify(session.getPlayerViewState(P2))).not.toContain('private-four');
    expect(session.executeCommand(choose(null)).success).toBe(false);
    const done = execute(choose(undefined, LEFT));
    expect(done.activeEffect).toBeNull();
    expect(done.players[0].hand.cardIds).toEqual(['expensive', 'private-live', 'draw']);
    expect(done.players[0].memberSlots.slots[LEFT]).toBe('candidate');
    expect(done.players[0].memberSlots.cardStates.get('candidate')?.orientation).toBe(
      OrientationState.WAITING
    );
    expect(done.players[0].memberSlots.energyBelow[LEFT]).toEqual([]);
    expect(done.players[0].memberSlots.memberBelow[LEFT]).toEqual([]);
    expect(done.players[0].movedToStageThisTurn).toEqual(['candidate']);
    expect(
      events().filter((e) => e.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM)
    ).toMatchObject([
      {
        fromZone: ZoneType.MAIN_DECK,
        cardInstanceIds: ['bottom'],
        cause: { abilityId: ABILITY, sourceCardId: 'source' },
      },
      { fromZone: ZoneType.MEMBER_SLOT, cardInstanceIds: ['below-member'] },
    ]);
    expect(events().filter((e) => e.eventType === TriggerCondition.ON_LEAVE_STAGE)).toMatchObject([
      {
        fromSlot: LEFT,
        cardInstanceId: 'source',
        toZone: ZoneType.MAIN_DECK,
        memberLastKnownInformation: { effectiveCost: 4, effectiveBlade: 2 },
      },
    ]);
    expect(events().filter((e) => e.eventType === TriggerCondition.ON_ENTER_STAGE)).toMatchObject([
      { fromZone: ZoneType.HAND, cardInstanceId: 'candidate', toSlot: LEFT },
    ]);
    expect(
      events().some(
        (e) =>
          e.eventType === TriggerCondition.ON_MEMBER_STATE_CHANGED ||
          e.eventType === TriggerCondition.ON_ENERGY_MOVED_TO_DECK ||
          e.eventType === TriggerCondition.ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK ||
          (e.eventType === TriggerCondition.ON_ENTER_HAND && e.fromZone === ZoneType.MEMBER_SLOT)
      )
    ).toBe(false);
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    expect(selectCurrentLiveRevealedCheerCardIds(session.state!, P1)).toEqual(['cheer-0']);
    execute(createSubmitJudgmentCommand(P1, new Map()));
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
    expect(session.state!.liveResolution.liveResults.get('song')).toBe(true);
  });

  it('未命中不置底，送休产生的能力在公开结束后续行', () => {
    const { session, advance, execute, choose } = setup({
      bottom: member('PL!N-bp7-011-P', 'mia'),
    });
    expect(session.state!.pendingAbilities.map((p) => p.abilityId)).toEqual([MIA]);
    const state = advance();
    expect(state.activeEffect?.abilityId).toBe(MIA);
    expect(state.players[0].memberSlots.slots[LEFT]).toBe('source');
    expect(state.players[0].waitingRoom.cardIds).toEqual(['mia']);
    expect(execute(choose(null)).activeEffect).toBeNull();
  });

  it.each([true, false])('末张送休后刷新，不展示已洗回的卡，命中=%s', (hit) => {
    const { session, execute, choose } = setup({
      short: true,
      bottom: hit ? live('bottom') : member('bottom'),
    });
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual([]);
    expect(session.state!.players[0].mainDeck.cardIds).toEqual(
      hit ? ['bottom', 'source'] : ['bottom']
    );
    for (const playerId of [P1, P2]) {
      const view = session.getPlayerViewState(playerId)!;
      expect(view.activeEffect?.revealedObjectIds).toBeUndefined();
      expect(view.objects[createPublicObjectId('bottom')]?.surface).not.toBe('FRONT');
    }
    if (hit) {
      expect(session.state!.activeEffect?.selectableCardIds).toEqual(['candidate']);
      expect(execute(choose(null)).players[0].memberSlots.slots[LEFT]).toBeNull();
    }
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.pendingAbilities).toEqual([]);
  });

  it('没有可送底牌时不虚构事件或公开窗口', () => {
    const { session, events } = setup({ short: true, bottom: null });
    expect(session.state!.players[0].mainDeck.cardIds).toEqual([]);
    expect(session.state!.players[0].memberSlots.slots[LEFT]).toBe('source');
    expect(events().some((e) => e.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM)).toBe(
      false
    );
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.pendingAbilities).toEqual([]);
  });

  it('无合法手牌仍保留相同私密窗口，放弃登场不撤回置底', () => {
    const withMatch = setup({ handCards: [cheap] });
    const withoutMatch = setup({ handCards: [expensive] });
    withMatch.advance();
    expect(withoutMatch.advance().activeEffect?.selectableCardIds).toEqual([]);
    const opponent = ({ session }: ReturnType<typeof setup>) => ({
      ...session.getPlayerViewState(P2)!.activeEffect,
      id: undefined,
    });
    expect(opponent(withMatch)).toEqual(opponent(withoutMatch));
    for (const { execute, choose } of [withMatch, withoutMatch]) {
      const done = execute(choose(null));
      expect(done.players[0].mainDeck.cardIds.at(-1)).toBe('source');
      expect(done.players[0].memberSlots.slots[LEFT]).toBeNull();
      expect(done.activeEffect).toBeNull();
    }
  });

  it.each([true, false])(
    '展示期间原成员离场，重登=%s，不能将新对象放到底或获得登场机会',
    (reenter) => {
      const { session, advance } = setup();
      const left = sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
        session.state!,
        P1,
        'source',
        enqueueTriggeredCardEffects
      )!;
      const state = reenter
        ? playMemberFromZoneToStageSlotWithReplacement(left.gameState, P1, {
            sourceZone: ZoneType.WAITING_ROOM,
            cardId: 'source',
            toSlot: CENTER,
          })!.gameState
        : left.gameState;
      setState(session, state);
      const done = advance();
      expect(done.activeEffect).toBeNull();
      expect(done.players[0].memberSlots.slots[CENTER]).toBe(reenter ? 'source' : null);
      expect(done.players[0].mainDeck.cardIds).not.toContain('source');
      expect(done.players[0].hand.cardIds).toContain('candidate');
    }
  );

  it('选序前原成员已重登，按触发时身份结算送底，但不将新对象置底', () => {
    const { session, advance, execute, choose } = setup({
      otherMembers: [source(prints[1], 'second')],
    });
    const moved = sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
      session.state!,
      P1,
      'source',
      enqueueTriggeredCardEffects
    )!;
    const replayed = playMemberFromZoneToStageSlotWithReplacement(moved.gameState, P1, {
      cardId: 'source',
      sourceZone: ZoneType.WAITING_ROOM,
      toSlot: LEFT,
    })!;
    setState(session, replayed.gameState);
    expect(execute(choose('source')).activeEffect?.revealedCardIds).toEqual(['bottom']);
    const next = advance();
    expect(next.players[0].memberSlots.slots[LEFT]).toBe('source');
    expect(next.players[0].mainDeck.cardIds).not.toContain('source');
    expect(next.activeEffect?.sourceCardId).toBe('second');
    expect(advance().activeEffect).toBeNull();
  });

  it('同一张卡回手后再次正常登场，不继承前次登场的限制', () => {
    const { advance, execute, choose, triggers } = setup({
      otherMembers: [member('peer', 'peer', P1, { groupNames: ['蓮ノ空'] })],
      handCards: [hime('hime')],
    });
    advance();
    execute(choose('hime'));
    const first = execute(choose(undefined, LEFT));
    expect(triggers(HIME_ENTER)).toHaveLength(0);
    const moved = returnStageMemberToHandAndEnqueueTriggers(
      first,
      P1,
      'hime',
      enqueueTriggeredCardEffects
    )!;
    const played = playMemberFromZoneToStageSlotWithReplacement(moved.gameState, P1, {
      cardId: 'hime',
      sourceZone: ZoneType.HAND,
      toSlot: LEFT,
    })!;
    const next = enqueueCardEffectPlacementTriggersWithStageSnapshot(
      moved.gameState,
      played.gameState,
      played,
      enqueueTriggeredCardEffects
    );
    expect(next.pendingAbilities).toMatchObject([
      {
        abilityId: HIME_ENTER,
        sourceCardId: 'hime',
        eventIds: [played.enterStageEvent.eventId],
      },
    ]);
  });

  it('按手牌当前费用而非登场支付费用筛选，选槽时费用变动须重新选择', () => {
    const trio = member('LL-bp2-001-R+', 'trio', P1, { cost: 20, blade: 6 });
    const { session, advance, execute, choose } = setup({
      otherMembers: [member('PL!S-bp5-001-AR', 'chika', P1, { cost: 10, blade: 3 })],
      handCards: [trio, expensive, ...Array.from({ length: 14 }, (_, i) => member('extra-' + i))],
    });
    const moved = advance();
    expect(getHandMemberEffectiveCost(moved, P1, 'trio')).toBe(4);
    expect(getHandMemberEffectivePlayCost(moved, P1, 'expensive')).toBe(4);
    expect(moved.activeEffect?.selectableCardIds).toEqual(['trio']);
    execute(choose('trio'));
    setState(
      session,
      updatePlayer(session.state!, P1, (p) => ({
        ...p,
        hand: removeCardFromZone(p.hand, 'draw'),
        waitingRoom: addCardToZone(p.waitingRoom, 'draw'),
      }))
    );
    const repick = execute(choose(undefined, RIGHT));
    expect(getHandMemberEffectiveCost(repick, P1, 'trio')).toBe(5);
    expect(repick.activeEffect?.selectableCardIds).toEqual([]);
    expect(repick.players[0].hand.cardIds).toContain('trio');
    expect(execute(choose(null)).activeEffect).toBeNull();
  });

  it('本回合刚登场成员的区域不可选，选槽期间槽位或手牌失效时重选，不重复置底', () => {
    const { session, advance, execute, choose, events } = setup({
      otherMembers: [member('old'), member('new')],
      newMembers: ['new'],
    });
    advance();
    expect(execute(choose('candidate')).activeEffect?.selectableSlots).toEqual([LEFT, CENTER]);
    expect(session.executeCommand(choose(undefined, RIGHT)).success).toBe(false);
    setState(
      session,
      updatePlayer(session.state!, P1, (p) => ({
        ...p,
        movedToStageThisTurn: [...p.movedToStageThisTurn, 'old'],
      }))
    );
    expect(execute(choose(undefined, CENTER)).activeEffect?.selectableSlots).toEqual([LEFT]);
    setState(
      session,
      updatePlayer(session.state!, P1, (p) => ({
        ...p,
        hand: removeCardFromZone(p.hand, 'candidate'),
        waitingRoom: addCardToZone(p.waitingRoom, 'candidate'),
      }))
    );
    const repick = execute(choose(undefined, LEFT));
    expect(repick.activeEffect?.selectableCardIds).toEqual([]);
    expect(repick.activeEffect?.selectableSlots).toBeUndefined();
    expect(repick.players[0].memberSlots.slots).toEqual({
      LEFT: null,
      CENTER: 'old',
      RIGHT: 'new',
    });
    expect(execute(choose(null)).activeEffect).toBeNull();
    expect(events().filter((e) => e.eventType === TriggerCondition.ON_LEAVE_STAGE)).toHaveLength(1);
    expect(events().filter((e) => e.eventType === TriggerCondition.ON_ENTER_STAGE)).toHaveLength(0);
  });

  it('覆盖其他老成员按重复成员规则处理，新成员先登场，旧成员离场诱发随后结算', () => {
    const { session, choose, execute, advance, events, triggers } = setup({
      otherMembers: [hime('old-hime')],
      handCards: [hime('new-hime'), expensive],
    });
    advance();
    execute(choose('new-hime'));
    const done = execute(choose(undefined, CENTER));
    expect(done.players[0].memberSlots.slots[CENTER]).toBe('new-hime');
    expect(done.players[0].memberSlots.cardStates.get('new-hime')?.orientation).toBe(
      OrientationState.WAITING
    );
    expect(done.players[0].waitingRoom.cardIds).toEqual(['bottom', 'old-hime']);
    expect(triggers(HIME_ENTER)).toHaveLength(0);
    expect(triggers(HIME_LEAVE)).toHaveLength(1);
    expect(
      events()
        .map((e) => e.eventType)
        .slice(-3)
    ).toEqual([
      TriggerCondition.ON_ENTER_STAGE,
      TriggerCondition.ON_LEAVE_STAGE,
      TriggerCondition.ON_ENTER_WAITING_ROOM,
    ]);
    expect(events().some((e) => e.eventType === TriggerCondition.ON_RELAY)).toBe(false);
    expect(
      done.actionHistory.some(
        (a) => a.type === 'RULE_ACTION' && a.payload.type === 'DUPLICATE_MEMBER'
      )
    ).toBe(true);
    expect(done.activeEffect?.abilityId).toBe(HIME_LEAVE);
    expect(confirm(session, P1, ['expensive', 'draw']).success).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
  });

  it.each([
    { slot: LEFT, reenter: false },
    { slot: CENTER, reenter: false },
    { slot: CENTER, reenter: true },
  ])(
    '登场至$slot时仅排除本次【登场】，花帆AUTO打断原顺序发动，重登=$reenter',
    ({ slot, reenter }) => {
      const { session, choose, execute, advance, triggers } = setup({
        otherMembers: [kaho, source(prints[1], 'second')],
        handCards: [hime('new-hime')],
      });
      expect(session.state!.activeEffect?.canResolveInOrder).toBe(true);
      execute(choose(undefined, undefined, P1, true));
      expect(session.state!.activeEffect?.sourceCardId).toBe('source');
      advance();
      execute(choose('new-hime'));
      const state = execute(choose(undefined, slot));
      expect(triggers(HIME_ENTER)).toHaveLength(0);
      expect(triggers(KAHO_AUTO)).toHaveLength(1);
      expect(state.players[0].hand.cardIds).toEqual(['draw']);
      expect(state.pendingAbilities.map((p) => p.abilityId)).toContain(KAHO_AUTO);
      expect(state.pendingAbilities.map((p) => p.sourceCardId)).toContain('second');
      expect(state.activeEffect?.canResolveInOrder).toBe(true);
      const oldLifecycle = getStageMemberLifecycleId(state, 'kaho');
      if (reenter) {
        const replayed = playMemberFromZoneToStageSlotWithReplacement(state, P1, {
          cardId: 'kaho',
          sourceZone: ZoneType.WAITING_ROOM,
          toSlot: LEFT,
        })!;
        setState(session, replayed.gameState);
        expect(getStageMemberLifecycleId(session.state!, 'kaho')).not.toBe(oldLifecycle);
      }
      execute(choose(undefined, undefined, P1, true));
      expect(session.state!.activeEffect?.sourceCardId).toBe('second');
      expect(session.state!.activeEffect?.revealedCardIds).toEqual(['source']);
      const done = advance();
      expect(done.activeEffect).toBeNull();
      expect(done.pendingAbilities).toEqual([]);
      expect(done.players[0].memberSlots.slots[RIGHT]).toBe('second');
      expect(done.players[0].waitingRoom.cardIds).toContain('source');
      expect(
        done.actionHistory.filter(
          (a) =>
            a.type === 'RESOLVE_ABILITY' &&
            a.payload.step === 'ABILITY_USE' &&
            a.payload.abilityId === KAHO_AUTO
        )
      ).toMatchObject([{ payload: { sourceLifecycleId: oldLifecycle } }]);
      expect(done.liveResolution.liveModifiers.some((m) => m.abilityId === KAHO_AUTO)).toBe(
        slot === LEFT
      );
    }
  );
});
