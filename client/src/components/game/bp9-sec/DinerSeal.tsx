import type { ViewCardObject } from '@game/online/types';
import { dinerTier, himeBp9Sec } from '@/lib/hasuDiner';

/** Sleeve details stay on the card through table rotations. They have no timer or hit area. */
export function DinerSeal({
  host,
  below,
}: {
  host: ViewCardObject;
  below: (ViewCardObject | null)[];
}) {
  const tier = dinerTier(host, below);
  const clasp = below.some(
    (card) =>
      card?.surface === 'FRONT' && card.grantsHimeBlade && card.frontInfo?.cardCode === himeBp9Sec
  );
  if (!tier && !clasp) return null;
  return (
    <svg
      viewBox="0 0 58 34"
      aria-hidden="true"
      data-diner-tier={tier}
      data-hime-clasp={clasp || undefined}
      className="pointer-events-none absolute right-0 bottom-[max(35px,30%)] w-[45%] max-w-[64px] drop-shadow-md"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect
        x={tier && clasp ? 1 : tier ? 18 : 31}
        y="1"
        width={tier && clasp ? 56 : tier ? 39 : 26}
        height="32"
        rx="13"
        stroke="#ffdb86"
        strokeWidth="1.6"
        fill="#1b171ce0"
      />
      {tier > 0 && (
        <g transform="translate(37 17)" stroke="#58222a" strokeWidth="1.6">
          <path d="M-17 9Q0 12 17 9L13 14H-13Z" fill="#dbf4fb" />
          <path d="M-14 4H14V6Q14 10 8 10H-8Q-14 10-14 6Z" fill="#fca441" />
          {tier >= 2 && (
            <>
              <rect x="-15" y="-2" width="30" height="7" rx="3" fill="#ad4f25" />
              <path d="M-14-2H14L7 3L3 0L-10 1Z" fill="#fee048" strokeWidth=".9" />
            </>
          )}
          {tier === 3 && (
            <>
              <path
                d="M-15-3L-10-6L12-6L15-3Q12 1 8-2Q5 1 0-2Q-6 1-9-2Q-15 0-15-3Z"
                fill="#94ec5d"
              />
              <path d="M-14-5C-13-19 13-19 14-5Z" fill="#ffb63f" />
              <path d="M-7-10L-5-11M0-8L2-9M5-11L7-10" stroke="#fff6c9" />
            </>
          )}
        </g>
      )}
      {clasp && (
        <g transform={`translate(${tier ? 11 : 44} 20) rotate(24)`}>
          {['#352135', '#ffe3a1', '#c56822'].map((color, i) => (
            <rect
              key={color}
              x="-6"
              y="-11"
              width="12"
              height="21"
              rx="6"
              strokeWidth={[6, 4, 1][i]}
              stroke={color}
            />
          ))}
          <path d="M-6-4V4" stroke="#71ffdb" strokeWidth="4.3" />
          <path d="M0-14V-8M-3-11H3" stroke="#fffde3" strokeWidth="2" />
        </g>
      )}
    </svg>
  );
}
