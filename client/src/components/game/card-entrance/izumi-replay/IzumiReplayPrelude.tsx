import { effectPixelRatio } from '@/lib/effectPixelRatio';
import { useLayoutEffect, useRef } from 'react';
import { useGameStore } from '@/store/gameStore';
import { getBattleWaitingRoomAnchor } from '@/lib/battleUiAnchors';
import { OrientationState } from '@game/shared/types/enums';
import { izumiReplayTiming as t, type IzumiReplaySource } from '@/lib/izumiReplay';
import { arc, clamp, ease, paintIzumiMoonlight } from './izumiReplayDrawing';
import { IzumiWhiteRose } from '../../izumi-protection/IzumiWhiteRose';
import '../../izumi-protection/izumi-protection.css';
import './izumiReplay.css';

/** Project incoming light onto the near edge in the moving sleeve's local coordinates. */
function reflect(
  card: HTMLElement,
  x: number,
  y: number,
  degrees: number,
  light: number,
  sweep: number
) {
  const angle = (-degrees * Math.PI) / 180;
  const u = Math.cos(angle) * x - Math.sin(angle) * y;
  const v = Math.sin(angle) * x + Math.cos(angle) * y;
  const radius = Math.max(Math.abs(u), Math.abs(v), 20);
  card.style.setProperty('--izumi-x', `${50 + (50 * u) / radius}%`);
  card.style.setProperty('--izumi-y', `${50 + (50 * v) / radius}%`);
  card.style.setProperty('--izumi-light', String(clamp(light)));
  card.style.setProperty('--izumi-sweep', `${(1 - sweep) * 100}%`);
}

/** Rotation may still be transitioning after the atomic replay has already turned the member active. */
function measureReplayCard(objectId: string, orientation: OrientationState) {
  const card = document.querySelector<HTMLElement>(
    `.battle-card-slot [data-card-surface][data-object-id="${CSS.escape(objectId)}"]`
  );
  if (!card) return null;
  const rect = card.getBoundingClientRect();
  const style = getComputedStyle(card);
  // The painted bounding box grows during a quarter turn; only its centre is useful here.
  let width = Number.parseFloat(style.width),
    height = Number.parseFloat(style.height);
  if (!(width > 0 && height > 0)) return null;
  // Narrow boards fit waiting cards to the column. Reuse that CSS constraint for the old
  // pose even though the authoritative replay has already restored the active card layout.
  if (
    orientation === OrientationState.WAITING &&
    style.getPropertyValue('--battle-mobile-waiting-card-width')
  ) {
    const probe = document.createElement('div');
    probe.style.cssText =
      'position:absolute;visibility:hidden;pointer-events:none;height:0;width:min(100%,var(--battle-mobile-waiting-card-width))';
    card.parentElement!.append(probe);
    const waitingWidth = Number.parseFloat(getComputedStyle(probe).width);
    probe.remove();
    if (waitingWidth > 0 && waitingWidth < width) {
      height *= waitingWidth / width;
      width = waitingWidth;
    }
  }
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    width,
    height,
    rotation: orientation === OrientationState.WAITING ? 90 : 0,
  };
}

/** One visual clock shared with the following portrait. No command or rule mutation here. */
export function IzumiReplayPrelude({
  source,
  startedAt,
  portrait,
  reduced,
  onDone,
  onInvalid,
}: {
  source: IzumiReplaySource;
  startedAt: number | null;
  portrait: boolean;
  reduced: boolean;
  onDone: () => void;
  onInvalid: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const hostRose = useGameStore(
    (s) =>
      s.playerViewState?.objects[source.sourceObjectId]?.opponentWaitProtection === 'IZUMI_EDELNOTE'
  );
  const targetRose = useGameStore(
    (s) =>
      s.playerViewState?.objects[source.targetObjectId]?.opponentWaitProtection === 'IZUMI_EDELNOTE'
  );
  const callbacks = useRef({ onDone, onInvalid });
  useLayoutEffect(() => {
    callbacks.current = { onDone, onInvalid };
  }, [onDone, onInvalid]);
  useLayoutEffect(() => {
    const layer = root.current!;
    const target = measureReplayCard(source.targetObjectId, source.target.orientation);
    const original = measureReplayCard(source.targetObjectId, source.previousOrientation);
    const waitRect = document
      .querySelector(`[data-battle-ui-anchor="${getBattleWaitingRoomAnchor(source.side)}"]`)
      ?.getBoundingClientRect();
    const board = document
      .querySelector('[data-battle-ui-anchor="battle-board"]')
      ?.getBoundingClientRect();
    const ctx = layer.querySelector('canvas')!.getContext('2d');
    if (!target || !original || !waitRect?.width || !board?.width || !ctx) {
      callbacks.current.onInvalid();
      return;
    }
    const host = source.host
      ? measureReplayCard(source.sourceObjectId, source.host.orientation)
      : null;
    const waiting = {
      x: waitRect.left + waitRect.width / 2,
      y: waitRect.top + waitRect.height / 2,
    };
    const center = { x: board.left + board.width / 2, y: board.top + board.height * 0.43 };
    const destination = portrait ? center : target;
    const face = layer.querySelector<HTMLElement>('.izumi-replay-target')!;
    const sourceFace = layer.querySelector<HTMLElement>('.izumi-replay-host');
    const shadow = layer.querySelector<HTMLElement>('.izumi-replay-shadow')!;
    const size = original.height;
    const dpr = effectPixelRatio(innerWidth, innerHeight);
    ctx.canvas.width = Math.round(innerWidth * dpr);
    ctx.canvas.height = Math.round(innerHeight * dpr);
    ctx.scale(dpr, dpr);
    Object.assign(face.style, { width: `${original.width}px`, height: `${original.height}px` });
    Object.assign(shadow.style, { width: `${original.width}px`, height: `${original.height}px` });
    const store = useGameStore.getState(),
      hostEvent = `izumi-host:${source.targetObjectId}:${source.sourceObjectId}`;
    if (host && sourceFace && !reduced) {
      Object.assign(sourceFace.style, {
        width: `${host.width}px`,
        height: `${host.height}px`,
        left: `${host.x}px`,
        top: `${host.y}px`,
      });
      if (startedAt !== null)
        store.addBattleAnimationOcclusions([
          { eventId: hostEvent, objectId: source.sourceObjectId, suppressDefaultMovement: true },
        ]);
    }
    let raf = 0,
      hostReleased = false;
    const releaseHost = () => {
      if (!hostReleased) {
        store.removeBattleAnimationOcclusion(hostEvent);
        hostReleased = true;
      }
    };
    const invalid = () => callbacks.current.onInvalid();
    const tick = (now: number) => {
      const ms = startedAt === null ? 0 : Math.max(0, now - startedAt);
      const end = reduced ? t.reduced : t.end;
      if (startedAt !== null && ms >= end) {
        layer.style.display = 'none';
        releaseHost();
        callbacks.current.onDone();
        return;
      }
      layer.dataset.phase =
        startedAt === null
          ? 'loading'
          : ms < t.invite
            ? 'invite'
            : ms < t.bow
              ? 'bow'
              : ms < t.returnAt
                ? 'depart'
                : 'return';
      const bow = Math.sin(Math.PI * clamp((ms - t.invite) / (t.bow - t.invite)));
      const retreat = ease((ms - t.bow) / (t.waiting - t.bow));
      const arrival = ease((ms - t.returnAt) / (end - t.returnAt));
      const small = Math.min(0.48, waitRect.width / original.width);
      const returning = ms >= t.returnAt;
      const point = returning
        ? arc(waiting, destination, arrival, size * 0.45)
        : arc(target, waiting, retreat, size * 0.18);
      const scale = returning
        ? small + ((portrait ? 1.2 : target.width / original.width) - small) * arrival
        : 1 - (1 - small) * retreat;
      const rotation = returning
        ? 0
        : (source.previousOrientation === OrientationState.WAITING ? 90 : 0) * (1 - retreat);
      // Dissolve once into the light as the first portrait scene arrives, before two faces overlap.
      const alpha = reduced
        ? 0
        : portrait && returning
          ? 1 - ease((ms - (t.portraitAt - 46)) / 108)
          : 1;
      const invite = ease((ms - 24) / (t.bow - 24));
      const incident = returning ? waiting : (host ?? target);
      const light = returning
        ? (0.85 + 0.15 * Math.sin(Math.PI * arrival)) * (portrait ? 1 : 1 - ease((ms - 940) / 60))
        : invite * (1 - 0.36 * Math.sin(Math.PI * retreat));
      reflect(
        face,
        incident.x - point.x,
        incident.y - point.y,
        rotation,
        light,
        returning ? arrival : ms >= t.bow ? 1 - retreat : invite
      );
      Object.assign(face.style, {
        opacity: String(alpha),
        transform: `translate3d(${point.x}px,${point.y - bow * 8}px,0) translate(-50%,-50%) perspective(700px) rotate(${rotation}deg) rotateX(${bow * 12 - Math.sin(arrival * Math.PI) * 8}deg) rotateY(${-bow * 7}deg) scale(${scale})`,
      });
      Object.assign(shadow.style, {
        opacity: String(alpha * 0.36 * (1 - arrival)),
        transform: `translate3d(${point.x + bow * 4}px,${point.y + 6 + bow * 8}px,0) translate(-50%,-50%) rotate(${rotation}deg) scale(${scale * 0.95})`,
      });
      if (sourceFace && host) {
        const lift = Math.sin(Math.PI * clamp(ms / t.bow));
        reflect(sourceFace, target.x - host.x, target.y - host.y, host.rotation, lift, invite);
        sourceFace.style.opacity = startedAt !== null && !reduced && ms < t.bow ? '1' : '0';
        sourceFace.style.transform = `translate(-50%,calc(-50% - ${lift * 7}px)) perspective(700px) rotate(${host.rotation}deg) rotateX(${lift * 7}deg)`;
        if (ms >= t.bow || reduced) releaseHost();
      }
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      if (startedAt !== null)
        paintIzumiMoonlight(
          ctx,
          ms,
          { host: host ?? target, stage: target, waiting, destination, size },
          portrait,
          reduced
        );
      raf = requestAnimationFrame(tick);
    };
    tick(performance.now());
    window.addEventListener('resize', invalid);
    window.addEventListener('scroll', invalid, true);
    return () => {
      cancelAnimationFrame(raf);
      releaseHost();
      window.removeEventListener('resize', invalid);
      window.removeEventListener('scroll', invalid, true);
    };
  }, [source, startedAt, portrait, reduced]);
  return (
    <div
      ref={root}
      className="izumi-replay-prelude"
      aria-label="桂城泉月下邀演"
      data-portrait={portrait}
    >
      <canvas aria-hidden="true" />
      <div className="izumi-replay-shadow" />
      {source.hostImagePath && (
        <div className="izumi-replay-host" aria-hidden="true">
          <img className="izumi-replay-face" decoding="sync" src={source.hostImagePath} alt="" />
          {hostRose && (
            <span className="izumi-protection-flower">
              <IzumiWhiteRose />
            </span>
          )}
        </div>
      )}
      <div className="izumi-replay-target" aria-hidden="true">
        <img className="izumi-replay-face" decoding="sync" src={source.imagePath} alt="" />
        {targetRose && (
          <span className="izumi-protection-flower">
            <IzumiWhiteRose />
          </span>
        )}
      </div>
    </div>
  );
}
