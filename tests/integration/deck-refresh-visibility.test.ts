import { describe, expect, it } from 'vitest';
import {
  createDrawCardToHandCommand,
  createOpenInspectionCommand,
  createPlayMemberToSlotCommand,
  createRevealInspectedCardCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { updatePlayer } from '../../src/domain/entities/game';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import { createPublicObjectId, projectPlayerViewState } from '../../src/online/projector';
import {
  FaceState,
  GamePhase,
  OrientationState,
  SlotPosition,
  ZoneType,
} from '../../src/shared/types/enums';
import { expectInspectionView } from '../helpers/inspection-view';
import { gameWith, hand, live, member, P1, P2 } from '../helpers/modifier-workflow-fixtures';

function setup() {
  const cards = [live('known-live'), member('known-member'), member('known-other')];
  const state = updatePlayer(gameWith(cards), P1, (player) => ({
    ...player,
    waitingRoom: { ...player.waitingRoom, cardIds: cards.map((card) => card.instanceId) },
  }));
  const session = createGameSession();
  session.restoreRuntimeState({
    authorityState: {
      ...state,
      currentPhase: GamePhase.MAIN_PHASE,
      isStarted: true,
      manualOperationMode: 'FREE',
    },
    currentPublicSeq: 0,
  });
  return session;
}

describe('visibility across a rule refresh', () => {
  it('keeps the draw private, even on reconnect, without disclosing the order or types of the remaining cards', () => {
    const session = setup();
    const before = session.getPlayerViewState(P2)!;
    expect(before.table.zones.FIRST_WAITING_ROOM.objectIds).toHaveLength(3);
    const draw = session.executeCommand(createDrawCardToHandCommand(P1));
    expect(draw.success, draw.error).toBe(true);
    const player = session.state!.players[0];
    const [taken] = player.hand.cardIds;
    expect(player.mainDeck.cardIds).toHaveLength(2);
    const events = session.getPublicEventsSince(0);
    expect(events.filter((e) => e.type === 'DeckRefreshed')).toMatchObject([
      { ownerSeat: 'FIRST', movedCount: 3, mainDeckCountAfter: 3 },
    ]);
    expect(JSON.stringify(events)).not.toContain('known-');
    expect(session.getPrivateEventsSince(P1, 0)).toContainEqual(
      expect.objectContaining({ type: 'DRAW_RESOLVED', payload: { cardIds: [taken], count: 1 } })
    );
    expect(session.getPrivateEventsSince(P2, 0)).toEqual([]);
    const seq = session.getCurrentPublicEventSeq();
    const other = session.getPlayerRecoveryFrame(P2, seq)!.playerViewState;
    expect(other.table.zones.FIRST_HAND.count).toBe(1);
    expect(JSON.stringify(other)).not.toContain('known-');
    const own = session.getPlayerRecoveryFrame(P1, seq)!.playerViewState;
    expect(own.objects[createPublicObjectId(taken!)]?.surface).toBe('FRONT');
    const backs = own.table.zones.FIRST_MAIN_DECK.objectIds!;
    expect(new Set(backs).size).toBe(2);
    for (const id of backs) {
      expect(id).not.toContain('known-');
      expect(own.objects[id]?.surface).toBe('BACK');
      expect(own.objects[id]?.cardType).toBeUndefined();
      expect(own.objects[id]?.frontInfo).toBeUndefined();
    }
    expect(session.executeCommand(createDrawCardToHandCommand(P1)).success).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toEqual([taken, player.mainDeck.cardIds[0]]);
  });

  it('hides the old identity in ordinary inspection, then exposes just the explicitly revealed card', () => {
    const session = setup();
    const open = session.executeCommand(createOpenInspectionCommand(P1, ZoneType.MAIN_DECK, 2));
    expect(open.success, open.error).toBe(true);
    const ids = session.state!.inspectionZone.cardIds;
    expect(ids).toHaveLength(2);
    const events = session.getPublicEventsSince(0);
    expect(JSON.stringify(events)).not.toContain('known-');
    expect(events.filter((e) => e.type === 'CardMovedPublic')).toHaveLength(2);
    expectInspectionView(session.getPlayerViewState(P1)!, ids);
    expectInspectionView(session.getPlayerViewState(P2)!, ids);
    const before = session.getCurrentPublicEventSeq();
    expect(session.executeCommand(createRevealInspectedCardCommand(P1, ids[0]!)).success).toBe(
      true
    );
    expectInspectionView(session.getPlayerViewState(P2)!, ids, [ids[0]!]);
    const after = JSON.stringify(session.getPublicEventsSince(before));
    expect(after).toContain(createPublicObjectId(ids[0]!));
    expect(after).not.toContain(createPublicObjectId(ids[1]!));
  });

  it('counts the entire private inspection when only part of it comes from the refresh', () => {
    const source = member('LL-bp8-001-SEC', 'source', P1, { cost: 0 });
    const top = member('prior');
    const waiting = Array.from({ length: 7 }, (_, i) => member(`known-${i}`));
    const game = hand(gameWith([source, top, ...waiting]), [source]);
    const state = updatePlayer(game, P1, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: [top.instanceId] },
      waitingRoom: { ...p.waitingRoom, cardIds: waiting.map((card) => card.instanceId) },
    }));
    const session = createGameSession();
    session.restoreRuntimeState({
      authorityState: {
        ...state,
        isStarted: true,
        currentPhase: GamePhase.MAIN_PHASE,
        turnCount: 2,
      },
      currentPublicSeq: 0,
    });
    const play = session.executeCommand(
      createPlayMemberToSlotCommand(P1, source.instanceId, SlotPosition.CENTER)
    );
    expect(play.success, play.error).toBe(true);
    const inspected = session.state!.inspectionZone.cardIds;
    expect(inspected).toHaveLength(6);
    expect(inspected[0]).toBe(top.instanceId);
    expectInspectionView(session.getPlayerViewState(P1)!, inspected);
    expectInspectionView(session.getPlayerViewState(P2)!, inspected);
    const events = session.getPublicEventsSince(0);
    expect(JSON.stringify(events)).not.toContain('known-');
    const counts = events.flatMap((e) =>
      e.type === 'CardMovedPublic' &&
      e.from?.zone === ZoneType.MAIN_DECK &&
      e.to?.zone === ZoneType.INSPECTION_ZONE &&
      !e.card
        ? [e.count ?? 0]
        : []
    );
    expect(counts.reduce((total, n) => total + n, 0)).toBe(inspected.length);
  });

  it('does not restore a known identifier on an unrevealed LIVE or resolution card after the refresh turn', () => {
    const session = setup();
    expect(session.executeCommand(createDrawCardToHandCommand(P1)).success).toBe(true);
    const after = session.state!;
    const staged = updatePlayer(after, P1, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: [] },
      hand: { ...p.hand, cardIds: ['known-other'] },
      liveZone: addCardToStatefulZone(p.liveZone, 'known-live', {
        orientation: OrientationState.ACTIVE,
        face: FaceState.FACE_DOWN,
      }),
    }));
    const next = {
      ...staged,
      turnCount: after.turnCount + 1,
      resolutionZone: { ...staged.resolutionZone, cardIds: ['known-member'] },
    };
    const view = projectPlayerViewState(next, P2);
    expect(JSON.stringify(view)).not.toContain('known-');
    for (const zone of [
      view.table.zones.FIRST_LIVE_ZONE,
      view.table.zones.SHARED_RESOLUTION_ZONE,
    ]) {
      expect(zone.objectIds).toHaveLength(1);
      expect(view.objects[zone.objectIds![0]!]!.surface).toBe('BACK');
    }
    const own = projectPlayerViewState(next, P1);
    for (const id of ['known-live', 'known-member'])
      expect(own.objects[createPublicObjectId(id)]?.surface).toBe('FRONT');
  });
});
