import type { PlayerViewState, PublicEvent, Seat, CardMovedPublicEvent } from '@game/online';
import { bp67FieldCards as print } from '../../../src/shared/bp67-field';
import { HeartColor, OrientationState } from '../../../src/shared/types/enums';
import {
  S_BP6_002_AUTO_AQOURS_LIVE_FROM_LIVE_ZONE_TO_WAITING_TOP_BOTTOM_ABILITY_ID as returnSong,
  BP6_006_ACTIVATED_DISCARD_CHOOSE_COLOR_REVEAL_FIVE_MUSE_HAND_BLADE_ABILITY_ID as revealFive,
  BP6_003_LIVE_SUCCESS_PLAY_MEMBER_BELOW_LOW_COST_MUSE_ABILITY_ID as playBelow,
  SP_BP7_006_ON_ENTER_RETURN_ENERGY_RECOVER_LIELLA_MEMBER_ABILITY_ID as recover,
  SP_BP7_007_LIVE_SUCCESS_MORE_ENERGY_ACTIVATE_SIX_ABILITY_ID as activateSix,
  N_BP7_006_ACTIVATED_MILL_TOP_THREE_CHOOSE_ENERGY_OR_BLADE_ABILITY_ID as mill,
} from '../../../src/application/card-effects/ability-ids';

/** The judgment drawer can still cover the table when a failed song
 * immediately opens a return choice. Keep the same key across its steps so
 * the player can reopen the drawer without the next render closing it. */
export function fieldChoicePanelKey(effect: PlayerViewState['activeEffect'], code?: string) {
  if (code === print.riko && effect?.abilityId === returnSong) return effect.id;
  return undefined;
}

/** The private top-four inspection and ordinary printings retain the stock grid. */
export function publicFieldReveal(effect: PlayerViewState['activeEffect'], code?: string) {
  if (effect?.publicRevealAutoAdvanceAt == null || !effect.revealedObjectIds?.length) return;
  if (code === print.maki && effect.abilityId === revealFive) return 'glass';
  if (code === print.kanata && effect.abilityId === mill) return 'sunset';
  return undefined;
}

const slots = ['LEFT', 'CENTER', 'RIGHT'] as const;
const codes: ReadonlySet<string> = new Set(Object.values(print));
export const hasFieldMember = (view: PlayerViewState) =>
  (['FIRST', 'SECOND'] as const).some((seat) =>
    slots.some((slot) => {
      const id = view.table.zones[`${seat}_MEMBER_${slot}`]?.slotMap?.[slot];
      return (
        id &&
        view.objects[id]?.surface === 'FRONT' &&
        codes.has(view.objects[id]?.frontInfo?.cardCode ?? '')
      );
    })
  );

type Scene =
  | { kind: 'glass'; ids: readonly string[]; hits: readonly boolean[]; color: HeartColor }
  | { kind: 'skyline' }
  | { kind: 'sunset'; ids: readonly string[]; hits: readonly boolean[] }
  | { kind: 'tide' | 'ice' | 'fizz'; ids: readonly string[] }
  | { kind: 'dusk' | 'soda' }
  | { kind: 'signal'; target: string }
  | { kind: 'relay'; from: string; target: string }
  | { kind: 'wool'; color: HeartColor }
  | { kind: 'unwind'; target: string }
  | { kind: 'morning' }
  | { kind: 'bookmark'; top: boolean }
  | { kind: 'beach' | 'bounce' | 'cherry' };
export type Bp67Cue = Scene & { source: string; seat: Seat };

export const bp67Duration: Record<Scene['kind'], number> = {
  glass: 1540,
  skyline: 1170,
  sunset: 1460,
  tide: 1030,
  dusk: 1070,
  signal: 590,
  relay: 990,
  wool: 1130,
  unwind: 1070,
  morning: 1320,
  bookmark: 980,
  beach: 1110,
  bounce: 920,
  soda: 1060,
  ice: 890,
  fizz: 1170,
  cherry: 1220,
};

function stage(view: PlayerViewState, seat: Seat) {
  return slots.flatMap((slot) => {
    const zone = view.table.zones[`${seat}_MEMBER_${slot}`];
    const id = zone?.slotMap?.[slot];
    if (!id || view.objects[id]?.surface !== 'FRONT') return [];
    return [
      {
        id,
        slot,
        code: view.objects[id].frontInfo?.cardCode,
        under: zone.memberBelow?.[slot] ?? [],
      },
    ];
  });
}

/** If a remote snapshot wins the race with its log, only keep the old pose
 * of visible energies which have already become active in this resolution.
 * The public feedback is still required to play anything. */
export function pendingEnergyReturn(before: PlayerViewState, after: PlayerViewState) {
  const effect = before.activeEffect;
  if (!effect?.sourceObjectId || after.match.entrance || after.match.endInfo) return;
  const source = effect.sourceObjectId;
  const code = before.objects[source]?.frontInfo?.cardCode;
  if (
    !(
      code === print.kanata &&
      effect.abilityId === mill &&
      effect.publicEffectChoiceAutoAdvanceAt != null
    ) &&
    !(code === print.mei && (effect.abilityId === activateSix || effect.canResolveInOrder))
  )
    return;
  for (const seat of ['FIRST', 'SECOND'] as const) {
    if (!stage(after, seat).some((m) => m.id === source && m.code === code)) continue;
    const zone = `${seat}_ENERGY_ZONE` as const;
    const previous = before.table.zones[zone]?.objectIds ?? [];
    const ids = after.table.zones[zone]?.objectIds?.filter(
      (id) =>
        after.objects[id]?.orientation === OrientationState.ACTIVE &&
        (before.objects[id]?.orientation === OrientationState.WAITING ||
          (code === print.mei && !previous.includes(id)))
    );
    if (ids?.length) return { seat, ids };
  }
  return undefined;
}

/** Never replay a historic trigger from a static layout. The seat advancing
 * somebody else's public timer is not necessarily the owner of the effect. */
export function collectBp67Cues(
  before: PlayerViewState,
  after: PlayerViewState,
  batch: readonly PublicEvent[]
): Bp67Cue[] {
  const { matchId, viewerSeat, seq, entrance, endInfo } = after.match;
  if (
    !batch.length ||
    before === after ||
    before.match.matchId !== matchId ||
    before.match.viewerSeat !== viewerSeat ||
    before.match.seq > seq ||
    entrance ||
    endInfo
  )
    return [];
  const events = batch.filter((e) => e.matchId === matchId);
  const moved = events.filter((e): e is CardMovedPublicEvent => e.type === 'CardMovedPublic');
  const applied = events
    .filter((e) => e.type === 'EffectFeedback')
    .filter((e) => e.mode === 'APPLIED');
  const old = before.activeEffect,
    active = after.activeEffect;
  const cues: Bp67Cue[] = [];
  for (const seat of ['FIRST', 'SECOND'] as const) {
    const post = stage(after, seat);
    const pre = stage(before, seat);
    const moves = moved.filter((e) => e.from?.ownerSeat === seat);
    const energy = after.table.zones[`${seat}_ENERGY_ZONE`]?.objectIds ?? [];
    for (const { id: source, code, slot } of post) {
      if (!code || !codes.has(code)) continue;
      const previous = pre.find((m) => m.id === source && m.code === code && m.slot === slot);
      if (!previous) continue;
      const add = (data: Scene) => cues.push({ ...data, source, seat });
      const feedback = applied.filter((e) => e.sourceObjectId === source);
      const actions = feedback.flatMap((e) => (e.fieldAction ? [e.fieldAction] : []));
      const gains = feedback
        .flatMap((e) => e.targets)
        .flatMap((t) => (t.objectId === source ? t.changes : []));
      const publicReveal =
        active?.publicRevealAutoAdvanceAt != null &&
        active.sourceObjectId === source &&
        active.publicRevealGeneration !== old?.publicRevealGeneration;
      const shown = publicReveal ? (active.revealedObjectIds ?? []) : [];
      const confirmed =
        old?.sourceObjectId === source &&
        events.some(
          (e) => e.type === 'PlayerDeclared' && e.declarationType === 'EFFECT_STEP_CONFIRMED'
        );
      if (code === print.maki) {
        const result = actions.find((a) => a.kind === 'REVEAL_MATCHES');
        if (
          result &&
          active?.abilityId === revealFive &&
          shown.length &&
          shown.length === result.matches.length &&
          shown.every((k) => after.objects[k]?.surface === 'FRONT')
        )
          add({ kind: 'glass', ids: shown, color: result.color, hits: result.matches });
        if (gains.some((c) => c.kind === 'BLADE' && c.delta === 3)) add({ kind: 'skyline' });
      }
      if (code === print.kanata) {
        if (
          active?.abilityId === mill &&
          shown.length === 3 &&
          shown.every((k) => after.objects[k]?.surface === 'FRONT') &&
          events.some(
            (e) =>
              e.type === 'PlayerDeclared' &&
              e.declarationType === 'ACTIVATE_ABILITY' &&
              e.publicValue === mill
          )
        ) {
          // A delayed log may span both uses. Keep the sea, but never carry
          // marks from the first public reveal into the second.
          const result = actions
            .filter((a) => a.kind === 'MILL_MATCHES')
            .find((a) => a.publicRevealGeneration === active.publicRevealGeneration);
          const hits =
            result?.matches.length === shown.length ? result.matches : shown.map(() => false);
          add({ kind: 'sunset', ids: shown, hits });
        }
        if (gains.some((c) => c.kind === 'BLADE' && c.delta === 2)) add({ kind: 'dusk' });
      }
      if (code === print.you) {
        for (const a of actions) {
          if (a.kind !== 'INVOKE_ON_ENTER' || !post.some((m) => m.id === a.memberObjectId))
            continue;
          if (!a.fromObjectId) add({ kind: 'signal', target: a.memberObjectId });
          else if (post.some((m) => m.id === a.fromObjectId))
            add({ kind: 'relay', from: a.fromObjectId, target: a.memberObjectId });
        }
      }
      if (code === print.kotori) {
        const heart = gains.find((c) => c.kind === 'HEART' && c.delta === 1);
        if (heart?.kind === 'HEART') add({ kind: 'wool', color: heart.color });
        if (confirmed && old.abilityId === playBelow) {
          const target = post.find(
            (m) =>
              previous.under.includes(m.id) &&
              !pre.some((t) => t.slot === m.slot) &&
              moves.some(
                (e) =>
                  e.card?.publicObjectId === m.id &&
                  e.from?.zone === 'MEMBER_SLOT' &&
                  e.to?.zone === 'MEMBER_SLOT'
              )
          );
          if (target) add({ kind: 'unwind', target: target.id });
        }
      }
      if (code === print.riko) {
        if (
          gains.some((c) => c.kind === 'HEART' && c.color === HeartColor.RAINBOW && c.delta === 2)
        )
          add({ kind: 'morning' });
        const ret = moves.find(
          (e) =>
            e.from?.zone === 'WAITING_ROOM' &&
            e.to?.zone === 'MAIN_DECK' &&
            e.deckReturn?.sourceCard.publicObjectId === source
        )?.deckReturn;
        if (ret && (ret.destination === 'TOP' || ret.destination === 'BOTTOM'))
          add({ kind: 'bookmark', top: ret.destination === 'TOP' });
      }
      if (code === print.kinako) {
        if (
          confirmed &&
          old.abilityId === recover &&
          old.publicCardSelectionAutoAdvanceAt != null &&
          moves.some(
            (e) =>
              e.from?.zone === 'WAITING_ROOM' &&
              e.to?.zone === 'HAND' &&
              e.card &&
              old.revealedObjectIds?.includes(e.card.publicObjectId)
          )
        )
          add({ kind: 'beach' });
        if (
          feedback.some((e) =>
            e.targets.some(
              (t) =>
                t.zoneKey === `${seat}_LIVE_ZONE` &&
                t.changes.some((c) => c.kind === 'SCORE' && c.delta === 1)
            )
          )
        )
          add({ kind: 'bounce' });
      }
      if (code === print.mei) {
        if (gains.some((c) => c.kind === 'BLADE' && c.delta === 3)) add({ kind: 'soda' });
        const placed = moves.flatMap((e) =>
          e.energyPlacement?.sourceCard.publicObjectId === source &&
          e.energyPlacement.orientation === OrientationState.WAITING &&
          e.to?.zone === 'ENERGY_ZONE' &&
          e.card &&
          energy.includes(e.card.publicObjectId)
            ? [e.card.publicObjectId]
            : []
        );
        if (placed.length) add({ kind: 'ice', ids: placed });
      }
      if (code === print.mei || code === print.kanata) {
        for (const a of actions)
          if (a.kind === 'ACTIVATE_ENERGY') {
            const ids = a.objectIds.filter(
              (id) =>
                energy.includes(id) && after.objects[id]?.orientation === OrientationState.ACTIVE
            );
            if (ids.length) add({ kind: code === print.mei ? 'fizz' : 'tide', ids });
          }
      }
      if (
        code === print.hime &&
        actions.some((a) => a.kind === 'WAIT_MEMBER') &&
        after.objects[source]?.orientation === OrientationState.WAITING
      )
        add({ kind: 'cherry' });
    }
  }
  return cues;
}
