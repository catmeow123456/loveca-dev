import { describe, expect, it } from 'vitest';
import { collectBp8Cues, pendingBp8Return, type Bp8Sources } from '../../client/src/lib/bp8Sec';
import { collectBp9Cues } from '../../client/src/lib/bp9Sec';
import { consumePublicTransition } from '../../client/src/lib/publicTransition';
import { createGameSession } from '../../src/application/game-session';
import {
  createActivateAbilityCommand,
  createConfirmEffectStepCommand,
  createAutoAdvancePublicRevealCommand,
  createAutoAdvancePublicCardSelectionCommand,
  createAutoAdvancePublicEffectChoiceCommand,
  createEndPhaseCommand,
  createPlayMemberToSlotCommand,
  createConfirmStepCommand,
  createSetLiveCardCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import {
  S_BP9_006_ACTIVATED_DISCARD_AQOURS_SELF_POSITION_CHANGE_ABILITY_ID as SWAP,
  N_BP8_004_ACTIVATED_HAND_PAY_TWO_DISCARD_SELF_RECOVER_BLADE_HEART_MEMBER_ABILITY_ID as RECOVER,
} from '../../src/application/card-effects/ability-ids';
import {
  createCardInstance,
  createHeartRequirement,
  type CardInstance,
} from '../../src/domain/entities/card';
import { OnlineMatchService } from '../../src/server/services/online-match-service';
import { registerCards, updatePlayer } from '../../src/domain/entities/game';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import {
  BladeHeartEffect,
  CardType,
  GamePhase,
  HeartColor as H,
  SlotPosition as Slot,
  SubPhase,
  TurnType,
} from '../../src/shared/types/enums';
import { gameWith, hand, live, member, P1, P2, stage } from '../helpers/modifier-workflow-fixtures';
import { yoshiko } from '../helpers/s-bp9-aqours';

const rin = (rarity = 'SEC') =>
  member('PL!-bp8-005-' + rarity, 'rin', P1, { cost: 2, blade: 1, groupNames: ["μ's"] });
const karin = (id = 'karin', rarity = 'SEC', owner = P1) =>
  member('PL!N-bp8-004-' + rarity, id, owner, { cost: 9, blade: 4 });
const aqours = { groupNames: ['Aqours'] };
const song = live('SONG', 'song');
const yellowLive = live('RECOVER', 'yellow', {
  requirements: createHeartRequirement({ [H.YELLOW]: 1 }),
});
const marker = (heartColor: H) => ({ effect: BladeHeartEffect.HEART, heartColor });
const target = (owner = P1) => member('OPEN', 'recover', owner, { bladeHearts: [marker(H.RED)] });
const energy = { cardType: CardType.ENERGY, cardCode: 'LL-E-001-SD', name: '能量' } as const;
const colors = [H.PINK, H.RED, H.YELLOW, H.GREEN, H.BLUE, H.PURPLE];

function game(
  table: CardInstance[],
  held: CardInstance[],
  waiting: CardInstance[] = [],
  cheer: (H | undefined)[] = [],
  owner = P1
) {
  const other = owner === P1 ? P2 : P1;
  const energies = Array.from({ length: 6 }, (_, i) =>
    createCardInstance(energy, owner, 'energy' + i)
  );
  const deck = Array.from({ length: 20 }, (_, i) => {
    const color = cheer[i - 1];
    return member('CARD' + i, 'd' + i, owner, {
      ...aqours,
      bladeHearts: color ? [marker(color)] : [],
    });
  });
  const opponent = member('OPP', 'opp', other);
  let state = gameWith([...table, ...held, ...waiting, ...deck, ...energies, opponent]);
  state = hand(stage(state, table, owner), held, owner);
  state = updatePlayer(state, owner, (p) => ({
    ...p,
    waitingRoom: { ...p.waitingRoom, cardIds: waiting.map((c) => c.instanceId) },
    mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
    energyZone: energies.reduce((z, c) => addCardToStatefulZone(z, c.instanceId), p.energyZone),
  }));
  state = updatePlayer(state, other, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: ['opp'] },
  }));
  let now = 1000;
  const session = createGameSession({ now: () => now, cardEntrance: 'LOCAL' });
  session.restoreRuntimeState({
    authorityState: {
      ...state,
      isStarted: true,
      turnCount: 2,
      firstPlayerIndex: 0,
      activePlayerIndex: owner === P1 ? 0 : 1,
      currentPhase: GamePhase.MAIN_PHASE,
      currentSubPhase: SubPhase.NONE,
      currentTurnType: owner === P1 ? TurnType.FIRST_PLAYER_TURN : TurnType.SECOND_PLAYER_TURN,
      manualOperationMode: 'RULES',
    },
    currentPublicSeq: 0,
  });
  const sources: Bp8Sources[] = [{}, {}];
  const views = () => [owner, other].map((p) => session.getPlayerViewState(p)!);
  function execute(command: GameCommand) {
    const before = views();
    const seq = session.getCurrentPublicEventSeq();
    const result = session.executeCommand(command);
    expect(result.success, command.type + ' ' + result.error).toBe(true);
    const after = views();
    const events = session.getPublicEventsSince(seq);
    const previous = structuredClone(sources[1]);
    const cues = collectBp8Cues(before[0], after[0], events, sources[0]);
    const pre = before[1],
      post = after[1];
    expect(collectBp8Cues(pre, post, events, sources[1])).toEqual(cues);
    expect(collectBp8Cues(post, post, events, structuredClone(previous))).toEqual([]);
    expect(collectBp8Cues(pre, post, [], structuredClone(previous))).toEqual([]);
    expect(collectBp8Cues(before[0], post, events, structuredClone(previous))).toEqual([]);
    expect(post.match.entrance).toBeUndefined();
    return { pre, post, events, cues, seq, previous };
  }
  const active = () => session.state!.activeEffect!;
  const step = (card?: string, choice?: string, ids?: string[], slot?: Slot, ordered = false) =>
    execute(createConfirmEffectStepCommand(owner, active().id, card, slot, ordered, choice, ids));
  const advance = (by = other) => {
    const e = active();
    now =
      e.publicRevealAutoAdvanceAt ??
      e.publicCardSelectionAutoAdvanceAt ??
      e.publicEffectChoiceAutoAdvanceAt!;
    return execute(
      e.publicRevealAutoAdvanceAt != null
        ? createAutoAdvancePublicRevealCommand(by, e.id, now, e.publicRevealGeneration!)
        : e.publicCardSelectionAutoAdvanceAt != null
          ? createAutoAdvancePublicCardSelectionCommand(by, e.id, now)
          : createAutoAdvancePublicEffectChoiceCommand(by, e.id, now)
    );
  };
  const open = () => {
    execute(createEndPhaseCommand(P1));
    execute(createEndPhaseCommand(P2));
    execute(createSetLiveCardCommand(P1, 'song', true));
    execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
    const live = execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
    expect(live.cues).toEqual([]);
    return live;
  };
  const cheerNow = () =>
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
  return { execute, step, advance, session, open, cheerNow };
}

describe('BP8 SEC · 星空凛', () => {
  it.each(['SEC', 'P'])(
    'keeps the printed colors and only lights converted public cards (%s)',
    (rarity) => {
      const g = game(
        [rin(rarity), member('ALLY', 'ally', P1, { blade: 4 })],
        [song],
        [],
        [H.RED, H.PINK, H.RAINBOW, H.YELLOW, H.GREEN]
      );
      g.open();
      const prime = g.step();
      expect(prime.cues).toMatchObject(
        rarity === 'SEC' ? [{ kind: 'prime', source: 'obj_rin' }] : []
      );
      const { pre, post, events, cues } = g.cheerNow();
      expect(post.match.liveResult?.cheerHeartColorReplacements.FIRST?.toColor).toBe(H.YELLOW);
      expect(cues).toMatchObject(
        rarity === 'SEC'
          ? [
              {
                kind: 'run',
                marks: [
                  { id: 'obj_d1', from: H.RED },
                  { id: 'obj_d2', from: H.PINK },
                  { id: 'obj_d3', from: H.RAINBOW },
                  { id: 'obj_d5', from: H.GREEN },
                ],
              },
            ]
          : []
      );
      expect(collectBp8Cues(pre, post, events, {})).toEqual([]);
      expect(collectBp8Cues(pre, post, events, { gold: { FIRST: 'obj_ally' } })).toEqual([]);
    }
  );

  it('matches the converted heart inside a card with several printed markers', () => {
    const g = game([rin()], [song], [], [H.BLUE]);
    g.open();
    g.step();
    const { pre, post, events, previous } = g.cheerNow();
    const id = 'obj_d1';
    const card = post.objects[id];
    const adjusted = {
      ...post,
      objects: {
        ...post.objects,
        [id]: {
          ...card,
          frontInfo: {
            ...card.frontInfo!,
            bladeHearts: [marker(H.YELLOW), { effect: BladeHeartEffect.SCORE }, marker(H.BLUE)],
          },
        },
      },
      match: {
        ...post.match,
        liveResult: {
          ...post.match.liveResult!,
          effectiveCheerBladeHearts: {
            [id]: [marker(H.YELLOW), { effect: BladeHeartEffect.SCORE }, marker(H.YELLOW)],
          },
        },
      },
    };
    expect(collectBp8Cues(pre, adjusted, events, previous)).toMatchObject([
      { kind: 'run', marks: [{ id, index: 1, from: H.BLUE }] },
    ]);
  });

  it('does not illuminate a naturally yellow blade heart', () => {
    const g = game([rin()], [song], [], [H.YELLOW]);
    g.open();
    g.step();
    expect(g.cheerNow().cues).toEqual([]);
  });

  it.each([true, false])(
    'follows the real relay, public song, return and discard (accepted %s)',
    (accepted) => {
      const g = game(
        [rin()],
        [member('NEXT', 'next', P1, { cost: 4 }), member('EXTRA', 'extra')],
        [yellowLive]
      );
      const played = g.execute(
        createPlayMemberToSlotCommand(P1, 'next', Slot.LEFT, {
          relayMode: 'SINGLE',
          relayReplacementSlots: [Slot.LEFT],
        })
      );
      expect(played.cues).toEqual([]);
      const bottom = g.step(undefined, accepted ? 'activate' : undefined);
      if (!accepted) {
        expect(bottom.cues).toEqual([]);
        expect(g.session.state?.activeEffect).toBeNull();
        return;
      }
      expect(bottom.cues).toMatchObject([{ kind: 'tuck', source: 'obj_rin' }]);
      expect(g.session.state?.players[0].mainDeck.cardIds.at(-1)).toBe('rin');
      expect(g.step('yellow').cues).toMatchObject([
        { kind: 'lift', actor: 'rin', card: 'obj_yellow' },
      ]);
      const returned = g.advance();
      expect(returned.cues).toMatchObject([{ kind: 'recover', actor: 'rin', card: 'obj_yellow' }]);
      expect(returned.post.objects.obj_yellow?.frontInfo).toBeUndefined();
      expect(g.step('extra').cues).toEqual([]);
      expect(g.session.state?.players[0].hand.cardIds).toEqual(['yellow']);
      expect(g.session.state?.activeEffect).toBeNull();
    }
  );
});

describe('BP8 SEC · 朝香果林', () => {
  it.each([P1, P2])(
    'only uses public faces when the other seat advances the return for %s',
    (owner) => {
      const g = game(
        [],
        [karin('source', 'SEC', owner), member('PRIVATE', 'private', owner)],
        [target(owner)],
        [],
        owner
      );
      const paid = g.execute(createActivateAbilityCommand(owner, 'source', RECOVER));
      expect(paid.cues).toMatchObject([{ kind: 'cost', seat: owner === P1 ? 'FIRST' : 'SECOND' }]);
      expect(paid.pre.objects.obj_source?.frontInfo).toBeUndefined();
      expect(paid.post.objects.obj_private?.frontInfo).toBeUndefined();
      const show = g.step('recover');
      expect(show.cues).toMatchObject([
        { kind: 'lift', card: 'obj_recover', from: 'wait', print: 'OPEN' },
      ]);
      const { pre, post, cues, events, seq } = g.advance();
      expect(cues).toMatchObject([{ kind: 'recover', card: 'obj_recover', actor: 'karin' }]);
      expect(post.objects.obj_recover?.frontInfo).toBeUndefined();
      expect(post.objects.obj_private?.frontInfo).toBeUndefined();
      expect(post.activeEffect).toBeNull();
      expect(g.session.state?.players[owner === P1 ? 0 : 1].hand.cardIds).toEqual([
        'private',
        'recover',
      ]);
      expect(pendingBp8Return(pre, post)?.id).toBe('obj_recover');
      const hidden = {
        ...pre,
        objects: {
          ...pre.objects,
          obj_recover: { ...pre.objects.obj_recover, surface: 'BACK' as const },
        },
      };
      expect(pendingBp8Return(hidden, post)).toBeUndefined();
      expect(collectBp8Cues(hidden, post, events, {})).toEqual([]);
      const previous = { view: pre, epoch: 1, publicSeq: seq };
      const log = {
        presentationEpoch: 1,
        currentPublicSeq: events.at(-1)!.seq,
        cursorSeq: seq,
        events,
      };
      const lag = consumePublicTransition(previous, post, log);
      expect(lag.waiting).toBe(true);
      expect(lag.events).toEqual([]);
      const caughtUp = { ...log, cursorSeq: log.currentPublicSeq };
      const complete = consumePublicTransition(lag.cursor, post, caughtUp);
      expect(collectBp8Cues(lag.cursor.view, post, complete.events, {})).toEqual(cues);
      expect(consumePublicTransition(complete.cursor, post, caughtUp).events).toEqual([]);
      expect(
        consumePublicTransition(previous, post, { ...caughtUp, presentationEpoch: 2 }).reset
      ).toBe(true);
    }
  );

  it.each(colors)(
    'reveals, places, publicly confirms then lights only an applied %s heart',
    (color) => {
      const g = game([karin()], [song, target(), member('PRIVATE', 'private')]);
      const { post } = g.open();
      expect(post.activeEffect?.selectableObjectIds).toBeUndefined();
      expect(post.objects.obj_recover?.frontInfo).toBeUndefined();
      const show = g.step('recover');
      expect(show.cues).toMatchObject([{ kind: 'lift', from: 'hand', print: 'OPEN' }]);
      const deck = g.advance();
      expect(deck.cues).toMatchObject([{ kind: 'deck', card: 'obj_recover' }]);
      expect(deck.post.objects.obj_recover?.frontInfo).toBeUndefined();
      for (const zone of ['FIRST_HAND', 'FIRST_MAIN_DECK'] as const) {
        const unchanged = {
          ...deck.post,
          table: {
            ...deck.post.table,
            zones: {
              ...deck.post.table.zones,
              [zone]: deck.pre.table.zones[zone],
            },
          },
        };
        expect(collectBp8Cues(deck.pre, unchanged, deck.events, {})).toEqual([]);
      }
      const choice = g.step(undefined, color);
      expect(choice.cues).toEqual([]);
      expect(choice.post.activeEffect?.effectChoice?.selectedOptionIds).toEqual([color]);
      const { pre, post: after, events, cues } = g.advance();
      expect(cues).toMatchObject([{ kind: 'tint', source: 'obj_karin', color }]);
      expect(
        collectBp8Cues(
          pre,
          after,
          events.filter((e) => e.type !== 'EffectFeedback'),
          {}
        )
      ).toEqual([]);
      expect(collectBp8Cues(pre, { ...after, objects: pre.objects }, events, {})).toEqual([]);
      expect(after.activeEffect).toBeNull();
      expect(after.objects.obj_karin.frontInfo?.modifierDelta?.heartDeltas).toContainEqual({
        color,
        count: 1,
      });
    }
  );
  it('skips declined reveals, absent targets and ordinary prints', () => {
    const g = game([karin()], [song, target()]);
    g.open();
    expect(g.step().cues).toEqual([]);
    const empty = game([], [karin()]);
    expect(empty.execute(createActivateAbilityCommand(P1, 'karin', RECOVER)).cues).toEqual([]);
    const ordinary = game([karin('stage', 'R')], [song, target()]);
    ordinary.open();
    expect(ordinary.step('recover').cues).toEqual([]);
    expect(ordinary.advance().cues).toEqual([]);
    expect(ordinary.step(undefined, H.GREEN).cues).toEqual([]);
    expect(ordinary.advance().cues).toEqual([]);
  });
});

describe('BP8 SEC · LIVE order and Yoshiko cooperation', () => {
  it.each(['manual', 'ordered', 'orderedAfterKarin'])(
    'does not light a pending source (%s)',
    (mode) => {
      const later = mode === 'orderedAfterKarin';
      const g = game(
        later ? [karin(), rin()] : [rin(), karin()],
        [song, target()],
        [],
        [H.RED, H.GREEN]
      );
      const picker = g.open();
      expect(picker.post.activeEffect?.canResolveInOrder).toBe(true);
      const picked =
        mode === 'manual'
          ? g.step('rin')
          : g.step(undefined, undefined, undefined, undefined, true);
      if (mode === 'manual') {
        expect(picked.cues).toEqual([]);
        expect(g.step().cues).toMatchObject([{ kind: 'prime', source: 'obj_rin' }]);
      } else expect(picked.cues).toMatchObject(later ? [] : [{ kind: 'prime', source: 'obj_rin' }]);
      expect(g.step('recover').cues).toMatchObject([{ kind: 'lift', source: 'obj_karin' }]);
      expect(g.advance().cues).toMatchObject([{ kind: 'deck' }]);
      expect(g.step(undefined, H.BLUE).cues).toEqual([]);
      const gain = g.advance();
      expect(gain.cues.filter((c) => c.kind === 'prime')).toHaveLength(later ? 1 : 0);
      expect(gain.cues.filter((c) => c.kind === 'tint')).toMatchObject([
        { source: 'obj_karin', color: H.BLUE },
      ]);
      expect(g.session.state?.pendingAbilities).toHaveLength(0);
      expect(g.session.state?.activeEffect).toBeNull();
      expect(g.cheerNow().cues).toMatchObject([{ kind: 'run', source: 'obj_rin' }]);
    }
  );
  it.each([
    { moved: 2, choose: 2, print: 'SEC', count: 2 },
    { moved: 1, choose: 1, print: 'SEC', count: 1 },
    { moved: 2, choose: 0, print: 'SEC', count: 0 },
    { moved: 2, choose: 2, print: 'R', count: 0 },
    { moved: 2, choose: 2, print: 'solo', count: 0 },
  ])(
    'grants only on actual targets ($print, $moved moved, $choose selected)',
    ({ moved, choose, print, count }) => {
      const y = yoshiko();
      const leader = print === 'R' ? { ...y, data: { ...y.data, cardCode: 'PL!S-bp9-006-R' } } : y;
      const ally = member('ALLY', 'ally', P1, { ...aqours, blade: 3 });
      const extra = print === 'solo' ? member('ALLY2', 'other', P1, aqours) : rin();
      const g = game(
        [leader, ...(moved === 1 ? [extra, ally] : [ally, extra])],
        [member('PAY', 'cost', P1, aqours), song],
        [],
        [H.BLUE, undefined, H.YELLOW, undefined, undefined]
      );
      g.execute(createActivateAbilityCommand(P1, 'yoshiko', SWAP));
      g.step('cost');
      const swap = g.step(undefined, undefined, undefined, Slot.CENTER);
      expect(swap.cues).toEqual([]);
      expect(collectBp9Cues(swap.pre, swap.post, swap.events)).toHaveLength(print === 'R' ? 0 : 1);
      g.open();
      if (print !== 'solo') g.step();
      const reveal = g.cheerNow();
      expect(reveal.cues).toMatchObject(
        print === 'solo' ? [] : [{ kind: 'run', marks: [{ id: 'obj_d1', from: H.BLUE }] }]
      );
      const ids = ['d2', 'd4'].slice(0, choose);
      const { pre, post, events, cues, previous } = g.step(undefined, undefined, ids);
      const objects = ids.map((id) => 'obj_' + id);
      expect(cues).toMatchObject(
        count ? [{ kind: 'duet', source: 'obj_yoshiko', rinId: 'obj_rin', ids: objects }] : []
      );
      expect(collectBp9Cues(pre, post, events)).toMatchObject(
        print === 'solo' ? [{ kind: 'grant', ids: objects }] : []
      );
      expect(post.activeEffect).toBeNull();
      for (const id of objects) {
        expect(post.match.liveResult?.effectiveCheerBladeHearts[id]?.[0]?.heartColor).toBe(
          print === 'solo' ? H.RAINBOW : H.YELLOW
        );
      }
      expect(collectBp8Cues(pre, post, events, {})).toEqual([]);
      if (count) {
        const stale = {
          ...pre,
          match: {
            ...pre.match,
            liveResult: {
              ...pre.match.liveResult!,
              cheerBladeHeartGrantAbilityIds: post.match.liveResult?.cheerBladeHeartGrantAbilityIds,
            },
          },
        };
        expect(collectBp8Cues(stale, post, events, previous)).toEqual([]);
        const withoutSource = {
          ...post,
          match: {
            ...post.match,
            liveResult: { ...post.match.liveResult!, cheerBladeHeartGrantAbilityIds: {} },
          },
        };
        expect(collectBp8Cues(pre, withoutSource, events, previous)).toEqual([]);
      }
    }
  );
});

describe('BP8 SEC · service projections', () => {
  it.each(['ONLINE', 'SOLITAIRE'] as const)(
    'retains the original public deadline without an entrance wait (%s)',
    async (mode) => {
      let now = 10_000;
      const service = new OnlineMatchService({ recorder: null, now: () => now });
      const deck = {
        mainDeck: [
          ...Array.from({ length: 48 }, (_, i) => member('member' + i).data),
          ...Array.from({ length: 12 }, (_, i) => live('live' + i).data),
        ],
        energyDeck: Array.from({ length: 12 }, () => energy),
      };
      const pointValidation = { pointTableVersion: 'test', pointTotal: 0, pointLimit: 9 };
      const match = await service.createMatch({
        roomCode: 'bp8-' + mode,
        matchMode: mode,
        ...(mode === 'SOLITAIRE'
          ? { automationGameMode: 'SOLITAIRE' as const, originKind: 'SOLITAIRE' as const }
          : { originKind: 'ONLINE_ROOM' as const }),
        first: { userId: 'first', displayName: '先攻', deck, pointValidation },
        second: { userId: 'second', displayName: '后攻', deck, pointValidation },
      });
      const { session, matchId } = match;
      const owner = match.participants.FIRST.playerId;
      const energies = [1, 2].map((i) => createCardInstance(energy, owner, 'en' + i));
      const base = registerCards(session.state!, [
        karin('source', 'SEC', owner),
        target(owner),
        member('NEW-PRIVATE', 'private', owner),
        ...energies,
      ]);
      const seeded = updatePlayer(base, owner, (player) => ({
        ...player,
        hand: { ...player.hand, cardIds: ['source', 'private'] },
        waitingRoom: { ...player.waitingRoom, cardIds: ['recover'] },
        energyZone: energies.reduce((zone, card) => addCardToStatefulZone(zone, card.instanceId), {
          ...player.energyZone,
          cardIds: [],
          cardStates: new Map(),
        } as typeof player.energyZone),
      }));
      session.restoreRuntimeState({
        authorityState: {
          ...seeded,
          isStarted: true,
          turnCount: 2,
          firstPlayerIndex: 0,
          activePlayerIndex: 0,
          currentPhase: GamePhase.MAIN_PHASE,
          currentSubPhase: SubPhase.NONE,
          currentTurnType: TurnType.FIRST_PLAYER_TURN,
          activeEffect: null,
          pendingChoice: null,
          waitingForInput: false,
          waitingPlayerId: null,
        },
        currentPublicSeq: 0,
      });
      const view = async (user: string) => {
        const s = await service.getMatchSnapshot(matchId, user);
        if (!s || !('playerViewState' in s)) throw Error('missing player view');
        return s.playerViewState;
      };
      const seats = () => Promise.all([view('first'), view('second')]);
      const send = async (cmd: GameCommand, user = 'first') => {
        const before = await seats(),
          seq = session.getCurrentPublicEventSeq();
        const r = await service.executeCommand(matchId, user, cmd);
        expect(r?.success).toBe(true);
        const after = await seats(),
          events = session.getPublicEventsSince(seq);
        const cues = collectBp8Cues(before[0], after[0], events, {});
        expect(collectBp8Cues(before[1], after[1], events, {})).toEqual(cues);
        for (const v of after) expect(v.match.entrance).toBeUndefined();
        expect(after[1].objects.obj_private?.frontInfo).toBeUndefined();
        return { cues, after };
      };
      const first = await send(createActivateAbilityCommand(owner, 'source', RECOVER));
      expect(first.cues).toMatchObject([{ kind: 'cost' }]);
      const id = first.after[0].activeEffect!.id;
      const shown = await send(createConfirmEffectStepCommand(owner, id, 'recover'));
      expect(shown.cues).toMatchObject([{ kind: 'lift', card: 'obj_recover' }]);
      const due = shown.after[0].activeEffect!.publicCardSelectionAutoAdvanceAt!;
      expect(due - now).toBe(2000);
      expect(shown.after[1].activeEffect?.publicCardSelectionAutoAdvanceAt).toBe(due);
      const resume = createAutoAdvancePublicCardSelectionCommand(owner, id, due);
      now = due;
      const delivered = await send(resume, mode === 'ONLINE' ? 'second' : 'first');
      expect(delivered.cues).toMatchObject([{ kind: 'recover', seat: 'FIRST' }]);
      expect(delivered.after[0].activeEffect).toBeNull();
      expect(delivered.after[1].objects.obj_recover?.frontInfo).toBeUndefined();
      const settled = session.getCurrentPublicEventSeq();
      await service.executeCommand(matchId, 'first', resume);
      expect(session.getCurrentPublicEventSeq()).toBe(settled);
      expect(session.state!.players[0].hand.cardIds).toEqual(['private', 'recover']);
    }
  );
});
