import { describe, expect, it } from 'vitest';
import {
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  PL_BP9_018_LIVE_START_DISCARD_WAIT_OPPONENT_ORIGINAL_HEART_TWO_ABILITY_ID as START,
  PL_BP9_018_ON_ENTER_DISCARD_WAIT_OPPONENT_ORIGINAL_HEART_TWO_ABILITY_ID as ENTER,
  PL_BP9_022_CONTINUOUS_BIBI_WAIT_REPLACEMENT_ABILITY_ID as REPLACE,
  PL_PB2_006_ACTIVATED_WAIT_SELF_DISCARD_WAIT_LOW_ORIGINAL_HEART_OPPONENT_ABILITY_ID as MAKI,
  PB1_015_OWN_EFFECT_WAIT_OPPONENT_LOW_COST_DRAW_ABILITY_ID as DRAW,
  SP_BP5_005_AUTO_MAIN_PHASE_CARD_ENTER_WAITING_ROOM_PAY_ENERGY_RECOVER_ABILITY_ID as REACTION,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { getCopyableOnEnterDefinitions } from '../../src/application/card-effects/runtime/temporary-on-enter-ability-grants';
import { playMemberFromZoneToEmptySlot } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { returnStageMemberToHandAndEnqueueTriggers } from '../../src/application/card-effects/runtime/return-stage-member-to-hand';
import { confirmPublicSelectionIfNeeded } from '../helpers/public-card-selection-confirmation';
import { waitStageMembersAndEnqueueTriggers } from '../../src/application/card-effects/runtime/wait-stage-members';
import {
  clearPreviousStageMemberInstanceState,
  setMemberOrientation,
} from '../../src/application/effects/member-state';
import {
  createActivateAbilityCommand,
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createPlayMemberToSlotCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  createSubmitScoreCommand,
  createSelectSuccessLiveCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import {
  createCardInstance,
  createHeartRequirement,
  type BladeHearts,
  type HeartIcon,
} from '../../src/domain/entities/card';
import {
  emitGameEvent,
  registerCards,
  updatePlayer,
  type GameState,
} from '../../src/domain/entities/game';
import {
  addCardToStatefulZone,
  addMemberBelowMember,
  placeCardInSlot,
} from '../../src/domain/entities/zone';
import {
  createEnterStageEvent,
  createLiveStartEvent,
  type MemberStateChangedEvent,
} from '../../src/domain/events/game-events';
import {
  addLiveModifier,
  getMemberEffectiveHeartIcons,
} from '../../src/domain/rules/live-modifiers';
import { addMemberWaitProtectionUntilLiveEnd } from '../../src/domain/rules/member-wait-protections';
import { createPublicObjectId, projectPlayerViewState } from '../../src/online/projector';
import {
  CardType,
  GamePhase,
  HeartColor as H,
  OrientationState as O,
  SlotPosition as S,
  SubPhase,
  TriggerCondition as T,
  ZoneType as Z,
} from '../../src/shared/types/enums';
import { VALID_RARITIES } from '../../src/shared/utils/card-code';
import prints from '../fixtures/pl-bp9-bibi.json';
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
import { publicBattleLogViews } from '../helpers/public-battle-log-views';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const [n, f] = prints;
const nico = member(n.cardCode, 'source', P1, {
  ...n,
  name: n.nameCn,
  cardText: n.cardTextCn,
  cardType: CardType.MEMBER,
  hearts: n.hearts as HeartIcon[],
  bladeHearts: (n.bladeHearts ?? []) as BladeHearts,
});
const winter = live(f.cardCode, 'winter', {
  ...f,
  name: f.nameCn,
  cardText: f.cardTextCn,
  cardType: CardType.LIVE,
  requirements: createHeartRequirement(
    Object.fromEntries(f.requirements.map((h) => [h.color, h.count]))
  ),
  bladeHearts: f.bladeHearts as BladeHearts,
});
const secondWinter = {
  ...winter,
  instanceId: 'winter2',
  data: { ...winter.data, cardCode: 'PL!-bp9-022-SECL' },
};
const low = member('LOW', 'low', P2, {
  cost: 2,
  groupNames: ['Aqours'],
  hearts: [{ color: H.BLUE, count: 2 }],
});
const high = member('HIGH', 'high', P2, { cost: 4, hearts: [{ color: H.RED, count: 3 }] });
const discard = member('DISCARD', 'discard');
const hidden = member('PRIVATE-HAND', 'secret');
const deck = Array.from({ length: 9 }, (_, i) => member('DECK', 'deck-' + i));
const otherDeck = member('OTHER-DECK', 'other-deck', P2);
const observer = member('PL!-pb1-015-P+', 'observer', P1, { cost: 11, unitName: 'BiBi' });
const cause = {
  kind: 'CARD_EFFECT' as const,
  playerId: P1,
  sourceCardId: 'source',
  abilityId: ENTER,
};
const grants = (game: GameState) =>
  game.liveResolution.liveModifiers.filter((m) => m.abilityId === REPLACE);
const waits = (game: GameState) =>
  game.eventLog
    .map((x) => x.event)
    .filter((e): e is MemberStateChangedEvent => e.eventType === T.ON_MEMBER_STATE_CHANGED);
const orientation = (game: GameState, id = 'low') =>
  game.players[1].memberSlots.cardStates.get(id)?.orientation;
const withSuccess = (game: GameState, ids: readonly string[]) =>
  updatePlayer(game, P1, (p) => ({ ...p, successZone: { ...p.successZone, cardIds: ids } }));
function protect(game: GameState) {
  return addMemberWaitProtectionUntilLiveEnd(game, {
    affectedPlayerId: P2,
    sourceCardId: 'protection',
    abilityId: 'test:protect',
  });
}
function setup(
  source = nico,
  success: string[] = ['winter'],
  targets = [low, high],
  watchers = false
) {
  let game = gameWith([
    source,
    winter,
    secondWinter,
    ...targets,
    discard,
    hidden,
    ...deck,
    otherDeck,
    observer,
  ]);
  game = stage(
    stage(hand(game, [discard, hidden]), watchers ? [source, observer] : [source]),
    targets,
    P2
  );
  game = updatePlayer(game, P1, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
  }));
  game = updatePlayer(game, P2, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: ['other-deck'] },
  }));
  return withSuccess(
    { ...game, isStarted: true, turnCount: 2, currentPhase: GamePhase.MAIN_PHASE },
    success
  );
}
function enter(game: GameState) {
  return enqueueTriggeredCardEffects(
    emitGameEvent(game, createEnterStageEvent('source', Z.HAND, S.LEFT, P1, P1)),
    [T.ON_ENTER_STAGE]
  );
}
function start(game: GameState) {
  const event = createLiveStartEvent(P1, []);
  return enqueueTriggeredCardEffects(emitGameEvent(game, event), [T.ON_LIVE_START], {
    liveStartEvents: [event],
  });
}
function resolve(game: GameState) {
  return sessionFor(resolvePendingCardEffects(game).gameState);
}
type Session = ReturnType<typeof sessionFor>;
function execute(session: Session, command: GameCommand) {
  const result = session.executeCommand(command);
  expect(result.success, command.type + ' ' + result.error).toBe(true);
}
function pick(session: Session, id?: string, actor = P1) {
  execute(session, createConfirmEffectStepCommand(actor, session.state!.activeEffect!.id, id));
}
function replaceHearts(game: GameState, memberCardId: string, count: number) {
  return addLiveModifier(game, {
    kind: 'MEMBER_ORIGINAL_HEART_REPLACEMENT',
    playerId: P2,
    sourceCardId: memberCardId,
    memberCardId,
    hearts: [{ color: H.RED, count }],
    abilityId: 'test:original',
  });
}
function assertReplacement(session: Session) {
  const state = session.state!;
  expect(orientation(state)).toBe(O.ACTIVE);
  expect(state.activeEffect).toBeNull();
  expect(state.pendingAbilities).toEqual([]);
  expect(grants(state)).toMatchObject([
    {
      target: 'SOURCE_MEMBER',
      sourceCardId: 'source',
      playerId: P1,
      hearts: [{ color: H.PURPLE, count: 2 }],
    },
  ]);
  expect(waits(state).filter((e) => e.cardInstanceId === 'low')).toEqual([]);
  expect(
    state.actionHistory.some((a) => a.type === 'TRIGGER_ABILITY' && a.payload.abilityId === DRAW)
  ).toBe(false);
  const publicEvents = session.getPublicEventsSince(0);
  expect(
    publicEvents.filter((e) => e.type === 'EffectFeedback' && e.mode === 'APPLIED')
  ).toMatchObject([
    {
      actorSeat: 'FIRST',
      sourceObjectId: createPublicObjectId('source'),
      targets: [
        {
          objectId: createPublicObjectId('source'),
          changes: [{ kind: 'HEART', color: H.PURPLE, delta: 2 }],
        },
      ],
    },
  ]);
  for (const viewer of [P1, P2]) {
    const view = projectPlayerViewState(state, viewer);
    expect(view.objects[createPublicObjectId('low')].orientation).toBe(O.ACTIVE);
  }
  for (const rows of publicBattleLogViews(publicEvents)) {
    expect(JSON.stringify(rows)).not.toContain('PRIVATE-HAND');
  }
}

describe('PL!-bp9-018 费用5「矢泽日香（矢泽妮可）」及 PL!-bp9-022 分数4「冬天给予的预感」', () => {
  it('uses the complete exported paragraphs and independent timings for every print', () => {
    expectMemberPlayAtPrintedCost(nico.data);
    for (const rare of [...VALID_RARITIES, 'P＋', 'FUTURE']) {
      const code = 'PL!-bp9-018-' + rare;
      expect(getCardAbilityDefinitionsForCardCode(code)).toMatchObject([
        {
          abilityId: ENTER,
          baseCardCodes: ['PL!-bp9-018'],
          category: 'ON_ENTER',
          sourceZone: 'PLAYED_MEMBER',
          triggerCondition: T.ON_ENTER_STAGE,
          queued: true,
          implemented: true,
          effectText: n.cardTextCn,
        },
        {
          abilityId: START,
          baseCardCodes: ['PL!-bp9-018'],
          category: 'LIVE_START',
          sourceZone: 'STAGE_MEMBER',
          triggerCondition: T.ON_LIVE_START,
          queued: true,
          implemented: true,
          effectText: n.cardTextCn,
        },
      ]);
      expect(getCopyableOnEnterDefinitions(code).map((d) => d.abilityId)).toEqual([ENTER]);
      expect(getCardAbilityDefinitionsForCardCode('PL!-bp9-022-' + rare)).toMatchObject([
        {
          abilityId: REPLACE,
          baseCardCodes: ['PL!-bp9-022'],
          category: 'CONTINUOUS',
          sourceZone: 'SUCCESS_LIVE_CARD',
          queued: false,
          implemented: true,
          effectText: f.cardTextCn,
        },
      ]);
    }
  });

  it('pays five on actual entry, privately discards once and forces the original-heart target', () => {
    const energy = Array.from({ length: 5 }, (_, i) =>
      createCardInstance({ cardType: CardType.ENERGY, cardCode: 'E', name: 'E' }, P1, 'e' + i)
    );
    let game = hand(
      stage(
        gameWith([nico, ...energy, low, high, discard, hidden, ...deck, otherDeck]),
        [low, high],
        P2
      ),
      [nico, discard, hidden]
    );
    game = updatePlayer(game, P1, (p) => ({
      ...p,
      energyZone: energy.reduce((z, c) => addCardToStatefulZone(z, c.instanceId), p.energyZone),
      mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
    }));
    game = updatePlayer(game, P2, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: ['other-deck'] },
    }));
    game = addLiveModifier(game, {
      kind: 'HEART',
      target: 'SOURCE_MEMBER',
      sourceCardId: 'low',
      playerId: P2,
      abilityId: 'test:bonus',
      hearts: [{ color: H.PINK, count: 5 }],
    });
    const session = sessionFor({
      ...game,
      isStarted: true,
      turnCount: 2,
      currentPhase: GamePhase.MAIN_PHASE,
    });
    expect(session.manualOperationMode).toBe('RULES');
    execute(session, createPlayMemberToSlotCommand(P1, 'source', S.LEFT));
    expect(session.state!.activeEffect).toMatchObject({
      abilityId: ENTER,
      selectableCardIds: ['discard', 'secret'],
      canSkipSelection: true,
    });
    expect(
      [...session.state!.players[0].energyZone.cardStates.values()].every(
        (s) => s.orientation === O.WAITING
      )
    ).toBe(true);
    const other = projectPlayerViewState(session.state!, P2);
    expect(other.activeEffect?.selectableObjectIds).toBeUndefined();
    expect(JSON.stringify(other)).not.toContain('PRIVATE-HAND');
    const invalid = (id: string, actor = P1) =>
      session.executeCommand(
        createConfirmEffectStepCommand(actor, session.state!.activeEffect!.id, id)
      );
    expect(invalid('low').success).toBe(false);
    expect(invalid('discard', P2).success).toBe(false);
    pick(session, 'discard');
    expect(session.state!.activeEffect?.selectableCardIds).toEqual(['low']);
    expect(invalid('high').success).toBe(false);
    expect(
      session.executeCommand(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id))
        .success
    ).toBe(false);
    pick(session, 'low');
    expect(waits(session.state!)).toMatchObject([
      { cause: { kind: 'CARD_EFFECT', sourceCardId: 'source', abilityId: ENTER, playerId: P1 } },
    ]);
    expect(orientation(session.state!)).toBe(O.WAITING);
    expect(session.state!.players[0].hand.cardIds).toEqual(['secret']);
    expect(
      session.state!.actionHistory.filter(
        (a) => a.type === 'PAY_COST' && a.payload.abilityId === ENTER
      )
    ).toMatchObject([{ payload: { discardedCardIds: ['discard'] } }]);
    const events = session.getPublicEventsSince(0);
    const moves = events.filter(
      (e) =>
        e.type === 'CardMovedPublic' && e.from?.zone === Z.HAND && e.to?.zone === Z.WAITING_ROOM
    );
    expect(moves).toMatchObject([
      { actorSeat: 'FIRST', card: { publicObjectId: createPublicObjectId('discard') } },
    ]);
    expect(JSON.stringify(events)).not.toContain('PRIVATE-HAND');
    for (const rows of publicBattleLogViews(events))
      expect(rows.filter((row) => row.eventIds.includes(moves[0]!.eventId))).toHaveLength(1);
  });

  it.each([enter, start])(
    'accepts decline, no payment, no target and stale choices for %s',
    (trigger) => {
      const declined = resolve(trigger(setup()));
      pick(declined);
      expect(declined.state!.players[0].hand.cardIds).toEqual(['discard', 'secret']);
      expect(declined.state!.activeEffect).toBeNull();
      const empty = resolve(
        trigger(updatePlayer(setup(), P1, (p) => ({ ...p, hand: { ...p.hand, cardIds: [] } })))
      );
      if (empty.state!.activeEffect) pick(empty);
      expect(empty.state!.activeEffect).toBeNull();
      const paid = resolve(trigger(protect(setup())));
      pick(paid, 'discard');
      expect(paid.state!.players[0].waitingRoom.cardIds).toContain('discard');
      expect(paid.state!.activeEffect).toBeNull();
      expect(grants(paid.state!)).toEqual([]);
      const stale = resolve(trigger(replaceHearts(setup(), 'high', 1)));
      pick(stale, 'discard');
      expect(stale.state!.activeEffect?.selectableCardIds).toContain('high');
      setState(stale, replaceHearts(stale.state!, 'high', 4));
      pick(stale, 'high');
      expect(stale.state!.activeEffect).toBeNull();
      expect(orientation(stale.state!, 'high')).toBe(O.ACTIVE);
      expect(grants(stale.state!)).toEqual([]);
      const vanished = resolve(trigger(setup()));
      setState(
        vanished,
        updatePlayer(vanished.state!, P1, (p) => ({
          ...p,
          hand: { ...p.hand, cardIds: ['secret'] },
        }))
      );
      pick(vanished, 'discard');
      expect(vanished.state!.activeEffect).toBeNull();
      expect(vanished.state!.players[0].waitingRoom.cardIds).not.toContain('discard');
    }
  );
  it('waives only the copied entry cost and uses the actual non-BiBi host', () => {
    const host = member('TEST-COPY', 'source');
    const session = resolve({
      ...setup(host),
      pendingAbilities: [
        {
          id: 'copy',
          abilityId: ENTER,
          controllerId: P1,
          sourceCardId: 'source',
          timingId: T.ON_ENTER_STAGE,
          eventIds: [],
          mandatory: true,
          onEnterInvocation: {
            definitionSourceCardCode: n.cardCode,
            waiveActivationCosts: true,
            grantId: 'copy',
          },
        },
      ],
    });
    expect(session.state!.activeEffect?.selectableCardIds).toEqual(['low']);
    pick(session, 'low');
    expect(orientation(session.state!)).toBe(O.WAITING);
    expect(session.state!.players[0].hand.cardIds).toEqual(['discard', 'secret']);
    expect(grants(session.state!)).toEqual([]);
  });

  it('finishes the target and replacement before the discard reaction', () => {
    const reaction = member('PL!SP-bp5-005-P', 'reaction', P1, { groupNames: ['Liella!'] });
    const energy = createCardInstance(
      { cardType: CardType.ENERGY, cardCode: 'E', name: 'E' },
      P1,
      'energy'
    );
    const game = updatePlayer(registerCards(setup(), [reaction, energy]), P1, (p) => ({
      ...p,
      memberSlots: placeCardInSlot(p.memberSlots, S.RIGHT, 'reaction'),
      energyZone: addCardToStatefulZone(p.energyZone, 'energy'),
    }));
    const session = resolve(enter(game));
    pick(session, 'discard');
    expect(session.state!.activeEffect?.abilityId).toBe(ENTER);
    expect(session.state!.pendingAbilities.map((p) => p.abilityId)).toEqual([REACTION]);
    expect(grants(session.state!)).toEqual([]);
    pick(session, 'low');
    expect(grants(session.state!)).toHaveLength(1);
    expect(session.state!.activeEffect?.abilityId).toBe(REACTION);
  });

  it('resolves two independent granted copies as the host, with no BiBi benefit', () => {
    const host = member('LL-bp8-001-R+', 'source', P1, {
      name: '矢澤にこ&宮下愛&セラス 柳田 リリエンフェルト',
      cost: 15,
    });
    const copies = [
      { ...nico, instanceId: 'first-copy' },
      { ...nico, instanceId: 'second-copy' },
    ];
    const game = updatePlayer(
      registerCards(
        setup(host, ['winter'], [low, { ...high, data: { ...high.data, hearts: [] } }]),
        copies
      ),
      P1,
      (p) => ({
        ...p,
        memberSlots: copies.reduce(
          (zone, copy) => addMemberBelowMember(zone, S.LEFT, copy.instanceId),
          p.memberSlots
        ),
      })
    );
    const queued = start(game);
    const [first, second] = queued.pendingAbilities;
    expect(first.abilityInstanceId).not.toBe(second.abilityInstanceId);
    const session = resolve(queued);
    execute(
      session,
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        false,
        second.id
      )
    );
    for (const [copy, cost, target] of [
      [second, 'discard', 'low'],
      [first, 'secret', 'high'],
    ] as const) {
      expect(session.state!.activeEffect?.abilityInstanceId).toBe(copy.abilityInstanceId);
      pick(session, cost);
      expect(session.state!.activeEffect?.abilityInstanceId).toBe(copy.abilityInstanceId);
      pick(session, target);
    }
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['discard', 'secret']);
    expect(waits(session.state!).map((e) => e.cardInstanceId)).toEqual(['low', 'high']);
    expect(grants(session.state!)).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
  });

  it('keeps a paid discard and suppresses the opponent wait and all its observers', () => {
    const session = resolve(enter(setup(nico, ['winter', 'winter2'], [low, high], true)));
    pick(session, 'discard');
    pick(session, 'low');
    assertReplacement(session);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['discard']);
    expect(waits(session.state!)).toEqual([]);
    expect(grants(withSuccess(session.state!, []))).toHaveLength(1);
    expect(grants(clearPreviousStageMemberInstanceState(session.state!, P1, 'source'))).toEqual([]);
  });
  it('replaces both waits of cost-9 Eli as a single batch, retaining actual costs', () => {
    const eli = member('PL!-bp3-002-P', 'source', P1, { cost: 9, unitName: '「BiBi」' });
    const session = resolve(enter(setup(eli, ['winter2'], [low, high], true)));
    pick(session, 'discard');
    execute(
      session,
      createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, null, null, false, null, [
        'low',
        'high',
      ])
    );
    assertReplacement(session);
    expect(orientation(session.state!, 'high')).toBe(O.ACTIVE);
    expect(waits(session.state!)).toEqual([]);
    const feedback = session.getPublicEventsSince(0).filter((e) => e.type === 'EffectFeedback');
    expect(feedback.flatMap((e) => (e.fieldAction ? [e.fieldAction] : []))).toEqual([
      { kind: 'WINTER_RETURN', liveObjectId: 'obj_winter2', objectIds: ['obj_low', 'obj_high'] },
    ]);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['discard']);
    expect(
      session.state!.actionHistory.find((a) => a.payload.abilityId === REPLACE)?.payload
        .replacedTargetCardIds
    ).toEqual(['low', 'high']);
  });
  it('attributes an opponent-selected wait replacement to cost-7 Nico', () => {
    const old = member('PL!-bp4-009-R', 'source', P1, { cost: 7, unitName: 'BiBi' });
    const session = resolve(enter(setup(old, ['winter'], [low, high], true)));
    expect(session.state!.activeEffect?.awaitingPlayerId).toBe(P2);
    pick(session, 'low', P2);
    assertReplacement(session);
  });
  it('keeps cost-2 Maki waiting and her hand cost paid when the later opponent wait is replaced', () => {
    const maki = member('PL!-pb2-006-R', 'source', P1, { cost: 2, unitName: 'BiBi' });
    const session = sessionFor(
      setup(maki, ['winter'], [{ ...low, data: { ...low.data, hearts: [] } }])
    );
    execute(session, createActivateAbilityCommand(P1, 'source', MAKI));
    pick(session, 'discard');
    pick(session, 'low');
    assertReplacement(session);
    expect(session.state!.players[0].memberSlots.cardStates.get('source')!.orientation).toBe(
      O.WAITING
    );
    expect(session.state!.players[0].waitingRoom.cardIds).toContain('discard');
    expect(waits(session.state!)).toHaveLength(1);
    expect(session.executeCommand(createActivateAbilityCommand(P1, 'source', MAKI)).success).toBe(
      false
    );
  });
  function reenter(game: GameState, playerId = P1, id = 'source') {
    const returned = returnStageMemberToHandAndEnqueueTriggers(
      game,
      playerId,
      id,
      enqueueTriggeredCardEffects
    )!;
    return playMemberFromZoneToEmptySlot(returned.gameState, playerId, {
      cardId: id,
      toSlot: S.LEFT,
      sourceZone: Z.HAND,
    })!.gameState;
  }

  it.each([false, true])(
    'checks actual cost-9 Maki across the public choice, reentered=%s',
    (reentered) => {
      const maki = member('PL!-PR-006-PR', 'source', P1, { cost: 9, unitName: 'BiBi' });
      const session = resolve(enter(setup(maki)));
      if (reentered) setState(session, reenter(session.state!));
      execute(
        session,
        createConfirmEffectStepCommand(
          P1,
          session.state!.activeEffect!.id,
          undefined,
          undefined,
          undefined,
          'wait_opponent_low_cost'
        )
      );
      confirmPublicSelectionIfNeeded(session);
      expect(session.state!.activeEffect).toBeNull();
      if (reentered) {
        expect(orientation(session.state!)).toBe(O.WAITING);
        expect(grants(session.state!)).toEqual([]);
      } else assertReplacement(session);
    }
  );

  it.each([
    'source-before',
    'source-after',
    'source-left',
    'target-after',
    'success-left',
    'protected-after',
  ])('revalidates replacement and stage objects at resolution: %s', (when) => {
    const queued = enter(setup());
    const session = resolve(when === 'source-before' ? reenter(queued) : queued);
    pick(session, 'discard');
    const game = session.state!;
    if (when === 'source-after') setState(session, reenter(game));
    if (when === 'source-left')
      setState(
        session,
        returnStageMemberToHandAndEnqueueTriggers(game, P1, 'source', enqueueTriggeredCardEffects)!
          .gameState
      );
    if (when === 'target-after') setState(session, reenter(game, P2, 'low'));
    if (when === 'success-left') setState(session, withSuccess(game, []));
    if (when === 'protected-after') setState(session, protect(game));
    pick(session, 'low');
    expect(grants(session.state!)).toEqual([]);
    expect(orientation(session.state!)).toBe(
      when === 'target-after' || when === 'protected-after' ? O.ACTIVE : O.WAITING
    );
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.players[0].waitingRoom.cardIds).toContain('discard');
  });

  it('uses current unprotected targets and only the current member’s effects, once per batch', () => {
    const batch = (game: GameState, ids: readonly string[], sourceCardId = 'source') =>
      waitStageMembersAndEnqueueTriggers(game, {
        playerId: P2,
        memberCardIds: ids,
        cause: { ...cause, sourceCardId },
        enqueueTriggeredCardEffects,
      });
    const game = protect(setup());
    const blocked = batch(game, ['low']);
    expect(grants(blocked.gameState)).toEqual([]);
    const result = batch(game, ['low', 'high', 'high', 'missing']);
    expect(result.actuallyWaitedMemberCardIds).toEqual([]);
    expect(result.memberStateChangedEventIds).toEqual([]);
    expect(grants(result.gameState)).toHaveLength(1);
    expect(grants(batch(result.gameState, ['high']).gameState)).toHaveLength(2);
    expect(batch(game, ['high'], 'winter').actuallyWaitedMemberCardIds).toEqual(['high']);
    const normal = batch(setup(member('NON-BIBI', 'source')), ['low', 'high']);
    expect(normal.actuallyWaitedMemberCardIds).toEqual(['low', 'high']);
    expect(grants(normal.gameState)).toEqual([]);
    const own = setMemberOrientation(game, P1, 'source', O.WAITING, cause)!;
    expect(own.changed).toBe(true);
    expect(grants(own.gameState)).toEqual([]);
    const byRule = setMemberOrientation(game, P2, 'high', O.WAITING, {
      kind: 'RULE_ACTION',
      playerId: P1,
    })!;
    expect(byRule.changed).toBe(true);
    expect(grants(batch(byRule.gameState, ['high']).gameState)).toEqual([]);
  });

  it.each([true, false])(
    'judges using only the purple Hearts actually gained at LIVE start, replacement=%s',
    (replacement) => {
      // Without a previous successful copy the stage lacks exactly two purple Hearts.
      const ally = member('ALLY', 'ally', P1, {
        blade: 0,
        hearts: [
          { color: H.YELLOW, count: 1 },
          { color: H.PURPLE, count: 1 },
          { color: H.GREEN, count: 4 },
        ],
      });
      const game = registerCards(setup(nico, replacement ? ['winter2'] : []), [ally]);
      const session = sessionFor({
        ...hand(
          updatePlayer(game, P1, (p) => ({
            ...p,
            memberSlots: placeCardInSlot(p.memberSlots, S.CENTER, 'ally'),
          })),
          [winter]
        ),
        currentPhase: GamePhase.LIVE_SET_PHASE,
        currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
      });
      execute(session, createSetLiveCardCommand(P1, 'winter', true));
      execute(session, createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
      execute(session, createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
      expect(session.state!.activeEffect?.abilityId).toBe(START);
      pick(session, 'discard');
      pick(session, 'low');
      expect(orientation(session.state!)).toBe(replacement ? O.ACTIVE : O.WAITING);
      expect(
        getMemberEffectiveHeartIcons(session.state!, P1, 'source')
          .filter((h) => h.color === H.PURPLE)
          .reduce((sum, h) => sum + h.count, 0)
      ).toBe(replacement ? 3 : 1);
      if (session.state!.currentSubPhase === SubPhase.PERFORMANCE_LIVE_START_EFFECTS)
        execute(session, createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
      execute(session, createSubmitJudgmentCommand(P1, new Map()));
      execute(session, createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
      expect(session.state!.liveResolution.liveResults.get('winter')).toBe(replacement);
      expect(session.state!.liveResolution.playerScores.get(P1)).toBe(replacement ? 4 : 0);
      if (replacement) {
        if (session.state!.currentSubPhase === SubPhase.RESULT_FIRST_SUCCESS_EFFECTS)
          execute(session, createConfirmStepCommand(P1, SubPhase.RESULT_FIRST_SUCCESS_EFFECTS));
        execute(session, createSubmitScoreCommand(P1));
        execute(session, createSubmitScoreCommand(P2));
        execute(session, createConfirmStepCommand(P1, SubPhase.RESULT_ANIMATION));
        execute(session, createSelectSuccessLiveCommand(P1, 'winter'));
        execute(session, createConfirmStepCommand(P1, SubPhase.RESULT_SETTLEMENT));
        expect(session.state!.turnCount).toBe(3);
        expect(grants(session.state!)).toEqual([]);
      }
    }
  );
});
