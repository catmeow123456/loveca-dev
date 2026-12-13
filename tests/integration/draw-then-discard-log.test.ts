import { describe, expect, it } from 'vitest';
import { formatPublicBattleLogEvents } from '../../client/src/lib/publicBattleLogFormatter';
import {
  HS_BP6_011_ACTIVATED_WAIT_SELF_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
  SP_BP1_009_ACTIVATED_PAY_ONE_ENERGY_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
  SP_BP7_026_LIVE_START_RETURN_ONE_ENERGY_REN_DRAW_TWO_DISCARD_ONE_ABILITY_ID,
  PL_PB1_017_ON_ENTER_WAIT_SELF_DRAW_DISCARD_UNLESS_PRINTEMPS_RELAY_ABILITY_ID,
} from '../../src/application/card-effects/ability-ids';
import { CardAbilitySourceZone } from '../../src/application/card-effects/ability-definition-types';
import { getCardAbilityDefinitionById } from '../../src/application/card-effects/definitions/lookup';
import { startConfirmOnlyPendingAbilityEffect } from '../../src/application/card-effects/runtime/active-effect';
import {
  createActivateAbilityCommand,
  createConfirmEffectStepCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import {
  createCardInstance,
  createDefaultCardState,
  createHeartRequirement,
  type LiveCardData,
  type MemberCardData,
} from '../../src/domain/entities/card';
import {
  registerCards,
  updatePlayer,
  type GameState,
  type PendingAbilityState,
} from '../../src/domain/entities/game';
import { addCardToStatefulZone, placeCardInSlot } from '../../src/domain/entities/zone';
import { createPublicObjectId } from '../../src/online/projector';
import { GAME_STATE_SCHEMA_VERSION } from '../../src/server/services/replay-constants';
import {
  rehydrateAuthorityGameState,
  serializeReplayPayload,
} from '../../src/server/services/replay-payload-serialization';
import {
  CardType,
  GamePhase,
  SubPhase,
  TurnType,
  OrientationState,
  SlotPosition,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { drawThenDiscardLogCases } from '../helpers/draw-then-discard-log-cases';

const controller = 'player-2';

function member(id: string, cardCode = id, unitName?: string) {
  const data: MemberCardData = {
    cardCode,
    name: id,
    unitName,
    cardType: CardType.MEMBER,
    cost: 1,
    blade: 1,
    hearts: [],
    groupNames: ['蓮ノ空女学院スクールアイドルクラブ'],
  };
  return createCardInstance(data, controller, id);
}

function energy() {
  return createCardInstance(
    { cardCode: 'energy', name: 'Energy', cardType: CardType.ENERGY },
    controller,
    'energy'
  );
}

function setup(
  { abilityId, baseCardCode }: { abilityId: string; baseCardCode: string },
  handSize = 3,
  deckSize = 3,
  extra?: 'return-energy' | 'relay'
) {
  const session = createGameSession();
  session.createGame('draw-discard-log', 'player-1', 'P1', controller, 'P2');
  const definition = getCardAbilityDefinitionById(abilityId);
  const isLive = definition.sourceZone === CardAbilitySourceZone.LIVE_CARD;
  const leftStage = definition.triggerCondition === TriggerCondition.ON_LEAVE_STAGE;
  const waited = definition.triggerCondition === TriggerCondition.ON_MEMBER_STATE_CHANGED;
  const slot = definition.requiredSourceSlots?.[0] ?? SlotPosition.LEFT;
  const live: LiveCardData = {
    cardCode: baseCardCode,
    name: 'source',
    cardType: CardType.LIVE,
    score: 1,
    requirements: createHeartRequirement({}),
  };
  const source = isLive
    ? createCardInstance(live, controller, 'source')
    : member('source', baseCardCode);
  const support = member(extra === 'return-energy' ? '葉月恋' : 'support');
  const replaced = member('replaced', 'replaced', 'Printemps');
  const payment = energy();
  const hand = [member('old-a'), member('old-b'), member('secret-in-hand')].slice(0, handSize);
  const deck = [member('secret-first'), member('secret-second'), member('secret-third')].slice(
    0,
    deckSize
  );
  const initial = registerCards(session.state!, [
    source,
    support,
    ...hand,
    ...deck,
    payment,
    replaced,
  ]);
  const game = updatePlayer(initial, controller, (player) => {
    const stage = placeCardInSlot(player.memberSlots, SlotPosition.CENTER, support.instanceId);
    return {
      ...player,
      hand: { ...player.hand, cardIds: hand.map((card) => card.instanceId) },
      mainDeck: { ...player.mainDeck, cardIds: deck.map((card) => card.instanceId) },
      energyZone:
        extra === 'return-energy'
          ? addCardToStatefulZone(player.energyZone, payment.instanceId)
          : player.energyZone,
      liveZone: isLive
        ? addCardToStatefulZone(player.liveZone, source.instanceId)
        : player.liveZone,
      waitingRoom: leftStage
        ? { ...player.waitingRoom, cardIds: [source.instanceId] }
        : player.waitingRoom,
      memberSlots:
        isLive || leftStage
          ? stage
          : placeCardInSlot(stage, slot, source.instanceId, {
              ...createDefaultCardState(),
              orientation: waited ? OrientationState.WAITING : OrientationState.ACTIVE,
            }),
    };
  });

  // 从排队后的确认窗口开始，让抽牌和选定弃牌分别经过真实命令与公开投影。
  const ability: PendingAbilityState = {
    id: 'pending',
    abilityId,
    controllerId: controller,
    mandatory: true,
    timingId: definition.triggerCondition!,
    eventIds: ['trigger'],
    sourceCardId: source.instanceId,
    sourceSlot: isLive ? undefined : slot,
    metadata:
      extra === 'relay'
        ? { relayReplacements: [{ cardId: replaced.instanceId }] }
        : leftStage
          ? { toZone: ZoneType.WAITING_ROOM }
          : waited
            ? {
                previousOrientation: OrientationState.ACTIVE,
                nextOrientation: OrientationState.WAITING,
              }
            : undefined,
  };
  (session as unknown as { authorityState: GameState }).authorityState =
    startConfirmOnlyPendingAbilityEffect(
      { ...game, pendingAbilities: [ability] },
      {
        ability,
        effectText: definition.effectText,
        orderedResolution: false,
      }
    );

  function confirm(ids: string[] = []) {
    const before = session.getCurrentPublicEventSeq();
    const result = session.executeCommand(
      createConfirmEffectStepCommand(
        controller,
        session.state!.activeEffect!.id,
        ids.length === 1 ? ids[0] : undefined,
        undefined,
        undefined,
        undefined,
        ids.length > 1 ? ids : undefined
      )
    );
    expect(result.success, result.error).toBe(true);
    const events = session.getPublicEventsSince(before);
    for (const card of [...hand, ...deck]) {
      if (!ids.includes(card.instanceId))
        expect(JSON.stringify(events)).not.toContain(card.instanceId);
    }
    const summaries = events.filter((event) => event.type === 'CardEffectSummary');
    expect(summaries).toHaveLength(1);
    return summaries[0]!;
  }
  return { session, hand, deck, confirm };
}

describe('draw then discard public summaries', () => {
  const drawTwo = drawThenDiscardLogCases.find((row) => row.baseCardCode === 'PL!N-PR-005')!;
  const formatOptions = {
    viewerSeat: 'FIRST' as const,
    getCardData: () => undefined,
    getSeatLabel: (seat: string) => seat,
  };

  it('keeps an unresolved draw visible, folds only its discard and retains the full history', () => {
    const { session, confirm, hand, deck } = setup(drawTwo);
    const started = confirm();
    const pending = formatPublicBattleLogEvents(session.getPublicEventsSince(0), {
      ...formatOptions,
      filter: 'KEY',
    });
    expect(pending.at(-1)?.detail).toContain('等待确认弃牌');
    const invalid = session.executeCommand(
      createConfirmEffectStepCommand(
        controller,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        undefined,
        undefined,
        [hand[0].instanceId, hand[0].instanceId]
      )
    );
    expect(invalid.success).toBe(false);
    expect(
      session
        .getPublicEventsSince(started.seq)
        .filter((event) => event.type === 'CardEffectSummary')
    ).toEqual([]);
    const ids = [deck[0].instanceId, hand[1].instanceId];
    const completed = confirm(ids);
    expect(completed.draw?.discard?.cards.map((c) => c.publicObjectId)).toEqual(
      ids.map(createPublicObjectId)
    );
    const events = session.getPublicEventsSince(0);
    const raw = events.filter(
      (e) => e.type === 'CardMovedPublic' && e.from?.zone === ZoneType.HAND
    );
    expect(raw).toHaveLength(2);
    for (const move of raw)
      expect(move).toMatchObject({ movementBatchId: completed.movementBatchId });
    const key = formatPublicBattleLogEvents(events, { ...formatOptions, filter: 'KEY' });
    expect(key.flatMap((item) => item.eventIds)).toEqual([completed.eventId]);
    expect(key[0].effectSummary?.discardedCostCards).toEqual([]);
    const all = formatPublicBattleLogEvents(events, { ...formatOptions, filter: 'ALL' });
    expect(all.flatMap((item) => item.eventIds)).toEqual(
      expect.arrayContaining([started.eventId, completed.eventId, ...raw.map((e) => e.eventId)])
    );
  });

  it('links the two steps after restoring a checkpoint while discard is pending', () => {
    const { session, confirm, hand } = setup(drawTwo);
    const started = confirm();
    const snapshot = serializeReplayPayload(
      session.state!,
      'AUTHORITY_GAME_STATE',
      GAME_STATE_SCHEMA_VERSION
    );
    session.restoreRuntimeState({
      authorityState: rehydrateAuthorityGameState(snapshot),
      currentPublicSeq: session.getCurrentPublicEventSeq(),
      publicEvents: session.getPublicEventsSince(0),
    });
    const completed = confirm(hand.slice(0, 2).map((card) => card.instanceId));
    expect(started.summaryId).toBeTruthy();
    expect(completed).toMatchObject({
      summaryId: started.summaryId,
      summaryStatus: 'COMPLETED',
      draw: { actualCount: 2, discard: { actualCount: 2 } },
    });
    const key = formatPublicBattleLogEvents(session.getPublicEventsSince(0), {
      ...formatOptions,
      filter: 'KEY',
    });
    expect(key.flatMap((item) => item.eventIds)).toEqual([completed.eventId]);
  });

  it.each([0, 1])('uses real counts for a hand and deck with only %i cards available', (count) => {
    const { confirm, deck } = setup(drawTwo, 0, count);
    const start = confirm();
    const end = confirm(deck.map((c) => c.instanceId));
    expect(end).toMatchObject({
      summaryId: start.summaryId,
      summaryStatus: 'COMPLETED',
      draw: {
        requestedCount: 2,
        actualCount: count,
        discard: { requestedCount: 2, actualCount: count },
      },
    });
    if (!count) expect(end.movementBatchId).toBeUndefined();
  });

  it.each([
    [
      'PL!HS-bp6-011-R',
      HS_BP6_011_ACTIVATED_WAIT_SELF_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
      'WAITING',
      '以自身待机为费用',
    ],
    [
      'PL!SP-bp1-009-P',
      SP_BP1_009_ACTIVATED_PAY_ONE_ENERGY_DRAW_ONE_DISCARD_ONE_ABILITY_ID,
      null,
      '支付 1 点能量',
    ],
  ] as const)(
    'keeps the activation cost of %s distinct from its discard result',
    (code, abilityId, orientation, cost) => {
      const session = createGameSession();
      session.createGame('delegated-draw-log', controller, 'P1', 'other', 'P2');
      const source = member('own-source', code);
      const chosen = member('chosen');
      const deck = [member('private-1'), member('private-2')];
      const payment = energy();
      const state = registerCards(session.state!, [source, chosen, ...deck, payment]);
      (session as unknown as { authorityState: GameState }).authorityState = {
        ...updatePlayer(state, controller, (player) => ({
          ...player,
          hand: { ...player.hand, cardIds: [chosen.instanceId] },
          energyZone: addCardToStatefulZone(player.energyZone, payment.instanceId),
          mainDeck: { ...player.mainDeck, cardIds: deck.map((c) => c.instanceId) },
          memberSlots: placeCardInSlot(player.memberSlots, SlotPosition.CENTER, source.instanceId),
        })),
        currentPhase: GamePhase.MAIN_PHASE,
        currentSubPhase: SubPhase.NONE,
        currentTurnType: TurnType.FIRST_PLAYER_TURN,
        activePlayerIndex: 0,
        waitingPlayerId: null,
      };
      const begin = session.executeCommand(
        createActivateAbilityCommand(controller, source.instanceId, abilityId)
      );
      expect(begin.success, begin.error).toBe(true);
      const end = session.executeCommand(
        createConfirmEffectStepCommand(
          controller,
          session.state!.activeEffect!.id,
          chosen.instanceId
        )
      );
      expect(end.success, end.error).toBe(true);
      const events = session.getPublicEventsSince(0);
      expect(JSON.stringify(events)).not.toContain('private-');
      const item = formatPublicBattleLogEvents(events, { ...formatOptions, filter: 'KEY' }).find(
        (i) => i.effectSummary
      );
      expect(item?.detail).toContain(cost);
      expect(item?.effectSummary).toMatchObject({
        sourceActionLabel: '起动',
        sourceOrientationCost: orientation,
        discardedCostCards: [],
        draw: {
          count: 1,
          discardedCards: [{ publicObjectId: createPublicObjectId(chosen.instanceId) }],
        },
      });
    }
  );

  it('records returned energy only after choosing to pay, without revealing the draw', () => {
    const { session, confirm } = setup(
      {
        abilityId: SP_BP7_026_LIVE_START_RETURN_ONE_ENERGY_REN_DRAW_TWO_DISCARD_ONE_ABILITY_ID,
        baseCardCode: 'PL!SP-bp7-026',
      },
      1,
      3,
      'return-energy'
    );
    const choose = (option?: string) =>
      session.executeCommand(
        createConfirmEffectStepCommand(
          controller,
          session.state!.activeEffect!.id,
          undefined,
          undefined,
          undefined,
          option
        )
      );
    expect(choose().success).toBe(true);
    expect(
      session.getPublicEventsSince(0).filter((event) => event.type === 'CardEffectSummary')
    ).toEqual([]);
    expect(choose('activate').success).toBe(true);
    const done = confirm(['old-a']);
    expect(done.draw?.energyCost).toEqual({ kind: 'RETURN_ENERGY', count: 1 });
    expect(JSON.stringify(session.getPublicEventsSince(0))).not.toContain('secret-');
  });

  it.each([true, false])(
    'distinguishes a relay draw from automatic no-hand completion (relay %s)',
    (relay) => {
      const { session } = setup(
        {
          abilityId: PL_PB1_017_ON_ENTER_WAIT_SELF_DRAW_DISCARD_UNLESS_PRINTEMPS_RELAY_ABILITY_ID,
          baseCardCode: 'PL!-pb1-017',
        },
        0,
        relay ? 2 : 0,
        relay ? 'relay' : undefined
      );
      const choose = (option?: string) =>
        session.executeCommand(
          createConfirmEffectStepCommand(
            controller,
            session.state!.activeEffect!.id,
            undefined,
            undefined,
            undefined,
            option
          )
        );
      expect(choose().success).toBe(true);
      expect(choose('WAIT_SOURCE').success).toBe(true);
      const events = session.getPublicEventsSince(0);
      expect(JSON.stringify(events)).not.toContain('secret-');
      const key = formatPublicBattleLogEvents(events, { ...formatOptions, filter: 'KEY' }).filter(
        (item) => item.effectSummary
      );
      expect(key).toHaveLength(1);
      expect(key[0].effectSummary).toMatchObject({
        kind: relay ? 'DRAW' : 'DRAW_THEN_DISCARD',
        summaryStatus: 'COMPLETED',
        sourceOrientationCost: 'WAITING',
        draw: { count: relay ? 1 : 0 },
      });
    }
  );

  it.each(drawThenDiscardLogCases)(
    'reports only public results for $baseCardCode ($abilityId)',
    (row) => {
      const { session, hand, deck, confirm } = setup(row);
      const { baseCardCode, abilityId, drawCount, discardCount, sourceActionLabel } = row;
      const started = confirm();
      const afterDraw = [...hand, ...deck.slice(0, drawCount)].map((card) => card.instanceId);
      expect(session.state!.players[1].hand.cardIds).toEqual(afterDraw);
      expect(started.summaryId).toMatch(/\S/);
      const shared = {
        abilityId,
        effectKind: 'DRAW_THEN_DISCARD',
        actorSeat: 'SECOND',
        sourceActionLabel,
        sourceCard: { publicObjectId: createPublicObjectId('source'), cardCode: baseCardCode },
        summaryId: started.summaryId,
      };
      const counts = { requestedCount: drawCount, actualCount: drawCount };
      expect(started).toMatchObject({
        ...shared,
        summaryStatus: 'STARTED',
        draw: { ...counts, discard: { requestedCount: discardCount, actualCount: 0, cards: [] } },
      });

      // 反向选择原有手牌，验证按选定顺序公示，并保证新抽到的牌始终保密。
      const discarded = hand.slice(0, discardCount).reverse();
      const discardedIds = discarded.map((card) => card.instanceId);
      const completed = confirm(discardedIds);
      expect(session.state!.players[1].hand.cardIds).toEqual(
        afterDraw.filter((id) => !discardedIds.includes(id))
      );
      expect(completed).toMatchObject({
        ...shared,
        summaryStatus: 'COMPLETED',
        draw: {
          ...counts,
          discard: {
            requestedCount: discardCount,
            actualCount: discardCount,
            cards: discarded.map((card) => ({
              publicObjectId: createPublicObjectId(card.instanceId),
              cardCode: card.data.cardCode,
            })),
          },
        },
      });
    }
  );
});
