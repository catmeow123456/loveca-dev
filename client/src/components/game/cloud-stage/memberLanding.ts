import { BATTLE_ANIMATION_DRAG_RELEASE } from '@/lib/battleAnimationEvents';
import { BATTLE_CARD_MOVE_DURATION_MS } from '@/lib/battleAnimationSequencing';

interface ReleasePose {
  id: string;
  width: number;
  height: number;
  lift: string;
}

const surface = (id: string) => `[data-card-surface][data-object-id="${CSS.escape(id)}"]`;
const member = (root: HTMLElement, id: string) =>
  root.querySelector<HTMLElement>(`.battle-card-slot[data-zone-id^="slot-"] ${surface(id)}`);

/** Let the normal flight keep its path, timing, fan angle and occlusion.
 * Only the print inside it changes from hand pose to the projected slot. */
function projectLanding(root: HTMLElement, flight: HTMLElement, release?: ReleasePose) {
  const id = flight.dataset.battleCardMove;
  const image = flight.querySelector<HTMLImageElement>(':scope > img');
  const face = id && member(root, id);
  const plane = face && face.parentElement;
  if (!image || !face || !plane || !plane.parentElement || face.classList.contains('rotate-90'))
    return;

  // A click starts at the movement layer's unrotated hand size. On drag,
  // retain the lift and true print size measured before the overlay vanished.
  const held = release?.id === id ? release : undefined;
  const width = held?.width ?? parseFloat(flight.style.width);
  const height = held?.height ?? parseFloat(flight.style.height);
  const lift = held && held.lift !== 'none' ? held.lift : '';
  const print = getComputedStyle(face);
  const projection = getComputedStyle(plane);
  const w = parseFloat(print.width);
  const h = parseFloat(print.height);
  if (!(w && h && width && height) || projection.transform === 'none') return;

  // Motion targets the bounding box. The card pivots about the centre of
  // the slot, which differs from that box, especially on the outer wings.
  const slot = plane.parentElement.getBoundingClientRect();
  const bounds = face.getBoundingClientRect();
  const dx = (slot.left + slot.right - bounds.left - bounds.right) / 2;
  const dy = (slot.top + slot.bottom - bounds.top - bounds.bottom) / 2;
  image.style.setProperty('--print-width', print.width);
  image.style.setProperty('--print-height', print.height);
  flight.classList.add('stage-landing');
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
}

export function followMemberLandings(root: HTMLElement, reduce: MediaQueryList) {
  let pose: ReleasePose | undefined;
  let pending: MutationObserver | undefined;
  let expiry: number | undefined;
  function clear() {
    pending?.disconnect();
    clearTimeout(expiry);
    pose = undefined;
  }
  function released(event: Event) {
    clear();
    const { objectId: id } = (event as CustomEvent<{ objectId: string }>).detail;
    const drag = `[data-battle-drag-card] > ${surface(id)}`;
    const held = root.querySelector<HTMLElement>(drag);
    if (!held?.parentElement) return;
    const source = getComputedStyle(held);
    pose = {
      id,
      width: parseFloat(source.width),
      height: parseFloat(source.height),
      lift: getComputedStyle(held.parentElement).transform,
    };
    // Only hide dnd-kit's return copy after the same card really entered a
    // slot. Cancelled moves keep their return, dedicated entries keep ownership.
    pending = new MutationObserver(() => {
      if (!member(root, id)) return;
      const copy = root.querySelector<HTMLElement>(drag)?.parentElement;
      if (copy) copy.style.visibility = 'hidden';
      pending?.disconnect();
    });
    pending.observe(root, { childList: true, subtree: true });
    expiry = window.setTimeout(clear, BATTLE_CARD_MOVE_DURATION_MS * 2);
  }

  // Both click-to-play and drag-to-play create the same confirmed movement.
  // Observe only new children of the flight layer, never cursor movement.
  const layer = root.querySelector('[data-battle-animation-layer]');
  const entries = new MutationObserver((records) => {
    if (reduce.matches) return;
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof HTMLElement && node.hasAttribute('data-battle-member-entry')) {
          projectLanding(root, node, pose);
        }
      }
    }
  });
  if (layer) entries.observe(layer, { childList: true });
  document.addEventListener('pointerdown', clear, true);
  document.addEventListener(BATTLE_ANIMATION_DRAG_RELEASE, released);
  return () => {
    clear();
    entries.disconnect();
    layer?.querySelectorAll('.stage-landing > img').forEach((image) => {
      image.getAnimations().forEach((animation) => animation.cancel());
    });
    document.removeEventListener('pointerdown', clear, true);
    document.removeEventListener(BATTLE_ANIMATION_DRAG_RELEASE, released);
  };
}
