import { useId } from 'react';
import { Materials, RedRose } from './SerasJewels';

/** A black leather bird mask. The light in the monocle echoes in the card bevel. */
function Pendant({ id }: { id: string }) {
  const m = (n: string) => 'url(#' + id + n + ')';
  const stitch =
    'M10 176Q45 139 72 134Q103 135 118 150Q161 140 184 101Q172 48 133 45Q94 46 77 80L61 105Q35 122 10 176';
  return (
    <svg viewBox="0 0 209 186" className="loge-pendant" fill="none">
      <defs>
        <linearGradient id={id + 'raven'} x1=".2" y1=".04" x2=".64" y2=".88">
          <stop stopColor="#15101c" />
          <stop offset=".19" stopColor="#423341" />
          <stop offset=".27" stopColor="#92807a" />
          <stop offset=".32" stopColor="#4c434e" />
          <stop offset=".47" stopColor="#2d2631" />
          <stop offset=".63" stopColor="#100e19" />
          <stop offset=".77" stopColor="#393441" />
          <stop offset="1" stopColor="#090818" />
        </linearGradient>
        <linearGradient id={id + 'wing'} x1=".55" x2=".35" y1=".36" y2="1">
          <stop stopColor="#120f17" />
          <stop offset=".25" stopColor="#4c4855" />
          <stop offset=".38" stopColor="#aaa6ab" />
          <stop offset=".48" stopColor="#34303a" />
          <stop offset=".85" stopColor="#17151c" />
          <stop offset="1" stopColor="#0c0b12" />
        </linearGradient>
        <radialGradient id={id + 'glass'} cx=".32" cy=".23" r=".82">
          <stop stopColor="#8e809b" />
          <stop offset=".23" stopColor="#473a5a" />
          <stop offset=".45" stopColor="#1f152e" />
          <stop offset=".68" stopColor="#0e0e1b" />
          <stop offset=".93" stopColor="#432343" />
          <stop offset="1" stopColor="#0d0d16" />
        </radialGradient>
        <radialGradient id={id + 'ice'} cx=".52" cy=".58">
          <stop stopColor="#ff674e" />
          <stop offset=".56" stopColor="#f30045" stopOpacity=".37" />
          <stop offset="1" stopColor="#8b0730" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M136 18Q118 43 85 80M138 18Q162 38 177 68" stroke="#200a12" strokeWidth="8" />
      <path
        d="M136 18Q118 43 85 80M138 18Q162 38 177 68"
        stroke={m('gold')}
        strokeWidth="4"
        strokeDasharray="2.9 1.3"
      />
      <path d="M135 18Q117 43 84 80M137 18Q161 38 176 68" stroke="#fff0da" strokeWidth=".8" />
      <g className="loge-bird">
        <path
          d="M93 51Q94 36 115 42L158 44L184 74Q187 85 181 112L154 124Z"
          fill={m('raven')}
          stroke={m('gold')}
          strokeWidth="1.5"
        />
        <path d={stitch} fill={m('raven')} stroke="#090914" strokeWidth="6" />
        <path d={stitch} stroke={m('steel')} strokeWidth="2" />
        <path
          d="M17 162Q54 108 81 92L89 81Q91 94 104 101C93 119 74 121 58 132Q38 143 17 162Z"
          fill={m('wing')}
        />
        <path
          d="M10 176Q31 136 63 112L88 97Q87 129 108 140C91 132 70 123 58 132Z"
          fill="#141420"
          opacity=".8"
        />
        <path
          d="M10 176Q35 136 70 120Q78 116 85 105M56 115Q77 93 88 70M118 149L107 121"
          stroke={m('gold')}
          strokeWidth="1.8"
        />
        <path d="M17 166Q39 147 51 145L11 175L24 147Z" fill={m('steel')} />
        <path
          d="M114 45Q142 35 162 49L179 87L173 112Q164 100 148 115C146 80 132 59 114 45Z"
          fill={m('raven')}
          stroke={m('gold')}
          strokeWidth="1.8"
        />
        <path
          d="M122 48Q162 40 168 81Q175 86 168 110M161 114Q140 133 124 141L109 125"
          stroke="#b89e86"
          strokeWidth="1.6"
          strokeDasharray="2.2 2.8"
        />
        <path
          d="M151 43Q169 33 188 50L199 74Q197 91 176 101L173 69Z"
          fill="#211c27"
          stroke={m('gold')}
          strokeWidth="1.8"
        />
        <path d="M170 58L184 49Q190 57 194 71L180 81Z" stroke={m('steel')} strokeWidth="4.3" />
        <path d="M175 66L186 61" stroke={m('gold')} strokeWidth="4" />
        {[0, 1, 2, 3, 4].map((k) => (
          <circle
            key={k}
            cx={39 + k * 8}
            cy={146 - 6 * k + 0.35 * k * k}
            r={1.65 + k * 0.14}
            fill="#080512"
            stroke={m('gold')}
            strokeWidth="1.35"
          />
        ))}
        <path
          d="M72 84L76 72M74 77L84 79M144 118L149 128M141 125L153 121"
          stroke={m('gold')}
          strokeWidth="2.2"
        />
        <g transform="translate(114 91) rotate(-13) scale(.91 1)">
          <circle cx="2" cy="4" r="39" fill="#080813" stroke="#0c0d1a" strokeWidth="2" />
          <circle r="39" fill={m('wing')} stroke={m('steel')} strokeWidth="2" />
          <circle
            r="35"
            fill="#0a0711"
            stroke={m('gold')}
            strokeWidth="2"
            strokeDasharray="2.8 2.4"
          />
          <circle r="32" fill={m('glass')} stroke={m('steel')} strokeWidth="5" />
          <circle r="28.6" stroke="#120912" strokeWidth="2.8" />
          <circle r="27" className="loge-coal" fill={m('ice')} />
          <g className="loge-reflection">
            <path d="M-22-6Q-19-24-2-24L7-22Q-13-19-22-6Z" fill="#faf4f6" />
            <path d="M-21-8L-13-20L4-22L11-18L-15-1Z" fill="#ede4ff" opacity=".21" />
            <path d="M5 25Q23 18 24 4" stroke="#ff9a98" strokeWidth="1.2" />
          </g>
          <g className="loge-tiny-rose" transform="translate(3 4) scale(.46)">
            <RedRose id={id} />
          </g>
        </g>
        <path
          d="M134 136Q160 119 164 107Q154 118 144 116Q145 119 139 126Z"
          fill={m('leaf')}
          stroke={m('gold')}
          strokeWidth=".7"
        />
      </g>
      <g transform="translate(135 17) scale(.63)">
        <RedRose id={id} />
      </g>
    </svg>
  );
}

function Panel({ id, side }: { id: string; side: 'prompt' | 'opposite' }) {
  // Convex folds catch a narrow velvet highlight. Only the two whole drapes move.
  const folds = [
    [-115, 167, 18],
    [9, 104, -2],
    [72, 166, 36],
    [194, 120, -25],
    [281, 98, -8],
    [335, 158, 24],
    [463, 88, 30],
    [519, 108, -32],
  ];
  return (
    <div
      className={
        side === 'prompt'
          ? 'loge-cloth seras-curtain--left'
          : 'loge-cloth opposite seras-curtain--right'
      }
    >
      <svg viewBox="0 0 600 680" preserveAspectRatio="none">
        <defs>
          <linearGradient id={id + 'plush'}>
            <stop stopColor="#210310" />
            <stop offset=".16" stopColor="#510819" />
            <stop offset=".39" stopColor="#810d25" />
            <stop offset=".47" stopColor="#951831" />
            <stop offset=".65" stopColor="#570519" />
            <stop offset=".92" stopColor="#21030d" />
            <stop offset="1" stopColor="#0e030b" />
          </linearGradient>
          <linearGradient id={id + 'shade'} x1=".48" y1="0" x2=".2" y2="1">
            <stop stopColor="#18000a" stopOpacity=".73" />
            <stop offset=".24" stopColor="#fe5e50" stopOpacity=".14" />
            <stop offset=".53" stopColor="#290418" stopOpacity=".07" />
            <stop offset="1" stopColor="#100613" stopOpacity=".87" />
          </linearGradient>
          <linearGradient id={id + 'edge'} x1="0" x2=".09" y1="0" y2="1">
            <stop stopColor="#8c613b" />
            <stop offset=".18" stopColor="#ffe0a4" />
            <stop offset=".48" stopColor="#9b663c" />
            <stop offset=".73" stopColor="#e3ab68" />
            <stop offset="1" stopColor="#4f3220" />
          </linearGradient>
        </defs>
        <rect width="600" height="680" fill="#190713" />
        {folds.map(([x, w, b]) => (
          <g key={x} transform={'translate(' + x + ' 0)'}>
            <path
              d={'M0 0Q' + b + ' 250 0 690L' + w + ' 685Q' + (w + b * 1.55) + ' 270 ' + w + ' 0Z'}
              fill={'url(#' + id + 'plush)'}
            />
            <path
              d={
                'M' +
                w * 0.4 +
                ' 0Q' +
                (w * 0.42 + b * 1.25) +
                ' 243 ' +
                w * 0.38 +
                ' 680Q' +
                (w * 0.48 + b * 1.26) +
                ' 268 ' +
                w * 0.52 +
                ' 0Z'
              }
              fill="#ffa18c"
              opacity=".04"
            />
          </g>
        ))}
        <rect width="600" height="680" fill={'url(#' + id + 'shade)'} />
        <path d="M594 0V680M581 0V680" stroke={'url(#' + id + 'edge)'} strokeWidth="2.2" />
        <path
          d="M588 0V680"
          stroke={'url(#' + id + 'edge)'}
          strokeWidth="6"
          strokeDasharray="1.5 2.3"
        />
      </svg>
    </div>
  );
}
export function SerasTheatreDecor({ selected }: { selected: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '') + 'loge';
  return (
    <div aria-hidden="true" data-selected={selected} className="seras-decor loge">
      <div className="loge-light" />
      <div className="loge-wings">
        <Panel id={id + 'l'} side="prompt" />
        <Panel id={id + 'r'} side="opposite" />
      </div>
      <div className="loge-swag" />
      <svg className="loge-braid" viewBox="0 0 1000 47" preserveAspectRatio="none">
        <Materials id={id} />
        <g fill="none" stroke={'url(#' + id + 'gold)'}>
          <path d="M-4 8Q205 49 498 22Q790 49 1004 8" strokeWidth="3" />
          <path d="M-4 13Q205 53 498 26Q790 53 1004 13" strokeWidth="1.2" strokeDasharray="3 2" />
          <path d="M411 29Q455 47 501 24Q536 46 589 29" strokeWidth="1.4" />
        </g>
      </svg>
      <svg className="loge-keystone" viewBox="0 0 108 52">
        <path
          d="M3 21Q24 19 33 29L42 10L54 2L70 17L75 29Q87 18 105 21Q85 41 65 37L54 49L44 38Q21 42 3 21Z"
          fill={'url(#' + id + 'leaf)'}
          stroke={'url(#' + id + 'gold)'}
        />
        <g transform="translate(54 24) scale(.82)">
          <RedRose id={id} />
        </g>
      </svg>
      <Pendant id={id} />
      <div className="loge-flare" />
    </div>
  );
}
