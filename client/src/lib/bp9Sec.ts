import type { PlayerViewState, PublicEvent, Seat } from '@game/online';
import { consumePublicTransition } from './publicTransition';
import { izumiBp9Sec, natsumiSec } from '@game/shared/card-entrance';
import { hasuCues, himeBp9Sec, pendingDiner, type HasuCue } from './hasuDiner';
import { GamePhase, OrientationState, SubPhase } from '@game/shared/types/enums';
import {
  S_BP9_006_ACTIVATED_DISCARD_AQOURS_SELF_POSITION_CHANGE_ABILITY_ID as SWAP,
  S_BP9_006_AUTO_ON_CHEER_MOVED_AQOURS_GRANT_ALL_ABILITY_ID as CHEER,
  SP_BP9_009_ACTIVATED_GATHER_CARDS_BELOW_ABILITY_ID as GATHER,
  SP_BP9_009_AUTO_LIELLA_ENTER_TRANSFER_BELOW_ABILITY_ID as GIVE,
  N_BP9_009_ACTIVATED_MILL_PLACE_NIJIGASAKI_ABILITY_ID as MILL,
  N_BP9_003_ACTIVATED_REVEAL_PLACE_MEMBER_DRAW_ABILITY_ID as REVEAL,
  N_BP9_003_LIVE_START_MOVED_MEMBERS_GAIN_BLADE_ABILITY_ID as BLADE,
  N_BP9_009_LIVE_START_MOVED_MEMBERS_CHOOSE_HEART_ABILITY_ID as COLOR,
} from '@game/application/card-effects/ability-ids';

const yoshiko = 'PL!S-bp9-006-SEC';
const shizuku = 'PL!N-bp9-003-SEC';
const rina = 'PL!N-bp9-009-SEC';
export const bp9FieldPrints = [yoshiko, natsumiSec, rina, shizuku, himeBp9Sec, izumiBp9Sec];
const slots = ['LEFT', 'CENTER', 'RIGHT'] as const;
type Slot = (typeof slots)[number];
type Flight = { id: string; from: Slot; to: Slot; print: string; resting?: boolean };
type Transfer = Flight & { start: number; end: number };
type Target = { id: string; slot: Slot };
type Result =
  | HasuCue
  | { kind: 'swap'; flights: Flight[] }
  | { kind: 'grant'; ids: string[] }
  | { kind: 'gather' | 'give'; flights: Transfer[]; lit: Target[]; off: Target[] }
  | {
      kind: 'place';
      id: string;
      print: string;
      from: 'HAND' | 'WAITING_ROOM';
      liveIndex: number;
      toWaiting: boolean;
      actor: 'rina' | 'shizuku';
    }
  | { kind: 'color'; earned: boolean; color: string }
  | { kind: 'blade'; n: number };

export type Bp9Cue = Result & { seat: Seat; source: string; slot: Slot };
export const bp9Duration = {
  swap: 720,
  grant: 920,
  gather: 1380,
  give: 790,
  place: 975,
  color: 928,
  blade: 880,
  zip: 800,
  stack: 1260,
  unstack: 400,
} as const;

export function bp9PlayTime(cue: Bp9Cue) {
  if (cue.kind !== 'stack') return bp9Duration[cue.kind];
  if (cue.tier === 3) return cue.ride ? 1730 : bp9Duration.stack;
  return cue.ride ? 930 : 670;
}

function stage(view: PlayerViewState, seat: Seat) {
  return slots.flatMap((slot) => {
    const zone = view.table.zones[`${seat}_MEMBER_${slot}`];
    const id = zone?.slotMap?.[slot];
    if (!id) return [];
    const obj = view.objects[id];
    if (obj?.surface !== 'FRONT' || !obj.frontInfo) return [];
    // Match PlayerArea's two separate stacks. A negative offset is the energy side.
    const under = new Map<string, number>();
    zone.memberBelow?.[slot]?.forEach((key, i) => under.set(key, 0.08 * (i + 1)));
    zone.overlays?.[slot]?.forEach((key, i) => under.set(key, -0.1 * (i + 1)));
    return [
      {
        id,
        slot,
        info: obj.frontInfo,
        under,
        resting: obj.orientation === OrientationState.WAITING,
      },
    ];
  });
}
export type Bp9Member = ReturnType<typeof stage>[number];
type Member = Bp9Member;
const yellow = (m: Member) =>
  m.info.modifierDelta?.heartDeltas?.find((h) => h.color === 'YELLOW')?.count ?? 0;

/** Only the new public events between these two player projections can confirm a cue.
 * A choice window by itself, hidden card, or a matching final position is insufficient. */
export function collectBp9Cues(
  before: PlayerViewState,
  after: PlayerViewState,
  events: readonly PublicEvent[]
): Bp9Cue[] {
  const { matchId, viewerSeat, entrance, endInfo } = after.match;
  if (
    !events.length ||
    entrance ||
    endInfo ||
    before.match.matchId !== matchId ||
    before.match.viewerSeat !== viewerSeat ||
    before.match.seq > after.match.seq
  )
    return [];
  const active = before.activeEffect;
  const cues: Bp9Cue[] = [];
  for (const seat of ['FIRST', 'SECOND'] as const) {
    const actions = events.filter((e) => e.matchId === matchId && e.actorSeat === seat);
    // Either seat may advance the public choice timer. This is a confirmation of the
    // current source's choice, not necessarily a declaration by that source's controller.
    const confirmedChoice =
      active?.controllerSeat === seat &&
      active.abilityId === COLOR &&
      active.publicEffectChoiceAutoAdvanceAt !== undefined &&
      active.id !== after.activeEffect?.id &&
      events.some(
        (e) =>
          e.matchId === matchId &&
          e.type === 'PlayerDeclared' &&
          e.declarationType === 'EFFECT_STEP_CONFIRMED'
      );
    if (!actions.length && !confirmedChoice) continue;
    const post = stage(after, seat);
    const leads = post.filter((m) => bp9FieldPrints.includes(m.info.cardCode));
    const hasDiner = leads.some(
      (m) => m.info.cardCode === izumiBp9Sec || m.info.cardCode === himeBp9Sec
    );
    const himeUnder = post.some((m) =>
      Array.from(m.under.keys()).some((id) => after.objects[id]?.grantsHimeBlade)
    );
    if (!leads.length && !himeUnder) continue;
    const pre = stage(before, seat);
    if (hasDiner || himeUnder) cues.push(...hasuCues(before, after, seat, pre, post, actions));
    const moves = actions.filter(
      (e) => e.type === 'CardMovedPublic' || e.type === 'CardRevealedAndMoved'
    );
    const moved = (id: string, from: string, to: string, afterSeq = 0) =>
      moves.some(
        (e) =>
          e.seq > afterSeq &&
          e.card?.publicObjectId === id &&
          e.from?.zone === from &&
          e.to?.zone === to
      );
    for (const m of leads) {
      const prev = pre.find((x) => x.id === m.id && x.info.cardCode === m.info.cardCode);
      if (!prev) continue;
      const ability =
        active?.sourceObjectId === m.id && active.controllerSeat === seat ? active.abilityId : null;
      const add = (result: Result) => cues.push({ ...result, seat, source: m.id, slot: m.slot });
      const code = m.info.cardCode;
      if (code === izumiBp9Sec || code === himeBp9Sec) continue;
      if (code === yoshiko) {
        if (ability === SWAP && prev.slot !== m.slot && moved(m.id, 'MEMBER_SLOT', 'MEMBER_SLOT')) {
          const flights: Flight[] = [
            { id: m.id, from: prev.slot, to: m.slot, print: code, resting: m.resting },
          ];
          const other = post.find((x) => x.slot === prev.slot);
          if (
            other &&
            pre.some((x) => x.id === other.id && x.slot === m.slot) &&
            moved(other.id, 'MEMBER_SLOT', 'MEMBER_SLOT')
          )
            flights.push({
              id: other.id,
              from: m.slot,
              to: prev.slot,
              print: other.info.cardCode,
              resting: other.resting,
            });
          add({ kind: 'swap', flights });
        }
        if (ability === CHEER) {
          const live = after.match.liveResult;
          const ids = Object.entries(live?.cheerBladeHeartGrantAbilityIds ?? {}).flatMap(
            ([id, value]) =>
              value === CHEER &&
              before.match.liveResult?.cheerBladeHeartGrantAbilityIds?.[id] !== CHEER &&
              live?.effectiveCheerBladeHearts[id]?.some((h) => h.heartColor === 'RAINBOW') &&
              after.objects[id]?.surface === 'FRONT'
                ? [id]
                : []
          );
          if (ids.length) add({ kind: 'grant', ids });
        }
        continue;
      }

      if (code === natsumiSec) {
        const gather =
          ability === GATHER ||
          actions.some(
            (e) =>
              e.type === 'PlayerDeclared' &&
              e.declarationType === 'ACTIVATE_ABILITY' &&
              e.publicValue === GATHER
          );
        if (!gather && ability !== GIVE) continue;
        const flights: Transfer[] = [];
        for (const to of post)
          for (const [id, end] of to.under) {
            const from = pre.find((x) => x.under.has(id));
            const obj = after.objects[id];
            if (
              !from ||
              from.id === to.id ||
              (gather ? to.id : from.id) !== m.id ||
              obj?.surface !== 'FRONT' ||
              !obj.frontInfo ||
              !moved(id, 'MEMBER_SLOT', 'MEMBER_SLOT')
            )
              continue;
            flights.push({
              id,
              from: from.slot,
              to: to.slot,
              print: obj.frontInfo.cardCode,
              start: from.under.get(id)!,
              end,
            });
          }
        if (!flights.length) continue;
        const changed = (direction: 1 | -1) =>
          post.flatMap((member) => {
            const old = pre.find((x) => x.id === member.id);
            return old && (yellow(member) - yellow(old)) * direction > 0
              ? [{ id: member.id, slot: member.slot }]
              : [];
          });
        add({ kind: gather ? 'gather' : 'give', flights, lit: changed(1), off: changed(-1) });
        continue;
      }

      if ((code === rina && ability === MILL) || (code === shizuku && ability === REVEAL)) {
        const from = code === rina ? 'WAITING_ROOM' : 'HAND';
        for (const move of moves) {
          if (move.from?.zone !== from || move.to?.zone !== 'LIVE_ZONE' || !move.card) continue;
          const { publicObjectId: id, cardCode: print } = move.card;
          const obj = after.objects[id];
          if (
            !active?.revealedObjectIds?.includes(id) ||
            obj?.surface !== 'FRONT' ||
            obj.frontInfo?.cardCode !== print
          )
            continue;
          // A member can enter LIVE and immediately leave in a single command.
          const toWaiting = moved(id, 'LIVE_ZONE', 'WAITING_ROOM', move.seq);
          if (
            !after.table.zones[
              `${seat}_${toWaiting ? 'WAITING_ROOM' : 'LIVE_ZONE'}`
            ]?.objectIds?.includes(id)
          )
            continue;
          const liveIndex = move.to.index ?? before.table.zones[`${seat}_LIVE_ZONE`]?.count ?? 0;
          if (liveIndex < 0 || liveIndex > 2) continue;
          add({
            kind: 'place',
            id,
            print,
            from,
            liveIndex,
            toWaiting,
            actor: code === rina ? 'rina' : 'shizuku',
          });
          break;
        }
      }

      // A source-bound APPLIED event also survives ordered LIVE resolution when no
      // separate confirmation window was presented to this viewer.
      if (
        before.match.phase !== GamePhase.PERFORMANCE_PHASE ||
        before.match.subPhase !== SubPhase.PERFORMANCE_LIVE_START_EFFECTS ||
        (ability && !active?.canResolveInOrder && ability !== (code === rina ? COLOR : BLADE))
      )
        continue;
      const gains = actions.flatMap((e) =>
        e.type === 'EffectFeedback' && e.mode === 'APPLIED' && e.sourceObjectId === m.id
          ? e.targets.flatMap((target) => (target.objectId === m.id ? target.changes : []))
          : []
      );
      if (code === rina) {
        const gain = gains.find((x) => x.kind === 'HEART' && x.delta > 0);
        const choice =
          ability === COLOR && confirmedChoice
            ? active?.effectChoice?.selectedOptionIds?.[0]
            : undefined;
        const color = choice ?? (gain?.kind === 'HEART' ? gain.color : undefined);
        if (color) {
          const hearts = (member: Member) =>
            member.info.hearts?.find((h) => h.color === color)?.count ?? 0;
          const earned = gain?.kind === 'HEART' && gain.color === color && hearts(m) > hearts(prev);
          if (earned || (choice && hearts(m) === hearts(prev)))
            add({ kind: 'color', color, earned });
        }
      }
      if (code === shizuku) {
        const n = gains.find((x) => x.kind === 'BLADE')?.delta ?? 0;
        if (n > 0 && (m.info.blade ?? 0) - (prev.info.blade ?? 0) >= n) add({ kind: 'blade', n });
      }
    }
  }
  return cues;
}

// When a remote snapshot precedes its events, the ordinary move renderer would
// already start the exchange. Reserve only the *observed* changes of this SEC
// and its partner. This is not sufficient to start a special animation.
function pendingExchange(before: PlayerViewState, after: PlayerViewState): string[] {
  const active = before.activeEffect;
  if (
    active?.abilityId !== SWAP ||
    !active.controllerSeat ||
    after.match.entrance ||
    after.match.endInfo
  )
    return [];
  const pre = stage(before, active.controllerSeat);
  const from = pre.find((m) => m.id === active.sourceObjectId && m.info.cardCode === yoshiko);
  if (!from) return [];
  const post = stage(after, active.controllerSeat);
  const to = post.find((m) => m.id === from.id && m.info.cardCode === yoshiko);
  if (!to || to.slot === from.slot) return [];
  const partner = pre.find((m) => m.slot === to.slot);
  return partner && post.some((m) => m.slot === from.slot && m.id === partner.id)
    ? [from.id, partner.id]
    : [from.id];
}

export function consumeBp9Transition(...args: Parameters<typeof consumePublicTransition>) {
  const result = consumePublicTransition(...args);
  const [previous, view] = args;
  const seat = previous?.view.activeEffect?.controllerSeat;
  const diner =
    result.waiting && previous && seat
      ? pendingDiner(previous.view, view, stage(previous.view, seat), stage(view, seat))
      : undefined;
  return {
    ...result,
    cues:
      previous && result.events.length ? collectBp9Cues(previous.view, view, result.events) : [],
    reserve: diner?.ride
      ? [diner.ride]
      : previous && result.waiting
        ? pendingExchange(previous.view, view)
        : undefined,
    surface: diner?.surface,
  };
}
