import type { LiveSongPresentation } from '@/lib/liveSong';
import { effectPixelRatio } from '@/lib/effectPixelRatio';
import {
  ease,
  filament,
  glint,
  light,
  arc,
  point,
  pulse,
  sparks,
  rounded,
  stroke,
  type Box,
  type Ink,
  type Point,
} from './paint';

type Sleeve = Box & { id?: string; primary: boolean };
export interface Stage {
  c: Ink;
  cue: LiveSongPresentation;
  w: number;
  h: number;
  u: number;
  center: Point;
  mobile: boolean;
  cards: Sleeve[];
  song: Box;
  targets: Box[];
  slots: Box[];
  sourceVisible: boolean;
  focusVisible: boolean;
  foldedSeat?: Box;
  faces: readonly (HTMLImageElement | undefined)[];
}

/** Snapshot the currently visible surface, not both the drawer and the table
 * beneath it. Use slot centres (never moving card rectangles) for the exchange. */
export function measure(
  canvas: HTMLCanvasElement,
  cue: LiveSongPresentation,
  faces: Stage['faces']
) {
  const desktop = document.querySelector('[data-battle-tabletop]');
  const drawer = document.querySelector('.battle-mobile-drawer:has([data-mobile-tabletop])');
  const root =
    desktop ?? drawer ?? document.querySelector('[data-perspective-surface="mobile-self"]');
  if (!root) return;
  const mobile = !desktop;
  const summary = mobile && !drawer ? document.querySelector('.battle-mobile-seat-summary') : null;
  const outer = root.getBoundingClientRect();
  const top = Math.max(0, summary?.getBoundingClientRect().top ?? outer.top);
  const left = outer.left,
    w = outer.width,
    h = Math.min(outer.bottom, innerHeight) - top;
  if (w < 12 || h < 12) return;
  const box = (el: Element): Box => {
    const r = el.getBoundingClientRect();
    return {
      x: r.left - left + r.width / 2,
      y: r.top - top + r.height / 2,
      w: r.width,
      h: r.height,
    };
  };
  const anchor = (name: string) =>
    root.querySelector<HTMLElement>('[data-battle-ui-anchor="' + name + '"]');
  const side = cue.opponent ? 'opponent' : 'self';
  const areas = ['left', 'center', 'right'].map((k) => anchor(side + '-stage-' + k));
  const slots = areas.flatMap((el) => (el ? [box(el)] : []));
  const selector =
    '[data-card-surface],.battle-hand-zone .battle-card-face,.battle-deck-pile:has(img),[data-battle-ui-anchor$="-energy-zone"] [data-object-id]';
  const cards: Sleeve[] = [];
  for (const el of root.querySelectorAll<HTMLElement>(selector)) {
    if (el.parentElement?.closest(selector)) continue;
    const r = box(el);
    const bounds = el.closest('[data-mobile-tabletop]')?.getBoundingClientRect();
    if (r.w < 4 || r.h < 4 || r.x < 0 || r.y < 0 || r.y > h || r.x > w) continue;
    if (bounds && (top + r.y - r.h * 0.45 < bounds.top || top + r.y + r.h * 0.45 > bounds.bottom))
      continue;
    const primary = !!el.closest(
      '[data-battle-ui-anchor*="-stage-"],[data-battle-ui-anchor$="-live-zone"]'
    );
    cards.push({ ...r, primary, id: primary ? el.dataset.objectId : undefined });
  }
  const lookup = (id: string | null) => (id ? cards.find((b) => b.id === id) : undefined);
  const status = (seat: string): Box => {
    const el = summary?.querySelector('[data-player-identity-seat="' + seat + '"]');
    if (el) return box(el);
    return { x: w * 0.5, y: drawer ? 44 : 36, w: 76, h: 28 };
  };
  const source = lookup(cue.source);
  const song = source ?? status(cue.seat);
  // A folded battlefield has no slot to light. Echo the public recipient
  // above the resource row instead of drawing on the viewer's own member.
  const foldedSeat =
    mobile &&
    (cue.result.kind === 'spotlight' || cue.result.kind === 'polarity') &&
    !cue.subjects.some(lookup) &&
    faces.length &&
    faces.every(Boolean)
      ? status(cue.focusSeat)
      : undefined;
  const targets = cue.subjects.map((id, i) => {
    if (foldedSeat) {
      const span = Math.min(w * 0.246, h * 0.21, 103);
      const x = w * 0.5 + (i - (cue.subjects.length - 1) / 2) * span * 1.74;
      return { x, y: h * 0.493, w: span, h: span * 1.4 };
    }
    const card = lookup(id);
    if (card) return card;
    const fallback = status(cue.focusSeat);
    if (cue.result.kind === 'polarity')
      return { ...fallback, w: 50, x: Math.max(71, Math.min(w - 71, fallback.x)) + (i - 0.5) * 63 };
    return fallback;
  });
  const focusVisible = !!foldedSeat || !!lookup(cue.subjects[0]);
  const u = Math.min(w * 0.31, h * 0.365);
  const center = point(w * 0.5, h * (mobile ? (drawer ? 0.46 : 0.57) : 0.496));
  const c = canvas.getContext('2d');
  if (!c) return;
  const d = effectPixelRatio(w, h);
  if (canvas.width !== Math.round(w * d)) canvas.width = Math.round(w * d);
  if (canvas.height !== Math.round(h * d)) canvas.height = Math.round(h * d);
  Object.assign(canvas.style, {
    width: w + 'px',
    height: h + 'px',
    top: top + 'px',
    left: left + 'px',
  });
  c.setTransform(d, 0, 0, d, 0, 0);
  const stage: Stage = {
    c,
    cue,
    w,
    h,
    u,
    center,
    mobile,
    cards,
    song,
    targets,
    slots,
    sourceVisible: !!source,
    focusVisible,
    foldedSeat,
    faces,
  };
  // A docked sidebar changes the play area without a window resize. While
  // it slides, the real cards relayout each frame. Check the surface before
  // painting and resample the *resting* stacks only if it actually moved.
  const moved = () => {
    if (!root.isConnected) return true;
    const next = root.getBoundingClientRect();
    return (
      next.left !== outer.left ||
      next.width !== outer.width ||
      next.top !== outer.top ||
      next.height !== outer.height
    );
  };
  return { stage, areas, top, left, moved };
}

export function wash(s: Stage, col: string, alpha: number) {
  const { c, w, h } = s;
  c.save();
  c.fillStyle = col;
  c.globalAlpha *= alpha;
  c.fillRect(0, 0, w, h);
  c.restore();
}

/** Reveal sleeves under the set. The facing pair of edges takes the local light. */
export function reflect(
  s: Stage,
  origin: Point,
  col: string,
  power: number,
  other = col,
  exposure = 1
) {
  const { cards, c, w, h, song, targets, cue } = s;
  c.save();
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = '#000000';
  const original = c.globalAlpha;
  for (const b of cards) {
    const subject = targets.includes(b);
    if (subject && cue.result.kind === 'attraction') continue;
    const priority = subject || song === b;
    c.globalAlpha = priority ? 0.96 : exposure * (b.primary ? 0.78 : 0.36);
    rounded(c, b);
    c.fill();
    if (!priority && b.primary) {
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 0.36;
      c.fillStyle = '#0b0b25';
      c.fill();
      c.fillStyle = '#000000';
      c.globalCompositeOperation = 'destination-out';
    }
  }
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = original;
  const span = Math.max(w * 0.48, h * 0.59);
  for (const b of cards) {
    if (!b.primary || (cue.result.kind === 'attraction' && targets.includes(b))) continue;
    const dx = origin.x - b.x,
      dy = origin.y - b.y;
    const f = power * (1 - ease(Math.hypot(dx, dy), 0, span));
    if (f < 0.03) continue;
    const ink = b.x < origin.x ? col : other;
    const r = Math.max(Math.abs(dx) / b.w, Math.abs(dy) / b.h, 0.01) * 2;
    const hot = point(b.x + dx / r, b.y + dy / r);
    const g = c.createLinearGradient(hot.x, hot.y, b.x, b.y);
    g.addColorStop(0, ink);
    g.addColorStop(0.08, ink + '90');
    g.addColorStop(1, ink + '00');
    rounded(c, b, 1);
    c.globalAlpha = original * Math.min(0.5, f * 0.38);
    c.fillStyle = g;
    c.fill();
    c.globalAlpha = original;
    stroke(c, g, 2.5, f * 0.89);
    stroke(c, '#fffeee', 0.62, f * 0.38);
  }
  c.restore();
}
export function rim(c: Ink, b: Box, col: string, alpha: number, progress = 1) {
  if (alpha < 0.005) return;
  c.save();
  c.globalAlpha *= Math.min(1, alpha);
  rounded(c, b, 1);
  if (progress < 1) c.setLineDash([(b.w + b.h) * 2.1 * progress, (b.w + b.h) * 2.2]);
  stroke(c, col, 11, 0.16);
  stroke(c, col, 4, 0.66);
  stroke(c, '#fffdea', 1.3);
  light(c, point(b.x, b.y + b.h * 0.45), b.w, b.h * 0.27, col, 0.56);
  c.restore();
}
/** Hand the light back to the actual card; the number is the common game label. */
export function land(s: Stage, origin: Point, t: number, col: string, at = 0.75) {
  const { song, c, u } = s;
  if (t < at - 0.23) return;
  const q = ease(t, at - 0.23, at);
  const path = (v: number) => arc(origin, song, v, u * 0.18);
  const p = path(q);
  if (q > 0 && origin !== song) {
    filament(c, path, q + ease(t, at, at + 0.105) * 0.83, 0.82, col, 2, 0.92);
    glint(c, p, u * (0.059 + 0.061 * Math.sin(q * Math.PI)), col, 1 - ease(t, at, at + 0.06));
  }
  const a = ease(t, at - 0.055, at + 0.02);
  if (!s.sourceVisible) return;
  const hit = pulse(t, at, 0.054);
  light(c, song, song.w * (1.34 + hit), song.h * (1.1 + hit), col, hit * 0.63 + 0.18 * a);
  rim(c, song, col, a);
  glint(c, point(song.x + song.w * 0.37, song.y - song.h * 0.43), u * 0.14, col, hit);
  sparks(c, song, (t - at) / 0.26, u * 0.43, col);
}

export function foldedMembers(s: Stage, t: number, colour: string) {
  if (!s.foldedSeat) return;
  const pin = s.foldedSeat;
  const q = ease(t, 0.105, 0.36);
  light(s.c, pin, pin.w * 0.63, pin.h * 1.18, colour, 0.52);
  for (const [i, b] of s.targets.entries()) {
    filament(
      s.c,
      (v) => arc(pin, b, v, s.u * 0.18),
      q + 0.78 * ease(t, 0.35, 0.54),
      0.78,
      colour,
      1.4,
      0.73
    );
    echo(s.c, s.faces[i], b, b.w, 0, colour, q);
  }
}

/** A card already publicly revealed for this effect. Missing art simply
 * leaves the surrounding light; it must never cause a late pop-in or hold. */
export function echo(
  c: Ink,
  image: HTMLImageElement | undefined,
  p: Point,
  width: number,
  angle: number,
  col: string,
  alpha: number
) {
  if (!image || width < 2 || alpha < 0.01) return;
  c.save();
  c.globalAlpha *= Math.min(1, alpha);
  c.translate(p.x, p.y);
  c.rotate(angle);
  const b = { x: 0, y: 0, w: width, h: width * 1.4 };
  light(c, b, width * 1.38, width * 1.54, col, 0.54);
  rounded(c, b);
  c.save();
  c.clip();
  c.drawImage(image, -width * 0.5, -width * 0.7, width, width * 1.4);
  c.restore();
  stroke(c, col, 2.6);
  stroke(c, '#fffdf2', 1.1);
  c.restore();
}
