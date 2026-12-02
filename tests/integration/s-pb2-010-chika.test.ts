import { describe, expect, it } from 'vitest';
import { moveCardUniversal } from '../../src/application/action-handlers/zone-operations';
import {
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  S_PB2_010_LIVE_SUCCESS_OTHER_CYARON_DRAW_DISCARD_ABILITY_ID as LIVE_SUCCESS,
  S_PB2_010_ON_ENTER_OPPONENT_DRAW_ONE_ABILITY_ID as ON_ENTER,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { playMemberFromZoneToEmptySlot } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { delegateWaitingRoomMemberOnEnterAbility } from '../../src/application/card-effects/workflows/shared/activate-waiting-room-member-on-enter-ability';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
} from '../../src/application/game-commands';
import { createCardInstance } from '../../src/domain/entities/card';
import { updatePlayer } from '../../src/domain/entities/game';
import {
  GamePhase,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  TurnType,
  ZoneType,
} from '../../src/shared/types/enums';
import { getDecember02MemberData } from '../helpers/december-02-draft-effects';
import {
  gameWith,
  hand,
  live,
  liveZone,
  member,
  P1,
  P2,
  sessionFor,
  stage,
} from '../helpers/modifier-workflow-fixtures';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const BASE = 'PL!S-pb2-010';
const TEXTS = [
  '【登场】对方抽１张卡。',
  '【LIVE成功时】每有１名存在于自己的舞台的其他的『CYaRon！』的成员，抽１张卡。此后，将１张手牌放置入休息室。',
];
const chika = createCardInstance(getDecember02MemberData(BASE), P1, 'chika');

function setupLive(otherUnitNames: readonly string[], success = true) {
  const partners = otherUnitNames.map((unitName, index) =>
    member(`partner-${index}`, `partner-${index}`, P1, { unitName })
  );
  const oppositeCyaron = member('opposite-cyaron', 'opposite-cyaron', P2, {
    unitName: 'CYaRon!',
  });
  const singleHand = member('own-hand');
  const deck = ['draw-one', 'draw-two', 'remaining'].map((id) => member(id));
  const song = live('own-live');
  const game = liveZone(
    stage(
      stage(gameWith([chika, ...partners, singleHand, ...deck, song, oppositeCyaron]), [
        chika,
        ...partners,
      ]),
      [oppositeCyaron],
      P2
    ),
    song
  );
  const withZones = updatePlayer(hand(game, [singleHand]), P1, (player) => ({
    ...player,
    mainDeck: { ...player.mainDeck, cardIds: deck.map((card) => card.instanceId) },
  }));
  return sessionFor({
    ...withZones,
    currentPhase: GamePhase.PERFORMANCE_PHASE,
    currentSubPhase: SubPhase.PERFORMANCE_JUDGMENT,
    currentTurnType: TurnType.SECOND_PLAYER_TURN,
    activePlayerIndex: 1,
    liveResolution: {
      ...withZones.liveResolution,
      performingPlayerId: P2,
      liveResults: new Map([['own-live', success]]),
      playerScores: new Map([
        [P1, success ? 4 : 0],
        [P2, 0],
      ]),
    },
  });
}

describe('PL!S-pb2-010 费用11「高海千歌」', () => {
  it('按基础编号分别登记两个完整段落并可在规则模式按原费用登场', () => {
    expect(getCardAbilityDefinitionsForCardCode(`${BASE}-UNSEEN`)).toEqual([
      expect.objectContaining({ abilityId: ON_ENTER, effectText: TEXTS[0] }),
      expect.objectContaining({ abilityId: LIVE_SUCCESS, effectText: TEXTS[1] }),
    ]);
    expectMemberPlayAtPrintedCost(getDecember02MemberData(BASE));
  });

  it('对方从空牌库刷新后抽一张，来源离场后也结算', () => {
    const opponentRefresh = member('opponent-refresh', 'opponent-refresh', P2);
    let game = hand(gameWith([chika, opponentRefresh]), [chika]);
    game = updatePlayer(game, P2, (player) => ({
      ...player,
      waitingRoom: { ...player.waitingRoom, cardIds: [opponentRefresh.instanceId] },
    }));
    const placed = playMemberFromZoneToEmptySlot(game, P1, {
      cardId: chika.instanceId,
      sourceZone: ZoneType.HAND,
      toSlot: SlotPosition.CENTER,
    })!;
    const queued = enqueueTriggeredCardEffects(
      placed.gameState,
      [TriggerCondition.ON_ENTER_STAGE],
      {
        enterStageEvents: [placed.enterStageEvent],
      }
    );
    const left = moveCardUniversal(
      queued,
      P1,
      chika.instanceId,
      ZoneType.MEMBER_SLOT,
      ZoneType.HAND,
      {
        sourceSlot: SlotPosition.CENTER,
      }
    );
    const done = resolvePendingCardEffects(left).gameState;
    expect(done.players[0].hand.cardIds).toEqual([chika.instanceId]);
    expect(done.players[1].hand.cardIds).toEqual([opponentRefresh.instanceId]);
    expect(done.pendingAbilities).toEqual([]);
  });

  it('委托休息室里的千歌再发动时仅结算登场能力，不伪造登场事实', () => {
    const draws = ['one', 'two'].map((id) => member(id, id, P2));
    const game = updatePlayer(
      updatePlayer(gameWith([chika, ...draws]), P1, (player) => ({
        ...player,
        waitingRoom: { ...player.waitingRoom, cardIds: [chika.instanceId] },
      })),
      P2,
      (player) => ({
        ...player,
        mainDeck: { ...player.mainDeck, cardIds: draws.map(({ instanceId }) => instanceId) },
      })
    );
    const done = delegateWaitingRoomMemberOnEnterAbility(
      game,
      {
        controllerId: P1,
        targetCardId: chika.instanceId,
        delegatedAbilityId: ON_ENTER,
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
    expect(done.players[0].waitingRoom.cardIds).toContain(chika.instanceId);
    expect(done.players[1].hand.cardIds).toEqual(['one']);
    expect(done.players[1].mainDeck.cardIds).toEqual(['two']);
    expect(
      done.eventLog.some(({ event }) => event.eventType === TriggerCondition.ON_ENTER_STAGE)
    ).toBe(false);
    expect(done.pendingAbilities).toEqual([]);
  });

  it.each([
    [['Guilty Kiss', 'AZALEA'], []],
    [['「CYaRon！」', 'AZALEA'], ['draw-one']],
    [
      ['CYaRon!', 'CYaRon！'],
      ['draw-one', 'draw-two'],
    ],
  ])('只按己方舞台其他结构化同小组成员抽牌，零抽也必须弃牌 (%j)', (units, drawn) => {
    const session = setupLive(units);
    const entered = session.executeCommand(
      createConfirmStepCommand(P2, SubPhase.PERFORMANCE_JUDGMENT)
    );
    expect(entered.success, entered.error).toBe(true);
    expect(session.state!.activeEffect).toMatchObject({
      abilityId: LIVE_SUCCESS,
      selectableCardIds: ['own-hand', ...drawn],
      selectableCardVisibility: 'AWAITING_PLAYER_ONLY',
      canSkipSelection: false,
      confirmSelectionLabel: '放置入休息室',
    });
    const id = session.state!.activeEffect!.id;
    expect(session.getPlayerViewState(P2)?.activeEffect?.selectableObjectIds).toBeUndefined();
    expect(session.executeCommand(createConfirmEffectStepCommand(P1, id, null)).success).toBe(
      false
    );
    expect(session.executeCommand(createConfirmEffectStepCommand(P2, id, 'own-hand')).success).toBe(
      false
    );
    expect(session.executeCommand(createConfirmEffectStepCommand(P1, id, 'own-hand')).success).toBe(
      true
    );
    expect(session.state!.players[0].hand.cardIds).toEqual(drawn);
    expect(session.state!.eventLog.map(({ event }) => event)).toContainEqual(
      expect.objectContaining({
        eventType: TriggerCondition.ON_ENTER_WAITING_ROOM,
        cardInstanceIds: ['own-hand'],
        fromZone: ZoneType.HAND,
      })
    );
    expect(session.state!.activeEffect).toBeNull();
  });

  it('己方LIVE失败时不抽不弃', () => {
    const session = setupLive(['CYaRon!'], false);
    expect(
      session.executeCommand(createConfirmStepCommand(P2, SubPhase.PERFORMANCE_JUDGMENT)).success
    ).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toEqual(['own-hand']);
    expect(
      session.state!.actionHistory.some((action) => action.payload.abilityId === LIVE_SUCCESS)
    ).toBe(false);
  });
});
