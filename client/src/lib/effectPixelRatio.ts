/**
 * Limit full-screen backing stores, not CSS geometry or the card/portrait DOM.
 * Soft light uses the Snow halation budget. Layers carrying moving type or cards
 * retain extra detail and at least one pixel per CSS pixel on ordinary screens.
 */
export function effectPixelRatio(
  width: number,
  height: number,
  detail: 'light' | 'card' = 'light',
  dpr = globalThis.devicePixelRatio || 1
) {
  const area = Math.max(1, width * height);
  const budget = detail === 'card' ? Math.max(4_194_304, area) : 2_180_000;
  return Math.min(dpr, 2, Math.sqrt(budget / area), 4096 / Math.max(width, height, 1));
}
