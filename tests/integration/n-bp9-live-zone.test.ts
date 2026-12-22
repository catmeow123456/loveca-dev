import { publicBattleLogViews } from '../helpers/public-battle-log-views';
import { describe, expect, it } from 'vitest';
import {
  N_BP9_003_ACTIVATED_REVEAL_PLACE_MEMBER_DRAW_ABILITY_ID as SHIZUKU,
  N_BP9_009_ACTIVATED_MILL_PLACE_NIJIGASAKI_ABILITY_ID as RINA,
  N_BP9_009_LIVE_START_MOVED_MEMBERS_CHOOSE_HEART_ABILITY_ID as COLOR,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import {
  createActivateAbilityCommand,
  createAutoAdvancePublicEffectChoiceCommand,
  createAutoAdvancePublicRevealCommand,
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import {
  createCardInstance,
  createHeartRequirement,
  type BladeHearts,
  type HeartIcon,
  type CardInstance,
  type MemberCardData,
} from '../../src/domain/entities/card';
import { emitGameEvent, updatePlayer, type GameState } from '../../src/domain/entities/game';
import {
  createEnterStageEvent,
  createEnterHandEvent,
  createEnterWaitingRoomEvent,
  createTurnStartEvent,
} from '../../src/domain/events/game-events';
import {
  getMemberEffectiveBladeCount,
  getMemberEffectiveHeartIcons,
  getLiveCardRequirementModifiers,
} from '../../src/domain/rules/live-modifiers';
import {
  selectCardIdsMovedFromLiveZoneToWaitingThisTurn as moved,
  selectNoBladeHeartMemberCardIdsMovedFromLiveZoneToWaitingThisTurn as oldQuery,
} from '../../src/domain/rules/member-turn-state';
import { createPublicObjectId } from '../../src/online/projector';
import {
  BladeHeartEffect,
  CardType,
  FaceState,
  GamePhase,
  HeartColor as H,
  SlotPosition,
  SubPhase,
  TriggerCondition as T,
  ZoneType as Z,
} from '../../src/shared/types/enums';
import { getBaseCardCode, VALID_RARITIES } from '../../src/shared/utils/card-code';
import prints from '../fixtures/n-bp9-live-zone.json';
import {
  gameWith,
  hand,
  member,
  live,
  stage,
  P1,
  P2,
  setState,
} from '../helpers/modifier-workflow-fixtures';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

function printed(base: string, id: string) {
  const row = prints.find((c) => getBaseCardCode(c.cardCode) === base)!;
  const common = {
    cardCode: row.cardCode,
    name: row.nameCn,
    nameJp: row.nameJp,
    nameCn: row.nameCn,
    groupNames: row.groupNames,
    rare: row.rare,
    unitName: row.unitName ?? undefined,
    unitNameRaw: row.unitNameRaw ?? undefined,
    bladeHearts: (row.bladeHearts ?? []) as BladeHearts,
    cardText: row.cardTextCn,
    cardTextJp: row.cardTextJp,
    cardTextCn: row.cardTextCn,
  };
  return row.cardType === CardType.MEMBER
    ? createCardInstance(
        {
          ...common,
          cardType: CardType.MEMBER,
          cost: row.cost!,
          blade: row.blade!,
          hearts: row.hearts as HeartIcon[],
        } as MemberCardData,
        P1,
        id
      )
    : live(row.cardCode, id, {
        ...common,
        score: row.score!,
        requirements: createHeartRequirement(
          Object.fromEntries(row.requirements.map((h) => [h.color, h.count]))
        ),
      });
}
const shizuku = printed('PL!N-bp9-003', 'shizuku'),
  rina = printed('PL!N-bp9-009', 'rina'),
  song = printed('PL!N-bp9-026', 'monday');
const duo = member('DUO', 'duo', P1, {
  name: '中須かすみ＆三船栞子',
  hearts: [{ color: H.RED, count: 2 }],
  bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: H.YELLOW }],
});
const foreign = member('OTHER', 'other', P1, {
  groupNames: ['Aqours'],
  hearts: [{ color: H.YELLOW, count: 1 }],
});
const hidden = member('HIDDEN-PRIVATE', 'private');
const extra = member('DUPLICATE', 'duplicate', P1, { name: '樱坂雫', hearts: [] });
const fillers = Array.from({ length: 10 }, (_, i) => member('HIDDEN-DECK-' + i, 'deck-' + i));
const activate = (id: string) =>
  createActivateAbilityCommand(P1, id, id === 'rina' ? RINA : SHIZUKU);
function setup(
  sources: CardInstance[],
  cards: CardInstance[],
  deck: CardInstance[] = fillers,
  waiting: CardInstance[] = []
) {
  const opponent = member('OPPONENT', 'opponent', P2);
  let game = stage(
    hand(gameWith([...sources, ...cards, ...deck, ...waiting, opponent]), cards),
    sources
  );
  game = updatePlayer(game, P1, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
    waitingRoom: { ...p.waitingRoom, cardIds: waiting.map((c) => c.instanceId) },
  }));
  game = updatePlayer(game, P2, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: [opponent.instanceId] },
  }));
  let now = 1000;
  const session = createGameSession({ now: () => now });
  session.restoreRuntimeState({
    authorityState: {
      ...game,
      isStarted: true,
      currentPhase: GamePhase.MAIN_PHASE,
      currentSubPhase: SubPhase.NONE,
      turnCount: 2,
    },
    currentPublicSeq: 0,
  });
  expect(session.manualOperationMode).toBe('RULES');
  const state = () => session.state!;
  const effect = () => state().activeEffect!;
  const run = (command: GameCommand) => {
    const result = session.executeCommand(command);
    expect(result.success, command.type + ' ' + result.error).toBe(true);
  };
  const confirm = (card?: string, option?: string) =>
    createConfirmEffectStepCommand(P1, effect().id, card, undefined, undefined, option);
  const advance = () => {
    const e = effect();
    const cmd = createAutoAdvancePublicRevealCommand(
      P2,
      e.id,
      e.publicRevealAutoAdvanceAt!,
      e.publicRevealGeneration!
    );
    expect(session.executeCommand(cmd).success).toBe(false);
    now = e.publicRevealAutoAdvanceAt!;
    run(cmd);
    expect(session.executeCommand(cmd).success).toBe(false);
  };
  const startLive = (ids: string[]) => {
    setState(session, {
      ...state(),
      currentPhase: GamePhase.LIVE_SET_PHASE,
      currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
    });
    for (const id of ids) run(createSetLiveCardCommand(P1, id, true));
    run(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
    run(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  };
  const designate = (color: H) => {
    run(confirm(undefined, color));
    now = effect().publicEffectChoiceAutoAdvanceAt!;
    run(createAutoAdvancePublicEffectChoiceCommand(P2, effect().id, now));
  };
  const costs = () => state().actionHistory.filter((a) => a.type === 'PAY_COST');
  const events = () => session.getPublicEventsSince(0);
  function assertPlacement(id: string, from: Z) {
    const entries = state().eventLog.filter(
      ({ event }) => event.eventType === T.ON_ENTER_LIVE_ZONE && event.cardInstanceId === id
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]?.event).toMatchObject({
      fromZone: from,
      face: FaceState.FACE_UP,
      controllerId: P1,
    });
    expect(state().players[0].waitingRoom.cardIds).toContain(id);
    const moves = events().filter(
      (e) =>
        (e.type === 'CardRevealedAndMoved' || e.type === 'CardMovedPublic') &&
        e.card?.publicObjectId === createPublicObjectId(id)
    );
    expect(moves).toHaveLength(from === Z.HAND ? 2 : 3);
    const summaries = events().filter((e) => e.type === 'CardEffectSummary');
    const kind = from === Z.HAND ? 'DRAW' : 'DIRECT_MILL_TOP';
    for (const logs of publicBattleLogViews(events())) {
      expect(logs.filter((entry) => entry.effectSummary?.kind === kind)).toMatchObject([
        { actorLabel: '先攻', eventIds: expect.arrayContaining([summaries[0]!.eventId]) },
      ]);
    }
    expect(summaries).toMatchObject([
      {
        actorSeat: 'FIRST',
        sourceActionLabel: '起动',
        ...(from === Z.HAND
          ? { effectKind: 'DRAW', draw: { requestedCount: 1, actualCount: 1 }, abilityId: SHIZUKU }
          : {
              effectKind: 'DIRECT_MILL_TOP',
              abilityId: RINA,
              waitingRoomCardCount: 1,
              milledCards: [{ publicObjectId: createPublicObjectId(id) }],
            }),
      },
    ]);
    if (from === Z.WAITING_ROOM)
      expect(moves[0]).toMatchObject({
        actorSeat: 'FIRST',
        from: { zone: Z.MAIN_DECK },
        to: { zone: Z.WAITING_ROOM },
      });
    expect(moves.slice(-2)).toMatchObject([
      { actorSeat: 'FIRST', from: { zone: from }, to: { zone: Z.LIVE_ZONE } },
      { actorSeat: 'FIRST', from: { zone: Z.LIVE_ZONE }, to: { zone: Z.WAITING_ROOM } },
    ]);
    for (const viewer of [P1, P2])
      expect(session.getPlayerRecoveryFrame(viewer, 0)!.publicEvents).toEqual(events());
    expect(JSON.stringify(events())).not.toContain('HIDDEN-');
  }
  return {
    state,
    effect,
    session,
    run,
    confirm,
    advance,
    startLive,
    designate,
    assertPlacement,
    costs,
    events,
  };
}

describe('虹咲 LIVE 区的正面放置与移动历史', () => {
  it.each(prints)('$cardCode $nameCn binds every print and exact paragraph', (row) => {
    const base = getBaseCardCode(row.cardCode);
    const texts = row.cardTextCn.split('\n\n');
    for (const code of [base, ...VALID_RARITIES.map((r) => base + '-' + r)]) {
      const definitions = getCardAbilityDefinitionsForCardCode(code);
      expect(definitions.map((d) => d.effectText)).toEqual(texts);
      for (const d of definitions) {
        expect(d.implemented).toBe(true);
        expect(d.baseCardCodes).toEqual([base]);
        if (d.effectText.startsWith('【起动】')) {
          expect(d).toMatchObject({
            perTurnLimit: 1,
            queued: false,
            activatedUi: { text: texts[0] },
          });
        } else expect(d).toMatchObject({ triggerCondition: T.ON_LIVE_START, queued: true });
      }
    }
  });
  it.each([shizuku, rina])('charges the printed cost for $instanceId', (c) =>
    expectMemberPlayAtPrintedCost(c.data as MemberCardData)
  );
  it('樱坂雫 reveals only the selected member as cost, places it, draws once and then applies 10.5', () => {
    const { state, session, run, confirm, advance, assertPlacement, costs } = setup(
      [shizuku],
      [duo, hidden, foreign, song]
    );
    run(activate('shizuku'));
    expect(state().activeEffect?.selectableCardIds).toEqual(['duo', 'private']);
    for (const id of ['other', 'monday', 'deck-0'])
      expect(session.executeCommand(confirm(id)).success).toBe(false);
    run(confirm());
    expect(costs()).toEqual([]);
    run(activate('shizuku'));
    run(confirm('duo'));
    expect(costs().map((a) => a.payload.revealedHandCardIds)).toEqual([['duo']]);
    expect(state().players[0].hand.cardIds).toEqual(['duo', 'private', 'other', 'monday']);
    for (const viewer of [P1, P2]) {
      const view = session.getPlayerViewState(viewer)!;
      expect(view.activeEffect?.revealedObjectIds).toEqual([createPublicObjectId('duo')]);
      expect(view.objects[createPublicObjectId('duo')].surface).toBe('FRONT');
    }
    expect(
      session.getPlayerViewState(P2)?.objects[createPublicObjectId('private')]?.surface
    ).not.toBe('FRONT');
    advance();
    assertPlacement('duo', Z.HAND);
    expect(state().players[0].hand.cardIds).toEqual(['private', 'other', 'monday', 'deck-0']);
    expect(session.executeCommand(activate('shizuku')).success).toBe(false);
    setState(
      session,
      emitGameEvent(state(), createEnterStageEvent('shizuku', Z.HAND, SlotPosition.LEFT, P1, P1))
    );
    run(activate('shizuku'));
  });
  it('does not start when the exact cost cannot be paid', () => {
    const { session, costs } = setup([rina, shizuku], [song, foreign], []);
    for (const id of ['shizuku', 'rina'])
      expect(session.executeCommand(activate(id)).success).toBe(false);
    expect(costs()).toEqual([]);
  });
  it('keeps a paid reveal and draws even if the card has left hand before placement', () => {
    const { session, state, run, advance, confirm, costs } = setup([shizuku], [duo]);
    run(activate('shizuku'));
    run(confirm('duo'));
    setState(
      session,
      updatePlayer(state(), P1, (p) => ({
        ...p,
        hand: { ...p.hand, cardIds: [] },
        waitingRoom: { ...p.waitingRoom, cardIds: ['duo'] },
      }))
    );
    advance();
    expect(state().players[0].hand.cardIds).toEqual(['deck-0']);
    expect(moved(state(), P1, () => true)).toEqual([]);
    expect(costs()).toHaveLength(1);
    expect(session.executeCommand(activate('shizuku')).success).toBe(false);
  });
  it('does not place a new hand object with the same instance id after revealing', () => {
    const { session, state, run, advance, confirm } = setup([shizuku], [duo]);
    run(activate('shizuku'));
    run(confirm('duo'));
    setState(
      session,
      emitGameEvent(state(), createEnterHandEvent(['duo'], Z.WAITING_ROOM, P1, P1))
    );
    advance();
    expect(state().players[0].hand.cardIds).toEqual(['duo', 'deck-0']);
    expect(moved(state(), P1, () => true)).toEqual([]);
  });
  it('天王寺璃奈 pays before offering the specific milled card, and the member round trip is public', () => {
    const { state, session, run, confirm, advance, assertPlacement, costs } = setup(
      [rina],
      [],
      [duo, ...fillers]
    );
    run(activate('rina'));
    expect(costs().map((a) => a.payload.movedCardIds)).toEqual([['duo']]);
    expect(state().players[0].waitingRoom.cardIds).toEqual(['duo']);
    advance();
    expect(session.executeCommand(confirm(undefined, 'INVALID')).success).toBe(false);
    run(confirm(undefined, 'PLACE'));
    assertPlacement('duo', Z.WAITING_ROOM);
    expect(session.executeCommand(activate('rina')).success).toBe(false);
    expect(moved(state(), P1, () => true)).toEqual(['duo']);
    expect(oldQuery(state(), P1)).toEqual([]);
  });
  it.each(['place', 'decline', 'other group', 'stale', 'reentered'])(
    '璃奈 optional LIVE placement: %s',
    (mode) => {
      const target = mode === 'other group' ? foreign : song;
      const { state, session, run, confirm, advance } = setup([rina], [], [target, ...fillers]);
      run(activate('rina'));
      advance();
      if (mode === 'stale')
        setState(
          session,
          updatePlayer(state(), P1, (p) => ({
            ...p,
            waitingRoom: { ...p.waitingRoom, cardIds: [] },
          }))
        );
      if (mode === 'reentered')
        setState(
          session,
          emitGameEvent(state(), createEnterWaitingRoomEvent(['monday'], Z.HAND, P1, P1))
        );
      if (mode !== 'other group') run(confirm(undefined, mode === 'decline' ? undefined : 'PLACE'));
      expect(state().players[0].liveZone.cardIds).toEqual(mode === 'place' ? ['monday'] : []);
      if (mode === 'place')
        expect(state().players[0].liveZone.cardStates.get('monday')?.face).toBe(FaceState.FACE_UP);
      expect(state().activeEffect).toBeNull();
      expect(session.executeCommand(activate('rina')).success).toBe(false);
    }
  );
  it('cannot place the refreshed cost and cannot track it in the shuffled deck', () => {
    const { session, state, run, events, costs } = setup([rina], [], [duo], fillers);
    run(activate('rina'));
    expect(costs()[0]!.payload.refreshCount).toBe(1);
    for (const viewer of [P1, P2]) {
      const view = session.getPlayerViewState(viewer)!;
      expect(view.table.zones.FIRST_MAIN_DECK?.objectIds ?? []).not.toContain(
        createPublicObjectId('duo')
      );
      expect(JSON.stringify(view)).not.toContain('HIDDEN-DECK-');
    }
    expect(events().filter((e) => e.type === 'CardEffectSummary')).toMatchObject([
      {
        actorSeat: 'FIRST',
        abilityId: RINA,
        waitingRoomCardCount: 1,
        refreshCount: 1,
        milledCards: [],
      },
    ]);
    expect(JSON.stringify(events())).not.toContain('DUO');
    expect(state().activeEffect).toBeNull();
    expect(state().players[0].liveZone.cardIds).toEqual([]);
    expect(state().players[0].mainDeck.cardIds).toContain('duo');
  });
});

describe('PL!N-bp9-026 分数8「Waku Waku! Monday Morning」与虹咲成员的 LIVE 开始', () => {
  it.each([H.RED, H.YELLOW])(
    'resolves a face-down set, actual cleanup, color %s and the exact judgment threshold',
    (color) => {
      // The stage supplies 14 of the 15 Hearts required after all four names. No cheer card supplies Hearts.
      const ally = member('SUPPORT', 'ally', P1, {
        blade: 0,
        hearts: [
          { color: H.PINK, count: 1 },
          { color: H.BLUE, count: 1 },
          { color: H.GREEN, count: 2 },
          { color: H.YELLOW, count: 2 },
          { color: H.PURPLE, count: 6 },
        ],
      });
      const { state, session, run, confirm, startLive, effect, designate } = setup(
        [shizuku, rina, ally],
        [duo, extra, song]
      );
      startLive(['duo', 'duplicate', 'monday']);
      expect(state().players[0].liveZone.cardIds).toEqual(['monday']);
      expect(moved(state(), P1, () => true)).toEqual(['duo', 'duplicate']);
      expect(
        state()
          .eventLog.map(({ event }) => event)
          .filter(
            (event) => event.eventType === T.ON_ENTER_WAITING_ROOM && event.fromZone === Z.LIVE_ZONE
          )
      ).toMatchObject([{ controllerId: P1, cardInstanceIds: ['duo', 'duplicate'] }]);
      expect(oldQuery(state(), P1)).toEqual(['duplicate']);
      expect(effect().canResolveInOrder).toBe(true);
      run(createConfirmEffectStepCommand(P1, effect().id, undefined, undefined, true));
      expect(effect().abilityId).toBe(COLOR);
      expect(effect().effectChoice!.options.map((o) => o.id)).toEqual([
        H.PINK,
        H.RED,
        H.YELLOW,
        H.GREEN,
        H.BLUE,
        H.PURPLE,
      ]);
      for (const invalid of [H.ORANGE, H.GRAY, H.RAINBOW, undefined])
        expect(session.executeCommand(confirm(undefined, invalid)).success).toBe(false);
      designate(color);
      expect(state().activeEffect).toBeNull();
      expect(state().pendingAbilities).toHaveLength(0);
      expect(getMemberEffectiveHeartIcons(state(), P1, 'rina')).toEqual(
        color === H.RED ? [{ color, count: 1 }] : []
      );
      expect(getMemberEffectiveBladeCount(state(), P1, 'shizuku')).toBe(2);
      expect(getLiveCardRequirementModifiers(state().liveResolution, 'monday')).toEqual([
        { color: H.RAINBOW, countDelta: -4 },
      ]);
      run(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
      const cheers = state()
        .eventLog.map((e) => e.event)
        .filter((e) => e.eventType === T.ON_CHEER);
      expect(cheers).toHaveLength(1);
      expect(cheers[0]).toMatchObject({ revealedCardIds: ['deck-3', 'deck-4', 'deck-5'] });
      run(createSubmitJudgmentCommand(P1, new Map()));
      run(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
      expect(state().liveResolution.liveResults.get('monday')).toBe(color === H.RED);
    }
  );
  it('ignores the opponent, earlier turns, non-Nijigasaki members and the wrong zone', () => {
    const current = live('SONG', 'song');
    const { session, state, startLive, run, confirm } = setup(
      [shizuku, rina],
      [current, foreign, duo]
    );
    let game = emitGameEvent(state(), createEnterWaitingRoomEvent(['duo'], Z.LIVE_ZONE, P1, P1));
    game = emitGameEvent(game, createTurnStartEvent(2, P1));
    game = emitGameEvent(game, createEnterWaitingRoomEvent(['opponent'], Z.LIVE_ZONE, P2, P2));
    setState(session, emitGameEvent(game, createEnterWaitingRoomEvent(['duo'], Z.HAND, P1, P1)));
    startLive(['other', 'song']);
    expect(moved(state(), P1, () => true)).toEqual(['other']);
    if (state().activeEffect?.canResolveInOrder)
      run(createConfirmEffectStepCommand(P1, state().activeEffect!.id, undefined, undefined, true));
    else if (state().activeEffect) run(confirm());
    expect(state().activeEffect).toBeNull();
    expect(getMemberEffectiveBladeCount(state(), P1, 'shizuku')).toBe(0);
    expect(getMemberEffectiveHeartIcons(state(), P1, 'rina')).toEqual([]);
  });
  it('a paid main-phase placement remains in history even after leaving the waiting room', () => {
    const { state, session, run, confirm, advance, startLive, designate } = setup(
      [shizuku, rina],
      [song, duo]
    );
    run(activate('shizuku'));
    run(confirm('duo'));
    advance();
    setState(
      session,
      updatePlayer(state(), P1, (p) => ({
        ...p,
        hand: { ...p.hand, cardIds: [...p.hand.cardIds, 'duo'] },
        waitingRoom: { ...p.waitingRoom, cardIds: [] },
      }))
    );
    startLive(['monday']);
    run(confirm('shizuku'));
    expect(state().activeEffect?.effectText).toContain('实际获得1个[ブレード]');
    run(confirm());
    expect(getMemberEffectiveBladeCount(state(), P1, 'shizuku')).toBe(1);
    run(confirm('rina'));
    designate(H.RED);
    expect(getMemberEffectiveHeartIcons(state(), P1, 'rina')).toEqual([{ color: H.RED, count: 1 }]);
    expect(state().activeEffect?.effectText).toContain('实际减少4个[無ハート]');
    run(confirm());
    expect(getLiveCardRequirementModifiers(state().liveResolution, 'monday')).toEqual([
      { color: H.RAINBOW, countDelta: -4 },
    ]);
  });
  it('counts two actual departures by the same physical card, preserving legacy deduplication', () => {
    const { session, state, run, confirm, startLive, advance } = setup([shizuku], [extra, song]);
    run(activate('shizuku'));
    run(confirm('duplicate'));
    advance();
    const returned = updatePlayer(state(), P1, (p) => ({
      ...p,
      hand: { ...p.hand, cardIds: [...p.hand.cardIds, 'duplicate'] },
      waitingRoom: { ...p.waitingRoom, cardIds: [] },
    }));
    setState(
      session,
      emitGameEvent(returned, createEnterHandEvent(['duplicate'], Z.WAITING_ROOM, P1, P1))
    );
    startLive(['duplicate', 'monday']);
    expect(moved(state(), P1, () => true)).toEqual(['duplicate', 'duplicate']);
    expect(oldQuery(state(), P1)).toEqual(['duplicate']);
    run(createConfirmEffectStepCommand(P1, state().activeEffect!.id, undefined, undefined, true));
    expect(getMemberEffectiveBladeCount(state(), P1, 'shizuku')).toBe(2);
    expect(getLiveCardRequirementModifiers(state().liveResolution, 'monday')).toEqual([
      { color: H.RAINBOW, countDelta: -1 },
    ]);
  });
  it('does not transfer a pending Heart to a re-entered Rina', () => {
    const { state, session, startLive, designate } = setup([rina], [duo, live('SONG', 'song')]);
    startLive(['duo', 'song']);
    expect(state().activeEffect?.abilityId).toBe(COLOR);
    setState(
      session,
      emitGameEvent(state(), createEnterStageEvent('rina', Z.HAND, SlotPosition.LEFT, P1, P1))
    );
    designate(H.RED);
    expect(getMemberEffectiveHeartIcons(state(), P1, 'rina')).toEqual([]);
    expect(state().activeEffect).toBeNull();
  });
  it('placing DIVE! triggers its own face-up ability once, after the option resolves', () => {
    const dive = live('PL!N-bp4-026-L', 'dive', {
      name: 'DIVE!',
      score: 5,
      requirements: createHeartRequirement({ RED: 4, BLUE: 3, RAINBOW: 5 }),
      bladeHearts: [
        { effect: BladeHeartEffect.HEART, heartColor: H.RED },
        { effect: BladeHeartEffect.DRAW },
      ],
    });
    const { state, run, advance, confirm } = setup([rina], [], [dive, ...fillers]);
    run(activate('rina'));
    advance();
    expect(state().pendingAbilities).toHaveLength(0);
    run(confirm(undefined, 'PLACE'));
    expect(state().activeEffect?.sourceCardId).toBe('dive');
    run(confirm('rina'));
    expect(getMemberEffectiveBladeCount(state(), P1, 'rina')).toBe(3);
    expect(state().activeEffect).toBeNull();
    expect(state().pendingAbilities).toHaveLength(0);
  });
});
