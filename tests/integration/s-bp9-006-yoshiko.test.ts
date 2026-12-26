import { describe, expect, it } from 'vitest';
import { revealCheerCardsFromMainDeck } from '../../src/application/effects/cheer';
import {
  moveRevealedCheerCards,
  selectCurrentLiveRevealedCheerCardIds,
} from '../../src/application/effects/cheer-selection';
import { enqueueTriggeredCardEffects } from '../../src/application/card-effect-runner';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import { playMemberFromZoneToStageSlotWithReplacement } from '../../src/application/card-effects/runtime/play-member-to-stage';
import {
  S_BP9_006_ACTIVATED_DISCARD_AQOURS_SELF_POSITION_CHANGE_ABILITY_ID as ACTIVATE,
  S_BP9_006_AUTO_ON_CHEER_MOVED_AQOURS_GRANT_ALL_ABILITY_ID as CHEER,
} from '../../src/application/card-effects/ability-ids';
import { canUseAbilityThisTurn } from '../../src/application/card-effects/runtime/ability-turn-limit';
import {
  createActivateAbilityCommand,
  createConfirmEffectStepCommand,
} from '../../src/application/game-commands';
import { updatePlayer } from '../../src/domain/entities/game';
import {
  addLiveModifier,
  getCheerCardEffectiveBladeHearts,
} from '../../src/domain/rules/live-modifiers';
import { projectPlayerViewState } from '../../src/online/projector';
import {
  BladeHeartEffect,
  GamePhase,
  HeartColor,
  SlotPosition as Slot,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import {
  confirm,
  gameWith,
  hand,
  live,
  member,
  P1,
  P2,
  setState,
  stage,
} from '../helpers/modifier-workflow-fixtures';
import {
  sessionFor,
  checkPrints,
  cheer,
  daydream,
  judge,
  openLive,
  yoshiko,
} from '../helpers/s-bp9-aqours';

const aqours = { groupNames: ['Aqours'] };
const activate = createActivateAbilityCommand(P1, 'yoshiko', ACTIVATE);
const all = [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.RAINBOW }];

function setup(allowCost = true) {
  const ally = member('TEST-ally', 'ally', P1, {
    ...aqours,
    blade: 4,
    hearts: [
      { color: HeartColor.RED, count: 2 },
      { color: HeartColor.GREEN, count: 1 },
      { color: HeartColor.BLUE, count: 1 },
      { color: HeartColor.GRAY, count: 1 },
    ],
  });
  const cards = [yoshiko(), ally];
  const costs = [
    member('TEST-wrong'),
    ...(allowCost
      ? [live('TEST-L', 'cost', aqours), member('secret-member', 'secret-cost', P1, aqours)]
      : []),
  ];
  const deck = [
    member('TEST-a', 'a', P1, aqours),
    live('TEST-b', 'b', aqours),
    member('TEST-c', 'c', P1, aqours),
    member('TEST-score', 'score', P1, {
      ...aqours,
      bladeHearts: [{ effect: BladeHeartEffect.SCORE }],
    }),
    member('TEST-other'),
    member('TEST-other2'),
    member('TEST-other3'),
    member('TEST-spare'),
  ];
  const game = hand(stage(gameWith([...cards, ...costs, ...deck, daydream()]), cards), costs);
  return sessionFor({
    ...updatePlayer(game, P1, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
    })),
    currentPhase: GamePhase.MAIN_PHASE,
    currentSubPhase: SubPhase.NONE,
    activePlayerIndex: 0,
    firstPlayerIndex: 0,
    waitingForInput: false,
    waitingPlayerId: null,
    manualOperationMode: 'RULES',
  });
}

function step(session: ReturnType<typeof setup>, cardId?: string, slot?: Slot) {
  return session.executeCommand(
    createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, cardId, slot)
  );
}
function swapped() {
  const session = setup();
  expect(session.executeCommand(activate).success).toBe(true);
  expect(step(session, 'cost').success).toBe(true);
  expect(step(session, undefined, Slot.CENTER).success).toBe(true);
  return session;
}

describe('PL!S-bp9-006 费用2「津岛善子」', () => {
  it('registers both full paragraphs and the activated text for all prints', () =>
    checkPrints('MEMBER', [ACTIVATE, CHEER]));
  it('pays one private Aqours card before the mandatory swap, then logs the actual movements once', () => {
    expect(setup(false).executeCommand(activate).success).toBe(false);
    const session = setup();
    expect(session.executeCommand(activate).success).toBe(true);
    const before = session.state!;
    expect(before.activeEffect?.selectableCardIds).toEqual(['cost', 'secret-cost']);
    expect(projectPlayerViewState(before, P2).activeEffect?.selectableObjectIds).toBeUndefined();
    expect(projectPlayerViewState(before, P1).activeEffect?.selectableObjectIds).toHaveLength(2);
    expect(step(session, 'TEST-wrong').success).toBe(false);
    expect(step(session).success).toBe(false);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual([]);
    expect(step(session, 'cost').success).toBe(true);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['cost']);
    expect(session.state!.players[0].memberSlots.slots.LEFT).toBe('yoshiko');
    expect(step(session, undefined, Slot.LEFT).success).toBe(false);
    expect(step(session, undefined, Slot.CENTER).success).toBe(true);
    const state = session.state!;
    expect(state.players[0].memberSlots.slots).toMatchObject({ LEFT: 'ally', CENTER: 'yoshiko' });
    expect(new Set(state.players[0].positionMovedThisTurn)).toEqual(new Set(['ally', 'yoshiko']));
    expect(
      state.eventLog.filter(
        ({ event }) => event.eventType === TriggerCondition.ON_MEMBER_SLOT_MOVED
      )
    ).toHaveLength(2);
    expect(state.actionHistory.filter((a) => a.type === 'PAY_COST')).toMatchObject([
      { playerId: P1, payload: { abilityId: ACTIVATE, discardedCardIds: ['cost'] } },
    ]);
    expect(state.activeEffect).toBeNull();
    expect(session.executeCommand(activate).success).toBe(false);
    const events = session.getPublicEventsSince(0);
    expect(
      events.filter((e) => e.type === 'PlayerDeclared' && e.declarationType === 'ACTIVATE_ABILITY')
    ).toMatchObject([{ actorSeat: 'FIRST', publicValue: ACTIVATE }]);
    expect(events.filter((e) => e.type === 'CardMovedPublic')).toMatchObject([
      {
        actorSeat: 'FIRST',
        card: { publicObjectId: 'obj_cost' },
        from: { zone: 'HAND' },
        to: { zone: 'WAITING_ROOM' },
      },
      {
        actorSeat: 'FIRST',
        card: { publicObjectId: 'obj_yoshiko' },
        from: { slot: 'LEFT' },
        to: { slot: 'CENTER' },
      },
      {
        actorSeat: 'FIRST',
        card: { publicObjectId: 'obj_ally' },
        from: { slot: 'CENTER' },
        to: { slot: 'LEFT' },
      },
    ]);
    for (const seat of [P1, P2])
      expect(session.getPlayerRecoveryFrame(seat, 0)?.publicEvents).toEqual(events);
    expect(JSON.stringify(events)).not.toContain('secret-');
  });
  it('rejects a departed hand card without spending the use or moving the member', () => {
    const session = setup();
    expect(session.executeCommand(activate).success).toBe(true);
    setState(
      session,
      updatePlayer(session.state!, P1, (p) => ({
        ...p,
        hand: { ...p.hand, cardIds: p.hand.cardIds.filter((id) => id !== 'cost') },
        mainDeck: { ...p.mainDeck, cardIds: [...p.mainDeck.cardIds, 'cost'] },
      }))
    );
    expect(step(session, 'cost').success).toBe(false);
    expect(
      session.state!.actionHistory.filter(
        (a) => a.type === 'PAY_COST' || a.payload.step === 'ABILITY_USE'
      )
    ).toEqual([]);
    expect(step(session, 'secret-cost').success).toBe(true);
    expect(step(session, undefined, Slot.RIGHT).success).toBe(true);
    expect(session.state!.players[0].memberSlots.slots.RIGHT).toBe('yoshiko');
    expect(
      session.getPublicEventsSince(0).filter((e) => e.type === 'CardMovedPublic')
    ).toHaveLength(2);
  });
  it('does not apply an old paid swap to a new lifecycle and allows the new copy to activate', () => {
    const session = setup();
    expect(session.executeCommand(activate).success).toBe(true);
    expect(step(session, 'secret-cost').success).toBe(true);
    const left = sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
      session.state!,
      P1,
      'yoshiko',
      enqueueTriggeredCardEffects
    )!.gameState;
    const entered = playMemberFromZoneToStageSlotWithReplacement(left, P1, {
      sourceZone: ZoneType.WAITING_ROOM,
      cardId: 'yoshiko',
      toSlot: Slot.LEFT,
    })!.gameState;
    setState(session, entered);
    expect(step(session, undefined, Slot.RIGHT).success).toBe(true);
    expect(session.state!.players[0].memberSlots.slots.LEFT).toBe('yoshiko');
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['secret-cost']);
    expect(session.executeCommand(activate).success).toBe(true);
  });

  it.each([[], ['a'], ['a', 'b']].map((ids) => ({ ids })))(
    'uses the actual chosen markers in judgment ($ids)',
    ({ ids }) => {
      const session = openLive(swapped().state!);
      cheer(session);
      const state = session.state!;
      expect(state.liveResolution.firstPlayerCheerCardIds).toHaveLength(7);
      expect(state.activeEffect).toMatchObject({
        abilityId: CHEER,
        selectableCardIds: ['a', 'b', 'c'],
        minSelectableCards: 0,
        maxSelectableCards: 2,
      });
      for (const invalid of [['a', 'a'], ['a', 'b', 'c'], ['score'], ['TEST-other']]) {
        expect(confirm(session, P1, invalid).success).toBe(false);
      }
      expect(confirm(session, P1, ids).success).toBe(true);
      const after = session.state!;
      expect(after.activeEffect).toBeNull();
      expect(canUseAbilityThisTurn(after, P1, CHEER, 'yoshiko')).toBe(false);
      for (const id of ['a', 'b', 'c']) {
        const expected = ids.includes(id) ? all : [];
        expect(getCheerCardEffectiveBladeHearts(after, P1, id)).toEqual(expected);
        for (const viewer of [P1, P2]) {
          const result = projectPlayerViewState(after, viewer).match.liveResult;
          expect(result?.effectiveCheerBladeHearts?.['obj_' + id]).toEqual(expected);
          expect(result?.cheerBladeHeartGrantAbilityIds?.['obj_' + id]).toBe(
            ids.includes(id) ? CHEER : undefined
          );
        }
      }
      expect(judge(session)).toBe(ids.length === 2);
    }
  );
  it('does not trigger outside center and consumes the center trigger even without a moved target', () => {
    const initial = setup().state!;
    const left = openLive(initial);
    cheer(left);
    expect(canUseAbilityThisTurn(left.state!, P1, CHEER, 'yoshiko')).toBe(true);
    const center = openLive(
      updatePlayer(swapped().state!, P1, (p) => ({
        ...p,
        positionMovedThisTurn: ['off-stage'],
        movedToStageThisTurn: ['ally'],
      }))
    );
    cheer(center);
    expect(center.state!.activeEffect).toBeNull();
    expect(canUseAbilityThisTurn(center.state!, P1, CHEER, 'yoshiko')).toBe(false);
  });
  it.each([true, false])(
    'counts a re-revealed physical card once in judgment, without transferring a previous grant (grant first: %s)',
    (grantFirst) => {
      const session = openLive(swapped().state!);
      cheer(session);
      if (grantFirst) expect(confirm(session, P1, ['a']).success).toBe(true);
      const moved = moveRevealedCheerCards(session.state!, P1, ['a'], 'MAIN_DECK_TOP')!;
      const revealed = revealCheerCardsFromMainDeck(moved.gameState, P1, 1, { additional: true });
      expect(revealed.cheerCardIds).toEqual(['a']);
      setState(session, revealed.gameState);
      expect(selectCurrentLiveRevealedCheerCardIds(session.state!, P1)).toHaveLength(8);
      expect(getCheerCardEffectiveBladeHearts(session.state!, P1, 'a')).toEqual([]);
      if (!grantFirst) expect(confirm(session, P1, ['a']).success).toBe(true);
      expect(judge(session)).toBe(false);
    }
  );
  it('rechecks effective grants and revealed entities as one selection, including later color replacement', () => {
    const session = openLive(swapped().state!);
    cheer(session);
    const state = session.state!;
    setState(
      session,
      addLiveModifier(state, {
        kind: 'CHEER_CARD_BLADE_HEART_GRANT',
        playerId: P1,
        maxMemberCost: 9,
        heartColor: HeartColor.ORANGE,
      })
    );
    expect(confirm(session, P1, ['b', 'a']).success).toBe(false);
    expect(getCheerCardEffectiveBladeHearts(session.state!, P1, 'b')).toEqual([]);
    setState(session, {
      ...state,
      resolutionZone: {
        ...state.resolutionZone,
        revealedCardIds: state.resolutionZone.revealedCardIds.filter((id) => id !== 'b'),
      },
    });
    expect(confirm(session, P1, ['a', 'b']).success).toBe(false);
    expect(confirm(session, P1, ['a']).success).toBe(true);
    const recolored = addLiveModifier(session.state!, {
      kind: 'CHEER_CARD_HEART_COLOR_REPLACEMENT',
      playerId: P1,
      fromColors: [HeartColor.RAINBOW],
      toColor: HeartColor.YELLOW,
    });
    expect(getCheerCardEffectiveBladeHearts(recolored, P1, 'a')).toEqual([
      { effect: BladeHeartEffect.HEART, heartColor: HeartColor.YELLOW },
    ]);
  });
});
