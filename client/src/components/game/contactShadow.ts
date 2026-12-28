// Approximate the short, soft edge of an opaque object with ordinary strokes.
// A real shadowBlur on an animated path can stall the first GPU raster pass.
// All callers rotate and scale uniformly. Keep the shadow in screen pixels
// so it does not grow with a magnified card or rotate with the bell.
const feather = [
  [1.9, 0.045],
  [1.38, 0.085],
  [0.94, 0.13],
  [0.55, 0.16],
  [0.21, 0.18],
] as const;

export function fillRaised(
  c: CanvasRenderingContext2D,
  path: Path2D,
  shadow: string,
  blur: number,
  dy: number,
  dx = 0
) {
  const m = c.getTransform();
  const scale = Math.hypot(m.a, m.b);
  if (!scale) return;
  c.save();
  c.setTransform(m.a, m.b, m.c, m.d, m.e + dx, m.f + dy);
  c.lineJoin = 'round';
  c.strokeStyle = c.fillStyle = shadow;
  const alpha = c.globalAlpha;
  c.globalAlpha = alpha * 0.63;
  c.fill(path);
  for (const [width, amount] of feather) {
    c.lineWidth = (width * blur) / scale;
    c.globalAlpha = alpha * amount;
    c.stroke(path);
  }
  c.restore();
  c.fill(path);
}
