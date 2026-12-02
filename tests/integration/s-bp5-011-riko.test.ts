import { describe, expect, it } from 'vitest';
import { enqueueTriggeredCardEffects } from '../../src/application/card-effect-runner';
import {
  PL_S_BP5_011_ON_ENTER_BLUE_HEART_FIVE_OPPONENT_LIVE_REQUIREMENT_PLUS_ONE_ABILITY_ID as ON_ENTER,
  S_PB2_042_LIVE_START_WAIT_TWO_GUILTY_KISS_GAIN_SCORE_DELEGATE_ON_ENTER_ABILITY_ID as SAILORS,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { returnStageMemberToHandAndEnqueueTriggers } from '../../src/application/card-effects/runtime/return-stage-member-to-hand';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createEndPhaseCommand,
  createPlayMemberToSlotCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  createSubmitScoreCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import {
  createCardInstance,
  createHeartRequirement,
  type BladeHearts,
  type CardInstance,
  type HeartIcon,
  type LiveCardData,
} from '../../src/domain/entities/card';
import { emitGameEvent, updatePlayer, type GameState } from '../../src/domain/entities/game';
import { addCardToStatefulZone, getActiveEnergyIds } from '../../src/domain/entities/zone';
import {
  createLiveStartEvent,
  isLiveEvent,
  type LiveStartEvent,
} from '../../src/domain/events/game-events';
import {
  addLiveModifier,
  collectLiveModifiers,
  getLiveCardRequirementModifiers,
} from '../../src/domain/rules/live-modifiers';
import { getLiveZoneCardEffectiveScores } from '../../src/domain/rules/live-zone-score';
import { createPublicObjectId } from '../../src/online/projector';
import { GAME_STATE_SCHEMA_VERSION } from '../../src/server/services/replay-constants';
import {
  rehydrateAuthorityGameState,
  serializeReplayPayload,
} from '../../src/server/services/replay-payload-serialization';
import {
  CardType,
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
  SubPhase,
  TriggerCondition,
} from '../../src/shared/types/enums';
import print from '../fixtures/s-bp5-011-riko.json';
import { getDecember02LiveData } from '../helpers/december-02-draft-effects';
import {
  confirm,
  gameWith,
  hand,
  member,
  P1,
  P2,
  sessionFor,
  setState,
  stage,
} from '../helpers/modifier-workflow-fixtures';

const BASE = 'PL!S-bp5-011';
const RIKO = 'bp5-riko';
const LIVE_A = 'opponent-live-red';
const LIVE_B = 'opponent-live-blue';
const BONUS = 'fixture:effective-blue-heart';
const FACE_UP = { face: FaceState.FACE_UP, orientation: OrientationState.ACTIVE };
const TEXT =
  '【登场】存在于自己的舞台的成员持有的HEART中[青ハート]合计大于等于5个的场合，对方的LIVE开始时，使1张存在于对方LIVE卡区的LIVE卡成功所需的必要HEART增加[無ハート]。';
const riko = member(print.cardCode, RIKO, P1, {
  ...print,
  cardType: CardType.MEMBER,
  name: print.nameCn,
  hearts: print.hearts as HeartIcon[],
  bladeHearts: print.bladeHearts as BladeHearts,
  cardText: print.cardTextCn,
});
const song = createCardInstance(getDecember02LiveData('PL!S-pb2-042'), P1, 'romantic-sailors');
const guilty = { groupNames: ['Aqours'], unitName: '「GuiltyKiss」' };
const mari = member('fixture-mari', 'stage-mari', P1, {
  ...guilty,
  name: '小原鞠莉',
  hearts: [{ color: HeartColor.BLUE, count: 2 }],
});
const yoshiko = member('fixture-yoshiko', 'stage-yoshiko', P1, {
  ...guilty,
  name: '津岛善子',
  hearts: [{ color: HeartColor.BLUE, count: 1 }],
});
const opponent = member('fixture-opponent-stage', 'opponent-stage', P2, {
  blade: 0,
  hearts: [
    { color: HeartColor.RED, count: 1 },
    { color: HeartColor.BLUE, count: 1 },
  ],
});

function opposingLive(id: string, color: HeartColor): CardInstance {
  const data: LiveCardData = {
    cardType: CardType.LIVE,
    cardCode: `fixture-${id}`,
    name: id,
    score: 1,
    requirements: createHeartRequirement({ [color]: 1 }),
  };
  return createCardInstance(data, P2, id);
}

const opponentLives = [opposingLive(LIVE_A, HeartColor.RED), opposingLive(LIVE_B, HeartColor.BLUE)];

function addBlueBonus(game: GameState): GameState {
  return addLiveModifier(game, {
    kind: 'HEART',
    target: 'SOURCE_MEMBER',
    playerId: P1,
    sourceCardId: mari.instanceId,
    abilityId: BONUS,
    hearts: [{ color: HeartColor.BLUE, count: 1 }],
  });
}

function setup({ naturalPlay = false, withSong = true, blueBonus = true } = {}) {
  const energies = Array.from({ length: print.cost }, (_, index) => {
    const id = `energy-${index}`;
    return createCardInstance({ cardType: CardType.ENERGY, cardCode: id, name: id }, P1, id);
  });
  const decks = [P1, P2].map((playerId) =>
    Array.from({ length: 8 }, (_, index) =>
      member(`fixture-${playerId}-deck-${index}`, undefined, playerId, { bladeHearts: [] })
    )
  );
  const game = gameWith([
    riko,
    song,
    mari,
    yoshiko,
    opponent,
    ...opponentLives,
    ...energies,
    ...decks.flat(),
  ]);
  const ownHand = [...(naturalPlay ? [riko] : []), ...(withSong ? [song] : [])];
  let arranged = stage(
    stage(
      hand(hand(game, ownHand), opponentLives, P2),
      naturalPlay ? [mari, yoshiko] : [mari, yoshiko, riko]
    ),
    [opponent],
    P2
  );
  for (const [index, playerId] of [P1, P2].entries()) {
    arranged = updatePlayer(arranged, playerId, (player) => ({
      ...player,
      mainDeck: { ...player.mainDeck, cardIds: decks[index]!.map(({ instanceId }) => instanceId) },
      energyZone:
        playerId === P1
          ? energies.reduce(
              (zone, card) => addCardToStatefulZone(zone, card.instanceId, FACE_UP),
              player.energyZone
            )
          : player.energyZone,
    }));
  }
  if (blueBonus) arranged = addBlueBonus(arranged);
  return sessionFor({
    ...arranged,
    isStarted: true,
    turnCount: 2,
    currentPhase: naturalPlay ? GamePhase.MAIN_PHASE : GamePhase.LIVE_SET_PHASE,
    currentSubPhase: naturalPlay ? SubPhase.NONE : SubPhase.LIVE_SET_FIRST_PLAYER,
  });
}

type Session = ReturnType<typeof setup>;

function execute(session: Session, command: GameCommand) {
  const result = session.executeCommand(command);
  expect(result.success, result.error).toBe(true);
}

function choose(session: Session, cardId?: string, playerId = P1) {
  execute(
    session,
    createConfirmEffectStepCommand(playerId, session.state!.activeEffect!.id, cardId)
  );
}

function playRiko(session: Session) {
  expect(session.manualOperationMode).toBe('RULES');
  execute(
    session,
    createPlayMemberToSlotCommand(P1, RIKO, SlotPosition.RIGHT, { relayMode: 'NONE' })
  );
  expect(getActiveEnergyIds(session.state!.players[0].energyZone)).toEqual([]);
  expect(session.state!.players[0].memberSlots.slots[SlotPosition.RIGHT]).toBe(RIKO);
  const effect = session.state!.activeEffect;
  if (effect) {
    expect(effect.abilityId).toBe(ON_ENTER);
    choose(session);
  }
  expect(session.state!.activeEffect).toBeNull();
}

function setLives(session: Session, withSong: boolean, withOpponentLives = true) {
  if (session.state!.currentPhase === GamePhase.MAIN_PHASE) {
    execute(session, createEndPhaseCommand(P1));
    execute(session, createEndPhaseCommand(P2));
  }
  if (withSong) execute(session, createSetLiveCardCommand(P1, song.instanceId, true));
  execute(session, createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  if (withOpponentLives) {
    for (const card of opponentLives) {
      execute(session, createSetLiveCardCommand(P2, card.instanceId, true));
    }
  }
  execute(session, createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
}

function replayRikoWithSailors(session: Session) {
  expect(session.state!.activeEffect).toMatchObject({ abilityId: SAILORS, awaitingPlayerId: P1 });
  const paid = confirm(session, P1, [mari.instanceId, yoshiko.instanceId]);
  expect(paid.success, paid.error).toBe(true);
  const state = session.state!;
  for (const id of [mari.instanceId, yoshiko.instanceId]) {
    expect(state.players[0].memberSlots.cardStates.get(id)?.orientation).toBe(
      OrientationState.WAITING
    );
  }
  expect(getLiveZoneCardEffectiveScores(state, P1)).toEqual([
    { cardId: song.instanceId, printedScore: 8, scoreModifier: 1, effectiveScore: 9 },
  ]);
  expect(state.activeEffect?.selectableCardIds).toEqual([RIKO]);
  choose(session, RIKO);
  expect(session.state!.activeEffect).toBeNull();
}

function declareJudgment(session: Session, playerId: string) {
  execute(session, createConfirmStepCommand(playerId, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
  execute(session, createSubmitJudgmentCommand(playerId, new Map()));
}

function finishFirstPerformance(session: Session) {
  declareJudgment(session, P1);
  execute(session, createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
  expect(session.state!.liveResolution.performingPlayerId).toBe(P2);
}

function requirements(game: GameState, liveCardId: string) {
  return getLiveCardRequirementModifiers(
    game.liveResolution,
    liveCardId,
    collectLiveModifiers(game)
  );
}

function expectLiveSelection(session: Session) {
  expect(session.state!.activeEffect).toMatchObject({
    abilityId: ON_ENTER,
    sourceCardId: RIKO,
    awaitingPlayerId: P1,
    selectableCardIds: [LIVE_A, LIVE_B],
  });
}

describe('PL!S-bp5-011 费用4「樱内梨子」', () => {
  it('按登场时点登记完整中文并覆盖基础编号全罕度', () => {
    for (const rare of ['N', 'UNSEEN']) {
      expect(getCardAbilityDefinitionsForCardCode(`${BASE}-${rare}`)).toEqual([
        expect.objectContaining({
          abilityId: ON_ENTER,
          category: 'ON_ENTER',
          triggerCondition: TriggerCondition.ON_ENTER_STAGE,
          effectText: TEXT,
        }),
      ]);
    }
  });

  it('以分数9的 New Romantic Sailors 重发旧梨子，等对方LIVE翻开后只提高所选一首的无色需求', () => {
    const session = setup();
    expect(session.manualOperationMode).toBe('RULES');
    setLives(session, true);
    replayRikoWithSailors(session);
    const staged = session.state!;
    expect(staged.liveResolution.performingPlayerId).toBe(P1);
    expect(
      staged.eventLog.filter(({ event }) => event.eventType === TriggerCondition.ON_ENTER_STAGE)
    ).toEqual([]);
    for (const id of [LIVE_A, LIVE_B]) {
      expect(staged.players[1].liveZone.cardStates.get(id)?.face).toBe(FaceState.FACE_DOWN);
      expect(requirements(staged, id)).toEqual([]);
      expect(session.getPlayerViewState(P1)!.objects[createPublicObjectId(id)]).toMatchObject({
        surface: 'BACK',
        frontInfo: undefined,
      });
    }

    finishFirstPerformance(session);
    expectLiveSelection(session);
    expect(session.state!.players[1].liveZone.cardStates.get(LIVE_B)?.face).toBe(FaceState.FACE_UP);
    const window = session.state!.activeEffect!;
    for (const [actorId, targetId] of [
      [P2, LIVE_B],
      [P1, song.instanceId],
    ] as const) {
      expect(
        session.executeCommand(createConfirmEffectStepCommand(actorId, window.id, targetId)).success
      ).toBe(false);
    }
    choose(session, LIVE_B);
    expect(requirements(session.state!, LIVE_A)).toEqual([]);
    expect(requirements(session.state!, LIVE_B)).toEqual([
      { color: HeartColor.RAINBOW, countDelta: 1 },
    ]);
    expect(session.state!.activeEffect).toBeNull();
    declareJudgment(session, P2);
    expect(session.state!.liveResolution.liveResults.get(LIVE_B)).toBe(false);
    execute(session, createConfirmStepCommand(P2, SubPhase.PERFORMANCE_JUDGMENT));
    expect(session.state!.currentPhase).toBe(GamePhase.LIVE_RESULT_PHASE);
  });

  it('实际登场时仅有四个蓝心，之后达到五个也不会补触发', () => {
    const session = setup({ naturalPlay: true, withSong: false, blueBonus: false });
    playRiko(session);
    setState(session, addBlueBonus(session.state!));
    setLives(session, false);
    expect(session.state!.liveResolution.performingPlayerId).toBe(P2);
    expect(session.state!.activeEffect).toBeNull();
    expect(requirements(session.state!, LIVE_A)).toEqual([]);
    expect(requirements(session.state!, LIVE_B)).toEqual([]);
    declareJudgment(session, P2);
    expect(session.state!.liveResolution.liveResults.get(LIVE_A)).toBe(true);
    expect(session.state!.liveResolution.liveResults.get(LIVE_B)).toBe(true);
  });

  it('实际登场后梨子离场并失去蓝心，checkpoint 复水后仍会在对方LIVE开始时结算', () => {
    const session = setup({ naturalPlay: true, withSong: false });
    playRiko(session);
    const left = returnStageMemberToHandAndEnqueueTriggers(
      session.state!,
      P1,
      RIKO,
      enqueueTriggeredCardEffects
    );
    expect(left).toBeTruthy();
    const envelope = serializeReplayPayload(
      left!.gameState,
      'AUTHORITY_GAME_STATE',
      GAME_STATE_SCHEMA_VERSION
    );
    session.restoreRuntimeState({
      authorityState: rehydrateAuthorityGameState(JSON.parse(JSON.stringify(envelope))),
      currentPublicSeq: 0,
    });
    expect(session.state!.players[0].hand.cardIds).toContain(RIKO);
    setLives(session, false);
    expectLiveSelection(session);
    choose(session, LIVE_A);
    expect(requirements(session.state!, LIVE_A)).toEqual([
      { color: HeartColor.RAINBOW, countDelta: 1 },
    ]);
    expect(requirements(session.state!, LIVE_B)).toEqual([]);
  });

  it('自身LIVE和旧的对方LIVE事件都不消费延迟效果，跨回合后首次对方LIVE只触发一次', () => {
    const session = setup({ naturalPlay: true });
    const previousOpponentLive = createLiveStartEvent(P2, [LIVE_A, LIVE_B]);
    setState(session, emitGameEvent(session.state!, previousOpponentLive));
    playRiko(session);

    setLives(session, true, false);
    expect(session.state!.liveResolution.performingPlayerId).toBe(P1);
    expect(session.state!.pendingAbilities.filter((entry) => entry.abilityId === ON_ENTER)).toEqual(
      []
    );
    expect(session.state!.activeEffect?.abilityId).toBe(SAILORS);
    choose(session);

    const redispatched = enqueueTriggeredCardEffects(
      session.state!,
      [TriggerCondition.ON_LIVE_START],
      { liveStartEvents: [previousOpponentLive] }
    );
    expect(redispatched.pendingAbilities).toEqual([]);
    setState(session, redispatched);
    declareJudgment(session, P1);
    execute(session, createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
    execute(session, createSubmitScoreCommand(P1));
    execute(session, createSubmitScoreCommand(P2));
    expect(session.state!.turnCount).toBe(3);
    expect(session.state!.currentPhase).toBe(GamePhase.MAIN_PHASE);

    setLives(session, false);
    expectLiveSelection(session);
    choose(session, LIVE_A);
    expect(requirements(session.state!, LIVE_A)).toEqual([
      { color: HeartColor.RAINBOW, countDelta: 1 },
    ]);
    expect(requirements(session.state!, LIVE_B)).toEqual([]);
    expect(session.state!.pendingAbilities).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
  });

  it('自然登场和重发各产生一次延迟能力，可叠加且重新派发同一LIVE事件不会重复', () => {
    const session = setup({ naturalPlay: true });
    playRiko(session);
    setLives(session, true);
    replayRikoWithSailors(session);
    finishFirstPerformance(session);
    expect(
      session.state!.pendingAbilities.filter((entry) => entry.abilityId === ON_ENTER)
    ).toHaveLength(2);
    execute(
      session,
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        true
      )
    );
    expectLiveSelection(session);
    const firstId = session.state!.activeEffect!.id;
    choose(session, LIVE_B);
    expectLiveSelection(session);
    expect(session.state!.activeEffect!.id).not.toBe(firstId);
    expect(
      session.executeCommand(createConfirmEffectStepCommand(P1, firstId, LIVE_B)).success
    ).toBe(false);
    choose(session, LIVE_B);
    expect(requirements(session.state!, LIVE_A)).toEqual([]);
    expect(requirements(session.state!, LIVE_B)).toEqual([
      { color: HeartColor.RAINBOW, countDelta: 1 },
      { color: HeartColor.RAINBOW, countDelta: 1 },
    ]);
    expect(session.state!.pendingAbilities).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
    const event = session
      .state!.eventLog.map((entry) => entry.event)
      .find(
        (entry): entry is LiveStartEvent =>
          isLiveEvent(entry) &&
          entry.eventType === TriggerCondition.ON_LIVE_START &&
          entry.performerId === P2
      );
    expect(event).toBeDefined();
    const redispatched = enqueueTriggeredCardEffects(
      session.state!,
      [TriggerCondition.ON_LIVE_START],
      { liveStartEvents: [event!] }
    );
    expect(redispatched.pendingAbilities).toEqual([]);
    expect(requirements(redispatched, LIVE_B)).toEqual(requirements(session.state!, LIVE_B));
  });
});
