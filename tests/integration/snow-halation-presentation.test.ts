import { describe, expect, it } from 'vitest';
import { createGameSession } from '../../src/application/game-session';
import { resolvePendingCardEffects } from '../../src/application/card-effect-runner';
import {
  createConfirmEffectStepCommand,
  createEndPhaseCommand,
  GameCommandType,
} from '../../src/application/game-commands';
import { PL_BP8_023_LIVE_SUCCESS_SIX_ORANGE_CHEER_SCORE_ABILITY_ID as SUCCESS } from '../../src/application/card-effects/ability-ids';
import {
  registerCards,
  updatePlayer,
  emitGameEvent,
  type GameState,
} from '../../src/domain/entities/game';
import { createCheerEvent } from '../../src/domain/events/game-events';
import { addLiveModifier } from '../../src/domain/rules/live-modifiers';
import {
  BladeHeartEffect,
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SubPhase,
  TriggerCondition,
  TurnType,
  CardType,
} from '../../src/shared/types/enums';
import { live, member } from '../helpers/card-effect-zone-fixture';
import { getNovember10LiveData } from '../helpers/november-10-orange-effects';
import { getSnowHalationPresentation } from '../../client/src/lib/snowHalation';
import { ENTRANCE_WAIT_LIMIT_MS } from '../../src/shared/card-entrance';
import {
  serializeReplayPayload,
  rehydrateAuthorityGameState,
} from '../../src/server/services/replay-payload-serialization';
import { GAME_STATE_SCHEMA_VERSION } from '../../src/server/services/replay-constants';
import { OnlineMatchService } from '../../src/server/services/online-match-service';
import type { DeckConfig } from '../../src/application/game-service';

const orange = { effect: BladeHeartEffect.HEART, heartColor: HeartColor.ORANGE } as const;
function prepare(
  options: {
    mode?: 'LOCAL' | 'REMOTE' | 'OFF';
    count?: number;
    icons?: number;
    multiple?: boolean;
    print?: string;
  } = {},
  existing?: ReturnType<typeof createGameSession>
) {
  let now = 1000;
  const session =
    existing ??
    createGameSession({
      ...(options.mode === 'OFF' ? {} : { cardEntrance: options.mode ?? 'LOCAL' }),
      now: () => now,
    });
  const initial = session.state ?? session.createGame('snow-test', 'p1', '先攻', 'p2', '后攻');
  const [p1, p2] = initial.players.map((p) => p.id);
  const ids = Array.from({ length: options.count ?? 6 }, (_, i) => `cheer-${i}`);
  const songs = options.multiple ? ['song', 'song2'] : ['song'];
  let game = registerCards(initial, [
    ...songs.map((id) =>
      live(
        id,
        { ...getNovember10LiveData('PL!-bp8-023'), cardCode: options.print ?? 'PL!-bp8-023-SECL' },
        p1
      )
    ),
    ...ids.map((id) =>
      member(id, { bladeHearts: Array.from({ length: options.icons ?? 1 }, () => orange) }, p1)
    ),
    member('secret', { cardCode: 'PRIVATE-HAND-CARD' }, p1),
    member('opponent-deck', {}, p2),
  ]);
  const up = { face: FaceState.FACE_UP, orientation: OrientationState.ACTIVE };
  game = updatePlayer(game, p1, (p) => ({
    ...p,
    hand: { ...p.hand, cardIds: ['secret'] },
    liveZone: { ...p.liveZone, cardIds: songs, cardStates: new Map(songs.map((id) => [id, up])) },
    waitingRoom: { ...p.waitingRoom, cardIds: ids },
  }));
  game = updatePlayer(game, p2, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: ['opponent-deck'] },
  }));
  game = emitGameEvent(game, createCheerEvent(p1, ids, ids.length));
  game = {
    ...game,
    isStarted: true,
    currentPhase: GamePhase.LIVE_RESULT_PHASE,
    currentSubPhase: SubPhase.RESULT_FIRST_SUCCESS_EFFECTS,
    currentTurnType: TurnType.LIVE_PHASE,
    firstPlayerIndex: 0,
    activePlayerIndex: 0,
    waitingForInput: false,
    waitingPlayerId: null,
    activeEffect: null,
    pendingChoice: null,
    manualOperationMode: 'RULES',
    liveResolution: {
      ...game.liveResolution,
      isInLive: true,
      firstPlayerCheerCardIds: ids,
      playerScores: new Map([[p1, songs.length * 5]]),
    },
    pendingAbilities: songs.map((sourceCardId) => ({
      id: `pending:${sourceCardId}`,
      abilityId: SUCCESS,
      sourceCardId,
      controllerId: p1,
      mandatory: true,
      timingId: TriggerCondition.ON_LIVE_SUCCESS,
      eventIds: [],
    })),
  };
  session.restoreRuntimeState({ authorityState: game, currentPublicSeq: 0 });
  const commit = (state: GameState) =>
    (session as unknown as { setAuthorityState(g: GameState): void }).setAuthorityState(state);
  return {
    session,
    p1,
    p2,
    commit,
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
    start: () => commit(resolvePendingCardEffects(session.state!).gameState),
    confirm: (id?: string, ordered = false) =>
      session.executeCommand(
        createConfirmEffectStepCommand(p1, session.state!.activeEffect!.id, id, undefined, ordered)
      ),
    score: () => session.state!.liveResolution.playerScores.get(p1),
    ack: (playerId = p1, entranceId = session.state!.entranceRuntime!.pending!.id) =>
      session.executeCommand({
        type: GameCommandType.ACK_CARD_ENTRANCE,
        playerId,
        entranceId,
        timestamp: now,
      }),
  };
}

describe('Snow halation completed-score presentation', () => {
  it.each([
    'PL!-bp8-023',
    'PL!-bp8-023-SECL',
    'PL!-bp8-023-L',
    'PL!-bp8-023-L+',
    'PL!-bp8-023-SEC',
  ])('confirms, scores, then presents exactly once for %s', (print) => {
    const f = prepare({ print });
    f.start();
    expect(f.session.state!.entranceRuntime!.pending).toBeNull();
    expect(f.score()).toBe(5);
    const effectId = f.session.state!.activeEffect!.id;
    expect(f.confirm().success).toBe(true);
    const wait = f.session.state!.entranceRuntime!.pending!;
    expect(wait.snowHalationSuccess).toEqual({ scoreBonus: 2 });
    expect(wait.deadlineAt).toBe(f.now() + ENTRANCE_WAIT_LIMIT_MS);
    expect(f.score()).toBe(7);
    expect(f.session.executeCommand(createEndPhaseCommand(f.p1)).success).toBe(false);
    expect(f.ack('outsider').success).toBe(false);
    expect(f.ack().success).toBe(true);
    expect(f.ack(f.p1, wait.id).success).toBe(false);
    expect(f.session.executeCommand(createConfirmEffectStepCommand(f.p1, effectId)).success).toBe(
      false
    );
    expect(f.score()).toBe(7);
    expect(f.session.state!.entranceRuntime!.pending).toBeNull();
    expect(f.session.state!.entranceRuntime!.resumePendingEffects).toBeUndefined();
  });
  it('does not celebrate five orange cards even when they have ten icons', () => {
    const f = prepare({ count: 5, icons: 2 });
    f.start();
    f.confirm();
    expect(f.score()).toBe(5);
    expect(f.session.state!.entranceRuntime!.pending).toBeNull();
  });
  it('uses native orange and historical reveals, but respects subsequent recoloring', () => {
    const f = prepare();
    f.commit(
      addLiveModifier(f.session.state!, {
        kind: 'CHEER_CARD_HEART_COLOR_REPLACEMENT',
        playerId: f.p1,
        fromColors: [HeartColor.ORANGE],
        toColor: HeartColor.PURPLE,
      })
    );
    f.start();
    f.confirm();
    expect(f.score()).toBe(5);
    expect(f.session.state!.entranceRuntime!.pending).toBeNull();
  });
  it('only publishes the source and applied score, and waits for both online seats', () => {
    const f = prepare({ mode: 'REMOTE' });
    f.start();
    f.confirm();
    const a = f.session.getPlayerViewState(f.p1)!,
      b = f.session.getPlayerViewState(f.p2)!;
    expect(a.match.entrance).toEqual(b.match.entrance);
    expect(getSnowHalationPresentation(a)).toEqual([{ id: 'obj_song', delta: 2, seat: 'FIRST' }]);
    expect(getSnowHalationPresentation(b)).toEqual(getSnowHalationPresentation(a));
    expect(JSON.stringify(b)).not.toContain('PRIVATE-HAND-CARD');
    f.ack();
    f.ack();
    expect(f.session.state!.entranceRuntime!.pending!.waitingPlayerIds).toEqual([f.p2]);
    f.ack(f.p2);
    expect(f.score()).toBe(7);
    expect(f.session.state!.entranceRuntime!.pending).toBeNull();
  });
  it('ignores stale or non-public source references in the presentation', () => {
    const f = prepare();
    f.start();
    f.confirm();
    const v = f.session.getPlayerViewState(f.p1)!;
    const song = v.objects.obj_song;
    expect(
      getSnowHalationPresentation({
        ...v,
        objects: { ...v.objects, obj_song: { ...song, frontInfo: undefined } },
      })
    ).toBeNull();
    expect(getSnowHalationPresentation({ ...v, table: { ...v.table, zones: {} } })).toBeNull();
    expect(
      getSnowHalationPresentation({
        ...v,
        match: {
          ...v.match,
          entrance: { ...v.match.entrance!, snowHalationSuccess: { scoreBonus: 0 } },
        },
      })
    ).toBeNull();
  });
  it('waits for manual order and presents each selected source after its confirmation', () => {
    const f = prepare({ multiple: true });
    f.start();
    expect(f.session.state!.entranceRuntime!.pending).toBeNull();
    f.confirm('song2');
    expect(f.session.state!.entranceRuntime!.pending).toBeNull();
    f.confirm();
    const first = f.session.state!.entranceRuntime!.pending!;
    expect(first.cardIds).toEqual(['song2']);
    expect(first.snowHalationSuccess).toEqual({ scoreBonus: 2 });
    expect(f.score()).toBe(12);
    f.ack();
    expect(f.session.state!.entranceRuntime!.pending).toBeNull();
    f.confirm();
    const second = f.session.state!.entranceRuntime!.pending!;
    expect(second.cardIds).toEqual(['song']);
    expect(second.snowHalationSuccess).toEqual({ scoreBonus: 2, afterglow: true });
    expect(f.session.getPlayerViewState(f.p1)!.match.entrance?.snowHalationSuccess).toEqual(
      second.snowHalationSuccess
    );
    expect(f.score()).toBe(14);
    expect(f.ack(f.p1, first.id).success).toBe(false);
    f.ack();
    expect(f.score()).toBe(14);
  });
  it('keeps the first full sea for each player and ignores unrelated bonuses', () => {
    const f = prepare();
    for (const [playerId, abilityId, countDelta] of [
      [f.p2, SUCCESS, 2],
      [f.p1, 'other-score-effect', 2],
      [f.p1, SUCCESS, 0],
    ] as const) {
      f.commit(
        addLiveModifier(f.session.state!, {
          kind: 'SCORE',
          playerId,
          abilityId,
          countDelta,
          liveCardId: 'other',
          sourceCardId: 'other',
        })
      );
    }
    f.start();
    expect(f.confirm().success).toBe(true);
    expect(f.session.state!.entranceRuntime!.pending?.snowHalationSuccess).toEqual({
      scoreBonus: 2,
    });
  });

  it('retains the manual afterglow across another effect, restore and expiry', () => {
    const f = prepare({ multiple: true });
    f.start();
    f.confirm('song');
    f.confirm();
    f.ack();
    f.commit(
      addLiveModifier(f.session.state!, {
        kind: 'SCORE',
        playerId: f.p1,
        abilityId: 'other-effect',
        countDelta: 1,
        liveCardId: 'other',
        sourceCardId: 'other',
      })
    );
    expect(f.confirm().success).toBe(true);
    const restored = createGameSession({ cardEntrance: 'LOCAL', now: f.now });
    restored.restoreRuntimeState({
      authorityState: rehydrateAuthorityGameState(
        serializeReplayPayload(f.session.state!, 'AUTHORITY_GAME_STATE', GAME_STATE_SCHEMA_VERSION)
      ),
      currentPublicSeq: f.session.getCurrentPublicEventSeq(),
    });
    expect(restored.getPlayerViewState(f.p1)?.match.entrance).toMatchObject({
      objectIds: ['obj_song2'],
      snowHalationSuccess: { scoreBonus: 2, afterglow: true },
    });
    f.advance(ENTRANCE_WAIT_LIMIT_MS);
    expect(restored.expireCardEntrance()).toBe(true);
    expect(restored.getPlayerViewState(f.p1)?.match.entrance).toBeUndefined();
    expect(restored.state!.liveResolution.playerScores.get(f.p1)).toBe(14);
    expect(restored.state!.activeEffect).toBeNull();
  });
  it('expires both ordered awards in one window without new confirmations', () => {
    const f = prepare({ multiple: true });
    f.start();
    f.confirm(undefined, true);
    const first = f.session.state!.entranceRuntime!.pending!;
    expect(first.cardIds).toEqual(['song', 'song2']);
    expect(first.snowHalationSuccess).toEqual({ scoreBonus: 2 });
    expect(first.deadlineAt).toBe(f.now() + ENTRANCE_WAIT_LIMIT_MS);
    expect(f.score()).toBe(14);
    expect(getSnowHalationPresentation(f.session.getPlayerViewState(f.p1)!)).toEqual([
      { id: 'obj_song', delta: 2, seat: 'FIRST' },
      { id: 'obj_song2', delta: 2, seat: 'FIRST' },
    ]);
    f.advance(ENTRANCE_WAIT_LIMIT_MS);
    expect(f.session.expireCardEntrance()).toBe(true);
    expect(f.session.expireCardEntrance()).toBe(false);
    expect(f.score()).toBe(14);
    expect(f.session.state!.activeEffect).toBeNull();
    expect(f.session.state!.entranceRuntime!.resumePendingEffects).toBeUndefined();
  });
  it('preserves the original deadline through restore and never recreates a completed cue', () => {
    const f = prepare();
    f.start();
    f.confirm();
    const restored = createGameSession({ cardEntrance: 'LOCAL', now: f.now });
    restored.restoreRuntimeState({
      authorityState: rehydrateAuthorityGameState(
        serializeReplayPayload(f.session.state!, 'AUTHORITY_GAME_STATE', GAME_STATE_SCHEMA_VERSION)
      ),
      currentPublicSeq: 0,
    });
    const deadline = restored.state!.entranceRuntime!.pending!.deadlineAt;
    expect(deadline).toBe(f.now() + ENTRANCE_WAIT_LIMIT_MS);
    f.advance(ENTRANCE_WAIT_LIMIT_MS - 1);
    expect(restored.expireCardEntrance()).toBe(false);
    f.advance(1);
    expect(restored.expireCardEntrance()).toBe(true);
    expect(restored.state!.liveResolution.playerScores.get(f.p1)).toBe(7);
    restored.restoreRuntimeState({
      authorityState: restored.state!,
      currentPublicSeq: restored.getCurrentPublicEventSeq(),
    });
    expect(getSnowHalationPresentation(restored.getPlayerViewState(f.p1)!)).toBeNull();
  });
  it('keeps the rule result when animations are disabled', () => {
    const f = prepare({ mode: 'OFF' });
    f.start();
    f.confirm();
    expect(f.score()).toBe(7);
    expect(f.session.state!.entranceRuntime).toBeUndefined();
  });
  it('does not create a cue or reward after the source leaves LIVE', () => {
    const f = prepare();
    f.commit(
      updatePlayer(f.session.state!, f.p1, (p) => ({
        ...p,
        liveZone: { ...p.liveZone, cardIds: [] },
        waitingRoom: { ...p.waitingRoom, cardIds: [...p.waitingRoom.cardIds, 'song'] },
      }))
    );
    f.start();
    if (f.session.state!.activeEffect) f.confirm();
    expect(f.score()).toBe(5);
    expect(f.session.state!.entranceRuntime!.pending).toBeNull();
  });
  it('does not celebrate an idempotent reapplication with zero score delta', () => {
    const f = prepare();
    f.start();
    f.confirm();
    f.ack();
    f.commit({
      ...f.session.state!,
      activeEffect: null,
      pendingAbilities: [
        {
          id: 'repeat',
          abilityId: SUCCESS,
          sourceCardId: 'song',
          controllerId: f.p1,
          mandatory: true,
          timingId: TriggerCondition.ON_LIVE_SUCCESS,
          eventIds: [],
        },
      ],
    });
    f.start();
    if (f.session.state!.activeEffect) f.confirm();
    expect(f.score()).toBe(7);
    expect(f.session.state!.entranceRuntime!.pending).toBeNull();
  });
  it.each(['SOLITAIRE', 'ONLINE'] as const)(
    'uses service commands and authenticated %s ACK semantics',
    async (mode) => {
      const service = new OnlineMatchService({ recorder: null, now: () => 1000 });
      const deck: DeckConfig = {
        mainDeck: [
          ...Array.from({ length: 48 }, (_, i) => member(`d${i}`).data),
          ...Array.from({ length: 12 }, (_, i) => live(`l${i}`).data),
        ],
        energyDeck: Array.from({ length: 12 }, (_, i) => ({
          cardType: CardType.ENERGY,
          cardCode: `e${i}`,
          name: '能量',
        })),
      };
      const pointValidation = { pointTableVersion: 'test', pointTotal: 0, pointLimit: 9 };
      const match = await service.createMatch({
        roomCode: `snow-${mode}`,
        ...(mode === 'SOLITAIRE'
          ? ({
              matchMode: 'SOLITAIRE',
              automationGameMode: 'SOLITAIRE',
              originKind: 'SOLITAIRE',
            } as const)
          : {}),
        first: { userId: 'first', displayName: '先攻', deck, pointValidation },
        second: { userId: 'second', displayName: '后攻', deck, pointValidation },
      });
      const f = prepare({ multiple: true }, match.session);
      f.start();
      const confirm = async (selected?: string) => {
        const result = await service.executeCommand(
          match.matchId,
          'first',
          createConfirmEffectStepCommand('ignored', match.session.state!.activeEffect!.id, selected)
        );
        expect(result?.success).toBe(true);
      };
      await confirm('song');
      expect(f.score()).toBe(10);
      expect(match.session.state!.entranceRuntime!.pending).toBeNull();
      for (const [id, score, afterglow] of [
        ['obj_song', 12, false],
        ['obj_song2', 14, true],
      ] as const) {
        await confirm();
        expect(f.score()).toBe(score);
        const snapshot = await service.getMatchSnapshot(match.matchId, 'first');
        if (!snapshot || !('playerViewState' in snapshot)) throw new Error('No player snapshot');
        const view = snapshot.playerViewState;
        const wait = view.match.entrance!;
        expect(getSnowHalationPresentation(view)).toEqual([{ id, delta: 2, seat: 'FIRST' }]);
        expect(wait.snowHalationSuccess?.afterglow === true).toBe(afterglow);
        if (mode === 'ONLINE') {
          const other = await service.getMatchSnapshot(match.matchId, 'second');
          if (!other || !('playerViewState' in other)) throw new Error('No second snapshot');
          expect(other.playerViewState.match.entrance).toEqual(wait);
          expect(JSON.stringify(other.playerViewState)).not.toContain('PRIVATE-HAND-CARD');
        }
        const ack = {
          type: GameCommandType.ACK_CARD_ENTRANCE,
          playerId: 'ignored',
          entranceId: wait.id,
          timestamp: 1000,
        } as const;
        expect((await service.executeCommand(match.matchId, 'first', ack))?.success).toBe(true);
        if (mode === 'ONLINE') {
          expect(match.session.state!.entranceRuntime!.pending!.waitingPlayerIds).toEqual([f.p2]);
          expect((await service.executeCommand(match.matchId, 'second', ack))?.success).toBe(true);
        }
        expect(match.session.state!.entranceRuntime!.pending).toBeNull();
        expect(f.score()).toBe(score);
      }
    }
  );
});
