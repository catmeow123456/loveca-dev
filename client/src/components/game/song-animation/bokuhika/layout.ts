import { clamp, smooth } from './timing';
import { effectPixelRatio } from '@/lib/effectPixelRatio';
import { appendCardFrame, getMemberFrame, type MemberFrame } from '@/lib/cardFrame';
import { BOKUHIKA_CAST as cast } from '../bokuhikaCast';
type Rect = { x: number; y: number; w: number; h: number; frame?: MemberFrame };
export function visibleCards(bounds: DOMRect) {
  const boxes: { id: string | null; box: Rect; weight: number }[] = [];
  // Only measure rendered surfaces. Never inspect the card face or read a hand ID.
  const selector =
    '[data-card-surface],.battle-hand-zone .battle-card-face,.battle-deck-pile,[data-battle-ui-anchor$="-energy-zone"] [data-object-id]';
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    if (
      el.parentElement?.closest(selector) ||
      (el.classList.contains('battle-deck-pile') && !el.querySelector('img'))
    )
      continue;
    const r = el.getBoundingClientRect();
    const visible = el.closest('[data-mobile-tabletop]')?.getBoundingClientRect();
    if (
      r.width < 5 ||
      r.height < 5 ||
      r.bottom < bounds.top ||
      r.top >= bounds.bottom ||
      r.right < bounds.left ||
      r.left >= bounds.right
    )
      continue;
    if (visible && (r.top < visible.top - 2 || r.bottom > visible.bottom + 2)) continue;
    if (el.closest('[hidden],[inert][aria-hidden="true"]')) continue;
    const zone = el.closest('[data-battle-ui-anchor]')?.getAttribute('data-battle-ui-anchor') ?? '';
    const weight = zone.includes('energy-zone')
      ? 0.23
      : zone.includes('hand')
        ? 0.45
        : zone.includes('stage') || zone.endsWith('live-zone')
          ? 1
          : 0.57;
    boxes.push({
      id: zone.endsWith('-live-zone') ? el.getAttribute('data-object-id') : null,
      box: {
        x: r.x - bounds.x,
        y: r.y - bounds.y,
        w: r.width,
        h: r.height,
        frame: getMemberFrame(el, r),
      },
      weight,
    });
  }
  return boxes;
}
// The same angle drives a portrait, its petal, its light path and the static fallback.
// Fanning the lower four a little further apart keeps the two bottom faces separated
// on portrait phones, while leaving the desktop arrangement unchanged.
export function flowerLayout(w: number, h: number, pixelRatio = effectPixelRatio(w, h, 'card')) {
  const cx = w * 0.5,
    cy = h * 0.506;
  const aspect = w / h,
    phone = clamp((1.05 - aspect) * 2.1);
  const rx = Math.min(0.454 * w, 0.555 * h, 604);
  const ry = Math.min(0.432 * h, (0.67 - 0.057 * phone) * w, 488);
  const radius = Math.min(rx, ry);
  const dpr = Math.min(pixelRatio, Math.sqrt(2760000 / (w * h)));
  const width = Math.round(w * dpr),
    height = Math.round(h * dpr);
  const cardW = Math.min(352, w * 0.421, radius * (0.76 + 0.084 * phone), h * 0.398);
  const bearings = new Float32Array(
    cast.map((_, i) => {
      const a = (i * 2 * Math.PI) / cast.length - Math.PI / 2;
      const delta = 0.019 * Math.cos(a) + 0.016 * Math.sin(2 * a);
      const fan = 0.054 * Math.sign(Math.cos(a)) * smooth(0, 1, Math.sin(a));
      return a + delta - phone * fan;
    })
  );
  return { w, h, cx, cy, rx, ry, radius, bearings, width, height, dpr, phone, cardW };
}

export function layout(node: HTMLElement, sourceId?: string) {
  const b = node.getBoundingClientRect();
  const cards = visibleCards(b);
  const source = sourceId ? cards.find((c) => c.id === sourceId)?.box : undefined;
  return { ...flowerLayout(b.width || 1, b.height || 1), cards, source };
}
export type Layout = ReturnType<typeof layout>;
// Precompute where light can catch real card stock. R and G store edge and soft falloff.
// The blue channel isolates the one public song. There is no table screenshot or texture copy.
export function receiverMask(l: Layout) {
  const bitmap = document.createElement('canvas');
  const scale = Math.min(l.dpr, 1.45);
  bitmap.width = Math.max(1, Math.round(l.w * scale));
  bitmap.height = Math.max(1, Math.round(l.h * scale));
  const c = bitmap.getContext('2d')!;
  c.scale(scale, scale);
  c.fillStyle = 'black';
  c.fillRect(0, 0, l.w, l.h);
  c.globalCompositeOperation = 'lighter';
  for (const { box: r, weight } of l.cards) {
    const { x, y, w, h } = r;
    const song = r === l.source;
    const rr = Math.min(7, Math.min(w, h) * 0.065);
    c.save();
    c.beginPath();
    appendCardFrame(c, x + 0.35, y + 0.35, w - 0.7, h - 0.7, rr, r.frame);
    if (song) {
      c.fillStyle = '#0000a0';
      c.fill();
      c.strokeStyle = '#000060';
      c.lineWidth = 2 * c.getTransform().a;
      c.stroke();
    }
    const dx = x + w * 0.5 - l.cx,
      dy = y + h * 0.5 - l.cy;
    const inv = 1 / Math.max(1, Math.hypot(dx, dy));
    const dx1 = dx * inv,
      dy1 = dy * inv,
      dist = 0.5 * (Math.abs(w * dx1) + Math.abs(h * dy1));
    const facingX = x + w * 0.5 - dx1 * dist,
      facingY = y + h * 0.5 - dy1 * dist;
    const edge = c.createLinearGradient(
      facingX,
      facingY,
      facingX + dx1 * (dist * 2 + 1),
      facingY + dy1 * (dist * 2 + 1)
    );
    edge.addColorStop(0, '#ff0000');
    edge.addColorStop(0.27, '#840000');
    edge.addColorStop(1, '#0e0000');
    c.lineWidth = clamp(Math.min(w, h) * 0.012, 0.65, 1.7);
    c.globalAlpha = weight;
    c.strokeStyle = edge;
    c.stroke();
    c.clip();
    const diffuse = c.createLinearGradient(
      facingX,
      facingY,
      facingX + dx1 * (dist * 1.9 + 1),
      facingY + dy1 * (dist * 1.9 + 1)
    );
    diffuse.addColorStop(0, '#00f000');
    diffuse.addColorStop(0.2, '#007800');
    diffuse.addColorStop(0.72, '#002400');
    diffuse.addColorStop(1, '#001400');
    c.fillStyle = diffuse;
    c.fill();
    c.restore();
  }
  return bitmap;
}
export function makeAtlas(art: HTMLImageElement[]) {
  const tile = 320,
    atlas = document.createElement('canvas');
  atlas.width = atlas.height = tile * 3;
  const ctx = atlas.getContext('2d', { alpha: false })!;
  ctx.imageSmoothingQuality = 'high';
  cast.forEach((m, i) => {
    const img = art[1 + i],
      x = (i % 3) * tile,
      y = Math.floor(i / 3) * tile;
    const [u, v, a] = m.crop;
    const scaleX = img.naturalWidth / 1000,
      scaleY = img.naturalHeight / 1400;
    ctx.drawImage(img, u * scaleX, v * scaleY, a * scaleX, a * scaleY, x, y, tile, tile);
  });
  return atlas;
}
