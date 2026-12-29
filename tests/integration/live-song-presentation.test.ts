import { describe, it, expect } from 'vitest';
import { createGameSession } from '../../src/application/game-session';
import {
  GameCommandType,
  createSetLiveCardCommand,
  createConfirmStepCommand as step,
  createConfirmEffectStepCommand as confirm,
  createAutoAdvancePublicRevealCommand,
  createAutoAdvancePublicCardSelectionCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createHeartRequirement } from '../../src/domain/entities/card';
import { registerCards, updatePlayer } from '../../src/domain/entities/game';
import { placeCardInSlot } from '../../src/domain/entities/zone';
import {
  GamePhase,
  GameMode,
  TurnType,
  SubPhase as Phase,
  SlotPosition as Slot,
  FaceState,
  OrientationState,
  HeartColor as H,
  BladeHeartEffect,
} from '../../src/shared/types/enums';
import { projectPlayerViewState } from '../../src/online/projector';
import { liveSongBases } from '../../src/shared/live-song';
import { createBattleAnimationEventsFromViewDiff } from '../../client/src/lib/battleAnimationEvents';
import {
  getLiveSongPresentation,
  hasAquarium,
  miraiSelection,
  miraiTicket,
} from '../../client/src/lib/liveSong';
import {
  visibleMemberModifiers,
  tracksOpponentCards,
} from '../../client/src/lib/cardEntrancePolicy';
import { live, member, P1, P2 } from '../helpers/modifier-workflow-fixtures';

// These workflows must resolve normally even when the entrance barrier is enabled.
const ordinary = {
  ticket: 'PL!S-bp6-021',
  spectrum: 'PL!N-bp7-025',
  dawn: 'PL!N-bp7-026',
  train: 'PL!S-bp7-020',
  shutter: 'PL!S-bp9-019',
  cage: 'PL!HS-bp5-020',
} as const;
const codes = { ...liveSongBases, ...ordinary };
type Song =
  | 'dreamer'
  | 'door'
  | 'aurora'
  | 'glass'
  | 'sunny'
  | 'polarity'
  | 'aquarium'
  | 'spotlight'
  | keyof typeof ordinary;
const songs: Song[] = [
  'dreamer',
  'door',
  'aurora',
  'glass',
  'ticket',
  'sunny',
  'polarity',
  'spectrum',
  'dawn',
  'aquarium',
  'train',
  'spotlight',
  'shutter',
  'cage',
];
const score: Record<Song, number> = {
  sunny: 6,
  dreamer: 5,
  door: 5,
  aurora: 7,
  glass: 5,
  ticket: 8,
  polarity: 2,
  spectrum: 1,
  dawn: 5,
  aquarium: 8,
  train: 3,
  spotlight: 1,
  shutter: 3,
  cage: 1,
};
interface Case {
  mode?: 'LOCAL' | 'REMOTE' | 'OFF';
  print?: string;
  other?: Song;
  miss?: boolean;
  total?: number;
  palette?: H[];
  waiting?: boolean;
  empty?: boolean;
  failed?: boolean;
  duo?: boolean;
}

/** Real SET -> reveal -> confirm -> cheer -> judgment -> success. Anonymous
 * support members deliberately exercise only the printed song workflows. */
function match(
  song: Song,
  {
    mode = 'LOCAL',
    duo,
    print = ['dreamer', 'door', 'aurora', 'glass', 'ticket'].includes(song) ? 'L' : 'SECL',
    other,
    miss,
    total,
    waiting,
    empty,
    failed,
    palette,
  }: Case = {}
) {
  let now = Date.now();
  const session = createGameSession({
    gameMode: GameMode.DEBUG,
    now: () => now,
    ...(mode === 'OFF' ? {} : { cardEntrance: mode }),
  });
  let g = session.createGame('song-test', P1, '先攻', P2, '后攻');
  const groupNames = song === 'sunny' ? ['μ’s'] : song === 'cage' ? ['蓮ノ空'] : ['Aqours'];
  const names = ['西木野真姫', 'center', miss ? 'other' : '矢澤にこ'];
  const base = song === 'shutter' ? (total ?? 16) : 6;
  const lineup = [0, 1, 2].map((i) =>
    member('STAGE-' + i, 'm' + i, P1, {
      name: duo && i === 2 ? '星空凛&小泉花阳' : names[i],
      cost:
        song === 'aurora' ? (i === 2 && miss ? 5 : 5 + i) : i === 0 || (!miss && i === 2) ? 11 : 5,
      blade: i === 0 ? base - 2 : 1,
      groupNames,
      hearts: [{ color: H.RED, count: 3 }],
    })
  );
  const target = member('SOLO', 'opponent', P2, {
    hearts: [{ color: H.RED, count: song === 'glass' ? 2 + (total ?? 3) : miss ? 3 : 6 }],
  });
  const ids = [song, ...(other ? [other] : [])].map((k, i) =>
    live(codes[k] + '-' + print, 'live' + i, {
      score: score[k],
      requirements: createHeartRequirement({ [H.RAINBOW]: 3 }),
    })
  );
  const colors = palette ?? [H.BLUE, H.GREEN, H.RED];
  const refresh = song === 'dreamer' && !miss;
  const deck = Array.from({ length: refresh ? 7 : 34 }, (_, i) => {
    if (song === 'door' && !miss && i >= ids.length && i < ids.length + (total ?? 2))
      return live('HIT-' + i, 'deck' + i);
    if (song === 'ticket' && i === 2)
      return member('CHOSEN', 'deck2', P1, {
        groupNames: ['Aqours'],
        cost: total ?? 17,
        bladeHearts: [],
      });
    const noHearts = (song === 'dawn' || other === 'dawn') && !miss && (i === 3 || i === 4);
    const rgb = song === 'aquarium' && miss;
    const markers = noHearts
      ? []
      : rgb
        ? i === 33
          ? colors
          : [H.RED]
        : [miss ? H.RED : colors[i % colors.length]];
    return member('TEST-' + i, 'deck' + i, P1, {
      groupNames: i === 33 && song === 'train' && miss ? ['Liella!'] : ['Aqours'],
      bladeHearts: markers.map((heartColor) => ({ effect: BladeHeartEffect.HEART, heartColor })),
    });
  });
  g = registerCards(g, [...ids, ...lineup, target, ...deck]);
  g = updatePlayer(g, P1, (p) => ({
    ...p,
    hand: { ...p.hand, cardIds: ids.map((c) => c.instanceId) },
    mainDeck: {
      ...p.mainDeck,
      cardIds: deck.slice(0, refresh ? 6 : deck.length).map((c) => c.instanceId),
    },
    waitingRoom: { ...p.waitingRoom, cardIds: refresh ? ['deck6'] : [] },
    memberSlots: [Slot.LEFT, Slot.CENTER, Slot.RIGHT].reduce(
      (slots, pos, i) =>
        empty && i === 1
          ? slots
          : placeCardInSlot(slots, pos, lineup[i].instanceId, {
              face: FaceState.FACE_UP,
              orientation: waiting && i === 2 ? OrientationState.WAITING : OrientationState.ACTIVE,
            }),
      p.memberSlots
    ),
  }));
  if (song === 'sunny') {
    const guests = (miss ? [names[2]] : ['星空凛', '星空 凛', '矢澤にこ']).map((name, i) =>
      member('GUEST-' + i, 'q' + i, P2, { name })
    );
    g = registerCards(g, guests);
    g = updatePlayer(g, P2, (p) => ({
      ...p,
      memberSlots: guests.reduce(
        (slots, o, i) =>
          placeCardInSlot(slots, [Slot.LEFT, Slot.CENTER, Slot.RIGHT][i], o.instanceId, {
            face: FaceState.FACE_UP,
            orientation: OrientationState.ACTIVE,
          }),
        p.memberSlots
      ),
    }));
  }
  if (song === 'spotlight' || song === 'glass') {
    const second = live('TEST-LIVE', 'second', {
      requirements: createHeartRequirement({ [H.RAINBOW]: 2 }),
    });
    g = registerCards(g, [
      { ...second, ownerId: P2 },
      member('SUPPORT', 'q0', P2),
      member('SUPPORT', 'q1', P2),
      member('SUPPORT', 'q2', P2),
    ]);
    g = updatePlayer(g, P2, (p) => ({
      ...p,
      hand: { ...p.hand, cardIds: failed ? [] : ['second'] },
      mainDeck: { ...p.mainDeck, cardIds: ['q0', 'q1', 'q2'] },
      memberSlots: placeCardInSlot(p.memberSlots, Slot.CENTER, target.instanceId, {
        face: FaceState.FACE_UP,
        orientation: OrientationState.ACTIVE,
      }),
    }));
  }
  session.restoreRuntimeState({
    authorityState: {
      ...g,
      isStarted: true,
      turnCount: 6,
      firstPlayerIndex: 0,
      activePlayerIndex: 0,
      currentTurnType: TurnType.FIRST_PLAYER_TURN,
      currentPhase: GamePhase.LIVE_SET_PHASE,
      currentSubPhase: Phase.LIVE_SET_FIRST_PLAYER,
      manualOperationMode: 'RULES',
      waitingForInput: false,
      waitingPlayerId: null,
      activeEffect: null,
      pendingChoice: null,
      pendingAbilities: [],
    },
    currentPublicSeq: 0,
  });
  const state = () => session.state!;
  const view = (id = P1) => session.getPlayerViewState(id)!;
  const send = (cmd: GameCommand) => {
    const r = session.executeCommand(cmd);
    if (!r.success) throw Error(cmd.type + ' ' + state().activeEffect?.stepId + ': ' + r.error);
  };
  for (const card of ids) send(createSetLiveCardCommand(P1, card.instanceId));
  expect(view(P2).match.entrance).toBeUndefined();
  expect(hasAquarium(view(P2), 'FIRST')).toBe(false);
  send(step(P1, Phase.LIVE_SET_FIRST_PLAYER));
  if ((song === 'spotlight' || song === 'glass') && !failed)
    send(createSetLiveCardCommand(P2, 'second'));
  send(step(P2, Phase.LIVE_SET_SECOND_PLAYER));
  function showSelection() {
    const f = state().activeEffect!;
    now = f.publicCardSelectionAutoAdvanceAt! + 1;
    send(
      createAutoAdvancePublicCardSelectionCommand(P1, f.id, f.publicCardSelectionAutoAdvanceAt!)
    );
  }
  function untilWait() {
    for (let i = 0; i < 30; i++) {
      const {
        entranceRuntime,
        currentSubPhase: sub,
        activeEffect: f,
        players,
        activePlayerIndex,
        liveResolution,
      } = state();
      if (entranceRuntime?.pending) return entranceRuntime.pending;
      if (f) {
        const who = f.awaitingPlayerId ?? f.controllerId;
        const options = f.selectableCardIds ?? [];
        if (f.publicCardSelectionAutoAdvanceAt) {
          showSelection();
        } else if (f.publicRevealAutoAdvanceAt && f.publicRevealGeneration) {
          now = f.publicRevealAutoAdvanceAt + 1;
          send(
            createAutoAdvancePublicRevealCommand(
              who,
              f.id,
              f.publicRevealAutoAdvanceAt,
              f.publicRevealGeneration
            )
          );
        } else if (
          f.stepId === 'N_BP7_026_SELECT_UP_TO_TWO_HAND_CARDS' ||
          f.stepId === 'N_BP7_026_SELECT_NIJIGASAKI_BLADE_TARGETS'
        ) {
          send(confirm(who, f.id, undefined, undefined, undefined, undefined, options.slice(0, 2)));
        } else if (f.canResolveInOrder || f.stepId.includes('ORDER')) {
          send(confirm(who, f.id, undefined, undefined, true));
        } else send(confirm(who, f.id, options.at(-1)));
        continue;
      }
      if (sub === Phase.RESULT_FIRST_SUCCESS_EFFECTS || sub === Phase.RESULT_SECOND_SUCCESS_EFFECTS)
        return null;
      const player = players[activePlayerIndex];
      if (
        sub === Phase.PERFORMANCE_JUDGMENT &&
        player.liveZone.cardIds.some((id) => !liveResolution.liveResults.has(id))
      ) {
        send(createSubmitJudgmentCommand(player.id, new Map()));
      } else send(step(player.id, sub));
    }
    throw Error('Unexpected command cycle');
  }
  const ack = (playerId = P1, entranceId = state().entranceRuntime!.pending!.id) =>
    session.executeCommand({
      type: GameCommandType.ACK_CARD_ENTRANCE,
      playerId,
      entranceId,
      timestamp: now,
    }).success;
  return {
    send,
    state,
    view,
    session,
    showSelection,
    untilWait,
    ack,
    expire: (t: number) => {
      now = t;
      return session.expireCardEntrance();
    },
  };
}

function settle(f: ReturnType<typeof match>) {
  const results = [];
  for (let w = f.untilWait(); w; w = f.untilWait()) {
    expect(results.length).toBeLessThan(4);
    results.push(w.liveSong?.result);
    expect(f.ack()).toBe(true);
  }
  return results;
}
describe('public LIVE song presentations', () => {
  it.each(songs)(
    'uses the actual %s workflow, regardless of print or presentation policy',
    (song) => {
      const expected =
        song === 'polarity' ? ['polarity', 'attraction'] : song in ordinary ? [] : [song];
      const prints =
        song === 'dreamer'
          ? ['L', 'SRL']
          : song === 'door'
            ? ['L', 'SRL', 'SECL']
            : ['aurora', 'glass', 'ticket'].includes(song)
              ? ['L']
              : ['L', 'SECL'];
      for (const print of prints) {
        const f = match(song, { print });
        const seen: string[] = [];
        for (let w = f.untilWait(); w; w = f.untilWait()) {
          const a = getLiveSongPresentation(f.view()),
            b = getLiveSongPresentation(f.view(P2));
          expect(a?.result).toEqual(w.liveSong?.result);
          expect(b).toEqual({ ...a, opponent: true });
          expect(a?.source).toBe('obj_live0');
          expect(f.view(P1).match.entrance?.liveSong).toEqual(f.view(P2).match.entrance?.liveSong);
          seen.push(a!.result.kind);
          expect(seen.length).toBeLessThan(3);
          expect(f.ack()).toBe(true);
          expect(f.ack(P1, w.id)).toBe(false);
        }
        expect(seen).toEqual(expected);
        const baseline = match(song, { mode: 'OFF', print });
        expect(settle(baseline)).toEqual([]);
        const after = (m: typeof f) => {
          const { liveResolution: r, players, pendingAbilities } = m.state();
          return {
            results: [...r.liveResults],
            scores: [...r.playerScores],
            modifiers: r.liveModifiers.map((x) => x.kind),
            hand: players[0].hand.cardIds,
            slots: players[0].memberSlots.slots,
            deck: players[0].mainDeck.cardIds,
            queue: pendingAbilities.map((a) => a.abilityId),
          };
        };
        expect(after(f)).toEqual(after(baseline));
      }
    }
  );
  it('waits for the final SUNNY DAY SONG identity, then lights each actual contributor once', () => {
    const f = match('sunny', { duo: true, mode: 'REMOTE' });
    const pending = () => f.state().activeEffect!;
    expect(f.view().match.entrance).toBeUndefined();
    f.send(confirm(P1, pending().id, 'm2'));
    expect(pending().stepId).toBe('LIVE_START_TARGET_MEMBER_GAIN_BLADE_SELECT_MEMBER_NAME');
    expect(f.view().match.entrance).toBeUndefined();
    f.send(confirm(P1, pending().id, undefined, undefined, undefined, '星空凛'));
    const w = f.untilWait()!;
    const cue = getLiveSongPresentation(f.view());
    expect(cue).toMatchObject({
      subjects: ['obj_m2', 'obj_q2'],
      result: { kind: 'sunny', blades: 1 },
    });
    for (const id of [P1, P2]) expect(tracksOpponentCards(f.view(id))).toBe(true);
    const delta = { bladeDelta: 4, costDelta: -1 };
    expect(visibleMemberModifiers(delta, 'obj_m2', f.view().match)).toEqual({
      bladeDelta: 3,
      costDelta: -1,
    });
    expect(visibleMemberModifiers(delta, 'obj_q2', f.view().match)).toBe(delta);
    const v = f.view(P2);
    expect(
      getLiveSongPresentation({
        ...v,
        objects: { ...v.objects, obj_q2: { ...v.objects.obj_q2, surface: 'BACK' } },
      })
    ).toBeNull();
    expect(f.ack(P1)).toBe(true);
    expect(visibleMemberModifiers(delta, 'obj_m2', f.view().match)).toBe(delta);
    expect(f.expire(w.deadlineAt)).toBe(true);
    expect(f.ack(P2, w.id)).toBe(false);
    expect(f.state().liveResolution.liveModifiers.filter((m) => m.kind === 'BLADE')).toHaveLength(
      1
    );
  });
  it('preserves each blade choice and gives only the next real grant a shorter encore', () => {
    const f = match('sunny', { other: 'sunny' });
    const a = f.untilWait()!;
    expect(a.liveSong).toEqual({
      result: { kind: 'sunny', blades: 2 },
      subjectCardIds: ['m2', 'q0', 'q1'],
    });
    expect(f.ack()).toBe(true);
    expect(f.state().activeEffect?.selectableCardIds).toContain('m0');
    f.send(confirm(P1, f.state().activeEffect!.id, 'm0'));
    const b = f.untilWait()!;
    expect(b.liveSong).toEqual({
      result: { kind: 'sunny', blades: 3 },
      subjectCardIds: ['m0', 'q0', 'q1', 'q2'],
      reprise: true,
    });
    expect(f.ack(P1, a.id)).toBe(false);
    expect(f.ack()).toBe(true);
    expect(f.state().liveResolution.liveModifiers.filter((m) => m.kind === 'BLADE')).toHaveLength(
      2
    );
    expect(settle(match('sunny', { miss: true }))).toEqual([]);
  });
  it.each([2, 3, 4, 5, 6])(
    'resolves %d distinct CDCS colours without a presentation wait',
    (count) => {
      const palette = [H.PINK, H.RED, H.YELLOW, H.GREEN, H.BLUE, H.PURPLE].slice(0, count);
      const f = match('spectrum', { palette: [...palette].reverse() });
      expect(settle(f)).toEqual([]);
      expect(
        f
          .state()
          .liveResolution.liveModifiers.some(
            (m) => m.kind === 'SCORE' && m.liveCardId === 'live0' && m.countDelta === 1
          )
      ).toBe(count >= 3);
    }
  );
  it('hands the exchange to the stacks without suppressing ordinary slot moves', () => {
    const f = match('polarity');
    f.untilWait();
    expect(f.ack()).toBe(true);
    const previousViewState = f.view();
    expect(f.untilWait()?.liveSong?.result.kind).toBe('attraction');
    const next = f.view();
    const anchors = (first: number, second: number) => ({
      zones: new Map(),
      cards: new Map(
        [first, second].map((left, i) => [
          'obj_m' + (i + 1),
          { top: 30, left, width: 80, height: 112 },
        ])
      ),
    });
    const moves = (nextViewState: typeof next) =>
      createBattleAnimationEventsFromViewDiff({
        previousViewState,
        nextViewState,
        previousAnchors: anchors(220, 362),
        nextAnchors: anchors(362, 220),
      }).filter((e) => e.kind === 'CARD_MOVE');
    expect(moves(next)).toHaveLength(0);
    expect(moves({ ...next, match: { ...next.match, entrance: undefined } })).toHaveLength(2);
  });
  it('keeps the two independent magnet triggers and does not suppress old modifier rows', () => {
    const f = match('polarity', { empty: true });
    const first = f.untilWait()!;
    expect(first.liveSong?.subjectCardIds).toEqual(['m0', 'm2']);
    const old = {
      costDelta: 2,
      heartDeltas: [
        { color: H.PINK, count: 2 },
        { color: H.GREEN, count: 1 },
      ],
    };
    expect(visibleMemberModifiers(old, 'obj_m0', f.view().match)).toEqual({
      ...old,
      heartDeltas: [
        { color: H.PINK, count: 1 },
        { color: H.GREEN, count: 1 },
      ],
    });
    expect(visibleMemberModifiers(old, 'obj_m1', f.view().match)).toBe(old);
    expect(f.ack()).toBe(true);
    const second = f.untilWait();
    expect(second?.liveSong).toMatchObject({
      subjectCardIds: ['m2'],
      result: { kind: 'attraction', from: Slot.RIGHT },
    });
    expect(f.state().players[0].memberSlots.slots.CENTER).toBe('m2');
    expect(settle(match('polarity', { miss: true }))).toEqual([
      { kind: 'attraction', from: Slot.LEFT },
    ]);
  });
  it('applies both train discounts without adding presentation waits at LIVE start', () => {
    for (const waiting of [true, false]) {
      for (const miss of [true, false]) {
        const f = match('train', { waiting, miss, mode: 'REMOTE' });
        expect(settle(f)).toEqual([]);
        expect(
          f
            .state()
            .liveResolution.liveModifiers.filter(
              (m) => m.kind === 'REQUIREMENT' && m.sourceCardId === 'live0'
            )
        ).toHaveLength(Number(!waiting) + Number(!miss));
      }
    }
  });
  it('focuses the opposing soloist but only displays a real gain', () => {
    const f = match('spotlight', { failed: true });
    expect(f.untilWait()?.liveSong).toEqual({
      result: { kind: 'spotlight', scored: false },
      subjectCardIds: ['opponent'],
    });
    expect(tracksOpponentCards(f.view())).toBe(true);
    expect(tracksOpponentCards(f.view(P2))).toBe(false);
    expect(getLiveSongPresentation(f.view(P2))?.focusSeat).toBe('SECOND');
    expect(f.state().liveResolution.playerScores.get(P2) ?? 0).toBe(0);
  });
  it.each([15, 16, 17])('keeps normal feedback and the real draw for %d cheers', (total) => {
    const f = match('shutter', { total });
    expect(settle(f)).toEqual([]);
    expect(f.state().liveResolution.firstPlayerCheerCardIds.length).toBe(total);
    expect(f.state().players[0].hand.cardIds.length).toBe(total === 16 ? 2 : 1);
    expect(
      f
        .state()
        .liveResolution.liveModifiers.some((m) => m.kind === 'SCORE' && m.sourceCardId === 'live0')
    ).toBe(total >= 16);
  });
  it('maps exactly three distinct public cards and does not retain a concealed image', () => {
    const f = match('aquarium');
    expect(f.untilWait()?.liveSong?.subjectCardIds).toEqual(['deck32', 'deck31', 'deck33']);
    const a = f.view(P2);
    expect(
      projectPlayerViewState(f.state(), P2, { spectator: true }).match.entrance?.liveSong
    ).toBeUndefined();
    expect(hasAquarium(a, 'FIRST')).toBe(true);
    expect(hasAquarium(a, 'SECOND')).toBe(false);
    expect(getLiveSongPresentation(a)?.faces).toEqual(['TEST-32', 'TEST-31', 'TEST-33']);
    const hidden = (id: string) => ({
      ...a,
      objects: { ...a.objects, [id]: { ...a.objects[id], surface: 'BACK' as const } },
    });
    expect(getLiveSongPresentation(hidden('obj_deck32'))?.faces).toEqual([
      null,
      'TEST-31',
      'TEST-33',
    ]);
    expect(getLiveSongPresentation(hidden('obj_live0'))).toBeNull();
  });
  it('waits for both remote players, rejects stale ACKs and resumes ordered resolution only once', () => {
    const f = match('aquarium', { mode: 'REMOTE', other: 'aquarium' });
    const first = f.untilWait()!;
    expect(first.liveSong?.result.kind).toBe('aquarium');
    expect(first.liveSong?.reprise).toBeUndefined();
    expect(f.ack('outsider')).toBe(false);
    expect(f.ack(P1)).toBe(true);
    expect(f.view().match.entrance?.waitingSeats).toEqual(['SECOND']);
    expect(f.ack(P2)).toBe(true);
    const second = f.untilWait()!;
    expect(f.ack(P1, first.id)).toBe(false);
    expect(second.id).not.toEqual(first.id);
    expect(second.liveSong?.reprise).toBe(true);
    expect(f.expire(second.deadlineAt - 1)).toBe(false);
    expect(f.expire(second.deadlineAt)).toBe(true);
    expect(f.expire(second.deadlineAt + 1)).toBe(false);
    expect(f.untilWait()).toBeNull();
    expect(f.state().liveResolution.liveModifiers.filter((m) => m.kind === 'SCORE')).toHaveLength(
      2
    );
  });
  it.each(['spectrum', 'dawn', 'aquarium'] as const)(
    'keeps both score changes when CDCS resolves with %s',
    (other) => {
      const f = match('spectrum', { other });
      expect(settle(f)).toEqual(other === 'aquarium' ? [{ kind: 'aquarium' }] : []);
      expect(
        f
          .state()
          .liveResolution.liveModifiers.filter((m) => m.kind === 'SCORE')
          .map((m) => m.sourceCardId)
          .sort()
      ).toEqual(['live0', 'live1']);
    }
  );
  it('finishes an actual deck refresh before the +2 and skips the show without that refresh', () => {
    const f = match('dreamer');
    expect(f.untilWait()?.liveSong?.result).toEqual({ kind: 'dreamer' });
    expect(f.state().liveResolution.liveModifiers).toContainEqual(
      expect.objectContaining({ kind: 'SCORE', liveCardId: 'live0', countDelta: 2 })
    );
    expect(settle(match('dreamer', { miss: true }))).toEqual([]);
  });

  it('admits only the announced LIVE hits that reached the public waiting room', () => {
    const f = match('door', { mode: 'REMOTE' });
    expect(f.view(P2).activeEffect?.publicRevealGeneration).toBeDefined();
    expect(f.view(P2).match.entrance).toBeUndefined();
    expect(f.untilWait()?.liveSong).toMatchObject({
      result: { kind: 'door', points: 2 },
      subjectCardIds: ['deck1', 'deck2'],
    });
    const v = f.view(P2);
    expect(getLiveSongPresentation(v)?.faces).toEqual(['HIT-1', 'HIT-2']);
    expect(
      getLiveSongPresentation({
        ...v,
        objects: { ...v.objects, obj_deck1: { ...v.objects.obj_deck1, surface: 'BACK' } },
      })
    ).toBeNull();
    expect(
      projectPlayerViewState(f.state(), P2, { spectator: true }).match.entrance?.liveSong
    ).toBeUndefined();
    expect(f.ack()).toBe(true);
    expect(f.ack(P2)).toBe(true);
    expect(f.untilWait()).toBeNull();
    expect(settle(match('door', { miss: true }))).toEqual([]);
  });

  it('uses a separate public reveal and actual score for each door in one LIVE', () => {
    const f = match('door', { other: 'door', total: 5 });
    const first = f.untilWait()!;
    expect(first.liveSong?.result).toEqual({ kind: 'door', points: 3 });
    expect(first.liveSong?.reprise).toBeUndefined();
    expect(f.ack()).toBe(true);
    const second = f.untilWait()!;
    expect(second.liveSong?.result).toEqual({ kind: 'door', points: 2 });
    expect(second.liveSong?.reprise).toBe(true);
    const previous = first.liveSong!.subjectCardIds;
    expect(second.liveSong?.subjectCardIds.some((id) => previous.includes(id))).toBe(false);
    expect(f.ack()).toBe(true);
    expect(f.untilWait()).toBeNull();
  });

  it('anchors three different members and shortens only the second earned aurora', () => {
    const f = match('aurora', { other: 'aurora', mode: 'REMOTE' });
    const first = f.untilWait()!;
    expect(first.liveSong?.subjectCardIds).toEqual(['m0', 'm1', 'm2']);
    expect(first.liveSong?.reprise).toBeUndefined();
    expect(f.ack(P2)).toBe(true);
    expect(f.ack()).toBe(true);
    const second = f.untilWait()!;
    expect(second.liveSong?.reprise).toBe(true);
    expect(f.ack(P1, first.id)).toBe(false);
    expect(f.expire(second.deadlineAt)).toBe(true);
    expect(f.untilWait()).toBeNull();
    expect(f.state().liveResolution.liveModifiers.filter((m) => m.kind === 'SCORE')).toHaveLength(
      2
    );
    expect(settle(match('aurora', { miss: true }))).toEqual([]);
    expect(settle(match('aurora', { empty: true }))).toEqual([]);
  });

  it.each([0, 1, 2, 5])('accounts for %i actually lost hearts, with at most one award', (total) => {
    const f = match('glass', { total });
    expect(settle(f)).toEqual(total ? [{ kind: 'glass', lost: total, scored: total >= 2 }] : []);
    expect(f.state().liveResolution.liveModifiers.filter((m) => m.kind === 'SCORE')).toHaveLength(
      total >= 2 ? 1 : 0
    );
  });

  it('does not shatter the same remaining hearts twice', () => {
    const f = match('glass', { other: 'glass', total: 3 });
    expect(settle(f)).toEqual([{ kind: 'glass', lost: 3, scored: true }]);
  });

  it('never creates an additional cheer presentation for a declined ticket', () => {
    const f = match('ticket');
    f.send(step(P1, Phase.PERFORMANCE_LIVE_START_EFFECTS));
    const v = f.view(P2);
    f.send(confirm(P1, f.state().activeEffect!.id, undefined, undefined, undefined, undefined, []));
    expect(f.state().entranceRuntime?.pending).toBeFalsy();
    expect(f.view(P2).table.zones.SHARED_RESOLUTION_ZONE.objectIds).toEqual(
      v.table.zones.SHARED_RESOLUTION_ZONE.objectIds
    );
    expect(miraiTicket(miraiSelection(v), f.view(P2), 'FIRST', [])).toBeUndefined();
  });

  it.each([4, 9, 10, 17, 20, 25])(
    'ties the ticket only to the real extra flips for %i cost',
    (total) => {
      const f = match('ticket', { total, mode: 'REMOTE' });
      f.send(step(P1, Phase.PERFORMANCE_LIVE_START_EFFECTS));
      const choice = f.state().activeEffect!;
      expect(miraiSelection(f.view())).toBeNull();
      expect(choice.stepId).toBe('S_BP6_021_SELECT_REVEALED_CHEER_TO_WAITING_ROOM');
      f.send(confirm(P1, choice.id, undefined, undefined, undefined, undefined, ['deck2']));
      expect(f.view(P2).activeEffect?.publicCardSelectionAutoAdvanceAt).toBeDefined();
      const previous = [f.view(P1), f.view(P2)];
      f.showSelection();
      expect(f.state().entranceRuntime?.pending).toBeFalsy();
      for (const [i, seat] of [P1, P2].entries()) {
        const v = f.view(seat),
          before = previous[i];
        const added = (v.table.zones.SHARED_RESOLUTION_ZONE.objectIds ?? [])
          .filter((key) => !before.table.zones.SHARED_RESOLUTION_ZONE.objectIds?.includes(key))
          .map((objectId) => ({ objectId }));
        expect(added).toHaveLength(Math.min(4, Math.floor(total / 5)));
        expect(miraiTicket(miraiSelection(before), v, 'FIRST', added)).toEqual(
          added.length ? { id: 'obj_deck2', code: 'CHOSEN', index: 1 } : undefined
        );
        expect(miraiTicket(miraiSelection(before), v, 'SECOND', added)).toBeUndefined();
        expect(miraiTicket(miraiSelection(v), v, 'FIRST', added)).toBeUndefined();
        expect(
          miraiTicket(
            miraiSelection(before),
            {
              ...v,
              objects: { ...v.objects, obj_deck2: { ...v.objects.obj_deck2, surface: 'BACK' } },
            },
            'FIRST',
            added
          )
        ).toBeUndefined();
      }
    }
  );

  it.each(['aquarium', 'spotlight'] as const)(
    'does not create a %s window for a miss or tie',
    (song) => {
      expect(settle(match(song, { miss: true }))).toEqual([]);
    }
  );
});
