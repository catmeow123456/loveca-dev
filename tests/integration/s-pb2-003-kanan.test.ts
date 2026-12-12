import { describe, expect, it } from 'vitest';
import { enqueueTriggeredCardEffects } from '../../src/application/card-effect-runner';
import {
  N_BP7_011_AUTO_DECK_TO_WAITING_DISCARD_ONE_RECOVER_SELF_ABILITY_ID as MIA,
  S_PB2_003_LIVE_START_CHOOSE_NAME_RECOVER_GAIN_BLADE_ABILITY_ID as ABILITY,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import { playMemberFromZoneToStageSlotWithReplacement } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { PUBLIC_REVEAL_DWELL_STEP_ID } from '../../src/application/card-effects/runtime/public-reveal-dwell';
import { selectCurrentLiveRevealedCheerCardIds } from '../../src/application/effects/cheer-selection';
import {
  createAutoAdvancePublicRevealCommand,
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createSelectSuccessLiveCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  createSubmitScoreCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import {
  createCardInstance,
  createHeartRequirement,
  type CardInstance,
} from '../../src/domain/entities/card';
import { emitGameEvent, registerCards, updatePlayer } from '../../src/domain/entities/game';
import { createEnterWaitingRoomEvent } from '../../src/domain/events/game-events';
import { getMemberEffectiveBladeCount } from '../../src/domain/rules/live-modifiers';
import { createPublicObjectId } from '../../src/online/projector';
import {
  BladeHeartEffect,
  GamePhase,
  HeartColor,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { getPb2CardDefinition } from '../fixtures/s-pb2-dec12';
import {
  advanceReveal,
  confirm,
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
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const duo = member('duo', 'bottom', P1, { name: '松浦果南&小原鞠莉' });
const prints = ['PL!S-pb2-003-PP', 'PL!S-pb2-003-R'] as const;
const names = [
  '高海千歌',
  '樱内梨子',
  '松浦果南',
  '黑泽黛雅',
  '渡边曜',
  '津岛善子',
  '国木田花丸',
  '小原鞠莉',
  '黑泽露比',
];

function startLive(
  bottom: CardInstance = duo,
  code: (typeof prints)[number] = prints[0],
  short = false
) {
  const kanan = createCardInstance(getPb2CardDefinition(code), P1, 'kanan');
  const song = live('song', 'song', {
    requirements: createHeartRequirement({ [HeartColor.BLUE]: 2 }),
  });
  const cheers = [
    ...Array.from({ length: 5 }, (_, index) => member(`cheer-${index}`)),
    member('sixth', 'sixth', P1, {
      bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.BLUE }],
    }),
  ];
  const deck = [
    member('draw'),
    ...(short ? [] : [...cheers, member('tail'), member('next-turn')]),
    bottom,
  ];
  const game = stage(hand(gameWith([kanan, song, ...deck]), [song]), [kanan]);
  const session = sessionFor({
    ...updatePlayer(game, P1, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: deck.map((card) => card.instanceId) },
    })),
    isStarted: true,
    turnCount: 2,
    currentPhase: GamePhase.LIVE_SET_PHASE,
    currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
  });
  function execute(command: GameCommand) {
    const result = session.executeCommand(command);
    expect(result.success, result.error).toBe(true);
  }
  expect(session.manualOperationMode).toBe('RULES');
  execute(createSetLiveCardCommand(P1, song.instanceId, true));
  execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  expect(session.state!.activeEffect).toMatchObject({
    abilityId: ABILITY,
    canSkipSelection: false,
  });
  const choose = (name: string, playerId = P1) =>
    createConfirmEffectStepCommand(
      playerId,
      session.state!.activeEffect!.id,
      undefined,
      undefined,
      undefined,
      name
    );
  const blades = () => getMemberEffectiveBladeCount(session.state!, P1, kanan.instanceId);
  return { session, execute, choose, blades, cheers, song };
}

describe('PL!S-pb2-003 费用13「松浦果南」', () => {
  it.each(prints)('%s 按印刷费用登场，九选一前双方均不能看到底牌', (code) => {
    const data = getPb2CardDefinition(code);
    expectMemberPlayAtPrintedCost(data);
    expect(getCardAbilityDefinitionsForCardCode(code)).toEqual([
      expect.objectContaining({ abilityId: ABILITY, implemented: true, effectText: data.cardText }),
    ]);
    const { session, choose } = startLive(duo, code);
    const state = session.state!;
    expect(state.activeEffect!.selectableOptions?.map(({ label }) => label)).toEqual(names);
    for (const id of [P1, P2]) {
      const view = session.getPlayerViewState(id)!;
      expect(view.objects[createPublicObjectId('bottom')]?.surface).not.toBe('FRONT');
      expect(view.activeEffect?.revealedObjectIds).toBeUndefined();
    }
    expect(confirm(session, P1).success).toBe(false);
    expect(session.executeCommand(choose('鹿角圣良')).success).toBe(false);
    expect(session.executeCommand(choose('松浦果南', P2)).success).toBe(false);
    expect(session.state!.players[0].mainDeck.cardIds.at(-1)).toBe('bottom');
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual([]);
  });

  it('组合成员的第二个姓名命中，先双方公开，回收原卡并由第六张声援达成 LIVE，结束后清除加刀', () => {
    const { session, choose, execute, blades, cheers, song } = startLive();
    execute(choose('小原鞠莉'));
    const dwell = session.state!.activeEffect!;
    expect(dwell.stepId).toBe(PUBLIC_REVEAL_DWELL_STEP_ID);
    for (const id of [P1, P2]) {
      const view = session.getPlayerViewState(id)!;
      const publicId = createPublicObjectId('bottom');
      expect(view.activeEffect?.revealedObjectIds).toEqual([publicId]);
      expect(view.objects[publicId]?.surface).toBe('FRONT');
    }
    const early = createAutoAdvancePublicRevealCommand(
      P1,
      dwell.id,
      dwell.publicRevealAutoAdvanceAt!,
      dwell.publicRevealGeneration!
    );
    expect(session.executeCommand(early).success).toBe(false);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['bottom']);
    expect(session.state!.players[0].hand.cardIds).toEqual(['draw']);
    expect(blades()).toBe(3);
    expect(advanceReveal(session).success).toBe(true);
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.players[0].hand.cardIds).toEqual(['draw', 'bottom']);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual([]);
    expect(blades()).toBe(6);
    const events = session.state!.eventLog.map(({ event }) => event);
    expect(
      events.filter((e) => e.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM)
    ).toMatchObject([
      {
        fromZone: ZoneType.MAIN_DECK,
        cardInstanceIds: ['bottom'],
        cause: { sourceCardId: 'kanan', abilityId: ABILITY },
      },
    ]);
    expect(
      events.filter(
        (e) =>
          e.eventType === TriggerCondition.ON_ENTER_HAND && e.fromZone === ZoneType.WAITING_ROOM
      )
    ).toMatchObject([{ cardInstanceIds: ['bottom'] }]);
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    expect(selectCurrentLiveRevealedCheerCardIds(session.state!, P1)).toEqual(
      cheers.map((c) => c.instanceId)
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
    expect(blades()).toBe(3);
  });

  it.each([
    { label: '日文姓名', card: member('ruby', 'bottom', P1, { name: '黒澤ルビィ' }), hit: true },
    { label: '其他成员', card: duo, hit: false },
    { label: '同名 LIVE', card: live('ruby-live', 'bottom', { name: '黑泽露比' }), hit: false },
  ])('$label 按成员的结构化姓名命中=$hit', ({ card, hit }) => {
    const { session, execute, choose, blades } = startLive(card, prints[1]);
    execute(choose('黑泽露比'));
    expect(advanceReveal(session).success).toBe(true);
    expect(session.state!.players[0].hand.cardIds.includes('bottom')).toBe(hit);
    expect(session.state!.players[0].waitingRoom.cardIds.includes('bottom')).toBe(!hit);
    expect(blades()).toBe(hit ? 6 : 3);
  });

  it('末张命中后刷新，送休事实仍加刀，不能从主卡组展示或回收', () => {
    const { session, execute, choose, blades } = startLive(duo, prints[1], true);
    execute(choose('松浦果南'));
    expect(session.state!.players[0].mainDeck.cardIds).toEqual(['bottom']);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual([]);
    for (const id of [P1, P2]) {
      const view = session.getPlayerViewState(id)!;
      expect(view.activeEffect?.revealedObjectIds).toBeUndefined();
      expect(view.objects[createPublicObjectId('bottom')]?.surface).not.toBe('FRONT');
    }
    expect(session.state!.players[0].hand.cardIds).toEqual(['draw']);
    expect(blades()).toBe(6);
  });

  it('展示时命中牌离开休息室，不替换为另一张同名牌', () => {
    const { session, execute, choose, blades } = startLive();
    execute(choose('小原鞠莉'));
    const other = createCardInstance(duo.data, P1, 'other-copy');
    setState(
      session,
      updatePlayer(registerCards(session.state!, [other]), P1, (player) => ({
        ...player,
        mainDeck: { ...player.mainDeck, cardIds: [...player.mainDeck.cardIds, 'bottom'] },
        waitingRoom: { ...player.waitingRoom, cardIds: [other.instanceId] },
      }))
    );
    expect(advanceReveal(session).success).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toEqual(['draw']);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['other-copy']);
    expect(blades()).toBe(6);
  });

  it('同一实体重新进入休息室时不回收新对象，原送休命中仍加刀', () => {
    const { session, execute, choose, blades } = startLive();
    execute(choose('松浦果南'));
    setState(
      session,
      emitGameEvent(session.state!, createEnterWaitingRoomEvent(['bottom'], ZoneType.HAND, P1, P1))
    );
    expect(advanceReveal(session).success).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toEqual(['draw']);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['bottom']);
    expect(blades()).toBe(6);
  });

  it('主卡组和休息室均为空时不虚构事件或空展示，能正常结束', () => {
    const { session, execute, choose, blades } = startLive(duo, prints[0], true);
    setState(
      session,
      updatePlayer(session.state!, P1, (p) => ({
        ...p,
        mainDeck: { ...p.mainDeck, cardIds: [] },
        hand: { ...p.hand, cardIds: [...p.hand.cardIds, 'bottom'] },
      }))
    );
    execute(choose('松浦果南'));
    expect(
      session.state!.eventLog.some(
        ({ event }) => event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM
      )
    ).toBe(false);
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.pendingAbilities).toEqual([]);
    expect(blades()).toBe(3);
  });

  it('来源离场再登场仍回收命中卡，旧能力不向新对象加刀', () => {
    const { session, execute, choose, blades } = startLive();
    execute(choose('小原鞠莉'));
    const left = sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
      session.state!,
      P1,
      'kanan',
      enqueueTriggeredCardEffects
    )!;
    const returned = playMemberFromZoneToStageSlotWithReplacement(left.gameState, P1, {
      sourceZone: ZoneType.WAITING_ROOM,
      cardId: 'kanan',
      toSlot: SlotPosition.CENTER,
    })!;
    setState(session, returned.gameState);
    expect(advanceReveal(session).success).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toContain('bottom');
    expect(blades()).toBe(3);
  });

  it('送休产生的新诱发须等展示和果南结算结束再处理', () => {
    const { session, execute, choose } = startLive(
      member('PL!N-bp7-011-R', 'bottom', P1, { name: 'ミア・テイラー' })
    );
    execute(choose('渡边曜'));
    expect(session.state!.activeEffect?.stepId).toBe(PUBLIC_REVEAL_DWELL_STEP_ID);
    expect(session.state!.pendingAbilities.map((p) => p.abilityId)).toEqual([MIA]);
    expect(advanceReveal(session).success).toBe(true);
    expect(session.state!.activeEffect?.abilityId).toBe(MIA);
    expect(confirm(session, P1).success).toBe(true);
    expect(session.state!.pendingAbilities).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
  });
});
