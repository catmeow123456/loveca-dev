import { useCallback, useContext, useLayoutEffect, useRef } from 'react';
import type { EffectFeedbackPublicEvent, PlayerViewState } from '@game/online';
import { bibiLight, currentBibiLight, type BibiLight } from '@/lib/bibiLights';
import { canPresentCardEntrance } from '@/lib/cardEntrancePolicy';
import { getMemberFrame } from '@/lib/cardFrame';
import { effectPixelRatio } from '@/lib/effectPixelRatio';
import { useGameStore } from '@/store/gameStore';
import { EffectLoadingContext } from '../EffectLoadingProvider';
import { draw, type Lamp } from './paint';

export const winterDelay = 720;
type Playing = { cue: BibiLight; stop: () => void };

function surface(id: string) {
  const selector = '[data-card-surface][data-object-id="' + CSS.escape(id) + '"]';
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
    (node) =>
      node.offsetWidth &&
      node.offsetHeight &&
      !node.closest('[data-battle-animation-ignore="true"]')
  );
}

// Track the print's pivot through a turn or moving drawer. Perspective can shift
// the centre of the bounding box even when the card itself hasn't moved.
function lamp(node: HTMLElement, origin: DOMRect): Lamp {
  const r = node.getBoundingClientRect();
  const print = getMemberFrame(node, r)?.style;
  const { left, top, width, height } = print ?? r;
  return {
    x: left + width / 2 - origin.left,
    y: top + height / 2 - origin.top,
    size: print ? Math.min(width, height) : Math.min(node.offsetWidth, node.offsetHeight),
  };
}

// A compact table exposes one stage at a time. Route the opposite end
// to the visible seat label, never to cards underneath an open drawer.
function status(seat: string) {
  const label = document.querySelector<HTMLElement>(
    '[data-mobile-player-hand-count="' + seat + '"]'
  );
  return label?.offsetWidth ? label.parentElement : null;
}
function seatLight(node: HTMLElement, origin: DOMRect, size: number): Lamp {
  const r = node.getBoundingClientRect();
  return {
    x: r.left + r.width / 2 - origin.left,
    y: r.bottom - origin.top + size * 0.296,
    size,
    seatOnly: true,
  };
}
function stageDrawer() {
  return document.querySelector('.battle-mobile-drawer [data-battle-ui-anchor="opponent-area"]');
}
function start(host: HTMLElement, cue: BibiLight, playing: Set<Playing>, self: boolean) {
  const drawer = stageDrawer();
  const other = cue.seat === 'FIRST' ? 'SECOND' : 'FIRST';
  const hidden = (drawer ? self : !self) && status(cue.seat);
  const source = hidden || surface(cue.source);
  const live = cue.song && !hidden ? surface(cue.song) : undefined;
  const far = !hidden && status(other);
  const cards = far ? [far] : cue.opponents.map(surface).filter((el): el is HTMLElement => !!el);
  if (!source || (cue.song && !hidden && !live) || (!far && cards.length !== cue.opponents.length))
    return false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches) return false;
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  const area = host.getBoundingClientRect();
  if (!c || !area.width || !area.height) return false;
  const d = effectPixelRatio(area.width, area.height);
  canvas.width = Math.round(area.width * d);
  canvas.height = Math.round(area.height * d);
  canvas.className = 'absolute inset-0 h-full w-full';
  canvas.dataset.bibiLight = cue.song ? 'winter' : 'spot';
  c.scale(d, d);
  c.lineCap = c.lineJoin = 'round';
  const duration = cue.song ? 1460 : 565;
  const at = performance.now();
  const nodes = [source, ...cards, ...(live ? [live] : [])];
  // A rejected or skipped scene cannot leave a delayed badge on the next
  // card. A completed one lets the native badge finish its own short fade.
  const tail = { cancelled: false };
  const listeners = new AbortController();
  let frame = 0;
  const finish = () => {
    listeners.abort();
    cancelAnimationFrame(frame);
    canvas.remove();
    playing.delete(entry);
  };
  const stop = () => {
    tail.cancelled = true;
    finish();
  };
  const entry = { cue, stop };
  const { signal } = listeners;
  window.addEventListener('resize', stop, { signal });
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') stop();
    },
    { signal }
  );
  document.addEventListener('visibilitychange', stop, { signal });
  reduce.addEventListener('change', stop, { signal });
  for (const prior of playing) if (prior.cue.source === cue.source) prior.stop();
  if (playing.size >= 2) playing.values().next().value?.stop();
  playing.add(entry);
  host.appendChild(canvas);
  const tick = (now: number) => {
    const t = Math.max(0, now - at);
    if (t >= duration) return finish();
    if (stageDrawer() !== drawer || nodes.some((el) => !el.isConnected || !el.offsetWidth))
      return stop();
    const origin = host.getBoundingClientRect();
    c.clearRect(0, 0, area.width, area.height);
    const actor = hidden
      ? seatLight(source, origin, lamp(cards[0], origin).size)
      : lamp(source, origin);
    const others = far
      ? [seatLight(far, origin, actor.size)]
      : cards.map((node) => lamp(node, origin));
    const song = live && lamp(live, origin);
    const previous = live?.closest('.battle-success-slot')?.previousElementSibling;
    if (song && previous) {
      // Only the exposed strip belongs to a song lower in the stack.
      const bottom = live!.getBoundingClientRect().bottom;
      song.y = (bottom + previous.getBoundingClientRect().bottom) / 2 - origin.top;
      song.size *= 0.69;
    }
    draw(c, t, actor, others, song, !!cue.song);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return cue.song && !hidden ? tail : false;
}

export function useBibiLights(enabled: boolean, view: PlayerViewState | null, epoch: number) {
  const permitted = useGameStore((s) => canPresentCardEntrance(s.getBattleSurfaceCapabilities()));
  const { hidden } = useContext(EffectLoadingContext);
  const root = useRef<HTMLDivElement>(null);
  const plays = useRef(new Set<Playing>());
  const active =
    enabled && permitted && !hidden && !!view && !view.match.endInfo && !view.match.entrance;
  useLayoutEffect(() => {
    const playing = plays.current;
    return () => {
      for (const item of playing) item.stop();
    };
  }, [active, view?.match.matchId, view?.match.viewerSeat, epoch]);
  useLayoutEffect(() => {
    for (const item of plays.current) if (!view || !currentBibiLight(item.cue, view)) item.stop();
  }, [view]);
  const present = useCallback(
    (event: EffectFeedbackPublicEvent) => {
      if (!event.fieldAction || !active || !root.current || document.hidden) return false;
      const cue = bibiLight(event, view);
      return !!cue && start(root.current, cue, plays.current, cue.seat === view.match.viewerSeat);
    },
    [active, view]
  );
  return { root, present };
}
