import { useLayoutEffect, useRef, useState } from 'react';
import { motion, useAnimationFrame, useMotionValue } from 'framer-motion';
import { useGameStore } from '@/store/gameStore';
import {
  collectBattleAnimationAnchors,
  type BattleAnimationEvent,
} from '@/lib/battleAnimationEvents';
import {
  measureAnonymousHandBack,
  measureRecoveryHandPose,
  measureRecoveryZonePose,
  portraitRecoveryPose,
} from '@/lib/recoveryCardMotion';
import { AI_INVITATION_MS } from '@/lib/aiEffects';
import { WAITING_ROOM_CARD_CLASS_NAME } from '@/lib/waitingRoomCardPresentation';
import { AiWingedHeart } from './AiWingedHeart';
import { ease, mix, sampleInvitation } from './aiMotion';
import './ai-effects.css';

export function AiInvitationMotion({
  event,
  onDone,
}: {
  event: Extract<BattleAnimationEvent, { kind: 'CARD_MOVE' }>;
  onDone: () => void;
}) {
  const [source] = useState(() =>
    collectBattleAnimationAnchors().cards.get(event.aiInvitation!.sourceObjectId)
  );
  const [from] = useState(
    () =>
      measureRecoveryZonePose(event.toSeat, 'waiting-room') ?? portraitRecoveryPose(event.fromRect)
  );
  const back = event.render.toSurface === 'BACK';
  // Only the previously revealed public face is used. The destination remains anonymous.
  const image = useGameStore((s) => s.getCardImagePath)(event.aiInvitation!.publicCardCode);
  const left = useMotionValue(from.left),
    top = useMotionValue(from.top),
    width = useMotionValue(from.width),
    height = useMotionValue(from.height),
    rotation = useMotionValue(0),
    tilt = useMotionValue(0);
  const gx = useMotionValue(0),
    gy = useMotionValue(0),
    go = useMotionValue(0),
    gs = useMotionValue(0.8),
    roll = useMotionValue(0),
    opacity = useMotionValue(1),
    frontOpacity = useMotionValue(1),
    shine = useMotionValue(0);
  const [folded, setFolded] = useState(false);
  const finish = useRef(onDone);
  useLayoutEffect(() => {
    finish.current = onDone;
  }, [onDone]);
  const ended = useRef(false),
    landed = useRef(false);
  useAnimationFrame((elapsed) => {
    if (ended.current) return;
    const sleeve = back ? measureAnonymousHandBack() : null;
    const target = back ? sleeve : measureRecoveryHandPose(event.render.objectId);
    if (!target) {
      ended.current = true;
      finish.current();
      return;
    }
    const p = Math.min(1, elapsed / AI_INVITATION_MS);
    const pose = sampleInvitation(from, target, p, back);
    left.set(pose.left);
    top.set(pose.top);
    width.set(pose.width);
    height.set(pose.height);
    rotation.set(pose.rotation);
    tilt.set(pose.tilt);
    frontOpacity.set(pose.showBack ? 0 : 1);
    // Solitaire dims the opponent's entire half. Match the table on the last glide.
    if (p > 0.87 && sleeve) {
      const area = sleeve.element.closest('[data-perspective-surface="desktop-opponent"]');
      if (area) opacity.set(mix(1, Number(getComputedStyle(area).opacity), ease(0.87, 1, p)));
    }
    const invite = ease(0, 0.27, p);
    const startX = source ? source.left + source.width / 2 : from.left + from.width / 2;
    const startY = source ? source.top + source.height * 0.48 : from.top - 35;
    const tipX = mix(startX, pose.left + pose.width / 2, invite);
    const tipY = mix(startY, pose.top - 8, invite) - Math.sin(Math.PI * invite) * 35;
    gx.set(tipX - 44);
    gy.set(Math.max(18, tipY) - 29);
    go.set(ease(0, 0.09, p) * (1 - ease(0.67, 0.88, p)));
    gs.set(0.78 + 0.15 * Math.sin(Math.PI * p) - 0.46 * ease(0.7, 0.88, p));
    roll.set((back ? -1 : 1) * (13 * Math.sin(Math.PI * invite) - pose.lift * 9));
    shine.set(ease(0.1, 0.27, p) * (1 - ease(0.49, 0.87, p)));
    if (!folded && p > 0.68) setFolded(true);
    if (p >= 1) {
      if (landed.current) {
        ended.current = true;
        finish.current();
      }
      landed.current = true;
    }
  });
  return (
    <div
      data-ai-invitation={event.render.objectId}
      data-effect-recovery={event.render.objectId}
      aria-hidden="true"
    >
      <motion.div
        data-effect-recovery-card
        className={`${WAITING_ROOM_CARD_CLASS_NAME} ai-invitation-card`}
        style={{
          left,
          top,
          width,
          height,
          rotate: rotation,
          rotateY: tilt,
          opacity,
          transformPerspective: 700,
        }}
      >
        {back && (
          <img src="/back.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <motion.img
          src={image}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: frontOpacity }}
        />
        <motion.span className="ai-invitation-shine" style={{ opacity: shine }} />
      </motion.div>
      <motion.div
        className="ai-invitation-guide"
        style={{ x: gx, y: gy, opacity: go, scale: gs, rotate: roll }}
      >
        <AiWingedHeart folded={folded} />
      </motion.div>
    </div>
  );
}
