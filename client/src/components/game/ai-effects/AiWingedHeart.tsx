import { useId } from 'react';

/** The red gem carries the invitation. The folded membranes tuck behind it on arrival. */
export function AiWingedHeart({ folded = false }: { folded?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 160 106"
      className="ai-winged-heart"
      data-folded={folded || undefined}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${id}-light`}>
          <stop stopColor="#ff5b61" stopOpacity=".92" />
          <stop offset=".44" stopColor="#fc3858" stopOpacity=".41" />
          <stop offset="1" stopColor="#e40b41" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-heart`} cx=".35" cy=".24" r=".85">
          <stop stopColor="#ffd6c6" />
          <stop offset=".17" stopColor="#ff6f75" />
          <stop offset=".35" stopColor="#ff244d" />
          <stop offset=".68" stopColor="#ac0a37" />
          <stop offset=".82" stopColor="#7d123a" />
          <stop offset="1" stopColor="#fa5261" />
        </radialGradient>
        <linearGradient id={`${id}-rim`} x1="0" x2=".44" y2="1">
          <stop stopColor="#fff2d7" />
          <stop offset=".47" stopColor="#f4a895" />
          <stop offset=".65" stopColor="#ac4463" />
          <stop offset=".87" stopColor="#f9927c" />
          <stop offset="1" stopColor="#fff3c4" />
        </linearGradient>
        <linearGradient id={`${id}-wing`} x2=".4" y2="1">
          <stop stopColor="#a03254" />
          <stop offset=".45" stopColor="#431d3a" />
          <stop offset=".7" stopColor="#1b132c" />
          <stop offset="1" stopColor="#4a1234" />
        </linearGradient>
      </defs>
      <ellipse cx="80" cy="57" rx="84" ry="72" fill={`url(#${id}-light)`} />
      {[false, true].map((right) => (
        <g key={String(right)} transform={right ? 'translate(160 0) scale(-1 1)' : undefined}>
          <g className="ai-heart-fold">
            <g className="ai-heart-wing">
              <path
                d="M62 52 C43 24 21 19 3 17 Q19 35 8 58 Q26 50 31 74 Q44 57 58 70 L69 64Z"
                fill={`url(#${id}-wing)`}
                stroke={`url(#${id}-rim)`}
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <path
                d="M10 24 Q21 36 13 52 C21 42 26 38 47 50Z M19 52 Q30 51 32 68 Q32 57 52 55Z"
                fill="#e76d8d"
                opacity=".36"
              />
              <path
                d="M61 57 Q37 29 4 18 M59 60 Q32 44 31 73 M57 62 Q26 38 9 58"
                stroke="#e799a3"
                strokeWidth="1.2"
                fill="none"
              />
              <path
                d="M12 19 Q41 23 59 48"
                fill="none"
                stroke="#fff4d1"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </g>
          </g>
          <path
            d="M72 32 Q66 29 63 16 Q78 24 78 35"
            fill="#2c122c"
            stroke="#fed19f"
            strokeWidth="1.3"
          />
        </g>
      ))}
      <path
        d="M80 91 C70 80 43 60 45 42 C47 21 68 20 80 37 C92 20 113 21 115 42 C117 60 90 80 80 91Z"
        fill={`url(#${id}-heart)`}
        stroke={`url(#${id}-rim)`}
        strokeWidth="2.5"
      />
      <path
        d="M78 44 Q98 20 109 39 Q95 39 86 54L72 63L59 55Q70 56 78 44Z"
        fill="#ffbac5"
        opacity=".4"
      />
      <path d="M56 60 L74 68 L80 85Z M89 74L102 60L86 65Z" fill="#ff9593" opacity=".48" />
      <path
        d="M53 44 C53 33 65 28 71 36"
        stroke="#fff7dc"
        strokeWidth="4.2"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M85 80 Q108 58 110 44" fill="none" stroke="#ff8996" strokeWidth="2" />
      <ellipse
        className="ai-gem-glint"
        transform="rotate(-29 54 47)"
        cx="54"
        cy="47"
        rx="4"
        ry="2"
        fill="#fff"
      />
    </svg>
  );
}
