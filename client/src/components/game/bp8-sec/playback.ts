import { effectPixelRatio } from '@/lib/effectPixelRatio';
import type { PlayerViewState } from '@game/online';
import { useGameStore, type BattleAnimationOcclusion } from '@/store/gameStore';
import { isRinYoshikoChoice, type Bp8Cue } from '@/lib/bp8Sec';
import type { EffectImageCache } from '@/lib/effectImageCache';
import { focusTargets, handDestination, judgment, measure, stageCards } from './field';
import type { RinCheer, RinCheerRef } from './cheer';
import { holdGrant } from './count';
import { prime, tuck } from './stars';
import { run, duet } from './duet';
import { handArrivalMs, paintTide } from './tide';
import { warmSea } from './sea';

const duration = {
  prime: 885,
  run: 1660,
  duet: 1470,
  tuck: 956,
  cost: 904,
  recover: 874,
  deck: 1050,
  tint: 1230,
};

// The game continues to own public timers. Only replace the exact passive
// reveal, or keep the next related picker clear until the card touches down.
function presentation(cue: Bp8Cue, view: PlayerViewState) {
  const active = view.activeEffect;
  if (cue.kind === 'lift') {
    const remaining =
      active?.publicRevealAutoAdvanceAfterMs ?? active?.publicCardSelectionAutoAdvanceAfterMs ?? 0;
    return { span: Math.min(remaining + 240, 2450), gate: true };
  }
  const sameSource = active?.sourceObjectId === cue.source;
  const gate =
    (sameSource &&
      (cue.kind === 'cost' ||
        cue.kind === 'recover' ||
        cue.kind === 'deck' ||
        cue.kind === 'tuck')) ||
    (cue.kind === 'run' && isRinYoshikoChoice(view));
  return { span: duration[cue.kind], gate };
}

export type PublicLift = { card: string; startedAt: number };

export function playBp8Cue(
  board: HTMLElement,
  cue: Bp8Cue,
  view: PlayerViewState,
  cache: EffectImageCache,
  rinCheer: RinCheerRef,
  previousLift: PublicLift | undefined,
  setLift: (visible?: PublicLift) => void
) {
  // A skipped, late or unavailable reveal has already handed control to the
  // normal board. Never make that card reappear in midair on the next step.
  if ((cue.kind === 'recover' || cue.kind === 'deck') && previousLift?.card !== cue.card) return;
  const side = view.match.viewerSeat === cue.seat ? 'self' : 'opponent';
  // A closed mobile opponent drawer has no visible hand, pile or stage.
  // Keep the ordinary public reveal there instead of flying to an imaginary slot.
  const onPanel = cue.kind === 'run' || cue.kind === 'duet';
  if (
    !onPanel &&
    side === 'opponent' &&
    !board.querySelector('[data-battle-ui-anchor="opponent-hand"]')
  )
    return;
  const store = useGameStore.getState();
  const layer = document.createElement('canvas');
  const c = layer.getContext('2d');
  if (!c) return;
  const active = view.activeEffect;
  const { span, gate } = presentation(cue, view);
  const id =
    cue.kind === 'tuck'
      ? cue.source
      : cue.kind === 'deck' ||
          cue.kind === 'recover' ||
          (cue.kind === 'lift' && cue.from === 'hand')
        ? cue.card
        : '';
  const owner: BattleAnimationOcclusion | null =
    !id && !gate
      ? null
      : {
          eventId: `bp8:${view.match.matchId}:${view.match.seq}:${cue.kind}:${cue.source}`,
          objectId: id,
          anonymousHandSeat: cue.kind === 'recover' && side === 'opponent' ? cue.seat : undefined,
          suppressDefaultMovement: !!id,
          effectSurface:
            gate && active ? { effectId: active.id, stepId: active.stepId } : undefined,
        };
  const start = performance.now();
  const batch: RinCheer | null = cue.kind === 'run' ? { marks: cue.marks } : null;
  if (batch) rinCheer.current = batch;
  const grant = cue.kind === 'duet' ? holdGrant(board, cue.seat, cue.ids) : undefined;
  let frame = 0,
    ended = false,
    reserved = !!owner;
  const release = () => {
    if (!owner || !reserved) return;
    reserved = false;
    store.removeBattleAnimationOcclusion(owner.eventId);
    if (owner.anonymousHandSeat) delete board.dataset.bp8Hand;
  };
  const finish = () => {
    if (ended) return;
    ended = true;
    window.clearTimeout(deadline);
    cancelAnimationFrame(frame);
    if (cue.kind === 'lift') setLift();
    layer.remove();
    layer.width = layer.height = 0;
    grant?.release();
    release();
    if (batch && rinCheer.current === batch) rinCheer.current = null;
  };
  const deadline = window.setTimeout(finish, span + 500);
  if (owner?.anonymousHandSeat) board.dataset.bp8Hand = 'incoming';
  if (owner) store.addBattleAnimationOcclusions([owner]);

  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.bp8Effect = cue.kind;
  if (cue.kind === 'duet') layer.dataset.count = String(cue.ids.length);
  if (cue.kind === 'tint') layer.dataset.color = cue.color;
  layer.className = 'fixed inset-0 h-full w-full pointer-events-none';
  layer.style.zIndex = onPanel ? '97' : '47';

  let art: HTMLImageElement | undefined, back: HTMLImageElement | undefined;
  const needsBack =
    cue.kind === 'tuck' || cue.kind === 'deck' || (cue.kind === 'recover' && side === 'opponent');
  if ('print' in cue) {
    void cache.load(store.getCardImagePath(cue.print)).then((image) => {
      art = image;
    }, finish);
    if (needsBack)
      void cache.load('/back.jpg').then(
        (image) => {
          back = image;
        },
        () => {}
      );
  }
  if (cue.kind === 'cost' || cue.kind === 'tint' || ('actor' in cue && cue.actor === 'karin'))
    warmSea();

  const setup = () => {
    if (ended || !board.isConnected) return finish();
    const elapsed = performance.now() - start;
    const s = measure(board, cue, side);
    if (cue.kind === 'recover' && side === 'opponent' && !back?.naturalWidth) {
      const sleeve = board.querySelector<HTMLImageElement>(
        '[data-battle-ui-anchor="opponent-hand"] .battle-card-face img'
      );
      if (sleeve?.naturalWidth) back = sleeve;
    }
    if (
      ('print' in cue && !art) ||
      (needsBack && !back) ||
      (cue.kind === 'recover' && !s.to?.w) ||
      (cue.kind === 'duet' && !focusTargets(board, cue.ids, cue.seat))
    ) {
      if (elapsed >= (cue.kind === 'duet' ? 450 : 270)) return finish();
      frame = requestAnimationFrame(setup);
      return;
    }
    s.art = art;
    s.back = back;
    if (previousLift) s.heldMs = start - previousLift.startedAt;
    const scale = effectPixelRatio(s.w, s.h, 'print' in cue ? 'card' : 'light');
    layer.width = Math.round(s.w * scale);
    layer.height = Math.round(s.h * scale);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    (onPanel ? document.body : board).appendChild(layer);
    const started = performance.now();
    if (cue.kind === 'lift') setLift({ card: cue.card, startedAt: started });
    const draw = (stamp: number) => {
      if (
        ended ||
        !board.isConnected ||
        document.hidden ||
        s.w !== innerWidth ||
        s.h !== innerHeight
      )
        return finish();
      let t = Math.max(0, stamp - started);
      if (batch) {
        if (batch.done || (batch.startedAt == null && t > 540)) return finish();
        t = batch.startedAt == null ? 0 : Math.max(0, stamp - batch.startedAt);
      }
      if (t >= span || (cue.kind === 'lift' && stamp - start >= span)) return finish();
      if (cue.kind === 'recover') {
        const target = handDestination(board, side, cue.card);
        if (!target?.w) return finish();
        s.to = target;
        // Only the trail outlives the actual arrival at the measured hand pose.
        if (t >= handArrivalMs) release();
      }
      if (
        (cue.kind === 'deck' && t >= 733) ||
        (cue.kind === 'tuck' && t >= 720) ||
        (cue.kind === 'cost' && t >= 478)
      )
        release();
      if (onPanel || cue.kind === 'prime' || cue.kind === 'tint')
        Object.assign(s, stageCards(board, side, cue));
      if (
        !onPanel &&
        side === 'opponent' &&
        !board.querySelector('[data-battle-ui-anchor="opponent-hand"]')
      )
        return finish();
      if (onPanel) {
        judgment(board, s, cue);
        if ((!s.strip.w && t > 280) || (cue.kind === 'duet' && !s.hits.length)) return finish();
      }
      layer.dataset.ms = String(Math.round(t));
      grant?.frame(t);
      c.clearRect(0, 0, s.w, s.h);
      c.save();
      try {
        c.beginPath();
        c.rect(0, s.top, s.w, s.h - s.top);
        c.clip();
        switch (cue.kind) {
          case 'prime':
            prime(c, s, t);
            break;
          case 'tuck':
            tuck(c, s, t);
            break;
          case 'run':
            run(c, s, t);
            break;
          case 'duet':
            duet(c, s, t);
            break;
          default:
            paintTide(c, cue, t, s);
        }
      } catch {
        return finish();
      } finally {
        c.restore();
      }
      frame = requestAnimationFrame(draw);
    };
    draw(started);
  };
  frame = requestAnimationFrame(setup);
  return () => {
    batch?.finish?.();
    finish();
  };
}
