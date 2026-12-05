import { describe, expect, it } from 'vitest';
import { S_PB2_023_LIVE_START_CYARON_LIVE_ZONE_GAIN_THREE_BLADE_ABILITY_ID as ABILITY } from '../../src/application/card-effects/ability-ids';
import { selectCurrentLiveRevealedCheerCardIds } from '../../src/application/effects/cheer-selection';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createSelectSuccessLiveCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  createSubmitScoreCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createCardInstance, createHeartRequirement } from '../../src/domain/entities/card';
import { emitGameEvent, updatePlayer } from '../../src/domain/entities/game';
import { addCardToStatefulZone, removeCardFromZone } from '../../src/domain/entities/zone';
import { createEnterStageEvent } from '../../src/domain/events/game-events';
import { getMemberEffectiveBladeCount } from '../../src/domain/rules/live-modifiers';
import {
  BladeHeartEffect,
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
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

const you = createCardInstance(getPb2CardDefinition('PL!S-pb2-023-N'), P1, 'you');
const cyaronMember = member('cyaron-live-zone-member', 'cyaron-live-zone-member', P1, {
  unitName: '「CYaRon！」',
});
const otherMember = member('other-stage-member', 'other-stage-member', P1, {
  unitName: 'CYaRon!',
  hearts: [],
});
function startLive(songUnit = '「CYaRon！」') {
  const song = live('test-song', 'test-song', {
    unitName: songUnit,
    requirements: createHeartRequirement({ [HeartColor.RED]: 5 }),
  });
  const setDraws = [member('set-draw-1'), member('set-draw-2')];
  const cheers = [
    ...Array.from({ length: 4 }, (_, index) => member(`plain-cheer-${index}`)),
    member('fifth-cheer', 'fifth-cheer', P1, {
      bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.RED }],
    }),
  ];
  const deck = [...setDraws, ...cheers, member('deck-tail'), member('next-turn-draw')];
  const game = stage(
    hand(gameWith([you, otherMember, song, cyaronMember, ...deck]), [song, cyaronMember]),
    [you, otherMember]
  );
  const session = sessionFor({
    ...updatePlayer(game, P1, (player) => ({
      ...player,
      mainDeck: { ...player.mainDeck, cardIds: deck.map((card) => card.instanceId) },
    })),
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
  execute(createSetLiveCardCommand(P1, cyaronMember.instanceId, true));
  expect(session.state!.players[0].liveZone.cardStates.get(cyaronMember.instanceId)?.face).toBe(
    FaceState.FACE_DOWN
  );
  execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  expect(session.state!.activeEffect).toMatchObject({
    abilityId: ABILITY,
    awaitingPlayerId: P1,
    stepId: 'CONFIRM_ONLY_EFFECT',
  });
  return { session, execute, song, cheers };
}

describe('PL!S-pb2-023-N 费用9「渡边曜」', () => {
  it('以LIVE卡区同组歌曲满足条件，增加的三刀翻出实际判定所需的声援，LIVE结束时清除', () => {
    const { session, execute, song, cheers } = startLive();
    expect(session.state!.players[0].waitingRoom.cardIds).toContain(cyaronMember.instanceId);
    expect(session.state!.players[0].liveZone.cardIds).toEqual([song.instanceId]);
    expect(getMemberEffectiveBladeCount(session.state!, P1, you.instanceId)).toBe(1);
    execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id));
    expect(getMemberEffectiveBladeCount(session.state!, P1, you.instanceId)).toBe(4);
    expect(getMemberEffectiveBladeCount(session.state!, P1, otherMember.instanceId)).toBe(1);

    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    expect(selectCurrentLiveRevealedCheerCardIds(session.state!, P1)).toEqual(
      cheers.map((card) => card.instanceId)
    );
    execute(createSubmitJudgmentCommand(P1, new Map()));
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
    expect(session.state!.liveResolution.liveResults.get(song.instanceId)).toBe(true);

    execute(createConfirmStepCommand(P1, SubPhase.RESULT_FIRST_SUCCESS_EFFECTS));
    execute(createSubmitScoreCommand(P1));
    execute(createSubmitScoreCommand(P2));
    execute(createConfirmStepCommand(P1, SubPhase.RESULT_ANIMATION));
    execute(createSelectSuccessLiveCommand(P1, song.instanceId));
    execute(createConfirmStepCommand(P1, SubPhase.RESULT_SETTLEMENT));
    expect(session.state!.liveResolution.liveModifiers).toEqual([]);
    expect(getMemberEffectiveBladeCount(session.state!, P1, you.instanceId)).toBe(1);
  });

  it.each([
    { label: '表侧', face: FaceState.FACE_UP, blade: 4 },
    { label: '里侧', face: FaceState.FACE_DOWN, blade: 1 },
  ])('结算时有$label 同组成员留在LIVE卡区，依据当前公开身份判定', ({ face, blade }) => {
    const { session, execute } = startLive('AZALEA');
    expect(session.state!.activeEffect?.effectText).toContain('没有『CYaRon！』卡片');
    // 模拟结算前的区域变化，普通盖牌流程已在开始时按规则将翻开的成员送进休息室。
    setState(
      session,
      updatePlayer(session.state!, P1, (player) => ({
        ...player,
        waitingRoom: removeCardFromZone(player.waitingRoom, cyaronMember.instanceId),
        liveZone: addCardToStatefulZone(player.liveZone, cyaronMember.instanceId, {
          face,
          orientation: OrientationState.ACTIVE,
        }),
      }))
    );
    execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id));
    expect(getMemberEffectiveBladeCount(session.state!, P1, you.instanceId)).toBe(blade);
    expect(session.state!.pendingAbilities).toEqual([]);
  });

  it('旧来源的待机能力不向重新登场的同一张成员牌授予刀', () => {
    const { session, execute } = startLive();
    setState(
      session,
      emitGameEvent(
        session.state!,
        createEnterStageEvent(you.instanceId, ZoneType.HAND, SlotPosition.LEFT, P1, P1)
      )
    );
    execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id));
    expect(getMemberEffectiveBladeCount(session.state!, P1, you.instanceId)).toBe(1);
    expect(session.state!.pendingAbilities).toEqual([]);
  });
});
