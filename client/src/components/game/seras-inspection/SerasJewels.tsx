/** Small static enamel ornaments. No moving filters or external textures. */
export function Materials({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={id + 'gold'} x1=".2" y1="0" x2=".68" y2="1">
        <stop stopColor="#65402e" />
        <stop offset=".15" stopColor="#fff0c3" />
        <stop offset=".32" stopColor="#aa7151" />
        <stop offset=".48" stopColor="#623426" />
        <stop offset=".6" stopColor="#f7ce8b" />
        <stop offset=".7" stopColor="#fff5d7" />
        <stop offset=".9" stopColor="#a56641" />
        <stop offset="1" stopColor="#53332c" />
      </linearGradient>
      <linearGradient id={id + 'steel'} x1=".1" x2=".24" y1="0" y2="1">
        <stop stopColor="#8d838a" />
        <stop offset=".12" stopColor="#fff3e3" />
        <stop offset=".25" stopColor="#878697" />
        <stop offset=".48" stopColor="#393444" />
        <stop offset=".56" stopColor="#171923" />
        <stop offset=".74" stopColor="#77768c" />
        <stop offset=".88" stopColor="#d0d4e4" />
        <stop offset="1" stopColor="#392633" />
      </linearGradient>
      <linearGradient id={id + 'leaf'} x1="0" y1="0" x2=".6" y2="1">
        <stop stopColor="#fcd59b" />
        <stop offset=".28" stopColor="#88452a" />
        <stop offset=".49" stopColor="#512429" />
        <stop offset=".65" stopColor="#281728" />
        <stop offset="1" stopColor="#392033" />
      </linearGradient>
      <linearGradient id={id + 'claret'} x1=".26" y1="0" x2=".55" y2=".98">
        <stop stopColor="#ffffdb" />
        <stop offset=".067" stopColor="#ff8786" />
        <stop offset=".15" stopColor="#ea374d" />
        <stop offset=".41" stopColor="#9c1230" />
        <stop offset=".7" stopColor="#580921" />
        <stop offset="1" stopColor="#1c0b17" />
      </linearGradient>
      <radialGradient id={id + 'ruby'} cx=".64" cy=".7" r=".66">
        <stop stopColor="#ff7546" />
        <stop offset=".35" stopColor="#ea0f2e" />
        <stop offset=".85" stopColor="#550423" />
        <stop offset="1" stopColor="#230821" />
      </radialGradient>
    </defs>
  );
}
export function RedRose({ id }: { id: string }) {
  const gold = 'url(#' + id + 'gold)',
    satin = 'url(#' + id + 'claret)';
  return (
    <g strokeLinejoin="round">
      <path
        d="M-28 1Q-28-9-20-11Q-8-27 7-23L21-15Q34-8 23 6L16 18Q1 27-12 22L-24 9Z"
        fill="#1b0d1a"
        stroke="#1d0e15"
        strokeWidth="3"
      />
      <path
        d="M-28 1Q-28-9-20-11Q-8-27 7-23L21-15Q34-8 23 6L16 18Q1 27-12 22L-24 9Z"
        fill="#3b091d"
        stroke={gold}
        strokeWidth="1.6"
      />
      {[22, 99, 174, 234, 300].map((a, i) => (
        <g key={a} transform={'rotate(' + a + ') scale(' + (1 - (i % 3) * 0.045) + ')'}>
          <path
            d="M-17-12C-9-21-5-27 1-25C17-23 22-21 17-9Q8-15 2-12C-10-10-10-2-17-12Z"
            fill={satin}
            stroke="#4f0717"
            strokeWidth=".7"
          />
          <path d="M-13-17Q-3-27 4-24T17-18Q14-21 2-22L-6-20Z" fill={gold} opacity=".91" />
        </g>
      ))}
      <circle r="17.7" fill="#420318" />
      {[2, 106, 191, 269].map((a) => (
        <g key={a} transform={'rotate(' + a + ')'}>
          <path
            d="M-15-5Q-16-14-9-15C-6-16 1-21 6-18Q17-14 13-5C8-13-3-10-5-7L-12 2Z"
            fill={satin}
            stroke="#610921"
            strokeWidth=".9"
          />
          <path
            d="M-15-10Q-14-14-9-15C-6-16 2-21 6-18"
            stroke="#ffab88"
            fill="none"
            strokeWidth="1.2"
          />
        </g>
      ))}
      <path
        d="M-10-1Q-13-10-3-11C9-15 14-1 9 4Q6 13-5 9Q-10 7-10-1Z"
        fill={satin}
        stroke="#da5746"
      />
      <path d="M-6 7C4 9 9 1 4-2C-1-7-8-4-8-1C-3-9 7-8 9-2Q10 6 0 10Z" fill={gold} />
      <path
        d="M-3-10C-8-2-4 5 2 5Q-9 9-9-1Q-9-5-3-10Z"
        fill={satin}
        stroke="#f76060"
        strokeWidth=".65"
      />
      <circle cy="-.3" r="4.2" fill={'url(#' + id + 'ruby)'} stroke={gold} strokeWidth=".9" />
      <path d="M-4-3L-1-5L1-3L-3-1Z" fill="#fff2cf" />
    </g>
  );
}
