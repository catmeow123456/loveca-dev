import type { PlayerViewState } from '@game/online';
import { OrientationState, ZoneType } from '@game/shared/types/enums';
import type { PublicDiscardRevealBatch } from './publicDiscardRevealQueue';
import {
  getCareEffectCues,
  getKotoriSecSourceId,
  getVisibleKotoriKeep,
} from './kotoriAyumuEffects';
import type {
  BattleAnimationAnchorMaps,
  DiscardPresentationBatchLayout,
  BattleAnimationEvent,
  BattleAnimationRect,
} from './battleAnimationEvents';

export type CareMovementKind = 'KOTORI_KEEP' | 'AYUMU_GIVE' | 'AYUMU_RETURN' | 'AYUMU_DRAW';
export const CARE_MOVE_MS: Record<CareMovementKind, number> = {
  KOTORI_KEEP: 720,
  AYUMU_GIVE: 720,
  AYUMU_RETURN: 680,
  AYUMU_DRAW: 360,
};
export interface CareWindowGate {
  eventId: string;
  kotoriSecSourceId?: string;
  effectId: string;
  stepId: string;
  ownerSeat: 'FIRST' | 'SECOND';
  fromSeq: number;
  toSeq: number;
  kind: 'KOTORI_INSPECT' | 'AYUMU_RETURN';
}
export function getCareWindowGate(
  before: PlayerViewState | null,
  after: PlayerViewState | null,
  publicRange?: Pick<CareWindowGate, 'fromSeq' | 'toSeq'>
): CareWindowGate | null {
  const cue = getCareEffectCues(before, after).find(
    (c) => c.kind === 'KOTORI_INSPECT' || c.kind === 'AYUMU_RETURN'
  );
  if (!cue || !after?.activeEffect || !before) return null;
  return {
    eventId: `care-window:${cue.key}`,
    ...(cue.kind === 'KOTORI_INSPECT' && {
      kotoriSecSourceId: getKotoriSecSourceId(after, cue.sourceId),
    }),
    effectId: after.activeEffect.id,
    stepId: after.activeEffect.stepId,
    ownerSeat: cue.ownerSeat,
    // A remote view's revision advances per snapshot, not per public event.
    // The table supplies both public watermarks. Standalone local projections
    // may already use their public event sequence as the view revision.
    fromSeq: publicRange?.fromSeq ?? before.match.seq,
    toSeq: publicRange?.toSeq ?? after.match.seq,
    kind: cue.kind as CareWindowGate['kind'],
  };
}
/** Late log slices still have to fall inside the original payment window. */
export function matchesCareDiscardGate(
  gate: CareWindowGate | null,
  batch: PublicDiscardRevealBatch
): boolean {
  return (
    gate?.kind === 'KOTORI_INSPECT' &&
    batch.ownerSeat === gate.ownerSeat &&
    batch.firstSeq > gate.fromSeq &&
    batch.lastSeq <= gate.toSeq
  );
}
export function getKotoriRibbonLayout(
  layout: DiscardPresentationBatchLayout,
  w: number,
  h: number
) {
  if (layout.mode !== 'SINGLE') return layout;
  const { bounds: b } = layout;
  const width = Math.min(b.width * (w < 660 ? 1.02 : 1.134), w * 0.268, h * 0.176);
  const height = width * 1.4;
  // Room on the outside for the wings. Centre the stock label on the card.
  const margin = width * 1.06 + 7;
  const left = Math.min(w - width - margin, Math.max(margin, b.left + (b.width - width) * 0.5));
  const top = Math.max(
    Math.min(h * 0.31, 129),
    Math.min(h - height - 14, b.top + (b.height - height) * 0.5)
  );
  const bounds = { left, top, width, height };
  return { ...layout, bounds, cards: [{ ...bounds, rotation: 0 }] };
}

export interface KotoriChoiceAnchor {
  readonly objectId: string;
  readonly face: BattleAnimationRect;
  readonly image?: HTMLImageElement;
}

const zone = (v: PlayerViewState, seat: string, type: ZoneType) =>
  Object.values(v.table.zones).find((z) => z.ownerSeat === seat && z.zone === type);

/** Energy anchors are painted bounding boxes; restore a portrait box before rotating. */
function energyPose(rect: BattleAnimationRect, waiting: boolean): BattleAnimationRect {
  if (!waiting) return rect;
  const height = Math.max(rect.width, rect.height),
    width = (height * 5) / 7;
  return {
    left: rect.left + rect.width / 2 - width / 2,
    top: rect.top + rect.height / 2 - height / 2,
    width,
    height,
    rotation: 90,
  };
}

/** One physical flight per successful movement. Unknown hand identities stay anonymous backs. */
export function withCareMovementPresentation(
  before: PlayerViewState,
  after: PlayerViewState,
  events: readonly BattleAnimationEvent[],
  previous: BattleAnimationAnchorMaps,
  next: BattleAnimationAnchorMaps,
  enabled: boolean,
  choice?: KotoriChoiceAnchor
): BattleAnimationEvent[] {
  if (!enabled) return [...events];
  const cues = getCareEffectCues(before, after);
  if (!cues.length) return [...events];
  const additions: Extract<BattleAnimationEvent, { kind: 'CARD_MOVE' }>[] = [];
  for (const cue of cues) {
    const seat = cue.ownerSeat;
    const kotoriSecSourceId =
      cue.kind === 'KOTORI_KEEP' ? getKotoriSecSourceId(after, cue.sourceId) : undefined;
    const oldZone = (name: string) => previous.zones.get(`seat-${seat}::${name}`);
    const newZone = (name: string) => next.zones.get(`seat-${seat}::${name}`);
    const add = (
      kind: CareMovementKind,
      id: string,
      fromRect: BattleAnimationRect | undefined,
      toRect: BattleAnimationRect | undefined,
      fromZoneType: ZoneType,
      toZoneType: ZoneType,
      delayMs = 0,
      receiverId?: string
    ) => {
      if (!fromRect || !toRect) return;
      const card = after.objects[id];
      const visible = card?.surface === 'FRONT' ? card.frontInfo : undefined;
      additions.push({
        id: `care-move:${after.match.seq}:${kind}:${id}`,
        kind: 'CARD_MOVE',
        render: {
          objectId: id,
          cardId: '',
          surface: visible ? 'FRONT' : 'BACK',
          fromSurface: visible ? 'FRONT' : 'BACK',
          toSurface: visible ? 'FRONT' : 'BACK',
          cardCode: visible?.cardCode,
          name: visible?.nameCn ?? visible?.nameJp,
        },
        fromRect:
          fromZoneType === ZoneType.ENERGY_ZONE && previous.cards.has(id)
            ? energyPose(fromRect, before.objects[id]?.orientation === OrientationState.WAITING)
            : fromRect,
        toRect:
          toZoneType === ZoneType.ENERGY_ZONE && next.cards.has(id)
            ? energyPose(toRect, card?.orientation === OrientationState.WAITING)
            : toRect,
        fromZoneType,
        toZoneType,
        toSeat: seat,
        careMovement: {
          ...(kotoriSecSourceId && { kotoriSecSourceId }),
          ...(kotoriSecSourceId &&
            visible &&
            choice?.objectId === id && { chosenFace: choice.image }),
          kind,
          delayMs,
          receiver:
            receiverId && next.cards.has(receiverId)
              ? { objectId: receiverId, rect: next.cards.get(receiverId)! }
              : undefined,
        },
        anonymousHandSeat: !card && toZoneType === ZoneType.HAND ? seat : undefined,
      });
    };
    if (cue.kind === 'KOTORI_KEEP') {
      const kept = getVisibleKotoriKeep(before, after, seat);
      const selected =
        kept && kotoriSecSourceId && choice?.objectId === kept ? choice.face : undefined;
      const id = kept ?? `care-hidden-hand:${seat}:${after.match.seq}`;
      add(
        'KOTORI_KEEP',
        id,
        selected ??
          (kept ? previous.cards.get(kept) : undefined) ??
          oldZone('inspection-zone') ??
          oldZone('main-deck'),
        (kept ? next.cards.get(kept) : undefined) ?? newZone('hand'),
        ZoneType.INSPECTION_ZONE,
        ZoneType.HAND
      );
    }
    for (const target of cue.targets) {
      if (cue.kind === 'AYUMU_GIVE')
        add(
          'AYUMU_GIVE',
          target.energyId,
          previous.cards.get(target.energyId) ?? oldZone('energy-zone'),
          next.cards.get(target.energyId) ?? next.cards.get(target.memberId),
          ZoneType.ENERGY_ZONE,
          ZoneType.MEMBER_SLOT,
          0,
          target.memberId
        );
      if (cue.kind === 'AYUMU_RETURN')
        add(
          'AYUMU_RETURN',
          target.energyId,
          previous.cards.get(target.energyId) ?? previous.cards.get(target.memberId),
          next.cards.get(target.energyId) ?? newZone('energy-zone'),
          ZoneType.MEMBER_SLOT,
          ZoneType.ENERGY_ZONE,
          0,
          target.memberId
        );
    }
    if (cue.kind === 'AYUMU_RETURN') {
      const oldHand = zone(before, seat, ZoneType.HAND),
        newHand = zone(after, seat, ZoneType.HAND);
      if ((newHand?.count ?? 0) > (oldHand?.count ?? 0)) {
        const drawn = newHand?.objectIds?.find((id) => !oldHand?.objectIds?.includes(id));
        add(
          'AYUMU_DRAW',
          drawn ?? `care-hidden-hand:${seat}:${after.match.seq}`,
          oldZone('main-deck'),
          (drawn ? next.cards.get(drawn) : undefined) ?? newZone('hand'),
          ZoneType.MAIN_DECK,
          ZoneType.HAND,
          CARE_MOVE_MS.AYUMU_RETURN
        );
      }
      const gate = getCareWindowGate(before, after);
      const last = additions.at(-1);
      if (gate && last)
        additions[additions.length - 1] = { ...last, careWindowGateId: gate.eventId };
    }
  }
  const owned = new Set(additions.map((e) => e.render.objectId));
  const inspecting = cues.some((c) => c.kind === 'KOTORI_INSPECT');
  return [
    ...events.filter(
      (e) =>
        !(
          e.kind === 'CARD_MOVE' &&
          (owned.has(e.render.objectId) ||
            (inspecting && e.toZoneType === ZoneType.INSPECTION_ZONE))
        ) &&
        !(
          additions.length &&
          e.kind === 'ZONE_PULSE' &&
          (e.id.includes('stack:') || e.id.includes('inspection-cleanup:'))
        )
    ),
    ...additions,
  ];
}
