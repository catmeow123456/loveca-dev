import { memo, useId } from 'react';
/** The PP and R print share a pair of white wings. Draw only their light on the table. */
export const MemoryFeathers = memo(function MemoryFeathers() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '') + 'day';
  const metal = 'url(#' + id + 'edge)';
  return (
    <svg viewBox="0 0 162 119" preserveAspectRatio="xMinYMid meet" fill="none">
      <defs>
        <linearGradient id={id + 'edge'} x1="0" y1=".81" x2=".9" y2="0">
          <stop stopColor="#d68656" />
          <stop offset=".25" stopColor="#ebbe77" />
          <stop offset=".48" stopColor="#fff3b6" />
          <stop offset=".65" stopColor="#fff" />
          <stop offset=".85" stopColor="#ffe395" />
          <stop offset="1" stopColor="#fff9d9" />
        </linearGradient>
        <linearGradient id={id + 'plume'} x1=".18" y1=".83" x2=".74" y2=".19">
          <stop stopColor="#ff914f" stopOpacity=".2" />
          <stop offset=".32" stopColor="#efc0ff" stopOpacity=".34" />
          <stop offset=".56" stopColor="#c8faff" stopOpacity=".8" />
          <stop offset=".82" stopColor="#fff9e7" />
          <stop offset="1" stopColor="#ffefb7" />
        </linearGradient>
        <linearGradient id={id + 'shade'} x1=".22" y1="0" x2=".68" y2=".95">
          <stop stopColor="#fff8ce" />
          <stop offset=".37" stopColor="#ffdab4" stopOpacity=".75" />
          <stop offset=".51" stopColor="#ffcf92" stopOpacity=".14" />
          <stop offset=".7" stopColor="#8fafff" stopOpacity=".34" />
          <stop offset="1" stopColor="#fff2c5" />
        </linearGradient>
      </defs>
      <g strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M3 80C22 18 88 55 155 4C136 44 105 58 53 68C93 66 110 56 130 44C120 73 90 83 52 85Q78 90 103 76Q89 104 52 101Q67 107 75 103Q48 122 11 91Z"
          fill={'url(#' + id + 'plume)'}
          stroke={metal}
          strokeWidth="1.6"
        />
        <path
          d="M5 79Q25 44 77 43L62 54L93 48L48 66Q103 68 130 44C93 81 66 68 34 78Q48 85 80 82Q63 89 100 77Q82 96 47 93Q63 102 71 103Q45 114 5 79Z"
          fill={'url(#' + id + 'shade)'}
        />
        <path
          d="M4 80C37 51 87 59 147 12M23 81Q84 84 120 55M28 87Q47 102 91 87M14 86Q45 111 60 106"
          stroke="#fffdf1"
          strokeWidth="1.3"
        />
        <path
          d="M22 63Q49 43 85 39L61 53M89 37Q114 34 151 8L116 38L112 33L101 46L98 40L86 47L79 45L73 51"
          stroke="#fff5c1"
          strokeWidth="1"
          opacity=".9"
        />
        <path
          d="M5 80C15 46 61 50 77 46Q60 65 39 69Q56 73 65 68Q58 80 32 82Q40 88 49 90Q30 98 5 80Z"
          fill={'url(#' + id + 'plume)'}
          stroke={metal}
          strokeWidth="1.7"
        />
        <path
          d="M2 81Q31 60 60 54M18 69Q32 61 42 66L31 71L41 75L23 76Q35 81 29 87Z"
          fill="#ffedd3"
          stroke="#fffbda"
          strokeWidth="1"
        />
        <path
          d="M46 35L51 43L55 36L51 28Z M77 74L80 80L83 74L80 67Z M97 23L99 27L102 23L99 18Z"
          fill="#fffbea"
        />
        <path
          d="M9 85Q60 113 116 77M6 74Q21 43 75 36Q122 30 138 9"
          stroke={metal}
          strokeWidth=".83"
        />
      </g>
    </svg>
  );
});
