import { getMemberFrame } from '@/lib/cardFrame';
import { collectBattleAnimationAnchors } from '@/lib/battleAnimationEvents';
import { getLandingOrigin, type EntranceStageTarget } from '@/lib/cardEntranceLanding';

/** Re-measure at takeoff. A continuous reveal must never borrow a hand or inspection copy. */
export function readLandingSite(target: EntranceStageTarget, stageOnly: boolean) {
  const board = document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
  if (!board) return null;
  const selector = `[data-object-id="${CSS.escape(target.objectId)}"]`;
  const element = stageOnly
    ? board.querySelector<HTMLElement>(`[data-battle-ui-anchor*="-stage-"] ${selector}`)
    : document.querySelector<HTMLElement>(selector);
  if (!element) return null;
  const rect = stageOnly
    ? element.getBoundingClientRect()
    : collectBattleAnimationAnchors().cards.get(target.objectId);
  const bounds = board.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0 || !bounds.width || !bounds.height) return null;
  return { board, bounds, element, rect, ...getLandingOrigin(bounds, rect, target.orientation) };
}

export type LandingSite = NonNullable<ReturnType<typeof readLandingSite>>;

/** Project the flat landing (including its shadow) into the real slot.
 * Portraits can lend us their own transforms. Undo only the final box's
 * quarter-turn and sizing, leaving the choreography inside it untouched. */
export function projectLandingPlane(plane: HTMLElement, { element, rect, end }: LandingSite) {
  const frame = getMemberFrame(element, rect, end.rotation);
  if (!frame) return;
  const { left, top, width, height, transform } = frame.style;
  const projection = new DOMMatrix()
    .translate(left + width / 2 - end.x, top + height / 2 - end.y)
    .multiply(new DOMMatrix(transform))
    .scale(width / end.width, height / end.height)
    .rotate(-end.rotation);
  Object.assign(plane.style, {
    position: 'absolute',
    inset: '0',
    transformOrigin: `${end.x}px ${end.y}px`,
  });
  // Scrub on the existing flight clock, including a delayed first paint.
  const pose = plane.animate([{ transform: 'none' }, { transform: projection.toString() }], {
    duration: 1,
    fill: 'both',
  });
  pose.pause();
  return pose;
}

/** Flight owns the clock and contact. A portrait can keep rendering its sleeve on that same card. */
export interface LandingLeadIn {
  card: HTMLDivElement;
  paintFlight?: (site: LandingSite, shadow: HTMLDivElement | null, elapsed: number) => void;
}

export function landingTransform(
  x: number,
  y: number,
  tilt: number,
  rotation: number,
  zoom: number
) {
  return `translate(-50%, -50%) translate(${x}px, ${y}px) perspective(800px) rotateZ(${rotation}deg) rotateX(${tilt}deg) rotateY(${-tilt * 0.6}deg) scale(${zoom})`;
}
