import { useContext, useLayoutEffect, useRef, useState } from 'react';
import {
  MotionConfigContext,
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
} from 'framer-motion';
import { useGameStore } from '@/store/gameStore';
import { useBattleEffectsEnabled } from '@/lib/battleEffects';
import { applyMemberFrame, getMemberFrame } from '@/lib/cardFrame';
import { canPresentCardEntrance } from '@/lib/cardEntrancePolicy';
import { ease, hasRedHeartReceipt, sampleShare } from './aiMotion';
import { aiHeartLinks, AI_SHARE_MS } from '@/lib/aiEffects';
import {
  advanceShares,
  queueShare,
  receiptCount,
  type PendingShare,
  type Share,
} from './aiShareQueue';
import { MODIFIER_ICON_SOURCE } from '@/lib/modifierIconAssets';
import { AiWingedHeart } from './AiWingedHeart';
import './ai-effects.css';

/** Only stage faces. The full anchor collector also measures every hand and zone. */
function stageCard(id: string) {
  return document.querySelector(
    `.battle-card-slot [data-card-surface][data-object-id="${CSS.escape(id)}"]`
  );
}

/** Public projection diff only. No command, rule timer, acknowledgement or modal. */
export function AiEffectsLayer() {
  const view = useGameStore((s) => s.playerViewState);
  const epoch = useGameStore((s) => s.publicBattleLog.presentationEpoch);
  const eligible = useGameStore((s) => canPresentCardEntrance(s.getBattleSurfaceCapabilities()));
  const enabled = useBattleEffectsEnabled() && eligible;
  const osReduced = useReducedMotion();
  const config = useContext(MotionConfigContext);
  const reduced =
    config.reducedMotion === 'always' || (config.reducedMotion !== 'never' && !!osReduced);
  const previous = useRef({ view, enabled, epoch, seq: 0 });
  const pending = useRef<PendingShare[]>([]);
  const [flights, setFlights] = useState<Share[]>([]);
  useLayoutEffect(() => {
    const before = previous.current;
    const seq = useGameStore.getState().publicBattleLog.currentPublicSeq;
    previous.current = { view, enabled, epoch, seq };
    if (
      !view ||
      !before.view ||
      !enabled ||
      !before.enabled ||
      epoch !== before.epoch ||
      before.view.match.matchId !== view.match.matchId ||
      before.view.match.viewerSeat !== view.match.viewerSeat ||
      view.match.seq < before.view.match.seq
    ) {
      pending.current = [];
      setFlights([]);
      return;
    }
    const links = aiHeartLinks(view),
      keys = new Set(links.map((l) => l.key));
    const old = new Set(aiHeartLinks(before.view).map((l) => l.key));
    const now = performance.now();
    pending.current = [
      ...pending.current.filter((l) => keys.has(l.key)),
      ...links
        .filter((l) => !old.has(l.key))
        .map((l) => queueShare({ ...l, afterSeq: before.seq, throughSeq: seq }, view.match, now)),
    ];
    setFlights((current) => current.filter((l) => keys.has(l.key)));
  }, [view, enabled, epoch]);
  useAnimationFrame(() => {
    if (!enabled || !pending.current.length) return;
    const { playerViewState: latest, publicBattleLog, ui } = useGameStore.getState();
    // The layout effect reconciles link incarnations and resets the queue on a context change.
    if (
      !latest ||
      latest !== previous.current.view ||
      publicBattleLog.presentationEpoch !== previous.current.epoch
    )
      return;
    const { waiting, ready } = advanceShares(
      pending.current,
      latest.match,
      ui.battleAnimationOcclusions,
      performance.now(),
      Date.now()
    );
    pending.current = waiting;
    if (ready.length) setFlights((current) => [...current, ...ready]);
  });
  if (!enabled) return null;
  return (
    <div className="ai-effects-layer" aria-hidden="true">
      {flights.map((link) => (
        <ShareFlight
          key={link.key}
          link={link}
          count={receiptCount(link, flights)}
          reduced={reduced}
          done={() => setFlights((current) => current.filter((l) => l.key !== link.key))}
        />
      ))}
    </div>
  );
}
function ShareFlight({
  link,
  count,
  reduced,
  done,
}: {
  link: Share;
  count: number;
  reduced: boolean;
  done: () => void;
}) {
  // Already-present recipients can have an UPDATE label from the same public batch.
  // Keep that label, including mixed changes. An entering card usually has no UPDATE.
  const hasReceipt = useGameStore(
    (s) =>
      count > 0 &&
      hasRedHeartReceipt(s.publicBattleLog.events, s.playerViewState?.match.matchId, link)
  );
  const reflection = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0),
    y = useMotionValue(0),
    scale = useMotionValue(0),
    angle = useMotionValue(0),
    opacity = useMotionValue(0);
  const rx = useMotionValue(0),
    ry = useMotionValue(0),
    ro = useMotionValue(0);
  const [folded, setFolded] = useState(false);
  const finish = useRef(done);
  useLayoutEffect(() => {
    finish.current = done;
  }, [done]);
  const complete = useRef(false);
  useAnimationFrame((elapsed) => {
    if (complete.current) return;
    const self = link.sourceId === link.targetId;
    const target = stageCard(link.targetId);
    const b = target?.getBoundingClientRect(),
      a = self ? b : stageCard(link.sourceId)?.getBoundingClientRect();
    if (!b?.width || !b.height || elapsed >= AI_SHARE_MS) {
      complete.current = true;
      finish.current();
      return;
    }
    const p = elapsed / AI_SHARE_MS;
    // A collapsed opponent drawer can hide one of two sources, but the public gain remains.
    const pose = a?.width && a.height ? sampleShare(a, b, p, self) : null;
    if (!reduced && pose) {
      x.set(pose.x - 48);
      y.set(pose.y - 32);
      scale.set(pose.scale);
      angle.set(pose.direction);
      opacity.set(pose.opacity);
      if (!folded && p >= pose.land - 0.06) setFolded(true);
      const lit = reflection.current;
      if (lit) {
        const frame = getMemberFrame(target, b);
        if (frame) {
          applyMemberFrame(lit, frame);
        } else {
          Object.assign(lit.style, {
            left: '',
            top: '',
            borderRadius: '',
            transform: `translate3d(${b.left}px, ${b.top}px, 0)`,
            width: `${b.width}px`,
            height: `${b.height}px`,
          });
        }
        // The incident edge is in screen coordinates. On a turned print the
        // original top-left corner is on the right, so map it back to the sleeve.
        const turned = frame && frame.corners[0].x > 0.5;
        lit.style.setProperty('--ai-u', `${(turned ? pose.v : pose.u) * 100}%`);
        lit.style.setProperty('--ai-v', `${(turned ? 1 - pose.u : pose.v) * 100}%`);
        lit.style.opacity = String(pose.strength);
      }
    } else if (!pose) {
      opacity.set(0);
      if (reflection.current) reflection.current.style.opacity = '0';
    }
    rx.set(Math.max(4, Math.min(innerWidth - 70, b.left + b.width * 0.5 - 32)));
    ry.set(Math.max(4, b.top + b.height * 0.35 - 18));
    const receipt =
      count > 1 || !pose ? ease(0.755, 0.826, p) * (1 - ease(0.93, 1, p)) : pose.receipt;
    ro.set(reduced ? Math.min(1, (1 - p) / 0.12) : receipt);
  });
  return (
    <div data-ai-share={link.targetId} data-ai-share-source={link.sourceId}>
      {!reduced && (
        <>
          <div className="ai-sleeve-light" ref={reflection} />
          <motion.div className="ai-share-flight" style={{ x, y, scale, rotate: angle, opacity }}>
            <AiWingedHeart folded={folded} />
          </motion.div>
        </>
      )}
      {count > 0 && !hasReceipt && (
        <motion.div className="ai-heart-receipt" style={{ x: rx, y: ry, opacity: ro }}>
          <img src={MODIFIER_ICON_SOURCE.heart_red} alt="" />+{count}
        </motion.div>
      )}
    </div>
  );
}
