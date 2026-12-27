import { useContext, useState } from 'react';
import { MotionConfigContext, useReducedMotion } from 'framer-motion';
import type { ViewCardObject } from '@game/online/types';
import { SerasChainSealArt } from './SerasChainSealArt';
import './seras-lock-seal.css';

export const SERAS_LOCK_DESCRIPTION =
  '起动封锁：赛拉丝与同侧活跃状态的桂城泉在场，双方费用不超过4的舞台成员不能起动能力';

type SealPhase = 'hidden' | 'waiting-card' | 'forming' | 'sealed' | 'releasing';

type SealFrame = {
  viewIdentity: string;
  objectId: string | null;
  blocked: boolean;
  enabled: boolean;
  reduced: boolean;
  coveredByMovement: boolean;
  phase: SealPhase;
};

function nextPhase(before: SealFrame, next: Omit<SealFrame, 'phase'>): SealPhase {
  if (!next.enabled || !next.objectId) return 'hidden';
  const sameView = before.viewIdentity === next.viewIdentity;
  const sameCard = sameView && before.objectId === next.objectId;
  if (!next.blocked) {
    return before.phase !== 'waiting-card' &&
      before.blocked &&
      before.enabled &&
      sameCard &&
      !next.reduced
      ? 'releasing'
      : 'hidden';
  }
  // A reconnected viewer joins at rest, even if the other seat is mid-entrance.
  if (next.reduced || !sameView || !before.enabled) return 'sealed';
  if (!before.blocked || !sameCard || before.phase === 'waiting-card')
    return next.coveredByMovement ? 'waiting-card' : 'forming';
  if (next.coveredByMovement && before.phase === 'forming') return 'waiting-card';
  return before.phase;
}

/** State-only feedback: no command, acknowledgement or animation timer controls the rule. */
export function SerasLockSeal({
  objectId,
  prohibition,
  viewIdentity,
  enabled,
  animateOnMount = false,
  coveredByMovement = false,
}: {
  objectId: string | null;
  prohibition: ViewCardObject['activatedAbilityProhibition'];
  viewIdentity: string;
  enabled: boolean;
  /** Only a newly arrived card in an already rendered view; never a loaded snapshot. */
  animateOnMount?: boolean;
  /** The normal flying-card layer temporarily owns this card's visible surface. */
  coveredByMovement?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const motionConfig = useContext(MotionConfigContext);
  const reduced =
    motionConfig.reducedMotion === 'always' ||
    (motionConfig.reducedMotion !== 'never' && !!prefersReduced);
  const blocked = prohibition === 'SERAS_LOW_COST';
  const frame = { viewIdentity, objectId, blocked, enabled, reduced, coveredByMovement };
  const [seal, setSeal] = useState<SealFrame>(() => ({
    ...frame,
    phase:
      !enabled || !objectId || !blocked
        ? 'hidden'
        : !animateOnMount || reduced
          ? 'sealed'
          : coveredByMovement
            ? 'waiting-card'
            : 'forming',
  }));
  // Resolve the phase before mounting the SVG so its first frame belongs to this card and seat.
  if (
    seal.viewIdentity !== viewIdentity ||
    seal.objectId !== objectId ||
    seal.blocked !== blocked ||
    seal.enabled !== enabled ||
    seal.coveredByMovement !== coveredByMovement ||
    seal.reduced !== reduced
  ) {
    setSeal({ ...frame, phase: nextPhase(seal, frame) });
    return null;
  }
  const { phase } = seal;

  if (!enabled || !objectId || phase === 'hidden' || phase === 'waiting-card') return null;
  return (
    <span
      className="seras-lock-seal"
      data-seras-lock={blocked ? objectId : undefined}
      data-seras-lock-release={!blocked ? objectId : undefined}
      data-phase={phase}
      data-reduced-motion={reduced || undefined}
      role={blocked ? 'img' : undefined}
      aria-label={blocked ? SERAS_LOCK_DESCRIPTION : undefined}
      aria-hidden={!blocked || undefined}
    >
      <span
        className={'seras-seal-badge' + (phase === 'forming' ? ' seras-seal-formation' : '')}
        aria-hidden="true"
        onAnimationEnd={(event) => {
          if (event.target !== event.currentTarget) return;
          if (phase === 'forming' && event.animationName === 'seras-seal-form')
            setSeal({ ...seal, phase: 'sealed' });
          if (phase === 'releasing' && event.animationName === 'seras-seal-release')
            setSeal({ ...seal, phase: 'hidden' });
        }}
      >
        <SerasChainSealArt key={viewIdentity + '/' + objectId} firstFrame={phase === 'forming'} />
      </span>
    </span>
  );
}
