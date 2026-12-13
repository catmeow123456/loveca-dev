import { describe, expect, it } from 'vitest';
import { formatPublicBattleLogEvents } from '../../client/src/lib/publicBattleLogFormatter';
import {
  PB1_019_ACTIVATED_ABILITY_ID,
  PL_PB2_007_ACTIVATED_SELF_SACRIFICE_RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_ABILITY_ID as groupCount,
  PR_017_ACTIVATED_RECOVER_MUSE_LIVE_ACTIVATE_ENERGY_ABILITY_ID as successScore,
  S_BP3_008_ACTIVATED_SELF_SACRIFICE_RECOVER_AQOURS_LIVE_ACTIVATE_ENERGY_ABILITY_ID as liveScore,
} from '../../src/application/card-effects/ability-ids';
import {
  createActivateAbilityCommand,
  createAutoAdvancePublicCardSelectionCommand,
  createConfirmEffectStepCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import {
  createCardInstance,
  createHeartRequirement,
  type MemberCardData,
  type LiveCardData,
} from '../../src/domain/entities/card';
import { registerCards, updatePlayer } from '../../src/domain/entities/game';
import { addMemberBelowMember, placeCardInSlot } from '../../src/domain/entities/zone';
import { createPublicObjectId } from '../../src/online/projector';
import type { CardEffectSummaryPublicEvent } from '../../src/online/types';
import { GAME_STATE_SCHEMA_VERSION } from '../../src/server/services/replay-constants';
import {
  rehydrateAuthorityGameState,
  serializeReplayPayload,
} from '../../src/server/services/replay-payload-serialization';
import {
  CardType,
  FaceState,
  GamePhase,
  OrientationState,
  SlotPosition,
  SubPhase,
  TurnType,
  ZoneType,
} from '../../src/shared/types/enums';
import {
  selfSacrificeRecoveryLogCases,
  type SelfRecoveryCase,
} from '../helpers/self-sacrifice-recovery-log-cases';

const owner = 'p1';
const other = 'p2';
const formatter = {
  viewerSeat: 'SECOND' as const,
  getSeatLabel: (seat: string) => seat,
  getCardData: () => undefined,
};
const byAbility = (id: string) =>
  selfSacrificeRecoveryLogCases.find((row) => row.abilityId === id)!;

interface Scene {
  readonly energy?: number;
  readonly scores?: number[];
  readonly targetScore?: number;
  readonly targetGroup?: string;
  readonly noTarget?: boolean;
  readonly specialEnergy?: boolean;
  readonly below?: boolean;
  readonly doubleCount?: boolean;
  readonly scoreBonus?: boolean;
}

function setup(row: SelfRecoveryCase, scene: Scene = {}) {
  let now = 10000;
  const session = createGameSession({ now: () => now });
  const initial = session.createGame('self-recover', owner, 'P1', other, 'P2');
  const member = (id: string, code = id): ReturnType<typeof createCardInstance> => {
    const data: MemberCardData = {
      cardCode: code,
      name: id,
      cardType: CardType.MEMBER,
      cost: 2,
      blade: 1,
      hearts: [],
      groupNames: [row.group ?? "μ's"],
      unitName: scene.doubleCount ? 'lily white' : undefined,
    };
    return createCardInstance(data, owner, id);
  };
  const live = (id: string, score: number, group: string, code = id) => {
    const data: LiveCardData = {
      cardCode: code,
      name: id,
      cardType: CardType.LIVE,
      score,
      groupNames: [group],
      requirements: createHeartRequirement({}),
    };
    return createCardInstance(data, owner, id);
  };
  const source = member('source', row.baseCardCode);
  const target =
    row.target === 'MEMBER'
      ? member('target')
      : live('target', scene.targetScore ?? 6, scene.targetGroup ?? row.group ?? "μ's");
  const success = (scene.scores ?? [5, 4]).map((score, i) =>
    live('success-' + i, score, "μ's", scene.doubleCount ? 'PL!-pb2-041-L' : undefined)
  );
  const energies = Array.from({ length: scene.energy ?? 4 }, (_, i) =>
    createCardInstance(
      { cardCode: 'private-energy-' + i, name: 'energy', cardType: CardType.ENERGY },
      owner,
      'private-energy-' + i
    )
  );
  const hand = member('private-hand');
  const below = member('below');
  const bonus = member('bonus', 'PL!-bp8-013-R');
  const registered = registerCards(initial, [
    source,
    hand,
    ...success,
    ...energies,
    ...(scene.noTarget ? [] : [target]),
    ...(scene.below ? [below] : []),
    ...(scene.scoreBonus ? [bonus] : []),
  ]);
  const ready = updatePlayer(registered, owner, (player) => {
    let slots = placeCardInSlot(player.memberSlots, SlotPosition.CENTER, source.instanceId);
    if (scene.below) slots = addMemberBelowMember(slots, SlotPosition.CENTER, below.instanceId);
    if (scene.scoreBonus) slots = placeCardInSlot(slots, SlotPosition.LEFT, bonus.instanceId);
    return {
      ...player,
      memberSlots: slots,
      hand: { ...player.hand, cardIds: [hand.instanceId] },
      waitingRoom: { ...player.waitingRoom, cardIds: scene.noTarget ? [] : [target.instanceId] },
      successZone: { ...player.successZone, cardIds: success.map((c) => c.instanceId) },
      energyZone: {
        ...player.energyZone,
        cardIds: energies.map((e) => e.instanceId),
        cardStates: new Map(
          energies.map((e) => [
            e.instanceId,
            { orientation: OrientationState.WAITING, face: FaceState.FACE_UP },
          ])
        ),
      },
    };
  });
  session.restoreRuntimeState({
    currentPublicSeq: 0,
    authorityState: {
      ...ready,
      currentPhase: GamePhase.MAIN_PHASE,
      currentSubPhase: SubPhase.NONE,
      currentTurnType: TurnType.FIRST_PLAYER_TURN,
      activePlayerIndex: 0,
      waitingPlayerId: null,
      ...(scene.specialEnergy
        ? {
            energyActivePhaseSkips: [
              {
                playerId: owner,
                energyCardId: energies[0]!.instanceId,
                sourceCardId: 'marker',
                abilityId: 'marker',
              },
            ],
          }
        : {}),
    },
  });
  const activate = (actor = owner) =>
    session.executeCommand(createActivateAbilityCommand(actor, source.instanceId, row.abilityId));
  const confirm = (id?: string, ids?: string[]) =>
    session.executeCommand(
      createConfirmEffectStepCommand(
        owner,
        session.state!.activeEffect!.id,
        id,
        undefined,
        undefined,
        undefined,
        ids
      )
    );
  function advance() {
    const effect = session.state!.activeEffect!;
    now = effect.publicCardSelectionAutoAdvanceAt!;
    const result = session.executeCommand(
      createAutoAdvancePublicCardSelectionCommand(other, effect.id, now)
    );
    expect(result.success, result.error).toBe(true);
  }
  const events = () => session.getPublicEventsSince(0);
  const summaries = () =>
    events().filter(
      (e): e is CardEffectSummaryPublicEvent =>
        e.type === 'CardEffectSummary' &&
        e.effectKind === 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM'
    );
  const views = (filter: 'KEY' | 'ALL' = 'KEY') =>
    formatPublicBattleLogEvents(events(), { ...formatter, filter });
  const activeCount = () =>
    [...session.state!.players[0].energyZone.cardStates.values()].filter(
      (c) => c.orientation === OrientationState.ACTIVE
    ).length;
  return { session, activate, confirm, advance, events, summaries, views, activeCount };
}

function settle(row: SelfRecoveryCase, scene: Scene = {}) {
  const game = setup(row, scene);
  expect(game.activate().success).toBe(true);
  expect(game.confirm(scene.noTarget ? undefined : 'target').success).toBe(true);
  if (!scene.noTarget) game.advance();
  return game;
}

describe('self-sacrifice and recovery public log', () => {
  it.each(selfSacrificeRecoveryLogCases)(
    '$baseCardCode pays, reveals and completes through commands',
    (row) => {
      const { session, activate, confirm, advance, events, summaries, views, activeCount } =
        setup(row);
      const result = activate();
      expect(result.success, result.error).toBe(true);
      const source = { publicObjectId: createPublicObjectId('source'), cardCode: row.baseCardCode };
      expect(summaries()).toMatchObject([
        {
          sourceCard: source,
          actorSeat: 'FIRST',
          abilityId: row.abilityId,
          sourceActionLabel: '起动',
          sourceCost: { kind: 'SEND_SOURCE_MEMBER_TO_WAITING_ROOM' },
          summaryStatus: 'STARTED',
          recoveredCards: [],
          noRecoveredCards: false,
        },
      ]);
      const started = summaries()[0]!;
      expect(started.summaryId).toBeTruthy();
      expect(started.sourceCost?.movementBatchId).toBeTruthy();
      expect(started.energyActivation).toBeUndefined();
      expect(session.state!.players[0].waitingRoom.cardIds).toContain('source');
      expect(views().flatMap((v) => v.eventIds)).toEqual([started.eventId]);
      expect(JSON.stringify(started)).not.toContain('target');
      const selected = confirm('target');
      expect(selected.success, selected.error).toBe(true);
      expect(session.state!.activeEffect?.revealedCardIds).toEqual(['target']);
      expect(summaries()).toEqual([started]);
      expect(activeCount()).toBe(0);
      advance();
      const done = summaries()[1]!;
      expect(summaries()).toHaveLength(2);
      expect(done).toMatchObject({
        sourceCard: source,
        actorSeat: 'FIRST',
        summaryStatus: 'COMPLETED',
        summaryId: started.summaryId,
        sourceCost: started.sourceCost,
        recoveryOutcome: 'RECOVERED',
        recoveredCards: [{ publicObjectId: createPublicObjectId('target') }],
        noRecoveredCards: false,
      });
      expect(done.movementBatchId).toBeTruthy();
      expect(done.movementBatchId).not.toBe(started.sourceCost?.movementBatchId);
      expect(session.state!.players[0].hand.cardIds).toEqual(['private-hand', 'target']);
      expect(activeCount()).toBe(row.activated ?? 0);
      if (row.activated)
        expect(done.energyActivation).toMatchObject({
          conditionMet: true,
          requestedCount: row.activated,
          actualCount: row.activated,
        });
      else expect(done.energyActivation).toBeUndefined();
      expect(JSON.stringify(events())).not.toMatch(
        /private-(hand|energy)|selectableCardIds|activatedEnergyCardIds/
      );
      const moves = events().filter((e) => e.type === 'CardMovedPublic');
      expect(moves).toMatchObject([
        {
          from: { zone: ZoneType.MEMBER_SLOT },
          to: { zone: ZoneType.WAITING_ROOM },
          movementBatchId: started.sourceCost?.movementBatchId,
        },
        {
          from: { zone: ZoneType.WAITING_ROOM },
          to: { zone: ZoneType.HAND },
          movementBatchId: done.movementBatchId,
        },
      ]);
      expect(views().flatMap((v) => v.eventIds)).toEqual([done.eventId]);
      expect(views()[0]?.effectSummary?.activatedEnergyCount).toBe(row.activated ?? 0);
      expect(views('ALL').flatMap((v) => v.eventIds)).toEqual(
        expect.arrayContaining([started.eventId, done.eventId, ...moves.map((m) => m.eventId)])
      );
    }
  );

  it('does not invent a cost for a rejected activation or fold a member that left underneath the source', () => {
    const { session, activate, confirm, advance, views, summaries, events } = setup(
      byAbility(PB1_019_ACTIVATED_ABILITY_ID),
      { below: true }
    );
    expect(activate(other).success).toBe(false);
    expect(events()).toEqual([]);
    expect(activate().success).toBe(true);
    expect(confirm().success).toBe(false);
    expect(summaries()).toHaveLength(1);
    expect(confirm('source').success).toBe(true);
    advance();
    const done = summaries()[1]!;
    expect(done.recoveredCards).toEqual([done.sourceCard]);
    expect(session.state!.players[0].waitingRoom.cardIds).toContain('below');
    const belowMove = events().find(
      (e) =>
        e.type === 'CardMovedPublic' && e.card?.publicObjectId === createPublicObjectId('below')
    );
    expect(belowMove).toBeDefined();
    expect(views().flatMap((v) => v.eventIds)).toEqual([belowMove!.eventId, done.eventId]);
    expect(views().at(-1)?.detail).toContain('将自身回收到手牌');
  });

  it.each([
    [successScore, { scores: [8] }, false, 0, 0, '按 8 分计算'],
    [successScore, { scores: [7], scoreBonus: true, noTarget: true }, true, 2, 2, '按 9 分计算'],
    [successScore, { noTarget: true, energy: 0 }, true, 2, 0, '没有待机能量'],
    [groupCount, { scores: [1], doubleCount: true, noTarget: true }, true, 2, 2, '按 2 张计算'],
    [groupCount, { scores: [] }, false, 0, 0, '按 0 张计算'],
    [groupCount, { scores: [1, 1, 1], energy: 1 }, true, 3, 1, '原定 3 张'],
    [liveScore, { targetScore: 5 }, false, 0, 0, '5 分（需 6 分）'],
    [liveScore, { targetGroup: 'Liella!' }, false, 0, 0, '不属于 Aqours'],
    [liveScore, { noTarget: true }, false, 0, 0, '未激活能量'],
    [liveScore, { energy: 2 }, true, 4, 2, '原定 4 张'],
  ] satisfies [string, Scene, boolean, number, number, string][])(
    'explains %s with %j',
    (abilityId, scene: Scene, conditionMet, requestedCount, actualCount, description) => {
      const { session, activeCount, summaries, views } = settle(byAbility(abilityId), scene);
      const done = summaries()[1]!;
      expect(done).toMatchObject({
        recoveryOutcome: scene.noTarget ? 'NO_TARGET' : 'RECOVERED',
        energyActivation: { conditionMet, requestedCount, actualCount },
        noRecoveredCards: scene.noTarget === true,
      });
      if (scene.noTarget) {
        expect(done.movementBatchId).toBeUndefined();
        expect(session.state!.players[0].hand.cardIds).toEqual(['private-hand']);
      }
      expect(activeCount()).toBe(actualCount);
      expect(views()).toHaveLength(1);
      expect(views()[0]?.detail).toContain(description);
      if (actualCount) expect(views()[0]?.detail).toContain(`激活 ${actualCount} 张能量`);
    }
  );

  it.each([successScore, groupCount, liveScore])(
    'handles a stale target without cancelling an independent effect for %s',
    (id) => {
      const { session, activate, confirm, advance, events, summaries, views, activeCount } = setup(
        byAbility(id)
      );
      expect(activate().success).toBe(true);
      expect(confirm('target').success).toBe(true);
      const state = updatePlayer(session.state!, owner, (player) => ({
        ...player,
        waitingRoom: { ...player.waitingRoom, cardIds: ['source'] },
        mainDeck: { ...player.mainDeck, cardIds: ['target'] },
      }));
      session.restoreRuntimeState({
        authorityState: state,
        currentPublicSeq: session.getCurrentPublicEventSeq(),
        publicEvents: events(),
      });
      advance();
      const done = summaries()[1]!;
      expect(done).toMatchObject({
        summaryStatus: 'COMPLETED',
        recoveryOutcome: 'TARGET_INVALID',
        recoveredCards: [],
        noRecoveredCards: true,
      });
      expect(done.movementBatchId).toBeUndefined();
      expect(JSON.stringify(done)).not.toContain('target');
      expect(activeCount()).toBe(id === liveScore ? 0 : 2);
      if (id === liveScore) expect(done.energyActivation).toBeUndefined();
      else expect(done.energyActivation?.actualCount).toBe(2);
      expect(views().flatMap((v) => v.eventIds)).toEqual([done.eventId]);
      expect(views()[0]?.detail).toContain('所选卡已不符合条件');
    }
  );

  it('publishes no speculative result while choosing energy and links the restored payment only once', () => {
    const { session, confirm, summaries, events, views, activeCount } = settle(
      byAbility(liveScore),
      { specialEnergy: true, energy: 5 }
    );
    expect(session.state!.activeEffect?.stepId).toBe('COMMON_ENERGY_OPERATION_SELECTION');
    const started = summaries()[0]!;
    expect(summaries()).toHaveLength(1);
    expect(activeCount()).toBe(0);
    expect(session.state!.players[0].hand.cardIds).not.toContain('target');
    const checkpoint = serializeReplayPayload(
      session.state!,
      'AUTHORITY_GAME_STATE',
      GAME_STATE_SCHEMA_VERSION
    );
    session.restoreRuntimeState({
      authorityState: rehydrateAuthorityGameState(checkpoint),
      currentPublicSeq: session.getCurrentPublicEventSeq(),
      publicEvents: events(),
    });
    const ids = session.state!.players[0].energyZone.cardIds.slice(1);
    expect(confirm(undefined, [ids[0], ids[0], ids[1], ids[2]]).success).toBe(false);
    expect(summaries()).toEqual([started]);
    const result = confirm(undefined, ids);
    expect(result.success, result.error).toBe(true);
    expect(activeCount()).toBe(4);
    expect(summaries()).toHaveLength(2);
    expect(summaries()[1]).toMatchObject({
      summaryId: started.summaryId,
      sourceCost: started.sourceCost,
      recoveryOutcome: 'RECOVERED',
      energyActivation: {
        conditionMet: true,
        actualCount: 4,
        requestedCount: 4,
        basis: { kind: 'RECOVERED_LIVE_SCORE', matchesGroup: true, score: 6, threshold: 6 },
      },
    });
    expect(JSON.stringify(events())).not.toContain('private-energy');
    expect(views()).toHaveLength(1);
  });
});
