import type { PlayerViewState, PublicEvent, Seat } from '@game/online';
import type { ViewCardObject } from '@game/online/types';
import { CardType } from '@game/shared/types/enums';
import { izumiBp9Sec } from '@game/shared/card-entrance';
import {
  HS_BP9_009_ACTIVATED_WAIT_GIVE_BLADE_ABILITY_ID as GIVE,
  HS_BP9_009_AUTO_LEAVE_STACK_SELF_ABILITY_ID as STACK,
  HS_BP9_011_ACTIVATED_STACK_RETURN_DIFFERENT_MEMBER_ABILITY_ID as RETURN,
} from '@game/application/card-effects/ability-ids';
import type { Bp9Cue, Bp9Member } from './bp9Sec';

export const himeBp9Sec = 'PL!HS-bp9-009-SEC';
type Tier = 0 | 1 | 2 | 3;
type Ride = { id: string; print: string };
export type HasuCue =
  | { kind: 'zip'; from: Bp9Member['slot']; giver: string }
  | { kind: 'stack'; tier: Tier; clasp: boolean; ride?: Ride }
  | { kind: 'unstack' };

/** A stage modifier is authoritative, even when some of the cards beneath it are LIVE or energy. */
export function dinerTier(
  host: ViewCardObject | undefined,
  below: readonly (ViewCardObject | null | undefined)[]
): Tier {
  if (
    host?.surface !== 'FRONT' ||
    host.frontInfo?.cardCode !== izumiBp9Sec ||
    host.abilitiesSuppressed
  )
    return 0;
  if (host.hasIzumiTrio) return 3;
  const count = below.filter(
    (obj) => obj?.surface === 'FRONT' && obj.frontInfo?.cardType === CardType.MEMBER
  ).length;
  return count === 1 || count === 2 ? count : 0;
}

function tierAt(view: PlayerViewState, member: Bp9Member) {
  if (member.info.cardCode !== izumiBp9Sec) return 0;
  return dinerTier(
    view.objects[member.id],
    Array.from(member.under.keys(), (id) => view.objects[id])
  );
}

/** Each delivery ends on a public top-level card. Neither selecting a host nor paying a cost is a delivery. */
export function hasuCues(
  before: PlayerViewState,
  after: PlayerViewState,
  seat: Seat,
  previous: Bp9Member[],
  current: Bp9Member[],
  actions: readonly PublicEvent[]
): Bp9Cue[] {
  const active = before.activeEffect?.controllerSeat === seat ? before.activeEffect : null;
  const cues: Bp9Cue[] = [];
  const giver =
    active?.abilityId === GIVE &&
    previous.find((m) => m.id === active.sourceObjectId && m.info.cardCode === himeBp9Sec);
  const moves = actions.filter(
    (e) => e.type === 'CardMovedPublic' || e.type === 'CardRevealedAndMoved'
  );
  for (const host of current) {
    const old = previous.find((m) => m.id === host.id && m.info.cardCode === host.info.cardCode);
    if (!old) continue;
    const address = { seat, source: host.id, slot: host.slot };
    if (
      giver &&
      giver.id !== host.id &&
      current.some((m) => m.id === giver.id) &&
      actions.some(
        (e) =>
          e.type === 'EffectFeedback' &&
          e.mode === 'APPLIED' &&
          e.sourceObjectId === giver.id &&
          e.targets.some(
            (t) =>
              t.objectId === host.id && t.changes.some((b) => b.kind === 'BLADE' && b.delta === 1)
          )
      )
    ) {
      cues.push({ ...address, kind: 'zip', from: giver.slot, giver: giver.id });
    }
    if (!moves.length) continue;
    const from = tierAt(before, old);
    const to = tierAt(after, host);
    if (
      from === 3 &&
      to < 3 &&
      moves.some(
        (e) =>
          e.card &&
          old.under.has(e.card.publicObjectId) &&
          e.from?.zone === 'MEMBER_SLOT' &&
          !host.under.has(e.card.publicObjectId)
      )
    ) {
      cues.push({ ...address, kind: 'unstack' });
      continue;
    }
    let added = false,
      clasp = false;
    let ride: Ride | undefined;
    for (const event of moves) {
      if (
        !event.card ||
        event.to?.zone !== 'MEMBER_SLOT' ||
        event.to.slot !== host.slot ||
        event.to.ownerSeat !== seat
      )
        continue;
      const { publicObjectId: id, cardCode: print } = event.card;
      const offset = host.under.get(id);
      const card = after.objects[id];
      if (
        !offset ||
        offset < 0 ||
        old.under.has(id) ||
        card?.surface !== 'FRONT' ||
        card.frontInfo?.cardType !== CardType.MEMBER ||
        card.frontInfo.cardCode !== print
      )
        continue;
      added = true;
      if (print !== himeBp9Sec || !card.grantsHimeBlade) continue;
      clasp = true;
      // Hand placement keeps the normal move. Only the leave-stage workflow may borrow the pile.
      if (
        event.from?.zone === 'WAITING_ROOM' &&
        event.from.ownerSeat === seat &&
        active?.abilityId === STACK &&
        active.sourceObjectId === id &&
        before.objects[id]?.surface === 'FRONT' &&
        before.objects[id]?.frontInfo?.cardCode === print
      ) {
        ride = { id, print };
      }
    }
    const tier = added && to > from ? to : 0;
    if (tier || clasp) cues.push({ ...address, kind: 'stack', tier, clasp, ride });
  }
  return cues;
}

/** Only yield the optional return surface of the same host. The command is already resolved. */
export function dinerReturnSurface(view: PlayerViewState, source: string) {
  const active = view.activeEffect;
  if (
    active?.abilityId !== RETURN ||
    active.sourceObjectId !== source ||
    active.stepId !== 'HS_BP9_011_RETURN' ||
    view.objects[source]?.frontInfo?.cardCode !== izumiBp9Sec
  )
    return;
  return { effectId: active.id, stepId: active.stepId };
}

/** A remote snapshot can precede its public log. Reserve only an already public,
 * newly stacked card or its own return panel. A reservation never starts a cue. */
export function pendingDiner(
  before: PlayerViewState,
  after: PlayerViewState,
  previous: Bp9Member[],
  current: Bp9Member[]
) {
  const active = before.activeEffect;
  const id = active?.sourceObjectId;
  if (!active || !id || after.match.entrance || after.match.endInfo) return;
  if (
    active.abilityId === STACK &&
    before.objects[id]?.surface === 'FRONT' &&
    before.objects[id]?.frontInfo?.cardCode === himeBp9Sec &&
    after.objects[id]?.grantsHimeBlade &&
    current.some(
      (m) =>
        (m.under.get(id) ?? 0) > 0 && previous.some((old) => old.id === m.id && !old.under.has(id))
    )
  ) {
    return { ride: id };
  }
  if (active.abilityId !== RETURN || active.stepId !== 'HS_BP9_011_STACK') return;
  const surface = dinerReturnSurface(after, id);
  const old = previous.find((m) => m.id === id),
    host = current.find((m) => m.id === id);
  if (surface && old && host && tierAt(after, host) > tierAt(before, old)) return { surface };
}
