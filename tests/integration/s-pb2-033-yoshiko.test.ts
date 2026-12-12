import { describe, expect, it } from 'vitest';
import {
  confirmActiveEffectStep,
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import { S_PB2_033_AUTO_ON_CHEER_LIVE_GAIN_TWO_BLUE_HEARTS_ABILITY_ID as AUTO } from '../../src/application/card-effects/ability-ids';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import { playMemberFromZoneToStageSlotWithReplacement } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { moveRevealedCheerCardsAndEnqueueTriggers } from '../../src/application/card-effects/runtime/revealed-cheer-movement-triggers';
import { revealCheerCardsFromMainDeck } from '../../src/application/effects/cheer';
import {
  createConfirmStepCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import {
  createCardInstance,
  createHeartRequirement,
  type CardInstance,
} from '../../src/domain/entities/card';
import { registerCards, updatePlayer, type GameState } from '../../src/domain/entities/game';
import { getMemberEffectiveHeartIcons } from '../../src/domain/rules/live-modifiers';
import {
  GamePhase,
  HeartColor,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { getPb2CardDefinition } from '../fixtures/s-pb2-dec12';
import {
  confirm,
  gameWith,
  hand,
  live,
  member,
  P1,
  P2,
  sessionFor,
  stage,
} from '../helpers/modifier-workflow-fixtures';

const printed = getPb2CardDefinition('PL!S-pb2-033-N');
const yoshiko = createCardInstance(printed, P1, 'yoshiko');

function setup(deck: CardInstance[], sources = [yoshiko]) {
  const game = stage(gameWith([...sources, ...deck]), sources);
  return updatePlayer(game, P1, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
  }));
}
function cheer(game: GameState, additional = false, playerId = P1) {
  const batch = revealCheerCardsFromMainDeck(game, playerId, 1, { additional });
  return enqueueTriggeredCardEffects(batch.gameState, [TriggerCondition.ON_CHEER], {
    cheerEvents: [batch.cheerEvent],
  });
}
function blue(game: GameState, id = 'yoshiko') {
  return getMemberEffectiveHeartIcons(game, P1, id)
    .filter((h) => h.color === HeartColor.BLUE)
    .reduce((n, h) => n + h.count, 0);
}
function uses(game: GameState) {
  return game.actionHistory.filter(
    (a) => a.payload.abilityId === AUTO && a.payload.step === 'ABILITY_USE'
  );
}
function resolve(game: GameState) {
  const open = resolvePendingCardEffects(game).gameState;
  expect(open.activeEffect?.abilityId).toBe(AUTO);
  return confirmActiveEffectStep(open, P1, open.activeEffect!.id);
}
describe('PL!S-pb2-033 费用15「津岛善子」', () => {
  it.each([0, 1, 4])('普通声援中有 %i 张 LIVE 时，实演所需的三个蓝 HEART 只从成员获得', (count) => {
    const song = live('song', 'song', { requirements: createHeartRequirement({ BLUE: 3 }) });
    const deck = [
      member('set-draw'),
      ...Array.from({ length: 6 }, (_, i) =>
        i < count ? live('other-live-' + i) : member('filler-' + i)
      ),
      member('spare'),
    ];
    const state = hand(registerCards(setup(deck), [song]), [song]);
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
    execute(createSetLiveCardCommand(P1, 'song', true));
    execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
    execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    expect(session.state!.liveResolution.firstPlayerCheerCardIds).toHaveLength(6);
    expect(session.state!.activeEffect?.effectText).toContain(`已公开${count}张`);
    expect(blue(session.state!)).toBe(1);
    expect(confirm(session, P1).success).toBe(true);
    expect(blue(session.state!)).toBe(count ? 3 : 1);
    expect(uses(session.state!)).toHaveLength(1);
    execute(createSubmitJudgmentCommand(P1, new Map()));
    expect(session.state!.liveResolution.liveResults.get('song')).toBe(count > 0);
    expect(
      session
        .state!.liveResolution.playerRemainingHearts.get(P1)
        ?.some((h) => h.color === HeartColor.BLUE && h.count > 0)
    ).toBe(false);
  });
  it('追加声援不产生新待机，先公开后移走的追加 LIVE 仍满足已诱发的条件', () => {
    const queued = cheer(setup([member('first'), live('extra'), member('tail')]));
    const after = cheer(queued, true);
    expect(after.pendingAbilities).toHaveLength(1);
    const moved = moveRevealedCheerCardsAndEnqueueTriggers(after, P1, ['extra'], 'HAND', {
      id: 'earlier',
      abilityId: 'test:earlier',
      controllerId: P1,
      sourceCardId: 'yoshiko',
    })!.gameState;
    expect(moved.resolutionZone.cardIds).not.toContain('extra');
    const done = resolve(moved);
    expect(blue(done)).toBe(3);
    expect(uses(done)).toHaveLength(1);
    expect(cheer(done).pendingAbilities).toHaveLength(0);
  });
  it('仅追加、对方普通声援均不诱发，己方普通声援未命中也消耗本回合次数', () => {
    const game = setup([member('first'), live('second'), member('tail')]);
    expect(cheer(game, true).pendingAbilities).toEqual([]);
    const enemy = createCardInstance(live('enemy').data, P2, 'enemy');
    const other = updatePlayer(registerCards(game, [enemy]), P2, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: ['enemy'] },
    }));
    const opponentCheered = cheer(other, false, P2);
    expect(opponentCheered.pendingAbilities).toEqual([]);
    const done = resolve(cheer(opponentCheered));
    expect(blue(done)).toBe(1);
    expect(uses(done)).toHaveLength(1);
    expect(cheer(done).pendingAbilities).toEqual([]);
  });
  it('相同卡号的两个来源分别计次，顺序发动各加两个蓝心，离场仅清本实例', () => {
    const second = createCardInstance(printed, P1, 'second');
    const game = cheer(setup([live('hit'), live('later'), member('tail')], [yoshiko, second]));
    const open = resolvePendingCardEffects(game).gameState;
    expect(open.activeEffect?.canResolveInOrder).toBe(true);
    const done = confirmActiveEffectStep(open, P1, open.activeEffect!.id, null, undefined, true);
    expect(done.activeEffect).toBeNull();
    expect(uses(done).map((a) => a.payload.sourceCardId)).toEqual(['yoshiko', 'second']);
    expect([blue(done), blue(done, 'second')]).toEqual([3, 3]);
    expect(cheer(done).pendingAbilities).toEqual([]);
    const left = sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
      done,
      P1,
      'yoshiko',
      enqueueTriggeredCardEffects
    )!.gameState;
    expect(left.liveResolution.liveModifiers.filter((m) => m.abilityId === AUTO)).toMatchObject([
      { target: 'SOURCE_MEMBER', sourceCardId: 'second' },
    ]);
  });
  it('旧待机不能给离场重登的实体加心，新实例仍能诱发', () => {
    const game = cheer(setup([live('first'), live('second'), member('tail')]));
    const left = sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
      game,
      P1,
      'yoshiko',
      enqueueTriggeredCardEffects
    )!.gameState;
    const returned = playMemberFromZoneToStageSlotWithReplacement(left, P1, {
      sourceZone: ZoneType.WAITING_ROOM,
      cardId: 'yoshiko',
      toSlot: SlotPosition.CENTER,
    })!.gameState;
    const done = resolvePendingCardEffects(returned).gameState;
    expect(done.pendingAbilities).toHaveLength(0);
    expect(blue(done)).toBe(1);
    expect(blue(resolve(cheer(done)))).toBe(3);
  });
});
