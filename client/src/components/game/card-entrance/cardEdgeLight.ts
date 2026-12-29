import { clamp, fade, glow, type C, type Point } from './ren/light';
import { appendCardFrame, getMemberFrame, type MemberFrame } from '@/lib/cardFrame';

// One snapshot of visible silhouettes per effect. Never read a card face or zone contents.
type Box = { x: number; y: number; w: number; h: number; frame?: MemberFrame };
export function cardEdges(board: HTMLElement, bounds: DOMRect, ignore = '') {
  const seen = new Set<string>();
  const cards: Box[] = [];
  for (const el of board.querySelectorAll<HTMLElement>(
    '[data-battle-ui-anchor*="-stage-"] [data-object-id], [data-hand-card-slot] [data-object-id]'
  )) {
    const id = el.dataset.objectId;
    if (!id || id === ignore || seen.has(id)) continue;
    const b = el.getBoundingClientRect();
    if (
      b.width < 18 ||
      b.height < 24 ||
      (el.checkVisibility
        ? !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
        : getComputedStyle(el).visibility !== 'visible')
    )
      continue;
    seen.add(id);
    cards.push({
      x: b.left - bounds.left,
      y: b.top - bounds.top,
      w: b.width,
      h: b.height,
      frame: getMemberFrame(el, b),
    });
  }
  return cards;
}
export function bounce(
  c: C,
  boxes: Box[],
  origin: Point,
  reach: number,
  amount: number,
  tint: string
) {
  if (amount < 0.01) return;
  c.save();
  c.globalCompositeOperation = 'screen';
  for (const { x, y, w, h, frame } of boxes) {
    const cx = x + w / 2,
      cy = y + h / 2,
      dx = origin.x - cx,
      dy = origin.y - cy;
    const f = clamp(amount * (1 - fade(0, reach, Math.hypot(dx, dy))));
    if (f < 0.025) continue;
    const l = clamp(dx / w + 0.5) * w + x,
      v = clamp(dy / h + 0.5) * h + y;
    const r = Math.min(w, h) * 0.064;
    const grad = c.createRadialGradient(l, v, 0, l, v, 0.93 * Math.max(w, h));
    grad.addColorStop(0, tint);
    grad.addColorStop(0.42, tint + '87');
    grad.addColorStop(1, tint + '00');
    c.beginPath();
    appendCardFrame(c, x, y, w, h, r, frame);
    c.lineWidth = 1.5;
    c.strokeStyle = grad;
    c.globalAlpha = f;
    c.stroke();
    c.globalAlpha = f * 0.31;
    c.fillStyle = grad;
    c.fill();
    c.save();
    c.clip();
    glow(c, l, v, 0.42 * w, 0.056 * h, tint, f * 0.8);
    c.restore();
  }
  c.restore();
}
