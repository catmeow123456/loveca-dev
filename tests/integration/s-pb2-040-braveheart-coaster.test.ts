import { describe, expect, it } from 'vitest';
import { S_PB2_040_LIVE_START_CYARON_HAND_ENERGY_SCORE_AND_RED_REQUIREMENT_ABILITY_ID as ABILITY } from '../../src/application/card-effects/ability-ids';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createCardInstance, createHeartRequirement } from '../../src/domain/entities/card';
import { emitGameEvent, updatePlayer } from '../../src/domain/entities/game';
import { addCardToStatefulZone, toggleMemberOrientation } from '../../src/domain/entities/zone';
import { createEnterLiveZoneEvent } from '../../src/domain/events/game-events';
import {
  getLiveCardRequirementModifiers,
  getLiveCardScoreModifier,
} from '../../src/domain/rules/live-modifiers';
import {
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SubPhase,
  ZoneType,
} from '../../src/shared/types/enums';
import { getPb2CardDefinition } from '../fixtures/s-pb2-dec05';
import {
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

const song = createCardInstance(getPb2CardDefinition('PL!S-pb2-040-L'), P1, 'braveheart');
const otherSong = live('other-song', 'other-song', {
  score: 1,
  requirements: createHeartRequirement({}),
});
const opponentMember = member('opponent-cyaron', 'opponent-cyaron', P2, {
  unitName: '「CYaRon！」',
});

function startLive(handCount: number, energyCount: number, red: number, twoCyaronMembers: boolean) {
  const firstMember = member('cyaron-stage-first', 'cyaron-stage-first', P1, {
    unitName: '「CYaRon！」',
    blade: 0,
    hearts: [
      { color: HeartColor.RED, count: red },
      { color: HeartColor.BLUE, count: 2 },
    ],
  });
  const secondMember = member('stage-second', 'stage-second', P1, {
    unitName: twoCyaronMembers ? 'CYaRon!' : 'Guilty Kiss',
    blade: 0,
    hearts: [],
  });
  const ownHand = [
    song,
    otherSong,
    ...Array.from({ length: handCount - 9 }, (_, index) => member(`own-hand-${index}`)),
  ];
  const opponentHand = Array.from({ length: 7 }, (_, index) =>
    member(`opponent-hand-${index}`, `opponent-hand-${index}`, P2)
  );
  const ownDeck = [member('set-draw-1'), member('set-draw-2'), member('deck-tail')];
  const energyData = getPb2CardDefinition('PL!S-pb2-E14-LLE');
  const energies = Array.from({ length: energyCount }, (_, index) =>
    createCardInstance(energyData, index < 8 ? P1 : P2, `energy-${index}`)
  );
  const reserveEnergy = createCardInstance(energyData, P1, 'unplaced-energy');
  const game = gameWith([
    firstMember,
    secondMember,
    opponentMember,
    ...ownHand,
    ...opponentHand,
    ...ownDeck,
    ...energies,
    reserveEnergy,
  ]);
  let state = stage(
    stage(hand(hand(game, ownHand), opponentHand, P2), [firstMember, secondMember]),
    [opponentMember],
    P2
  );
  state = updatePlayer(state, P1, (player) => ({
    ...player,
    memberSlots: toggleMemberOrientation(player.memberSlots, secondMember.instanceId),
    mainDeck: { ...player.mainDeck, cardIds: ownDeck.map((card) => card.instanceId) },
    energyDeck: { ...player.energyDeck, cardIds: [reserveEnergy.instanceId] },
  }));
  for (const playerId of [P1, P2]) {
    state = updatePlayer(state, playerId, (player) => ({
      ...player,
      energyZone: energies
        .filter((card) => card.ownerId === playerId)
        .reduce(
          (zone, card, index) =>
            addCardToStatefulZone(zone, card.instanceId, {
              face: FaceState.FACE_UP,
              orientation: index === 0 ? OrientationState.ACTIVE : OrientationState.WAITING,
            }),
          player.energyZone
        ),
    }));
  }
  const session = sessionFor({
    ...state,
    isStarted: true,
    turnCount: 2,
    currentPhase: GamePhase.LIVE_SET_PHASE,
    currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
  });
  const execute = (command: GameCommand) => {
    const result = session.executeCommand(command);
    expect(result.success, result.error).toBe(true);
  };
  expect(session.manualOperationMode).toBe('RULES');
  execute(createSetLiveCardCommand(P1, song.instanceId, true));
  execute(createSetLiveCardCommand(P1, otherSong.instanceId, true));
  execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  expect(session.state!.activeEffect).toMatchObject({
    abilityId: ABILITY,
    awaitingPlayerId: P1,
    stepId: 'CONFIRM_ONLY_EFFECT',
  });
  return { session, execute };
}

describe('PL!S-pb2-040-L 分数2「Braveheart Coaster」', () => {
  it.each([
    { label: '两项均满足', hand: 12, energy: 15, red: 5, stage: true, bonus: 2, success: true },
    { label: '仅手牌满足', hand: 12, energy: 14, red: 4, stage: true, bonus: 1, success: true },
    { label: '仅能量满足', hand: 11, energy: 15, red: 4, stage: true, bonus: 1, success: true },
    { label: '两项均未满足', hand: 11, energy: 14, red: 3, stage: true, bonus: 0, success: true },
    {
      label: '己方舞台人数不足',
      hand: 12,
      energy: 15,
      red: 3,
      stage: false,
      bonus: 0,
      success: true,
    },
    {
      label: '加费后红心不足',
      hand: 12,
      energy: 15,
      red: 4,
      stage: true,
      bonus: 2,
      success: false,
    },
  ])('$label 时只改变本曲并进入实际LIVE判定', ({ hand, energy, red, stage, bonus, success }) => {
    const { session, execute } = startLive(hand, energy, red, stage);
    expect(session.state!.liveResolution.liveModifiers).toEqual([]);
    execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id));
    const resolution = session.state!.liveResolution;
    expect(getLiveCardScoreModifier(resolution, song.instanceId)).toBe(bonus);
    expect(getLiveCardRequirementModifiers(resolution, song.instanceId)).toEqual(
      bonus > 0 ? [{ color: HeartColor.RED, countDelta: bonus }] : []
    );
    expect(getLiveCardScoreModifier(resolution, otherSong.instanceId)).toBe(0);
    expect(getLiveCardRequirementModifiers(resolution, otherSong.instanceId)).toEqual([]);
    expect(resolution.playerScores.has(P1)).toBe(false);

    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    execute(createSubmitJudgmentCommand(P1, new Map()));
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
    expect(session.state!.liveResolution.liveResults.get(song.instanceId)).toBe(success);
    expect(session.state!.liveResolution.liveResults.get(otherSong.instanceId)).toBe(success);
    expect(session.state!.liveResolution.playerScores.get(P1)).toBe(success ? 3 + bonus : 0);
  });

  it('旧来源的待机能力不向离开LIVE区后返回的同一张歌曲牌加分或加必要红心', () => {
    const { session, execute } = startLive(12, 15, 5, true);
    setState(
      session,
      emitGameEvent(
        session.state!,
        createEnterLiveZoneEvent(song.instanceId, ZoneType.HAND, P1, P1, FaceState.FACE_UP)
      )
    );
    execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id));
    expect(session.state!.liveResolution.liveModifiers).toEqual([]);
    expect(session.state!.pendingAbilities).toEqual([]);
  });
});
