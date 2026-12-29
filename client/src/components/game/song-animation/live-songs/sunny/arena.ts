import { effectPixelRatio } from '@/lib/effectPixelRatio';
import type { LiveSongPresentation } from '@/lib/liveSong';
import { measureBox, type Box, type Ink, type Point } from '../paint';
export * from '../paint';
export type Card = Box & {
  id: string;
  echo?: HTMLImageElement;
  inLiveZone?: boolean;
  role: 'lead' | 'choir' | 'live' | 'other';
};
export interface Arena {
  c: Ink;
  w: number;
  h: number;
  d: number;
  u: number;
  top: number;
  left: number;
  mobile: boolean;
  cards: Card[];
  lead: Card;
  choir: Card[];
  song?: Card;
  hub: Point;
  radius: number;
  toward: number;
  source: Point;
  sun: Point;
  reserve: Box[];
  control: Box[];
  drawer: boolean;
}
export function layout(
  canvas: HTMLCanvasElement,
  cue: LiveSongPresentation,
  images: readonly (HTMLImageElement | undefined)[]
) {
  const desktop = document.querySelector('[data-battle-tabletop]');
  const drawer = document.querySelector('.battle-mobile-drawer:has([data-mobile-tabletop])');
  const root =
    desktop ?? drawer ?? document.querySelector('[data-perspective-surface="mobile-self"]');
  if (!root) return;
  const c = canvas.getContext('2d');
  if (!c) return;
  const mobile = !desktop;
  const field = root.getBoundingClientRect();
  const left = desktop ? field.left : 0,
    top = Math.max(0, desktop ? field.top : drawer ? field.top + 56 : field.top - 6);
  const viewport = window.innerWidth;
  const w = desktop ? field.width : viewport,
    h =
      Math.min(
        innerHeight,
        desktop ? field.bottom : drawer ? field.bottom - 48 : field.bottom - 6
      ) - top;
  if (w < 88 || h < 90) return;
  const d = effectPixelRatio(w, h);
  if (canvas.width !== Math.round(w * d)) canvas.width = Math.round(w * d);
  if (canvas.height !== Math.round(h * d)) canvas.height = Math.round(h * d);
  c.setTransform(d, 0, 0, d, 0, 0);
  Object.assign(canvas.style, {
    left: left + 'px',
    top: top + 'px',
    width: w + 'px',
    height: h + 'px',
  });
  const box = (el: Element) => measureBox(el, left, top);
  const cards: Card[] = [],
    reserve: Box[] = [],
    control: Box[] = [];
  const [target, ...ids] = cue.subjects;
  const stageSel = '[data-battle-ui-anchor*="-stage-"],[data-battle-ui-anchor$="-live-zone"]';
  const nodes: Element[] = [];
  for (const el of root.querySelectorAll<HTMLElement>('[data-card-surface]')) {
    const area = el.closest(stageSel);
    if (!area) continue;
    const b = box(el),
      id = el.dataset.objectId ?? '';
    if (b.w < 5 || b.h < 5 || b.y < 0 || b.y > h || b.x < 0 || b.x > w) continue;
    if (mobile) {
      const scroll = el.closest('[data-mobile-tabletop]')?.getBoundingClientRect();
      if (
        scroll &&
        (b.y - b.h / 2 + top < scroll.top - 3 || b.y + b.h / 2 + top > scroll.bottom + 3)
      )
        continue;
    }
    nodes.push(el);
    cards.push({
      ...b,
      id,
      inLiveZone: area.getAttribute('data-battle-ui-anchor')?.endsWith('-live-zone'),
      role:
        id === target ? 'lead' : id === cue.source ? 'live' : ids.includes(id) ? 'choir' : 'other',
    });
  }
  const visible = cards.filter((b) => b.role === 'lead' || b.role === 'choir');
  if (!visible.length) return;
  if (!mobile) {
    for (const el of root.querySelectorAll(
      '[data-battle-ui-anchor$="-energy-zone"],[data-battle-ui-anchor$="-main-deck"],[data-battle-ui-anchor$="-waiting-room"],[data-battle-ui-anchor$="-energy-deck"]'
    )) {
      const r = box(el);
      if (r.w < 10 || r.w > w * 0.78 || r.h < 9 || r.h > h * 0.26) continue;
      reserve.push(r);
    }
    for (const el of root.querySelectorAll('button')) {
      const r = box(el);
      if (r.w > 12 && r.x > w * 0.69 && r.y > h * 0.87) control.push(r);
    }
  }
  const real = visible[0],
    sign = real.y < h * 0.5 ? 1 : -1;
  // A short viewport can have almost a third of its board taken up by the hand.
  // Fit both the projected row and its soft edge inside the available strip.
  const hand = root.querySelector('[data-battle-ui-anchor$="-hand"]')?.getBoundingClientRect();
  const margin = sign > 0 ? Math.min(h * 0.754, (hand?.top ?? top + h) - top - 10) : h * 0.145;
  const available = Math.max(0, sign * (margin - real.y));
  const span = Math.min(real.h * (drawer ? 2.1 : 2.2), available / (1 + 0.315 * 0.705));
  const cy = real.y + sign * span;
  const cw = Math.min(real.w * 0.89, w * 0.177, span * 0.315);
  function echo(id: string | null, x: number, role: Card['role']) {
    if (!id || !mobile || cw < 22 || cards.some((c) => c.id === id)) return;
    const img = images[cue.subjects.indexOf(id)];
    if (!img?.naturalWidth) return;
    cards.push({ x, y: cy, w: cw, h: cw * 1.409, id, role, echo: img });
  }
  ids.forEach((r, i) =>
    echo(
      r,
      w * 0.5 + (drawer ? 1 : -1) * (i - (ids.length - 1) / 2) * Math.min(w * 0.29, cw * 1.65),
      'choir'
    )
  );
  echo(target, w * 0.5, 'lead');
  const lead = cards.find((c) => c.role === 'lead'),
    choir = cards.filter((c) => c.role === 'choir').sort((a, b) => a.x - b.x);
  const song = cards.find((c) => c.role === 'live');
  if (!lead || choir.length !== ids.length) return;
  const toward = lead.y > choir[0].y ? 1 : -1;
  let near = lead.y - toward * lead.h * 0.5,
    far = choir[0].y + toward * choir[0].h * 0.5;
  // Leave occupied central LIVE slots alone. In a double set the gap is asymmetrical.
  for (const b of cards) {
    if (!b.inLiveZone || b.w <= b.h || Math.abs(b.x - w / 2) > b.w * 0.79) continue;
    const d = (b.y - far) * toward,
      span = (near - far) * toward;
    if (d <= 0 || d >= span) continue;
    if (d > span * 0.5) near = b.y - toward * (b.h * 0.5 + 5);
    else far = b.y + toward * (b.h * 0.5 + 5);
  }
  const gap = Math.abs(near - far);
  const hub = { x: w * 0.5, y: (near + far) * 0.5 };
  const radius = Math.max(14, Math.min(w * (mobile ? 0.115 : 0.078), gap * 0.397, h * 0.118));
  const source = song ?? { x: lead.x, y: lead.y + toward * lead.h * 0.5 };
  const sun = {
    x: mobile ? 0.087 * w : Math.max(0.163 * w, hub.x - 2.13 * real.w - w * 0.108),
    y: (mobile ? 0.235 : 0.24) * h,
  };
  const u = Math.min(w * 0.57, h);
  const a: Arena = {
    c,
    w,
    h,
    d,
    u,
    top,
    left,
    mobile,
    cards,
    lead,
    choir,
    song,
    hub,
    radius,
    toward,
    source,
    sun,
    reserve,
    control,
    drawer: !!drawer,
  };
  const anchor = nodes.find((el) => el.getAttribute('data-object-id') === real.id);
  const anchorBox = anchor?.getBoundingClientRect();
  const changed = () => {
    if (
      !anchor?.isConnected ||
      !anchorBox ||
      !root.isConnected ||
      root.getBoundingClientRect().width !== field.width ||
      innerWidth !== viewport ||
      (!desktop &&
        !!drawer !== !!document.querySelector('.battle-mobile-drawer:has([data-mobile-tabletop])'))
    )
      return true;
    const r = anchor.getBoundingClientRect();
    return (
      Math.abs(r.x - anchorBox.x) > 0.22 ||
      Math.abs(r.y - anchorBox.y) > 0.22 ||
      Math.abs(r.width - anchorBox.width) > 0.2 ||
      Math.abs(r.height - anchorBox.height) > 0.2
    );
  };
  return { a, changed };
}
