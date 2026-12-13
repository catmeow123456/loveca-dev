import { describe, expect, it } from 'vitest';
import { formatPublicBattleLogEvents } from '../../client/src/lib/publicBattleLogFormatter';
import {
  HONOKA_ON_ENTER_ABILITY_ID,
  KOTORI_ON_ENTER_ABILITY_ID,
  SP_BP1_007_ON_ENTER_ENERGY_ELEVEN_RECOVER_LIVE_ABILITY_ID,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionById } from '../../src/application/card-effects/definitions/lookup';
import { startConfirmOnlyPendingAbilityEffect } from '../../src/application/card-effects/runtime/active-effect';
import {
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
import {
  registerCards,
  updatePlayer,
  type PendingAbilityState,
} from '../../src/domain/entities/game';
import { addCardToStatefulZone, placeCardInSlot } from '../../src/domain/entities/zone';
import { createPublicObjectId } from '../../src/online/projector';
import { CardType, SlotPosition, ZoneType } from '../../src/shared/types/enums';
import {
  waitingRoomToHandLogCases,
  type RecoveryLogCase,
} from '../helpers/waiting-room-to-hand-log-cases';

const owner = 'p2';
const other = 'p1';
const formatOptions = {
  viewerSeat: 'FIRST' as const,
  getCardData: () => undefined,
  getSeatLabel: (seat: string) => seat,
};

function setup(
  row: RecoveryLogCase,
  options: { empty?: boolean; energy?: number; successes?: number; hiddenSource?: boolean } = {}
) {
  let now = 10_000;
  const session = createGameSession({ now: () => now });
  const initial = session.createGame('recover-log', other, 'P1', owner, 'P2');
  const definition = getCardAbilityDefinitionById(row.abilityId);
  function member(id: string, code = id, player = owner) {
    const data: MemberCardData = {
      cardCode: code,
      name: id,
      cardType: CardType.MEMBER,
      cost: 2,
      blade: 1,
      hearts: [],
      unitName: row.unitName,
      groupNames: ["μ's"],
    };
    return createCardInstance(data, player, id);
  }
  function live(id: string) {
    const data: LiveCardData = {
      cardCode: id,
      name: id,
      cardType: CardType.LIVE,
      score: 6,
      requirements: createHeartRequirement({}),
      groupNames: [row.target === '虹ヶ咲' ? '虹ヶ咲' : '蓮ノ空'],
    };
    return createCardInstance(data, owner, id);
  }
  const source = member('source', row.baseCardCode);
  const left = member('left');
  const right = member('right');
  const success = [live('success1'), live('success2')].slice(0, options.successes ?? 2);
  const energy = Array.from({ length: options.energy ?? 11 }, (_, i) =>
    createCardInstance(
      { cardCode: 'E', name: 'E', cardType: CardType.ENERGY },
      owner,
      'energy-' + i
    )
  );
  const otherHand = ['private-a', 'private-b', 'private-c'].map((id) => member(id, id, other));
  const target = row.target === 'member' || row.target === 'twoMembers' ? member : live;
  const waiting = options.empty ? [] : [target('chosen-a'), target('chosen-b'), target('unchosen')];
  const chosen = row.target === 'twoMembers' ? ['chosen-b', 'chosen-a'] : ['chosen-a'];
  const leftStage = row.sourceActionLabel === '离场';
  const registered = registerCards(initial, [
    source,
    left,
    right,
    ...success,
    ...energy,
    ...waiting,
    ...otherHand,
  ]);
  const state = updatePlayer(registered, other, (player) => ({
    ...player,
    hand: { ...player.hand, cardIds: otherHand.map((c) => c.instanceId) },
  }));
  const ready = updatePlayer(state, owner, (player) => {
    const slots = placeCardInSlot(
      placeCardInSlot(player.memberSlots, SlotPosition.LEFT, left.instanceId),
      SlotPosition.RIGHT,
      right.instanceId
    );
    return {
      ...player,
      memberSlots:
        leftStage || options.hiddenSource
          ? slots
          : placeCardInSlot(slots, SlotPosition.CENTER, source.instanceId),
      hand: { ...player.hand, cardIds: options.hiddenSource ? [source.instanceId] : [] },
      waitingRoom: {
        ...player.waitingRoom,
        cardIds: [
          ...waiting.map((c) => c.instanceId),
          ...(leftStage && !options.hiddenSource ? [source.instanceId] : []),
        ],
      },
      successZone: { ...player.successZone, cardIds: success.map((c) => c.instanceId) },
      energyZone: energy.reduce(
        (zone, card) => addCardToStatefulZone(zone, card.instanceId),
        player.energyZone
      ),
    };
  });
  const ability: PendingAbilityState = {
    id: `${row.abilityId}:${source.instanceId}:private-trigger`,
    abilityId: row.abilityId,
    controllerId: owner,
    sourceCardId: source.instanceId,
    sourceSlot: SlotPosition.CENTER,
    timingId: definition.triggerCondition!,
    eventIds: ['trigger'],
    mandatory: true,
    ...(leftStage ? { metadata: { toZone: ZoneType.WAITING_ROOM } } : {}),
  };
  // 从触发入队后的窗口开始，所有公开事件均由实际命令产生。
  session.restoreRuntimeState({
    authorityState: startConfirmOnlyPendingAbilityEffect(
      { ...ready, pendingAbilities: [ability] },
      { ability, effectText: definition.effectText, orderedResolution: false }
    ),
    currentPublicSeq: 0,
  });
  function confirm(ids: string[] = []) {
    return session.executeCommand(
      createConfirmEffectStepCommand(
        owner,
        session.state!.activeEffect!.id,
        ids.length === 1 ? ids[0] : undefined,
        undefined,
        undefined,
        undefined,
        ids.length > 1 ? ids : undefined
      )
    );
  }
  function advance() {
    const effect = session.state!.activeEffect!;
    now = effect.publicCardSelectionAutoAdvanceAt!;
    const result = session.executeCommand(
      createAutoAdvancePublicCardSelectionCommand(other, effect.id, now)
    );
    expect(result.success, result.error).toBe(true);
  }
  const events = () => session.getPublicEventsSince(0);
  const summaries = () => events().filter((event) => event.type === 'CardEffectSummary');
  const key = () => formatPublicBattleLogEvents(events(), { ...formatOptions, filter: 'KEY' });
  const begin = confirm();
  expect(begin.success, begin.error).toBe(true);
  return { session, chosen, confirm, advance, events, summaries, key };
}

describe('waiting room to hand public log', () => {
  it.each(waitingRoomToHandLogCases)(
    'links $baseCardCode $sourceActionLabel to the cards actually moved',
    (row) => {
      const { session, chosen, confirm, advance, events, summaries, key } = setup(row);
      const identity = {
        effectKind: 'RECOVER_FROM_WAITING_ROOM',
        actorSeat: 'SECOND',
        abilityId: row.abilityId,
        sourceActionLabel: row.sourceActionLabel,
        sourceCard: { cardCode: row.baseCardCode },
      };
      expect(summaries()).toMatchObject([
        { ...identity, summaryStatus: 'STARTED', recoveredCards: [], noRecoveredCards: false },
      ]);
      const started = summaries()[0]!;
      expect(started.summaryId).toBeTruthy();
      expect(JSON.stringify(events())).not.toMatch(/chosen-|unchosen|private-/);
      expect(key()[0]?.detail).toContain('等待确认');
      const selection = confirm(chosen);
      expect(selection.success, selection.error).toBe(true);
      expect(session.state!.activeEffect?.revealedCardIds).toEqual(chosen);
      expect(session.state!.players[1].hand.cardIds).toEqual([]);
      expect(summaries()).toEqual([started]);
      advance();
      const completed = summaries()[1]!;
      expect(summaries()).toHaveLength(2);
      expect(completed).toMatchObject({
        ...identity,
        summaryId: started.summaryId,
        summaryStatus: 'COMPLETED',
        recoveryOutcome: 'RECOVERED',
        recoveredCards: chosen.map((id) => ({
          publicObjectId: createPublicObjectId(id),
          cardCode: id,
        })),
        hiddenRecoveredCardCount: 0,
        noRecoveredCards: false,
      });
      expect(session.state!.players[1].hand.cardIds).toEqual(chosen);
      expect(JSON.stringify(events())).not.toMatch(/unchosen|private-/);
      const audit = session
        .getSealedAuditSince(0)
        .find((entry) => entry.type === 'EFFECT_STEP_CONFIRMED');
      expect(audit?.payload).toMatchObject({ effectId: `${row.abilityId}:source:private-trigger` });
      const moves = events().filter(
        (e) => e.type === 'CardMovedPublic' && e.from?.zone === ZoneType.WAITING_ROOM
      );
      expect(moves).toHaveLength(chosen.length);
      expect(completed.movementBatchId).toBeTruthy();
      for (const move of moves)
        expect(move).toMatchObject({ movementBatchId: completed.movementBatchId });
      expect(key().flatMap((i) => i.eventIds)).toEqual([completed.eventId]);
      expect(key()[0]?.effectSummary?.recoveredCards.map((c) => c.cardCode)).toEqual(chosen);
      const all = formatPublicBattleLogEvents(events(), { ...formatOptions, filter: 'ALL' });
      for (const move of moves) {
        const item = all.find((view) => view.eventIds.includes(move.eventId));
        expect(item?.actorLabel).toBe('后攻');
        expect(item?.title).toContain('后攻 从休息室');
      }
      expect(all.flatMap((i) => i.eventIds)).toEqual(
        expect.arrayContaining([
          started.eventId,
          completed.eventId,
          ...moves.map((move) => move.eventId),
        ])
      );
    }
  );

  const optional = waitingRoomToHandLogCases.find(
    (row) => row.abilityId === KOTORI_ON_ENTER_ABILITY_ID
  )!;
  const mandatory = waitingRoomToHandLogCases.find(
    (row) => row.abilityId === SP_BP1_007_ON_ENTER_ENERGY_ELEVEN_RECOVER_LIVE_ABILITY_ID
  )!;

  it.each([false, true])(
    'distinguishes skipping a choice from having no target (empty=%s)',
    (empty) => {
      const { confirm, summaries, key } = setup(optional, { empty });
      expect(confirm().success).toBe(true);
      expect(summaries()[1]).toMatchObject({
        summaryId: summaries()[0]?.summaryId,
        recoveryOutcome: empty ? 'NO_TARGET' : 'DECLINED',
        noRecoveredCards: true,
        recoveredCards: [],
      });
      expect(key()).toHaveLength(1);
      expect(key()[0]?.detail).toContain(empty ? '没有符合条件' : '选择不回收');
    }
  );

  it('reports a forced recovery without targets once and omits unmet conditions', () => {
    const { session, summaries } = setup(mandatory, { empty: true });
    expect(session.state!.activeEffect).toBeNull();
    expect(summaries()).toMatchObject([
      { summaryStatus: 'COMPLETED', recoveryOutcome: 'NO_TARGET', noRecoveredCards: true },
    ]);
    expect(setup(mandatory, { energy: 10 }).summaries()).toEqual([]);
    const conditional = waitingRoomToHandLogCases.find(
      (row) => row.abilityId === HONOKA_ON_ENTER_ABILITY_ID
    )!;
    const unmet = setup(conditional, { successes: 1 });
    expect(unmet.confirm().success).toBe(true);
    expect(unmet.summaries()).toEqual([]);
  });

  it('keeps one completed result after restoring the public display with an invalid target', () => {
    const { session, chosen, confirm, advance, events, summaries, key } = setup(mandatory);
    expect(confirm(['not-an-option']).success).toBe(false);
    expect(summaries()).toHaveLength(1);
    expect(confirm(chosen).success).toBe(true);
    const restored = updatePlayer(session.state!, owner, (player) => ({
      ...player,
      waitingRoom: {
        ...player.waitingRoom,
        cardIds: player.waitingRoom.cardIds.filter((id) => !chosen.includes(id)),
      },
      mainDeck: { ...player.mainDeck, cardIds: chosen },
    }));
    session.restoreRuntimeState({
      authorityState: restored,
      currentPublicSeq: session.getCurrentPublicEventSeq(),
      publicEvents: events(),
    });
    advance();
    expect(summaries()).toHaveLength(2);
    expect(summaries()[1]).toMatchObject({
      summaryId: summaries()[0]!.summaryId,
      recoveryOutcome: 'TARGET_INVALID',
      noRecoveredCards: true,
      recoveredCards: [],
    });
    expect(session.state!.players[1].hand.cardIds).toEqual([]);
    expect(key()).toHaveLength(1);
    expect(key()[0]?.detail).toContain('未加入手牌');
    expect(JSON.stringify(summaries())).not.toContain(chosen[0]);
  });

  it('does not leak an unavailable source through the ability ID', () => {
    const { events, confirm, advance, chosen, summaries } = setup(optional, { hiddenSource: true });
    expect(confirm(chosen).success).toBe(true);
    advance();
    expect(summaries()).toHaveLength(2);
    for (const summary of summaries()) {
      expect(summary).toMatchObject({ abilityId: 'RECOVER_FROM_WAITING_ROOM', sourceHidden: true });
      expect(summary.sourceCard).toBeUndefined();
    }
    expect(JSON.stringify(events())).not.toContain(optional.baseCardCode);
  });
});
