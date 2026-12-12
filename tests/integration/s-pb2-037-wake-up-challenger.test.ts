import { describe, expect, it } from 'vitest';
import { ABILITY_ORDER_SELECTION_ID } from '../../src/application/card-effect-runner';
import { S_PB2_037_LIVE_START_ACTIVATE_LOW_COST_MEMBERS_ABILITY_ID as ABILITY } from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { selectCurrentLiveRevealedCheerCardIds } from '../../src/application/effects/cheer-selection';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createCardInstance, createHeartIcon } from '../../src/domain/entities/card';
import { updatePlayer, type GameState } from '../../src/domain/entities/game';
import { toggleMemberOrientation } from '../../src/domain/entities/zone';
import type { MemberStateChangedEvent } from '../../src/domain/events/game-events';
import { addMemberCostLiveModifierForMember } from '../../src/domain/rules/live-modifiers';
import { addMemberEffectActivationProhibitionUntilTurnEnd } from '../../src/domain/rules/member-effect-activation-prohibitions';
import {
  GamePhase,
  HeartColor,
  OrientationState,
  SubPhase,
  TriggerCondition,
} from '../../src/shared/types/enums';
import { getPb2CardDefinition } from '../fixtures/s-pb2-dec12';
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

const data = getPb2CardDefinition('PL!S-pb2-037-L');
const four = member('four', 'four', P1, {
  cost: 4,
  blade: 2,
  hearts: [createHeartIcon(HeartColor.GREEN, 1), createHeartIcon(HeartColor.RED, 2)],
});
const two = member('two', 'two', P1, {
  cost: 2,
  blade: 1,
  hearts: [createHeartIcon(HeartColor.BLUE, 1), createHeartIcon(HeartColor.RED, 2)],
});
const five = member('five', 'five', P1, { cost: 5, blade: 4 });
const opponent = member('other', 'other', P2, { cost: 4 });

function startLive(waiting = ['four', 'two', 'five'], copies = 1) {
  const songs = Array.from({ length: copies }, (_, i) => createCardInstance(data, P1, `song-${i}`));
  const deck = Array.from({ length: 10 }, (_, i) => member(`deck-${i}`));
  const cards = [four, two, five];
  let game = stage(
    stage(hand(gameWith([...songs, ...deck, ...cards, opponent]), songs), cards),
    [opponent],
    P2
  );
  game = updatePlayer(game, P1, (p) => ({
    ...p,
    memberSlots: waiting.reduce(toggleMemberOrientation, p.memberSlots),
    mainDeck: { ...p.mainDeck, cardIds: deck.map((card) => card.instanceId) },
  }));
  game = updatePlayer(game, P2, (p) => ({
    ...p,
    memberSlots: toggleMemberOrientation(p.memberSlots, opponent.instanceId),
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
  for (const song of songs) execute(createSetLiveCardCommand(P1, song.instanceId, true));
  execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  const orientation = (id: string, owner = 0) =>
    session.state!.players[owner].memberSlots.cardStates.get(id)?.orientation;
  return { session, execute, orientation };
}

function changes(game: GameState) {
  return game.eventLog
    .map(({ event }) => event)
    .filter(
      (event): event is MemberStateChangedEvent =>
        event.eventType === TriggerCondition.ON_MEMBER_STATE_CHANGED
    );
}

describe('PL!S-pb2-037-L 分数2「Wake up, Challenger!!」', () => {
  it('LIVE 开始确认后仅己方费用≤4的待机成员活跃，实际声援与判定使用恢复后的成员', () => {
    expect(getCardAbilityDefinitionsForCardCode(data.cardCode)).toEqual([
      expect.objectContaining({ abilityId: ABILITY, implemented: true, effectText: data.cardText }),
    ]);
    const { session, execute, orientation } = startLive();
    const effect = session.state!.activeEffect!;
    expect(effect).toMatchObject({
      abilityId: ABILITY,
      stepId: 'CONFIRM_ONLY_EFFECT',
      effectText: data.cardText,
    });
    expect(changes(session.state!)).toEqual([]);
    expect(orientation('four')).toBe(OrientationState.WAITING);
    expect(confirm(session, P2).success).toBe(false);
    expect(confirm(session, P1).success).toBe(true);
    expect(orientation('four')).toBe(OrientationState.ACTIVE);
    expect(orientation('two')).toBe(OrientationState.ACTIVE);
    expect(orientation('five')).toBe(OrientationState.WAITING);
    expect(orientation('other', 1)).toBe(OrientationState.WAITING);
    const events = changes(session.state!);
    expect(events.map((event) => event.cardInstanceId)).toEqual(['four', 'two']);
    for (const event of events) {
      expect(event).toMatchObject({
        previousOrientation: OrientationState.WAITING,
        nextOrientation: OrientationState.ACTIVE,
        cause: { kind: 'CARD_EFFECT', playerId: P1, sourceCardId: 'song-0', abilityId: ABILITY },
      });
    }
    const action = session.state!.actionHistory.find(
      ({ payload }) => payload.step === 'ACTIVATE_LOW_COST_MEMBERS'
    );
    expect(action?.payload.memberStateChangedEventIds).toEqual(
      events.map((event) => event.eventId)
    );
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    expect(selectCurrentLiveRevealedCheerCardIds(session.state!, P1)).toEqual([
      'deck-1',
      'deck-2',
      'deck-3',
    ]);
    execute(createSubmitJudgmentCommand(P1, new Map()));
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
    expect(session.state!.liveResolution.liveResults.get('song-0')).toBe(true);
  });

  it('结算时使用修正后的费用，已活跃的成员不重复产生事件', () => {
    const { session, orientation } = startLive(['four', 'five']);
    let game = session.state!;
    for (const [memberCardId, countDelta] of [
      ['four', 1],
      ['five', -1],
    ] as const) {
      game = addMemberCostLiveModifierForMember(game, {
        playerId: P1,
        memberCardId,
        countDelta,
        sourceCardId: 'two',
        abilityId: 'adjust-cost',
      })!.gameState;
    }
    setState(session, game);
    expect(confirm(session, P1).success).toBe(true);
    expect(changes(session.state!).map((e) => e.cardInstanceId)).toEqual(['five']);
    expect(orientation('four')).toBe(OrientationState.WAITING);
    expect(orientation('two')).toBe(OrientationState.ACTIVE);
    expect(orientation('five')).toBe(OrientationState.ACTIVE);
  });

  it('禁止因效果变为活跃时不产生伪事件且正常结束', () => {
    const { session, orientation } = startLive();
    setState(
      session,
      addMemberEffectActivationProhibitionUntilTurnEnd(session.state!, {
        affectedPlayerIds: [P1],
        sourceCardId: 'other',
        abilityId: 'prohibit',
      })
    );
    expect(confirm(session, P1).success).toBe(true);
    expect(orientation('four')).toBe(OrientationState.WAITING);
    expect(orientation('two')).toBe(OrientationState.WAITING);
    expect(changes(session.state!)).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.pendingAbilities).toEqual([]);
  });

  it.each([true, false])(
    '两个待机能力，顺序发动=%s，第二张无目标时续行且不重复产生事件',
    (ordered) => {
      const { session, execute } = startLive(['four'], 2);
      expect(session.state!.activeEffect?.abilityId).toBe(ABILITY_ORDER_SELECTION_ID);
      execute(
        createConfirmEffectStepCommand(
          P1,
          session.state!.activeEffect!.id,
          ordered ? undefined : 'song-1',
          undefined,
          ordered
        )
      );
      if (!ordered) {
        expect(session.state!.activeEffect?.stepId).toBe('CONFIRM_ONLY_EFFECT');
        expect(changes(session.state!)).toEqual([]);
        expect(confirm(session, P1).success).toBe(true);
        expect(session.state!.activeEffect?.stepId).toBe('CONFIRM_ONLY_EFFECT');
        expect(confirm(session, P1).success).toBe(true);
      }
      expect(changes(session.state!).map((e) => e.cardInstanceId)).toEqual(['four']);
      expect(session.state!.activeEffect).toBeNull();
      expect(session.state!.pendingAbilities).toEqual([]);
    }
  );
});
