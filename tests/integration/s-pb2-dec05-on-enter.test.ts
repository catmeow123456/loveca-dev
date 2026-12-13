import { expectInspectionView } from '../helpers/inspection-view';
import { describe, expect, it } from 'vitest';
import {
  S_PB2_009_ON_ENTER_OPPONENT_DRAW_TWO_ABILITY_ID as RUBY,
  S_PB2_020_ON_ENTER_MILL_FOUR_SHARED_UNIT_CHOOSE_HEART_ABILITY_ID as RIKO,
  S_PB2_031_ON_ENTER_DISCARD_LOOK_TOP_GREEN_LIVE_ABILITY_ID as DIA,
  S_PB2_042_LIVE_START_WAIT_TWO_GUILTY_KISS_GAIN_SCORE_DELEGATE_ON_ENTER_ABILITY_ID as SAILORS,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { PUBLIC_REVEAL_DWELL_STEP_ID } from '../../src/application/card-effects/runtime/public-reveal-dwell';
import { resolvePendingCardEffects } from '../../src/application/card-effect-runner';
import { delegateWaitingRoomMemberOnEnterAbility } from '../../src/application/card-effects/workflows/shared/activate-waiting-room-member-on-enter-ability';
import {
  createAutoAdvancePublicRevealCommand,
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createPlayMemberToSlotCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import {
  createCardInstance,
  createHeartRequirement,
  type CardInstance,
  type MemberCardData,
} from '../../src/domain/entities/card';
import { updatePlayer, type GameState } from '../../src/domain/entities/game';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import { getMemberEffectiveHeartIcons } from '../../src/domain/rules/live-modifiers';
import { createPublicObjectId } from '../../src/online/projector';
import {
  BladeHeartEffect,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { getPb2CardDefinition } from '../fixtures/s-pb2-dec05';
import { getDecember02LiveData } from '../helpers/december-02-draft-effects';
import {
  gameWith,
  hand,
  live,
  liveZone,
  member,
  P1,
  P2,
  stage,
  start,
} from '../helpers/modifier-workflow-fixtures';

const ruby = getPb2CardDefinition('PL!S-pb2-009-PP');
const riko = getPb2CardDefinition('PL!S-pb2-020-N');
const dia = getPb2CardDefinition('PL!S-pb2-031-N');

function ids(cards: readonly CardInstance[]): string[] {
  return cards.map(({ instanceId }) => instanceId);
}

function zones(
  game: GameState,
  ownerId: string,
  deck: readonly CardInstance[],
  waiting: readonly CardInstance[] = []
): GameState {
  return updatePlayer(game, ownerId, (player) => ({
    ...player,
    mainDeck: { ...player.mainDeck, cardIds: ids(deck) },
    waitingRoom: { ...player.waitingRoom, cardIds: ids(waiting) },
  }));
}

function setup(
  data: MemberCardData,
  options: {
    readonly hand?: readonly CardInstance[];
    readonly deck?: readonly CardInstance[];
    readonly waiting?: readonly CardInstance[];
    readonly opponentDeck?: readonly CardInstance[];
    readonly opponentWaiting?: readonly CardInstance[];
    readonly energyCount?: number;
  } = {}
) {
  const {
    hand: otherHand = [],
    deck = [member('deck-filler')],
    waiting = [],
    opponentDeck = [member('opponent-filler', 'opponent-filler', P2)],
    opponentWaiting = [],
    energyCount = data.cost,
  } = options;
  const source = createCardInstance(data, P1, 'source');
  const energy = Array.from({ length: energyCount }, (_, n) =>
    createCardInstance(getPb2CardDefinition('PL!S-pb2-E14-LLE'), P1, `energy-${n}`)
  );
  const game = gameWith([
    source,
    ...otherHand,
    ...deck,
    ...waiting,
    ...opponentDeck,
    ...opponentWaiting,
    ...energy,
  ]);
  const state = updatePlayer(
    zones(
      zones(hand(game, [source, ...otherHand]), P1, deck, waiting),
      P2,
      opponentDeck,
      opponentWaiting
    ),
    P1,
    (player) => ({
      ...player,
      energyZone: energy.reduce(
        (zone, card) => addCardToStatefulZone(zone, card.instanceId),
        player.energyZone
      ),
    })
  );
  let now = 1000;
  const session = createGameSession({ now: () => now });
  session.restoreRuntimeState({
    authorityState: { ...state, isStarted: true, currentPhase: GamePhase.MAIN_PHASE, turnCount: 2 },
    currentPublicSeq: 0,
  });
  expect(session.manualOperationMode).toBe('RULES');
  return {
    session,
    play: () =>
      session.executeCommand(
        createPlayMemberToSlotCommand(P1, source.instanceId, SlotPosition.CENTER)
      ),
    confirm: (cardId?: string, optionId?: string) =>
      session.executeCommand(
        createConfirmEffectStepCommand(
          P1,
          session.state!.activeEffect!.id,
          cardId,
          undefined,
          undefined,
          optionId
        )
      ),
    advance: (earlyBy = 0) => {
      const effect = session.state!.activeEffect!;
      now = effect.publicRevealAutoAdvanceAt! - earlyBy;
      return session.executeCommand(
        createAutoAdvancePublicRevealCommand(
          P2,
          effect.id,
          effect.publicRevealAutoAdvanceAt!,
          effect.publicRevealGeneration!
        )
      );
    },
    expectPaidPlay: () => {
      const player = session.state!.players[0];
      expect(player.memberSlots.slots[SlotPosition.CENTER]).toBe(source.instanceId);
      expect(player.hand.cardIds).not.toContain(source.instanceId);
      expect(
        [...player.energyZone.cardStates.values()].filter(
          ({ orientation }) => orientation === OrientationState.WAITING
        )
      ).toHaveLength(data.cost);
    },
  };
}

function waitingMoves(game: GameState) {
  return game.eventLog.flatMap(({ event }) =>
    event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM && 'fromZone' in event
      ? [
          {
            fromZone: event.fromZone,
            ids:
              'cardInstanceIds' in event && event.cardInstanceIds
                ? [...event.cardInstanceIds]
                : [event.cardInstanceId],
            cause: event.cause,
          },
        ]
      : []
  );
}

function expectDefinition(data: typeof ruby | typeof riko | typeof dia, abilityId: string) {
  const base = data.cardCode.slice(0, data.cardCode.lastIndexOf('-'));
  for (const code of [data.cardCode, `${base}-UNSEEN`]) {
    expect(getCardAbilityDefinitionsForCardCode(code)).toEqual([
      expect.objectContaining({
        abilityId,
        baseCardCodes: [base],
        triggerCondition: TriggerCondition.ON_ENTER_STAGE,
        effectText: data.cardTextCn,
        implemented: true,
        queued: true,
      }),
    ]);
  }
}

describe('PL!S-pb2-009 费用4「黑泽露比」', () => {
  it('实际支付4能量后，只让对方在抽两张之间按规则刷新', () => {
    expectDefinition(ruby, RUBY);
    const first = member('first-draw', 'first-draw', P2);
    const refresh = member('refresh-draw', 'refresh-draw', P2);
    const insufficient = setup(ruby, {
      energyCount: 3,
      opponentDeck: [first],
      opponentWaiting: [refresh],
    });
    expect(insufficient.play().success).toBe(false);
    expect(insufficient.session.state!.players[1].hand.cardIds).toEqual([]);

    const paid = setup(ruby, { opponentDeck: [first], opponentWaiting: [refresh] });
    expect(paid.play().success).toBe(true);
    paid.expectPaidPlay();
    const { players, actionHistory, pendingAbilities, activeEffect } = paid.session.state!;
    expect(players[0].hand.cardIds).toEqual([]);
    expect(players[0].mainDeck.cardIds).toEqual(['deck-filler']);
    expect(players[1].hand.cardIds).toEqual(ids([first, refresh]));
    expect(
      actionHistory.filter(
        ({ type, payload }) => type === 'RULE_ACTION' && payload.type === 'REFRESH'
      )
    ).toEqual([
      expect.objectContaining({ payload: expect.objectContaining({ affectedPlayerId: P2 }) }),
    ]);
    expect(activeEffect).toBeNull();
    expect(pendingAbilities).toEqual([]);
  });

  it('对手抽牌跨刷新时，双方的公开日志和恢复帧都不提供抽到的实例或剩余清单', () => {
    const first = member('first-draw', 'first-draw', P2);
    const waiting = Array.from({ length: 4 }, (_, i) =>
      member(`RECYCLED-PRINT-${i}`, `recycled-id-${i}`, P2)
    );
    const { session, play } = setup(ruby, { opponentDeck: [first], opponentWaiting: waiting });
    expect(play().success).toBe(true);
    const opponent = session.state!.players[1];
    expect(opponent.hand.cardIds).toHaveLength(2);
    expect(opponent.hand.cardIds[0]).toBe(first.instanceId);
    expect(ids(waiting)).toContain(opponent.hand.cardIds[1]);
    expect(opponent.mainDeck.cardIds).toHaveLength(3);
    const events = session.getPublicEventsSince(0);
    expect(events.filter((e) => e.type === 'DeckRefreshed')).toMatchObject([
      { ownerSeat: 'SECOND', movedCount: 4, mainDeckCountAfter: 4 },
    ]);
    expect(
      events.some((e) => e.type === 'CardMovedPublic' && e.from?.zone === ZoneType.WAITING_ROOM)
    ).toBe(false);
    for (const player of [P1, P2]) {
      const frame = session.getPlayerRecoveryFrame(player, 0)!;
      expect(frame.publicEvents).toEqual(events);
      expect(JSON.stringify(frame.publicEvents)).not.toMatch(/RECYCLED-PRINT-|recycled-id-/);
    }
    expect(JSON.stringify(session.getPlayerViewState(P1))).not.toMatch(
      /RECYCLED-PRINT-|recycled-id-/
    );
    const own = session.getPlayerViewState(P2)!;
    expect(own.objects[createPublicObjectId(opponent.hand.cardIds[1]!)]?.surface).toBe('FRONT');
    for (const id of opponent.mainDeck.cardIds)
      expect(own.objects[createPublicObjectId(id)]).toBeUndefined();
  });

  it('可从休息室委托结算，对方仅能抽到一张时收束且不伪造登场', () => {
    const source = createCardInstance(ruby, P1, 'ruby-waiting');
    const available = member('only-draw', 'only-draw', P2);
    const game = zones(zones(gameWith([source, available]), P1, [], [source]), P2, [available]);
    const finished = delegateWaitingRoomMemberOnEnterAbility(
      game,
      {
        controllerId: P1,
        targetCardId: source.instanceId,
        delegatedAbilityId: RUBY,
        parentAbilityId: 'test-parent',
        parentSourceCardId: 'test-source',
        parentEffectId: 'test-pending',
        orderedResolution: false,
      },
      (state, ability) =>
        resolvePendingCardEffects({
          ...state,
          pendingAbilities: [...state.pendingAbilities, ability],
        }).gameState
    );
    expect(finished.players[1].hand.cardIds).toEqual(ids([available]));
    expect(finished.players[0].waitingRoom.cardIds).toEqual(ids([source]));
    expect(finished.pendingAbilities).toEqual([]);
    expect(
      finished.eventLog.some(({ event }) => event.eventType === TriggerCondition.ON_ENTER_STAGE)
    ).toBe(false);
  });
});

describe('PL!S-pb2-020 费用2「樱内梨子」', () => {
  it.each([HeartColor.RED, HeartColor.GREEN, HeartColor.BLUE])(
    '实际移动四张具有共同UNIT的成员／LIVE后，梨子自身获得一枚 %s HEART',
    (color) => {
      expectDefinition(riko, RIKO);
      const milled = [
        member('milled-first', 'milled-first', P1, { unitName: '「AZALEA」／「CYaRon！」' }),
        live('milled-live', 'milled-live', { unitName: 'CYaRon!' }),
        member('milled-third', 'milled-third', P1, { unitName: '「CYaRon！」' }),
        member('milled-fourth', 'milled-fourth', P1, { unitName: 'CYaRon!' }),
      ];
      const test = setup(riko, { deck: [...milled, member('deck-tail')] });
      expect(test.play().success).toBe(true);
      test.expectPaidPlay();
      const showing = test.session.state!;
      expect(showing.activeEffect).toMatchObject({
        abilityId: RIKO,
        effectText: riko.cardTextCn,
        stepId: PUBLIC_REVEAL_DWELL_STEP_ID,
        revealedCardIds: ids(milled),
      });
      expect(showing.players[0].mainDeck.cardIds).toEqual(['deck-tail']);
      expect(showing.players[0].waitingRoom.cardIds).toEqual(ids(milled));
      expect(waitingMoves(showing)).toEqual([
        {
          fromZone: ZoneType.MAIN_DECK,
          ids: ids(milled),
          cause: expect.objectContaining({ kind: 'CARD_EFFECT', abilityId: RIKO }),
        },
      ]);
      expect(showing.liveResolution.liveModifiers).toEqual([]);
      expect(test.advance().success).toBe(true);
      expect(test.confirm(undefined, HeartColor.PURPLE).success).toBe(false);
      expect(test.confirm().success).toBe(false);
      expect(test.confirm(undefined, color).success).toBe(true);
      const finished = test.session.state!;
      expect(finished.activeEffect).toBeNull();
      expect(getMemberEffectiveHeartIcons(finished, P1, 'source')).toEqual([{ color, count: 1 }]);
      expect(waitingMoves(finished)).toHaveLength(1);
    }
  );

  it.each([
    ['同为Aqours但有无UNIT的卡', ['AZALEA', 'AZALEA', 'AZALEA', undefined]],
    [
      '各卡部分相交但没有全员共同UNIT',
      ['AZALEA／CYaRon!', 'AZALEA／Guilty Kiss', 'CYaRon!／Guilty Kiss', 'Guilty Kiss'],
    ],
  ] as const)('%s时实际移动但不获得HEART', (_label, unitNames) => {
    const milled = unitNames.map((unitName, i) =>
      member(`mill-${i}`, `mill-${i}`, P1, { groupNames: ['Aqours'], unitName })
    );
    const test = setup(riko, { deck: [...milled, member('deck-tail')] });
    expect(test.play().success).toBe(true);
    expect(test.advance().success).toBe(true);
    expect(test.session.state!.activeEffect).toBeNull();
    expect(test.session.state!.players[0].waitingRoom.cardIds).toEqual(ids(milled));
    expect(test.session.state!.liveResolution.liveModifiers).toEqual([]);
  });

  it('短库跨刷新聚合实际移动，空库没有移动时不打开选择', () => {
    const cards = ['first', 'second', 'third', 'fourth', 'fifth'].map((id) =>
      member(id, id, P1, { unitName: 'AZALEA' })
    );
    const test = setup(riko, { deck: [cards[0]!], waiting: cards.slice(1) });
    expect(test.play().success).toBe(true);
    const shown = test.session.state!;
    const moves = waitingMoves(shown);
    expect(moves).toHaveLength(1);
    expect(moves[0]!.ids).toHaveLength(4);
    expect(moves[0]!.ids[0]).toBe('first');
    expect(ids(cards)).toEqual(expect.arrayContaining(moves[0]!.ids));
    expect(shown.activeEffect?.revealedCardIds).toEqual(
      [...new Set(moves[0]!.ids)].filter((id) => shown.players[0].waitingRoom.cardIds.includes(id))
    );
    expect(test.session.getPlayerViewState(P2)!.table.zones.FIRST_MAIN_DECK).toMatchObject({
      ordered: false,
      objectIds: undefined,
    });
    const events = test.session.getPublicEventsSince(0);
    expect(events.some((e) => e.type === 'DeckRefreshed')).toBe(true);
    expect(
      events.some((e) => e.type === 'CardMovedPublic' && e.to?.zone === ZoneType.MAIN_DECK)
    ).toBe(false);
    for (const id of shown.players[0].mainDeck.cardIds) {
      expect(JSON.stringify(events)).not.toContain(createPublicObjectId(id));
    }
    for (const id of shown.players[0].waitingRoom.cardIds) {
      expect(test.session.getPlayerViewState(P2)!.objects[createPublicObjectId(id)]?.surface).toBe(
        'FRONT'
      );
    }
    expect(shown.actionHistory).toContainEqual(
      expect.objectContaining({
        type: 'RULE_ACTION',
        payload: expect.objectContaining({ type: 'REFRESH', affectedPlayerId: P1 }),
      })
    );
    expect(test.advance().success).toBe(true);
    expect(test.confirm(undefined, HeartColor.GREEN).success).toBe(true);

    const empty = setup(riko, { deck: [] });
    expect(empty.play().success).toBe(true);
    expect(waitingMoves(empty.session.state!)).toEqual([]);
    expect(empty.session.state!.activeEffect).toBeNull();
    expect(empty.session.state!.liveResolution.liveModifiers).toEqual([]);
  });

  it('全部移牌洗回后仍可按共同UNIT选择，牌库中的对象没有翻正', () => {
    const milled = Array.from({ length: 4 }, (_, i) =>
      member(`reshuffled-${i}`, `reshuffled-${i}`, P1, { unitName: 'AZALEA' })
    );
    const test = setup(riko, { deck: milled });
    expect(test.play().success).toBe(true);
    expect(waitingMoves(test.session.state!)).toEqual([
      expect.objectContaining({ fromZone: ZoneType.MAIN_DECK, ids: ids(milled) }),
    ]);
    expect(test.session.state!.players[0].waitingRoom.cardIds).toEqual([]);
    expect(test.session.state!.activeEffect).toMatchObject({
      stepId: 'S_PB2_020_CHOOSE_HEART',
      revealedCardIds: [],
    });
    const owner = test.session.getPlayerViewState(P1)!;
    const other = test.session.getPlayerViewState(P2)!;
    const backs = owner.table.zones.FIRST_MAIN_DECK.objectIds!;
    expect(backs).toHaveLength(milled.length);
    expect(backs.every((id) => owner.objects[id]?.surface === 'BACK')).toBe(true);
    for (const id of ids(milled)) {
      expect(owner.objects[createPublicObjectId(id)]).toBeUndefined();
      expect(other.objects[createPublicObjectId(id)]).toBeUndefined();
    }
    expect(test.confirm(undefined, HeartColor.RED).success).toBe(true);
  });

  it('获得的绿HEART参与真实声援后的LIVE判定', () => {
    const song = live('green-song', 'green-song', {
      requirements: createHeartRequirement({ GREEN: 1 }),
    });
    const milled = Array.from({ length: 4 }, (_, i) =>
      member(`guilty-kiss-${i}`, `guilty-kiss-${i}`, P1, { unitName: 'Guilty Kiss' })
    );
    const cheer = [member('cheer-one'), member('cheer-two')];
    const test = setup(riko, {
      hand: [song],
      deck: [...milled, member('on-set-draw'), ...cheer, member('tail')],
    });
    expect(test.play().success).toBe(true);
    expect(test.advance().success).toBe(true);
    expect(test.confirm(undefined, HeartColor.GREEN).success).toBe(true);
    const { session } = test;
    session.restoreRuntimeState({
      authorityState: {
        ...session.state!,
        currentPhase: GamePhase.LIVE_SET_PHASE,
        currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
      },
      currentPublicSeq: 0,
    });
    const execute = (command: GameCommand) => {
      const result = session.executeCommand(command);
      expect(result.success, result.error).toBe(true);
    };
    execute(createSetLiveCardCommand(P1, song.instanceId, true));
    execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
    execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    execute(createSubmitJudgmentCommand(P1, new Map()));
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
    expect(session.state!.liveResolution.liveResults.get(song.instanceId)).toBe(true);
  });

  it('New Romantic Sailors 可重新发动舞台梨子的登场能力，且无新增登场事件', () => {
    const rikoOnStage = createCardInstance(riko, P1, 'riko');
    const sailors = createCardInstance(getDecember02LiveData('PL!S-pb2-042'), P1, 'sailors');
    const mari = member('mari', 'mari', P1, { unitName: 'Guilty Kiss' });
    const yoshiko = member('yoshiko', 'yoshiko', P1, { unitName: 'Guilty Kiss' });
    const deck = [
      ...Array.from({ length: 4 }, (_, i) =>
        member(`unit-${i}`, `unit-${i}`, P1, { unitName: 'AZALEA' })
      ),
      member('tail'),
    ];
    const game = zones(
      stage(liveZone(gameWith([rikoOnStage, sailors, mari, yoshiko, ...deck]), sailors), [
        rikoOnStage,
        mari,
        yoshiko,
      ]),
      P1,
      deck
    );
    let now = 1000;
    const session = createGameSession({ now: () => now });
    session.restoreRuntimeState({
      authorityState: start(game, sailors, SAILORS),
      currentPublicSeq: 0,
    });
    const execute = (command: GameCommand) => {
      const result = session.executeCommand(command);
      expect(result.success, result.error).toBe(true);
    };
    execute(
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        undefined,
        undefined,
        [mari.instanceId, yoshiko.instanceId]
      )
    );
    expect(session.state!.activeEffect?.selectableCardIds).toEqual([rikoOnStage.instanceId]);
    execute(
      createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, rikoOnStage.instanceId)
    );
    const effect = session.state!.activeEffect!;
    expect(effect).toMatchObject({ abilityId: RIKO, stepId: PUBLIC_REVEAL_DWELL_STEP_ID });
    now = effect.publicRevealAutoAdvanceAt!;
    execute(
      createAutoAdvancePublicRevealCommand(P2, effect.id, now, effect.publicRevealGeneration!)
    );
    execute(
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        undefined,
        HeartColor.BLUE
      )
    );
    expect(getMemberEffectiveHeartIcons(session.state!, P1, rikoOnStage.instanceId)).toEqual([
      { color: HeartColor.BLUE, count: 1 },
    ]);
    expect(session.state!.delegatedAbilitySequence).toBeNull();
    expect(
      session.state!.eventLog.some(
        ({ event }) => event.eventType === TriggerCondition.ON_ENTER_STAGE
      )
    ).toBe(false);
  });
});

describe('PL!S-pb2-031 费用9「黑泽黛雅」', () => {
  const cost = member('discard');
  const greenLive = live('green-live', 'green-live', {
    requirements: createHeartRequirement({ GREEN: 1, RED: 1 }),
  });
  const otherTop = [
    member('green-member', 'green-member', P1, { hearts: [{ color: HeartColor.GREEN, count: 2 }] }),
    live('green-blade-only', 'green-blade-only', {
      requirements: createHeartRequirement({ RED: 2 }),
      bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.GREEN }],
    }),
    live('all-only', 'all-only', { requirements: createHeartRequirement({ RAINBOW: 3 }) }),
    member('filler'),
  ];
  const sixth = live('sixth-green-live', 'sixth-green-live', {
    requirements: greenLive.data.requirements,
  });

  it('实际付9能量和可选弃手后私密检视五张，只有必要绿HEART的LIVE可公开回手', () => {
    expectDefinition(dia, DIA);
    const inspected = [greenLive, ...otherTop];
    const test = setup(dia, { hand: [cost], deck: [...inspected, sixth] });
    expect(test.play().success).toBe(true);
    test.expectPaidPlay();
    expect(test.session.state!.activeEffect).toMatchObject({
      abilityId: DIA,
      effectText: dia.cardTextCn,
      selectableCardIds: ['discard'],
      skipSelectionLabel: '不发动',
    });
    expect(test.confirm(cost.instanceId).success).toBe(true);
    expect(test.session.state!.activeEffect).toMatchObject({
      effectText: dia.cardTextCn,
      inspectionCardIds: ids(inspected),
      selectableCardIds: [greenLive.instanceId],
      confirmSelectionLabel: '公开并加入手牌',
      skipSelectionLabel: '全部放置入休息室',
    });
    expectInspectionView(test.session.getPlayerViewState(P1)!, ids(inspected));
    expectInspectionView(test.session.getPlayerViewState(P2)!, ids(inspected));
    expect(test.session.getPlayerViewState(P2)!.activeEffect?.selectableObjectIds).toBeUndefined();
    for (const card of [...otherTop, sixth])
      expect(test.confirm(card.instanceId).success).toBe(false);

    expect(test.confirm(greenLive.instanceId).success).toBe(true);
    expect(test.session.state!.activeEffect?.stepId).toBe(PUBLIC_REVEAL_DWELL_STEP_ID);
    expect(test.session.state!.inspectionZone.revealedCardIds).toEqual(ids([greenLive]));
    expectInspectionView(test.session.getPlayerViewState(P2)!, ids(inspected), ids([greenLive]));
    expect(test.advance(1).success).toBe(false);
    expect(test.session.state!.players[0].hand.cardIds).toEqual([]);
    expect(test.advance().success).toBe(true);
    expect(test.session.state!.players[0].hand.cardIds).toEqual(ids([greenLive]));
    expect(test.session.state!.players[0].waitingRoom.cardIds).toEqual(ids([cost, ...otherTop]));
    expect(test.session.state!.players[0].mainDeck.cardIds).toEqual(ids([sixth]));
    expect(test.session.state!.inspectionZone.cardIds).toEqual([]);
    expect(waitingMoves(test.session.state!)).toEqual([
      expect.objectContaining({ fromZone: ZoneType.HAND, ids: ids([cost]) }),
      expect.objectContaining({ fromZone: ZoneType.MAIN_DECK, ids: ids(otherTop) }),
    ]);
  });

  it('拒绝不足登场能量，并允许在支付登场后放弃弃手费用', () => {
    const insufficient = setup(dia, { hand: [cost], energyCount: 8 });
    expect(insufficient.play().success).toBe(false);

    const deck = [greenLive, ...otherTop, sixth];
    const test = setup(dia, { hand: [cost], deck });
    expect(test.play().success).toBe(true);
    expect(test.confirm().success).toBe(true);
    expect(test.session.state!.activeEffect).toBeNull();
    expect(test.session.state!.players[0].hand.cardIds).toEqual(ids([cost]));
    expect(test.session.state!.players[0].mainDeck.cardIds).toEqual(ids(deck));
    expect(test.session.state!.inspectionZone.cardIds).toEqual([]);
    expect(waitingMoves(test.session.state!)).toEqual([]);
  });

  it.each([true, false])('支付弃手后选择零张仍将五张放入休息室（存在合法对象 %s）', (hasTarget) => {
    const inspected = [...otherTop, hasTarget ? greenLive : member('no-target-fifth')];
    const test = setup(dia, { hand: [cost], deck: [...inspected, sixth] });
    expect(test.play().success).toBe(true);
    expect(test.confirm(cost.instanceId).success).toBe(true);
    expect(test.session.state!.inspectionZone.cardIds).toEqual(ids(inspected));
    expect(test.session.state!.activeEffect?.selectableCardIds).toEqual(
      hasTarget ? ids([greenLive]) : []
    );
    expect(test.confirm().success).toBe(true);
    expect(test.session.state!.activeEffect).toBeNull();
    expect(test.session.state!.players[0].waitingRoom.cardIds).toEqual(ids([cost, ...inspected]));
    expect(test.session.state!.players[0].hand.cardIds).toEqual([]);
  });
});
