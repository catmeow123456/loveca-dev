import { describe, expect, it } from 'vitest';
import {
  collectBp67Cues,
  fieldChoicePanelKey,
  hasFieldMember,
  pendingEnergyReturn,
  publicFieldReveal,
} from '../../client/src/lib/bp67Sec';
import { createBattleAnimationEventsFromViewDiff } from '../../client/src/lib/battleAnimationEvents';
import { stillVisible } from '../../client/src/components/game/bp67-sec/layout';
import { consumeEffectFeedback } from '../../client/src/lib/effectFeedback';
import { consumePublicTransition } from '../../client/src/lib/publicTransition';
import {
  BP6_006_ACTIVATED_DISCARD_CHOOSE_COLOR_REVEAL_FIVE_MUSE_HAND_BLADE_ABILITY_ID as REVEAL,
  N_BP7_006_ACTIVATED_MILL_TOP_THREE_CHOOSE_ENERGY_OR_BLADE_ABILITY_ID as MILL,
  N_BP7_006_ACTIVATED_PAY_ENERGY_INSPECT_TOP_FOUR_ABILITY_ID as INSPECT,
  S_BP7_005_ACTIVATED_DISCARD_TWO_DELEGATE_TWO_ON_ENTER_ABILITY_ID as INVOKE,
  SP_BP7_006_ON_ENTER_RETURN_ENERGY_RECOVER_LIELLA_MEMBER_ABILITY_ID as RECOVER,
} from '../../src/application/card-effects/ability-ids';
import { moveEnergyZoneCardsToEnergyDeckByCardEffect } from '../../src/application/effects/energy';
import { createGameSession } from '../../src/application/game-session';
import { GameService } from '../../src/application/game-service';
import {
  createActivateAbilityCommand,
  createAutoAdvancePublicRevealCommand,
  createAutoAdvancePublicEffectChoiceCommand,
  createAutoAdvancePublicCardSelectionCommand,
  createConfirmEffectStepCommand,
  createConfirmEffectChoiceCommand,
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
import { buildPublicFieldActions } from '../../src/online/field-actions';
import { OnlineMatchService } from '../../src/server/services/online-match-service';
import { registerCards, updatePlayer } from '../../src/domain/entities/game';
import { addMemberBelowMember, addCardToStatefulZone } from '../../src/domain/entities/zone';
import { bp67FieldCards as prints } from '../../src/shared/bp67-field';
import {
  BladeHeartEffect,
  CardType,
  GamePhase,
  TurnType,
  TriggerCondition,
  SubPhase,
  FaceState,
  OrientationState,
  HeartColor,
  SlotPosition as Slot,
} from '../../src/shared/types/enums';
import {
  gameWith,
  hand,
  live,
  liveZone,
  member,
  P1,
  P2,
  stage,
  start,
} from '../helpers/modifier-workflow-fixtures';

type Lead = keyof typeof prints;
const groups: Record<Lead, string> = {
  maki: 'μ’s',
  you: 'Aqours',
  kanata: '虹ヶ咲',
  kotori: 'μ’s',
  riko: 'Aqours',
  kinako: 'Liella!',
  mei: 'Liella!',
  hime: '蓮ノ空',
};
function table(
  card: Lead,
  options: {
    phase?: 'result' | 'judgment' | 'live' | 'enter';
    print?: string;
    deck?: readonly CardInstance[];
    down?: number;
    opposing?: number;
    miss?: boolean;
    noMuse?: boolean;
    returned?: boolean;
  } = {}
) {
  const { phase, down = 4, opposing = 6, miss, noMuse, returned } = options;
  const groupNames = [groups[card]];
  const lead = member(options.print ?? prints[card], 'lead', P1, { groupNames });
  const ally = member('ALLY', 'ally', P1, { groupNames });
  const target = member('PL!S-bp6-013-N', 'target', P1, { groupNames: ['Aqours'] });
  const song = live('SONG', 'song', {
    groupNames,
    requirements: createHeartRequirement({ RED: 4, BLUE: 4, GREEN: miss ? 3 : 4 }),
  });
  const from = member('FROM', 'from', P1, { groupNames });
  const small = member('SMALL', 'small', P1, { cost: 2, groupNames: ['μ’s'] });
  const held = [member('COST', 'cost'), member('COST2', 'cost2')];
  const deck =
    options.deck ??
    Array.from({ length: 15 }, (_, i) =>
      member('DECK' + i, 'd' + i, P1, {
        groupNames: noMuse || (card === 'kanata' && miss) ? ['Liella!'] : groupNames,
        hearts: [{ color: miss && i === 2 ? HeartColor.BLUE : HeartColor.YELLOW, count: 1 }],
        bladeHearts: [],
      })
    );
  const energy = (id: string, owner = P1) =>
    createCardInstance(
      { cardCode: 'LL-E-001-SD', cardType: CardType.ENERGY, name: 'Energy' },
      owner,
      id
    );
  const own = Array.from({ length: 8 }, (_, i) => energy('e' + i)),
    enemy = Array.from({ length: opposing }, (_, i) => energy('other' + i, P2));
  const pool = [energy('a'), energy('b')];
  let state = stage(
    gameWith([lead, ally, target, song, small, from, ...held, ...deck, ...own, ...pool, ...enemy]),
    card === 'you' ? [ally, lead, target] : [ally, lead]
  );
  state = hand(state, [...held, ...(phase === 'live' ? [song, small] : [])]);
  if (phase === 'result' || phase === 'judgment') state = liveZone(state, song);
  state = updatePlayer(state, P1, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
    waitingRoom: { ...p.waitingRoom, cardIds: ['from'] },
    memberSlots:
      phase === 'result' && card === 'kotori'
        ? addMemberBelowMember(p.memberSlots, Slot.CENTER, 'small')
        : p.memberSlots,
    energyDeck: { ...p.energyDeck, cardIds: pool.map((c) => c.instanceId) },
    energyZone: own.reduce(
      (zone, c, i) =>
        addCardToStatefulZone(zone, c.instanceId, {
          face: FaceState.FACE_UP,
          orientation: i < down ? OrientationState.WAITING : OrientationState.ACTIVE,
        }),
      p.energyZone
    ),
  }));
  state = updatePlayer(state, P2, (p) => ({
    ...p,
    energyZone: enemy.reduce((z, c) => addCardToStatefulZone(z, c.instanceId), p.energyZone),
  }));
  state = {
    ...state,
    isStarted: true,
    turnCount: 3,
    activePlayerIndex: 0,
    firstPlayerIndex: 0,
    currentTurnType: TurnType.FIRST_PLAYER_TURN,
    currentPhase: GamePhase.MAIN_PHASE,
    currentSubPhase: SubPhase.NONE,
    manualOperationMode: 'RULES',
  };
  if (phase === 'result') {
    if (returned)
      state = moveEnergyZoneCardsToEnergyDeckByCardEffect(state, P1, ['e0'], {
        kind: 'CARD_EFFECT',
        playerId: P1,
        sourceCardId: 'ally',
        abilityId: 'returned',
      })!.gameState;
    const transition = new GameService().advancePhase({
      ...state,
      currentPhase: GamePhase.PERFORMANCE_PHASE,
      currentTurnType: TurnType.SECOND_PLAYER_TURN,
      activePlayerIndex: 1,
      liveResolution: {
        ...state.liveResolution,
        isInLive: false,
        liveResults: new Map([['song', true]]),
        playerScores: new Map([
          [P1, 4],
          [P2, 0],
        ]),
      },
    });
    expect(transition.success).toBe(true);
    state = transition.gameState;
  } else if (phase === 'judgment')
    state = {
      ...state,
      currentPhase: GamePhase.PERFORMANCE_PHASE,
      currentSubPhase: SubPhase.PERFORMANCE_JUDGMENT,
      liveResolution: { ...state.liveResolution, isInLive: true, performingPlayerId: P1 },
    };
  else if (phase === 'enter') state = start(state, lead, RECOVER, TriggerCondition.ON_ENTER_STAGE);
  else if (phase === 'live')
    state = {
      ...state,
      currentPhase: GamePhase.LIVE_SET_PHASE,
      currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
    };
  let now = 0;
  const session = createGameSession({ now: () => now });
  session.restoreRuntimeState({ authorityState: state, currentPublicSeq: 0 });
  const active = () => session.state!.activeEffect!;
  function run(cmd: GameCommand) {
    const seq = session.getCurrentPublicEventSeq();
    const view = (id: string) => session.getPlayerViewState(id)!;
    const before = view(P1),
      other = view(P2);
    const r = session.executeCommand(cmd);
    expect(r.success, r.error).toBe(true);
    const after = view(P1),
      events = session.getPublicEventsSince(seq);
    const cues = collectBp67Cues(before, after, events);
    expect(collectBp67Cues(other, view(P2), events)).toEqual(cues);
    expect(after.match.entrance).toBeFalsy();
    return { before, after, events, cues };
  }
  function advance() {
    const e = active();
    const time =
      e.publicRevealAutoAdvanceAt ??
      e.publicCardSelectionAutoAdvanceAt ??
      e.publicEffectChoiceAutoAdvanceAt!;
    now = time + 1;
    return run(
      e.publicRevealAutoAdvanceAt != null
        ? createAutoAdvancePublicRevealCommand(P1, e.id, time, e.publicRevealGeneration!)
        : e.publicCardSelectionAutoAdvanceAt != null
          ? createAutoAdvancePublicCardSelectionCommand(P1, e.id, time)
          : createAutoAdvancePublicEffectChoiceCommand(P1, e.id, time)
    );
  }
  if (phase === 'live') {
    run(createSetLiveCardCommand(P1, 'song', true));
    run(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
    expect(run(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER)).cues).toEqual([]);
  }
  return {
    session,
    active,
    run,
    advance,
    activate: (id: string) => run(createActivateAbilityCommand(P1, 'lead', id)),
    choose: (id?: string, slot?: Slot, option?: string, ordered = false, ids?: string[]) =>
      run(createConfirmEffectStepCommand(P1, active().id, id, slot, ordered, option, ids)),
    select: (option: string) =>
      run(createConfirmEffectChoiceCommand(P1, active().id, { selectedEffectOptionIds: [option] })),
  };
}

describe('BP6 / BP7 SEC · public field feedback', () => {
  it.each([
    ['maki', 'PL!-bp6-006'],
    ['kanata', 'PL!N-bp7-006'],
    ['you', 'PL!S-bp7-005'],
    ['kotori', 'PL!-bp6-003'],
    ['riko', 'PL!S-bp6-002'],
    ['kinako', 'PL!SP-bp7-006'],
    ['mei', 'PL!SP-bp7-007'],
    ['hime', 'PL!HS-bp6-006'],
  ] as const)('limits the %s field presentation to its SEC print', (card, base) => {
    expect(prints[card]).toBe(`${base}-SEC`);
    for (const rarity of ['SEC', 'P', 'P+', 'R+']) {
      const print = `${base}-${rarity}`;
      const { session } = table(card, { print });
      for (const player of [P1, P2]) {
        expect(hasFieldMember(session.getPlayerViewState(player)!), print).toBe(rarity === 'SEC');
      }
    }
  });

  it.each([
    { miss: false, noMuse: false, grant: true },
    { miss: true, noMuse: false, grant: false },
    { miss: false, noMuse: true, grant: false },
  ])(
    'Maki lights each public match, reserving the skyline for the actual award ($miss / $noMuse)',
    ({ miss, noMuse, grant }) => {
      const g = table('maki', { miss, noMuse });
      expect(g.activate(REVEAL).cues).toEqual([]);
      expect(g.choose('cost').cues).toEqual([]);
      expect(g.select('YELLOW').cues).toEqual([]);
      const shown = g.advance();
      expect(publicFieldReveal(shown.after.activeEffect, prints.maki)).toBe('glass');
      expect(shown.cues).toMatchObject([
        { kind: 'glass', hits: [true, true, !miss, true, true], color: 'YELLOW' },
      ]);
      expect(g.advance().cues).toEqual([]);
      if (grant) {
        expect(g.choose('d1').cues).toEqual([]);
        expect(g.advance().cues).toMatchObject([{ kind: 'skyline' }]);
      }
      expect(g.active()).toBeFalsy();
    }
  );
  it('the server drops the whole match pattern when a revealed card is not public', () => {
    const g = table('maki');
    g.activate(REVEAL);
    g.choose('cost');
    g.select('YELLOW');
    const before = g.session.state!;
    expect(g.advance().cues).toMatchObject([{ kind: 'glass' }]);
    expect(
      buildPublicFieldActions(before, g.session.state!, {
        source: 'PLAYER',
        isPublicCard: (_, id) => id !== 'd1',
      })
    ).toEqual([]);
  });
  it('Kanata never exposes private inspection through the grid or feedback', () => {
    const g = table('kanata');
    const { after, cues, events } = g.activate(INSPECT);
    expect(after.activeEffect).toBeTruthy();
    expect(publicFieldReveal(after.activeEffect, prints.kanata)).toBeUndefined();
    expect(cues).toEqual([]);
    expect(JSON.stringify(events)).not.toMatch(/fieldAction|obj_d[0-3]|DECK[0-3]/);
    const other = g.session.getPlayerViewState(P2)!;
    expect(other.objects.obj_d0?.frontInfo).toBeUndefined();
    expect(other.activeEffect?.revealedObjectIds ?? []).toEqual([]);
  });
  it.each([false, true])(
    'Kanata marks only qualifying cards in reveal order, including a refresh (%s)',
    (refresh) => {
      const mixed = [
        live('NI-LIVE', 'd0', {
          bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.RAINBOW }],
        }),
        member('NI-DRAW', 'd1', P1, { blade: 0, bladeHearts: [{ effect: BladeHeartEffect.DRAW }] }),
        member('NI-NO-BLADE-HEART', 'd2', P1, { blade: 5 }),
      ];
      const g = table('kanata', { deck: refresh ? mixed : [...mixed, live('PRIVATE', 'd3')] });
      const { before, after, events, cues } = g.activate(MILL);
      const matches = [true, false, true];
      expect(cues).toMatchObject([
        { kind: 'sunset', ids: ['obj_d0', 'obj_d1', 'obj_d2'], hits: matches },
      ]);
      const actions = events.flatMap((e) =>
        e.type === 'EffectFeedback' && e.fieldAction ? [e.fieldAction] : []
      );
      expect(actions).toEqual([
        {
          kind: 'MILL_MATCHES',
          publicRevealGeneration: after.activeEffect?.publicRevealGeneration,
          matches,
        },
      ]);
      expect(JSON.stringify(actions)).not.toMatch(/obj_d|PRIVATE|NI-LIVE|NI-DRAW/);
      expect(g.session.state!.players[0].waitingRoom.cardIds.length === 0).toBe(refresh);
      const noHits = [{ kind: 'sunset', hits: [false, false, false] }];
      const withoutFeedback = events.filter((e) => e.type !== 'EffectFeedback');
      expect(collectBp67Cues(before, after, withoutFeedback)).toMatchObject(noHits);
      const stale = {
        ...after,
        activeEffect: { ...after.activeEffect!, publicRevealGeneration: 'different' },
      };
      expect(collectBp67Cues(before, stale, events)).toMatchObject(noHits);
      expect(g.advance().cues).toEqual([]);
      expect(g.active().effectChoice).toBeDefined();
    }
  );
  it('Kanata does not mark an unrelated LIVE, an ordinary printing or a partial public list', () => {
    const g = table('kanata', {
      deck: [
        live('OTHER-LIVE', 'd0', { groupNames: ['Aqours'] }),
        member('NI-HIT', 'd1'),
        member('OTHER', 'd2', P1, { groupNames: ['Liella!'] }),
        member('PRIVATE', 'd3'),
      ],
    });
    const before = g.session.state!;
    expect(g.activate(MILL).cues).toMatchObject([{ kind: 'sunset', hits: [false, true, false] }]);
    expect(
      buildPublicFieldActions(before, g.session.state!, {
        source: 'PLAYER',
        isPublicCard: (_, id) => id !== 'd1',
      })
    ).toEqual([]);
    const regular = table('kanata', { print: 'PL!N-bp7-006-R' }).activate(MILL);
    expect(regular.cues).toEqual([]);
    expect(regular.events.some((e) => e.type === 'EffectFeedback' && e.fieldAction)).toBe(false);
  });
  it('Kanata presents both real uses, including partial activation', () => {
    const g = table('kanata', { down: 1 });
    for (const [i, option] of ['activate-two-energy', 'gain-two-blade'].entries()) {
      const shown = g.activate(MILL);
      expect(publicFieldReveal(shown.after.activeEffect, prints.kanata)).toBe('sunset');
      expect(shown.cues).toMatchObject([
        {
          kind: 'sunset',
          hits: [true, true, true],
          ids: i ? ['obj_d3', 'obj_d4', 'obj_d5'] : ['obj_d0', 'obj_d1', 'obj_d2'],
        },
      ]);
      expect(g.advance().cues).toEqual([]);
      expect(g.select(option).cues).toEqual([]);
      expect(g.advance().cues).toMatchObject(
        i ? [{ kind: 'dusk' }] : [{ kind: 'tide', ids: ['obj_e0'] }]
      );
    }
  });
  it('Kanata can immediately spend a returned energy, superseding the visual turn', () => {
    const g = table('kanata', { down: 8 });
    g.activate(MILL);
    g.advance();
    g.select('activate-two-energy');
    const { before, after, cues } = g.advance();
    expect(pendingEnergyReturn(before, after)).toEqual({
      seat: 'FIRST',
      ids: ['obj_e0', 'obj_e1'],
    });
    expect(cues).toMatchObject([{ kind: 'tide', ids: ['obj_e0', 'obj_e1'] }]);
    expect(stillVisible(cues[0]!, after)).toBe(true);
    const spent = g.activate(INSPECT).after;
    expect(spent.objects.obj_e0?.orientation).toBe(OrientationState.WAITING);
    expect(spent.objects.obj_e1?.orientation).toBe(OrientationState.ACTIVE);
    expect(stillVisible(cues[0]!, spent)).toBe(false);
    expect(pendingEnergyReturn(after, spent)).toBeUndefined();
  });

  it('the normal orientation pulse yields only on the buttons actually being turned by the effect', () => {
    const g = table('kanata');
    g.activate(MILL);
    g.advance();
    g.select('activate-two-energy');
    const { before, after } = g.advance();
    const ids = ['obj_e0', 'obj_e1'];
    const anchors = (claimed: string[]) => ({
      cards: new Map(
        ids.map((id, i) => [
          id,
          {
            left: 20 * i,
            top: 0,
            width: 36,
            height: 50,
            presentingOrientation: claimed.includes(id),
          },
        ])
      ),
      zones: new Map(),
    });
    const pulses = (claimed: string[]) =>
      createBattleAnimationEventsFromViewDiff({
        previousViewState: before,
        nextViewState: after,
        previousAnchors: anchors([]),
        nextAnchors: anchors(claimed),
      }).flatMap((event) => (event.kind === 'ORIENTATION_CHANGE' ? [event.objectId] : []));
    expect(pulses([])).toEqual(ids);
    expect(pulses(['obj_e0'])).toEqual(['obj_e1']);
    expect(pulses(ids)).toEqual([]);
  });

  it('Kanata shows the public three without inventing a hit', () => {
    const g = table('kanata', { miss: true });
    const miss = g.activate(MILL);
    expect(miss.cues).toMatchObject([{ kind: 'sunset', hits: [false, false, false] }]);
    expect(miss.events.some((e) => e.type === 'EffectFeedback' && e.fieldAction)).toBe(false);
    expect(g.advance().cues).toEqual([]);
    expect(g.active()).toBeFalsy();
  });
  it.each([false, true])(
    'You signals the invoked member at the real dispatch boundary (reverse %s)',
    (reverse) => {
      const g = table('you');
      expect(g.activate(INVOKE).cues).toEqual([]);
      expect(g.choose(undefined, undefined, undefined, false, ['cost', 'cost2']).cues).toEqual([]);
      expect(g.choose('target').cues).toEqual([]);
      const first = g.choose(undefined, undefined, reverse ? 'target-first' : 'source-first');
      const from = reverse ? 'obj_target' : 'obj_lead';
      const to = reverse ? 'obj_lead' : 'obj_target';
      const relay = { kind: 'relay', from, target: to };
      expect(first.cues).toMatchObject([
        { kind: 'signal', target: from },
        ...(reverse ? [relay] : []),
      ]);
      expect(g.choose('from').cues).toEqual([]);
      expect(g.choose('lead').cues).toMatchObject(reverse ? [] : [relay]);
    }
  );
  it('Kotori waits for the granted heart and the separately confirmed placement', () => {
    const live = table('kotori', { phase: 'live' });
    expect(live.choose('small').cues).toEqual([]);
    expect(live.advance().cues).toEqual([]);
    expect(live.select('PINK').cues).toEqual([]);
    expect(live.advance().cues).toMatchObject([{ kind: 'wool', color: 'PINK' }]);
    const success = table('kotori', { phase: 'result' });
    expect(success.choose('small').cues).toEqual([]);
    expect(success.choose(undefined, Slot.RIGHT).cues).toMatchObject([
      { kind: 'unwind', target: 'obj_small' },
    ]);
  });
  it('Riko only shines on the two ALL hearts, including the exact threshold', () => {
    expect(table('riko', { phase: 'live' }).choose().cues).toMatchObject([{ kind: 'morning' }]);
    expect(table('riko', { phase: 'live', miss: true }).choose().cues).toEqual([]);
  });
  it.each(['top', 'bottom'])('Riko follows the actual return to deck %s', (dest) => {
    const g = table('riko', { phase: 'judgment' });
    const result = g.run(createSubmitJudgmentCommand(P1, new Map()));
    expect(result.cues).toEqual([]);
    const key = fieldChoicePanelKey(result.after.activeEffect, prints.riko);
    expect(key).toBeTruthy();
    expect(
      fieldChoicePanelKey(result.after.activeEffect, prints.riko.replace('-SEC', '-R'))
    ).toBeUndefined();
    const song = g.choose('song');
    expect(song.cues).toEqual([]);
    expect(fieldChoicePanelKey(song.after.activeEffect, prints.riko)).toBe(key);
    expect(g.select(dest).cues).toEqual([]);
    expect(g.advance().cues).toMatchObject([{ kind: 'bookmark', top: dest === 'top' }]);
  });
  it('Kinako follows the confirmed recovery and the later real score independently', () => {
    const g = table('kinako', { phase: 'enter' });
    expect(g.choose(undefined, undefined, 'activate').cues).toEqual([]);
    expect(g.choose('from').cues).toEqual([]);
    expect(g.advance().cues).toMatchObject([{ kind: 'beach' }]);
    expect(table('kinako', { phase: 'result' }).choose().cues).toEqual([]);
    expect(table('kinako', { phase: 'result', returned: true }).choose().cues).toMatchObject([
      { kind: 'bounce' },
    ]);
  });
  it('Mei distinguishes the three blades from actual placements and activations in an ordered batch', () => {
    expect(
      table('mei', { phase: 'live', down: 8 }).choose(undefined, undefined, 'activate').cues
    ).toMatchObject([{ kind: 'soda' }]);
    const g = table('mei', { phase: 'result' });
    const { before, after, cues } = g.choose(undefined, undefined, undefined, true);
    expect(pendingEnergyReturn(before, after)?.ids).toEqual([
      'obj_e0',
      'obj_e1',
      'obj_e2',
      'obj_e3',
      'obj_a',
      'obj_b',
    ]);
    expect(cues).toMatchObject([
      { kind: 'ice', ids: ['obj_a', 'obj_b'] },
      { kind: 'fizz', ids: ['obj_e0', 'obj_e1', 'obj_e2', 'obj_e3', 'obj_a', 'obj_b'] },
    ]);
  });
  it('Mei uses only the energy actually turned upright, or no second effect', () => {
    const g = table('mei', { phase: 'result', down: 1 });
    expect(g.choose(undefined, undefined, g.active().selectableOptions![0].id).cues).toEqual([]);
    expect(g.choose().cues).toMatchObject([{ kind: 'ice' }]);
    expect(g.choose().cues).toMatchObject([{ kind: 'fizz', ids: ['obj_e0', 'obj_a', 'obj_b'] }]);
    expect(
      table('mei', { phase: 'result', opposing: 12 }).choose(undefined, undefined, undefined, true)
        .cues
    ).toMatchObject([{ kind: 'ice' }]);
  });
  it('a member already in waiting does not collect a second cherry', () => {
    const g = table('hime', { phase: 'result' });
    const state = updatePlayer(g.session.state!, P1, (p) => ({
      ...p,
      memberSlots: {
        ...p.memberSlots,
        cardStates: new Map(p.memberSlots.cardStates).set('lead', {
          face: FaceState.FACE_UP,
          orientation: OrientationState.WAITING,
        }),
      },
    }));
    g.session.restoreRuntimeState({ authorityState: state, currentPublicSeq: 0 });
    const outcome = g.choose();
    expect(outcome.cues).toEqual([]);
    expect(JSON.stringify(outcome.events)).not.toContain('fieldAction');
  });
  it('declining the recovery or the heart does not play a result', () => {
    for (const g of [table('kinako', { phase: 'enter' }), table('kotori', { phase: 'live' })]) {
      expect(g.choose().cues).toEqual([]);
      expect(g.active()).toBeFalsy();
    }
  });
  it('Hime requires a real turn into waiting and the SEC printing', () => {
    const { before, after, events, cues } = table('hime', { phase: 'result' }).choose();
    expect(cues).toMatchObject([{ kind: 'cherry' }]);
    expect(
      collectBp67Cues(
        before,
        after,
        events.filter((e) => e.type !== 'EffectFeedback')
      )
    ).toEqual([]);
    expect(collectBp67Cues(after, after, events)).toEqual([]);
    const regular = table('hime', {
      phase: 'result',
      print: prints.hime.replace('-SEC', '-P'),
    }).choose();
    expect(regular.cues).toEqual([]);
    expect(regular.after.objects.obj_lead.orientation).toBe(OrientationState.WAITING);
    expect(JSON.stringify(regular.events)).not.toContain('fieldAction');
  });
  it('delayed public logs deliver exactly once without a stray badge or a reconnect replay', () => {
    const { before, after, events } = table('hime', { phase: 'result' }).choose();
    const init = { presentationEpoch: 1, currentPublicSeq: 0, cursorSeq: 0, events: [] };
    const cursor = consumePublicTransition(null, before, init).cursor;
    const log = { ...init, currentPublicSeq: events.at(-1)!.seq, events };
    const delayed = consumePublicTransition(cursor, after, log);
    expect(delayed.waiting).toBe(true);
    const synced = { ...log, cursorSeq: log.currentPublicSeq };
    const done = consumePublicTransition(delayed.cursor, after, synced);
    expect(collectBp67Cues(delayed.cursor.view, after, done.events)).toMatchObject([
      { kind: 'cherry' },
    ]);
    expect(consumePublicTransition(done.cursor, after, synced).events).toEqual([]);
    expect(
      consumePublicTransition(cursor, after, { ...synced, presentationEpoch: 2 }).events
    ).toEqual([]);
    const regular = consumeEffectFeedback(null, { ...init, context: 'test' });
    expect(consumeEffectFeedback(regular.cursor, { ...synced, context: 'test' }).events).toEqual(
      []
    );
  });
});

it.each(['ONLINE', 'SOLITAIRE'] as const)(
  'projects a second-seat resolution in %s without an entrance wait',
  async (mode) => {
    let now = 1000;
    const service = new OnlineMatchService({ recorder: null, now: () => now });
    const energy = { name: 'Energy', cardCode: 'LL-E-001-SD', cardType: CardType.ENERGY } as const;
    const deck = {
      mainDeck: [
        ...Array.from({ length: 48 }, (_, i) => member('m' + i).data),
        ...Array.from({ length: 12 }, (_, i) => live('l' + i).data),
      ],
      energyDeck: Array.from({ length: 12 }, () => energy),
    };
    const pointValidation = { pointTableVersion: 'test', pointTotal: 0, pointLimit: 9 };
    const match = await service.createMatch({
      roomCode: 'bp67-' + mode,
      matchMode: mode,
      ...(mode === 'SOLITAIRE'
        ? { automationGameMode: 'SOLITAIRE' as const, originKind: 'SOLITAIRE' as const }
        : { originKind: 'ONLINE_ROOM' as const }),
      first: { userId: P1, displayName: '先攻', deck, pointValidation },
      second: { userId: P2, displayName: '后攻', deck, pointValidation },
    });
    const { session, matchId } = match;
    const owner = match.participants.SECOND.playerId;
    const lead = member(prints.kanata, 'lead', owner),
      secret = member('SECRET', 'secret', owner);
    const top = Array.from({ length: 8 }, (_, i) => member('TOP' + i, 'd' + i, owner));
    const target = createCardInstance(energy, owner, 'target');
    const state = stage(
      registerCards(session.state!, [lead, secret, ...top, target]),
      [lead],
      owner
    );
    const setup = updatePlayer(state, owner, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: top.map((c) => c.instanceId) },
      hand: { ...p.hand, cardIds: ['secret'] },
      energyZone: addCardToStatefulZone(p.energyZone, 'target', {
        face: FaceState.FACE_UP,
        orientation: OrientationState.WAITING,
      }),
    }));
    session.restoreRuntimeState({
      authorityState: {
        ...setup,
        isStarted: true,
        turnCount: 3,
        firstPlayerIndex: 0,
        activePlayerIndex: 1,
        currentTurnType: TurnType.SECOND_PLAYER_TURN,
        currentPhase: GamePhase.MAIN_PHASE,
        currentSubPhase: SubPhase.NONE,
        activeEffect: null,
        pendingChoice: null,
        waitingForInput: false,
        waitingPlayerId: null,
        manualOperationMode: 'RULES',
      },
      currentPublicSeq: 0,
    });
    const snapshot = async (user: string) => {
      const s = await service.getMatchSnapshot(matchId, user);
      if (!s || !('playerViewState' in s)) throw Error('missing view');
      return s.playerViewState;
    };
    const run = async (cmd: GameCommand) => {
      const before = await snapshot(P1),
        other = await snapshot(P2);
      const afterSeq = session.getCurrentPublicEventSeq();
      const result = await service.executeCommand(matchId, P2, cmd);
      expect(result?.success).toBe(true);
      const after = await snapshot(P1),
        fresh = await snapshot(P2);
      const events = (await service.getMatchPublicEvents(matchId, P1, { afterSeq }))!.publicEvents;
      expect(after.match.entrance).toBeUndefined();
      expect(fresh.match.entrance).toBeUndefined();
      expect(after.objects.obj_secret?.frontInfo).toBeUndefined();
      expect(JSON.stringify(events)).not.toMatch(/obj_secret|SECRET|obj_d3/);
      const cues = collectBp67Cues(before, after, events);
      expect(collectBp67Cues(other, fresh, events)).toEqual(cues);
      return cues;
    };
    expect(await run(createActivateAbilityCommand(owner, 'lead', MILL))).toMatchObject([
      { kind: 'sunset', seat: 'SECOND', hits: [true, true, true] },
    ]);
    let e = session.state!.activeEffect!;
    now = e.publicRevealAutoAdvanceAt!;
    expect(
      await run(createAutoAdvancePublicRevealCommand(owner, e.id, now, e.publicRevealGeneration!))
    ).toEqual([]);
    e = session.state!.activeEffect!;
    expect(
      await run(
        createConfirmEffectChoiceCommand(owner, e.id, {
          selectedEffectOptionIds: ['activate-two-energy'],
        })
      )
    ).toEqual([]);
    e = session.state!.activeEffect!;
    now = e.publicEffectChoiceAutoAdvanceAt!;
    expect(await run(createAutoAdvancePublicEffectChoiceCommand(owner, e.id, now))).toMatchObject([
      { kind: 'tide', seat: 'SECOND', ids: ['obj_target'] },
    ]);
    expect(session.state!.activeEffect).toBeFalsy();
  }
);
