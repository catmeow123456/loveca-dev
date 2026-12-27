import type { PlayerViewState as View, PublicEvent, Seat } from '@game/online';
import { HeartColor, SubPhase } from '@game/shared/types/enums';
import {
  S_BP9_006_AUTO_ON_CHEER_MOVED_AQOURS_GRANT_ALL_ABILITY_ID as ALL,
  N_BP8_004_ACTIVATED_HAND_PAY_TWO_DISCARD_SELF_RECOVER_BLADE_HEART_MEMBER_ABILITY_ID as RECOVER,
  N_BP8_004_LIVE_START_REVEAL_NIJIGASAKI_HAND_TOP_CHOOSE_HEART_ABILITY_ID as LIVE,
  PL_BP8_005_LIVE_START_CHEER_HEART_COLORS_TO_YELLOW_ABILITY_ID as GOLD,
  PL_BP8_005_AUTO_LEAVE_STAGE_BOTTOM_SELF_RECOVER_YELLOW_LIVE_DISCARD_ABILITY_ID as RETURN,
} from '@game/application/card-effects/ability-ids';

const rin = 'PL!-bp8-005-SEC';
const karin = 'PL!N-bp8-004-SEC';
const yoshiko = 'PL!S-bp9-006-SEC';
export const bp8FieldPrints = { rin, karin };
const slots = ['LEFT', 'CENTER', 'RIGHT'] as const;

function front(v: View, id: string) {
  const object = v.objects[id];
  return object?.surface === 'FRONT' ? object.frontInfo : undefined;
}
function member(v: View, seat: Seat, id: string) {
  const slot = slots.find(
    (slot) => v.table.zones[`${seat}_MEMBER_${slot}`]?.slotMap?.[slot] === id
  );
  return slot ? front(v, id)?.cardCode : undefined;
}
const heartCount = (v: View, source: string, color: HeartColor) =>
  front(v, source)?.modifierDelta?.heartDeltas?.find((h) => h.color === color)?.count ?? 0;

export type RinMark = { from: HeartColor; id: string; index: number };
export type Bp8Sources = {
  gold?: Partial<Record<Seat, string>>;
  ordered?: { seat: Seat; id: string };
};
type PublicCard = {
  actor: 'rin' | 'karin';
  from: 'wait' | 'hand';
  print: string;
  card: string;
};
type Action =
  | { kind: 'prime' }
  | { kind: 'run'; marks: RinMark[] }
  | { kind: 'duet'; ids: string[]; rinId: string }
  | { kind: 'tuck'; print: string }
  | { kind: 'cost' }
  | ({ kind: 'lift' | 'recover' | 'deck' } & PublicCard)
  | { kind: 'tint'; color: HeartColor };
export type Bp8Cue = Action & { seat: Seat; source: string };

function movedToDeck(pre: View, post: View, seat: Seat) {
  const count = (v: View, zone: 'HAND' | 'MAIN_DECK') => v.table.zones[`${seat}_${zone}`]?.count;
  const hand = count(pre, 'HAND');
  const deck = count(pre, 'MAIN_DECK');
  return (
    hand != null &&
    hand > 0 &&
    deck != null &&
    count(post, 'HAND') === hand - 1 &&
    count(post, 'MAIN_DECK') === deck + 1
  );
}

/** A snapshot may precede its public log. Reserve just the returning card, never a private choice. */
export function pendingBp8Return(pre: View, post: View) {
  const a = pre.activeEffect;
  const seat = a?.controllerSeat;
  const id = a?.revealedObjectIds?.[0];
  if (
    !a ||
    !id ||
    !seat ||
    a.publicCardSelectionAutoAdvanceAt == null ||
    !front(pre, id) ||
    !isRecovery(pre) ||
    post.match.entrance ||
    post.match.endInfo
  )
    return;
  const count = pre.table.zones[`${seat}_HAND`]?.count;
  if (count != null && post.table.zones[`${seat}_HAND`]?.count === count + 1) return { id, seat };
  return undefined;
}

function isRecovery(v: View) {
  const a = v.activeEffect;
  if (!a?.sourceObjectId) return false;
  // After tucking Rin, only the public display code on the same ability remains.
  if (a.abilityId === RETURN) return a.sourceCardDisplayCode === rin;
  return a.abilityId === RECOVER && front(v, a.sourceObjectId)?.cardCode === karin;
}

export function isRinYoshikoChoice(view: View) {
  const a = view.activeEffect;
  const seat = a?.controllerSeat;
  if (
    !seat ||
    !a.sourceObjectId ||
    a.abilityId !== ALL ||
    member(view, seat, a.sourceObjectId) !== yoshiko ||
    view.match.liveResult?.cheerHeartColorReplacements[seat]?.toColor !== HeartColor.YELLOW
  )
    return false;
  return slots.some((slot) => {
    const id = view.table.zones[`${seat}_MEMBER_${slot}`]?.slotMap?.[slot];
    return !!id && front(view, id)?.cardCode === rin;
  });
}

/** Called once for each newly consumed public interval. Sources live only in this board's
 * presentation epoch. The first source on an order picker is not evidence of activation. */
export function collectBp8Cues(
  pre: View,
  post: View,
  input: readonly PublicEvent[],
  known: Bp8Sources
) {
  const cues: Bp8Cue[] = [];
  if (
    pre.match.matchId !== post.match.matchId ||
    pre.match.viewerSeat !== post.match.viewerSeat ||
    post.match.seq < pre.match.seq ||
    post.match.endInfo
  ) {
    known.gold = known.ordered = undefined;
    return cues;
  }
  const events = input.filter((e) => e.matchId === post.match.matchId);
  if (!events.length || pre.match.seq === post.match.seq) return cues;
  const a = pre.activeEffect,
    b = post.activeEffect;
  const live = post.match.liveResult;
  // Either seat can advance a public timer. The source, movement and gain still
  // belong exclusively to the controller, regardless of who sent the command.
  const publicStep =
    a?.publicRevealAutoAdvanceAt != null ||
    a?.publicCardSelectionAutoAdvanceAt != null ||
    a?.publicEffectChoiceAutoAdvanceAt != null;
  const confirmed = events.some(
    (e) =>
      e.type === 'PlayerDeclared' &&
      (e.actorSeat === a?.controllerSeat || publicStep) &&
      e.declarationType === 'EFFECT_STEP_CONFIRMED'
  );
  const moves = events.filter(
    (e) => e.type === 'CardMovedPublic' || e.type === 'CardRevealedAndMoved'
  );
  const inLiveStart = pre.match.subPhase === SubPhase.PERFORMANCE_LIVE_START_EFFECTS;
  if (!inLiveStart) known.ordered = undefined;

  for (const seat of ['FIRST', 'SECOND'] as const) {
    const add = (source: string, action: Action) => cues.push({ ...action, source, seat });
    const source = a?.controllerSeat === seat && confirmed ? a.sourceObjectId : undefined;
    const movements = moves.filter((m) => m.actorSeat === seat);
    const toGold = live?.cheerHeartColorReplacements[seat];
    let lamp = known.gold?.[seat];
    if (lamp && (toGold?.toColor !== HeartColor.YELLOW || member(post, seat, lamp) !== rin)) {
      delete known.gold![seat];
      lamp = undefined;
    }
    if (inLiveStart && a?.controllerSeat === seat && confirmed) {
      if (a.canResolveInOrder) {
        const id = a.selectableObjectIds?.find((id) => member(pre, seat, id) === rin);
        known.ordered = id ? { seat, id } : undefined;
      }
      // Ordered resolution can pass through the confirmation in one command,
      // including when an earlier mandatory choice delayed this source.
      const direct = a.abilityId === GOLD && a.id !== b?.id;
      const candidate = direct
        ? source
        : known.ordered?.seat === seat &&
            pre.match.liveResult?.cheerHeartColorReplacements[seat]?.toColor !== HeartColor.YELLOW
          ? known.ordered.id
          : undefined;
      if (direct) known.ordered = undefined;
      if (
        candidate &&
        toGold?.toColor === HeartColor.YELLOW &&
        member(pre, seat, candidate) === rin &&
        member(post, seat, candidate) === rin
      ) {
        known.ordered = undefined;
        (known.gold ??= {})[seat] = lamp = candidate;
        add(candidate, { kind: 'prime' });
      }
    }

    if (
      b?.controllerSeat === seat &&
      b.sourceObjectId &&
      b.abilityId === RECOVER &&
      events.some(
        (e) =>
          e.type === 'PlayerDeclared' &&
          e.actorSeat === seat &&
          e.declarationType === 'ACTIVATE_ABILITY' &&
          e.publicValue === RECOVER
      ) &&
      movements.some(
        (m) =>
          m.from?.zone === 'HAND' &&
          m.to?.zone === 'WAITING_ROOM' &&
          m.card?.publicObjectId === b.sourceObjectId &&
          m.card?.cardCode === karin
      )
    ) {
      add(b.sourceObjectId, { kind: 'cost' });
    }
    if (
      source &&
      a?.abilityId === RETURN &&
      movements.some(
        (e) =>
          e.type === 'CardMovedPublic' &&
          e.card?.publicObjectId === source &&
          e.card?.cardCode === rin &&
          e.from?.zone === 'WAITING_ROOM' &&
          e.to?.zone === 'MAIN_DECK' &&
          e.deckReturn?.destination === 'BOTTOM'
      )
    )
      add(source, { kind: 'tuck', print: rin });

    const recovery = isRecovery(pre);
    const onStage =
      source &&
      a?.abilityId === LIVE &&
      inLiveStart &&
      member(pre, seat, source) === karin &&
      member(post, seat, source) === karin;
    if (source && a && (recovery || onStage)) {
      const held =
        b?.id === a.id &&
        b.controllerSeat === seat &&
        b.sourceObjectId === source &&
        b.abilityId === a.abilityId;
      const incoming = held ? b.revealedObjectIds?.[0] : undefined;
      const out = a.revealedObjectIds?.[0];
      const info = (card: string, print: string): PublicCard => ({
        actor: a.abilityId === RETURN ? 'rin' : 'karin',
        card,
        print,
        from: recovery ? 'wait' : 'hand',
      });
      const shown = incoming && front(post, incoming);
      if (
        incoming &&
        shown &&
        out !== incoming &&
        (recovery
          ? b?.publicCardSelectionAutoAdvanceAt != null
          : b?.publicRevealAutoAdvanceAt != null)
      )
        add(source, { kind: 'lift', ...info(incoming, shown.cardCode) });

      const previous = out && front(pre, out);
      if (out && previous) {
        if (
          recovery &&
          a.publicCardSelectionAutoAdvanceAt != null &&
          movements.some(
            (e) =>
              e.from?.zone === 'WAITING_ROOM' &&
              e.to?.zone === 'HAND' &&
              e.card?.publicObjectId === out
          )
        )
          add(source, { kind: 'recover', ...info(out, previous.cardCode) });
        // The move to the hidden deck has no public CardMoved event. A stale
        // reveal can also open the color chooser, so require both zone changes.
        if (
          onStage &&
          held &&
          a.publicRevealAutoAdvanceAt != null &&
          b.stepId === 'N_BP8_004_CHOOSE_HEART_COLOR' &&
          movedToDeck(pre, post, seat)
        )
          add(source, { kind: 'deck', ...info(out, previous.cardCode) });
      }
      if (onStage && a.publicEffectChoiceAutoAdvanceAt != null && a.id !== b?.id) {
        for (const event of events) {
          if (
            event.type !== 'EffectFeedback' ||
            event.mode !== 'APPLIED' ||
            event.sourceObjectId !== source
          )
            continue;
          const gain = event.targets
            .flatMap((t) => (t.objectId === source ? t.changes : []))
            .find((c) => c.kind === 'HEART' && c.delta === 1);
          if (
            gain?.kind === 'HEART' &&
            a.effectChoice?.selectedOptionIds?.includes(gain.color) &&
            heartCount(post, source, gain.color) > heartCount(pre, source, gain.color)
          ) {
            add(source, { kind: 'tint', color: gain.color });
            break;
          }
        }
      }
    }

    if (!lamp || !live || toGold?.toColor !== HeartColor.YELLOW) continue;
    const yellowOn = (id: string) =>
      live.effectiveCheerBladeHearts[id]?.some(
        (h) => h.effect === 'HEART' && h.heartColor === HeartColor.YELLOW
      );
    const marks: RinMark[] = [];
    for (const m of movements) {
      const id = m.card?.publicObjectId;
      if (!id || m.to?.zone !== 'RESOLUTION_ZONE' || !yellowOn(id)) continue;
      // Match the same heart within one card. A native yellow beside a
      // converted heart must still follow the ordinary flight.
      const printed = front(post, id)?.bladeHearts?.filter(
        (h) => h.effect === 'HEART' && h.heartColor
      );
      const effective = live.effectiveCheerBladeHearts[id]?.filter(
        (h) => h.effect === 'HEART' && h.heartColor
      );
      printed?.forEach(({ heartColor: from }, index) => {
        if (
          from &&
          from !== HeartColor.YELLOW &&
          toGold.fromColors.includes(from) &&
          effective?.[index]?.heartColor === HeartColor.YELLOW &&
          !marks.some((m) => m.id === id && m.index === index)
        )
          marks.push({ id, from, index });
      });
    }
    if (marks.length) add(lamp, { kind: 'run', marks });
    if (
      source &&
      isRinYoshikoChoice(pre) &&
      member(post, seat, source) === yoshiko &&
      pre.table.zones[`${seat}_MEMBER_CENTER`]?.slotMap?.CENTER === source &&
      toGold.fromColors.includes(HeartColor.RAINBOW)
    ) {
      const ids = Object.entries(live.cheerBladeHeartGrantAbilityIds ?? {}).flatMap(
        ([id, value]) =>
          value === ALL &&
          pre.match.liveResult?.cheerBladeHeartGrantAbilityIds?.[id] !== ALL &&
          front(post, id) &&
          !pre.match.liveResult?.effectiveCheerBladeHearts[id]?.length &&
          yellowOn(id)
            ? [id]
            : []
      );
      if (ids.length) add(source, { kind: 'duet', ids, rinId: lamp });
    }
  }
  return cues;
}
