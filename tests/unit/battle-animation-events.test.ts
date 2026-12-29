import { describe, expect, it, vi } from 'vitest';
import {
  collectBattleAnimationAnchors,
  collectBattleObjectLocations,
  createBattleAnimationEventsFromViewDiff,
  createDiscardPresentationBatchEvent,
  findBattleObjectLocation,
  getDiscardPresentationBatchLayout,
  prepareBattleAnimationLayoutForViewDiff,
  type BattleAnimationEvent,
  type BattleAnimationAnchorMaps,
  type BattleAnimationRect,
} from '../../client/src/lib/battleAnimationEvents';
import {
  BATTLE_CARD_MOVE_DURATION_MS,
  createSequencedBattleAnimationEvents,
  DISCARD_PRESENTATION_REDUCED_MOTION_DURATION_MS,
  getBattleAnimationEventDurationMs,
  WAITING_ROOM_REVEAL_COLLECT_DURATION_MS,
  WAITING_ROOM_REVEAL_DURATION_MS,
  WAITING_ROOM_REVEAL_HOLD_DURATION_MS,
  WAITING_ROOM_REVEAL_MOVE_DURATION_MS,
} from '../../client/src/lib/battleAnimationSequencing';
import type {
  PlayerViewState,
  Seat,
  ViewCardObject,
  ViewZoneKey,
  ViewZoneState,
} from '../../src/online';
import { createPublicObjectId } from '../../src/online/projector';
import {
  CardType,
  GamePhase,
  OrientationState,
  SubPhase,
  ZoneType,
} from '../../src/shared/types/enums';

function rect(left: number, top: number): BattleAnimationRect {
  return { left, top, width: 50, height: 70 };
}

function cardObject(objectId: string, ownerSeat: Seat = 'FIRST'): ViewCardObject {
  return {
    publicObjectId: objectId,
    ownerSeat,
    controllerSeat: ownerSeat,
    cardType: CardType.MEMBER,
    surface: 'FRONT',
    orientation: OrientationState.ACTIVE,
    frontInfo: {
      cardCode: `CARD-${objectId}`,
      nameCn: objectId,
      nameJp: `${objectId}-jp`,
      cardType: CardType.MEMBER,
    },
  };
}

function backCardObject(objectId: string, ownerSeat: Seat = 'FIRST'): ViewCardObject {
  return {
    publicObjectId: objectId,
    ownerSeat,
    controllerSeat: ownerSeat,
    cardType: CardType.MEMBER,
    surface: 'BACK',
    orientation: OrientationState.ACTIVE,
  };
}

function zone(zone: ZoneType, state: Partial<ViewZoneState> = {}): ViewZoneState {
  return {
    zone,
    count: state.objectIds?.length ?? 0,
    ordered: true,
    ...state,
  };
}

function viewState({
  matchId = 'match-1',
  seq = 1,
  zones,
  objects,
}: {
  readonly matchId?: string;
  readonly seq?: number;
  readonly zones: Record<ViewZoneKey, ViewZoneState>;
  readonly objects: Record<string, ViewCardObject>;
}): PlayerViewState {
  return {
    match: {
      matchId,
      viewerSeat: 'FIRST',
      participants: {
        FIRST: { id: 'p1', name: 'first' },
        SECOND: { id: 'p2', name: 'second' },
      },
      turnCount: 1,
      phase: GamePhase.MAIN_PHASE,
      subPhase: SubPhase.NONE,
      activeSeat: 'FIRST',
      prioritySeat: 'FIRST',
      window: null,
      seq,
    },
    table: { zones },
    objects,
    permissions: { availableCommands: [] },
  };
}

function anchors(entries: readonly [string, BattleAnimationRect][]): BattleAnimationAnchorMaps {
  return {
    cards: new Map(entries),
    zones: new Map(),
  };
}

function fakeAnchorElement({
  objectId,
  left,
  top,
  imageSrc,
  ignored = false,
}: {
  readonly objectId: string;
  readonly left: number;
  readonly top: number;
  readonly imageSrc?: string;
  readonly ignored?: boolean;
}): HTMLElement {
  return {
    dataset: { objectId },
    id: '',
    getBoundingClientRect: () => ({ left, top, width: 50, height: 70 }),
    matches: () => false,
    closest: (selector: string) =>
      ignored && selector === '[data-battle-animation-ignore="true"]' ? ({} as Element) : null,
    querySelector: () => (imageSrc ? { currentSrc: imageSrc, src: imageSrc } : null),
  } as unknown as HTMLElement;
}

function fakeZoneElement({
  zoneId,
  animationZoneId,
  left,
  top,
  ignored = false,
}: {
  readonly zoneId?: string;
  readonly animationZoneId?: string;
  readonly left: number;
  readonly top: number;
  readonly ignored?: boolean;
}): HTMLElement {
  return {
    dataset: { zoneId, animationZoneId },
    id: zoneId ?? animationZoneId ?? '',
    getBoundingClientRect: () => ({ left, top, width: 50, height: 70 }),
    closest: (selector: string) =>
      ignored && selector === '[data-battle-animation-ignore="true"]' ? ({} as Element) : null,
  } as unknown as HTMLElement;
}

function withFakeDocument<T>(
  documentValue: Pick<Document, 'querySelectorAll'> & Partial<Pick<Document, 'getElementById'>>,
  run: () => T
): T {
  const originalDocument = globalThis.document;
  Object.defineProperty(globalThis, 'document', {
    value: documentValue,
    configurable: true,
  });
  try {
    return run();
  } finally {
    if (originalDocument === undefined) {
      delete (globalThis as { document?: Document }).document;
    } else {
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true,
      });
    }
  }
}

function moveEvent(
  objectId: string,
  fromZoneType: ZoneType,
  toZoneType: ZoneType
): Extract<BattleAnimationEvent, { kind: 'CARD_MOVE' }> {
  return {
    id: `move:${objectId}:${fromZoneType}->${toZoneType}`,
    kind: 'CARD_MOVE',
    render: {
      objectId,
      cardId: objectId.replace(/^obj_/, ''),
      fromSurface: 'BACK',
      toSurface: 'FRONT',
      surface: 'FRONT',
    },
    fromZoneType,
    toZoneType,
    fromRect: rect(0, 0),
    toRect: rect(100, 100),
  };
}

describe('battle animation events', () => {
  it('returns empty anchor maps when DOM anchors are absent', () => {
    const collectedAnchors = withFakeDocument(
      {
        querySelectorAll: () => [] as unknown as NodeListOf<HTMLElement>,
      },
      () => collectBattleAnimationAnchors()
    );

    expect(collectedAnchors.cards.size).toBe(0);
    expect(collectedAnchors.zones.size).toBe(0);
  });

  it('aligns DOM data object ids with projected public object ids', () => {
    const objectId = createPublicObjectId('card-1');
    const element = fakeAnchorElement({
      objectId,
      left: 12,
      top: 34,
      imageSrc: '/cards/card-1.webp',
    });
    const state = viewState({
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: [objectId] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {
        [objectId]: cardObject(objectId),
      },
    });

    const collectedAnchors = withFakeDocument(
      {
        querySelectorAll: (selector: string) =>
          selector === '[data-object-id]' ? ([element] as unknown as NodeListOf<HTMLElement>) : [],
      },
      () => collectBattleAnimationAnchors()
    );

    expect(collectedAnchors.cards.get(objectId)).toMatchObject({
      left: 12,
      top: 34,
      width: 50,
      height: 70,
      imageSrc: '/cards/card-1.webp',
    });
    expect(findBattleObjectLocation(state, objectId)?.key).toBe(`FIRST_HAND:list:0:${objectId}`);
  });

  it('ignores control-surface card anchors when collecting animation anchors', () => {
    const ignoredPanelCard = fakeAnchorElement({
      objectId: 'obj_a',
      left: 320,
      top: 220,
      ignored: true,
    });
    const tableCard = fakeAnchorElement({
      objectId: 'obj_a',
      left: 24,
      top: 460,
    });
    const ignoredPanelZone = fakeZoneElement({
      animationZoneId: 'seat-FIRST::main-deck',
      left: 300,
      top: 200,
      ignored: true,
    });
    const tableZone = fakeZoneElement({
      animationZoneId: 'seat-FIRST::main-deck',
      left: 740,
      top: 500,
    });

    const collectedAnchors = withFakeDocument(
      {
        querySelectorAll: (selector: string) => {
          if (selector === '[data-object-id]') {
            return [ignoredPanelCard, tableCard] as unknown as NodeListOf<HTMLElement>;
          }
          if (selector === '[data-animation-zone-id]') {
            return [ignoredPanelZone, tableZone] as unknown as NodeListOf<HTMLElement>;
          }
          return [] as unknown as NodeListOf<HTMLElement>;
        },
      },
      () => collectBattleAnimationAnchors()
    );

    expect(collectedAnchors.cards.get('obj_a')).toMatchObject({ left: 24, top: 460 });
    expect(collectedAnchors.zones.get('seat-FIRST::main-deck')).toMatchObject({
      left: 740,
      top: 500,
    });
  });

  it.each([0, 12])(
    'keeps scrolled hand sources outside a %ipx faded edge with their dimensions and pose',
    (fade) => {
      vi.stubGlobal('getComputedStyle', () => ({ transform: 'painted-transform' }));
      vi.stubGlobal(
        'DOMMatrixReadOnly',
        class {
          a = Math.cos((-5 * Math.PI) / 180);
          b = Math.sin((-5 * Math.PI) / 180);
        }
      );
      const elements = [-80, 180, 420].map((left, index) => {
        const element = fakeAnchorElement({ objectId: `obj_${index}`, left, top: 400 });
        return Object.assign(element, {
          offsetWidth: 48,
          offsetHeight: 67.2,
          closest: (selector: string) => {
            if (selector === '[data-hand-viewport]')
              return {
                getBoundingClientRect: () => ({ left: 100, right: 300 }),
                dataset: { handFadeStart: String(fade), handFadeEnd: String(fade) },
              };
            if (selector === '[data-hand-card-slot]')
              return { dataset: { handCardRotation: '-10' } };
            return null;
          },
        });
      });
      try {
        const collected = withFakeDocument(
          {
            querySelectorAll: (selector: string) =>
              selector === '[data-object-id]'
                ? (elements as unknown as NodeListOf<HTMLElement>)
                : ([] as unknown as NodeListOf<HTMLElement>),
          },
          collectBattleAnimationAnchors
        );
        expect([...collected.cards.values()]).toEqual([
          expect.objectContaining({ left: 100 + fade, width: 48, height: 67.2 }),
          expect.objectContaining({ left: 181, width: 48, height: 67.2 }),
          expect.objectContaining({ left: 252 - fade, width: 48, height: 67.2 }),
        ]);
        for (const card of collected.cards.values()) expect(card.rotation).toBeCloseTo(-5);
      } finally {
        vi.unstubAllGlobals();
      }
    }
  );

  it.each([
    [ZoneType.HAND, { left: 43.5, top: 60, width: 133, height: 95 }],
    [ZoneType.WAITING_ROOM, { left: 50.15, top: 64.75, width: 119.7, height: 85.5 }],
  ] as const)(
    'uses the resting LIVE print only when setting from hand (source %s)',
    (source, goal) => {
      const objectId = 'obj_live';
      const print = Object.assign(fakeAnchorElement({ objectId, left: 0, top: 0 }), {
        dataset: { objectId, cardSurface: '' },
        getBoundingClientRect: () => ({ left: 50.15, top: 64.75, width: 119.7, height: 85.5 }),
        closest: (selector: string) => (selector === '[data-battle-live-slot]' ? {} : null),
      });
      vi.stubGlobal('getComputedStyle', () => ({ width: '95px', height: '133px' }));
      try {
        const nextAnchors = withFakeDocument(
          {
            querySelectorAll: (selector: string) =>
              (selector === '[data-object-id]'
                ? [print]
                : []) as unknown as NodeListOf<HTMLElement>,
          },
          collectBattleAnimationAnchors
        );
        const state = (zoneType: ZoneType, seq: number) =>
          viewState({
            seq,
            zones: {
              [`FIRST_${zoneType}`]: zone(zoneType, { objectIds: [objectId] }),
            } as Record<ViewZoneKey, ViewZoneState>,
            objects: { [objectId]: cardObject(objectId) },
          });
        const [event] = createBattleAnimationEventsFromViewDiff({
          previousViewState: state(source, 1),
          nextViewState: state(ZoneType.LIVE_ZONE, 2),
          previousAnchors: anchors([[objectId, rect(200, 500)]]),
          nextAnchors,
        });
        expect(event).toMatchObject({ kind: 'CARD_MOVE', toRect: goal });
      } finally {
        vi.unstubAllGlobals();
      }
    }
  );

  it('collects object locations across lists, slots, overlays, and memberBelow', () => {
    const state = viewState({
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: ['obj_hand'] }),
        FIRST_MEMBER_LEFT: zone(ZoneType.MEMBER_SLOT, {
          slotMap: { LEFT: 'obj_slot' },
          overlays: { LEFT: ['obj_overlay_1', 'obj_overlay_2'] },
          memberBelow: { LEFT: ['obj_below'] },
        }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {
        obj_hand: cardObject('obj_hand'),
        obj_slot: cardObject('obj_slot'),
        obj_overlay_1: cardObject('obj_overlay_1'),
        obj_overlay_2: cardObject('obj_overlay_2'),
        obj_below: cardObject('obj_below'),
      },
    });

    const locations = collectBattleObjectLocations(state);
    expect(locations.get('obj_hand')?.key).toBe('FIRST_HAND:list:0:obj_hand');
    expect(locations.get('obj_slot')?.key).toBe('FIRST_MEMBER_LEFT:slot:LEFT');
    expect(locations.get('obj_overlay_2')?.key).toBe('FIRST_MEMBER_LEFT:overlay:LEFT:1');
    expect(findBattleObjectLocation(state, 'obj_below')?.key).toBe(
      'FIRST_MEMBER_LEFT:below:LEFT:0'
    );
  });

  it('creates a card move event when an object changes view location in the same match', () => {
    const previous = viewState({
      seq: 1,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: ['obj_a'] }),
        FIRST_MEMBER_LEFT: zone(ZoneType.MEMBER_SLOT, { slotMap: { LEFT: null } }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_a: cardObject('obj_a') },
    });
    const next = viewState({
      seq: 2,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: [] }),
        FIRST_MEMBER_LEFT: zone(ZoneType.MEMBER_SLOT, { slotMap: { LEFT: 'obj_a' } }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_a: cardObject('obj_a') },
    });

    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: anchors([['obj_a', rect(0, 0)]]),
      nextAnchors: anchors([['obj_a', rect(120, 20)]]),
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      id: 'move:2:obj_a:FIRST_HAND:list:0:obj_a->FIRST_MEMBER_LEFT:slot:LEFT',
      kind: 'CARD_MOVE',
      fromZoneType: ZoneType.HAND,
      toZoneType: ZoneType.MEMBER_SLOT,
    });
  });

  it('creates a main-deck-to-hand move from the scoped deck anchor when the deck card is not rendered', () => {
    const previous = viewState({
      seq: 10,
      zones: {
        FIRST_MAIN_DECK: zone(ZoneType.MAIN_DECK, { objectIds: ['obj_drawn', 'obj_rest'] }),
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: [] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {
        obj_drawn: backCardObject('obj_drawn'),
        obj_rest: backCardObject('obj_rest'),
      },
    });
    const next = viewState({
      seq: 11,
      zones: {
        FIRST_MAIN_DECK: zone(ZoneType.MAIN_DECK, { objectIds: ['obj_rest'] }),
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: ['obj_drawn'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {
        obj_drawn: cardObject('obj_drawn'),
        obj_rest: backCardObject('obj_rest'),
      },
    });

    const deckRect = rect(720, 480);
    const handRect = rect(360, 620);
    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: {
        cards: new Map(),
        zones: new Map([['seat-FIRST::main-deck', deckRect]]),
      },
      nextAnchors: {
        cards: new Map([['obj_drawn', handRect]]),
        zones: new Map(),
      },
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: 'CARD_MOVE',
      fromZoneType: ZoneType.MAIN_DECK,
      toZoneType: ZoneType.HAND,
      fromRect: deckRect,
      toRect: handRect,
      render: {
        objectId: 'obj_drawn',
        fromSurface: 'BACK',
        toSurface: 'FRONT',
        surface: 'FRONT',
      },
    });
  });

  it('creates a hand-to-main-deck move to the scoped deck anchor for deck-bottom placement', () => {
    const previous = viewState({
      seq: 12,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: ['obj_keep', 'obj_bottom'] }),
        FIRST_MAIN_DECK: zone(ZoneType.MAIN_DECK, { objectIds: ['obj_top'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {
        obj_keep: cardObject('obj_keep'),
        obj_bottom: cardObject('obj_bottom'),
        obj_top: backCardObject('obj_top'),
      },
    });
    const next = viewState({
      seq: 13,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: ['obj_keep'] }),
        FIRST_MAIN_DECK: zone(ZoneType.MAIN_DECK, { objectIds: ['obj_top', 'obj_bottom'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {
        obj_keep: cardObject('obj_keep'),
        obj_bottom: backCardObject('obj_bottom'),
        obj_top: backCardObject('obj_top'),
      },
    });

    const handRect = rect(360, 620);
    const deckRect = rect(720, 480);
    const misleadingNextCardRect = rect(96, 128);
    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: {
        cards: new Map([['obj_bottom', handRect]]),
        zones: new Map(),
      },
      nextAnchors: {
        cards: new Map([
          ['obj_top', rect(724, 484)],
          ['obj_bottom', misleadingNextCardRect],
        ]),
        zones: new Map([['seat-FIRST::main-deck', deckRect]]),
      },
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: 'CARD_MOVE',
      fromZoneType: ZoneType.HAND,
      toZoneType: ZoneType.MAIN_DECK,
      fromRect: handRect,
      toRect: deckRect,
      render: {
        objectId: 'obj_bottom',
        fromSurface: 'FRONT',
        toSurface: 'BACK',
        surface: 'BACK',
        cardCode: undefined,
      },
    });
  });

  it('does not animate across match changes', () => {
    const previous = viewState({
      matchId: 'old',
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: ['obj_a'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_a: cardObject('obj_a') },
    });
    const next = viewState({
      matchId: 'new',
      seq: 2,
      zones: {
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds: ['obj_a'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_a: cardObject('obj_a') },
    });

    expect(
      createBattleAnimationEventsFromViewDiff({
        previousViewState: previous,
        nextViewState: next,
        previousAnchors: anchors([['obj_a', rect(0, 0)]]),
        nextAnchors: anchors([['obj_a', rect(100, 100)]]),
      })
    ).toEqual([]);
  });

  it('scrolls inspection zone to newly added cards before collecting next anchors', () => {
    const previous = viewState({
      zones: {
        FIRST_INSPECTION_ZONE: zone(ZoneType.INSPECTION_ZONE, { objectIds: ['obj_old'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_old: cardObject('obj_old') },
    });
    const next = viewState({
      seq: 2,
      zones: {
        FIRST_INSPECTION_ZONE: zone(ZoneType.INSPECTION_ZONE, {
          objectIds: ['obj_old', 'obj_new'],
        }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {
        obj_old: cardObject('obj_old'),
        obj_new: cardObject('obj_new'),
      },
    });
    const inspectionElement = {
      scrollWidth: 320,
      clientWidth: 120,
      scrollLeft: 0,
    } as HTMLElement;

    withFakeDocument(
      {
        querySelectorAll: () => [] as unknown as NodeListOf<HTMLElement>,
        getElementById: (id: string) =>
          id === 'seat-FIRST::inspection-zone' ? inspectionElement : null,
      },
      () =>
        prepareBattleAnimationLayoutForViewDiff({
          previousViewState: previous,
          nextViewState: next,
        })
    );

    expect(inspectionElement.scrollLeft).toBe(200);
  });

  it('does not scroll inspection zone across match changes', () => {
    const previous = viewState({
      matchId: 'old',
      zones: {
        FIRST_INSPECTION_ZONE: zone(ZoneType.INSPECTION_ZONE, { objectIds: [] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {},
    });
    const next = viewState({
      matchId: 'new',
      seq: 2,
      zones: {
        FIRST_INSPECTION_ZONE: zone(ZoneType.INSPECTION_ZONE, { objectIds: ['obj_new'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_new: cardObject('obj_new') },
    });
    const inspectionElement = {
      scrollWidth: 320,
      clientWidth: 120,
      scrollLeft: 0,
    } as HTMLElement;

    withFakeDocument(
      {
        querySelectorAll: () => [] as unknown as NodeListOf<HTMLElement>,
        getElementById: (id: string) =>
          id === 'seat-FIRST::inspection-zone' ? inspectionElement : null,
      },
      () =>
        prepareBattleAnimationLayoutForViewDiff({
          previousViewState: previous,
          nextViewState: next,
        })
    );

    expect(inspectionElement.scrollLeft).toBe(0);
  });

  it('falls back to zone pulses when too many cards move at once', () => {
    const objectIds = Array.from({ length: 9 }, (_, index) => `obj_${index}`);
    const objects = Object.fromEntries(
      objectIds.map((objectId) => [objectId, cardObject(objectId)])
    );
    const previous = viewState({
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds }),
        FIRST_ENERGY_ZONE: zone(ZoneType.ENERGY_ZONE, { objectIds: [] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects,
    });
    const next = viewState({
      seq: 3,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: [] }),
        FIRST_ENERGY_ZONE: zone(ZoneType.ENERGY_ZONE, { objectIds }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects,
    });

    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: anchors(objectIds.map((objectId, index) => [objectId, rect(index * 4, 0)])),
      nextAnchors: anchors(
        objectIds.map((objectId, index) => [objectId, rect(100 + index * 4, 80)])
      ),
    });

    expect(events.length).toBeGreaterThan(0);
    expect(events.length).toBeLessThanOrEqual(4);
    expect(events.every((event) => event.kind === 'ZONE_PULSE')).toBe(true);
  });

  it('marks a single visible hand card entering waiting room for reveal presentation', () => {
    const previous = viewState({
      seq: 3,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: ['obj_a'] }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds: [] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_a: cardObject('obj_a') },
    });
    const next = viewState({
      seq: 4,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: [] }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds: ['obj_a'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_a: cardObject('obj_a') },
    });

    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: anchors([['obj_a', rect(0, 0)]]),
      nextAnchors: {
        cards: new Map([['obj_a', rect(400, 80)]]),
        zones: new Map([['seat-FIRST::waiting-room', rect(400, 80)]]),
      },
      enableWaitingRoomRevealFallback: true,
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: 'DISCARD_PRESENTATION_BATCH',
      toSeat: 'FIRST',
      toZoneKey: 'FIRST_WAITING_ROOM',
      cards: [
        {
          render: {
            surface: 'FRONT',
            cardCode: 'CARD-obj_a',
            name: 'obj_a',
          },
        },
      ],
    });
  });

  it('leaves public hand discards to the public-event queue when fallback is disabled', () => {
    const previous = viewState({
      seq: 3,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: ['obj_a'] }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds: [] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_a: cardObject('obj_a') },
    });
    const next = viewState({
      seq: 4,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: [] }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds: ['obj_a'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_a: cardObject('obj_a') },
    });

    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: anchors([['obj_a', rect(0, 0)]]),
      nextAnchors: {
        cards: new Map([['obj_a', rect(400, 80)]]),
        zones: new Map([['seat-FIRST::waiting-room', rect(400, 80)]]),
      },
    });

    expect(events).toEqual([]);
  });

  it('keeps multiple hand discards in one presentation batch instead of degrading them', () => {
    const objectIds = ['obj_a', 'obj_b', 'obj_c'];
    const objects = Object.fromEntries(
      objectIds.map((objectId) => [objectId, cardObject(objectId)])
    );
    const previous = viewState({
      seq: 5,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds: [] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects,
    });
    const next = viewState({
      seq: 6,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: [] }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects,
    });

    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: anchors(objectIds.map((objectId, index) => [objectId, rect(index * 60, 0)])),
      nextAnchors: {
        cards: new Map(objectIds.map((objectId) => [objectId, rect(400, 80)])),
        zones: new Map([['seat-FIRST::waiting-room', rect(400, 80)]]),
      },
      enableWaitingRoomRevealFallback: true,
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: 'DISCARD_PRESENTATION_BATCH',
      toSeat: 'FIRST',
    });
    expect(events[0]?.kind === 'DISCARD_PRESENTATION_BATCH' && events[0].cards).toHaveLength(3);
  });

  it('does not reveal hidden card metadata when a back object moves to waiting room', () => {
    const previous = viewState({
      seq: 3,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: ['obj_hidden'] }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds: [] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_hidden: backCardObject('obj_hidden') },
    });
    const next = viewState({
      seq: 4,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: [] }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds: ['obj_hidden'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_hidden: backCardObject('obj_hidden') },
    });

    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: {
        cards: new Map([['obj_hidden', { ...rect(0, 0), imageSrc: '/cards/secret.webp' }]]),
        zones: new Map(),
      },
      nextAnchors: {
        cards: new Map([['obj_hidden', { ...rect(400, 80), imageSrc: '/cards/secret.webp' }]]),
        zones: new Map([['seat-FIRST::waiting-room', rect(400, 80)]]),
      },
      enableWaitingRoomRevealFallback: true,
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: 'CARD_MOVE',
      render: {
        surface: 'BACK',
        cardCode: undefined,
        name: undefined,
        imageSrc: undefined,
      },
    });
    expect(events[0]).not.toMatchObject({ presentation: 'WAITING_ROOM_REVEAL' });
  });

  it('builds a public-event-ready batch and rejects hidden or duplicate candidates', () => {
    const batch = createDiscardPresentationBatchEvent({
      id: 'discard:event-10',
      toSeat: 'SECOND',
      toZoneKey: 'SECOND_WAITING_ROOM',
      toRect: rect(420, 40),
      cards: [
        {
          render: {
            objectId: 'obj_public',
            cardId: 'public',
            fromSurface: 'BACK',
            toSurface: 'FRONT',
            surface: 'FRONT',
            cardCode: 'CARD-PUBLIC',
          },
          fromRect: rect(120, 20),
        },
        {
          render: {
            objectId: 'obj_public',
            cardId: 'public',
            fromSurface: 'BACK',
            toSurface: 'FRONT',
            surface: 'FRONT',
            cardCode: 'CARD-PUBLIC',
          },
          fromRect: rect(120, 20),
        },
        {
          render: {
            objectId: 'obj_hidden',
            cardId: 'hidden',
            fromSurface: 'BACK',
            toSurface: 'BACK',
            surface: 'BACK',
          },
          fromRect: rect(120, 20),
        },
      ],
    });

    expect(batch).toMatchObject({
      id: 'discard:event-10',
      kind: 'DISCARD_PRESENTATION_BATCH',
      toSeat: 'SECOND',
      cards: [{ render: { objectId: 'obj_public', cardCode: 'CARD-PUBLIC' } }],
    });
  });

  it('uses single, fan, and compact grid layouts within the viewport', () => {
    const toRect = rect(330, 620);
    const single = getDiscardPresentationBatchLayout({
      count: 1,
      toRect,
      toSeat: 'FIRST',
      viewportWidth: 390,
      viewportHeight: 844,
    });
    const fan = getDiscardPresentationBatchLayout({
      count: 4,
      toRect,
      toSeat: 'FIRST',
      viewportWidth: 390,
      viewportHeight: 844,
    });
    const grid = getDiscardPresentationBatchLayout({
      count: 7,
      toRect,
      toSeat: 'FIRST',
      viewportWidth: 390,
      viewportHeight: 844,
    });

    expect(single.mode).toBe('SINGLE');
    expect(fan.mode).toBe('FAN');
    expect(grid.mode).toBe('GRID');
    expect(single.cards).toHaveLength(1);
    expect(fan.cards).toHaveLength(4);
    expect(grid.cards).toHaveLength(7);
    for (const layout of [single, fan, grid]) {
      expect(layout.bounds.left).toBeGreaterThanOrEqual(8);
      expect(layout.bounds.top).toBeGreaterThanOrEqual(8);
      expect(layout.bounds.left + layout.bounds.width).toBeLessThanOrEqual(382);
      expect(layout.bounds.top + layout.bounds.height).toBeLessThanOrEqual(836);
    }
    expect(new Set(fan.cards.map((card) => card.rotation)).size).toBeGreaterThan(1);
    expect(grid.cards.every((card) => card.rotation === 0)).toBe(true);
  });

  it('does not create long-distance card move events for main deck inspection', () => {
    const previous = viewState({
      seq: 4,
      zones: {
        FIRST_MAIN_DECK: zone(ZoneType.MAIN_DECK, { objectIds: ['obj_top'] }),
        FIRST_INSPECTION_ZONE: zone(ZoneType.INSPECTION_ZONE, { objectIds: [] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_top: cardObject('obj_top') },
    });
    const next = viewState({
      seq: 5,
      zones: {
        FIRST_MAIN_DECK: zone(ZoneType.MAIN_DECK, { objectIds: [] }),
        FIRST_INSPECTION_ZONE: zone(ZoneType.INSPECTION_ZONE, { objectIds: ['obj_top'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: { obj_top: cardObject('obj_top') },
    });

    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: anchors([['obj_top', rect(0, 0)]]),
      nextAnchors: anchors([['obj_top', rect(100, 100)]]),
    });

    expect(events).toEqual([]);
  });

  it('uses zone pulse instead of card move when a stacked member card changes location', () => {
    const previous = viewState({
      seq: 6,
      zones: {
        FIRST_MEMBER_LEFT: zone(ZoneType.MEMBER_SLOT, {
          slotMap: { LEFT: 'obj_member' },
          memberBelow: { LEFT: ['obj_below'] },
        }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds: [] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {
        obj_member: cardObject('obj_member'),
        obj_below: cardObject('obj_below'),
      },
    });
    const next = viewState({
      seq: 7,
      zones: {
        FIRST_MEMBER_LEFT: zone(ZoneType.MEMBER_SLOT, {
          slotMap: { LEFT: 'obj_member' },
          memberBelow: { LEFT: [] },
        }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds: ['obj_below'] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {
        obj_member: cardObject('obj_member'),
        obj_below: cardObject('obj_below'),
      },
    });

    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: anchors([['obj_below', rect(0, 0)]]),
      nextAnchors: anchors([['obj_below', rect(100, 100)]]),
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: 'ZONE_PULSE',
      id: 'pulse:7:stack:seat-FIRST::waiting-room',
    });
  });

  it('does not occlude hand cards that only shift index after another hand card leaves', () => {
    const previous = viewState({
      seq: 8,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: ['obj_a', 'obj_b', 'obj_c'] }),
        FIRST_MEMBER_LEFT: zone(ZoneType.MEMBER_SLOT, { slotMap: { LEFT: null } }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {
        obj_a: cardObject('obj_a'),
        obj_b: cardObject('obj_b'),
        obj_c: cardObject('obj_c'),
      },
    });
    const next = viewState({
      seq: 9,
      zones: {
        FIRST_HAND: zone(ZoneType.HAND, { objectIds: ['obj_b', 'obj_c'] }),
        FIRST_MEMBER_LEFT: zone(ZoneType.MEMBER_SLOT, { slotMap: { LEFT: 'obj_a' } }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects: {
        obj_a: cardObject('obj_a'),
        obj_b: cardObject('obj_b'),
        obj_c: cardObject('obj_c'),
      },
    });

    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: anchors([
        ['obj_a', rect(0, 0)],
        ['obj_b', rect(60, 0)],
        ['obj_c', rect(120, 0)],
      ]),
      nextAnchors: anchors([
        ['obj_a', rect(300, 80)],
        ['obj_b', rect(0, 0)],
        ['obj_c', rect(60, 0)],
      ]),
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: 'CARD_MOVE',
      render: { objectId: 'obj_a' },
    });
  });

  it('uses one zone pulse when inspection cleanup moves multiple cards to waiting room', () => {
    const objectIds = ['obj_reveal_1', 'obj_reveal_2', 'obj_reveal_3'];
    const objects = Object.fromEntries(
      objectIds.map((objectId) => [objectId, cardObject(objectId)])
    );
    const previous = viewState({
      seq: 10,
      zones: {
        FIRST_INSPECTION_ZONE: zone(ZoneType.INSPECTION_ZONE, { objectIds }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds: [] }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects,
    });
    const next = viewState({
      seq: 11,
      zones: {
        FIRST_INSPECTION_ZONE: zone(ZoneType.INSPECTION_ZONE, { objectIds: [] }),
        FIRST_WAITING_ROOM: zone(ZoneType.WAITING_ROOM, { objectIds }),
      } as Record<ViewZoneKey, ViewZoneState>,
      objects,
    });

    const events = createBattleAnimationEventsFromViewDiff({
      previousViewState: previous,
      nextViewState: next,
      previousAnchors: anchors(objectIds.map((objectId, index) => [objectId, rect(index * 60, 0)])),
      nextAnchors: {
        cards: new Map(objectIds.map((objectId, index) => [objectId, rect(400 + index, 80)])),
        zones: new Map([['seat-FIRST::waiting-room', rect(400, 80)]]),
      },
    });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      kind: 'ZONE_PULSE',
      id: 'pulse:11:inspection-cleanup:seat-FIRST::waiting-room',
    });
  });

  it('delays ordinary follow-up moves after a stage entry move', () => {
    const stageEntry = moveEvent('obj_member', ZoneType.HAND, ZoneType.MEMBER_SLOT);
    const waitingRoomMove = moveEvent('obj_cost_card', ZoneType.HAND, ZoneType.WAITING_ROOM);

    const scheduledEvents = createSequencedBattleAnimationEvents([stageEntry, waitingRoomMove]);

    expect(scheduledEvents.find((scheduled) => scheduled.event.id === stageEntry.id)?.delayMs).toBe(
      0
    );
    const waitingRoomDelay = scheduledEvents.find(
      (scheduled) => scheduled.event.id === waitingRoomMove.id
    )?.delayMs;
    expect(waitingRoomDelay).toBeGreaterThan(0);
  });

  it('uses longer duration for waiting room reveal moves', () => {
    expect(WAITING_ROOM_REVEAL_MOVE_DURATION_MS).toBe(300);
    expect(WAITING_ROOM_REVEAL_HOLD_DURATION_MS).toBe(720);
    expect(WAITING_ROOM_REVEAL_COLLECT_DURATION_MS).toBe(160);
    expect(WAITING_ROOM_REVEAL_DURATION_MS).toBe(1_180);
    expect(DISCARD_PRESENTATION_REDUCED_MOTION_DURATION_MS).toBe(800);

    const defaultMove = moveEvent('obj_default', ZoneType.HAND, ZoneType.WAITING_ROOM);
    const revealMove: Extract<BattleAnimationEvent, { kind: 'CARD_MOVE' }> = {
      ...defaultMove,
      id: 'move:reveal',
      presentation: 'WAITING_ROOM_REVEAL',
      toSeat: 'FIRST',
      toZoneKey: 'FIRST_WAITING_ROOM',
    };

    expect(getBattleAnimationEventDurationMs(defaultMove)).toBe(BATTLE_CARD_MOVE_DURATION_MS);
    expect(getBattleAnimationEventDurationMs(revealMove)).toBe(WAITING_ROOM_REVEAL_DURATION_MS);
    expect(getBattleAnimationEventDurationMs(revealMove)).toBeGreaterThan(
      getBattleAnimationEventDurationMs(defaultMove)
    );

    const batch = createDiscardPresentationBatchEvent({
      id: 'discard:duration',
      toSeat: 'FIRST',
      toRect: rect(100, 100),
      cards: [
        {
          render: {
            objectId: 'obj_discard',
            cardId: 'discard',
            fromSurface: 'FRONT',
            toSurface: 'FRONT',
            surface: 'FRONT',
            cardCode: 'CARD-DISCARD',
          },
          fromRect: rect(0, 0),
        },
      ],
    });
    expect(batch).not.toBeNull();
    expect(getBattleAnimationEventDurationMs(batch!)).toBe(WAITING_ROOM_REVEAL_DURATION_MS);
    expect(getBattleAnimationEventDurationMs(batch!, true)).toBe(
      DISCARD_PRESENTATION_REDUCED_MOTION_DURATION_MS
    );
  });
});
