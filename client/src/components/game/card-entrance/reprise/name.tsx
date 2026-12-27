import { useId } from 'react';
import { themes, type Role } from './roles';
const marks: Partial<Record<Role, { line: string; main: string }>> = {
  shiki: {
    line: 'M0 24Q77 14 123 24T222 19 M61 20Q117 39 176 24L199 19 M201 15 L211 19L201 23L191 19Z',
    main: 'M0 1 C-10 -19 -23 -17 -13 -4 L-5 2 Q-17 3 -8 11 Q-3 11 0 1ZM0 1 C10 -19 23 -17 13 -4 L5 2 Q17 3 8 11 Q3 11 0 1Z',
  },
  kanon: {
    line: 'M0 21H126L136 16H178L184 21H217 M62 26H165L171 31H191L203 25H218M189 13H216',
    main: 'M0-16 L4-5 15-5 6 2 9 13 0 6 -9 13 -6 2 -15-5 -4-5Z',
  },
  tomari: {
    line: 'M0 22H221 M48 27 H169L175 22M166 22L185 16H201L211 22L201 27H185L173 22M203 22L210 18L216 22',
    main: 'M0-16L3-5L13-8L6 0L13 8L3 5L0 16L-3 5L-13 8L-6 0L-13-8L-3-5Z',
  },
  keke: {
    line: 'M0 15Q56 38 130 22T218 21 M43 32Q119 29 144 22T199 20 M189 26Q210 32 223 24',
    main: 'M0 0Q-10 -17 0-14Q10-17 0 0Q8-18 13-6Q20 1 0 0Q19 1 10 9Q4 17 0 0Q-1 20 -10 9Q-20 0 0 0Q-22 1-13-6Q-8-18 0 0Z',
  },
  nozomi: {
    line: 'M0 25Q68 6 129 20T219 22M52 20Q92 14 160 27T218 16M157 17L161 13L165 17L161 21Z M183 24L188 18L193 24L188 30Z',
    main: 'M-1-15Q-2-3-15 0Q-2 2-1 15Q1 3 13 0Q1-2-1-15M8-8L10-13L12-8L17-6L12-4L10 1L8-4L4-6Z',
  },
  hanayo: {
    line: 'M0 26Q55 15 99 23T212 22 M44 16Q73 30 142 23T221 22 M159 20Q171 6 185 17 Q178 23 159 20 M184 24Q195 37 211 27Q200 20 184 24',
    main: 'M0 0Q-11-7-5-15Q3-22 5-10L0 0Q5-12 13-10Q23-2 10 0L0 0Q12 1 12 9Q9 18 3 10L0 0Q-2 13-9 12Q-19 10-10 4L0 0Q-15 4-15-5Q-12-15 0 0',
  },
  nico: {
    line: 'M0 24H127L138 20H163L170 24H215M96 31H152L162 26M175 14L179 19L183 14L179 9Z M198 21L205 11L212 21M211 22L220 17L221 24L212 26',
    main: 'M0 14 C-21 1 -14 -16 -4 -10 L0 -5 L4 -10 C14 -16 21 1 0 14M-9-10L-16-16L-12-6M9-10L16-16L12-6',
  },
  kasumi: {
    line: 'M0 24 H148 Q163 24 171 13 L180 24 L171 31 L161 24 M184 24H218M61 29H138L150 24M197 24l6-5 6 5-6 5Z',
    main: 'M-15-6 L-7 0 L0-12 L7 0 L15-6 L11 8 L-11 8 Z M-10 11H10V13H-10Z M-16-9l2 2-2 1-2-1Z M16-9l2 2-2 1-2-1Z',
  },
  'sumire-pb2': {
    line: 'M0 20C79 28 132 12 210 23M74 27Q142 16 174 28T220 21M163 19Q170 6 190 15Q183 22 163 19',
    main: 'M-2 0C-16-15-18-4-12 1C-18 16 -2 6 -2 0M2 0C16-15 18-4 12 1C18 16 2 6 2 0M0 0Q-5 14-13 13L-8 7L-12 10Q-5 6 0 0M0 0Q6 3 9 14L4 10L4 15Z',
  },
  seras: {
    line: 'M0 22H124L132 11H152L158 20H140V14M132 31H152L158 23H211M172 22L186 12L196 22 186 32Z M31 27H120',
    main: 'M0-15Q17-4 0 0Q-16-4 0-15M0 0Q17-13 16 0Q16 11 0 0Q-16 11-16 0Q-16-11 0 0M0 0Q14 7 0 14Q-14 7 0 0M-1 10H1V17H-1Z',
  },
  you: {
    line: 'M0 23 C44 34 84 11 116 21 S156 31 179 22 Q205 12 219 24 M50 29Q95 21 117 27 M187 29Q205 21 217 26',
    main: 'M-1-16V3H-16Q-6-4-1-16 M2-10 Q9-5 13 3H2Z M-16 6H16L10 13H-11Z',
  },
  kinako: {
    line: 'M0 29 Q73 10 112 23 T180 17 Q171 17 169 9 Q188 7 185 19 L178 25 Q198 15 217 21 M57 29 Q84 22 110 30',
    main: 'M-14 4C-9-1-5-2 0-3C7-2 10 1 14 5Q18 16 7 13Q0 10-7 13Q-16 16-14 4 M-15-10A4 5 0 1 1 -14.99-10 M-5-16A4 5 0 1 1-4.99-16 M5-16A4 5 0 1 1 5.01-16 M15-10A4 5 0 1 1 15.01-10',
  },
  mei: {
    line: 'M0 23H153Q165 13 187 15L170 22H218 M58 29H143L153 23 M180 22 Q185 31 177 33 L169 24',
    main: 'M-12-10H12Q12 2 2 4V11L9 13V15H-9V13L-2 11V4Q-12 2-12-10 M1-12L7-18H15V-16H8L4-12Z',
  },
  emma: {
    line: 'M0 23H130 Q144 8 162 23 Q144 38 130 23 M162 23H214 M118 22L128 12L138 22 128 32Z M40 28H99',
    main: 'M0-2 C-18-22 18-22 0-2 M2-1C12-21 24-2 2-1 M2 2C23 1 14 20 2 2 M0 3C15 22-14 22 0 3 M-2 2C-14 20-22 0-2 2 M-2-1C-25-3-10-22-2-1',
  },
  rurino: {
    line: 'M0 20Q76 31 149 20T219 20 M32 27 Q72 34 130 27 M168 20 Q186 6 206 20 Q186 34 168 20',
    main: 'M0 4Q-14-2 0-16Q14-2 0 4 M-2 10Q-17 7-17-6Q-6-3-2 10 M2 10Q6-3 17-6Q17 7 2 10 M-16 12H16L11 15H-11Z',
  },
  kotori: {
    line: 'M0 22H106 Q146 22 164 14 Q154 30 122 24 M141 27 Q167 18 179 23T220 22 M52 28H103',
    main: 'M-2 10C-7 16 -13 8 -12 2Q-11-11 16-15 Q16-1 4 6 Q0 10 -4 8L10-10Z M-15 14L1-2L-12 15Z',
  },
  riko: {
    line: 'M0 20Q62 21 136 20T218 20 M11 26H112M183 25H205 M141 20L151 15L162 20 151 25Z',
    main: 'M-6-9L12-14V6Q12 14 4 13C-5 11 2 4 9 5V-7L-3-4V10Q-4 18-13 15C-19 10 -11 7-6 8Z',
  },
  hime: {
    line: 'M0 23Q44 13 110 23T211 22 M14 27Q54 19 102 27 M161 22Q181 11 190 17 Q186 23 161 22 M163 27Q173 36 183 26',
    main: 'M0-3C-20-25 20-25 0-3 M3 0C25-20 25 20 3 0 M0 3C20 25-20 25 0 3 M-3 0C-25 20-25-20-3 0 M-2-2H2V2H-2Z',
  },
  'hime-bp6': {
    line: 'M0 23H118Q151 9 175 23T221 22 M39 29H110L122 22 M150 22Q163 40 173 23 M124 17V27',
    main: 'M0-5C-20-13-18 3 0 17C18 3 20-13 0-5M-13-14L0-10L11-15L8-9L0-7L-9-9Z',
  },
  'maki-bp8': {
    line: 'M0 24H130L139 16H169L176 23H215 M177 24L169 31H139L131 24 M153 21L162 24 153 27 145 24Z M74 29H122',
    main: 'M-13-2H13V13H-13ZM-15-7H15V-3H-15ZM-2-7Q-15-11-10-16Q-5-18 0-8Q5-18 10-16Q15-11 2-7Z M-1-2V13H1V-2Z',
  },
  lanzhu: {
    line: 'M0 24H100L119 16H141L147 10 159 34 166 18 170 24H216 M12 28H102L120 20H132',
    main: 'M-2-17H2Q11-16 6-4Q4 1-4-1Q-13-6-8-13Z M-4 1H4L2 15H-2Z',
  },
  eli: {
    line: 'M0 25Q73 21 97 24C146 29 166 8 180 13 Q183 19 157 22T216 23M38 29H96',
    main: 'M-14 4 Q-4-10 15-12 Q11 1 0 7L0 4 L-5 9 L-13 9L6-5L-15 13Z',
  },
  'dia-cl1': {
    line: 'M0 23H120 L144 14 L158 23L171 14L182 23H216 M44 28H122L144 19M142 23L158 32L173 23',
    main: 'M-16-4L-8-13H8L16-4L0 16Z M-10-4L-1 9L-5-4Z M9-4H5L0 9Z M-4-6H4L0-11Z',
  },
  kanan: {
    line: 'M0 24H76C92 21 105 5 136 19Q158 35 179 23Q199 12 217 22 M38 29H89Q108 20 118 22L143 28',
    main: 'M0-17C-1-10-11-4-11 4A11 11 0 0 0 11 4C11-4 2-11 0-17ZM-6 2Q-6 8 0 10',
  },
  hanamaru: {
    line: 'M0 24H70Q83 24 106 14T142 21Q161 32 188 22Q208 14 222 23 M36 29H100Q126 20 133 25',
    main: 'M0-11Q10-19 11-8Q20-3 11 4Q15 19 1 13Q-13 20-11 5Q-21-1-11-8Q-10-19 0-11ZM0-6A6 6 0 1 0 .1-6Z',
  },
  'next-step-trio': {
    line: 'M0 24H75Q124 4 165 23T221 24M54 29Q108 9 144 24T197 30 M136 21Q118 8 117 15Q119 27 136 21Z',
    main: 'M-2 14Q-1-15-9-16Q8-15 6-4 M-1-2Q-10-15-12 5Q-2 10-1-2Z M6-6Q12-10 15 4Q9 7 3 4Z M2 15L4 8',
  },
  'festival-trio': {
    line: 'M0 24H118Q138 6 158 25Q180 8 202 25H218 M56 31H110Q128 16 149 29 M156 26L144 15M172 26L185 13',
    main: 'M0-4V-18M0 5V16M-4-2L-14-13M4-3L13-13M5 1L18 0M-5 1H-16M-4 5L-13 14M5 5L13 14',
  },
  'nico-ai-seras': {
    line: 'M0 24H67L92 17H143L159 24H221 M39 30H101L110 26H134 M144 21H96 M158 24Q164 11 175 17L166 23',
    main: 'M0-17L5-6 17-5 8 4 10 16 0 10-10 16-8 4-17-5-5-6ZM0-8L7 2 0 7-7 2Z',
  },
};
export function Caption({ name, k }: { name: string; k: Role }) {
  const id = useId().replace(/:/g, '');
  const th = themes[k];
  const mark = marks[k];
  const parts = name.split('&');
  const trio = parts.length === 3;
  return (
    <div className={'rp-name rp-name-' + k + (trio ? ' rp-name-trio' : '')}>
      <span>
        {trio ? (
          <>
            {parts[0]}&amp;{parts[1]}
            <br />
            &amp;{parts[2]}
          </>
        ) : (
          name
        )}
      </span>
      <svg viewBox="0 0 480 48" preserveAspectRatio="none" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={'ink' + id}>
            <stop stopColor={th.accent} stopOpacity="0" />
            <stop offset={mark ? '.56' : '.6'} stopColor={th.accent} />
            <stop offset="1" stopColor={th.gold} />
          </linearGradient>
          <g id={'trail' + id} stroke={'url(#ink' + id + ')'} strokeWidth={mark ? 1.2 : 1.25}>
            {mark ? (
              <path d={mark.line} />
            ) : k === 'kaho' ? (
              <>
                <path d="M0 20 Q67 30 118 26 T219 22 M87 26 Q122 12 162 18 T216 23" />
                <path d="M216 22 C223 34 232 32 240 34 M193 19 Q214 6 227 19" />
              </>
            ) : k === 'maki' ? (
              <>
                <path d="M0 24 H91 L101 15 H203 L214 24 H232 M63 29 H201L207 24 H212" />
                <path d="M108 21H178 M167 31 H218 L222 27" />
              </>
            ) : k === 'umi' ? (
              <>
                <path d="M2 12 Q109 38 222 22 M50 32 Q133 32 174 24 Q208 18 222 21" />
                <path d="M182 29 Q212 30 224 21 M196 28 Q209 20 221 21" />
              </>
            ) : (
              <>
                <path d="M0 24H92 Q133 24 160 19 Q183 15 203 24 L225 25 M70 27 Q135 17 162 25 Q196 32 221 21" />
              </>
            )}
          </g>
        </defs>
        <use href={'#trail' + id} />
        <use href={'#trail' + id} transform="translate(480 0) scale(-1 1)" />
        <g transform="translate(240 22)" fill={th.gold}>
          {mark ? (
            <g fill="none">
              <path d={mark.main} fill={th.gold} strokeWidth=".6" stroke={th.accent} />
              {k === 'tomari' && <circle r="12" stroke={th.gold} strokeWidth=".9" />}
              {(k === 'keke' || k === 'hanayo') && (
                <circle r="3.6" fill="#ffd77f" stroke="#a27521" strokeWidth=".7" />
              )}
            </g>
          ) : k === 'kaho' ? (
            <g>
              {[-58, -29, 0, 29, 58].map((v) => (
                <path
                  key={v}
                  transform={'rotate(' + v + ' 0 9)'}
                  d="M0-11 Q-6 0 0 9 Q6 0 0-11"
                  opacity={v === 0 ? 1 : 0.78}
                />
              ))}
            </g>
          ) : k === 'maki' ? (
            <path
              fillRule="evenodd"
              d="M0-12 11 0 0 12 -11 0ZM0-9 8 0 0 9 -8 0ZM0-6 4 0 0 6 -4 0Z"
            />
          ) : k === 'umi' ? (
            <>
              <path d="M-23-8Q-12-8-4 0Q-15 3-23-8M-20 0Q-12 2-5 2Q-12 9-20 0 M23-8Q12-8 4 0Q15 3 23-8M20 0Q12 2 5 2Q12 9 20 0" />
              <path d="M0-12Q1-1 6 0Q1 1 0 11Q-1 1-6 0Q-1-1 0-12" />
            </>
          ) : (
            <g stroke={th.gold} strokeWidth="1.75" fill="none">
              {[0, 60, 120].map((a) => (
                <path
                  key={a}
                  transform={'rotate(' + a + ')'}
                  d="M0-12V12M-4-8L0-5 4-8M-4 8L0 5 4 8"
                />
              ))}
            </g>
          )}
          {!mark &&
            [-119, 119].map((x) => (
              <path
                key={x}
                transform={'translate(' + x + ' 0)'}
                d="M0-5Q1-1 4 0Q1 1 0 5Q-1 1-4 0Q-1-1 0-5"
              />
            ))}
        </g>
      </svg>
    </div>
  );
}
