import { getCardEntranceProfile } from '../../client/src/lib/cardEntranceProfiles';
import {
  addCardToStatefulZone,
  getActiveEnergyIds,
  placeCardInSlot,
} from '../../src/domain/entities/zone';
import { getPb2CardDefinition as december5 } from '../fixtures/s-pb2-dec05';
import { getPb2CardDefinition as december12 } from '../fixtures/s-pb2-dec12';
import {
  getDecember02LiveData,
  getDecember02MemberData,
} from '../helpers/december-02-draft-effects';
import { getNovember27MemberData } from '../helpers/november-27-draft-effects';
import { getRenRelay } from '../../client/src/lib/renRelay';
import { createCardInstance } from '../../src/domain/entities/card';
import { registerCards, updatePlayer, type GameState } from '../../src/domain/entities/game';
import {
  createPlayMemberToSlotCommand,
  GameCommandType,
} from '../../src/application/game-commands';
import { SlotPosition, FaceState, OrientationState } from '../../src/shared/types/enums';
import { ENTRANCE_WAIT_LIMIT_MS } from '../../src/shared/card-entrance';
import { describe, expect, it, vi } from 'vitest';
import type { DeckConfig } from '../../src/application/game-service';
import {
  createHeartIcon,
  createHeartRequirement,
  type EnergyCardData,
  type LiveCardData,
  type MemberCardData,
} from '../../src/domain/entities/card';
import type { MatchOriginKind } from '../../src/online/replay-types';
import {
  OnlineMatchService,
  type OnlineMatchState,
} from '../../src/server/services/online-match-service';
import { CardType, GamePhase, HeartColor, SubPhase } from '../../src/shared/types/enums';

const FIRST_USER_ID = 'ranked-stall-first-user';
const SECOND_USER_ID = 'ranked-stall-second-user';
const TEST_POINT_VALIDATION = {
  pointTableVersion: 'ranked-stall-test',
  pointTotal: 0,
  pointLimit: 9,
} as const;

function createMember(cardCode: string, overrides: Partial<MemberCardData> = {}): MemberCardData {
  return {
    cardCode,
    name: cardCode,
    cardType: CardType.MEMBER,
    cost: 1,
    blade: 1,
    hearts: [createHeartIcon(HeartColor.PINK, 1)],
    ...overrides,
  };
}

function createLive(cardCode: string): LiveCardData {
  return {
    cardCode,
    name: cardCode,
    cardType: CardType.LIVE,
    score: 1,
    requirements: createHeartRequirement({ [HeartColor.PINK]: 1 }),
  };
}

function createEnergy(cardCode: string): EnergyCardData {
  return {
    cardCode,
    name: cardCode,
    cardType: CardType.ENERGY,
  };
}

function createDeck(prefix: string): DeckConfig {
  return {
    mainDeck: [
      ...Array.from({ length: 48 }, (_, index) => createMember(`${prefix}-member-${index}`)),
      ...Array.from({ length: 12 }, (_, index) => createLive(`${prefix}-live-${index}`)),
    ],
    energyDeck: Array.from({ length: 12 }, (_, index) => createEnergy(`${prefix}-energy-${index}`)),
  };
}

async function createMatch(
  service: OnlineMatchService,
  originKind: MatchOriginKind = 'RANKED',
  battleTimeouts?: {
    readonly playerActionTimeoutSeconds: number;
    readonly reconnectGracePeriodSeconds: number;
    readonly doubleDisconnectNoContestWindowSeconds: number;
  }
): Promise<OnlineMatchState> {
  return service.createMatch({
    roomCode: `stall-${originKind}`,
    matchMode: originKind === 'SOLITAIRE' ? 'SOLITAIRE' : 'ONLINE',
    automationGameMode: originKind === 'SOLITAIRE' ? 'SOLITAIRE' : 'DEBUG',
    originKind,
    originLabel: originKind === 'RANKED' ? '赛季排位' : '普通联机房间',
    battleTimeouts,
    first: {
      userId: FIRST_USER_ID,
      displayName: '先攻玩家',
      deck: createDeck('first'),
      pointValidation: TEST_POINT_VALIDATION,
    },
    second: {
      userId: SECOND_USER_ID,
      displayName: '后攻玩家',
      deck: createDeck('second'),
      pointValidation: TEST_POINT_VALIDATION,
    },
  });
}

function forceMainPhase(match: OnlineMatchState, actingSeat: 'FIRST' | 'SECOND' = 'FIRST'): void {
  const state = match.session.state;
  if (!state) throw new Error('missing game state');
  const mutable = state as unknown as {
    currentPhase: GamePhase;
    currentSubPhase: SubPhase;
    activePlayerIndex: number;
    waitingForInput: boolean;
    waitingPlayerId: string | null;
    pendingAbilities: unknown[];
    pendingChoice: null;
    activeEffect: null;
    pendingCostPayment: null;
    pendingSpecialMemberPlay: null;
    inspectionContext: null;
    manualOperationMode: 'RULES' | 'FREE';
  };
  mutable.currentPhase = GamePhase.MAIN_PHASE;
  mutable.currentSubPhase = SubPhase.NONE;
  mutable.activePlayerIndex = actingSeat === 'FIRST' ? 0 : 1;
  mutable.waitingForInput = false;
  mutable.waitingPlayerId = null;
  mutable.pendingAbilities = [];
  mutable.pendingChoice = null;
  mutable.activeEffect = null;
  mutable.pendingCostPayment = null;
  mutable.pendingSpecialMemberPlay = null;
  mutable.inspectionContext = null;
  mutable.manualOperationMode = 'RULES';
}

async function readFullSnapshot(
  service: OnlineMatchService,
  match: OnlineMatchState,
  userId = FIRST_USER_ID
) {
  const snapshot = await service.getMatchSnapshot(match.matchId, userId);
  if (!snapshot || !('playerViewState' in snapshot)) {
    throw new Error('missing full snapshot');
  }
  return snapshot;
}

async function prepareEntrance(
  service: OnlineMatchService,
  print: 'PP' | 'R' = 'PP',
  replacement: MemberCardData = { ...createMember('filler'), groupNames: ['Liella!'] }
) {
  const match = await createMatch(service);
  forceMainPhase(match);
  const playerId = match.participants.FIRST.playerId;
  const ren = createCardInstance(
    createMember('PL!SP-pb2-005-' + print, { cost: 20, groupNames: ['Liella!'] }),
    playerId,
    'ren'
  );
  const relay = createCardInstance(replacement, playerId, 'relay');
  let state = registerCards(match.session.state!, [ren, relay]);
  state = updatePlayer(state, playerId, (p) => ({
    ...p,
    hand: { ...p.hand, cardIds: ['ren'] },
    memberSlots: {
      ...p.memberSlots,
      slots: { ...p.memberSlots.slots, [SlotPosition.CENTER]: 'relay' },
      cardStates: new Map([
        ['relay', { face: FaceState.FACE_UP, orientation: OrientationState.ACTIVE }],
      ]),
    },
  }));
  (match.session as unknown as { authorityState: GameState }).authorityState = {
    ...state,
    manualOperationMode: 'FREE',
  };
  const play = await service.executeCommand(
    match.matchId,
    FIRST_USER_ID,
    createPlayMemberToSlotCommand('ignored', 'ren', SlotPosition.CENTER, {
      relayMode: 'SINGLE',
      relayReplacementSlots: [SlotPosition.CENTER],
    })
  );
  expect(play?.success).toBe(true);
  return match;
}

describe('Aqours S-PB2 paid entrances', () => {
  const chika = getNovember27MemberData('PL!S-pb2-019-N');
  it.each([
    { id: 'dia-pb2', print: getDecember02MemberData('PL!S-pb2-013-P+'), release: 'ack' },
    { id: 'dia-pb2', print: getDecember02MemberData('PL!S-pb2-013-R'), release: 'ack' },
    { id: 'ruby-pb2', print: december5('PL!S-pb2-018-P+'), release: 'ack' },
    { id: 'ruby-pb2', print: december5('PL!S-pb2-018-R'), release: 'ack' },
    { id: 'chika-pb2', print: chika, release: 'ack' },
    { id: 'chika-pb2', print: chika, release: 'timeout' },
    { id: 'chika-pb2', print: chika, release: 'solitaire' },
    { id: 'kanan-pb2', print: getDecember02MemberData('PL!S-pb2-030-N'), release: 'ack' },
    { id: 'yoshiko-pb2', print: december12('PL!S-pb2-033-N'), release: 'ack' },
  ] as const)(
    '$print.cardCode shows the paid print and resumes its effect once ($release)',
    async ({ id, print, release }) => {
      let now = 10_000;
      const service = new OnlineMatchService({ now: () => now, recorder: null });
      const single = release === 'solitaire';
      const match = await createMatch(service, single ? 'SOLITAIRE' : 'RANKED');
      forceMainPhase(match);
      const { session, matchId } = match;
      const owner = match.participants.FIRST.playerId;
      const source = createCardInstance(print, owner, 'source');
      const dia = id === 'dia-pb2';
      // Five AZALEA greens give Dia her discount. Her own five unlock the LIVE on entry.
      const ally = createCardInstance(
        createMember('support', {
          unitName: 'AZALEA',
          groupNames: ['Aqours'],
          hearts: [createHeartIcon(HeartColor.GREEN, 5)],
        }),
        owner,
        'support'
      );
      const target = createCardInstance(
        dia
          ? getDecember02LiveData('PL!S-pb2-041')
          : {
              ...createLive('recovery'),
              unitName: 'CYaRon!',
            },
        owner,
        'recovery'
      );
      const cost = dia ? 17 : print.cost;
      const energy = Array.from({ length: cost }, (_, i) =>
        createCardInstance(createEnergy('energy'), owner, 'paid-' + i)
      );
      const state = registerCards(session.state!, [source, ally, target, ...energy]);
      const fund = (amount: number) => {
        const authorityState = updatePlayer(state, owner, (p) => ({
          ...p,
          hand: { ...p.hand, cardIds: ['source'] },
          waitingRoom: { ...p.waitingRoom, cardIds: ['recovery'] },
          memberSlots: dia
            ? placeCardInSlot(p.memberSlots, SlotPosition.LEFT, 'support', {
                face: FaceState.FACE_UP,
                orientation: OrientationState.ACTIVE,
              })
            : p.memberSlots,
          energyZone: energy.slice(0, amount).reduce<typeof p.energyZone>(
            (zone, card) =>
              addCardToStatefulZone(zone, card.instanceId, {
                face: FaceState.FACE_UP,
                orientation: OrientationState.ACTIVE,
              }),
            { ...p.energyZone, cardIds: [], cardStates: new Map() }
          ),
        }));
        session.restoreRuntimeState({ authorityState, currentPublicSeq: 0 });
      };
      const play = () =>
        service.executeCommand(
          matchId,
          FIRST_USER_ID,
          createPlayMemberToSlotCommand(owner, 'source', SlotPosition.CENTER)
        );
      const handSize = () => session.state!.players[1].hand.cardIds.length;
      const before = handSize();
      fund(cost - 1);
      expect((await play())?.success).toBe(false);
      const hidden = (await readFullSnapshot(service, match, SECOND_USER_ID)).playerViewState;
      expect(hidden.match.entrance).toBeUndefined();
      expect(hidden.objects.obj_source?.frontInfo).toBeUndefined();
      fund(cost);
      const played = await play();
      expect(played?.success, played?.error).toBe(true);
      expect(getActiveEnergyIds(session.state!.players[0].energyZone)).toEqual([]);
      expect(session.state!.players[0].memberSlots.slots.CENTER).toBe('source');
      const pending = session.state!.entranceRuntime!.pending!;
      expect(pending.deadlineAt).toBe(now + ENTRANCE_WAIT_LIMIT_MS);
      for (const user of [FIRST_USER_ID, SECOND_USER_ID]) {
        const view = (await readFullSnapshot(service, match, user)).playerViewState;
        expect(view.match.entrance).toMatchObject({ id: pending.id, objectIds: ['obj_source'] });
        const front = view.objects.obj_source?.frontInfo;
        expect(front?.cardCode).toBe(print.cardCode);
        expect(getCardEntranceProfile(print.cardCode)?.id).toBe(id);
        expect(front?.modifierDelta?.heartDeltas ?? []).toEqual([]);
        expect(view.activeEffect).toBeFalsy();
      }
      const ack = (user: string) =>
        service.executeCommand(matchId, user, {
          type: GameCommandType.ACK_CARD_ENTRANCE,
          playerId: owner,
          entranceId: pending.id,
          timestamp: now,
        });
      expect(session.state!.entranceRuntime!.singleViewer).toBe(single);
      expect((await ack(FIRST_USER_ID))?.success).toBe(true);
      if (!single) {
        expect(session.state!.activeEffect).toBeNull();
        expect(handSize()).toBe(before);
        expect(session.state!.entranceRuntime!.pending?.waitingPlayerIds).toEqual([
          match.participants.SECOND.playerId,
        ]);
        if (release === 'ack') expect((await ack(SECOND_USER_ID))?.success).toBe(true);
        else now = pending.deadlineAt;
      }
      const end = (await readFullSnapshot(service, match)).playerViewState;
      expect(end.match.entrance).toBeUndefined();
      if (dia || id === 'ruby-pb2') {
        expect(session.state!.activeEffect).toMatchObject({
          awaitingPlayerId: owner,
          selectableCardIds: ['recovery'],
        });
      } else expect(session.state!.activeEffect).toBeNull();
      const draws = id === 'chika-pb2';
      expect(end.objects.obj_source?.frontInfo?.modifierDelta?.heartDeltas ?? []).toEqual(
        draws ? [{ color: HeartColor.RED, count: 3 }] : []
      );
      await ack(single ? FIRST_USER_ID : SECOND_USER_ID);
      expect(handSize()).toBe(before + (draws ? 2 : 0));
    }
  );
});

describe('online entrance synchronization', () => {
  it('uses authenticated seats, snapshot revisions and resumes the ranked clock only after both acknowledgments', async () => {
    let now = 10000;
    const service = new OnlineMatchService({ now: () => now, recorder: null });
    const match = await prepareEntrance(service);
    const first = await readFullSnapshot(service, match, FIRST_USER_ID);
    const second = await readFullSnapshot(service, match, SECOND_USER_ID);
    expect(first.playerViewState.match.entrance).toEqual(second.playerViewState.match.entrance);
    expect(first.playerViewState.match.rankedStall).toBeUndefined();
    const entranceId = first.playerViewState.match.entrance!.id;
    const ack = {
      type: GameCommandType.ACK_CARD_ENTRANCE as const,
      playerId: match.participants.SECOND.playerId,
      entranceId,
      timestamp: now,
    };
    const previousRevision = match.remoteRevision;
    expect((await service.executeCommand(match.matchId, FIRST_USER_ID, ack))?.success).toBe(true);
    expect(match.remoteRevision).toBeGreaterThan(previousRevision);
    expect(match.session.state!.entranceRuntime!.pending!.waitingPlayerIds).toEqual([
      match.participants.SECOND.playerId,
    ]);
    expect(await service.executeCommand(match.matchId, 'outsider', ack)).toBeNull();
    expect(service.getRankedStallTimeoutCandidate(match.matchId, now + 1000000)).toBeNull();
    now += 3000;
    expect((await service.executeCommand(match.matchId, SECOND_USER_ID, ack))?.success).toBe(true);
    const after = await readFullSnapshot(service, match);
    expect(after.playerViewState.match.entrance).toBeUndefined();
    expect(after.playerViewState.match.rankedStall?.startedAt).toBe(now);
    expect(match.session.state!.players[0].memberSlots.memberBelow.CENTER).toEqual(['relay']);
  });
  it.each([
    ['PP', 'PL!SP-bp1-009-P', 'Liella!', true],
    ['R', 'PL!SP-bp5-020-N', 'Liella!', true],
    ['R', 'PL!SP-bp1-013-N', 'Liella!', false],
    ['PP', 'PL!N-bp1-018-N', '虹ヶ咲学園スクールアイドル同好会', null],
  ] as const)(
    'Ren %s relaying %s only receives a public return after both ACKs',
    async (print, code, group, grant) => {
      const service = new OnlineMatchService({ now: () => 10000, recorder: null });
      const match = await prepareEntrance(service, print, {
        ...createMember(code),
        groupNames: [group],
        cost: code.includes('bp5-020') ? 4 : 9,
      });
      const snapshots = () =>
        Promise.all(
          [FIRST_USER_ID, SECOND_USER_ID].map((id) => readFullSnapshot(service, match, id))
        );
      const before = await snapshots();
      const ack = {
        type: GameCommandType.ACK_CARD_ENTRANCE as const,
        playerId: 'ignored',
        entranceId: before[0].playerViewState.match.entrance!.id,
        timestamp: 10000,
      };
      expect((await service.executeCommand(match.matchId, SECOND_USER_ID, ack))?.success).toBe(
        true
      );
      const waiting = await snapshots();
      expect((await service.executeCommand(match.matchId, FIRST_USER_ID, ack))?.success).toBe(true);
      const after = await snapshots();
      for (const i of [0, 1]) {
        const prior = before[i].playerViewState;
        const next = after[i].playerViewState;
        const host = 'obj_ren';
        expect(getRenRelay(prior, waiting[i].playerViewState, host)).toBeNull();
        expect(getRenRelay(prior, after[1 - i].playerViewState, host)).toBeNull();
        expect(getRenRelay(next, next, host)).toBeNull();
        expect(next.match.entrance).toBeUndefined();
        const cue = getRenRelay(prior, next, host);
        if (grant === null) {
          expect(cue).toBeNull();
          continue;
        }
        expect(cue).toMatchObject({
          id: 'obj_relay',
          host,
          slot: SlotPosition.CENTER,
          grant,
          pp: print === 'PP',
          side: i === 0 ? 'self' : 'opponent',
        });
        expect(
          getRenRelay(prior, { ...next, match: { ...next.match, seq: prior.match.seq } }, host)
        ).toBeNull();
        expect(
          getRenRelay(prior, { ...next, match: { ...next.match, matchId: 'other' } }, host)
        ).toBeNull();
        expect(
          getRenRelay(
            prior,
            {
              ...next,
              objects: {
                ...next.objects,
                obj_relay: { ...next.objects.obj_relay, frontInfo: undefined },
              },
            },
            host
          )
        ).toBeNull();
        if (grant) {
          const ability = next.objects[host].activatedAbilityUiConfigs![0];
          // UI must not decode an instance ID or treat an old ability as a new grant.
          const configs = [{ ...ability, abilityInstanceId: 'opaque' }];
          const withAbility = (v: typeof prior) => ({
            ...v,
            objects: {
              ...v.objects,
              [host]: { ...v.objects[host], activatedAbilityUiConfigs: configs },
            },
          });
          expect(getRenRelay(prior, withAbility(next), host)?.grant).toBe(true);
          expect(getRenRelay(withAbility(prior), withAbility(next), host)?.grant).toBe(false);
        }
      }
    }
  );
  it('snapshot polling recovers an expired barrier without a browser completion command', async () => {
    let now = 10000;
    const service = new OnlineMatchService({ now: () => now, recorder: null });
    const match = await prepareEntrance(service);
    const revision = match.remoteRevision;
    now += ENTRANCE_WAIT_LIMIT_MS;
    const snapshot = await service.getMatchSnapshot(match.matchId, SECOND_USER_ID, {
      sinceSeq: revision,
    });
    expect(snapshot).toHaveProperty('playerViewState');
    expect(match.remoteRevision).toBeGreaterThan(revision);
    expect(match.session.state!.entranceRuntime!.pending).toBeNull();
    expect(match.session.state!.players[0].memberSlots.memberBelow.CENTER).toEqual(['relay']);
  });
  it('maintenance recovers even when neither participant polls', async () => {
    let now = 10000;
    const service = new OnlineMatchService({ now: () => now, recorder: null });
    const match = await prepareEntrance(service);
    now += ENTRANCE_WAIT_LIMIT_MS;
    await service.cleanupExpiredMatches(new Set([match.matchId]), now);
    expect(match.session.state!.entranceRuntime!.pending).toBeNull();
    expect(match.session.state!.players[0].memberSlots.memberBelow.CENTER).toEqual(['relay']);
  });
  it('server timer resumes without snapshots or maintenance', async () => {
    vi.useFakeTimers();
    try {
      let now = 10000;
      const service = new OnlineMatchService({ now: () => now, recorder: null });
      const match = await prepareEntrance(service);
      now += ENTRANCE_WAIT_LIMIT_MS;
      await vi.advanceTimersByTimeAsync(ENTRANCE_WAIT_LIMIT_MS);
      expect(match.session.state!.entranceRuntime!.pending).toBeNull();
      expect(match.session.state!.players[0].memberSlots.memberBelow.CENTER).toEqual(['relay']);
    } finally {
      vi.useRealTimers();
    }
  });
});
