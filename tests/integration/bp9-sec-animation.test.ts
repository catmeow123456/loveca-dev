import { describe, expect, it } from 'vitest';
import { collectBp9Cues, consumeBp9Transition } from '../../client/src/lib/bp9Sec';
import { getEntranceStageTarget } from '../../client/src/lib/cardEntranceLanding';
import { createGameSession, type GameSession } from '../../src/application/game-session';
import {
  createActivateAbilityCommand,
  createAutoAdvancePublicEffectChoiceCommand,
  createAutoAdvancePublicRevealCommand,
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createPlayMemberToSlotCommand,
  createSetLiveCardCommand,
  GameCommandType,
  type GameCommand,
} from '../../src/application/game-commands';
import {
  S_BP9_006_ACTIVATED_DISCARD_AQOURS_SELF_POSITION_CHANGE_ABILITY_ID as SWAP,
  SP_BP9_009_ACTIVATED_GATHER_CARDS_BELOW_ABILITY_ID as GATHER,
  N_BP9_009_ACTIVATED_MILL_PLACE_NIJIGASAKI_ABILITY_ID as MILL,
  N_BP9_003_ACTIVATED_REVEAL_PLACE_MEMBER_DRAW_ABILITY_ID as REVEAL,
} from '../../src/application/card-effects/ability-ids';
import { createCardInstance, type CardInstance } from '../../src/domain/entities/card';
import { registerCards, updatePlayer } from '../../src/domain/entities/game';
import {
  addCardToStatefulZone,
  addMemberBelowMember,
  addEnergyBelowMember,
} from '../../src/domain/entities/zone';
import { OnlineMatchService } from '../../src/server/services/online-match-service';
import {
  CardType,
  GamePhase,
  HeartColor,
  SlotPosition as Slot,
  SubPhase,
  TurnType,
} from '../../src/shared/types/enums';
import { ENTRANCE_WAIT_LIMIT_MS } from '../../src/shared/card-entrance';
import {
  gameWith,
  hand,
  live,
  member,
  P1,
  P2,
  setState,
  stage,
} from '../helpers/modifier-workflow-fixtures';
import { daydream, openLive, cheer, yoshiko } from '../helpers/s-bp9-aqours';
import summer from '../fixtures/sp-bp9-009-natsumi.json';
import { codes, printed } from '../helpers/december-28-draft';

const energyData = { name: '能量', cardType: CardType.ENERGY, cardCode: 'LL-E-001-SD' } as const;
const energy = (i: number, owner = P1) => createCardInstance(energyData, owner, 'energy-' + i);
const liella = { groupNames: ['Liella!'] };
const aqours = { groupNames: ['Aqours'] };
const left = member('LEFT', 'left', P1, liella);
const right = member('RIGHT', 'right', P1, liella);
const natsumi = member(summer.cardCode, 'summer', P1, { ...liella, cost: summer.cost });
function game(
  own: CardInstance[],
  held: CardInstance[],
  options: {
    deck?: CardInstance[];
    below?: [Slot, CardInstance][];
    owner?: string;
    energyCount?: number;
    markedEnergy?: boolean;
  } = {}
) {
  const owner = options.owner ?? P1;
  const below = options.below ?? [];
  const energyCards = Array.from({ length: options.energyCount ?? 0 }, (_, i) => energy(i, owner));
  const deck = [
    ...(options.deck ?? []),
    ...Array.from({ length: 14 }, (_, i) => member('spare' + i, 'spare' + i, owner)),
  ];
  const enemy = member('OPP', 'opp', owner === P1 ? P2 : P1);
  let state = gameWith([
    ...own,
    ...held,
    ...energyCards,
    ...deck,
    ...below.map(([, card]) => card),
    enemy,
  ]);
  state = hand(stage(state, own, owner), held, owner);
  state = updatePlayer(state, owner, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
    energyZone: energyCards.reduce((z, c) => addCardToStatefulZone(z, c.instanceId), p.energyZone),
    memberSlots: below.reduce(
      (z, [slot, c]) =>
        c.data.cardType === CardType.ENERGY
          ? addEnergyBelowMember(z, slot, c.instanceId)
          : addMemberBelowMember(z, slot, c.instanceId),
      p.memberSlots
    ),
  }));
  state = updatePlayer(state, enemy.ownerId, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: ['opp'] },
  }));
  let now = 0;
  const session = createGameSession({ now: () => now });
  session.restoreRuntimeState({
    authorityState: {
      ...state,
      isStarted: true,
      turnCount: 2,
      activePlayerIndex: owner === P1 ? 0 : 1,
      currentPhase: GamePhase.MAIN_PHASE,
      currentSubPhase: SubPhase.NONE,
      energyActivePhaseSkips: options.markedEnergy
        ? [
            {
              playerId: owner,
              energyCardId: 'energy-0',
              sourceCardId: 'marker',
              abilityId: 'marker',
            },
          ]
        : [],
      currentTurnType: owner === P1 ? TurnType.FIRST_PLAYER_TURN : TurnType.SECOND_PLAYER_TURN,
    },
    currentPublicSeq: 0,
  });
  function advance() {
    const e = session.state!.activeEffect!;
    // The other seat can advance a public timer. The source remains on the owner's side.
    const viewer = owner === P1 ? P2 : P1;
    now = e.publicRevealAutoAdvanceAt ?? e.publicEffectChoiceAutoAdvanceAt!;
    return execute(
      session,
      e.publicRevealAutoAdvanceAt != null
        ? createAutoAdvancePublicRevealCommand(viewer, e.id, now, e.publicRevealGeneration!)
        : createAutoAdvancePublicEffectChoiceCommand(viewer, e.id, now)
    );
  }
  return { session, advance };
}

function execute(session: GameSession, cmd: GameCommand) {
  const before = [P1, P2].map((p) => session.getPlayerViewState(p)!);
  const seq = session.getCurrentPublicEventSeq();
  const result = session.executeCommand(cmd);
  expect(result.success, cmd.type + ' ' + result.error).toBe(true);
  const after = [P1, P2].map((p) => session.getPlayerViewState(p)!);
  const events = session.getPublicEventsSince(seq);
  const cues = collectBp9Cues(before[0], after[0], events);
  expect(collectBp9Cues(before[1], after[1], events)).toEqual(cues);
  expect(collectBp9Cues(after[0], after[0], events)).toEqual([]);
  expect(collectBp9Cues(before[0], after[0], [])).toEqual([]);
  expect(after[0].match.entrance).toBeUndefined();
  return { cues, pre: before[0], post: after[0], events, seq };
}
const step = (
  s: GameSession,
  card?: string,
  slot?: Slot,
  option?: string,
  ids?: string[],
  owner = P1
) =>
  execute(
    s,
    createConfirmEffectStepCommand(owner, s.state!.activeEffect!.id, card, slot, false, option, ids)
  );

function startLive(session: GameSession, extra: number) {
  setState(session, {
    ...session.state!,
    currentPhase: GamePhase.LIVE_SET_PHASE,
    currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
  });
  for (const id of [...['first', 'second'].slice(0, extra), 'song'])
    execute(session, createSetLiveCardCommand(P1, id, true));
  execute(session, createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  execute(session, createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
}

describe('BP9 SEC public stage effects', () => {
  function swap(print = 'PL!S-bp9-006-SEC', destination = Slot.CENTER) {
    const lead = yoshiko();
    const { session } = game(
      [
        { ...lead, data: { ...lead.data, cardCode: print } },
        member('ALLY', 'ally', P1, { ...aqours, blade: 4 }),
      ],
      [member('COST', 'cost', P1, aqours)],
      { deck: ['a', 'b', 'c'].map((id) => member(id, id, P1, aqours)) }
    );
    expect(execute(session, createActivateAbilityCommand(P1, 'yoshiko', SWAP)).cues).toEqual([]);
    expect(step(session, 'cost').cues).toEqual([]);
    const result = step(session, undefined, destination);
    return { session, ...result };
  }

  it.each([[], ['a'], ['a', 'c']].map((ids) => ({ ids })))(
    'follows the swap, then only the granted cheers $ids',
    ({ ids }) => {
      const { session, cues } = swap();
      expect(cues).toMatchObject([
        {
          kind: 'swap',
          source: 'obj_yoshiko',
          flights: [
            { id: 'obj_yoshiko', from: 'LEFT', to: 'CENTER' },
            { id: 'obj_ally', from: 'CENTER', to: 'LEFT' },
          ],
        },
      ]);
      const liveSession = openLive(registerCards(session.state!, [daydream()]));
      cheer(liveSession);
      const grant = step(liveSession, undefined, undefined, undefined, ids);
      expect(grant.cues).toMatchObject(
        ids.length ? [{ kind: 'grant', ids: ids.map((id) => 'obj_' + id) }] : []
      );
    }
  );
  it('moves only Yoshiko when her destination is empty', () => {
    expect(swap(undefined, Slot.RIGHT).cues).toMatchObject([
      { kind: 'swap', flights: [{ id: 'obj_yoshiko', from: 'LEFT', to: 'RIGHT' }] },
    ]);
  });
  it('keeps non-SEC rules and ignores different viewpoints, missing movements and backfill after recovery', () => {
    expect(swap('PL!S-bp9-006-R').cues).toEqual([]);
    const { pre, post, events, seq, cues } = swap();
    expect(
      collectBp9Cues(
        pre,
        post,
        events.filter((e) => e.type === 'PlayerDeclared')
      )
    ).toEqual([]);
    const log = {
      events,
      presentationEpoch: 1,
      currentPublicSeq: events.at(-1)!.seq,
      cursorSeq: events.at(-1)!.seq,
    };
    const restored = consumeBp9Transition(null, post, log);
    expect(restored.cues).toEqual([]);
    const initial = consumeBp9Transition(null, pre, {
      ...log,
      currentPublicSeq: seq,
      cursorSeq: seq,
    });
    const waiting = consumeBp9Transition(initial.cursor, post, {
      ...log,
      cursorSeq: seq,
      events: [],
    });
    expect(waiting.cues).toEqual([]);
    expect(waiting.reserve).toEqual(['obj_yoshiko', 'obj_ally']);
    expect(
      consumeBp9Transition(initial.cursor, pre, { ...log, cursorSeq: seq, events: [] }).reserve
    ).toEqual([]);
    const received = consumeBp9Transition(waiting.cursor, post, log);
    expect(received.cues).toEqual(cues);
    expect(received.reserve).toBeUndefined();
    expect(consumeBp9Transition(received.cursor, post, log).cues).toEqual([]);
    expect(
      consumeBp9Transition(initial.cursor, post, { ...log, presentationEpoch: 2 }).cues
    ).toEqual([]);
    expect(
      consumeBp9Transition(
        initial.cursor,
        { ...post, match: { ...post.match, viewerSeat: 'SECOND' } },
        log
      ).cues
    ).toEqual([]);
    expect(
      consumeBp9Transition(received.cursor, pre, { ...log, currentPublicSeq: seq }).reset
    ).toBe(true);
  });

  it.each([2, 3])(
    'moves the actual supporting cards and lights only the gained yellow hearts at %i',
    (count) => {
      const { session } = game([left, natsumi, member('OTHER', 'right')], [], {
        energyCount: count,
        markedEnergy: count === 3,
        below: [
          [Slot.LEFT, member('A', 'a')],
          [Slot.RIGHT, energy(77)],
          ...(count === 3 ? [[Slot.RIGHT, live('SONG', 'song')] as [Slot, CardInstance]] : []),
        ],
      });
      const open = execute(session, createActivateAbilityCommand(P1, 'summer', GATHER));
      // Identical energy is spent immediately; an activation with a marked energy requires a choice.
      if (count === 3) expect(open.cues).toEqual([]);
      const { cues } = count === 3 ? step(session, 'energy-2') : open;
      expect(cues).toMatchObject([
        {
          kind: 'gather',
          slot: 'CENTER',
          lit: count === 3 ? [{ id: 'obj_left' }, { id: 'obj_summer' }] : [],
          off: [],
        },
      ]);
      const cue = cues[0]!;
      if (cue.kind !== 'gather') throw Error('Missing transfers');
      expect(cue.flights).toHaveLength(count);
      expect(cue.flights.find((f) => f.id === 'obj_energy-77')).toMatchObject({
        start: -0.1,
        end: -0.1,
      });
    }
  );
  it.each([true, false])(
    'releases light only when a real transfer drops below three (give=%s)',
    (give) => {
      const { session } = game([left, natsumi], [right], {
        energyCount: 10,
        below: ['a', 'b', 'c'].map((id) => [Slot.CENTER, member(id, id)]),
      });
      expect(execute(session, createPlayMemberToSlotCommand(P1, 'right', Slot.RIGHT)).cues).toEqual(
        []
      );
      expect(step(session, undefined, undefined, undefined, give ? ['b'] : []).cues).toMatchObject(
        give
          ? [
              {
                kind: 'give',
                off: [{ id: 'obj_left' }, { id: 'obj_summer' }, { id: 'obj_right' }],
                flights: [{ id: 'obj_b', to: 'RIGHT' }],
              },
            ]
          : []
      );
    }
  );
  const offered = member('MEMBER', 'public', P1, {
    hearts: [{ color: HeartColor.PINK, count: 1 }],
  });
  const song = live('SONG', 'song');
  it.each(['SEC', 'R'])(
    'leaves a real LIVE card in its horizontal slot after placement (%s)',
    (print) => {
      const { session, advance } = game([member('PL!N-bp9-009-' + print, 'rina')], [], {
        deck: [song],
      });
      execute(session, createActivateAbilityCommand(P1, 'rina', MILL));
      expect(advance().cues).toEqual([]);
      const place = step(session, undefined, undefined, 'PLACE');
      expect(place.post.table.zones.FIRST_LIVE_ZONE?.objectIds).toContain('obj_song');
      expect(place.cues).toMatchObject(
        print === 'SEC' ? [{ kind: 'place', id: 'obj_song', liveIndex: 0, toWaiting: false }] : []
      );
    }
  );
  it.each([HeartColor.PINK, HeartColor.BLUE, null])(
    'uses the public placement and waits for Rina’s actual color result %s',
    (color) => {
      const { session, advance } = game([member('PL!N-bp9-009-SEC', 'rina')], [song], {
        deck: [offered],
      });
      expect(execute(session, createActivateAbilityCommand(P1, 'rina', MILL)).cues).toEqual([]);
      expect(advance().cues).toEqual([]);
      const place = step(session, undefined, undefined, color ? 'PLACE' : undefined);
      if (!color) {
        expect(place.cues).toEqual([]);
        return;
      }
      expect(place.cues).toMatchObject([
        { kind: 'place', actor: 'rina', from: 'WAITING_ROOM', toWaiting: true, id: 'obj_public' },
      ]);
      expect(
        collectBp9Cues(
          place.pre,
          place.post,
          place.events.filter((e) => e.type !== 'CardMovedPublic')
        )
      ).toEqual([]);
      startLive(session, 0);
      expect(step(session, undefined, undefined, color).cues).toEqual([]);
      expect(advance().cues).toMatchObject([
        { kind: 'color', color, earned: color === HeartColor.PINK },
      ]);
    }
  );
  it.each([0, 1, 2])(
    'draws both legs for the revealed card and counts %i more LIVE departures',
    (extra) => {
      const { session, advance } = game(
        [member('PL!N-bp9-003-SEC', 'shizuku')],
        [song, offered, member('SECRET', 'private'), member('A', 'first'), member('B', 'second')]
      );
      expect(execute(session, createActivateAbilityCommand(P1, 'shizuku', REVEAL)).cues).toEqual(
        []
      );
      expect(step(session, 'public').cues).toEqual([]);
      const place = advance();
      expect(place.cues).toMatchObject([
        {
          kind: 'place',
          actor: 'shizuku',
          from: 'HAND',
          toWaiting: true,
          print: 'MEMBER',
          id: 'obj_public',
        },
      ]);
      expect(JSON.stringify(place.cues)).not.toContain('SECRET');
      const unrelated = {
        ...place.pre,
        activeEffect: { ...place.pre.activeEffect!, revealedObjectIds: ['obj_other'] },
      };
      expect(collectBp9Cues(unrelated, place.post, place.events)).toEqual([]);
      startLive(session, extra);
      const { cues, pre, post, events } = step(session);
      expect(cues).toMatchObject([{ kind: 'blade', n: 1 + extra }]);
      const ordered = { ...pre, activeEffect: null };
      expect(collectBp9Cues(ordered, post, events)).toEqual(cues);
      expect(
        collectBp9Cues(
          {
            ...ordered,
            match: { ...pre.match, phase: GamePhase.MAIN_PHASE, subPhase: SubPhase.NONE },
          },
          post,
          events
        )
      ).toEqual([]);
    }
  );
  it.each([true, false])(
    'ties two Shizuku gains to their respective slots (in order = %s)',
    (ordered) => {
      const { session } = game(
        ['first-lead', 'second-lead'].map((id) => member('PL!N-bp9-003-SEC', id)),
        [song, member('offer', 'first')]
      );
      startLive(session, 1);
      expect(session.state!.activeEffect?.canResolveInOrder).toBe(true);
      const select = execute(
        session,
        createConfirmEffectStepCommand(
          P1,
          session.state!.activeEffect!.id,
          ordered ? undefined : 'second-lead',
          undefined,
          ordered
        )
      );
      const a = { kind: 'blade', n: 1, source: 'obj_first-lead', slot: 'LEFT' };
      const b = { kind: 'blade', n: 1, source: 'obj_second-lead', slot: 'CENTER' };
      if (ordered) expect(select.cues).toMatchObject([a, b]);
      else {
        expect(select.cues).toEqual([]);
        expect(step(session).cues).toMatchObject([b]);
        expect(step(session).cues).toMatchObject([a]);
      }
      expect(session.state!.activeEffect).toBeNull();
      expect(session.state!.pendingAbilities).toHaveLength(0);
    }
  );
  it('advances ordered blade and color gains without skipping the actual color decision', () => {
    const { session, advance } = game(
      [member('PL!N-bp9-003-SEC', 'first-lead'), member('PL!N-bp9-009-SEC', 'second-lead')],
      [song, member('offer', 'first', P1, { hearts: [{ color: HeartColor.PINK, count: 1 }] })]
    );
    startLive(session, 1);
    const picked = execute(
      session,
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        true
      )
    );
    expect(picked.cues).toMatchObject([{ kind: 'blade', source: 'obj_first-lead', n: 1 }]);
    expect(step(session, undefined, undefined, HeartColor.PINK).cues).toEqual([]);
    expect(advance().cues).toMatchObject([
      { kind: 'color', source: 'obj_second-lead', color: HeartColor.PINK, earned: true },
    ]);
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.pendingAbilities).toHaveLength(0);
  });
  it.each(['SEC', 'R'])('identifies the second seat independently of the viewer (%s)', (rarity) => {
    const { session, advance } = game(
      [member('PL!N-bp9-003-' + rarity, 'shizuku', P2)],
      [member('OTHER', 'open', P2)],
      { owner: P2 }
    );
    execute(session, createActivateAbilityCommand(P2, 'shizuku', REVEAL));
    step(session, 'open', undefined, undefined, undefined, P2);
    expect(advance().cues).toMatchObject(
      rarity === 'SEC'
        ? [{ seat: 'SECOND', kind: 'place', source: 'obj_shizuku', id: 'obj_open' }]
        : []
    );
  });
});

describe('BP9 SEC entrances in the match service', () => {
  async function setup(mode: 'ONLINE' | 'SOLITAIRE', print = summer.cardCode, count = 16) {
    let now = 1000;
    const service = new OnlineMatchService({ recorder: null, now: () => now });
    const deck = {
      mainDeck: [
        ...Array.from({ length: 48 }, (_, i) => member('m' + i).data),
        ...Array.from({ length: 12 }, (_, i) => live('l' + i).data),
      ],
      energyDeck: Array.from({ length: 12 }, () => energyData),
    };
    const pointValidation = { pointTableVersion: 'test', pointTotal: 0, pointLimit: 9 };
    const match = await service.createMatch({
      roomCode: 'bp9-' + mode,
      matchMode: mode,
      ...(mode === 'SOLITAIRE'
        ? { automationGameMode: 'SOLITAIRE' as const, originKind: 'SOLITAIRE' as const }
        : { originKind: 'ONLINE_ROOM' as const }),
      first: { userId: 'first', displayName: '先攻', deck, pointValidation },
      second: { userId: 'second', displayName: '后攻', deck, pointValidation },
    });
    const { session, matchId } = match;
    const owner = match.participants.FIRST.playerId;
    const diner = print.startsWith('PL!HS-bp9-011-');
    const lead = diner
      ? member(print, 'izumi', owner, { ...printed('izumi').data, cardCode: print })
      : member(print, 'natsumi', owner, { ...liella, cost: 15 });
    const secret = member(
      'PRIVATE-CARD',
      'private',
      owner,
      diner ? { groupNames: ['蓮ノ空'] } : {}
    );
    const energies = Array.from({ length: count }, (_, i) => energy(i, owner));
    const base = registerCards(session.state!, [lead, secret, ...energies]);
    const stage = updatePlayer(base, owner, (p) => ({
      ...p,
      hand: { ...p.hand, cardIds: [lead.instanceId, 'private'] },
      energyZone: energies.reduce((z, c) => addCardToStatefulZone(z, c.instanceId), {
        ...p.energyZone,
        cardIds: [],
        cardStates: new Map(),
      } as typeof p.energyZone),
    }));
    session.restoreRuntimeState({
      authorityState: {
        ...stage,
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
        manualOperationMode: 'RULES',
      },
      currentPublicSeq: 0,
    });
    const snapshot = async (user = 'first') => {
      const s = await service.getMatchSnapshot(matchId, user);
      if (!s || !('playerViewState' in s)) throw new Error('missing player view');
      return s.playerViewState;
    };
    const command = (user: string, cmd: GameCommand) => service.executeCommand(matchId, user, cmd);
    const play = () =>
      command(
        'first',
        createPlayMemberToSlotCommand(owner, lead.instanceId, Slot.LEFT, { relayMode: 'NONE' })
      );
    const ack = (user: string, entranceId: string) =>
      command(user, {
        type: GameCommandType.ACK_CARD_ENTRANCE,
        playerId: 'ignored',
        entranceId,
        timestamp: now,
      });
    return {
      snapshot,
      play,
      ack,
      stack: () =>
        command(
          'first',
          createConfirmEffectStepCommand(owner, session.state!.activeEffect!.id, 'private')
        ),
      elapse: () => {
        now += ENTRANCE_WAIT_LIMIT_MS;
      },
      session,
    };
  }
  it.each(['ONLINE', 'SOLITAIRE'] as const)(
    'charges 15 once, preserving the usual %s acknowledgment count',
    async (mode) => {
      const s = await setup(mode);
      expect((await s.play())?.success).toBe(true);
      const first = await s.snapshot();
      const wait = first.match.entrance!;
      expect(wait.objectIds).toEqual(['obj_natsumi']);
      expect(getEntranceStageTarget(first, 'obj_natsumi')).toMatchObject({
        cardCode: summer.cardCode,
        locationKey: 'FIRST_MEMBER_LEFT:LEFT',
      });
      if (mode === 'ONLINE') {
        const second = await s.snapshot('second');
        expect(second.match.entrance).toEqual(wait);
        expect(second.objects.obj_private?.frontInfo).toBeUndefined();
        expect((await s.ack('second', wait.id))?.success).toBe(true);
        expect((await s.snapshot()).match.entrance?.id).toBe(wait.id);
      }
      expect((await s.ack('first', wait.id))?.success).toBe(true);
      expect((await s.snapshot()).match.entrance).toBeUndefined();
      expect((await s.ack('first', wait.id))?.success).toBe(false);
      const p = s.session.state!.players[0];
      expect(p.memberSlots.slots.LEFT).toBe('natsumi');
      expect(
        [...p.energyZone.cardStates.values()].filter((s) => s.orientation === 'WAITING')
      ).toHaveLength(15);
    }
  );
  it.each(['ONLINE', 'SOLITAIRE'] as const)(
    '17费桂城泉在 %s 只等正常登场，确认后抽二，实际叠入时无第二次等待',
    async (mode) => {
      const s = await setup(mode, codes.izumi, 17);
      expect((await s.play())?.success).toBe(true);
      const wait = (await s.snapshot()).match.entrance!;
      expect(wait.objectIds).toEqual(['obj_izumi']);
      const hand = () => s.session.state!.players[0].hand.cardIds;
      expect(hand()).toEqual(['private']);
      if (mode === 'ONLINE') {
        const other = await s.snapshot('second');
        expect(other.match.entrance).toEqual(wait);
        expect((await s.ack('second', wait.id))?.success).toBe(true);
        expect(hand()).toEqual(['private']);
        expect((await s.snapshot()).match.entrance?.waitingSeats).toEqual(['FIRST']);
      }
      expect((await s.ack('first', wait.id))?.success).toBe(true);
      const before = await s.snapshot();
      expect(before.match.entrance).toBeUndefined();
      expect(before.activeEffect?.stepId).toBe('HS_BP9_011_STACK');
      expect(hand()).toHaveLength(3);
      if (mode === 'ONLINE')
        expect(JSON.stringify(await s.snapshot('second'))).not.toContain('PRIVATE-CARD');
      const seq = s.session.getCurrentPublicEventSeq();
      expect((await s.stack())?.success).toBe(true);
      const after = await s.snapshot();
      expect(after.match.entrance).toBeUndefined();
      expect(hand()).toHaveLength(2);
      expect(collectBp9Cues(before, after, s.session.getPublicEventsSince(seq))).toMatchObject([
        { kind: 'stack', tier: 1, source: 'obj_izumi' },
      ]);
      expect((await s.ack('first', wait.id))?.success).toBe(false);
      expect(hand()).toHaveLength(2);
    }
  );
  it('17费泉超时只续接一次抽二，迟到确认失效', async () => {
    const s = await setup('ONLINE', codes.izumi, 17);
    expect((await s.play())?.success).toBe(true);
    const wait = (await s.snapshot()).match.entrance!;
    s.elapse();
    expect((await s.snapshot()).match.entrance).toBeUndefined();
    expect((await s.snapshot()).activeEffect?.stepId).toBe('HS_BP9_011_STACK');
    expect((await s.ack('second', wait.id))?.success).toBe(false);
    expect(s.session.state!.players[0].hand.cardIds).toHaveLength(3);
  });
  it('expires without a browser and does not extend the original deadline', async () => {
    const s = await setup('ONLINE');
    expect((await s.play())?.success).toBe(true);
    const initial = (await s.snapshot()).match.entrance!;
    expect(initial.deadlineAt).toBe(1000 + ENTRANCE_WAIT_LIMIT_MS);
    expect((await s.snapshot('second')).match.entrance?.deadlineAt).toBe(initial.deadlineAt);
    s.elapse();
    expect((await s.snapshot()).match.entrance).toBeUndefined();
    expect(s.session.state!.players[0].memberSlots.slots.LEFT).toBe('natsumi');
  });
  it.each([
    { print: 'PL!SP-bp9-009-R', count: 16, ok: true },
    { print: summer.cardCode, count: 14, ok: false },
    { print: 'PL!HS-bp9-011-P', count: 17, ok: true },
    { print: codes.izumi, count: 16, ok: false },
  ])(
    'creates no wait for a different printing or a failed payment ($print/$count)',
    async ({ print, count, ok }) => {
      const s = await setup('ONLINE', print, count);
      expect((await s.play())?.success).toBe(ok);
      expect((await s.snapshot('second')).match.entrance).toBeUndefined();
    }
  );
});
