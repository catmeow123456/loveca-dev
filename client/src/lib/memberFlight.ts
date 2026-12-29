import type { MemberFrame } from './cardFrame';

/** A moving sprite already turns about its centre. Express the destination
 * in its own upright coordinates so the turn is applied exactly once.
 * A 90° sprite can be measured in a standing slot or in its turned bounds. */
export function flightFrame(
  frame: MemberFrame | undefined,
  t: number,
  turned = false,
  slotRatio = 1
): MemberFrame | undefined {
  if (!import.meta.env.DEV || !frame || t <= 0) return;
  return {
    ...frame,
    corners: frame.corners.map(({ x, y }, i) => {
      const u = i === 1 || i === 2 ? 1 : 0,
        v = i >= 2 ? 1 : 0;
      const x1 = turned ? 0.5 + (y - 0.5) * slotRatio : x;
      const y1 = turned ? 0.5 - (x - 0.5) / slotRatio : y;
      return { x: u + (x1 - u) * t, y: v + (y1 - v) * t };
    }),
  };
}

/** Paint inside the caller's rounded clip. Canvas has affine transforms only.
 * A few thin strips follow the varying width of the trapezoid without
 * stretching a rectangular print past its rim. Preserve the current path. */
export function drawFlightPrint(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  w: number,
  h: number,
  frame?: MemberFrame
) {
  if (!import.meta.env.DEV || !frame) {
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
    return;
  }
  const [a, b, c, d] = frame.corners;
  const dx = a.x - b.x + c.x - d.x,
    dy = a.y - b.y + c.y - d.y;
  const rows = Math.abs(dx * w) >= Math.abs(dy * h);
  const n = Math.max(1, Math.min(12, Math.ceil(Math.max(Math.abs(dx * w), Math.abs(dy * h)))));
  ctx.save();
  ctx.translate(-w / 2, -h / 2);
  ctx.scale(w, h);
  for (let i = 0; i < n; i++) {
    const mid = (i + 0.5) / n,
      u = rows ? 0.5 : mid,
      v = rows ? mid : 0.5;
    // Tangent of the bilinear map at the middle of this strip.
    ctx.save();
    ctx.transform(
      b.x - a.x + dx * v,
      b.y - a.y + dy * v,
      d.x - a.x + dx * u,
      d.y - a.y + dy * u,
      a.x - dx * u * v,
      a.y - dy * u * v
    );
    const band = new Path2D();
    const pad = 1 / (rows ? h : w);
    if (rows) band.rect(-pad, i / n - pad, 1 + 2 * pad, 1 / n + 2 * pad);
    else band.rect(i / n - pad, -pad, 1 / n + 2 * pad, 1 + 2 * pad);
    ctx.clip(band);
    ctx.drawImage(image, -0.5 / w, -0.5 / h, 1 + 1 / w, 1 + 1 / h);
    ctx.restore();
  }
  ctx.restore();
}
