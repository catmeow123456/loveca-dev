import type { PlayerViewState } from '@game/online';
import {
  getCareEffectCues,
  getKotoriSecSourceId,
  getVisibleKotoriKeep,
} from '@/lib/kotoriAyumuEffects';
import { BATTLE_UI_ANCHORS } from '@/lib/battleUiAnchors';
import type { KotoriChoiceAnchor } from '@/lib/careMovementPresentation';

// On confirmation the viewer's selection grid disappears in the next React commit.
// Sample just that face, without looking at any other choice.
export function captureKotoriChoice(
  before: PlayerViewState | null,
  after: PlayerViewState | null
): KotoriChoiceAnchor | undefined {
  if (!after || before?.activeEffect?.stepId !== 'DISCARD_LOOK_SELECT_TAKE') return;
  const cue = getCareEffectCues(before, after).find((c) => c.kind === 'KOTORI_KEEP');
  if (!cue || !getKotoriSecSourceId(after, cue.sourceId)) return;
  const objectId = getVisibleKotoriKeep(before, after, cue.ownerSeat);
  if (!objectId) return;
  const id = CSS.escape(objectId.replace(/^obj_/, ''));
  const face = document.querySelector<HTMLElement>(
    `[data-battle-ui-anchor="${BATTLE_UI_ANCHORS.ACTIVE_EFFECT_SELECTION}"] button[data-battle-ui-object-id="${id}"] .battle-card-candidate-art .battle-card-face`
  );
  if (
    !face ||
    (face.checkVisibility &&
      !face.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
  )
    return;
  const { width, height, left, top, right, bottom } = face.getBoundingClientRect();
  if (
    width < 9 ||
    height < 9 ||
    left < 0 ||
    top < 0 ||
    right > window.innerWidth ||
    bottom > window.innerHeight
  )
    return;
  const image = face.querySelector<HTMLImageElement>('[data-card-surface] img');
  return {
    objectId,
    face: { left, top, width, height, rotation: 0 },
    image: image?.complete && image.naturalWidth ? image : undefined,
  };
}
