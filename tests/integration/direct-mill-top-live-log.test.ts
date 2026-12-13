import { describe, expect, it } from 'vitest';
import {
  ABILITY_ORDER_SELECTION_ID,
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  HS_PB1_027_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FOUR_IF_CERISE_MEMBER_ABILITY_ID,
  N_BP7_031_LIVE_SUCCESS_MILL_TOP_THREE_ABILITY_ID,
  N_BP8_011_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FIVE_ABILITY_ID,
} from '../../src/application/card-effects/ability-ids';
import { createConfirmEffectStepCommand } from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import {
  createCardInstance,
  createDefaultCardState,
  createHeartRequirement,
  type LiveCardData,
  type MemberCardData,
} from '../../src/domain/entities/card';
import {
  emitGameEvent,
  registerCards,
  updatePlayer,
  type GameState,
} from '../../src/domain/entities/game';
import { placeCardInSlot } from '../../src/domain/entities/zone';
import { createLiveSuccessEvent } from '../../src/domain/events/game-events';
import { createPublicObjectId } from '../../src/online/projector';
import { CardType, HeartColor, SlotPosition, TriggerCondition } from '../../src/shared/types/enums';
import { advancePublicRevealDwellIfNeeded } from '../helpers/public-card-selection-confirmation';

const controller = 'p2';
const treasure = {
  sourceId: 'treasure',
  cardCode: 'PL!N-bp7-031-L',
  abilityId: N_BP7_031_LIVE_SUCCESS_MILL_TOP_THREE_ABILITY_ID,
  count: 3,
  optional: false,
};
const yume = {
  sourceId: 'yume',
  cardCode: 'PL!HS-pb1-027-L',
  abilityId: HS_PB1_027_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FOUR_IF_CERISE_MEMBER_ABILITY_ID,
  count: 4,
  optional: true,
};
const mia = {
  sourceId: 'mia',
  cardCode: 'PL!N-bp8-011-P',
  abilityId: N_BP8_011_LIVE_SUCCESS_OPTIONAL_MILL_TOP_FIVE_ABILITY_ID,
  count: 5,
  optional: true,
};

function live(source: { cardCode: string; sourceId: string }, name: string, score: number) {
  const data: LiveCardData = {
    cardCode: source.cardCode,
    name,
    score,
    cardType: CardType.LIVE,
    requirements: createHeartRequirement({ [HeartColor.PINK]: 1 }),
  };
  return createCardInstance(data, controller, source.sourceId);
}

function member(id: string, cardCode: string, unitName?: string) {
  const data: MemberCardData = {
    cardCode,
    name: id,
    unitName,
    cardType: CardType.MEMBER,
    cost: 4,
    blade: 1,
    hearts: [],
  };
  return createCardInstance(data, controller, id);
}

// 让两张 LIVE 和一张舞台成员同时入队，强制与可选效果都从真实的排序命令开始结算。
function setup(options: { deckSize?: number; noCerise?: boolean; staleSource?: boolean } = {}) {
  const session = createGameSession();
  session.createGame('live-mill-log', 'p1', 'P1', controller, 'P2');
  const lives = [live(treasure, 'Like a Treasure', 5), live(yume, 'ユメワズライ', 1)];
  const liveIds = lives.map((card) => card.instanceId);
  const stage = [
    member(mia.sourceId, mia.cardCode),
    member('support', 'TEST-support', 'スリーズブーケ'),
  ];
  const deck = Array.from({ length: options.deckSize ?? 6 }, (_, i) =>
    member('top-' + i, 'TEST-' + i)
  );
  const deckIds = deck.map((card) => card.instanceId);
  let state = registerCards(session.state!, [...stage, ...lives, ...deck]);
  state = updatePlayer(state, controller, (player) => {
    const withMia = placeCardInSlot(player.memberSlots, SlotPosition.CENTER, mia.sourceId);
    return {
      ...player,
      mainDeck: { ...player.mainDeck, cardIds: deckIds },
      memberSlots: options.noCerise
        ? withMia
        : placeCardInSlot(withMia, SlotPosition.LEFT, 'support'),
      liveZone: {
        ...player.liveZone,
        cardIds: liveIds,
        cardStates: new Map(liveIds.map((id) => [id, createDefaultCardState()])),
      },
    };
  });
  const event = createLiveSuccessEvent(controller, liveIds, 6);
  state = enqueueTriggeredCardEffects(
    emitGameEvent(state, event),
    [TriggerCondition.ON_LIVE_SUCCESS],
    {
      liveSuccessEvents: [event],
    }
  );
  if (options.staleSource) {
    state = updatePlayer(state, controller, (player) => ({
      ...player,
      liveZone: {
        ...player.liveZone,
        cardIds: [yume.sourceId],
        cardStates: new Map([[yume.sourceId, createDefaultCardState()]]),
      },
      waitingRoom: { ...player.waitingRoom, cardIds: [treasure.sourceId] },
    }));
  }
  (session as unknown as { authorityState: GameState }).authorityState =
    resolvePendingCardEffects(state).gameState;
  expect(session.state!.activeEffect?.abilityId).toBe(ABILITY_ORDER_SELECTION_ID);
  const before = session.getCurrentPublicEventSeq();
  const summaries = () =>
    session.getPublicEventsSince(before).filter((event) => event.type === 'CardEffectSummary');
  function confirm(cardId?: string, optionId?: string) {
    const result = session.executeCommand(
      createConfirmEffectStepCommand(
        controller,
        session.state!.activeEffect!.id,
        cardId,
        undefined,
        undefined,
        optionId
      )
    );
    expect(result.success, result.error).toBe(true);
  }
  return { session, deck, deckIds, summaries, confirm };
}

describe('LIVE success direct mill public log', () => {
  it.each([
    { source: treasure, deckSize: 6, refreshCount: 0 },
    { source: yume, deckSize: 6, refreshCount: 0 },
    // 米娅送入休息室的第 5 张必然来自刚更新的 4 张卡，移动次数和公开卡数不同。
    { source: mia, deckSize: 4, refreshCount: 1 },
  ])(
    'reports $source.cardCode once when the mill executes',
    ({ source, deckSize, refreshCount }) => {
      const { session, deck, summaries, confirm } = setup({ deckSize });
      confirm(source.sourceId);
      if (source.optional) {
        expect(session.state!.activeEffect).toMatchObject({
          abilityId: source.abilityId,
          canSkipSelection: true,
        });
        expect(summaries()).toEqual([]);
        confirm(undefined, 'activate');
      }
      const revealed = deck.slice(0, source.count);
      expect(session.state!.activeEffect?.revealedCardIds).toEqual(
        revealed.map((card) => card.instanceId)
      );
      expect(summaries()).toMatchObject([
        {
          abilityId: source.abilityId,
          effectKind: 'DIRECT_MILL_TOP',
          summaryStatus: 'COMPLETED',
          sourceActionLabel: 'LIVE成功',
          actorSeat: 'SECOND',
          sourceCard: {
            publicObjectId: createPublicObjectId(source.sourceId),
            cardCode: source.cardCode,
          },
          requestedMillCount: source.count,
          waitingRoomCardCount: source.count,
          refreshCount,
          movementBatchId: expect.stringMatching(/\S/),
          milledCards: revealed.map((card) => ({
            publicObjectId: createPublicObjectId(card.instanceId),
            cardCode: card.data.cardCode,
          })),
        },
      ]);
      expect(advancePublicRevealDwellIfNeeded(session)?.success).toBe(true);
      expect(summaries()).toHaveLength(1);
    }
  );

  it('separates two mills by the same controller during one LIVE success', () => {
    const { session, deckIds, summaries, confirm } = setup({ deckSize: 8 });
    confirm(treasure.sourceId);
    expect(advancePublicRevealDwellIfNeeded(session)?.success).toBe(true);
    expect(session.state!.activeEffect?.abilityId).toBe(ABILITY_ORDER_SELECTION_ID);
    confirm(yume.sourceId);
    expect(summaries()).toHaveLength(1);
    confirm(undefined, 'activate');
    const batches = summaries();
    expect(batches.map((event) => event.abilityId)).toEqual([treasure.abilityId, yume.abilityId]);
    expect(batches[0].movementBatchId).not.toBe(batches[1].movementBatchId);
    expect(batches.map((event) => event.milledCards?.map((card) => card.publicObjectId))).toEqual([
      deckIds.slice(0, 3).map(createPublicObjectId),
      deckIds.slice(3, 7).map(createPublicObjectId),
    ]);
  });

  it.each([mia, yume])('does not report $cardCode while deciding or after declining', (source) => {
    const { session, deckIds, summaries, confirm } = setup();
    confirm(source.sourceId);
    expect(session.state!.activeEffect).toMatchObject({
      abilityId: source.abilityId,
      canSkipSelection: true,
    });
    expect(summaries()).toEqual([]);
    confirm();
    expect(session.state!.players[1].mainDeck.cardIds).toEqual(deckIds);
    expect(summaries()).toEqual([]);
  });

  it.each([
    { source: yume, options: { noCerise: true }, step: 'SKIP_NO_CERISE_MEMBER_ON_STAGE' },
    {
      source: treasure,
      options: { staleSource: true },
      step: 'SOURCE_INVALID_OR_NOT_IN_LIVE_ZONE',
    },
  ])('does not report a skipped ability ($step)', ({ source, options, step }) => {
    const { session, deckIds, summaries, confirm } = setup(options);
    confirm(source.sourceId);
    expect(session.state!.actionHistory).toContainEqual(
      expect.objectContaining({
        type: 'RESOLVE_ABILITY',
        payload: expect.objectContaining({ abilityId: source.abilityId, step }),
      })
    );
    expect(session.state!.players[1].mainDeck.cardIds).toEqual(deckIds);
    expect(summaries()).toEqual([]);
  });
});
