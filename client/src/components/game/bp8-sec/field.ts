import { getMemberFrame } from '@/lib/cardFrame';
import { measureRecoveryHandPose } from '@/lib/recoveryCardMotion';
import type { Bp8Cue as Cue } from '@/lib/bp8Sec';
import { type Box, type Stage, box } from './light';
function rect(el?: Element | null): Box {
  const r = el?.getBoundingClientRect();
  return r && r.width && r.height
    ? box(r.x + r.width / 2, r.y + r.height / 2, r.width, r.height)
    : box(0, 0, 0);
}
function object(root: Element | null, id: string) {
  return rect(root?.querySelector('[data-object-id="' + CSS.escape(id) + '"]'));
}
const anchor = (root: Element, n: string) =>
  root.querySelector('[data-battle-ui-anchor="' + n + '"]');
// The judgment drawer can move the board after the effect starts. Read the
// illuminated silhouettes and both sources from the same visible stage frame.
export function stageCards(board: Element, side: Stage['side'], cue: Cue) {
  let focus = box(0, 0, 0),
    mate = box(0, 0, 0);
  const slots: Box[] = [];
  for (const card of board.querySelectorAll<HTMLElement>(
    `[data-battle-ui-anchor^="${side}-stage-"] [data-object-id]`
  )) {
    const b = rect(card);
    if (!b.w) continue;
    b.frame = getMemberFrame(card);
    slots.push(b);
    if (card.dataset.objectId === cue.source) focus = b;
    if (cue.kind === 'duet' && card.dataset.objectId === cue.rinId) mate = b;
  }
  return { focus, mate, slots };
}
export function handDestination(board: Element, side: Stage['side'], id: string): Stage['to'] {
  if (side === 'opponent') {
    // PlayerArea reserves the last anonymous sleeve for one arrival. Measuring
    // its painted rectangle includes the row's responsive scale, without an ID.
    const sleeves = anchor(board, 'opponent-hand')?.querySelectorAll(':scope > .battle-card-face');
    return sleeves?.length ? rect(sleeves[sleeves.length - 1]) : undefined;
  }
  const pose = measureRecoveryHandPose(id);
  if (!pose) return;
  const { left, top, width, height, rotation } = pose;
  return {
    ...box(left + width / 2, top + height / 2, width, height),
    angle: (rotation * Math.PI) / 180,
  };
}
export function measure(board: Element, cue: Cue, side: Stage['side']): Stage {
  const mobile = matchMedia('(max-width:767px)').matches;
  const here = (n: string) => anchor(board, side + '-' + n);
  const hand = rect(here('hand')),
    wait = rect(
      here('waiting-room')?.querySelector('.battle-waiting-room-pile') ?? here('waiting-room')
    );
  const pile = here('main-deck'),
    deck = rect(pile?.querySelector('[data-object-id]') ?? pile);
  if (deck.w > 0 && deck.h > deck.w * 1.6) {
    deck.y += 8;
    deck.h = deck.w * 1.4;
  }
  const w = innerWidth,
    h = innerHeight,
    top = Math.max(0, board.getBoundingClientRect().top);
  const s: Stage = {
    w,
    h,
    top,
    bottom: h,
    mobile,
    side,
    deck,
    wait,
    ...stageCards(board, side, cue),
    hand,
    panel: box(0, 0, 0),
    strip: box(0, 0, 0),
    hearts: box(0, 0, 0),
    hits: [],
  };
  if (cue.kind === 'recover') s.to = handDestination(board, side, cue.card);
  if (cue.kind === 'lift' && cue.from === 'hand' && side === 'self')
    s.from = object(here('hand'), cue.card);
  return s;
}
export function markedCards(root: Element, ids: readonly string[]) {
  return [...root.querySelectorAll<HTMLElement>('[data-cheer-object-id]')].filter((el) =>
    ids.includes(el.dataset.cheerObjectId!)
  );
}

export function judgment(board: HTMLElement, s: Stage, cue: Cue) {
  const node = board.querySelector('[data-cheer-strip][data-cheer-seat="' + cue.seat + '"]'),
    panel = node?.closest('[data-battle-ui-anchor="judgment-panel"]');
  s.panel = rect(panel);
  s.strip = rect(node);
  s.hearts = rect(panel?.querySelector('[data-cheer-heart-color="YELLOW"] img'));
  s.hits = [];
  if (!node) return;
  const ids = cue.kind === 'duet' ? cue.ids : cue.kind === 'run' ? cue.marks.map((m) => m.id) : [];
  s.hits = markedCards(node, ids)
    .map((el) => rect(el))
    .filter((b) => b.w && Math.abs(b.x - s.strip.x) < s.strip.w * 0.5);
}

export function focusTargets(board: HTMLElement, ids: readonly string[], seat: string) {
  const row = board.querySelector<HTMLElement>(
    '[data-cheer-strip][data-cheer-seat="' + seat + '"]'
  );
  if (!row) return false;
  const panel = row.closest('[data-battle-ui-anchor="judgment-panel"]');
  const transform = panel && getComputedStyle(panel).transform;
  if (transform && transform !== 'none' && Math.abs(new DOMMatrixReadOnly(transform).m41) > 1)
    return false;
  const targets = markedCards(row, ids).map((e) => e.getBoundingClientRect());
  if (!targets.length) return false;
  const strip = row.getBoundingClientRect();
  const right = Math.max(...targets.map((r) => r.right)) - strip.right;
  const left = Math.min(...targets.map((r) => r.left)) - strip.left;
  if (right > 0 || left < 0) row.scrollLeft += right > 0 ? right + 5 : left - 5;
  return true;
}
