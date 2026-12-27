import { useContext, useId } from 'react';
import { MotionConfigContext, useReducedMotion } from 'framer-motion';
import type { ViewCardObject } from '@game/online/types';
import { useGameStore } from '@/store/gameStore';
import { hasKotoriSecRelaySource } from '@/lib/kotoriAyumuEffects';
import './care-effects.css';

export const KOTORI_RELAY_DESCRIPTION =
  '南小鸟的常时：此待机 μ’s 成员与 μ’s 成员换手时，减免值为此成员的费用加 1（不叠加）';

/** One derived status per member. No event replay, rule timer or count per Kotori source. */
export function KotoriRelayHeart({
  active,
  enabled,
  objectId,
  coveredByMovement = false,
}: {
  active: ViewCardObject['kotoriMuseRelayBonus'];
  enabled: boolean;
  objectId: string | null;
  coveredByMovement?: boolean;
}) {
  if (!active || !enabled || !objectId || coveredByMovement) return null;
  return <RelayHeart objectId={objectId} />;
}

function RelayHeart({ objectId }: { objectId: string }) {
  const id = useId().replace(/:/g, '');
  const prefersReduced = useReducedMotion();
  const config = useContext(MotionConfigContext);
  const reduced =
    config.reducedMotion === 'always' || (config.reducedMotion !== 'never' && !!prefersReduced);
  const sec = useGameStore((s) => hasKotoriSecRelaySource(s.playerViewState, objectId));
  return (
    <span
      className="kotori-relay-heart"
      data-kotori-relay-heart={objectId}
      data-reduced-motion={reduced || undefined}
      role="img"
      aria-label={KOTORI_RELAY_DESCRIPTION}
    >
      {sec ? (
        <Clasp id={id} />
      ) : (
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <defs>
            <radialGradient id={`${id}halo`}>
              <stop stopColor="#ffbdd4" />
              <stop offset="1" stopColor="#ec7fa5" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${id}heart`} x1="0" y1="0" x2=".6" y2="1">
              <stop stopColor="#f9dae0" />
              <stop offset=".5" stopColor="#d798af" />
              <stop offset="1" stopColor="#a8577b" />
            </linearGradient>
          </defs>
          <circle
            className="kotori-relay-heart-halo"
            cx="24"
            cy="24"
            r="24"
            fill={`url(#${id}halo)`}
          />
          <path
            d="M24 39C18 34 7 27 7 18C7 7 20 6 24 15C28 6 41 7 41 18C41 27 30 34 24 39Z"
            fill={`url(#${id}heart)`}
            stroke="#f5dfc9"
            strokeWidth="1.6"
          />
          <path
            d="M12 18C12 12 19 12 20 16"
            fill="none"
            stroke="#fff5eb"
            strokeWidth="2"
            strokeLinecap="round"
            opacity=".85"
          />
        </svg>
      )}
    </span>
  );
}

function Clasp({ id }: { id: string }) {
  const heart = 'M24 43C21 38 4 28 4 17C4 5 19 3 24 14C29 3 44 5 44 17C44 28 27 38 24 43Z';
  return (
    <svg viewBox="0 0 48 48" data-clasp="" aria-hidden="true">
      <defs>
        <linearGradient id={id + '-edge'} x2=".35" y2="1">
          <stop stopColor="#fffdd6" />
          <stop offset=".45" stopColor="#f8bb6e" />
          <stop offset=".77" stopColor="#ffecb6" />
          <stop offset="1" stopColor="#ad572d" />
        </linearGradient>
        <radialGradient id={id + '-ruby'} cx=".33" cy=".32" r=".76">
          <stop stopColor="#ff9283" />
          <stop offset=".44" stopColor="#ea4861" />
          <stop offset=".80" stopColor="#a00e3d" />
          <stop offset="1" stopColor="#4b0c29" />
        </radialGradient>
      </defs>
      <path d={heart} fill="#4c1324" stroke="#44122c" strokeWidth="6" />
      <path
        d={heart}
        fill={'url(#' + id + '-ruby)'}
        stroke={'url(#' + id + '-edge)'}
        strokeWidth="3.7"
      />
      <path
        d={heart}
        fill="none"
        transform="translate(6 6) scale(.75)"
        stroke="#ffdfbb"
        strokeDasharray="1.1 4.6"
        strokeWidth="2.18"
        strokeLinecap="round"
      />
      <ellipse fill="#fffae9" cx="14" cy="13.8" rx="5" ry="2.5" transform="rotate(-24 14 13.8)" />
      <path
        className="kotori-relay-heart-halo"
        d="M31 12Q31 20 38 20Q31 20 31 29Q31 20 24 20Q31 20 31 12"
        fill="#ffedc1"
      />
    </svg>
  );
}
