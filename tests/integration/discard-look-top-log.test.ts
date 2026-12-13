import { describe, expect, it } from 'vitest';
import { formatPublicBattleLogEvents } from '../../client/src/lib/publicBattleLogFormatter';
import { HS_SD1_002_LIVE_START_DISCARD_TWO_LOOK_TOP_MEMBER_HAND_GAIN_HEART_BLADE_ABILITY_ID } from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionById } from '../../src/application/card-effects/definitions/lookup';
import { startConfirmOnlyPendingAbilityEffect } from '../../src/application/card-effects/runtime/active-effect';
import {
  createAutoAdvancePublicRevealCommand,
  createConfirmEffectStepCommand,
  createPlayMemberToSlotCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import {
  createCardInstance,
  createHeartIcon,
  createHeartRequirement,
  type MemberCardData,
  type LiveCardData,
} from '../../src/domain/entities/card';
import {
  registerCards,
  updatePlayer,
  type GameState,
  type PendingAbilityState,
} from '../../src/domain/entities/game';
import { placeCardInSlot } from '../../src/domain/entities/zone';
import { createPublicObjectId } from '../../src/online/projector';
import type { PublicEvent, Seat } from '../../src/online/types';
import { GAME_STATE_SCHEMA_VERSION } from '../../src/server/services/replay-constants';
import {
  rehydrateAuthorityGameState,
  serializeReplayPayload,
} from '../../src/server/services/replay-payload-serialization';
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
import { discardLookTopLogCases } from '../helpers/discard-look-top-log-cases';
import { expectInspectionView } from '../helpers/inspection-view';

const owner = 'p1';
const other = 'p2';
type Case = (typeof discardLookTopLogCases)[number];
const privateCase = discardLookTopLogCases.find((c) => c.baseCardCode === 'PL!-sd1-011')!;
const publicCase = discardLookTopLogCases.find((c) => c.baseCardCode === 'PL!-sd1-015')!;

function setup(
  c: Case,
  options: {
    deckSize?: number;
    waiting?: number;
    noTargets?: boolean;
    waived?: boolean;
    second?: boolean;
    liveStart?: boolean;
  } = {}
) {
  let now = 10000;
  const session = createGameSession({ now: () => now });
  const initial = options.second
    ? session.createGame('inspect-log', other, 'P2', owner, 'P1')
    : session.createGame('inspect-log', owner, 'P1', other, 'P2');
  const code = c.baseCardCode + '-R';
  function card(id: string, live = false, cardCode = id) {
    const common = { cardCode, name: id, groupNames: c.group ? [c.group] : [], unitName: c.unit };
    const data: LiveCardData | MemberCardData = live
      ? {
          ...common,
          cardType: CardType.LIVE,
          score: 3,
          requirements: createHeartRequirement({ [HeartColor.GREEN]: 1 }),
        }
      : {
          ...common,
          cardType: CardType.MEMBER,
          cost: 4,
          blade: 1,
          hearts: [HeartColor.GREEN, HeartColor.RED, HeartColor.BLUE].map((color) =>
            createHeartIcon(color, 2)
          ),
        };
    return createCardInstance(data, owner, id);
  }
  const source = card('source', false, code);
  const cost = card('cost-card', true, 'COST-PRINT');
  const hand = card('unplayed-hand');
  const waiting = Array.from({ length: options.waiting ?? 0 }, (_, i) => card('recycled-' + i));
  const deck = Array.from({ length: options.deckSize ?? c.count + 2 }, (_, i) =>
    card('secret-top-' + i, options.noTargets || c.live, 'PRIVATE-PRINT-' + i)
  );
  const registered = registerCards(initial, [source, cost, hand, ...waiting, ...deck]);
  const pending = options.waived || options.liveStart;
  const ready = updatePlayer(registered, owner, (player) => ({
    ...player,
    memberSlots: pending
      ? placeCardInSlot(player.memberSlots, SlotPosition.CENTER, source.instanceId)
      : player.memberSlots,
    hand: {
      ...player.hand,
      cardIds: [
        ...(pending ? [] : [source.instanceId]),
        ...(options.waived ? [] : [cost.instanceId]),
        hand.instanceId,
      ],
    },
    mainDeck: { ...player.mainDeck, cardIds: deck.map((k) => k.instanceId) },
    waitingRoom: { ...player.waitingRoom, cardIds: waiting.map((k) => k.instanceId) },
  }));
  let game: GameState = {
    ...ready,
    currentPhase: GamePhase.MAIN_PHASE,
    currentSubPhase: SubPhase.NONE,
    currentTurnType: options.second ? TurnType.SECOND_PLAYER_TURN : TurnType.FIRST_PLAYER_TURN,
    activePlayerIndex: options.second ? 1 : 0,
  };
  if (pending) {
    const ability: PendingAbilityState = {
      id: 'pending',
      abilityId: c.abilityId,
      sourceCardId: source.instanceId,
      controllerId: owner,
      mandatory: true,
      timingId: options.liveStart
        ? TriggerCondition.ON_LIVE_START
        : TriggerCondition.ON_ENTER_STAGE,
      eventIds: [],
      sourceSlot: SlotPosition.CENTER,
      ...(options.waived
        ? {
            onEnterInvocation: {
              definitionSourceCardCode: code,
              waiveActivationCosts: true,
              grantId: 'copy',
            },
          }
        : {}),
    };
    game = startConfirmOnlyPendingAbilityEffect(
      { ...game, pendingAbilities: [ability] },
      {
        ability,
        effectText: getCardAbilityDefinitionById(c.abilityId).effectText,
        orderedResolution: false,
      }
    );
  }
  session.restoreRuntimeState({ authorityState: game, currentPublicSeq: 0 });
  session.setManualOperationMode('FREE');
  if (!pending) {
    const play = session.executeCommand(
      createPlayMemberToSlotCommand(owner, source.instanceId, SlotPosition.CENTER, {
        freePlay: true,
      })
    );
    expect(play.success, play.error).toBe(true);
  }
  const before = session.getCurrentPublicEventSeq();
  function confirm(ids: string[] = []) {
    const result = session.executeCommand(
      createConfirmEffectStepCommand(
        owner,
        session.state!.activeEffect!.id,
        ids.length === 1 ? ids[0] : undefined,
        undefined,
        undefined,
        undefined,
        ids.length > 1 ? ids : undefined
      )
    );
    expect(result.success, result.error).toBe(true);
  }
  function advance() {
    const effect = session.state!.activeEffect!;
    now = effect.publicRevealAutoAdvanceAt!;
    const result = session.executeCommand(
      createAutoAdvancePublicRevealCommand(other, effect.id, now, effect.publicRevealGeneration!)
    );
    expect(result.success, result.error).toBe(true);
  }
  const events = () => session.getPublicEventsSince(before);
  const summaries = () => events().filter((e) => e.type === 'CardEffectSummary');
  const start = () => confirm(options.waived ? [] : [cost.instanceId]);
  return { session, confirm, advance, events, summaries, start, deck, cost };
}

function format(
  events: readonly PublicEvent[],
  viewerSeat: Seat | null = 'SECOND',
  filter: 'KEY' | 'ALL' = 'KEY'
) {
  return formatPublicBattleLogEvents(events, {
    viewerSeat,
    getCardData: () => undefined,
    getSeatLabel: (seat) => seat,
    filter,
  });
}

describe('discard, inspect and select public logs', () => {
  it('completes the same inspection when a custom LIVE start handler applies a bonus', () => {
    const c = {
      baseCardCode: 'PL!HS-sd1-002',
      abilityId: HS_SD1_002_LIVE_START_DISCARD_TWO_LOOK_TOP_MEMBER_HAND_GAIN_HEART_BLADE_ABILITY_ID,
      count: 5,
      group: '蓮ノ空女学院スクールアイドルクラブ',
    };
    const { session, confirm, summaries, events, advance } = setup(c, { liveStart: true });
    confirm();
    confirm(['cost-card', 'unplayed-hand']);
    const [started] = summaries();
    expect(started).toMatchObject({
      effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
      abilityId: c.abilityId,
      sourceActionLabel: 'LIVE开始',
      summaryStatus: 'STARTED',
      actualInspectedCount: 5,
    });
    expect(started?.discardedCostCards).toHaveLength(2);
    const id = session.state!.inspectionZone.cardIds[0]!;
    confirm([id]);
    expect(summaries()).toHaveLength(1);
    advance();
    expect(session.state!.liveResolution.liveModifiers).toHaveLength(2);
    expect(summaries()[1]).toMatchObject({
      sourceActionLabel: 'LIVE开始',
      summaryStatus: 'COMPLETED',
      summaryId: started!.summaryId,
      selectedCards: [{ publicObjectId: createPublicObjectId(id) }],
      waitingRoomCardCount: 4,
    });
    expect(format(events()).flatMap((item) => item.eventIds)).toEqual([summaries()[1]!.eventId]);
  });

  it('does not inspect on decline and rejects the other seat or an uninspected target', () => {
    const skipped = setup(privateCase);
    skipped.confirm();
    expect(skipped.summaries()).toEqual([]);
    expect(skipped.session.state!.inspectionZone.cardIds).toEqual([]);
    const { session, start, summaries, deck } = setup(publicCase);
    start();
    const effect = session.state!.activeEffect!;
    const before = session.getCurrentPublicEventSeq();
    for (const [actor, id] of [
      [other, deck[0]!.instanceId],
      [owner, deck.at(-1)!.instanceId],
    ] as const) {
      const invalid = session.executeCommand(createConfirmEffectStepCommand(actor, effect.id, id));
      expect(invalid.success).toBe(false);
    }
    expect(session.getPublicEventsSince(before)).toEqual([]);
    expect(summaries()).toHaveLength(1);
    expect(session.state!.activeEffect?.id).toBe(effect.id);
  });

  it('keeps absence of targets indistinguishable from taking none in the opposing selection view and summary', () => {
    const skip = setup(publicCase);
    const empty = setup(publicCase, { noTargets: true });
    for (const c of [skip, empty]) c.start();
    expect(skip.session.getPlayerViewState(owner)!.activeEffect?.selectableObjectIds).toHaveLength(
      publicCase.count
    );
    expect(empty.session.getPlayerViewState(owner)!.activeEffect?.selectableObjectIds).toEqual([]);
    const opponentPrompt = (c: typeof skip) => {
      const { id, ...visible } = c.session.getPlayerViewState(other)!.activeEffect!;
      return visible;
    };
    expect(opponentPrompt(empty)).toEqual(opponentPrompt(skip));
    for (const c of [skip, empty]) {
      c.confirm();
      expect(c.summaries()[1]).toMatchObject({
        noSelectedCards: true,
        hiddenSelectedCardCount: 0,
        selectedCards: [],
        waitingRoomCardCount: publicCase.count,
      });
      expect(format(c.events())[0]?.detail).not.toMatch(/合法|符合|放弃/);
    }
    expect(format(empty.events())[0]?.detail).toEqual(format(skip.events())[0]?.detail);
  });

  it('does not link a shuffled cost or recycled cards to anonymous inspection backs or the remaining deck', () => {
    const { session, start, events, confirm, summaries } = setup(privateCase, {
      deckSize: 1,
      waiting: 6,
    });
    start();
    expect(events().some((e) => e.type === 'DeckRefreshed')).toBe(true);
    expect(JSON.stringify([events(), session.getPlayerViewState(other)])).not.toMatch(
      /cost-card|COST-PRINT|recycled-/
    );
    const pick = session.state!.inspectionZone.cardIds.find((id) => id.startsWith('recycled-'))!;
    expect(pick).toBeTruthy();
    confirm([pick]);
    expect(summaries()[1]).toMatchObject({
      hiddenDiscardedCostCardCount: 1,
      discardedCostCards: [],
      hiddenSelectedCardCount: 1,
      selectedCards: [],
    });
    expect(JSON.stringify([events(), session.getPlayerViewState(other)])).not.toContain(pick);
  });

  it('uses the short inspection count and persists the hidden cost when that same card returns to hand', () => {
    const { session, start, events, confirm, summaries, cost } = setup(privateCase, {
      deckSize: 1,
    });
    start();
    expect(session.state!.inspectionZone.cardIds).toContain(cost.instanceId);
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
    expect(JSON.stringify(session.getPlayerViewState(other))).not.toContain(cost.instanceId);
    confirm([cost.instanceId]);
    const [started, done] = summaries();
    expect(done).toMatchObject({
      summaryId: started!.summaryId,
      actualInspectedCount: 2,
      requestedInspectCount: 3,
      hiddenDiscardedCostCardCount: 1,
      hiddenSelectedCardCount: 1,
      waitingRoomCardCount: 1,
    });
    expect(JSON.stringify(events())).not.toMatch(/cost-card|COST-PRINT/);
    expect(format(events()).find((item) => item.effectSummary)?.detail).toContain(
      '检视卡组顶 2 张（原定 3 张）'
    );
  });

  it.each([0, 6])('does not invent costs on a waived invocation with %i cards', (deckSize) => {
    const { session, start, summaries, confirm, events } = setup(privateCase, {
      deckSize,
      waived: true,
    });
    start();
    if (deckSize) confirm([session.state!.inspectionZone.cardIds[0]!]);
    expect(summaries()).toHaveLength(deckSize ? 2 : 1);
    expect(summaries().at(-1)).toMatchObject({
      activationCostWaived: true,
      discardedCostCards: [],
      hiddenDiscardedCostCardCount: 0,
      actualInspectedCount: deckSize ? 3 : 0,
      summaryStatus: 'COMPLETED',
      noSelectedCards: !deckSize,
    });
    expect(format(events())[0]?.detail).toContain('免付发动费用');
    expect(
      events().some((e) => e.type === 'CardMovedPublic' && e.from?.zone === ZoneType.HAND)
    ).toBe(false);
  });

  it('keeps the second seat as actor, preserving nearby moves even across a long selection', () => {
    const { session, start, confirm, events, summaries, advance } = setup(publicCase, {
      second: true,
    });
    start();
    expect(JSON.stringify(session.getPlayerViewState(other))).not.toMatch(
      /secret-top-|PRIVATE-PRINT-/
    );
    confirm([session.state!.inspectionZone.cardIds[0]!]);
    advance();
    const [started, done] = summaries();
    expect(done?.actorSeat).toBe('SECOND');
    const move = events().find(
      (e) => e.type === 'CardMovedPublic' && e.to?.zone === ZoneType.HAND
    )!;
    if (move.type !== 'CardMovedPublic') throw new Error('missing hand movement');
    expect(move.actorSeat).toBe('SECOND');
    const neighbors = [
      { inspectionSummaryId: undefined },
      { inspectionSummaryId: 'other-batch' },
      { actorSeat: 'FIRST' as const },
      { matchId: 'other-match' },
    ].map((changes, i) => ({
      ...move,
      ...changes,
      seq: move.seq + i + 1,
      eventId: 'neighbor-' + i,
    }));
    const distant = { ...done!, seq: done!.seq + 150 };
    const open = { ...started!, summaryId: 'still-open', eventId: 'open' };
    const key = format(
      [...events().filter((e) => e.eventId !== done!.eventId), open, ...neighbors, distant],
      'FIRST'
    );
    expect(key.flatMap((item) => item.eventIds)).toEqual([
      'open',
      ...neighbors.map((n) => n.eventId),
      done!.eventId,
    ]);
  });

  it.each(discardLookTopLogCases)(
    'projects the actual inspection from both seats for $baseCardCode',
    (c) => {
      const { session, confirm, advance, events, summaries, start, cost } = setup(c);
      start();
      const [started] = summaries();
      expect(started?.summaryId).toBeTruthy();
      const common = {
        actorSeat: 'FIRST',
        effectKind: 'DISCARD_LOOK_TOP_SELECT_TO_HAND',
        abilityId: c.abilityId,
        summaryId: started!.summaryId,
        sourceActionLabel: '登场',
        sourceCard: { cardCode: c.baseCardCode + '-R' },
        discardedCostCards: [{ publicObjectId: createPublicObjectId(cost.instanceId) }],
        hiddenDiscardedCostCardCount: 0,
        requestedInspectCount: c.count,
        actualInspectedCount: c.count,
      };
      expect(started).toMatchObject({
        ...common,
        summaryStatus: 'STARTED',
        selectedCards: [],
        hiddenSelectedCardCount: 0,
        noSelectedCards: false,
      });
      const own = session.getPlayerViewState(owner)!;
      const opponent = session.getPlayerViewState(other)!;
      const inspected = session.state!.inspectionZone.cardIds;
      expect(inspected).toHaveLength(c.count);
      expect(own.activeEffect?.inspectionObjectIds).toEqual(inspected.map(createPublicObjectId));
      expect(own.activeEffect?.selectableObjectIds).toEqual(inspected.map(createPublicObjectId));
      expectInspectionView(own, inspected);
      expectInspectionView(opponent, inspected);
      expect(opponent.activeEffect?.selectableObjectIds).toBeUndefined();
      expect(JSON.stringify([opponent, events()])).not.toMatch(
        /secret-top-|PRIVATE-PRINT-|unplayed-hand/
      );
      expect(format(events()).flatMap((i) => i.eventIds)).toEqual([started!.eventId]);
      const chosen = inspected.slice(0, c.take ?? 1).reverse();
      const remainder = inspected.filter((id) => !chosen.includes(id));
      confirm(chosen);
      if (!c.privateTake) {
        expect(summaries()).toHaveLength(1);
        const reveal = session.getPlayerViewState(other)!;
        expectInspectionView(reveal, inspected, chosen);
        for (const id of remainder) expect(JSON.stringify([reveal, events()])).not.toContain(id);
        advance();
      }
      expect(session.state!.players[0].hand.cardIds).toEqual(['unplayed-hand', ...chosen]);
      expect(session.state!.players[0].waitingRoom.cardIds).toEqual([
        cost.instanceId,
        ...remainder,
      ]);
      const done = summaries()[1]!;
      expect(done).toMatchObject({
        ...common,
        summaryStatus: 'COMPLETED',
        hiddenSelectedCardCount: c.privateTake ? chosen.length : 0,
        selectedCards: c.privateTake
          ? []
          : chosen.map((id) => ({ publicObjectId: createPublicObjectId(id) })),
        noSelectedCards: false,
        waitingRoomCardCount: remainder.length,
      });
      const moves = events().filter((e) => e.type === 'CardMovedPublic');
      expect(moves.every((m) => m.inspectionSummaryId === done.summaryId)).toBe(true);
      expect(moves.filter((m) => m.to?.zone === ZoneType.INSPECTION_ZONE)).toMatchObject([
        { count: c.count },
      ]);
      expect(
        moves
          .filter(
            (m) => m.from?.zone === ZoneType.INSPECTION_ZONE && m.to?.zone === ZoneType.WAITING_ROOM
          )
          .map((m) => m.card?.publicObjectId)
      ).toEqual(remainder.map(createPublicObjectId));
      if (c.privateTake) {
        expect(moves.filter((m) => m.to?.zone === ZoneType.HAND)).toMatchObject([
          { count: chosen.length },
        ]);
        expect(JSON.stringify([events(), session.getPlayerViewState(other)])).not.toMatch(
          /secret-top-0|PRIVATE-PRINT-0|unplayed-hand/
        );
        expect(
          session.getPlayerViewState(owner)!.objects[createPublicObjectId(chosen[0]!)]?.surface
        ).toBe('FRONT');
      }
      for (const seat of ['FIRST', 'SECOND', null] as const) {
        const key = format(events(), seat);
        expect(key.flatMap((item) => item.eventIds)).toEqual([done.eventId]);
        const all = format(events(), seat, 'ALL');
        expect(all.flatMap((item) => item.eventIds)).toContain(started!.eventId);
        if (c.privateTake)
          expect(JSON.stringify([key, all])).not.toMatch(/secret-top-0|PRIVATE-PRINT-0/);
      }
    }
  );
});
