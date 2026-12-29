import { getMemberFrame } from '@/lib/cardFrame';
import type { Bp67Cue } from '@/lib/bp67Sec';
import type { PlayerViewState } from '@game/online';
import { OrientationState } from '@game/shared/types/enums';
import { energyButtons } from './energy';
import { box, type Box } from '../bp9-sec/drawing';

export type Layout = {
  source: Box;
  from: Box;
  to: Box;
  cards: Box[];
  width: number;
  height: number;
  up: number;
};
export type Measurement = {
  host: HTMLElement;
  layout: Layout;
  left: number;
  top: number;
  inline: boolean;
  refresh?: () => void;
};

function rect(node?: Element | null) {
  const r = node?.getBoundingClientRect();
  return r && r.width && r.height
    ? box(r.x + r.width / 2, r.y + r.height / 2, r.width, r.height)
    : null;
}
const empty = box(0, 0, 0);
const slots = ['LEFT', 'CENTER', 'RIGHT'] as const;
function memberSlot(view: PlayerViewState, cue: Bp67Cue, id: string) {
  return slots.find(
    (slot) => view.table.zones[`${cue.seat}_MEMBER_${slot}`]?.slotMap?.[slot] === id
  );
}

export function stillVisible(cue: Bp67Cue, view: PlayerViewState) {
  if (view.match.endInfo || view.match.entrance || !memberSlot(view, cue, cue.source)) return false;
  if ('target' in cue && !memberSlot(view, cue, cue.target)) return false;
  if ('from' in cue && !memberSlot(view, cue, cue.from)) return false;
  if (cue.kind === 'sunset' || cue.kind === 'glass') {
    const e = view.activeEffect;
    return (
      e?.sourceObjectId === cue.source &&
      e.publicRevealAutoAdvanceAt != null &&
      e.revealedObjectIds?.length === cue.ids.length &&
      cue.ids.every((id, i) => e.revealedObjectIds?.[i] === id)
    );
  }
  if (cue.kind === 'cherry')
    return view.objects[cue.source]?.orientation === OrientationState.WAITING;
  if (cue.kind === 'tide' || cue.kind === 'fizz' || cue.kind === 'ice') {
    const ids = view.table.zones[`${cue.seat}_ENERGY_ZONE`]?.objectIds;
    return cue.ids.every(
      (id) =>
        ids?.includes(id) &&
        (cue.kind === 'ice' || view.objects[id]?.orientation === OrientationState.ACTIVE)
    );
  }
  return true;
}

/** The reveal canvas is inside the real grid. The cards, title, controls and
 * hit testing stay with the stock components, including on scroll. */
function reveal(cue: Extract<Bp67Cue, { kind: 'sunset' | 'glass' }>): Measurement | null {
  const grid = document.querySelector<HTMLElement>(
    `[data-bp67-reveal="${cue.kind}"] .battle-card-candidate-grid`
  );
  if (!grid || !grid.offsetWidth || !grid.offsetHeight) return null;
  const nodes = cue.ids.map((id) =>
    grid.querySelector(
      `[data-battle-ui-object-id="${CSS.escape(id.replace(/^obj_/, ''))}"] .battle-card-candidate-art`
    )
  );
  if (nodes.some((n) => !n)) return null;
  const width = grid.offsetWidth,
    height = grid.offsetHeight;
  const layout: Layout = {
    source: empty,
    from: empty,
    to: empty,
    cards: [],
    width,
    height,
    up: -1,
  };
  const refresh = () => {
    const b = grid.getBoundingClientRect();
    if (!b.width || !b.height) return;
    const scale = width / b.width;
    layout.cards = nodes.map((n) => {
      const a = n!.getBoundingClientRect();
      return box(
        (a.x - b.x + a.width / 2) * scale,
        (a.y - b.y + a.height / 2) * scale,
        a.width * scale,
        a.height * scale
      );
    });
  };
  refresh();
  return { host: grid, inline: true, left: 0, top: 0, layout, refresh };
}

/** Draw only inside the neighbourhood of the visible source and recipients. */
export function measure(
  cue: Bp67Cue,
  view: PlayerViewState,
  layer: HTMLElement
): Measurement | null {
  if (cue.kind === 'glass' || cue.kind === 'sunset') return reveal(cue);
  const board = document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
  if (!board) return null;
  const side = cue.seat === view.match.viewerSeat ? 'self' : 'opponent';
  const anchor = (name: string) =>
    board.querySelector<HTMLElement>(`[data-battle-ui-anchor="${side}-${name}"]`);
  const stage = (id: string) => {
    const slot = memberSlot(view, cue, id);
    const host = slot && anchor('stage-' + slot.toLowerCase());
    const r = rect(host?.firstElementChild);
    if (
      !r ||
      r.x + r.w / 2 < 0 ||
      r.x - r.w / 2 > window.innerWidth ||
      r.y + r.h / 2 < 0 ||
      r.y - r.h / 2 > window.innerHeight
    )
      return null;
    const waiting = view.objects[id]?.orientation === OrientationState.WAITING;
    // The flat board has a 2px inset. The projected print fills the slot
    // and may still be turning when this one-shot effect takes its snapshot.
    const w = waiting ? r.h : r.w,
      h = waiting ? r.w : r.h;
    const frame = getMemberFrame(
      host?.firstElementChild,
      {
        left: r.x - w / 2,
        top: r.y - h / 2,
        width: w,
        height: h,
      },
      waiting ? 90 : 0
    );
    if (frame) return { ...box(r.x, r.y, w, h), frame };
    return waiting ? box(r.x, r.y, r.h - 4, r.w - 4) : box(r.x, r.y, r.w - 4, r.h - 4);
  };
  const source = stage(cue.source);
  if (!source) return null;
  // A mobile target selector rises from the bottom and can cover the
  // lower halves of both members just as the second ability starts.
  const topEdge =
    (cue.kind === 'signal' || cue.kind === 'relay') &&
    window.innerWidth < 768 &&
    !!view.activeEffect;
  const up = topEdge || side === 'opponent' ? 1 : -1;
  let from: Box | null = source;
  let to: Box | null = source;
  let cards: Box[] = [];
  let refresh: (() => void) | undefined;
  const pile = (name: string) =>
    rect(anchor(name)?.querySelector('.battle-resource-pile') ?? anchor(name));
  switch (cue.kind) {
    case 'signal':
    case 'unwind':
    case 'relay':
      to = stage(cue.target);
      if (cue.kind === 'relay') from = stage(cue.from);
      break;
    case 'bookmark':
      from = pile('waiting-room');
      to = pile('main-deck');
      break;
    case 'beach': {
      from = pile('waiting-room');
      const hand = rect(anchor('hand'));
      to = hand ? box(hand.x, hand.y + up * hand.h * 0.13, hand.h * 0.61, hand.h * 0.87) : null;
      break;
    }
    case 'bounce': {
      const live = rect(anchor('live-zone'));
      to = live ? box(live.x, live.y, live.h * 1.3, live.h) : null;
      break;
    }
    case 'soda':
      from = pile('energy-deck');
      break;
    case 'fizz':
    case 'tide':
    case 'ice': {
      const nodes = energyButtons(view, cue.seat, cue.ids);
      // The press target keeps the final box while the button turns inside it.
      const read = () =>
        nodes
          .map((n) => rect(cue.kind === 'ice' ? n : n?.parentElement))
          .filter((v): v is Box => !!v);
      cards = read();
      if (!cards.length) return null;
      to = cards[0];
      refresh = () => {
        const next = read();
        if (next.length === cards.length) cards.splice(0, cards.length, ...next);
      };
      break;
    }
  }
  if (!from || !to) return null;
  const bounds = [source, from, to, ...cards];
  const margin = Math.max(95, Math.min(source.w, source.h) * 1.65);
  const left = Math.max(0, Math.floor(Math.min(...bounds.map((b) => b.x - b.w * 0.5)) - margin));
  const top = Math.max(0, Math.floor(Math.min(...bounds.map((b) => b.y - b.h * 0.5)) - margin));
  const width =
    Math.min(
      window.innerWidth,
      Math.ceil(Math.max(...bounds.map((b) => b.x + b.w * 0.5)) + margin)
    ) - left;
  const height =
    Math.min(
      window.innerHeight,
      Math.ceil(Math.max(...bounds.map((b) => b.y + b.h * 0.5)) + margin)
    ) - top;
  if (width < 1 || height < 1) return null;
  return {
    host: layer,
    left,
    top,
    inline: false,
    layout: { width, height, source, from, to, cards, up },
    refresh,
  };
}
