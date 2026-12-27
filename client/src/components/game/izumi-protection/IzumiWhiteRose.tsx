import { useId, type CSSProperties } from 'react';

// Slightly uneven whorls keep the cupped petal edges readable at the smallest card size.
const whorls = [
  { angles: [-21, 58, 124, 193, 267], scale: 1, delay: 0 },
  { angles: [17, 103, 202, 299], scale: 0.7, delay: 79 },
  { angles: [54, 164, 287], scale: 0.43, delay: 130 },
];

export function IzumiWhiteRose() {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 88 100" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-halo`}>
          <stop stopColor="#fff3cc" stopOpacity=".9" />
          <stop offset=".55" stopColor="#e6e5ff" stopOpacity=".45" />
          <stop offset="1" stopColor="#ccccff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-petal`} x1=".28" y1=".12" x2=".5" y2="1">
          <stop stopColor="#fffef4" />
          <stop offset=".34" stopColor="#e2e6ff" />
          <stop offset=".7" stopColor="#a5aad1" />
          <stop offset="1" stopColor="#514e7c" />
        </linearGradient>
        <linearGradient id={`${id}-fold`} x2=".27" y2="1">
          <stop stopColor="#bcc3e5" />
          <stop offset=".5" stopColor="#f3f1ff" />
          <stop offset="1" stopColor="#fff3d9" />
        </linearGradient>
        <linearGradient id={`${id}-leaf`} x1=".1" y1=".08" x2=".38" y2="1">
          <stop stopColor="#f7faf4" />
          <stop offset=".52" stopColor="#adbfd6" />
          <stop offset="1" stopColor="#414c76" />
        </linearGradient>
      </defs>
      <circle className="izumi-protection-halo" cx="44" cy="44" r="54" fill={`url(#${id}-halo)`} />
      <g className="izumi-rose-leaves" fill={`url(#${id}-leaf)`} stroke="#eef5fc" strokeWidth="1.2">
        <path d="M44 79C20 86 7 77 3 57C28 54 39 62 44 79Z M42 82C64 87 85 75 86 49C60 57 49 70 42 82Z" />
        <path d="M43 83Q31 72 13 62M41 87Q52 74 75 60" fill="none" />
        <path d="M39 78L44 92L49 78L44 72Z" />
      </g>
      <g stroke="#7876a0" strokeLinejoin="round" strokeWidth="2.4">
        {whorls.map(({ angles, scale, delay }) =>
          angles.map((angle, i) => (
            <g
              key={angle}
              transform={`translate(44 43) rotate(${angle}) scale(${scale} ${scale * (i % 2 ? 0.86 : 1.05)})`}
            >
              <g
                className="izumi-rose-petal"
                style={{ '--petal-delay': `${delay + i * 17}ms` } as CSSProperties}
              >
                <path
                  fill={`url(#${id}-petal)`}
                  d="M2 7C-8 6-24-5-24-19C-24-32-16-36-7-34C2-34 7-40 17-34C25-28 22-15 14-8Q7-2 2 7Z"
                />
                <path
                  d="M-24-19Q-23-35-9-34Q3-32 10-36Q5-28-6-29Q-19-29-24-19Z"
                  fill={`url(#${id}-fold)`}
                  stroke="#fffef3"
                  strokeWidth="2.7"
                />
                <path d="M17-32Q25-22 8-7Q13-17 17-32Z" stroke="none" fill="#e1e0f7" />
              </g>
            </g>
          ))
        )}
      </g>
      <path
        d="M40 49C33 44 37 33 45 34C53 35 54 45 47 48C40 51 37 42 43 39C48 38 51 44 46 44"
        fill="#ffeab7"
        stroke="#987888"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        className="izumi-rose-glint"
        d="M34 15L35.8 24L43 26L35.8 28L34 37L32.2 28L25 26L32.2 24Z"
        fill="#fff"
      />
    </svg>
  );
}
