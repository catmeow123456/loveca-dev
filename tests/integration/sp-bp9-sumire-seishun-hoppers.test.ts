import { describe, expect, it } from 'vitest';
import {
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  SP_BP9_004_AUTO_LIELLA_BELOW_RECOVER_LIVE_ABILITY_ID as RECOVER,
  SP_BP9_026_LIVE_START_THREE_BELOW_GAIN_SCORE_ABILITY_ID as START,
  SP_BP9_026_LIVE_SUCCESS_STACK_DECK_TOP_ABILITY_ID as SUCCESS,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { stackMemberCardBelowStageMember } from '../../src/application/card-effects/runtime/actions';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import { moveMemberBetweenSlotsAndEnqueueTriggers } from '../../src/application/card-effects/runtime/member-slot-moved-triggers';
import { playMemberFromZoneToStageSlotWithReplacement } from '../../src/application/card-effects/runtime/play-member-to-stage';
import {
  createAutoAdvancePublicCardSelectionCommand,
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
  type CardInstance,
  type HeartIcon,
} from '../../src/domain/entities/card';
import { updatePlayer, type GameState } from '../../src/domain/entities/game';
import { addEnergyBelowMember, addMemberBelowMember } from '../../src/domain/entities/zone';
import {
  addMemberCostLiveModifierForMember,
  getLiveCardScoreModifier,
} from '../../src/domain/rules/live-modifiers';
import {
  CardType,
  GamePhase,
  HeartColor,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { VALID_RARITIES } from '../../src/shared/utils/card-code';
import rows from '../fixtures/sp-bp9-sumire-seishun-hoppers.json';
import { gameWith, hand, live, member, P1, P2, stage } from '../helpers/modifier-workflow-fixtures';
import { publicBattleLogViews } from '../helpers/public-battle-log-views';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const sumire = member(rows.MEMBER.cardCode, 'sumire', P1, {
  ...rows.MEMBER,
  cardType: CardType.MEMBER,
  name: rows.MEMBER.nameCn,
  cardText: rows.MEMBER.cardTextCn,
  hearts: rows.MEMBER.hearts as HeartIcon[],
});
const song = live(rows.LIVE.cardCode, 'hoppers', {
  ...rows.LIVE,
  cardType: CardType.LIVE,
  name: rows.LIVE.nameCn,
  cardText: rows.LIVE.cardTextCn,
  bladeHearts: rows.LIVE.bladeHearts as BladeHearts,
  requirements: createHeartRequirement(
    Object.fromEntries(rows.LIVE.requirements.map(({ color, count }) => [color, count]))
  ),
});
const liella = (id: string) => member('LIELLA-' + id, id, P1, { groupNames: ['Liella!'] });
const target = live('OTHER-LIVE', 'recover', { score: 1 });
const belowEvents = (game: GameState) =>
  game.eventLog.filter(
    ({ event }) => event.eventType === TriggerCondition.ON_MEMBER_PLACED_BELOW_MEMBER
  );
const uses = (game: GameState) =>
  game.actionHistory.filter(
    (a) => a.payload.abilityId === RECOVER && a.payload.step === 'ABILITY_USE'
  );
const costChange = (game: GameState, id: string, delta: number) =>
  addMemberCostLiveModifierForMember(game, {
    playerId: P1,
    sourceCardId: id,
    memberCardId: id,
    abilityId: 'change-cost',
    countDelta: delta,
  })!.gameState;

function play(
  options: {
    top?: CardInstance;
    below?: number;
    last?: boolean;
    noHost?: boolean;
    failed?: boolean;
    chisato?: boolean;
  } = {}
) {
  const {
    top = liella('hidden-top'),
    below = 3,
    last = false,
    noHost = false,
    failed = false,
    chisato = false,
  } = options;
  const partner = chisato
    ? member('PL!SP-bp7-003-P', 'partner', P1, {
        cost: 10,
        blade: 2,
        name: '岚千砂都',
        groupNames: ['Liella!'],
        hearts: [
          { color: HeartColor.RED, count: 1 },
          { color: HeartColor.YELLOW, count: 1 },
          { color: HeartColor.PURPLE, count: 2 },
        ],
      })
    : member('PARTNER', 'partner', P1, {
        cost: 10,
        blade: 1,
        hearts: failed
          ? []
          : [
              { color: HeartColor.RED, count: 1 },
              { color: HeartColor.PURPLE, count: 2 },
              { color: HeartColor.YELLOW, count: 2 },
              { color: HeartColor.BLUE, count: 6 },
            ],
      });
  const costly = member('COSTLY', 'costly', P1, {
    cost: 9,
    blade: 0,
    hearts: chisato
      ? [
          { color: HeartColor.YELLOW, count: 1 },
          { color: HeartColor.BLUE, count: 6 },
        ]
      : [],
  });
  const own = [sumire, partner, costly];
  const opponent = member('OPPONENT', 'opponent', P2);
  const opponentDeck = member('OTHER-DECK', 'other-deck', P2);
  const deck = [
    member('draw'),
    member('cheer1'),
    member('cheer2'),
    ...(chisato ? [member('cheer3'), member('cheer4'), member('cheer5')] : []),
    top,
    ...(last ? [] : [member('secret-next')]),
  ];
  const attached = [
    member('attached'),
    live('attached-live'),
    ...(chisato ? [member('first'), member('second')] : []),
    createCardInstance({ cardType: CardType.ENERGY, cardCode: 'E', name: 'E' }, P1, 'e'),
  ];
  const waiting = [target, member('not-a-live')];
  let game = stage(
    stage(
      hand(gameWith([...own, opponent, opponentDeck, song, ...deck, ...attached, ...waiting]), [
        song,
      ]),
      own
    ),
    [opponent],
    P2
  );
  game = updatePlayer(game, P1, (p) => {
    let slots = p.memberSlots;
    if (chisato) {
      slots = addMemberBelowMember(slots, SlotPosition.CENTER, 'first');
      slots = addMemberBelowMember(slots, SlotPosition.CENTER, 'second');
    }
    if (below >= 1) slots = addMemberBelowMember(slots, SlotPosition.LEFT, 'attached');
    if (below >= 2) slots = addMemberBelowMember(slots, SlotPosition.CENTER, 'attached-live');
    if (below >= 3) slots = addEnergyBelowMember(slots, SlotPosition.CENTER, 'e');
    return {
      ...p,
      memberSlots: slots,
      mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
      waitingRoom: { ...p.waitingRoom, cardIds: waiting.map((c) => c.instanceId) },
    };
  });
  game = updatePlayer(game, P2, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: ['other-deck'] },
  }));
  game = costChange(game, 'costly', 1);
  game = noHost ? costChange(game, 'sumire', 8) : costChange(game, 'partner', -1);
  let now = 1000;
  const session = createGameSession({ now: () => now });
  const restore = (authorityState: GameState) =>
    session.restoreRuntimeState({ authorityState, currentPublicSeq: 0 });
  restore({
    ...game,
    isStarted: true,
    currentPhase: GamePhase.LIVE_SET_PHASE,
    currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
    turnCount: 2,
  });
  const state = () => session.state!;
  const effect = () => state().activeEffect!;
  const run = (cmd: GameCommand) => {
    const result = session.executeCommand(cmd);
    expect(result.success, cmd.type + ' ' + result.error).toBe(true);
  };
  const select = (id?: string, player = P1) =>
    createConfirmEffectStepCommand(player, effect().id, id);
  const events = () => session.getPublicEventsSince(0);
  expect(session.manualOperationMode).toBe('RULES');
  run(createSetLiveCardCommand(P1, 'hoppers', true));
  run(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  run(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  expect(effect().abilityId).toBe(START);
  expect(getLiveCardScoreModifier(state().liveResolution, 'hoppers')).toBe(0);
  run(select());
  expect(getLiveCardScoreModifier(state().liveResolution, 'hoppers')).toBe(Number(below >= 3));
  run(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
  run(createSubmitJudgmentCommand(P1, new Map()));
  expect(state().liveResolution.liveResults.get('hoppers')).toBe(!failed);
  if (!failed) expect(state().liveResolution.playerScores.get(P1)).toBe(5 + Number(below >= 3));
  run(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
  if (!failed) expect(effect().abilityId).toBe(SUCCESS);
  return {
    session,
    state,
    effect,
    select,
    run,
    events,
    restore,
    advance: () => {
      const deadline = effect().publicCardSelectionAutoAdvanceAt!;
      const cmd = createAutoAdvancePublicCardSelectionCommand(P2, effect().id, deadline);
      expect(session.executeCommand(cmd).success).toBe(false);
      now = deadline;
      run(cmd);
      expect(session.executeCommand(cmd).success).toBe(false);
    },
  };
}

it('registers all prints, separate full paragraphs and printed member cost', () => {
  for (const [row, ids] of [
    [rows.MEMBER, [RECOVER]],
    [rows.LIVE, [START, SUCCESS]],
  ] as const) {
    const base = row.cardCode.replace(/-[^-]+$/, '');
    const defs = getCardAbilityDefinitionsForCardCode(base);
    expect(defs.map((d) => d.abilityId)).toEqual(ids);
    expect(defs.map((d) => d.effectText)).toEqual(row.cardTextCn.split('\n\n'));
    expect(defs.every((d) => d.implemented && d.queued && d.baseCardCodes.includes(base))).toBe(
      true
    );
    for (const rare of [...VALID_RARITIES, 'P＋', 'FUTURE'])
      expect(getCardAbilityDefinitionsForCardCode(base + '-' + rare)).toEqual(defs);
  }
  expectMemberPlayAtPrintedCost(sumire.data);
});

describe('PL!SP-bp9-026 分数5「青春HOPPERS」与 PL!SP-bp9-004 费用2「平安名堇」', () => {
  it('counts all three types across hosts, scores this LIVE and stacks before the host recovers', () => {
    const t = play();
    expect(t.effect().selectableCardIds).toEqual(['sumire', 'partner']);
    for (const id of ['costly', 'opponent', undefined])
      expect(t.session.executeCommand(t.select(id)).success).toBe(false);
    for (const player of [P1, P2]) {
      const view = t.session.getPlayerViewState(player)!;
      expect(view.objects['obj_hidden-top']?.frontInfo).toBeUndefined();
      expect(view.objects['obj_secret-next']?.frontInfo).toBeUndefined();
      expect(JSON.stringify(view.activeEffect)).not.toMatch(/hidden-top|secret-next/);
    }
    expect(JSON.stringify(t.session.getPlayerViewState(P2))).not.toMatch(/hidden-top|secret-next/);
    expect(JSON.stringify(t.events())).not.toMatch(/hidden-top|secret-next/);
    t.run(t.select('sumire'));
    expect(t.state().players[0].memberSlots.memberBelow.LEFT).toEqual(['attached', 'hidden-top']);
    expect(t.state().players[0].mainDeck.cardIds).toEqual(['secret-next']);
    expect(belowEvents(t.state())).toMatchObject([
      {
        event: {
          movedCardId: 'hidden-top',
          hostCardId: 'sumire',
          fromZone: ZoneType.MAIN_DECK,
          cause: { abilityId: SUCCESS, sourceCardId: 'hoppers' },
        },
      },
    ]);
    expect(t.effect()).toMatchObject({
      abilityId: RECOVER,
      sourceCardId: 'sumire',
      selectableCardIds: ['recover'],
    });
    expect(t.session.executeCommand(t.select('not-a-live')).success).toBe(false);
    expect(t.session.executeCommand(t.select()).success).toBe(false);
    t.run(t.select('recover'));
    expect(t.state().players[0].waitingRoom.cardIds).toContain('recover');
    for (const player of [P1, P2]) {
      const view = t.session.getPlayerViewState(player)!;
      expect(view.objects['obj_hidden-top'].surface).toBe('FRONT');
      expect(view.activeEffect?.revealedObjectIds).toEqual(['obj_recover']);
      if (player === P2) expect(JSON.stringify(view)).not.toContain('secret-next');
    }
    t.advance();
    expect(t.state().players[0].hand.cardIds).toContain('recover');
    expect(t.state().activeEffect).toBeNull();
    expect(t.state().pendingAbilities).toEqual([]);
    expect(uses(t.state())).toHaveLength(1);
    const events = t.events();
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'EffectFeedback',
        actorSeat: 'FIRST',
        sourceObjectId: 'obj_hoppers',
        targets: [
          {
            objectId: 'obj_hoppers',
            zoneKey: 'FIRST_LIVE_ZONE',
            changes: [{ kind: 'SCORE', delta: 1 }],
          },
        ],
      })
    );
    expect(
      events.filter(
        (event) => event.type === 'CardMovedPublic' && event.card?.cardCode === 'LIELLA-hidden-top'
      )
    ).toMatchObject([
      {
        actorSeat: 'FIRST',
        from: { zone: ZoneType.MAIN_DECK },
        to: { zone: ZoneType.MEMBER_SLOT, slot: SlotPosition.LEFT },
      },
    ]);
    expect(
      events.filter((e) => e.type === 'CardEffectSummary' && e.abilityId === RECOVER)
    ).toMatchObject([
      {
        actorSeat: 'FIRST',
        sourceActionLabel: '自动',
        sourceCard: { cardCode: sumire.data.cardCode },
        summaryStatus: 'STARTED',
      },
      {
        actorSeat: 'FIRST',
        summaryStatus: 'COMPLETED',
        recoveredCards: [{ cardCode: target.data.cardCode }],
      },
    ]);
    for (const logs of publicBattleLogViews(events))
      expect(logs.some((l) => l.effectSummary?.kind === 'RECOVER_FROM_WAITING_ROOM')).toBe(true);
    for (const player of [P1, P2])
      expect(t.session.getPlayerRecoveryFrame(player, 0)?.publicEvents).toEqual(events);
    expect(JSON.stringify(events)).not.toContain('secret-next');
  });
  it('stacks a Liella! LIVE at two below without triggering either member or retroactive score', () => {
    const t = play({ top: live('TOP-LIVE', 'top-live', { groupNames: ['Liella!'] }), below: 2 });
    t.run(t.select('sumire'));
    expect(t.state().players[0].memberSlots.memberBelow.LEFT).toEqual(['attached', 'top-live']);
    expect(t.state().liveResolution.playerScores.get(P1)).toBe(5);
    expect(belowEvents(t.state())).toHaveLength(0);
    expect(uses(t.state())).toHaveLength(0);
    expect(t.state().activeEffect).toBeNull();
    for (const p of [P1, P2])
      expect(t.session.getPlayerViewState(p)?.objects['obj_top-live'].surface).toBe('FRONT');
  });
  it('refreshes immediately after the last card and spends the trigger even without a target', () => {
    const t = play({ last: true });
    t.run(t.select('sumire'));
    expect([...t.state().players[0].mainDeck.cardIds].sort()).toEqual(['not-a-live', 'recover']);
    expect(t.state().players[0].waitingRoom.cardIds).toEqual([]);
    expect(t.state().activeEffect).toBeNull();
    expect(t.state().pendingAbilities).toHaveLength(0);
    expect(uses(t.state())).toHaveLength(1);
    expect(t.events().filter((e) => e.type === 'DeckRefreshed')).toMatchObject([
      { ownerSeat: 'FIRST', movedCount: 2 },
    ]);
    expect(
      t.events().filter((e) => e.type === 'CardEffectSummary' && e.abilityId === RECOVER)
    ).toMatchObject([
      { actorSeat: 'FIRST', summaryStatus: 'COMPLETED', recoveryOutcome: 'NO_TARGET' },
    ]);
  });
  it('refreshes an empty deck before placing without revealing the remaining deck', () => {
    const t = play();
    t.restore(
      updatePlayer(t.state(), P1, (p) => ({
        ...p,
        waitingRoom: { ...p.waitingRoom, cardIds: p.mainDeck.cardIds },
        mainDeck: { ...p.mainDeck, cardIds: [] },
      }))
    );
    t.run(t.select('partner'));
    const [remaining] = t.state().players[0].mainDeck.cardIds;
    const moved = t.state().players[0].memberSlots.memberBelow.CENTER.at(-1)!;
    expect([remaining, moved].sort()).toEqual(['hidden-top', 'secret-next']);
    expect(belowEvents(t.state())).toMatchObject([
      { event: { fromZone: ZoneType.MAIN_DECK, hostCardId: 'partner', movedCardId: moved } },
    ]);
    expect(t.events().filter((e) => e.type === 'DeckRefreshed')).toHaveLength(1);
    expect(
      t.events().filter((e) => e.type === 'CardMovedPublic' && e.to?.zone === ZoneType.MEMBER_SLOT)
    ).toMatchObject([
      {
        actorSeat: 'FIRST',
        card: { publicObjectId: 'obj_' + moved },
        from: { zone: ZoneType.MAIN_DECK },
        to: { slot: SlotPosition.CENTER },
      },
    ]);
    expect(JSON.stringify(t.session.getPlayerViewState(P2))).not.toContain(remaining);
    expect(JSON.stringify(t.events())).not.toContain(remaining);
    expect(t.state().activeEffect).toBeNull();
  });
  it('refreshes the judged score when a third stacked member activates Chisato’s continuous bonus', () => {
    const t = play({ chisato: true });
    expect(t.state().liveResolution.playerScores.get(P1)).toBe(6);
    t.run(t.select('partner'));
    expect(t.state().liveResolution.playerScores.get(P1)).toBe(7);
    expect(t.state().players[0].memberSlots.memberBelow.CENTER).toContain('hidden-top');
    expect(getLiveCardScoreModifier(t.state().liveResolution, 'hoppers')).toBe(1);
  });
  it('rejects a stale recovery after the public display and spends the use once', () => {
    const t = play();
    t.run(t.select('sumire'));
    t.run(t.select('recover'));
    t.restore(
      updatePlayer(t.state(), P1, (p) => ({
        ...p,
        waitingRoom: { ...p.waitingRoom, cardIds: ['not-a-live'] },
        mainDeck: { ...p.mainDeck, cardIds: [...p.mainDeck.cardIds, 'recover'] },
      }))
    );
    t.advance();
    expect(t.state().players[0].hand.cardIds).not.toContain('recover');
    expect(t.state().activeEffect).toBeNull();
    expect(uses(t.state())).toHaveLength(1);
    expect(
      t.events().filter((e) => e.type === 'CardEffectSummary' && e.abilityId === RECOVER)
    ).toMatchObject([
      { actorSeat: 'FIRST', summaryStatus: 'COMPLETED', recoveryOutcome: 'TARGET_INVALID' },
    ]);
  });
  it('skips the success effect on failure and confirms no eligible host without moving a card', () => {
    const failed = play({ failed: true });
    expect(failed.state().activeEffect).toBeNull();
    expect(failed.state().actionHistory.some((a) => a.payload.abilityId === SUCCESS)).toBe(false);
    const t = play({ noHost: true });
    t.run(t.select());
    expect(t.state().players[0].mainDeck.cardIds).toEqual(['hidden-top', 'secret-next']);
    expect(belowEvents(t.state())).toEqual([]);
    expect(t.state().activeEffect).toBeNull();
  });
  it.each(['cost', 'reentry'])('revalidates the selected host after %s', (change) => {
    const t = play();
    t.restore(
      change === 'cost'
        ? costChange(t.state(), 'partner', 1)
        : reenter(t.state(), 'partner', SlotPosition.CENTER)
    );
    t.run(t.select('partner'));
    expect(t.state().activeEffect).toBeNull();
    expect(t.state().players[0].mainDeck.cardIds).toEqual(['hidden-top', 'secret-next']);
    expect(belowEvents(t.state())).toEqual([]);
    expect(JSON.stringify(t.events())).not.toContain('hidden-top');
  });
  it('does not recover for another group or another host', () => {
    for (const [top, host] of [
      [member('other-group'), 'sumire'],
      [liella('liella'), 'partner'],
    ] as const) {
      const t = play({ top });
      t.run(t.select(host));
      expect(belowEvents(t.state())).toHaveLength(1);
      expect(uses(t.state())).toHaveLength(0);
      expect(t.state().activeEffect).toBeNull();
    }
  });
  it('spends one use per current host and turn, retaining it on position change but not re-entry', () => {
    const cards = Array.from({ length: 6 }, (_, i) => liella('copy' + i));
    const initial = hand(stage(gameWith([sumire, ...cards]), [sumire]), cards);
    const stack = (game: GameState, index: number, targetSlot = SlotPosition.LEFT) =>
      stackMemberCardBelowStageMember(game, {
        playerId: P1,
        sourceZone: ZoneType.HAND,
        movedCardId: cards[index].instanceId,
        hostCardId: 'sumire',
        targetSlot,
      })!.gameState;
    const pair = stack(stack(initial, 0), 1);
    expect(belowEvents(pair)).toHaveLength(2);
    expect(pair.pendingAbilities).toHaveLength(1);
    const first = resolvePendingCardEffects(pair).gameState;
    expect(uses(first)).toHaveLength(1);
    const moved = moveMemberBetweenSlotsAndEnqueueTriggers(
      first,
      P1,
      'sumire',
      SlotPosition.RIGHT,
      enqueueTriggeredCardEffects
    )!.gameState;
    expect(belowEvents(moved)).toHaveLength(2);
    expect(moved.players[0].memberSlots.memberBelow.RIGHT).toEqual(['copy0', 'copy1']);
    const same = stack(moved, 2, SlotPosition.RIGHT);
    expect(same.pendingAbilities).toHaveLength(0);
    const nextTurn = stack({ ...same, turnCount: same.turnCount + 1 }, 3, SlotPosition.RIGHT);
    expect(nextTurn.pendingAbilities).toHaveLength(1);
    const reentered = stack(reenter(same, 'sumire', SlotPosition.LEFT), 4);
    expect(reentered.pendingAbilities).toHaveLength(1);
    expect(reentered.pendingAbilities[0].sourceLifecycleId).not.toBe(
      uses(first)[0].payload.sourceLifecycleId
    );
    const second = resolvePendingCardEffects(reentered).gameState;
    expect(uses(second)).toHaveLength(2);
    expect(stack(second, 5).pendingAbilities).toHaveLength(0);
  });
});

function reenter(game: GameState, cardId: string, toSlot: SlotPosition) {
  const left = sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
    game,
    P1,
    cardId,
    enqueueTriggeredCardEffects
  )!.gameState;
  return playMemberFromZoneToStageSlotWithReplacement(left, P1, {
    cardId,
    sourceZone: ZoneType.WAITING_ROOM,
    toSlot,
  })!.gameState;
}
