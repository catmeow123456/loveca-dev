import type { Seat } from '@game/online';
import { markedCards } from './field';

// Preserve layout and React's resolved values. Only the painted numerals
// of the matching drawer wait for the visible arrivals.
export function holdGrant(table: HTMLElement, seat: Seat, ids: readonly string[]) {
  const tagged = new Set<HTMLElement>();
  const release = () => {
    for (const node of tagged) {
      delete node.dataset.rinHold;
      delete node.dataset.rinRead;
    }
    tagged.clear();
    delete table.dataset.rinPending;
  };
  table.dataset.rinPending = seat;
  const mark = (node: HTMLElement | null | undefined, value?: string) => {
    if (!node) return;
    tagged.add(node);
    if (value == null) node.dataset.rinHold = '1';
    else node.dataset.rinRead = value;
  };
  let previous = -1;
  function frame(t: number) {
    const badgeAt = 995,
      creditAt = 1200;
    const index = (at: number) => Math.min(ids.length, Math.max(0, Math.floor((t - at) / 108) + 1));
    const show = index(badgeAt),
      count = index(creditAt),
      pending = ids.length - count;
    const token = show * (ids.length + 1) + count;
    if (previous === token) return;
    previous = token;
    release();
    if (!pending) return;
    table.dataset.rinPending = String(pending);
    const panel = table.querySelector('[data-judgment-seat="' + seat + '"]');
    if (!panel) return;
    for (const c of markedCards(panel, ids).slice(show))
      mark(c.parentElement?.querySelector<HTMLElement>('[data-cheer-card-summary]'));
    const numerals = panel.querySelectorAll<HTMLElement>(
      ':is([data-cheer-heart-color="YELLOW"], [data-cheer-total]) [data-cheer-value]'
    );
    for (const el of numerals)
      mark(el, String(Math.max(0, Number(el.dataset.cheerValue) - pending)));
    mark(panel.querySelector<HTMLElement>('[data-cheer-requirement-summary]'), '声援中');
    mark(panel.querySelector<HTMLElement>('[data-cheer-outcome]'), '声援中');
  }
  return { frame, release };
}
