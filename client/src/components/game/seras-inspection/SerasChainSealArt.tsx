import { useId, useState } from 'react';
import { useGameStore } from '@/store/gameStore';
import { Materials, RedRose } from './SerasJewels';

function Strand({ slope, id }: { slope: number; id: string }) {
  // The entry rings at the four card edges and both jaws meet on the same axis.
  const angle = (Math.atan(slope) * 180) / Math.PI;
  return (
    <g className="seras-chain-strand" transform={'translate(96 55) rotate(' + angle + ')'}>
      <g className="loge-iron">
        {/* The terminal links remain fixed at the card edges while the inner links slip into the clasp. */}
        {[-1, 1].map((side) => (
          <g transform={`scale(${side} 1)`} key={side}>
            {(side < 0 ? [4, 3, 2, 1, 0] : [0, 1, 2, 3, 4]).map((n) => (
              <g key={n} className="seras-chain-link" transform={`translate(${n * 21.2 + 5} 0)`}>
                <use
                  className={n < 4 ? 'loge-draw' : undefined}
                  href={'#' + id + (n % 2 ? 'join' : 'ring')}
                />
              </g>
            ))}
            <path
              className="loge-glint"
              d="M104-3H17"
              strokeWidth="2.6"
              strokeLinecap="round"
              stroke="#fff4cb"
              strokeDasharray="14 96"
              strokeDashoffset="16"
            />
          </g>
        ))}
      </g>
    </g>
  );
}
export function SerasChainSealArt({ firstFrame }: { firstFrame: boolean }) {
  // A concurrent entrance can obscure the closure. Reflect its actual impact
  // once, only on locks that first formed during that same public receipt.
  const receipt = useGameStore((s) => s.playerViewState?.match.entrance?.id);
  const [formation] = useState(() => (firstFrame ? receipt : undefined));
  const id = useId().replace(/[^a-zA-Z0-9]/g, '') + 'pin';
  const gold = 'url(#' + id + 'gold)',
    silver = 'url(#' + id + 'steel)';
  return (
    <>
      <i className="loge-reflex" />
      <svg viewBox="0 0 180 110" fill="none" aria-hidden="true" className="loge-seal">
        <Materials id={id} />
        <defs>
          <g id={id + 'ring'}>
            <rect
              x="-13.5"
              y="-6.5"
              width="27"
              height="13"
              rx="6.5"
              stroke="#120f20"
              strokeWidth="7.1"
            />
            <rect
              x="-13.5"
              y="-6.5"
              width="27"
              height="13"
              rx="6.5"
              stroke={silver}
              strokeWidth="4.7"
            />
            <path
              d="M-12-3Q-10-7-6-7H7Q10-7 12-4M10 6H-6"
              stroke="#fff0d6"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
            <path d="M-11 4L-9 6M8-6H11" stroke="#fee1b3" strokeWidth="1.6" />
          </g>
          <g id={id + 'join'}>
            <rect
              x="-13"
              y="-2.7"
              width="26"
              height="5.4"
              rx="2.7"
              fill={silver}
              stroke="#150e1c"
              strokeWidth="2"
            />
            <path d="M-12 .4C-12-1.8-11-3-9-3H10Q13-2 13 1" stroke={silver} strokeWidth="3.3" />
            <path d="M-10-3H7" stroke="#fff6e5" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M-1-3V3" stroke="#312233" strokeWidth="4" />
            <path d="M-1-3V3" stroke="#d9a46f" strokeWidth="2.3" />
          </g>
        </defs>
        <Strand id={id} slope={0.22} />
        <Strand id={id} slope={-0.43} />
        <g className="seras-chain-clasp" transform="translate(96 55)">
          <g className="loge-fasten">
            {[-1, 1].map((sign) => (
              <g key={sign} transform={sign === -1 ? 'rotate(180)' : ''}>
                <g className="loge-cap">
                  <path d="M5-10L24-9Q34-11 32 2T24 9L9 11Z" stroke="#130817" strokeWidth="8" />
                  <path d="M5-10L24-9Q34-11 32 2T24 9L9 11Z" stroke={gold} strokeWidth="4" />
                  <path
                    d="M6-11Q11-22 34-24Q32-10 15-7Q24-15 29-19L16-14Z"
                    stroke={gold}
                    fill="#381620"
                    strokeWidth="1.4"
                  />
                  <circle
                    cx="25"
                    cy="1"
                    r="4"
                    fill={'url(#' + id + 'ruby)'}
                    stroke={gold}
                    strokeWidth="1.8"
                  />
                </g>
              </g>
            ))}
            <g className="loge-blossom">
              <RedRose id={id} />
            </g>
          </g>
        </g>
      </svg>
      <i className="loge-spark" />
      {formation && formation === receipt && <i className="loge-landing-flare loge-spark" />}
    </>
  );
}
