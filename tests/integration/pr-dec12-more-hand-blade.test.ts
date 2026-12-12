import { describe, expect, it } from 'vitest';
import { enqueueTriggeredCardEffects } from '../../src/application/card-effect-runner';
import { PR_LIVE_START_MORE_HAND_DRAW_GAIN_BLADE_ABILITY_ID as ABILITY } from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { discardOneHandCardToWaitingRoomAndEnqueueTriggers } from '../../src/application/card-effects/runtime/enter-waiting-room-triggers';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import { playMemberFromZoneToStageSlotWithReplacement } from '../../src/application/card-effects/runtime/play-member-to-stage';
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
import { updatePlayer } from '../../src/domain/entities/game';
import { getMemberEffectiveBladeCount } from '../../src/domain/rules/live-modifiers';
import { createPublicObjectId } from '../../src/online/projector';
import {
  BladeHeartEffect,
  GamePhase,
  HeartColor,
  SlotPosition,
  SubPhase,
  ZoneType,
} from '../../src/shared/types/enums';
import { getPrCardDefinition } from '../fixtures/pr-dec12';
import {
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

const prints = ['PL!-PR-029-PR', 'PL!N-PR-043-PR'];
const [hanayo, emma] = prints.map((code) =>
  createCardInstance(getPrCardDefinition(code), P1, code)
);

function startLive(sources = [hanayo], opponentHand = 0, deckCount = 12, refresh = false) {
  const song = live('song', 'song', {
    requirements: createHeartRequirement({ [HeartColor.BLUE]: 1 }),
  });
  const deck = Array.from({ length: deckCount }, (_, i) =>
    member(`deck-${i}`, `deck-${i}`, P1, {
      bladeHearts: i === 8 ? [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.BLUE }] : [],
    })
  );
  const waiting = refresh ? [member('refill')] : [];
  const otherHand = Array.from({ length: opponentHand }, (_, i) =>
    member('other', `other-${i}`, P2)
  );
  const others = [
    member('left', 'left', P2, { cost: 13 }),
    member('right', 'right', P2, { cost: 13 }),
  ];
  let game = gameWith([...sources, song, ...deck, ...waiting, ...otherHand, ...others]);
  game = stage(stage(hand(hand(game, [song]), otherHand, P2), sources), others, P2);
  game = updatePlayer(game, P1, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: deck.map((card) => card.instanceId) },
    waitingRoom: { ...p.waitingRoom, cardIds: waiting.map((card) => card.instanceId) },
  }));
  const session = sessionFor({
    ...game,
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
  const blades = (source = sources[0]) =>
    getMemberEffectiveBladeCount(session.state!, P1, source.instanceId);
  const cards = () => session.state!.players[0].hand.cardIds;
  return { session, execute, blades, cards };
}

describe('费用15「小泉花阳」「艾玛·维尔德」LIVE开始时手牌领先抽1并获得3个BLADE', () => {
  it.each([hanayo, emma])(
    '$instanceId 实付登场，确认后抽1，额外声援达成LIVE并于结算后清除加刀',
    (source) => {
      expectMemberPlayAtPrintedCost(getPrCardDefinition(source.data.cardCode));
      expect(getCardAbilityDefinitionsForCardCode(source.data.cardCode)).toEqual([
        expect.objectContaining({
          abilityId: ABILITY,
          implemented: true,
          effectText: source.data.cardText,
        }),
      ]);
      const { session, execute, cards, blades } = startLive([source]);
      expect(session.state!.activeEffect).toMatchObject({
        abilityId: ABILITY,
        stepId: 'CONFIRM_ONLY_EFFECT',
        effectText: `${source.data.cardText}（自己手牌1张，对方手牌0张；条件满足；抽1张卡，实际获得[ブレード][ブレード][ブレード]。）`,
      });
      expect(session.state!.activeEffect!.canSkipSelection).not.toBe(true);
      expect(confirm(session, P2).success).toBe(false);
      expect(cards()).toEqual(['deck-0']);
      expect(blades()).toBe(4);
      expect(confirm(session, P1).success).toBe(true);
      expect(cards()).toEqual(['deck-0', 'deck-1']);
      expect(
        session.getPlayerViewState(P2)!.objects[createPublicObjectId('deck-1')]?.surface
      ).not.toBe('FRONT');
      expect(blades()).toBe(7);
      execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
      expect(selectCurrentLiveRevealedCheerCardIds(session.state!, P1)).toEqual(
        Array.from({ length: 7 }, (_, i) => `deck-${i + 2}`)
      );
      execute(createSubmitJudgmentCommand(P1, new Map()));
      execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
      expect(session.state!.liveResolution.liveResults.get('song')).toBe(true);
      execute(createConfirmStepCommand(P1, SubPhase.RESULT_FIRST_SUCCESS_EFFECTS));
      execute(createSubmitScoreCommand(P1));
      execute(createSubmitScoreCommand(P2));
      execute(createConfirmStepCommand(P1, SubPhase.RESULT_ANIMATION));
      execute(createSelectSuccessLiveCommand(P1, 'song'));
      execute(createConfirmStepCommand(P1, SubPhase.RESULT_SETTLEMENT));
      expect(blades()).toBe(4);
    }
  );

  it.each([1, 2])('自己手牌1张，对方%s张，两个奖励均不结算', (count) => {
    const { session, cards, blades } = startLive([emma], count);
    expect(session.state!.activeEffect?.effectText).toContain('条件未满足；不抽卡');
    expect(confirm(session, P1).success).toBe(true);
    expect(cards()).toEqual(['deck-0']);
    expect(blades()).toBe(4);
    expect(session.state!.pendingAbilities).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
  });

  it('同窗先选穗乃果抽牌，由持平变领先，手动确认时重查双方手牌', () => {
    const honoka = member('PL!-bp4-001-R', 'honoka', P1, { cost: 9 });
    const { session, execute, cards, blades } = startLive([hanayo, honoka], 1);
    execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, 'honoka'));
    expect(cards()).toEqual(['deck-0']);
    expect(confirm(session, P1).success).toBe(true);
    expect(session.state!.activeEffect?.effectText).toContain('自己手牌2张，对方手牌1张；条件满足');
    expect(cards()).toEqual(['deck-0', 'deck-1']);
    expect(confirm(session, P1).success).toBe(true);
    expect(cards()).toEqual(['deck-0', 'deck-1', 'deck-2']);
    expect(blades()).toBe(7);
  });

  it('手动选择后先确认，结算时手牌已持平则不能沿用预览结果', () => {
    const { session, execute, cards, blades } = startLive([hanayo, emma]);
    execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, emma.instanceId));
    expect(session.state!.activeEffect).toMatchObject({
      stepId: 'CONFIRM_ONLY_EFFECT',
      sourceCardId: emma.instanceId,
    });
    expect(session.state!.activeEffect?.effectText).toContain('条件满足');
    const discarded = discardOneHandCardToWaitingRoomAndEnqueueTriggers(
      session.state!,
      P1,
      'deck-0',
      {},
      enqueueTriggeredCardEffects
    )!;
    setState(session, discarded.gameState);
    expect(confirm(session, P1).success).toBe(true);
    expect(cards()).toEqual([]);
    expect(blades(emma)).toBe(4);
    expect(session.state!.activeEffect?.sourceCardId).toBe(hanayo.instanceId);
    expect(confirm(session, P1).success).toBe(true);
    expect(session.state!.activeEffect).toBeNull();
  });

  it('两张同文卡顺序发动，各自抽牌且只给自身加刀', () => {
    const { session, execute, cards, blades } = startLive([hanayo, emma]);
    execute(
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        true
      )
    );
    expect(session.state!.activeEffect).toBeNull();
    expect(cards()).toEqual(['deck-0', 'deck-1', 'deck-2']);
    expect(blades(hanayo)).toBe(7);
    expect(blades(emma)).toBe(7);
  });

  it.each([true, false])('来源离场，重登=%s，仍抽牌但不向新对象加刀', (reenter) => {
    const { session, cards, blades } = startLive();
    const left = sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
      session.state!,
      P1,
      hanayo.instanceId,
      enqueueTriggeredCardEffects
    )!;
    const state = reenter
      ? playMemberFromZoneToStageSlotWithReplacement(left.gameState, P1, {
          sourceZone: ZoneType.WAITING_ROOM,
          cardId: hanayo.instanceId,
          toSlot: SlotPosition.CENTER,
        })!.gameState
      : left.gameState;
    setState(session, state);
    expect(confirm(session, P1).success).toBe(true);
    expect(cards()).toEqual(['deck-0', 'deck-1']);
    expect(session.state!.liveResolution.liveModifiers).toEqual([]);
    if (reenter) expect(blades()).toBe(4);
  });

  it('抽到末张立即刷新，补入主卡组的卡不再抽取', () => {
    const { session, cards, blades } = startLive([emma], 0, 2, true);
    expect(confirm(session, P1).success).toBe(true);
    expect(cards()).toEqual(['deck-0', 'deck-1']);
    expect(session.state!.players[0].mainDeck.cardIds).toEqual(['refill']);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual([]);
    expect(blades()).toBe(7);
  });

  it('无牌可抽仍获得3个BLADE', () => {
    const { session, cards, blades } = startLive([hanayo], 0, 1);
    expect(session.state!.activeEffect?.effectText).toContain(
      '条件满足；不抽卡，实际获得[ブレード][ブレード][ブレード]'
    );
    expect(confirm(session, P1).success).toBe(true);
    expect(cards()).toEqual(['deck-0']);
    expect(blades()).toBe(7);
  });
});
