import { BATTLE_ANIMATION_DRAG_RELEASE } from '@/lib/battleAnimationEvents';
import { BATTLE_CARD_MOVE_DURATION_MS } from '@/lib/battleAnimationSequencing';

/**
 * The normal flight owns timing, movement, occlusion and cancellation. Project
 * just its print, leaving the destination and the engine's anchors untouched.
 */
export function followMemberLandings(root: HTMLElement, reduce: MediaQueryList) {
  let clear = () => {};
  function released(event: Event) {
    clear();
    const { objectId } = (event as CustomEvent<{ objectId: string }>).detail;
    const id = CSS.escape(objectId);
    const card = `[data-card-surface][data-object-id="${id}"]`;
    const drag = `[data-battle-drag-card] > ${card}`;
    const held = root.querySelector<HTMLElement>(drag);
    if (!held?.parentElement) return;
    const source = getComputedStyle(held);
    const width = parseFloat(source.width);
    const height = parseFloat(source.height);
    const lift = getComputedStyle(held.parentElement).transform;

    // A cancelled drag never occupies a slot. A confirmed placement can
    // leave a second, smaller dnd-kit return copy over the flight for 250ms.
    const observer = new MutationObserver(() => {
      const face = root.querySelector<HTMLElement>(
        `.battle-card-slot[data-zone-id^="slot-"] ${card}`
      );
      if (!face) return;
      const copy = root.querySelector<HTMLElement>(drag)?.parentElement;
      if (copy) copy.style.visibility = 'hidden';
      if (reduce.matches) return clear();

      // A dedicated entrance has no ordinary flight for us to project.
      const image = root.querySelector<HTMLImageElement>(
        `[data-battle-card-move="${id}"][data-battle-card-move-target] > img`
      );
      if (!image) return;
      clear();
      const plane = face.parentElement;
      if (!plane?.parentElement || face.classList.contains('rotate-90')) return;

      const print = getComputedStyle(face);
      const projection = getComputedStyle(plane);
      const w = parseFloat(print.width);
      const h = parseFloat(print.height);
      if (!(w && h && width && height) || projection.transform === 'none') return;

      // Motion aims at the projected bounding box. Its center differs from
      // the card's pivot, notably in the two outside columns. Render at real
      // print size so the 2D flight's size cap cannot clip or shrink the art.
      const slot = plane.parentElement.getBoundingClientRect();
      const bounds = face.getBoundingClientRect();
      const dx = (slot.left + slot.right - bounds.left - bounds.right) / 2;
      const dy = (slot.top + slot.bottom - bounds.top - bounds.bottom) / 2;
      image.style.width = print.width;
      image.style.height = print.height;
      image.parentElement?.classList.add('stage-landing');
      image.animate(
        [
          { transform: `${lift} scale(${width / w}, ${height / h})` },
          {
            transform: `translate(${dx}px, ${dy}px) scale(${projection.zoom}) ${projection.transform}`,
          },
        ],
        {
          duration: BATTLE_CARD_MOVE_DURATION_MS * 0.9,
          easing: 'cubic-bezier(0.2, 0.64, 0.28, 1)',
          fill: 'both',
        }
      );
    });
    observer.observe(root, { childList: true, subtree: true });
    const expiry = window.setTimeout(() => observer.disconnect(), BATTLE_CARD_MOVE_DURATION_MS * 2);
    clear = () => {
      clearTimeout(expiry);
      observer.disconnect();
    };
  }
  const cancelPending = () => clear();
  document.addEventListener('pointerdown', cancelPending, true);
  document.addEventListener(BATTLE_ANIMATION_DRAG_RELEASE, released);
  return () => {
    clear();
    document.removeEventListener('pointerdown', cancelPending, true);
    document.removeEventListener(BATTLE_ANIMATION_DRAG_RELEASE, released);
  };
}
