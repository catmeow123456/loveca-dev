import { describe, expect, it } from 'vitest';
import { formatPublicBattleLogEvents } from '../../client/src/lib/publicBattleLogFormatter';
import type { AnyCardData, EnergyCardData, MemberCardData } from '../../src/domain/entities/card';
import { createCardInstance, createHeartIcon } from '../../src/domain/entities/card';
import { registerCards, type GameState } from '../../src/domain/entities/game';
import {
  createAutoAdvancePublicRevealCommand,
  createConfirmEffectStepCommand,
  createPlayMemberToSlotCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import type { DeckConfig } from '../../src/application/game-service';
import {
  HS_BP2_011_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  S_BP5_015_ON_ENTER_MILL_TOP_TEN_ABILITY_ID,
  S_BP6_012_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  S_BP6_017_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  S_SD1_013_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
  SP_BP5_005_AUTO_MAIN_PHASE_CARD_ENTER_WAITING_ROOM_PAY_ENERGY_RECOVER_ABILITY_ID,
} from '../../src/application/card-effects/ability-ids';
import { PUBLIC_REVEAL_DWELL_STEP_ID } from '../../src/application/card-effects/runtime/public-reveal-dwell';
import { createPublicObjectId } from '../../src/online/projector';
import {
  CardType,
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  TurnType,
  ZoneType,
} from '../../src/shared/types/enums';

const PLAYER1 = 'player1';
const PLAYER2 = 'player2';

function createMemberCard(cardCode: string, name = cardCode, cost = 1): MemberCardData {
  return {
    cardCode,
    name,
    groupNames: ['Aqours'],
    cardType: CardType.MEMBER,
    cost,
    blade: 1,
    hearts: [createHeartIcon(HeartColor.PINK, 1)],
  };
}

function createEnergyCard(cardCode: string): EnergyCardData {
  return {
    cardCode,
    name: cardCode,
    cardType: CardType.ENERGY,
  };
}

function createDeck(): DeckConfig {
  const mainDeck: AnyCardData[] = Array.from({ length: 60 }, (_, index) =>
    createMemberCard(`MEM-${index}`)
  );
  const energyDeck = Array.from({ length: 12 }, (_, index) => createEnergyCard(`ENE-${index}`));
  return { mainDeck, energyDeck };
}

function forceMainPhaseForPlayer(session: ReturnType<typeof createGameSession>): void {
  const state = session.state as unknown as {
    currentPhase: GamePhase;
    currentSubPhase: SubPhase;
    currentTurnType: TurnType;
    activePlayerIndex: number;
    waitingPlayerId: string | null;
  };
  state.currentPhase = GamePhase.MAIN_PHASE;
  state.currentSubPhase = SubPhase.NONE;
  state.currentTurnType = TurnType.FIRST_PLAYER_TURN;
  state.activePlayerIndex = 0;
  state.waitingPlayerId = null;
}

function clearPlayerZones(player: {
  hand: { cardIds: string[] };
  mainDeck: { cardIds: string[] };
  waitingRoom: { cardIds: string[] };
  successZone: { cardIds: string[] };
  liveZone: { cardIds: string[] };
}): void {
  player.hand.cardIds = [];
  player.mainDeck.cardIds = [];
  player.waitingRoom.cardIds = [];
  player.successZone.cardIds = [];
  player.liveZone.cardIds = [];
}

function prepareDirectMillSession(params: {
  readonly testId: string;
  readonly sourceCardCode: string;
  readonly sourceName: string;
  readonly sourceCost: number;
  readonly topCards: readonly ReturnType<typeof createCardInstance>[];
  readonly waitingRoomCards?: readonly ReturnType<typeof createCardInstance>[];
  readonly stageObserver?: ReturnType<typeof createCardInstance>;
}): ReturnType<typeof createGameSession> {
  const session = createGameSession();
  const deck = createDeck();

  session.createGame(params.testId, PLAYER1, 'Player 1', PLAYER2, 'Player 2');
  session.initializeGame(deck, deck);
  forceMainPhaseForPlayer(session);

  const source = createCardInstance(
    createMemberCard(params.sourceCardCode, params.sourceName, params.sourceCost),
    PLAYER1,
    `${params.testId}-source`
  );
  const extraCards = [
    source,
    ...params.topCards,
    ...(params.waitingRoomCards ?? []),
    ...(params.stageObserver ? [params.stageObserver] : []),
  ];
  const state = registerCards(session.state!, extraCards);
  (session as unknown as { authorityState: GameState }).authorityState = state;

  const p1 = state.players[0] as unknown as {
    hand: { cardIds: string[] };
    mainDeck: { cardIds: string[] };
    waitingRoom: { cardIds: string[] };
    successZone: { cardIds: string[] };
    liveZone: { cardIds: string[] };
    memberSlots: {
      slots: Record<SlotPosition, string | null>;
      cardStates: Map<string, { orientation: OrientationState; face: FaceState }>;
    };
  };
  clearPlayerZones(p1);
  p1.hand.cardIds = [source.instanceId];
  p1.mainDeck.cardIds = params.topCards.map((card) => card.instanceId);
  p1.waitingRoom.cardIds = (params.waitingRoomCards ?? []).map((card) => card.instanceId);
  p1.memberSlots.slots = {
    [SlotPosition.LEFT]: null,
    [SlotPosition.CENTER]: null,
    [SlotPosition.RIGHT]: params.stageObserver?.instanceId ?? null,
  };
  p1.memberSlots.cardStates = new Map(
    params.stageObserver
      ? [
          [
            params.stageObserver.instanceId,
            { orientation: OrientationState.ACTIVE, face: FaceState.FACE_UP },
          ],
        ]
      : []
  );

  session.setManualOperationMode('FREE');
  const playResult = session.executeCommand(
    createPlayMemberToSlotCommand(PLAYER1, source.instanceId, SlotPosition.CENTER, {
      freePlay: true,
    })
  );
  expect(playResult.success, playResult.error).toBe(true);

  return session;
}

function advancePublicRevealDwell(session: ReturnType<typeof createGameSession>) {
  const effect = session.state!.activeEffect!;
  expect(effect.stepId).toBe(PUBLIC_REVEAL_DWELL_STEP_ID);
  if (!effect.awaitingPlayerId) throw new Error('公开展示缺少等待玩家');
  const generation = effect.publicRevealGeneration ?? `test-public-reveal:${effect.id}`;
  (session as unknown as { authorityState: GameState }).authorityState = {
    ...session.state!,
    activeEffect: {
      ...effect,
      publicRevealAutoAdvanceAt: 0,
      publicRevealGeneration: generation,
    },
  };
  return session.executeCommand(
    createAutoAdvancePublicRevealCommand(effect.awaitingPlayerId, effect.id, 0, generation)
  );
}

function getStartedMillCardIds(session: ReturnType<typeof createGameSession>): readonly string[] {
  const action = [...session.state!.actionHistory]
    .reverse()
    .find(
      (candidate) =>
        candidate.type === 'RESOLVE_ABILITY' && candidate.payload.step === 'MILL_TOP_CARDS'
    );
  return Array.isArray(action?.payload.milledCardIds)
    ? action.payload.milledCardIds.filter((cardId): cardId is string => typeof cardId === 'string')
    : [];
}

function getPublicMillMoves(session: ReturnType<typeof createGameSession>) {
  return session
    .getPublicEventsSince(0)
    .flatMap((event) =>
      (event.type === 'CardMovedPublic' || event.type === 'CardRevealedAndMoved') &&
      event.from?.zone === ZoneType.MAIN_DECK &&
      event.to?.zone === ZoneType.WAITING_ROOM
        ? [event]
        : []
    );
}

function getDirectMillSummaries(session: ReturnType<typeof createGameSession>) {
  return session
    .getPublicEventsSince(0)
    .flatMap((event) =>
      event.type === 'CardEffectSummary' && event.effectKind === 'DIRECT_MILL_TOP' ? [event] : []
    );
}

function expectDirectMillSummary(
  session: ReturnType<typeof createGameSession>,
  abilityId: string,
  movedIds: readonly string[],
  refreshCount: number,
  requestedMillCount = 5
) {
  const game = session.state!;
  const publicCard = (id: string) => ({
    publicObjectId: createPublicObjectId(id),
    cardCode: game.cardRegistry.get(id)!.data.cardCode,
  });
  const summaries = getDirectMillSummaries(session);
  expect(summaries).toHaveLength(1);
  const summary = summaries[0]!;
  expect(summary).toMatchObject({
    abilityId,
    summaryStatus: 'COMPLETED',
    sourceActionLabel: '登场',
    actorSeat: 'FIRST',
    sourceCard: publicCard(game.players[0].memberSlots.slots[SlotPosition.CENTER]!),
    requestedMillCount,
    waitingRoomCardCount: movedIds.length,
    refreshCount,
    movementBatchId: expect.stringMatching(/\S/),
  });
  expect(summary.milledCards).toEqual([...new Set(movedIds)].map(publicCard));
  return summary;
}

function expectPublicMillReveal(
  session: ReturnType<typeof createGameSession>,
  movedIds: readonly string[]
) {
  const revealedIds = [...new Set(movedIds)].map(createPublicObjectId);
  for (const playerId of [PLAYER1, PLAYER2]) {
    expect(session.getPlayerViewState(playerId)?.activeEffect?.revealedObjectIds).toEqual(
      revealedIds
    );
  }
}

describe('direct mill top shared workflow', () => {
  it.each(['CL', 'SEC'])(
    'mills top five for 2-cost Chika in rarity %s and defers new triggers',
    (rarity) => {
      const topCards = Array.from({ length: 8 }, (_, index) =>
        createCardInstance(createMemberCard(`cl1-chika-top-${index}`), PLAYER1, `cl1-top-${index}`)
      );
      const observer = createCardInstance(
        createMemberCard('PL!SP-bp5-005-AR', '嵐 千砂都', 17),
        PLAYER1,
        'cl1-observer'
      );
      const session = prepareDirectMillSession({
        testId: `s-cl1-001-${rarity}`,
        sourceCardCode: `PL!S-cl1-001-${rarity}`,
        sourceName: '高海千歌',
        sourceCost: 2,
        topCards,
        stageObserver: observer,
      });
      const movedIds = topCards.slice(0, 5).map((card) => card.instanceId);
      const summary = expectDirectMillSummary(
        session,
        S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
        movedIds,
        0
      );
      const moves = getPublicMillMoves(session);
      expect(moves.map((event) => event.card?.publicObjectId).sort()).toEqual(
        movedIds.map(createPublicObjectId).sort()
      );
      for (const move of moves) expect(move.movementBatchId).toBe(summary.movementBatchId);
      expectPublicMillReveal(session, movedIds);
      expect(session.state?.activeEffect).toMatchObject({
        abilityId: S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
        stepId: PUBLIC_REVEAL_DWELL_STEP_ID,
        revealedCardIds: movedIds,
      });
      expect(session.state?.players[0].waitingRoom.cardIds).toEqual(movedIds);
      expect(session.state?.players[0].mainDeck.cardIds).toEqual(
        topCards.slice(5).map((card) => card.instanceId)
      );
      const events = session.state!.eventLog.filter(
        ({ event }) =>
          event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM &&
          event.fromZone === ZoneType.MAIN_DECK
      );
      expect(events).toHaveLength(1);
      expect(events[0].event).toMatchObject({
        cardInstanceIds: movedIds,
        toZone: ZoneType.WAITING_ROOM,
        cause: {
          kind: 'CARD_EFFECT',
          playerId: PLAYER1,
          sourceCardId: `s-cl1-001-${rarity}-source`,
          abilityId: S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
        },
      });
      expect(
        session.state?.pendingAbilities.filter(
          (ability) =>
            ability.abilityId ===
            SP_BP5_005_AUTO_MAIN_PHASE_CARD_ENTER_WAITING_ROOM_PAY_ENERGY_RECOVER_ABILITY_ID
        )
      ).toHaveLength(1);
      expect(advancePublicRevealDwell(session).success).toBe(true);
      expect(getDirectMillSummaries(session)).toEqual([summary]);
      expect(session.state?.actionHistory).toContainEqual(
        expect.objectContaining({
          type: 'RESOLVE_ABILITY',
          payload: expect.objectContaining({
            abilityId: S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
            step: 'FINISH_MILL_TOP_FIVE',
            milledCardIds: movedIds,
          }),
        })
      );
      expect(session.state?.activeEffect?.abilityId).not.toBe(
        S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID
      );
    }
  );

  it('keeps the direct mill summary in KEY and its underlying moves in ALL', () => {
    const topCards = Array.from({ length: 6 }, (_, index) =>
      createCardInstance(createMemberCard('same-printing'), PLAYER1, `copy-${index}`)
    );
    const session = prepareDirectMillSession({
      testId: 's-cl1-001-log',
      sourceCardCode: 'PL!S-cl1-001-CL',
      sourceName: '高海千歌',
      sourceCost: 2,
      topCards,
    });
    const movedIds = topCards.slice(0, 5).map((card) => card.instanceId);
    const summary = expectDirectMillSummary(
      session,
      S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
      movedIds,
      0
    );
    const events = session.getPublicEventsSince(0);
    const rawIds = getPublicMillMoves(session)
      .map((move) => move.eventId)
      .sort();
    expect(rawIds).toHaveLength(movedIds.length);
    for (const filter of ['KEY', 'ALL'] as const) {
      const items = formatPublicBattleLogEvents(events, {
        filter,
        viewerSeat: 'SECOND',
        getSeatLabel: (seat) => seat,
        getCardData: () => undefined,
      });
      const summaries = items.filter((item) => item.effectSummary?.kind === 'DIRECT_MILL_TOP');
      expect(summaries).toMatchObject([{ eventIds: expect.arrayContaining([summary.eventId]) }]);
      const moveIds = items
        .filter((item) => !item.effectSummary)
        .flatMap((item) => item.eventIds)
        .filter((id) => rawIds.includes(id));
      expect(moveIds.sort()).toEqual(filter === 'KEY' ? [] : rawIds);
    }
  });

  it('preserves only actual top-five movement facts across a Chika deck refresh', () => {
    const topCards = [0, 1].map((index) =>
      createCardInstance(createMemberCard(`cl1-short-${index}`), PLAYER1, `cl1-short-${index}`)
    );
    const waitingRoomCards = [0, 1, 2, 3].map((index) =>
      createCardInstance(createMemberCard(`cl1-refresh-${index}`), PLAYER1, `cl1-refresh-${index}`)
    );
    const session = prepareDirectMillSession({
      testId: 's-cl1-001-refresh',
      sourceCardCode: 'PL!S-cl1-001-CL',
      sourceName: '高海千歌',
      sourceCost: 2,
      topCards,
      waitingRoomCards,
    });
    const movedIds = getStartedMillCardIds(session);
    expect(movedIds).toHaveLength(5);
    expectDirectMillSummary(session, S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID, movedIds, 1);
    expect(session.getPublicEventsSince(0)).toContainEqual(
      expect.objectContaining({ type: 'DeckRefreshed', ownerSeat: 'FIRST' })
    );
    expectPublicMillReveal(session, movedIds);
    expect(movedIds.slice(0, 2)).toEqual(topCards.map((card) => card.instanceId));
    expect(movedIds).not.toEqual(
      expect.arrayContaining(waitingRoomCards.map((card) => card.instanceId))
    );
    const events = session.state!.eventLog.filter(
      ({ event }) =>
        event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM &&
        event.fromZone === ZoneType.MAIN_DECK
    );
    expect(events).toHaveLength(1);
    expect(events[0].event).toMatchObject({ cardInstanceIds: movedIds });
    expect(advancePublicRevealDwell(session).success).toBe(true);
    expect(session.state?.actionHistory).toContainEqual(
      expect.objectContaining({
        type: 'RESOLVE_ABILITY',
        payload: expect.objectContaining({
          abilityId: S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
          step: 'FINISH_MILL_TOP_FIVE',
          refreshCount: 1,
          milledCardIds: movedIds,
        }),
      })
    );
  });

  it('counts all five movements of one card across refreshes but lists it only once', () => {
    const card = createCardInstance(createMemberCard('only-printing'), PLAYER1, 'only-card');
    const session = prepareDirectMillSession({
      testId: 's-cl1-001-single',
      sourceCardCode: 'PL!S-cl1-001-CL',
      sourceName: '高海千歌',
      sourceCost: 2,
      topCards: [card],
    });
    const movedIds = Array.from({ length: 5 }, () => card.instanceId);
    expect(getStartedMillCardIds(session)).toEqual(movedIds);
    expectPublicMillReveal(session, movedIds);
    const summary = expectDirectMillSummary(
      session,
      S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
      movedIds,
      5
    );
    expect(advancePublicRevealDwell(session).success).toBe(true);
    expect(getDirectMillSummaries(session)).toEqual([summary]);
  });

  it('emits no enter-waiting event when Chika has no cards to mill', () => {
    const session = prepareDirectMillSession({
      testId: 's-cl1-001-empty',
      sourceCardCode: 'PL!S-cl1-001-CL',
      sourceName: '高海千歌',
      sourceCost: 2,
      topCards: [],
    });
    expect(getStartedMillCardIds(session)).toEqual([]);
    const summary = expectDirectMillSummary(
      session,
      S_CL1_001_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
      [],
      0
    );
    expect(
      session.state?.eventLog.filter(
        ({ event }) => event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM
      )
    ).toEqual([]);
    expect(session.state?.activeEffect?.stepId).not.toBe(PUBLIC_REVEAL_DWELL_STEP_ID);
    if (session.state?.activeEffect) {
      const result = session.executeCommand(
        createConfirmEffectStepCommand(PLAYER1, session.state.activeEffect.id)
      );
      expect(result.success, result.error).toBe(true);
    }
    expect(session.state?.activeEffect).toBeNull();
    expect(session.state?.pendingAbilities).toEqual([]);
    expect(getPublicMillMoves(session)).toEqual([]);
    expect(getDirectMillSummaries(session)).toEqual([summary]);
  });

  it('mills top ten for PL!S-bp5-015-N through the shared refresh-aware direct-mill workflow', () => {
    const topCards = Array.from({ length: 10 }, (_, index) =>
      createCardInstance(
        createMemberCard(`PL!S-bp5-015-top-${index}`, `Top ${index}`),
        PLAYER1,
        `p1-s-bp5-015-top-${index}`
      )
    );
    const observer = createCardInstance(
      createMemberCard('PL!SP-bp5-005-AR', '嵐 千砂都', 17),
      PLAYER1,
      'p1-s-bp5-015-observer'
    );

    const session = prepareDirectMillSession({
      testId: 's-bp5-015-direct-mill',
      sourceCardCode: 'PL!S-bp5-015-N',
      sourceName: '津島善子',
      sourceCost: 9,
      topCards,
      stageObserver: observer,
    });
    const topCardIds = topCards.map((card) => card.instanceId);

    expect(session.state?.activeEffect?.abilityId).toBe(S_BP5_015_ON_ENTER_MILL_TOP_TEN_ABILITY_ID);
    expectDirectMillSummary(session, S_BP5_015_ON_ENTER_MILL_TOP_TEN_ABILITY_ID, topCardIds, 1, 10);
    expect(session.state?.activeEffect?.stepId).toBe(PUBLIC_REVEAL_DWELL_STEP_ID);
    expect(session.state?.activeEffect?.revealedCardIds).toEqual(topCardIds);
    expect(
      session.state?.eventLog.some((entry) => {
        const event = entry.event;
        return (
          event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM &&
          event.fromZone === ZoneType.MAIN_DECK &&
          event.toZone === ZoneType.WAITING_ROOM &&
          'cardInstanceIds' in event &&
          event.cardInstanceIds?.join(',') === topCardIds.join(',')
        );
      })
    ).toBe(true);
    expect(
      session.state?.pendingAbilities.some(
        (ability) =>
          ability.abilityId ===
            SP_BP5_005_AUTO_MAIN_PHASE_CARD_ENTER_WAITING_ROOM_PAY_ENERGY_RECOVER_ABILITY_ID &&
          (ability.metadata?.movedCardIds as readonly string[] | undefined)?.join(',') ===
            topCardIds.join(',')
      )
    ).toBe(true);

    const confirmResult = advancePublicRevealDwell(session);
    expect(confirmResult.success, confirmResult.error).toBe(true);
    expect(
      session.state?.actionHistory.some(
        (action) =>
          action.type === 'RESOLVE_ABILITY' &&
          action.payload.abilityId === S_BP5_015_ON_ENTER_MILL_TOP_TEN_ABILITY_ID &&
          action.payload.step === 'FINISH_MILL_TOP_TEN' &&
          Array.isArray(action.payload.milledCardIds) &&
          action.payload.milledCardIds.join(',') === topCardIds.join(',')
      )
    ).toBe(true);
  });

  it('mills top five for PL!S-bp6-012-N and enqueues main-deck enter-waiting-room triggers', () => {
    const topCards = [0, 1, 2, 3, 4].map((index) =>
      createCardInstance(
        createMemberCard(`PL!S-bp6-012-top-${index}`, `Top ${index}`),
        PLAYER1,
        `p1-s-bp6-012-top-${index}`
      )
    );
    const observer = createCardInstance(
      createMemberCard('PL!SP-bp5-005-AR', '嵐 千砂都', 17),
      PLAYER1,
      'p1-s-bp6-012-observer'
    );

    const session = prepareDirectMillSession({
      testId: 's-bp6-012-direct-mill',
      sourceCardCode: 'PL!S-bp6-012-N',
      sourceName: '松浦果南',
      sourceCost: 2,
      topCards,
      stageObserver: observer,
    });
    const topCardIds = topCards.map((card) => card.instanceId);

    expect(session.state?.activeEffect?.abilityId).toBe(
      S_BP6_012_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID
    );
    expectDirectMillSummary(session, S_BP6_012_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID, topCardIds, 1);
    expect(session.state?.activeEffect?.stepId).toBe(PUBLIC_REVEAL_DWELL_STEP_ID);
    expect(session.state?.activeEffect?.revealedCardIds).toEqual(topCardIds);
    expect(session.state?.players[0].waitingRoom.cardIds).toEqual([]);
    expect(session.state?.players[0].mainDeck.cardIds).toHaveLength(5);
    expect(
      session.state?.actionHistory.some(
        (action) =>
          action.type === 'RULE_ACTION' &&
          action.payload.type === 'REFRESH' &&
          action.payload.affectedPlayerId === PLAYER1 &&
          action.payload.movedCount === 5 &&
          action.payload.mainDeckCountAfter === 5
      )
    ).toBe(true);
    expect(
      session.state?.eventLog.some((entry) => {
        const event = entry.event;
        return (
          event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM &&
          event.fromZone === ZoneType.MAIN_DECK &&
          event.toZone === ZoneType.WAITING_ROOM &&
          'cardInstanceIds' in event &&
          event.cardInstanceIds?.join(',') === topCardIds.join(',')
        );
      })
    ).toBe(true);
    expect(
      session.state?.pendingAbilities.some(
        (ability) =>
          ability.abilityId ===
            SP_BP5_005_AUTO_MAIN_PHASE_CARD_ENTER_WAITING_ROOM_PAY_ENERGY_RECOVER_ABILITY_ID &&
          ability.metadata?.fromZone === ZoneType.MAIN_DECK &&
          ability.metadata?.toZone === ZoneType.WAITING_ROOM &&
          (ability.metadata?.movedCardIds as readonly string[] | undefined)?.join(',') ===
            topCardIds.join(',')
      )
    ).toBe(true);

    const confirmResult = advancePublicRevealDwell(session);
    expect(confirmResult.success, confirmResult.error).toBe(true);
    expect(
      session.state?.actionHistory.some(
        (action) =>
          action.type === 'RESOLVE_ABILITY' &&
          action.payload.abilityId === S_BP6_012_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID &&
          action.payload.step === 'FINISH_MILL_TOP_FIVE' &&
          action.payload.refreshCount === 1 &&
          Array.isArray(action.payload.milledCardIds) &&
          action.payload.milledCardIds.join(',') === topCardIds.join(',')
      )
    ).toBe(true);
  });

  it('mills top five for PL!S-bp6-017-N with the same direct-mill workflow', () => {
    const topCards = [0, 1, 2, 3, 4].map((index) =>
      createCardInstance(
        createMemberCard(`PL!S-bp6-017-top-${index}`, `Top ${index}`),
        PLAYER1,
        `p1-s-bp6-017-top-${index}`
      )
    );

    const session = prepareDirectMillSession({
      testId: 's-bp6-017-direct-mill',
      sourceCardCode: 'PL!S-bp6-017-N',
      sourceName: '小原鞠莉',
      sourceCost: 4,
      topCards,
    });
    const topCardIds = topCards.map((card) => card.instanceId);

    expect(session.state?.activeEffect?.abilityId).toBe(
      S_BP6_017_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID
    );
    expectDirectMillSummary(session, S_BP6_017_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID, topCardIds, 1);
    expect(session.state?.activeEffect?.stepId).toBe(PUBLIC_REVEAL_DWELL_STEP_ID);
    expect(session.state?.activeEffect?.revealedCardIds).toEqual(topCardIds);
    expect(session.state?.players[0].waitingRoom.cardIds).toEqual([]);
    expect(session.state?.players[0].mainDeck.cardIds).toHaveLength(5);
    expect(
      session.state?.actionHistory.some(
        (action) =>
          action.type === 'RULE_ACTION' &&
          action.payload.type === 'REFRESH' &&
          action.payload.affectedPlayerId === PLAYER1 &&
          action.payload.movedCount === 5 &&
          action.payload.mainDeckCountAfter === 5
      )
    ).toBe(true);

    const confirmResult = advancePublicRevealDwell(session);
    expect(confirmResult.success, confirmResult.error).toBe(true);
    expect(session.state?.activeEffect).toBeNull();
  });

  it('mills top five for PL!HS-bp2-011-N and opens the shared public confirmation window', () => {
    const topCards = [0, 1, 2, 3, 4].map((index) =>
      createCardInstance(
        createMemberCard(`PL!HS-bp2-011-top-${index}`, `Top ${index}`),
        PLAYER1,
        `p1-hs-bp2-011-top-${index}`
      )
    );
    const observer = createCardInstance(
      createMemberCard('PL!SP-bp5-005-AR', '嵐 千砂都', 17),
      PLAYER1,
      'p1-hs-bp2-011-observer'
    );

    const session = prepareDirectMillSession({
      testId: 'hs-bp2-011-direct-mill',
      sourceCardCode: 'PL!HS-bp2-011-N',
      sourceName: '村野さやか',
      sourceCost: 2,
      topCards,
      stageObserver: observer,
    });
    const topCardIds = topCards.map((card) => card.instanceId);

    expect(session.state?.activeEffect).toMatchObject({
      abilityId: HS_BP2_011_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID,
      stepId: PUBLIC_REVEAL_DWELL_STEP_ID,
      revealedCardIds: topCardIds,
    });
    expectDirectMillSummary(session, HS_BP2_011_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID, topCardIds, 1);
    expect(
      session.state?.eventLog.some((entry) => {
        const event = entry.event;
        return (
          event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM &&
          event.fromZone === ZoneType.MAIN_DECK &&
          event.toZone === ZoneType.WAITING_ROOM &&
          'cardInstanceIds' in event &&
          event.cardInstanceIds?.join(',') === topCardIds.join(',')
        );
      })
    ).toBe(true);
    expect(
      session.state?.pendingAbilities.some(
        (ability) =>
          ability.abilityId ===
            SP_BP5_005_AUTO_MAIN_PHASE_CARD_ENTER_WAITING_ROOM_PAY_ENERGY_RECOVER_ABILITY_ID &&
          ability.metadata?.fromZone === ZoneType.MAIN_DECK &&
          ability.metadata?.toZone === ZoneType.WAITING_ROOM &&
          (ability.metadata?.movedCardIds as readonly string[] | undefined)?.join(',') ===
            topCardIds.join(',')
      )
    ).toBe(true);

    const confirmResult = advancePublicRevealDwell(session);
    expect(confirmResult.success, confirmResult.error).toBe(true);
    expect(session.state?.activeEffect?.abilityId).not.toBe(
      HS_BP2_011_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID
    );
    expect(
      session.state?.actionHistory.some(
        (action) =>
          action.type === 'RESOLVE_ABILITY' &&
          action.payload.abilityId === HS_BP2_011_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID &&
          action.payload.step === 'FINISH_HS_BP2_011_MILL_TOP_FIVE' &&
          Array.isArray(action.payload.milledCardIds) &&
          action.payload.milledCardIds.join(',') === topCardIds.join(',')
      )
    ).toBe(true);
  });

  it('records only actually milled PL!HS-bp2-011 cards when refresh happens', () => {
    const topCards = [0, 1].map((index) =>
      createCardInstance(
        createMemberCard(`PL!HS-bp2-011-refresh-top-${index}`, `Top ${index}`),
        PLAYER1,
        `p1-hs-bp2-011-refresh-top-${index}`
      )
    );
    const refreshCards = [0, 1, 2, 3].map((index) =>
      createCardInstance(
        createMemberCard(`PL!HS-bp2-011-refresh-waiting-${index}`, `Refresh ${index}`),
        PLAYER1,
        `p1-hs-bp2-011-refresh-waiting-${index}`
      )
    );

    const session = prepareDirectMillSession({
      testId: 'hs-bp2-011-direct-mill-refresh',
      sourceCardCode: 'PL!HS-bp2-011-PR',
      sourceName: '村野さやか',
      sourceCost: 2,
      topCards,
      waitingRoomCards: refreshCards,
    });
    const milledCardIds = getStartedMillCardIds(session);
    const refreshCardIds = refreshCards.map((card) => card.instanceId);

    expect(session.state?.activeEffect?.abilityId).toBe(
      HS_BP2_011_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID
    );
    expect(milledCardIds).toHaveLength(5);
    expect(milledCardIds.slice(0, 2)).toEqual(topCards.map((card) => card.instanceId));
    expect(milledCardIds).not.toEqual(expect.arrayContaining(refreshCardIds));
    expect(
      session.state?.eventLog.some((entry) => {
        const event = entry.event;
        return (
          event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM &&
          event.fromZone === ZoneType.MAIN_DECK &&
          event.toZone === ZoneType.WAITING_ROOM &&
          'cardInstanceIds' in event &&
          event.cardInstanceIds?.join(',') === milledCardIds.join(',')
        );
      })
    ).toBe(true);
  });

  it('mills top five for PL!S-sd1-013-SD and preserves refresh movedCardIds semantics', () => {
    const topCards = [0, 1].map((index) =>
      createCardInstance(
        createMemberCard(`PL!S-sd1-013-refresh-top-${index}`, `Top ${index}`),
        PLAYER1,
        `p1-s-sd1-013-refresh-top-${index}`
      )
    );
    const refreshCards = [0, 1, 2, 3].map((index) =>
      createCardInstance(
        createMemberCard(`PL!S-sd1-013-refresh-waiting-${index}`, `Refresh ${index}`),
        PLAYER1,
        `p1-s-sd1-013-refresh-waiting-${index}`
      )
    );
    const observer = createCardInstance(
      createMemberCard('PL!SP-bp5-005-AR', '嵐 千砂都', 17),
      PLAYER1,
      'p1-s-sd1-013-observer'
    );

    const session = prepareDirectMillSession({
      testId: 's-sd1-013-direct-mill-refresh',
      sourceCardCode: 'PL!S-sd1-013-SD',
      sourceName: '黒澤ダイヤ',
      sourceCost: 4,
      topCards,
      waitingRoomCards: refreshCards,
      stageObserver: observer,
    });
    const topCardIds = topCards.map((card) => card.instanceId);
    const refreshCardIds = refreshCards.map((card) => card.instanceId);
    const milledCardIds = getStartedMillCardIds(session);

    expect(session.state?.activeEffect?.abilityId).toBe(
      S_SD1_013_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID
    );
    expectDirectMillSummary(session, S_SD1_013_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID, milledCardIds, 1);
    expect(session.state?.activeEffect?.stepId).toBe(PUBLIC_REVEAL_DWELL_STEP_ID);
    expect(milledCardIds).toHaveLength(5);
    expect(milledCardIds.slice(0, 2)).toEqual(topCardIds);
    expect(milledCardIds).not.toEqual(expect.arrayContaining(refreshCardIds));
    expect(
      session.state?.eventLog.some((entry) => {
        const event = entry.event;
        return (
          event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM &&
          event.fromZone === ZoneType.MAIN_DECK &&
          event.toZone === ZoneType.WAITING_ROOM &&
          'cardInstanceIds' in event &&
          event.cardInstanceIds?.join(',') === milledCardIds.join(',')
        );
      })
    ).toBe(true);
    expect(
      session.state?.pendingAbilities.some(
        (ability) =>
          ability.abilityId ===
            SP_BP5_005_AUTO_MAIN_PHASE_CARD_ENTER_WAITING_ROOM_PAY_ENERGY_RECOVER_ABILITY_ID &&
          (ability.metadata?.movedCardIds as readonly string[] | undefined)?.join(',') ===
            milledCardIds.join(',')
      )
    ).toBe(true);

    const confirmResult = advancePublicRevealDwell(session);
    expect(confirmResult.success, confirmResult.error).toBe(true);
    expect(
      session.state?.actionHistory.some(
        (action) =>
          action.type === 'RESOLVE_ABILITY' &&
          action.payload.abilityId === S_SD1_013_ON_ENTER_MILL_TOP_FIVE_ABILITY_ID &&
          action.payload.step === 'FINISH_MILL_TOP_FIVE' &&
          action.payload.refreshCount === 1 &&
          Array.isArray(action.payload.milledCardIds) &&
          action.payload.milledCardIds.join(',') === milledCardIds.join(',')
      )
    ).toBe(true);
  });

  it('uses refresh-aware top milling without treating all refresh cards as movedCardIds', () => {
    const topCards = [0, 1].map((index) =>
      createCardInstance(
        createMemberCard(`PL!S-bp6-012-refresh-top-${index}`, `Top ${index}`),
        PLAYER1,
        `p1-s-bp6-012-refresh-top-${index}`
      )
    );
    const refreshCards = [0, 1, 2, 3].map((index) =>
      createCardInstance(
        createMemberCard(`PL!S-bp6-012-refresh-waiting-${index}`, `Refresh ${index}`),
        PLAYER1,
        `p1-s-bp6-012-refresh-waiting-${index}`
      )
    );

    const session = prepareDirectMillSession({
      testId: 's-bp6-012-direct-mill-refresh',
      sourceCardCode: 'PL!S-bp6-012-N',
      sourceName: '松浦果南',
      sourceCost: 2,
      topCards,
      waitingRoomCards: refreshCards,
    });
    const milledCardIds = getStartedMillCardIds(session);
    const refreshCardIds = refreshCards.map((card) => card.instanceId);

    expect(milledCardIds).toHaveLength(5);
    expect(milledCardIds.slice(0, 2)).toEqual(topCards.map((card) => card.instanceId));
    expect(milledCardIds).not.toEqual(expect.arrayContaining(refreshCardIds));
    expect(
      session.state?.actionHistory.some(
        (action) =>
          action.type === 'RULE_ACTION' &&
          action.payload.type === 'REFRESH' &&
          action.payload.affectedPlayerId === PLAYER1 &&
          action.payload.movedCount === topCards.length + refreshCards.length
      )
    ).toBe(true);
  });
});
