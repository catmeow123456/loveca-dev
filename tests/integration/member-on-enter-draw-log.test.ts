import { describe, expect, it } from 'vitest';
import { createPlayMemberToSlotCommand } from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import {
  createCardInstance,
  createHeartRequirement,
  type MemberCardData,
  type LiveCardData,
} from '../../src/domain/entities/card';
import { registerCards, updatePlayer, type GameState } from '../../src/domain/entities/game';
import {
  addCardToStatefulZone,
  addCardToZone,
  placeCardInSlot,
} from '../../src/domain/entities/zone';
import { createPublicObjectId } from '../../src/online/projector';
import { CardType, GamePhase, SlotPosition, SubPhase } from '../../src/shared/types/enums';
import {
  memberOnEnterDrawLogCases,
  type EnterDrawSetup,
} from '../helpers/member-on-enter-draw-log-cases';

const owner = 'p1';

function member(id: string, props: Partial<MemberCardData> = {}) {
  const data: MemberCardData = {
    cardCode: id,
    name: id,
    cardType: CardType.MEMBER,
    cost: 4,
    blade: 1,
    hearts: [],
    ...props,
  };
  return createCardInstance(data, owner, id);
}

function play(baseCardCode: string, setup: EnterDrawSetup = {}, deckSize = 3) {
  const session = createGameSession();
  const initial = session.createGame('enter-draw-log', owner, 'P1', 'p2', 'P2');
  const unitName = setup.stage === 'A・ZU・NA' ? setup.stage : undefined;
  const source = member('source', { cardCode: baseCardCode + '-R', unitName });
  const left = member('left', {
    cost: setup.stage === '高费用' ? 13 : 9,
    unitName: setup.stage === '5yncri5e!' ? setup.stage : unitName,
    groupNames: setup.stage === 'Aqours' || setup.stage === '蓮ノ空' ? [setup.stage] : [],
    name: setup.stage === '米女メイ' ? setup.stage : 'left',
  });
  const right = member('right', { unitName });
  const energy = Array.from({ length: setup.energy ?? 0 }, (_, i) =>
    createCardInstance(
      { cardCode: 'E', cardType: CardType.ENERGY, name: 'E' },
      owner,
      'energy-' + i
    )
  );
  const success: LiveCardData = {
    cardType: CardType.LIVE,
    cardCode: 'L',
    name: 'L',
    score: setup.successScore ?? 0,
    requirements: createHeartRequirement({}),
  };
  const live = createCardInstance(success, owner, 'success');
  const waiting = Array.from({ length: setup.waiting ?? 0 }, (_, i) =>
    member('recycled-instance-' + i, { cardCode: 'RECYCLED-PRINT-' + i })
  );
  const deck = Array.from({ length: deckSize }, (_, i) =>
    member('private-instance-' + i, { cardCode: 'PRIVATE-PRINT-' + i })
  );

  const state = registerCards(initial, [source, left, right, live, ...energy, ...waiting, ...deck]);
  const ready = updatePlayer(state, owner, (player) => {
    let slots = player.memberSlots;
    if (setup.stage) slots = placeCardInSlot(slots, SlotPosition.LEFT, left.instanceId);
    if (unitName) slots = placeCardInSlot(slots, SlotPosition.RIGHT, right.instanceId);
    return {
      ...player,
      memberSlots: slots,
      hand: addCardToZone(player.hand, source.instanceId),
      mainDeck: { ...player.mainDeck, cardIds: deck.map((card) => card.instanceId) },
      energyZone: energy.reduce(
        (zone, card) => addCardToStatefulZone(zone, card.instanceId),
        player.energyZone
      ),
      successZone: setup.successScore
        ? addCardToZone(player.successZone, live.instanceId)
        : player.successZone,
      waitingRoom: { ...player.waitingRoom, cardIds: waiting.map((card) => card.instanceId) },
    };
  });
  (session as unknown as { authorityState: GameState }).authorityState = {
    ...ready,
    currentPhase: GamePhase.MAIN_PHASE,
    currentSubPhase: SubPhase.NONE,
    activePlayerIndex: 0,
  };
  session.setManualOperationMode('FREE');
  const before = session.getCurrentPublicEventSeq();
  const result = session.executeCommand(
    createPlayMemberToSlotCommand(owner, source.instanceId, SlotPosition.CENTER, { freePlay: true })
  );
  expect(result.success, result.error).toBe(true);
  const events = session.getPublicEventsSince(before);
  expect(JSON.stringify(events)).not.toMatch(/PRIVATE-PRINT-|private-instance-/);
  return {
    source,
    events,
    hand: session.state!.players[0].hand.cardIds,
    summaries: events.filter((event) => event.type === 'CardEffectSummary'),
  };
}

describe('member on-enter draw public log', () => {
  it.each(memberOnEnterDrawLogCases)(
    'reports only the actual draw count for $baseCardCode',
    ({ baseCardCode, abilityId, drawCount, setup }) => {
      const { source, summaries, hand } = play(baseCardCode, setup);
      expect(hand).toHaveLength(drawCount);
      expect(summaries).toMatchObject([
        {
          abilityId,
          effectKind: 'DRAW',
          summaryStatus: 'COMPLETED',
          actorSeat: 'FIRST',
          sourceCard: {
            publicObjectId: createPublicObjectId(source.instanceId),
            cardCode: source.data.cardCode,
          },
          sourceActionLabel: '登场',
        },
      ]);
      expect(summaries[0]?.draw).toEqual({ requestedCount: drawCount, actualCount: drawCount });
    }
  );

  it.each([
    ['PL!SP-PR-003', { energy: 6 }],
    ['PL!S-bp7-002', {}],
    ['PL!HS-bp2-017', { waiting: 9 }],
    ['PL!SP-sd1-001', { energy: 5 }],
  ] as const)('omits a draw that was not requested for %s', (code, setup) => {
    const { summaries, hand } = play(code, setup);
    expect(hand).toEqual([]);
    expect(summaries).toEqual([]);
  });

  it('does not identify the cards drawn from a freshly shuffled waiting room', () => {
    const { events, summaries, hand } = play('PL!N-sd2-010', { waiting: 4 }, 0);
    expect(hand).toHaveLength(2);
    expect(events.some((event) => event.type === 'DeckRefreshed')).toBe(true);
    expect(summaries).toMatchObject([
      { effectKind: 'DRAW', draw: { requestedCount: 2, actualCount: 2 } },
    ]);
    // 只列出洗回后仍留在牌堆的卡，也能反推出被抽走的两张。
    expect(JSON.stringify(events)).not.toMatch(/recycled-instance-|RECYCLED-PRINT-/);
  });

  it.each([
    ['PL!N-sd2-010', {}, 0, 2, 0],
    ['PL!SP-sd1-001', { energy: 12 }, 1, 2, 1],
    ['PL!SP-sd1-001', { energy: 11 }, 3, 1, 1],
    ['PL!SP-bp1-008', {}, 3, 1, 1],
  ] as const)(
    'distinguishes requested and actual quantities for %s (%o, deck %i)',
    (code, setup, deckSize, requestedCount, actualCount) => {
      const { summaries, hand } = play(code, setup, deckSize);
      expect(hand).toHaveLength(actualCount);
      expect(summaries).toMatchObject([
        { effectKind: 'DRAW', draw: { requestedCount, actualCount } },
      ]);
    }
  );
});
