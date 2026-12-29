import { getMemberFrame } from '@/lib/cardFrame';
import type { Bp9Cue } from '@/lib/bp9Sec';
import { box, type StageLayout, type Box } from './drawing';

function rect(el?: Element | null) {
  const r = el?.getBoundingClientRect();
  return r?.width && r.height
    ? box(r.left + r.width / 2, r.top + r.height / 2, r.width, r.height)
    : box(0, 0, 0, 0);
}

export function revealedHandOrigin(id: string) {
  return rect(
    document.querySelector(
      `[data-battle-ui-anchor="self-hand"] [data-object-id="${CSS.escape(id)}"]`
    )
  );
}

export function measureField(
  cue: Bp9Cue,
  side: StageLayout['side'],
  images: StageLayout['images'],
  origin?: Box
): StageLayout | null {
  const root = document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
  if (!root) return null;
  const anchor = (name: string) =>
    root.querySelector<HTMLElement>(`[data-battle-ui-anchor="${side}-${name}"]`);
  const slots: Record<string, Box> = {};
  for (const pos of ['LEFT', 'CENTER', 'RIGHT']) {
    const host = anchor('stage-' + pos.toLowerCase());
    const surface = host?.firstElementChild;
    slots[pos] = rect(surface);
    const arrival = cue.kind === 'swap' ? cue.flights.find((f) => f.to === pos) : undefined;
    slots[pos].frame = getMemberFrame(
      surface,
      undefined,
      arrival ? (arrival.resting ? 90 : 0) : undefined
    );
  }
  // A collapsed opponent's drawer has no destination. Its cheer strip can still be public.
  const source = slots[cue.slot];
  if (
    cue.kind !== 'grant' &&
    (!source.w || source.y + source.h / 2 < 0 || source.y - source.h / 2 > window.innerHeight)
  )
    return null;
  if ('flights' in cue && cue.flights.some((f) => !slots[f.from].w || !slots[f.to].w)) return null;
  const layout: StageLayout = {
    w: window.innerWidth,
    h: window.innerHeight,
    slots,
    side,
    images,
    origin,
    cheer: {},
    live: rect(),
    wait: rect(),
    hand: rect(),
  };
  if (cue.kind === 'zip' || cue.kind === 'stack' || cue.kind === 'unstack') {
    // A tapped card, a pile and a target may have different bounds from their slot.
    const stageCard = (slot: string, id: string) => {
      const card = anchor('stage-' + slot.toLowerCase())?.querySelector(
        `[data-object-id="${CSS.escape(id)}"]`
      );
      const bounds = rect(card);
      bounds.frame = getMemberFrame(card);
      return bounds;
    };
    const target = stageCard(cue.slot, cue.source);
    if (!target.w) return null;
    slots[cue.slot] = target;
    if (cue.kind === 'zip') {
      const from = stageCard(cue.from, cue.giver);
      if (!from.w) return null;
      slots[cue.from] = from;
    }
    if (cue.kind === 'stack' && cue.ride) {
      layout.wait = rect(anchor('waiting-room')?.querySelector('.battle-waiting-room-pile'));
      layout.below = rect(
        anchor('stage-' + cue.slot.toLowerCase())?.querySelector(
          `[data-battle-stacked-member="${CSS.escape(cue.ride.id)}"]`
        )
      );
      if (!layout.wait.w || !layout.below.w) return null;
    }
  }
  if (cue.kind === 'place') {
    const live = anchor('live-zone')?.querySelector(`[data-battle-live-slot="${cue.liveIndex}"]`);
    const pile = anchor('waiting-room')?.querySelector('.battle-waiting-room-pile');
    layout.live = rect(live);
    layout.wait = rect(
      pile?.querySelector(`[data-battle-waiting-card="${CSS.escape(cue.id)}"]`) ?? pile
    );
    layout.hand = rect(anchor('hand'));
    if (!layout.live.w || !layout.wait.w) return null;
  }
  if (cue.kind === 'grant') {
    // The cheer canvas may cross the overlay boundary, but never a new decision.
    if (root.querySelector('[data-battle-ui-anchor="active-effect-panel"]')) return null;
    for (const strip of document.querySelectorAll('[data-cheer-strip]')) {
      const clip = rect(strip);
      if (!clip.w) continue;
      for (const el of strip.querySelectorAll<HTMLElement>('[data-cheer-card-id]')) {
        const id = 'obj_' + el.dataset.cheerCardId;
        if (!cue.ids.includes(id)) continue;
        const r = rect(el);
        if (r.w && Math.abs(r.x - clip.x) < clip.w / 2) layout.cheer[id] = r;
      }
    }
  }
  return layout;
}
