type Bounds = { left: number; top: number; width: number; height: number };
type Point = { x: number; y: number };

/** One snapshot for both screen overlays and canvas effects. The artwork may
 * live on a cropped board, a scaled canvas or the full viewport. Store its
 * corners relative to the measured box, independent of that drawing space. */
export interface MemberFrame {
  readonly style: Bounds & { transform: string; borderRadius: number };
  readonly corners: readonly Point[];
}

/** Read the unscaled slot plane, never the supersampled print or an ancestor
 * of the effects layer (which may be in a body portal). No card identity needed. */
export function getMemberFrame(
  element: Element | null | undefined,
  bounds?: Bounds,
  rotation?: number
): MemberFrame | undefined {
  if (!import.meta.env.DEV || !element || typeof window === 'undefined') return;
  const selector = '.cloud-stage .battle-card-slot[data-zone-id^="slot-"]';
  const slot =
    element.closest(selector) ??
    (element.matches('[data-battle-ui-anchor*="-stage-"] > :first-child') &&
      element.querySelector(selector));
  if (!slot) return;
  const base = slot.getBoundingClientRect();
  const rect = bounds ?? element.getBoundingClientRect();
  if (!rect.width || !rect.height || !base.width || !base.height) return;
  const plane = getComputedStyle(slot, '::before');
  if (plane.transform === 'none' || !plane.transform) return;
  // A slot indication always covers the seat. A card indication follows
  // the smaller centred print used for resting members on narrow layouts.
  const face = element === slot ? null : slot.querySelector('[data-card-surface]');
  const print = face ? getComputedStyle(face) : null;
  const width = print ? parseFloat(print.width) : base.width;
  const height = print ? parseFloat(print.height) : base.height;
  if (!(width > 0 && height > 0)) return;
  const angle = rotation ?? (print ? parseFloat(print.rotate) || 0 : 0);
  const matrix = new DOMMatrixReadOnly(plane.transform).rotate(angle);
  const cx = base.left + base.width / 2 - rect.left;
  const cy = base.top + base.height / 2 - rect.top;
  // The pivot of a projected card is not the centre of its bounding box.
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, y]) => {
    const p = matrix.transformPoint({ x: (x * width) / 2, y: (y * height) / 2 });
    return { x: (cx + p.x / p.w) / rect.width, y: (cy + p.y / p.w) / rect.height };
  });
  return {
    corners,
    style: {
      left: base.left + (base.width - width) / 2,
      top: base.top + (base.height - height) / 2,
      width,
      height,
      transform: matrix.toString(),
      borderRadius: parseFloat(plane.borderTopLeftRadius) || 0,
    },
  };
}

/** Compose motion's temporary scale or shake with the tabletop transform. */
export function frameTransform(frame: MemberFrame | undefined) {
  if (!import.meta.env.DEV || !frame) return;
  return (_: unknown, motion: string) =>
    motion && motion !== 'none' ? `${frame.style.transform} ${motion}` : frame.style.transform;
}

export function applyMemberFrame(element: HTMLElement, frame: MemberFrame) {
  const { left, top, width, height, transform, borderRadius } = frame.style;
  Object.assign(element.style, {
    left: left + 'px',
    top: top + 'px',
    width: width + 'px',
    height: height + 'px',
    borderRadius: borderRadius + 'px',
    transform,
  });
}

/** Like roundRect, append a closed subpath. Do not reset the path: shadow
 * masks often cut several members out of one larger rectangle with evenodd. */
export function appendCardFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  frame?: MemberFrame
) {
  if (!import.meta.env.DEV || !frame) {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  const q = frame.corners;
  const r = Math.min(radius, frame.style.borderRadius, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.moveTo(x + ((q[3].x + q[0].x) * w) / 2, y + ((q[3].y + q[0].y) * h) / 2);
  for (let i = 0; i < 4; i++) {
    const a = q[i],
      b = q[(i + 1) % 4];
    ctx.arcTo(x + a.x * w, y + a.y * h, x + b.x * w, y + b.y * h, r);
  }
  ctx.closePath();
}
