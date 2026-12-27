import {
  type C,
  type Point,
  fade,
  mix,
  seed,
  glow,
  stops,
  clamp,
  pulse,
  flare,
  spark,
} from './light';
import { camera, type Studio, type Illumination } from './arena';
import { collect, arrive } from './stage';
import { pos, type Pose } from './portrait';

const pi = Math.PI;
function paper(shade: 'coral' | 'apricot' | 'off') {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 244;
  const c = canvas.getContext('2d')!;
  const dim = shade === 'off',
    warm = shade === 'apricot';
  c.translate(96, 118);
  c.beginPath();
  c.roundRect(-40, -104, 80, 19, [7, 6, 3, 3]);
  c.roundRect(-39, 85, 78, 19, [3, 3, 6, 6]);
  c.fillStyle = stops(c.createLinearGradient(-40, 0, 40, 0), [
    [0, '#211531'],
    [0.28, dim ? '#3a304f' : '#754746'],
    [0.5, '#3d2537'],
    [0.89, '#27142a'],
    [1, '#231023'],
  ]);
  c.fill();
  c.save();
  c.beginPath();
  c.moveTo(0, -91);
  c.bezierCurveTo(65, -94, 73, -66, 74, -7);
  c.bezierCurveTo(75, 61, 59, 92, 0, 92);
  c.bezierCurveTo(-64, 92, -75, 61, -74, -1);
  c.bezierCurveTo(-73, -67, -58, -94, 0, -91);
  c.closePath();
  c.clip();
  const fill = stops(
    c.createRadialGradient(-4, 16, 5, 0, 0, 94),
    dim
      ? [
          [0, '#493951'],
          [0.57, '#392242'],
          [1, '#1c1936'],
        ]
      : warm
        ? [
            [0, '#fffad0'],
            [0.47, '#ffce6b'],
            [0.78, '#fe8244'],
            [1, '#ae383b'],
          ]
        : [
            [0, '#ffdd7e'],
            [0.38, '#ff9843'],
            [0.74, '#fa5134'],
            [0.95, '#c52434'],
            [1, '#a61d39'],
          ]
  );
  c.fillStyle = fill;
  c.fillRect(-94, -99, 188, 198);
  // Illuminated washi between the bent ribs, with a separate dark lip.
  for (let j = -10; j <= 10; j++) {
    const y = j * 8.26,
      curve = 9.4 - 1.28 * j;
    c.lineWidth = 1.9;
    c.strokeStyle = dim ? '#15112b78' : '#7717235c';
    c.beginPath();
    c.moveTo(-83, y - curve * 0.65);
    c.quadraticCurveTo(-2, y + curve, 83, y - curve * 0.65);
    c.stroke();
    if (!dim) {
      c.lineWidth = 1.39;
      c.strokeStyle = '#fff9c555';
      c.beginPath();
      c.moveTo(-83, y - curve * 0.65 + 2);
      c.quadraticCurveTo(-2, y + curve + 2, 83, y - curve * 0.65 + 2);
      c.stroke();
    }
  }
  if (!dim) {
    glow(c, -2, 8, 56, 86, warm ? '#ffd997' : '#ffbb40', 0.44);
    glow(c, -29, 16, 33, 76, '#fff2b0', 0.17);
  }
  c.restore();
  c.fillStyle = dim ? '#37243d' : '#b9783f';
  c.fillRect(-4, 102, 8, 5);
  c.fillStyle = dim ? '#17132f' : '#963a2c';
  c.beginPath();
  c.moveTo(-3, 107);
  c.lineTo(-6, 118);
  c.lineTo(5, 118);
  c.lineTo(3, 107);
  c.fill();
  c.strokeStyle = dim ? '#141834' : '#2d1b26';
  c.lineWidth = 4;
  c.beginPath();
  c.arc(0, -104, 10, pi, 2 * pi);
  c.stroke();
  return canvas;
}
export function lanternSet() {
  const coral = paper('coral'),
    apricot = paper('apricot'),
    off = paper('off');
  // Defocus the closest bulbs once, never other cards or the portrait layer.
  const blur = (a: HTMLCanvasElement, r: number) => {
    const el = document.createElement('canvas');
    el.width = el.height = 320;
    const c = el.getContext('2d')!;
    c.filter = 'blur(' + r + 'px)';
    c.drawImage(a, 64, 38);
    return el;
  };
  return {
    coral,
    apricot,
    off,
    near: blur(coral, 14),
    nearWarm: blur(apricot, 11),
    nearOff: blur(off, 14),
  };
}
type SetOfLights = ReturnType<typeof lanternSet>;
type PointAt = (u: number, v: number) => Point;

function strand(
  c: C,
  lamps: SetOfLights,
  s: Studio,
  sample: PointAt,
  t: number,
  life: number,
  shutter: number
) {
  const { w, h, ah, id } = s;
  const night = id === 'yoshiko-pb2';
  const thin = w < h * 0.84;
  const count = thin ? 6 : w > h * 1.65 ? 14 : 11;
  const swing = Math.sin(t * 0.0023 - 0.84);
  const rng = seed(1796);
  const here = (u: number) => {
    const v = night
      ? 0.095 + 0.099 * Math.sin(u * pi) + 0.071 * (1 - u) + 0.008 * swing * Math.sin(u * pi)
      : 0.202 - 0.178 * u + (0.012 + 0.005 * swing) * Math.sin(u * pi);
    return sample(u, v);
  };
  c.save();
  c.globalAlpha = life;
  c.beginPath();
  for (let n = 0; n <= 45; n++) {
    const { x, y } = here(n / 45);
    if (n === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.strokeStyle = '#1a1127ef';
  c.lineWidth = Math.max(1.6, 0.0037 * ah);
  c.stroke();
  c.strokeStyle = '#fed6ac57';
  c.lineWidth = 0.7;
  c.stroke();
  for (let j = 0; j < count; j++) {
    const u = (j + (night ? 0.392 : 0.603) + 0.134 * (rng() - 0.5)) / count;
    const q = here(u),
      near = night ? 1 - u : u;
    const size = ah * (0.044 + 0.026 * near + 0.006 * rng()) * (thin ? 1.09 : 1);
    const radius = size * 0.65;
    const shine = (1 - 0.94 * shutter) * fade(0, 275, t);
    const strength = clamp(
      0.974 - 0.108 * Math.cos(t * 0.005 + u * 6.3) + 0.164 * pulse(u, fade(847, 1291, t), 0.17)
    );
    const angle = (0.062 + 0.027 * near) * Math.sin(t * 0.00265 + u * 1.75) + 0.044 * (rng() - 0.5);
    const drop = size * (0.18 + 0.365 * rng());
    c.save();
    c.translate(q.x, q.y);
    c.rotate(angle);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, drop + 1);
    c.strokeStyle = '#241734';
    c.lineWidth = 1.35;
    c.stroke();
    c.translate(0, drop + size * 0.475);
    const warm = (j + (night ? 1 : 0)) % 3 === 0;
    const sprite = warm ? lamps.apricot : lamps.coral;
    const hw = (size * 96) / 218,
      hh = (size * 122) / 218;
    c.globalAlpha = life;
    c.drawImage(lamps.off, -hw, -hh, 2 * hw, 2 * hh);
    c.globalAlpha = life * shine * strength;
    c.drawImage(sprite, -hw, -hh, hw * 2, hh * 2);
    c.globalCompositeOperation = 'screen';
    glow(c, 0, 0, radius * 2.45, radius * 2.69, warm ? '#ffbc42' : '#ff7230', 0.64 * strength);
    glow(
      c,
      -0.05 * radius,
      0.156 * radius,
      radius * 0.76,
      radius * 0.94,
      '#ffe58c',
      0.48 * strength
    );
    c.restore();
  }
  c.restore();
}
function nearLights(c: C, lamps: SetOfLights, s: Studio, t: number, life: number, dark: number) {
  const { w, h, ah, id } = s;
  const shift = fade(0, 820, t),
    exit = fade(collect, arrive, t);
  const night = id === 'yoshiko-pb2';
  const thin = w < h * 0.86;
  const power = life * (1 - dark * 0.91);
  for (let i = 0; i < 2; i++) {
    const size = ah * ((i === 0 ? 0.291 : 0.215) * (thin ? 0.592 : 1));
    const x =
      (i === 0 ? -0.009 : 1.012) * w +
      Math.cos(0.0031 * t + i * 0.712) * ah * 0.012 -
      (i * 2 - 1) * (0.045 * ah * (1 - shift) + exit * 0.062 * ah);
    const y =
      ah * (i === 0 ? 0.31 : 0.17) +
      (thin ? h * 0.129 : 0) +
      0.055 * ah * Math.cos(i * 1.2 + shift);
    c.save();
    c.translate(x, y);
    c.rotate(0.056 * Math.sin(t * 0.00315 - 0.57));
    c.globalAlpha = life * 0.66;
    c.drawImage(lamps.nearOff, -size * 0.5, -size * 0.5, size, size);
    c.globalAlpha = power * (thin ? 0.52 : 0.83);
    c.drawImage(
      (i === 0) === night ? lamps.nearWarm : lamps.near,
      -size * 0.5,
      -size * 0.5,
      size,
      size
    );
    c.globalCompositeOperation = 'screen';
    glow(c, 0, 0, size * 1.13, size * 0.95, '#ff893b', 0.69);
    c.restore();
  }
}

function crowdLight(c: C, s: Studio, p: PointAt, t: number, life: number, dark: number) {
  const rnd = seed(3386);
  const { ah } = s;
  c.save();
  c.globalCompositeOperation = 'screen';
  c.globalAlpha = life;
  for (const sign of [-1, 1]) {
    const left = sign < 0;
    const key = p(left ? 0.145 : 0.876, left ? 0.617 : 0.584);
    const color = left ? '#ff6a39' : '#ffaf40';
    glow(c, key.x, key.y, 0.35 * ah, 0.29 * ah, color, 0.61 * (1 - dark));
    for (let i = 0; i < 21; i++) {
      const z = rnd(),
        u = 0.5 + sign * (0.033 + 0.423 * z),
        v = 0.691 - z * 0.111 + rnd() * 0.116;
      const loc = p(u, v);
      const r = ah * (0.0018 + 0.012 * z * z * rnd()),
        a = (0.5 + 0.374 * Math.cos(t * 0.0037 + rnd() * 6.28)) * (1 - 0.925 * dark);
      glow(c, loc.x, loc.y, 4 * r, 4 * r, color, 0.45 * a);
      glow(c, loc.x, loc.y, r, r, '#fff0aa', 0.86 * a);
      if (z > 0.62)
        glow(
          c,
          loc.x,
          loc.y + ah * 0.182,
          1.52 * r,
          ah * (0.074 + 0.084 * rnd()),
          color,
          0.43 * a,
          -sign * 0.213
        );
    }
  }
  c.restore();
}

function violet(c: C, k: Pose, t: number, ah: number, dark: number) {
  const eye = pos(k, 0.444, 0.302),
    top = pos(k, 0.448, 0.262),
    under = pos(k, 0.422, 0.332),
    joint = pos(k, 0.525, 0.305);
  // Trace the two drawn fingers in opposite directions with a tiny highlight,
  // not a full-width flare across the pupil.
  const go = fade(465, 686, t),
    back = fade(651, 877, t);
  const high = { x: mix(joint.x, top.x, go), y: mix(joint.y, top.y, go) };
  const low = { x: mix(under.x, joint.x, back), y: mix(under.y, joint.y, back) };
  const peak = pulse(t, 685, 68);
  c.save();
  c.globalCompositeOperation = 'screen';
  glow(c, high.x, high.y, 0.057 * ah, 0.014 * ah, '#86caff', 0.84 * pulse(t, 583, 111), 0.679);
  glow(c, low.x, low.y, 0.053 * ah, 0.012 * ah, '#ad95ff', 0.8 * pulse(t, 764, 101), -0.348);
  glow(c, eye.x, eye.y, 0.051 * ah, 0.031 * ah, '#b56eff', 0.151 * dark);
  const iris = pos(k, 0.453, 0.296);
  spark(c, iris.x, iris.y, 0.013 * ah, '#e8f5ff', 0.88 * peak, 0.27);
  const cuff = pos(k, 0.642, 0.552);
  glow(c, cuff.x, cuff.y, 0.152 * ah, 0.068 * ah, '#7a62ff', 0.247 * pulse(t, 889, 181), -0.479);
  c.restore();
}

export function showNight(
  c: C,
  fore: C,
  s: Studio,
  k: Pose,
  t: number,
  scenery: HTMLCanvasElement,
  lamps: SetOfLights
): Illumination {
  const { id, w, h, ah } = s;
  const witch = id === 'yoshiko-pb2';
  const point = camera(s, scenery, t);
  const active = fade(0, 344, t) * (1 - fade(collect - 25, arrive - 23, t));
  const dark = witch ? fade(292, 568, t) * (1 - fade(875, 1242, t)) : 0;
  const after = pulse(t, 1150, 131);
  scenery.style.opacity = String(
    (0.859 + 0.077 * after) * (1 - 0.852 * dark) * (1 - fade(collect - 17, arrive + 50, t))
  );
  c.save();
  const nightPos = pos(k, 0.46, 0.32);
  const source = point(witch ? 0.163 : 0.829, witch ? 0.31 : 0.245);
  if (dark > 0) {
    glow(c, nightPos.x, nightPos.y, ah * 0.635, ah * 0.551, '#39379f', 0.83 * dark);
    glow(
      c,
      nightPos.x - 0.19 * ah,
      nightPos.y + 0.25 * ah,
      ah * 0.449,
      ah * 0.405,
      '#364fb8',
      0.741 * dark
    );
  }
  crowdLight(c, s, point, t, active, dark);
  strand(c, lamps, s, point, t, active, dark);
  nearLights(c, lamps, s, t, active, dark);
  const accent = pos(k, witch ? 0.342 : 0.666, witch ? 0.28 : 0.257);
  c.globalCompositeOperation = 'screen';
  glow(c, accent.x, accent.y, 0.293 * ah, 0.339 * ah, witch ? '#915acd' : '#ffc269', 0.54 * active);
  if (dark > 0) {
    const slit = fade(454, 924, t);
    flare(
      c,
      {
        x: nightPos.x + mix(0.258, 0.112, slit) * ah,
        y: nightPos.y + mix(-0.097, 0.002, slit) * ah,
      },
      0.099 * ah,
      '#778cff',
      0.37 * dark * pulse(t, 674, 163),
      -0.422
    );
  }
  c.restore();
  fore.save();
  fore.globalCompositeOperation = 'screen';
  const rng = seed(791);
  // Tiny drifting fireflies low on the paving. Separate clusters share drift.
  for (let i = 0; i < 33; i++) {
    const z = rng(),
      u = rng(),
      v = rng(),
      ph = rng() * 6.28;
    const x = w * u + Math.sin(t * 0.0018 + ph) * 0.028 * ah;
    const y = h * (0.412 + v * 0.462) - ah * 0.000082 * t * z;
    const a =
      (0.39 + 0.41 * Math.cos(ph + t * 0.005)) *
      active *
      fade(0.206, 0.41, Math.abs(x - w * 0.5) / ah);
    const size = ah * (0.001 + 0.021 * z ** 5);
    const hue = dark > 0.59 ? '#94bbff' : '#ffe090';
    glow(fore, x, y, size * 2.24, size * 2.36, hue, a * 0.28);
    glow(fore, x, y, size, size, hue, a * 0.9);
  }
  if (witch) violet(fore, k, t, ah, dark);
  else {
    const light = pos(k, 0.808, 0.235),
      flower = pos(k, 0.34, 0.139),
      clasp = pos(k, 0.689, 0.556);
    glow(fore, light.x, light.y, ah * 0.136, ah * 0.14, '#ffb85a', 0.212 * pulse(t, 511, 235));
    glow(fore, flower.x, flower.y, 0.109 * ah, 0.079 * ah, '#ffad45', 0.452 * pulse(t, 673, 177));
    spark(
      fore,
      flower.x - 0.021 * ah,
      flower.y - 0.012 * ah,
      0.017 * ah,
      '#fff1a8',
      pulse(t, 687, 109),
      0.12
    );
    glow(fore, clasp.x, clasp.y, 0.105 * ah, 0.055 * ah, '#ffac37', 0.284 * pulse(t, 934, 128));
    spark(fore, clasp.x, clasp.y, 0.0144 * ah, '#ffe39f', pulse(t, 971, 104), 0.38);
  }
  if (k.flash > 0.002)
    flare(
      fore,
      pos(k, 0.52, 0.476),
      ah * 0.158,
      witch ? '#e6bbff' : '#ffd889',
      0.62 * k.flash,
      -0.19
    );
  fore.restore();
  const energy =
    0.95 * pulse(t, 119, 154) * (1 - fade(184, 485, t)) + 0.88 * pulse(t, collect + 370, 151);
  return {
    source: t > collect ? { x: k.x, y: k.y } : source,
    hue: witch ? '#ffae88' : '#ffb556',
    intensity: energy,
  };
}
