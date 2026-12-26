import { publicBattleLogViews } from '../helpers/public-battle-log-views';
import { describe, it, expect } from 'vitest';
import { createGameSession } from '../../src/application/game-session';
import {
  GameCommandType,
  createAutoAdvancePublicRevealCommand,
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createSelectSuccessLiveCommand,
} from '../../src/application/game-commands';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { getEnterSuccessZoneEventsFromLog } from '../../src/application/card-effects/runtime/success-zone-entry-triggers';
import {
  createGameState,
  emitGameEvent,
  registerCards,
  updatePlayer,
  type GameState,
} from '../../src/domain/entities/game';
import {
  createCardInstance,
  createHeartRequirement,
  type MemberCardData,
  type LiveCardData,
} from '../../src/domain/entities/card';
import {
  addCardToStatefulZone,
  addEnergyBelowMember,
  addMemberBelowMember,
  placeCardInSlot,
  removeCardFromSlot,
} from '../../src/domain/entities/zone';
import {
  CardType,
  GameMode,
  GamePhase,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  TurnType,
  ZoneType,
} from '../../src/shared/types/enums';
import { createEnterStageEvent } from '../../src/domain/events/game-events';
import {
  buildPublicRevealDisplayEntries,
  isPublicRevealAutoAdvanceView,
} from '../../client/src/lib/publicRevealAutoAdvance';
import { createPublicObjectId } from '../../src/online/projector';
import { describeBattleLogDeclaration } from '../../src/online/battle-log-declaration';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';
import { getSetsushizuCannon } from '../../client/src/lib/setsushizuCannon';
import { OnlineMatchService } from '../../src/server/services/online-match-service';
import {
  serializeReplayPayload,
  rehydrateAuthorityGameState,
} from '../../src/server/services/replay-payload-serialization';
import { GAME_STATE_SCHEMA_VERSION } from '../../src/server/services/replay-constants';
import type { DeckConfig } from '../../src/application/game-service';
import { member, live } from '../helpers/card-effect-zone-fixture';
import data from '../fixtures/n-pr-045-setsuna.json';

const { LEFT, CENTER, RIGHT } = SlotPosition;
const P = 'p1',
  O = 'p2';
const SETSUNA = 'setsuna';
const SHIZUKU = 'shizuku';
function setup(
  opt: {
    entrance?: 'LOCAL' | 'REMOTE';
    count?: number;
    shizuku?: number;
    extraLive?: boolean;
    crossroads?: boolean;
    prohibited?: boolean;
    empty?: boolean;
    twoSources?: boolean;
    solitaire?: boolean;
    code?: string;
  } = {},
  serverSession?: ReturnType<typeof createGameSession>
) {
  // Isolate this position from the opening hands and three starting energy dealt by the service.
  const previous = serverSession?.state;
  const [playerId, opponentId] = previous?.players.map((p) => p.id) ?? [P, O];
  const initial = createGameState(previous?.gameId ?? 'cannon', playerId, 'A', opponentId, 'B');
  const live = (id: string, code = 'TEST-' + id) =>
    createCardInstance(
      {
        cardType: CardType.LIVE,
        cardCode: code,
        name: id,
        groupNames: ["μ's"],
        score: 2,
        requirements: createHeartRequirement({}),
      } as LiveCardData,
      playerId,
      id
    );
  const member = (id: string, name = id, owner = playerId) =>
    createCardInstance(
      {
        cardType: CardType.MEMBER,
        cardCode: 'TEST-' + id,
        name,
        nameCn: name,
        cost: 4,
        hearts: [],
        blade: 1,
      } as MemberCardData,
      owner,
      id
    );
  const energy = (id: string, code: string, owner = playerId) =>
    createCardInstance(
      {
        cardType: CardType.ENERGY,
        cardCode: code,
        name: code,
      },
      owner,
      id
    );
  const setsuna = (id: string) =>
    createCardInstance(
      {
        ...data,
        cardType: CardType.MEMBER,
        cardCode: opt.code ?? data.cardCode,
        name: data.nameCn,
      } as MemberCardData,
      playerId,
      id
    );
  const existing = Array.from({ length: opt.count ?? 2 }, (_, i) => live('past' + i));
  const lives = [
    live('live', opt.prohibited ? 'PL!S-bp2-024-L' : opt.crossroads ? 'PL!-bp6-024-L' : undefined),
    ...(opt.extraLive ? [live('other')] : []),
  ];
  const n = opt.shizuku ?? 1;
  let game = registerCards(initial, [
    setsuna(SETSUNA),
    setsuna('second'),
    member(SHIZUKU, '樱坂雫'),
    member('combo', '桜坂しずく＆中須かすみ'),
    member('below'),
    member('host-below'),
    member('deck'),
    member('hand'),
    member('opp', 'opp', opponentId),
    ...existing,
    ...lives,
    live('muse'),
    energy('hidden-e1', 'ZZ-E'),
    energy('hidden-e2', 'AA-E'),
    energy('field', 'CC-E'),
    energy('under', 'DD-E'),
    energy('under-host', 'EE-E'),
    energy('hidden-hand-energy', 'BB-E'),
    energy('unplaced', 'UNPLACED'),
    energy('theirs', 'THEIRS', opponentId),
    member('field-as-energy'),
    energy('hidden-main-energy', 'MM-E'),
  ]);
  game = updatePlayer(game, playerId, (p) => {
    let slots = placeCardInSlot(p.memberSlots, CENTER, SETSUNA);
    slots = addMemberBelowMember(slots, CENTER, 'host-below');
    if (n) {
      slots = placeCardInSlot(slots, LEFT, SHIZUKU);
      slots = addMemberBelowMember(slots, LEFT, 'below');
      if (!opt.empty) slots = addEnergyBelowMember(slots, LEFT, 'under');
    }
    if (n === 2) slots = placeCardInSlot(slots, RIGHT, 'combo');
    if (opt.twoSources) slots = placeCardInSlot(slots, RIGHT, 'second');
    if (!opt.empty) slots = addEnergyBelowMember(slots, CENTER, 'under-host');
    return {
      ...p,
      memberSlots: slots,
      energyDeck: { ...p.energyDeck, cardIds: opt.empty ? [] : ['hidden-e1', 'hidden-e2'] },
      energyZone: opt.empty
        ? p.energyZone
        : addCardToStatefulZone(addCardToStatefulZone(p.energyZone, 'field'), 'field-as-energy'),
      hand: { ...p.hand, cardIds: opt.empty ? ['hand'] : ['hand', 'hidden-hand-energy'] },
      mainDeck: { ...p.mainDeck, cardIds: opt.empty ? ['deck'] : ['deck', 'hidden-main-energy'] },
      waitingRoom: { ...p.waitingRoom, cardIds: opt.crossroads ? ['muse'] : [] },
      successZone: { ...p.successZone, cardIds: existing.map((c) => c.instanceId) },
      liveZone: lives.reduce((z, c) => addCardToStatefulZone(z, c.instanceId), p.liveZone),
    };
  });
  game = updatePlayer(game, opponentId, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: ['opp'] },
    energyDeck: { ...p.energyDeck, cardIds: ['theirs'] },
  }));
  game = {
    ...game,
    currentPhase: GamePhase.LIVE_RESULT_PHASE,
    currentSubPhase: SubPhase.RESULT_SETTLEMENT,
    currentTurnType: TurnType.LIVE_PHASE,
    activePlayerIndex: 0,
    waitingPlayerId: null,
    liveResolution: {
      ...game.liveResolution,
      liveResults: new Map(lives.map((c) => [c.instanceId, true])),
      liveWinnerIds: opt.solitaire ? [opponentId, playerId] : [playerId],
      playerScores: new Map([
        [playerId, 2],
        [opponentId, 0],
      ]),
    },
  };
  let now = 1000;
  const session =
    serverSession ??
    createGameSession({
      now: () => now,
      cardEntrance: opt.entrance,
      gameMode: opt.solitaire ? GameMode.SOLITAIRE : GameMode.DEBUG,
    });
  function restore(state: GameState) {
    session.restoreRuntimeState({ authorityState: state, currentPublicSeq: 0 });
  }
  if (previous?.entranceRuntime) {
    game = { ...game, isStarted: true, entranceRuntime: previous.entranceRuntime };
  } else if (opt.entrance) {
    const runtime = session.createGame('cannon', playerId, 'A', opponentId, 'B').entranceRuntime;
    game = { ...game, entranceRuntime: runtime };
  }
  restore(game);
  const state = () => session.state!;
  const player = () => state().players[0];
  const effect = () => state().activeEffect!;
  const enter = () => session.executeCommand(createSelectSuccessLiveCommand(playerId, 'live'));
  const choose = (card: string | null, seat = playerId) =>
    session.executeCommand(createConfirmEffectStepCommand(seat, effect().id, card));
  const declare = () =>
    session.executeCommand(
      createConfirmEffectStepCommand(
        playerId,
        effect().id,
        undefined,
        undefined,
        undefined,
        'DECLARE'
      )
    );
  const advance = (early = false, seat = opponentId) => {
    const e = effect();
    const at = e.publicRevealAutoAdvanceAt!;
    now = early ? at - 1 : at;
    return session.executeCommand(
      createAutoAdvancePublicRevealCommand(seat, e.id, at, e.publicRevealGeneration!)
    );
  };
  const finish = (seat = playerId) =>
    session.executeCommand(createConfirmStepCommand(seat, SubPhase.RESULT_SETTLEMENT));
  const entries = () => getEnterSuccessZoneEventsFromLog(state());
  const log = () => session.getPublicEventsSince(0);
  return {
    session,
    state,
    player,
    effect,
    enter,
    choose,
    declare,
    tick(ms: number) {
      now += ms;
    },
    ack(playerId: string, entranceId = state().entranceRuntime!.pending!.id) {
      return session.executeCommand({
        type: GameCommandType.ACK_CARD_ENTRANCE,
        playerId,
        entranceId,
        timestamp: now,
      });
    },
    advance,
    finish,
    entries,
    log,
    restore,
  };
}

describe('PL!N-PR-045 cost 4 优木雪菜', () => {
  it.each(['ONLINE', 'SOLITAIRE'] as const)(
    'uses authenticated %s viewers for the shot and the original reveal',
    async (mode) => {
      let now = 1000;
      const service = new OnlineMatchService({ recorder: null, now: () => now });
      const deck: DeckConfig = {
        mainDeck: [
          ...Array.from({ length: 48 }, (_, i) => member('m' + i).data as MemberCardData),
          ...Array.from({ length: 12 }, (_, i) => live('l' + i).data as LiveCardData),
        ],
        energyDeck: Array.from({ length: 12 }, (_, i) => ({
          cardType: CardType.ENERGY,
          cardCode: 'e' + i,
          name: '能量',
        })),
      };
      const pointValidation = { pointTableVersion: 'test', pointTotal: 0, pointLimit: 9 };
      const match = await service.createMatch({
        roomCode: 'cannon',
        matchMode: mode,
        automationGameMode: mode === 'ONLINE' ? 'DEBUG' : 'SOLITAIRE',
        originKind: mode === 'ONLINE' ? 'ONLINE_ROOM' : 'SOLITAIRE',
        first: { userId: 'first', displayName: '先攻', deck, pointValidation },
        second: { userId: 'second', displayName: '后攻', deck, pointValidation },
      });
      const s = setup({}, match.session);
      const snapshot = async (user: string) => {
        const result = await service.getMatchSnapshot(match.matchId, user);
        if (!result || !('playerViewState' in result)) throw Error('missing snapshot');
        return result.playerViewState;
      };
      const send = (user: string, command: Parameters<typeof service.executeCommand>[2]) =>
        service.executeCommand(match.matchId, user, command);
      expect(
        (await send('first', createSelectSuccessLiveCommand('ignored', 'live')))?.success
      ).toBe(true);
      expect(
        (await send('first', createConfirmEffectStepCommand('ignored', s.effect().id, SHIZUKU)))
          ?.success
      ).toBe(true);
      expect(
        (
          await send(
            'first',
            createConfirmEffectStepCommand(
              'ignored',
              s.effect().id,
              undefined,
              undefined,
              undefined,
              'DECLARE'
            )
          )
        )?.success
      ).toBe(true);
      const view = await snapshot('first');
      expect(getSetsushizuCannon(view, (c) => c)).toMatchObject({ receiver: false, faces: [] });
      const ack = {
        type: GameCommandType.ACK_CARD_ENTRANCE as const,
        playerId: match.participants.FIRST.playerId,
        entranceId: view.match.entrance!.id,
        timestamp: now,
      };
      if (mode === 'ONLINE') {
        const other = await snapshot('second');
        expect(getSetsushizuCannon(other, (c) => c)?.faces).toHaveLength(8);
        expect((await send('second', ack))?.success).toBe(true);
        const waiting = await snapshot('second');
        expect(waiting.match.entrance?.waitingSeats).toEqual(['FIRST']);
        expect(waiting.activeEffect?.revealedObjectIds).toBeUndefined();
        expect(s.effect().publicRevealAutoAdvanceAt).toBeUndefined();
        expect(s.entries()).toHaveLength(0);
      }
      now += 4050;
      expect((await send('first', ack))?.success).toBe(true);
      expect(s.state().entranceRuntime!.pending).toBeNull();
      const e = s.effect();
      expect(e.publicRevealAutoAdvanceAt).toBe(now + 3500);
      if (mode === 'ONLINE')
        expect((await snapshot('second')).activeEffect?.revealedObjectIds).toHaveLength(8);
      now += 3500;
      const command = createAutoAdvancePublicRevealCommand(
        'ignored',
        e.id,
        now,
        e.publicRevealGeneration!
      );
      expect((await send('first', command))?.success).toBe(true);
      expect(s.entries()).toHaveLength(1);
      expect(s.player().successZone.cardIds).toHaveLength(3);
    }
  );
  it('restores a pending shot without exposing faces twice to an acknowledged viewer', () => {
    const s = setup({ entrance: 'REMOTE' });
    s.enter();
    s.choose(SHIZUKU);
    s.declare();
    expect(s.ack(O).success).toBe(true);
    const restored = rehydrateAuthorityGameState(
      serializeReplayPayload(s.state(), 'AUTHORITY_GAME_STATE', GAME_STATE_SCHEMA_VERSION)
    );
    s.restore(restored);
    expect(getSetsushizuCannon(s.session.getPlayerViewState(O)!, (c) => c)).toBeUndefined();
    expect(s.session.getPlayerViewState(O)!.activeEffect?.revealedObjectIds).toBeUndefined();
    expect(getSetsushizuCannon(s.session.getPlayerViewState(P)!, (c) => c)?.shizukuUrl).toBe(
      'TEST-shizuku'
    );
    expect(s.ack(P).success).toBe(true);
    expect(s.advance().success).toBe(true);
    expect(s.entries()).toHaveLength(1);
  });
  it('shows only the declared shot to both seats, then gives the opponent a full independent reading window', () => {
    const s = setup({ entrance: 'REMOTE', shizuku: 2 });
    s.enter();
    s.choose('combo');
    expect(s.state().entranceRuntime?.pending).toBeNull();
    expect(s.declare().success).toBe(true);
    const wait = s.state().entranceRuntime!.pending!;
    expect(wait.setsushizuCannon).toMatchObject({ energyCount: 8, shizukuCode: 'TEST-combo' });
    expect(s.effect().publicRevealAutoAdvanceAt).toBeUndefined();
    const get = (p: string, spectator = false) => s.session.getPlayerViewState(p, { spectator })!;
    const shot = (p: string) => getSetsushizuCannon(get(p), (code) => code);
    expect(shot(P)).toMatchObject({
      faces: [],
      receiver: false,
      count: 8,
      shizukuUrl: 'TEST-combo',
    });
    expect(shot(O)).toMatchObject({
      receiver: true,
      faces: ['AA-E', 'BB-E', 'CC-E', 'DD-E', 'EE-E', 'MM-E', 'TEST-field-as-energy', 'ZZ-E'],
    });
    const ids = get(O).activeEffect!.revealedObjectIds!;
    expect(new Set(ids).size).toBe(8);
    for (const id of ids) expect(JSON.stringify(get(O).table.zones)).not.toContain(id);
    expect(get(P).activeEffect!.revealedObjectIds).toBeUndefined();
    expect(get(O, true).match.entrance?.setsushizuCannon).toBeUndefined();
    expect(JSON.stringify(get(O, true))).not.toContain('ZZ-E');
    expect(JSON.stringify(s.log())).not.toContain('ZZ-E');
    expect(JSON.stringify(get(O))).not.toMatch(/hidden-e1|hidden-main-energy|TEST-hand|UNPLACED/);
    expect(s.ack(P, 'old').success).toBe(false);
    expect(s.ack(P).success).toBe(true);
    expect(shot(P)).toBeUndefined();
    expect(shot(O)?.faces).toHaveLength(8);
    s.tick(4100);
    expect(s.entries()).toHaveLength(0);
    expect(s.ack(O).success).toBe(true);
    expect(s.effect().publicRevealAutoAdvanceAt).toBe(8600);
    expect(get(O).activeEffect!.revealedObjectIds!.every((id) => !ids.includes(id))).toBe(true);
    expect(s.ack(P, wait.id).success).toBe(false);
    expect(s.advance().success).toBe(true);
    expect(s.entries()).toHaveLength(1);
    expect(s.player().successZone.cardIds).toHaveLength(3);
  });
  it('handles no Shizuku, local completion, timeout and no energy without inventing any faces', () => {
    const s = setup({ entrance: 'LOCAL', shizuku: 0 });
    s.enter();
    s.declare();
    expect(s.state().entranceRuntime!.pending!.setsushizuCannon!.shizukuCode).toBeUndefined();
    expect(s.ack(P).success).toBe(true);
    expect(s.effect().publicRevealAutoAdvanceAt).toBe(4500);
    expect(s.advance().success).toBe(true);
    const empty = setup({ entrance: 'LOCAL', empty: true, shizuku: 0 });
    empty.enter();
    empty.declare();
    expect(empty.state().entranceRuntime!.pending).toBeNull();
    expect(empty.entries()).toHaveLength(1);
    const timed = setup({ entrance: 'REMOTE' });
    timed.enter();
    timed.choose(SHIZUKU);
    timed.declare();
    expect(timed.session.expireCardEntrance()).toBe(false);
    timed.tick(6000);
    expect(timed.session.expireCardEntrance()).toBe(true);
    expect(timed.session.expireCardEntrance()).toBe(false);
    expect(timed.effect().publicRevealAutoAdvanceAt).toBe(10500);
    expect(timed.advance().success).toBe(true);
    expect(timed.entries()).toHaveLength(1);
  });
  it('replaces once, moves only Shizuku, declares, shows anonymous energy faces to the opponent, then settles once', () => {
    const s = setup({ code: 'PL!N-PR-045-UNSEEN' });
    expect(getCardAbilityDefinitionsForCardCode(data.cardCode)).toMatchObject([
      {
        category: 'CONTINUOUS',
        implemented: true,
        queued: false,
        sourceZone: 'STAGE_MEMBER',
        effectText: data.cardTextCn,
        baseCardCodes: ['PL!N-PR-045'],
      },
    ]);
    expectMemberPlayAtPrintedCost(s.state().cardRegistry.get(SETSUNA)!.data as MemberCardData);
    expect(s.state().manualOperationMode).toBe('RULES');
    expect(s.enter().success).toBe(true);
    expect(s.effect().selectableCardIds).toEqual([SHIZUKU]);
    expect(s.choose(SETSUNA).success).toBe(false);
    expect(s.choose(SHIZUKU, O).success).toBe(false);
    expect(s.choose(SHIZUKU).success).toBe(true);
    expect(s.player().memberSlots.slots[LEFT]).toBeNull();
    expect(s.player().memberSlots.memberBelow[CENTER]).toEqual(['host-below', SHIZUKU]);
    expect(s.player().memberSlots.energyBelow[CENTER]).toEqual(['under-host']);
    expect(s.player().energyDeck.cardIds).toEqual(['hidden-e1', 'hidden-e2', 'under']);
    expect(s.player().waitingRoom.cardIds).toEqual(['below']);
    expect(
      s.state().eventLog.filter((e) => e.event.eventType === TriggerCondition.ON_LEAVE_STAGE)
    ).toHaveLength(1);
    expect(
      s
        .log()
        .filter(
          (e) =>
            e.type === 'CardMovedPublic' &&
            e.from?.slot === LEFT &&
            e.to?.slot === CENTER &&
            e.to.overlayIndex === 2
        )
    ).toMatchObject([{ actorSeat: 'FIRST' }]);
    expect(s.entries()).toHaveLength(0);
    expect(s.choose(null).success).toBe(false);
    expect(s.declare().success).toBe(true);
    const event = s
      .log()
      .find((e) => e.type === 'PlayerDeclared' && e.declarationType === 'SETSUSHIZU_CANNON');
    expect(event).toMatchObject({ actorSeat: 'FIRST', publicValue: 8 });
    for (const logs of publicBattleLogViews(s.log())) {
      const declarations = logs.filter((entry) => entry.title.includes('雪雫加农炮！！！'));
      expect(declarations).toMatchObject([{ actorLabel: '先攻' }]);
      expect(declarations[0].title).toContain('展示 8 张');
      expect(JSON.stringify(logs)).not.toMatch(/AA-E|ZZ-E|hidden-e[12]|BB-E|MM-E/);
    }
    if (event?.type === 'PlayerDeclared')
      expect(describeBattleLogDeclaration(event)?.title).toContain('雪雫加农炮！！！');
    expect(s.effect().publicRevealAutoAdvanceAt).toBe(4500);
    const view = s.session.getPlayerViewState(O)!;
    if (!isPublicRevealAutoAdvanceView(view.activeEffect)) throw new Error('Missing reveal window');
    const ids = buildPublicRevealDisplayEntries(view.activeEffect).map(({ cardId }) =>
      createPublicObjectId(cardId)
    );
    expect(ids).toEqual(view.activeEffect.revealedObjectIds);
    for (const id of ids) {
      expect(view.objects[id]).toMatchObject({ surface: 'FRONT', ownerSeat: 'FIRST' });
      expect(JSON.stringify(view.table.zones)).not.toContain(id);
    }
    for (const seat of [P, O])
      expect(s.session.getPlayerRecoveryFrame(seat, 0)?.publicEvents).toEqual(s.log());
    expect(ids.map((id) => view.objects[id].frontInfo?.cardCode)).toEqual([
      'AA-E',
      'BB-E',
      'CC-E',
      'DD-E',
      'EE-E',
      'MM-E',
      'TEST-field-as-energy',
      'ZZ-E',
    ]);
    expect(s.session.getPlayerViewState(P)!.activeEffect!.revealedObjectIds).toBeUndefined();
    expect(JSON.stringify(s.session.getPlayerViewState(O, { spectator: true }))).not.toContain(
      'ZZ-E'
    );
    for (const secret of [
      'TEST-deck',
      'TEST-hand',
      'hidden-e1',
      'hidden-e2',
      'hidden-main-energy',
      'UNPLACED',
      'THEIRS',
    ]) {
      expect(JSON.stringify(view)).not.toContain(secret);
    }
    expect(JSON.stringify(s.log())).not.toMatch(/AA-E|ZZ-E|hidden-e[12]|BB-E|MM-E/);
    expect(s.advance(true).success).toBe(false);
    expect(s.enter().success).toBe(false);
    expect(s.finish().success).toBe(false);
    expect(s.entries()).toHaveLength(0);
    expect(s.player().successZone.cardIds).toHaveLength(2);
    const e = s.effect();
    expect(s.advance().success).toBe(true);
    expect(
      s.session.executeCommand(
        createAutoAdvancePublicRevealCommand(
          P,
          e.id,
          e.publicRevealAutoAdvanceAt!,
          e.publicRevealGeneration!
        )
      ).success
    ).toBe(false);
    expect(s.entries()).toMatchObject([
      {
        cardInstanceId: 'live',
        fromZone: ZoneType.LIVE_ZONE,
        successZoneCardCountAfter: 3,
        cause: { sourceCardId: SETSUNA },
      },
    ]);
    expect(
      s.log().filter((e) => e.type === 'CardMovedPublic' && e.to?.zone === ZoneType.SUCCESS_ZONE)
    ).toMatchObject([{ actorSeat: 'FIRST' }]);
    expect(s.state().liveResolution.successCardMovedBy).toEqual([P]);
    expect(s.state().liveResolution.settlementConfirmedBy).toEqual([P]);
    expect(JSON.stringify(s.session.getPlayerViewState(O))).not.toContain('ZZ-E');
    expect(s.enter().success).toBe(false);
    expect(s.finish().success).toBe(true);
    expect(s.state().isEnded).toBe(true);
    expect(s.state().endInfo?.winnerId).toBe(P);
    expect(s.finish().success).toBe(false);
    expect(s.entries()).toHaveLength(1);
  });
  it.each([0, 1, 3])('normal placement at count %i', (count) => {
    const s = setup({ count });
    expect(s.enter().success).toBe(true);
    expect(s.state().activeEffect).toBeNull();
    expect(s.entries()).toHaveLength(1);
    expect(s.player().memberSlots.slots[LEFT]).toBe(SHIZUKU);
  });
  it('no Shizuku and no energy do not cancel the declaration or the new LIVE selection', () => {
    const s = setup({ shizuku: 0, empty: true, extraLive: true });
    expect(s.enter().success).toBe(true);
    expect(s.declare().success).toBe(true);
    expect(s.effect().selectableCardIds).toEqual(['live', 'other']);
    expect(s.choose('past0').success).toBe(false);
    expect(s.choose('other').success).toBe(true);
    expect(s.entries()).toMatchObject([{ cardInstanceId: 'other' }]);
  });
  it('recognizes composite names, rejects stale source and stale target', () => {
    const s = setup({ shizuku: 2 });
    expect(s.enter().success).toBe(true);
    expect(s.effect().selectableCardIds).toEqual([SHIZUKU, 'combo']);
    const before = s.state();
    for (const slot of [CENTER, RIGHT]) {
      s.restore(
        updatePlayer(before, P, (p) => ({
          ...p,
          memberSlots: removeCardFromSlot(p.memberSlots, slot),
        }))
      );
      expect(s.choose('combo').success).toBe(false);
      expect(s.entries()).toHaveLength(0);
    }
    s.restore(before);
    expect(s.choose('combo').success).toBe(true);
    expect(s.player().memberSlots.slots[LEFT]).toBe(SHIZUKU);
    expect(s.player().memberSlots.memberBelow[CENTER]).toContain('combo');
  });
  it('rejects a new stage object with the same physical id before stacking', () => {
    const s = setup();
    expect(s.enter().success).toBe(true);
    const before = s.state();
    for (const [id, slot] of [
      [SHIZUKU, LEFT],
      [SETSUNA, CENTER],
    ] as const) {
      s.restore(emitGameEvent(before, createEnterStageEvent(id, ZoneType.HAND, slot, P, P)));
      expect(s.choose(SHIZUKU).success).toBe(false);
      expect(s.player().memberSlots.slots[LEFT]).toBe(SHIZUKU);
      expect(s.entries()).toHaveLength(0);
    }
  });
  it('does not offer the replacement for a prohibited LIVE or another player’s settlement', () => {
    const s = setup({ prohibited: true, extraLive: true });
    expect(s.enter().success).toBe(false);
    expect(s.session.executeCommand(createSelectSuccessLiveCommand(O, 'other')).success).toBe(
      false
    );
    expect(s.state().activeEffect).toBeNull();
    expect(s.entries()).toHaveLength(0);
    expect(s.player().memberSlots.slots[LEFT]).toBe(SHIZUKU);
  });
  it('restores the same reveal deadline, then uses a fresh set of objects for a second source', () => {
    const s = setup({ twoSources: true, shizuku: 0 });
    s.enter();
    expect(s.choose(SETSUNA).success).toBe(true);
    expect(s.declare().success).toBe(true);
    const first = s.effect();
    const faces = () => s.session.getPlayerViewState(O)!.activeEffect!.revealedObjectIds!;
    const firstIds = faces();
    expect(firstIds.length).toBeGreaterThan(0);
    expect(s.advance(true).success).toBe(false);
    s.restore(s.state());
    expect(s.effect().publicRevealAutoAdvanceAt).toBe(first.publicRevealAutoAdvanceAt);
    expect(faces()).toEqual(firstIds);
    expect(s.advance().success).toBe(true);
    expect(s.declare().success).toBe(true);
    expect(faces().some((id) => firstIds.includes(id))).toBe(false);
    expect(s.entries()).toHaveLength(0);
    expect(s.advance().success).toBe(true);
    expect(s.entries()).toHaveLength(1);
  });
  it('automated opponent uses the same placement path and pauses at the timed reveal', () => {
    const s = setup({ solitaire: true });
    const result = s.finish(O);
    expect(result.success, result.error).toBe(true);
    expect(s.effect()?.publicRevealAutoAdvanceAt).toBe(4500);
    expect(
      s
        .log()
        .filter((e) => e.type === 'PlayerDeclared' && e.declarationType === 'SETSUSHIZU_CANNON')
    ).toMatchObject([{ actorSeat: 'FIRST' }]);
    expect(s.entries()).toHaveLength(0);
    expect(s.advance().success).toBe(true);
    expect(s.entries()).toHaveLength(1);
  });
  it('applies each independent Setsuna once in chosen order', () => {
    const s = setup({ twoSources: true, empty: true });
    s.enter();
    expect(s.choose('second').success).toBe(true);
    s.choose(SHIZUKU);
    expect(s.declare().success).toBe(true);
    expect(s.effect().sourceCardId).toBe(SETSUNA);
    expect(s.declare().success).toBe(true);
    expect(s.player().memberSlots.memberBelow[RIGHT]).toEqual([SHIZUKU]);
    expect(s.entries()).toHaveLength(1);
  });
  it.each(['replace', 'decline', 'setsuna-first'])('orders competing replacements: %s', (mode) => {
    const s = setup({ crossroads: true, shizuku: 0, empty: true });
    s.enter();
    expect(s.effect().selectableCardIds).toEqual([SETSUNA, 'live']);
    s.choose(mode === 'setsuna-first' ? SETSUNA : 'live');
    if (mode === 'setsuna-first') expect(s.declare().success).toBe(true);
    expect(s.choose(mode === 'decline' ? null : 'muse').success).toBe(true);
    if (mode === 'decline') expect(s.declare().success).toBe(true);
    expect(s.entries()).toMatchObject([{ cardInstanceId: mode === 'decline' ? 'live' : 'muse' }]);
    expect(
      s
        .log()
        .filter((e) => e.type === 'PlayerDeclared' && e.declarationType === 'SETSUSHIZU_CANNON')
    ).toHaveLength(mode === 'replace' ? 0 : 1);
  });
});
