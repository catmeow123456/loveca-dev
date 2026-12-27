import { useId } from 'react';
import { themes, type Role } from './roles';
export function Caption({ name, k }: { name: string; k: Role }) {
  const id = useId().replace(/:/g, '');
  const th = themes[k];
  return (
    <div className={'rp-name rp-name-' + k}>
      <span>{name}</span>
      <svg viewBox="0 0 480 48" preserveAspectRatio="none" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={'ink' + id}>
            <stop stopColor={th.accent} stopOpacity="0" />
            <stop offset=".6" stopColor={th.accent} />
            <stop offset="1" stopColor={th.gold} />
          </linearGradient>
          <g id={'trail' + id} stroke={'url(#ink' + id + ')'} strokeWidth="1.25">
            {k === 'kaho' ? (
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
          {k === 'kaho' ? (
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
          {[-119, 119].map((x) => (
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
