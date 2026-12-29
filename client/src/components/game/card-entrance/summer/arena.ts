import {
  type C,
  type Point,
  type Bounds,
  glow,
  beam,
  flare,
  fade,
  mix,
  seed,
  spark,
  pulse,
  airborne,
  fillet,
  box,
  stops,
  clamp,
} from './light';
import { type Pose, pos } from './portrait';
import { palette, collect, arrive, type Artist } from './stage';

export function reflectors(board: HTMLElement, bounds: DOMRect, source: string) {
  const seen = new Set<string>();
  return Array.from(
    board.querySelectorAll<HTMLElement>(
      '[data-battle-ui-anchor*="-stage-"] [data-object-id],[data-battle-ui-anchor$="-live-zone"] [data-object-id]'
    )
  ).flatMap((el) => {
    const id = el.dataset.objectId;
    if (!id || source === id || seen.has(id) || getComputedStyle(el).visibility !== 'visible')
      return [];
    const b = box(el.getBoundingClientRect(), el);
    if (!b.w || !b.h) return [];
    seen.add(id);
    return [{ ...b, x: b.x - bounds.left, y: b.y - bounds.top }];
  });
}
export type Illumination = { source: Point; intensity: number; hue: string };
export function reflect(c: C, cards: Bounds[], h: number, light: Illumination, t: number) {
  c.save();
  c.globalCompositeOperation = 'screen';
  const key = light.source,
    tone = light.hue;
  for (const b of cards) {
    const dx = key.x - b.x,
      dy = key.y - b.y;
    const len = Math.hypot(dx, dy) + 0.01;
    const normal = 1 / Math.max((2 * Math.abs(dx)) / b.w, (2 * Math.abs(dy)) / b.h, 1);
    const x = b.x + dx * normal,
      y = b.y + dy * normal;
    const heel = 0.5 + 0.5 / (1 + len / h);
    const energy = clamp(light.intensity * heel);
    glow(c, x, y, b.w * 0.96, b.h * 0.77, tone, 0.19 * energy);
    c.save();
    fillet(c, b, Math.min(7, 0.062 * b.w));
    c.clip();
    const reflect = stops(c.createLinearGradient(b.x, b.y, x, y), [
      [0, tone + '00'],
      [0.57, tone + '2f'],
      [1, tone + '8a'],
    ]);
    c.globalAlpha = energy * 0.77;
    c.fillStyle = reflect;
    c.fill();
    c.globalAlpha = energy;
    c.strokeStyle = reflect;
    c.lineWidth = Math.min(b.w, b.h) * 0.11;
    c.stroke();
    c.strokeStyle = tone;
    c.globalAlpha = energy * 0.32;
    c.lineWidth = 1.9;
    c.stroke();
    const run = ((t - 65 - (b.x + 2 * b.y) * 0.19) % 1350) / 580;
    if (run > 0 && run < 1) {
      const s = b.x + ((dx > 0 ? 1 - run : run) - 0.5) * b.w * 2;
      const g = stops(
        c.createLinearGradient(s - b.w * 0.26, b.y, s + b.w * 0.26, b.y - b.h * 0.19),
        [
          [0, tone + '00'],
          [0.52, tone + '69'],
          [1, tone + '00'],
        ]
      );
      c.fillStyle = g;
      c.globalAlpha = energy * 0.47;
      c.fill();
    }
    c.restore();
  }
  c.restore();
}
type SceneWindow = { x: number; y: number; w: number; h: number };
export type Studio = { w: number; h: number; ah: number; id: Artist; window: SceneWindow };
export function screen(w: number, h: number, ah: number, id: Artist) {
  const thin = w < h * 0.88;
  if (id === 'kanan-pb2' || id === 'yoshiko-pb2') {
    const width = Math.min(w * (thin ? 1.08 : 1.03), h * 1.88),
      height = thin
        ? Math.min(0.787 * h, width * 1.21)
        : Math.min(h * 0.939, Math.max(width * 0.548, 0.853 * h));
    return {
      w,
      h,
      ah,
      id,
      window: {
        x: (w - width) * 0.5,
        y: thin ? h * 0.434 - height * 0.473 : h * 0.025,
        w: width,
        h: height,
      },
    };
  }
  if (id === 'chika-pb2') {
    const width = Math.min(w * (thin ? 1.12 : 1.011), h * 1.99),
      height = thin ? Math.min(0.779 * h, width * 1.13) : Math.min(0.896 * h, width * 0.745);
    return {
      w,
      h,
      ah,
      id,
      window: {
        x: (w - width) * 0.5,
        y: thin ? 0.442 * h - height * 0.47 : h * 0.092,
        w: width,
        h: height,
      },
    };
  }
  const sw = Math.min(w * (thin ? 1.27 : 1.067), h * 1.94),
    sh = thin
      ? Math.min(0.86 * h, sw * 0.94)
      : Math.min(0.962 * h, Math.max(ah * 0.78, sw * 0.545));
  const x = (w - sw) / 2,
    y = (thin ? h * 0.433 : h * 0.403) - sh * 0.464;
  return { w, h, ah, id, window: { x, y, w: sw, h: sh } };
}
// The background stays behind the felt edges. Paint the panorama once, then
// move the camera and the light sources together independently of the actor.
export function installScenery(c: C, s: Studio, plate: HTMLImageElement | null) {
  const { w, h, window: b, id } = s;
  if (!plate) return;
  c.save();
  c.beginPath();
  c.rect(b.x, b.y, b.w, b.h);
  c.clip();
  c.drawImage(plate, b.x, b.y, b.w, b.h);
  if (id === 'ruby-pb2') {
    c.globalCompositeOperation = 'color';
    c.fillStyle = '#f96c968a';
    c.fillRect(0, 0, w, h);
  }
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = stops(c.createLinearGradient(0, b.y, 0, b.y + b.h), [
    [0, '#00000000'],
    [id === 'chika-pb2' ? 0.054 : 0.12, id === 'chika-pb2' ? '#000c' : '#0009'],
    [0.32, '#000'],
    [0.72, '#000'],
    [0.81, '#000b'],
    [0.94, '#0004'],
    [1, '#0000'],
  ]);
  c.fillRect(0, 0, w, h);
  c.fillStyle = stops(c.createLinearGradient(b.x, 0, b.x + b.w, 0), [
    [0, '#0000'],
    [0.086, id === 'chika-pb2' ? '#000e' : '#0009'],
    [0.247, '#000'],
    [0.753, '#000'],
    [0.914, id === 'chika-pb2' ? '#000e' : '#0009'],
    [1, '#0000'],
  ]);
  c.fillRect(0, 0, w, h);
  c.restore();
}
export function camera(s: Studio, scenery: HTMLCanvasElement, t: number) {
  const { w, h, window: b, id } = s;
  const open = fade(0, 810, t),
    close = fade(collect - 28, arrive + 71, t);
  const dz =
      (id === 'chika-pb2'
        ? 1 + 0.081 * (1 - fade(0, 1108, t))
        : id === 'ruby-pb2'
          ? 1.084 - 0.118 * (1 - open)
          : 1 + 0.072 * (1 - open)) -
      0.056 * close,
    dx = (id === 'dia-pb2' ? 1 : -1) * 0.016 * w * (1 - open);
  scenery.style.transform = `translateX(${dx}px) scale(${dz})`;
  scenery.style.opacity = String((0.765 + 0.18 * fade(116, 470, t)) * (1 - close));
  return (x: number, y: number) => ({
    x: w * 0.5 + dx + dz * (b.x + x * b.w - w * 0.5),
    y: h * 0.5 + dz * (b.y + y * b.h - h * 0.5),
  });
}
export function showStadium(
  c: C,
  front: C,
  s: Studio,
  k: Pose,
  t: number,
  scenery: HTMLCanvasElement
): Illumination {
  const { w, h, ah, id } = s,
    light = palette[id],
    ruby = id === 'ruby-pb2';
  const place = camera(s, scenery, t);
  const left = place(0.18, 0.341),
    right = place(0.82, 0.34);
  const peak = ruby ? 687 : 341;
  const active = fade(0, 355, t) * (1 - fade(collect - 10, arrive - 60, t));
  const gain = pulse(t, peak, 179) + 0.64 * pulse(t, collect + 145, 166);
  const shoulder = pos(k, 0.805, 0.168),
    finger = pos(k, ruby ? 0.83 : 0.222, ruby ? 0.309 : 0.235);
  const lightPoint = pos(k, 0.968, 0.012);
  const floor = place(0.5, 0.966);
  const rim = ruby ? '#ffc2aa' : '#9bcaff';
  const bank = ruby ? left : right;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const target = { x: w * (ruby ? 0.74 : 0.26), y: h * 1.17 };
  for (const [i, q] of [left, right].entries()) {
    const high = ruby ? i === 0 : i === 1;
    const power = active * (high ? 0.72 + gain * 0.4 : 0.42 + gain * 0.13);
    const focus = high ? target : { x: w * (i ? 0.35 : 0.7), y: h * 1.15 };
    const glowColor = ruby ? (high ? '#ffa473' : '#fc7699') : high ? '#67bcff' : '#8c9aff';
    beam(c, q, focus, 0.038 * ah, 0.31 * ah, glowColor, power * 0.62);
    beam(
      c,
      q,
      { x: focus.x + (0.2 - 0.35 * i) * ah * (1 - fade(142, 900, t)), y: h * 0.88 },
      ah * 0.016,
      ah * 0.098,
      rim,
      power * 0.49
    );
    glow(c, q.x, q.y, ah * 0.34, ah * 0.27, glowColor, power * 0.52);
    flare(c, q, ah * 0.088, glowColor, power * 0.72, i === 0 ? 0.03 : -0.03);
  }
  glow(c, w * 0.5, h * 0.385, 0.47 * ah, 0.426 * ah, ruby ? '#fd835c' : '#6ca3ff', 0.49 * active);
  const surge = fade(187, ruby ? 1053 : 789, t);
  const roll = seed(162);
  for (let j = 0; j < 390; j++) {
    const u = roll();
    const lift = (Math.abs(u - 0.5) * 2) ** 2.5;
    const v = (roll() > 0.49 ? 0.68 : 0.775) + roll() * 0.031 - lift * (roll() * 0.09 + 0.05);
    const p = place(u, v);
    const shine = pulse(surge, ruby ? u : 1 - u, 0.142);
    const b = roll();
    if (shine < 0.016 && b < 0.885) continue;
    const r = ((0.5 + 1.25 * b) * (0.42 + shine) * ah) / 870;
    c.globalAlpha = (0.19 + 0.58 * shine) * active * (0.57 + b * 0.43);
    c.fillStyle = b > 0.68 ? '#fffef4' : rim;
    c.beginPath();
    c.arc(p.x, p.y, r, 0, 6.29);
    c.fill();
  }
  c.globalAlpha = 1;
  const ribbon = pulse(t, ruby ? 974 : 828, 268) * active;
  glow(c, floor.x, floor.y, 0.57 * w, 0.051 * ah, rim, ribbon * 0.29);
  c.restore();

  front.save();
  airborne(front, w, h, ah, t, light, ruby);
  front.globalCompositeOperation = 'lighter';
  if (!ruby) {
    // Offscreen key completes the arm rather than framing its cut end.
    const top = { x: lightPoint.x + ah * 0.078, y: Math.min(-6, lightPoint.y - ah * 0.125) };
    const highlight = pulse(t, 289, 130),
      bright = fade(25, 183, t) * (1 - fade(collect - 28, collect + 106, t));
    beam(
      front,
      top,
      { x: shoulder.x - 0.203 * ah, y: shoulder.y + 0.256 * ah },
      0.039 * ah,
      0.124 * ah,
      '#acecff',
      bright * (0.42 + 0.41 * highlight)
    );
    flare(
      front,
      { x: lightPoint.x - ah * 0.014, y: lightPoint.y + 0.009 * ah },
      0.137 * ah,
      rim,
      bright * (0.64 + 0.36 * highlight),
      -0.09
    );
    const approach = fade(161, 566, t);
    const near = pos(k, mix(0.939, 0.774, approach), mix(0.043, 0.208, approach));
    glow(
      front,
      near.x,
      near.y,
      0.104 * ah,
      0.039 * ah,
      '#ccf1ff',
      0.64 * pulse(t, 328, 140),
      -0.87
    );
    const stage = pulse(t, 651, 129);
    flare(front, finger, ah * 0.037, '#99e5ff', stage * 0.745, -0.28);
    spark(front, finger.x, finger.y, stage * ah * 0.022, '#bdf3ff', stage, -0.17);
    const clasp = pos(k, 0.531, 0.394);
    spark(front, clasp.x, clasp.y, ah * 0.019, '#e3eeff', pulse(t, 668, 77), 0.3);
  } else {
    const rise = fade(294, 657, t),
      press = pulse(t, 678, 129),
      diffuse = pulse(t, 823, 256);
    const arc = pos(
      k,
      mix(0.404, 0.83, rise),
      mix(0.44, 0.308, rise) + 0.088 * Math.sin(Math.PI * rise)
    );
    glow(front, arc.x, arc.y, 0.125 * ah, 0.071 * ah, '#ffaf66', 0.19 * pulse(t, 551, 138), -0.32);
    flare(front, finger, ah * (0.031 + press * 0.059), '#ffd39b', press * 0.71, 0.08);
    spark(front, finger.x, finger.y, ah * 0.032, light.light, press, -0.103);
    // Warm glints leave the finger, then focus moves to the patterned folds.
    const drift = seed(730);
    for (let j = 0; j < 13; j++) {
      const sign = j % 3 === 0 ? -1 : 1;
      const fly = fade(591 + drift() * 156, 1141 + drift() * 201, t),
        wob = drift(),
        len = drift();
      const shift = (0.07 + len * 0.16) * ah;
      const xx = finger.x + shift * fly * sign * (0.4 + wob);
      const yy =
        finger.y - shift * (1.51 * fly - 0.801 * fly * fly + Math.sin(wob * 5) * 0.4 * fly);
      const life = Math.sin(Math.PI * fly) * diffuse;
      if (j % 4 === 0)
        spark(front, xx, yy, ah * (0.003 + 0.007 * wob), '#ffecbe', life * 0.69, fly);
      else
        glow(
          front,
          xx,
          yy,
          ah * (0.004 + 0.014 * wob),
          ah * (0.004 + 0.014 * wob),
          '#ffbd76',
          life * 0.59
        );
    }
    const hem = pos(k, 0.375, 0.774);
    glow(front, hem.x, hem.y, ah * 0.32, ah * 0.071, '#ffb25d', 0.22 * pulse(t, 995, 167), -0.41);
  }
  // Glitter only on folds, following the same front as the stadium tiers.
  const rand = seed(3128);
  for (let i = 0; i < 35; i++) {
    const u = 0.032 + 0.948 * rand(),
      v = 0.717 + rand() * 0.15 + Math.abs(u - 0.5) * 0.14;
    const flicker = pulse(t, 767 + 320 * (ruby ? u : 1 - u) + rand() * 176, 78 + 66 * rand());
    const size = ah * (0.004 + 0.011 * rand());
    const p = pos(k, u, v);
    if (v < 0.917 && flicker > 0.02)
      spark(front, p.x, p.y, size, light.light, active * flicker * 0.84, u - 0.42);
  }
  if (k.flash > 0.002)
    flare(front, pos(k, 0.5, 0.508), ah * 0.207, light.edge, 0.56 * k.flash, -0.19);
  front.restore();
  const energy =
    0.79 * pulse(t, 125, 143) * (1 - fade(125, 320, t)) + 0.76 * pulse(t, collect + 356, 143);
  return { source: t > collect ? { x: k.x, y: k.y } : bank, hue: light.edge, intensity: energy };
}
