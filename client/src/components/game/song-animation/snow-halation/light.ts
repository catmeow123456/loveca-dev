import { makeField, plate, pool, smooth as S, type C } from './field';
import type { SnowHalationAward } from '@/lib/snowHalation';
import { appendCardFrame, getMemberFrame, type MemberFrame } from '@/lib/cardFrame';

export const duration = 3430;
export const afterglowDuration = 930;

// Revisit the same seats at the natural pace of their amber sway. The room
// recedes early so the second card and the score get the last half beat.
function afterglowLight(t: number) {
  return {
    fieldTime: 1690 + t,
    night: 0.8 * S(0, 180, t) * (1 - S(355, 820, t)),
    audience: 0.8 * S(5, 180, t) * (1 - S(320, 755, t)),
    ice: 0,
    edge: 0.7 * S(20, 155, t) * (1 - S(245, 570, t)),
    warm: 0.56 * S(75, 215, t) * (1 - S(275, 670, t)),
  };
}

function fullLight(t: number) {
  return {
    fieldTime: t,
    night: S(0, 435, t) * (1 - S(2250, 3180, t)),
    audience: S(185, 740, t) * (1 - S(2010, 2780, t)),
    ice: S(260, 810, t) * (1 - S(1230, 1510, t)),
    edge: S(1210, 1480, t) * (1 - S(1830, 2670, t)),
    warm: S(1330, 1590, t) * (1 - S(1940, 2830, t)),
  };
}

type R = { x: number; y: number; w: number; h: number; frame?: MemberFrame };
function round(c: C, r: R, p = 0) {
  c.beginPath();
  appendCardFrame(
    c,
    r.x - p,
    r.y - p,
    r.w + p * 2,
    r.h + p * 2,
    Math.max(1, Math.min(6, r.w * 0.065) + p),
    r.frame
  );
}
function fit(canvas: HTMLCanvasElement, b: DOMRect, dpr: number) {
  canvas.width = Math.round(b.width * dpr);
  canvas.height = Math.round(b.height * dpr);
  Object.assign(canvas.style, {
    left: b.left + 'px',
    top: b.top + 'px',
    width: b.width + 'px',
    height: b.height + 'px',
  });
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  return ctx;
}
export function createSnowHalationScene(
  dark: HTMLCanvasElement,
  light: HTMLCanvasElement,
  batch: readonly SnowHalationAward[],
  badges: HTMLElement[],
  reduced: boolean,
  afterglow: boolean
) {
  const desk = document.querySelector('[data-battle-tabletop]');
  const root = desk ?? document.querySelector('[data-perspective-surface="mobile-self"]');
  if (!root) return;
  const mobile = !desk,
    b = root.getBoundingClientRect(),
    w = b.width,
    h = b.height;
  if (!w || !h) return;
  const dpr = Math.min(devicePixelRatio, 1.65, Math.sqrt(2180000 / (w * h)));
  function rect(el: Element): R {
    const r = el.getBoundingClientRect();
    return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height };
  }
  const all = (s: string) =>
    Array.from(root!.querySelectorAll(s)).filter((el) => {
      const r = rect(el);
      return r.w > 1 && r.h > 1 && r.y + r.h > 0 && r.y < h;
    });
  const cards = all(
    '[data-card-surface],.battle-hand-zone .battle-card-face,.battle-deck-pile:has(img),[data-battle-ui-anchor$="-energy-zone"] [data-object-id]'
  );
  const pieces = cards
    .filter((e) => !cards.some((q) => e !== q && q.contains(e)))
    .map((el) => {
      const r = rect(el);
      r.frame = getMemberFrame(el);
      const viewport = el.closest('[data-mobile-tabletop]');
      if (viewport) {
        const bounds = rect(viewport);
        const bottom = Math.min(r.y + r.h, bounds.y + bounds.h);
        r.y = Math.max(r.y, bounds.y);
        r.h = Math.max(0, bottom - r.y);
      }
      const id = el.getAttribute('data-object-id');
      const index = batch.findIndex((a) => a.id === id);
      const stack = !!el.closest('[data-battle-ui-anchor$="-energy-zone"]');
      const hand = !!el.closest('.battle-hand-zone');
      return { r, index, stack, hand };
    })
    .filter((p) => p.r.h > 1);
  // The opponent's LIVE row is folded away on phones. Keep the public score
  // near the status bar instead of lighting up a different player's slot.
  for (const [index, badge] of badges.entries()) {
    const r = pieces.find((piece) => piece.index === index)?.r;
    const status =
      !r && mobile
        ? document
            .querySelector(
              '.battle-mobile-seat-summary [data-player-identity-seat="' + batch[index].seat + '"]'
            )
            ?.getBoundingClientRect()
        : undefined;
    const step = status ? Math.min(86, status.width / batch.length) : 90;
    const offset = (index - (batch.length - 1) / 2) * step;
    const center = status ? status.left + status.width / 2 : b.left + w / 2;
    badge.style.left = (r ? b.left + r.x + r.w * 0.5 : center + offset) + 'px';
    badge.style.top =
      (r ? b.top + r.y + r.h * 0.71 : status ? status.bottom + 4 : b.top + 22) + 'px';
    badge.style.scale = status ? String(Math.min(0.83, step / 90)) : '';
    if (reduced) {
      badge.style.opacity = '1';
      badge.style.transform = 'translate(-50%,-50%)';
    }
  }
  if (reduced) return () => 0;
  const c = fit(dark, b, dpr),
    l = fit(light, b, dpr);
  const protectedUI = all(
    '.battle-zone-label,[data-player-identity-seat],[data-hand-owner-summary],button:not([data-object-id])'
  ).map(rect);
  for (const el of document.querySelectorAll('[data-battle-ui-anchor="phase-controls"]')) {
    const r = rect(el);
    if (r.w && r.h) protectedUI.push(r);
  }
  const live = all('.battle-live-zone').map(rect);
  const mask = plate(w, h, dpr),
    shade = plate(w, h, dpr);
  mask.fillStyle = '#fff';
  mask.fillRect(0, 0, w, h);
  mask.globalCompositeOperation = 'destination-out';
  shade.fillStyle = '#030817dc';
  shade.fillRect(0, 0, w, h);
  shade.globalCompositeOperation = 'destination-out';
  for (const r of protectedUI) {
    round(mask, r, 4);
    mask.fill();
    round(shade, r, 2);
    shade.fillStyle = '#000c';
    shade.fill();
  }
  for (const r of live) {
    round(mask, r, 3);
    mask.fill();
    round(shade, r, 3);
    shade.fillStyle = '#0009';
    shade.fill();
  }
  for (const { r, index, hand } of pieces) {
    round(mask, r, hand ? 1 : 2);
    mask.fill();
    round(shade, r);
    shade.fillStyle = index >= 0 ? '#000e' : '#0008';
    shade.fill();
    if (index >= 0) {
      round(shade, { x: r.x, y: r.y + r.h - 2, w: r.w, h: 12 });
      shade.fillStyle = '#000f';
      shade.fill();
    }
  }
  // Penumbra between the bowl and the opaque tabletop.
  mask.shadowBlur = 19 * dpr;
  mask.shadowColor = '#000';
  for (const { r } of pieces) {
    round(mask, r, 2);
    mask.fill();
  }
  for (const r of protectedUI) {
    round(mask, r, 6);
    mask.fill();
  }
  mask.shadowBlur = 0;
  for (const p of pieces.filter((p) => p.stack)) {
    shade.globalCompositeOperation = 'source-over';
    shade.fillStyle = '#08081766';
    round(shade, p.r);
    shade.fill();
  }
  shade.globalCompositeOperation = 'destination-out';
  const divider = desk?.querySelector(
    '[data-perspective-surface="desktop-opponent"]'
  )?.nextElementSibling;
  const seam = divider ? rect(divider) : null;
  if (seam) {
    round(mask, seam);
    mask.fill();
    round(shade, seam);
    shade.fillStyle = '#0007';
    shade.fill();
  }
  const field = makeField(w, h, mobile, dpr);
  const spill = plate(w, h, dpr);
  spill.globalCompositeOperation = 'lighter';
  for (const side of [0, 1]) {
    const x = w * side,
      y = mobile ? h * 0.41 : h * 0.49;
    pool(spill, x, y, w * 0.425, h * 0.39, '#ff4a03', side ? 0.25 : 0.36);
    pool(spill, x, y, w * 0.195, h * 0.156, '#ff8b24', side ? 0.32 : 0.48);
    pool(spill, x, y, w * 0.43, h * 0.063, '#ff7f17', 0.3, side ? 0.22 : -0.22);
    if (!mobile) {
      pool(spill, w * (side ? 0.83 : 0.17), h * 0.77, w * 0.23, h * 0.28, '#ff4902', 0.23);
      pool(
        spill,
        x,
        h * 0.574,
        w * 0.48,
        h * 0.105,
        '#ff7824',
        side ? 0.12 : 0.2,
        side ? -0.31 : 0.31
      );
      pool(
        spill,
        w * (side ? 0.68 : 0.32),
        h * 0.93,
        w * 0.31,
        h * 0.098,
        '#fd5310',
        0.16,
        side ? 0.25 : -0.25
      );
    }
  }
  // Raking reflections break across the real bevels at the central table joint.
  if (seam) {
    for (const y of [seam.y + 0.5, seam.y + seam.h - 0.5]) {
      pool(spill, w * 0.17, y, w * 0.34, 10, '#ff6502', 0.47);
      pool(spill, w * 0.83, y, w * 0.31, 8, '#ff5a05', 0.39);
      const g = spill.createLinearGradient(0, y, w, y);
      [
        '#ffb64a',
        '#fffad9',
        '#ff852a99',
        '#ff670500',
        '#ff9d3200',
        '#ff9c3777',
        '#fff6a8',
        '#ffad40',
      ].forEach((color, i) => g.addColorStop(i / 7, color));
      spill.fillStyle = g;
      spill.fillRect(0, y - 0.6, w, 1.2);
    }
  }
  spill.globalCompositeOperation = 'destination-out';
  for (const { r } of pieces) {
    round(spill, r);
    spill.fillStyle = '#000';
    spill.fill();
  }
  for (const r of protectedUI) {
    for (let i = 10; i >= 0; i -= 2) {
      round(spill, r, i);
      spill.fillStyle = '#0004';
      spill.fill();
    }
  }
  // Spill is received by the table first. Individual cards interrupt it, casting shadows inwards.
  const tabletop = plate(w, h, dpr),
    shadow = plate(w, h, dpr);
  for (const { r, stack, hand } of pieces) {
    const left = r.x + r.w / 2 < w * 0.53;
    const x = left ? r.x : r.x + r.w;
    if (!stack && !hand) {
      shadow.save();
      shadow.shadowBlur = 12;
      shadow.shadowColor = '#000c';
      shadow.shadowOffsetX = left ? 10 : -10;
      shadow.shadowOffsetY = 6;
      round(shadow, r);
      shadow.fill();
      shadow.restore();
      pool(tabletop, x, r.y + r.h * 0.32, r.w * 1.1, r.h * 0.94, '#fb6003', 0.35);
      pool(tabletop, x, r.y + r.h * 0.42, r.w * 0.19, r.h * 0.73, '#ff9d2d', 0.51);
    }
  }
  shadow.globalCompositeOperation = 'destination-out';
  for (const { r } of pieces) {
    round(shadow, r);
    shadow.fill();
  }
  tabletop.globalCompositeOperation = 'destination-out';
  for (const { r } of pieces) {
    round(tabletop, r);
    tabletop.fillStyle = '#000';
    tabletop.fill();
  }
  function glint(r: R, left: boolean, gain: number, hot: boolean, song: boolean, travel: number) {
    if (gain <= 0) return;
    const x = left ? r.x : r.x + r.w,
      y = r.y;
    l.save();
    l.globalAlpha = gain;
    round(l, r);
    l.clip();
    const g = l.createLinearGradient(x, y, x + (left ? 1 : -1) * r.w * 0.55, y + r.h * 0.26);
    const base = hot ? '#ff8109' : '#88c8ff';
    g.addColorStop(0, hot ? '#fffccf' : '#e2f5ff');
    g.addColorStop(0.09, base + 'bd');
    g.addColorStop(0.37, base + '57');
    g.addColorStop(1, base + '00');
    l.fillStyle = g;
    l.fillRect(r.x, r.y, r.w, r.h);
    const rim = l.createLinearGradient(x, y, x + (left ? 1 : -1) * r.w * 0.91, y + r.h * 0.51);
    rim.addColorStop(0, '#fffbd7');
    rim.addColorStop(0.33, hot ? '#ffd367' : '#b8e2ff');
    rim.addColorStop(0.73, base + '9c');
    rim.addColorStop(1, base + '00');
    l.strokeStyle = rim;
    l.lineWidth = song ? 5 : 3.6;
    round(l, r, -0.5);
    l.stroke();
    if (hot) {
      pool(l, x, y + r.h * 0.38, r.w * 0.15, r.h * 0.74, '#ff7813', 0.82);
      if (song) {
        const xx = r.x + r.w * (travel * 1.8 - 0.48);
        const strip = l.createLinearGradient(xx, y, xx + r.w * 0.58, y + r.h * 0.3);
        for (const [a, col] of [
          [0, '#fff6c300'],
          [0.38, '#ffe4ae45'],
          [0.49, '#fffadba0'],
          [0.55, '#ffebac65'],
          [1, '#ffea9800'],
        ] as const)
          strip.addColorStop(a, col);
        l.fillStyle = strip;
        l.fillRect(r.x, y, r.w, r.h);
      }
    }
    l.restore();
  }
  const reflections = pieces.map(({ r, index, stack, hand }) => {
    const side = (r.x + r.w * 0.5) / w;
    const song = index >= 0;
    const surface = { r, song, left: side < 0.53, strength: stack ? 0.61 : hand ? 0.67 : 1 };
    if (afterglow) {
      return { ...surface, delay: song ? 165 : 40 + side * 85, hold: song ? 430 : 220 };
    }
    return {
      ...surface,
      delay: song ? 1540 + index * 95 : 1290 + side * 165 + Math.min(side, 1 - side) * 210,
      hold: song ? 2230 : 1850,
    };
  });
  const lighting = afterglow ? afterglowLight : fullLight;
  return (t: number) => {
    const { fieldTime, night, audience, ice, edge, warm } = lighting(t);
    c.clearRect(0, 0, w, h);
    l.clearRect(0, 0, w, h);
    c.globalAlpha = 1;
    if (audience > 0) {
      field(c, fieldTime);
      c.globalCompositeOperation = 'destination-in';
      c.globalAlpha = audience;
      c.drawImage(mask.canvas, 0, 0, w, h);
      c.globalCompositeOperation = 'destination-over';
    }
    c.globalAlpha = night;
    c.drawImage(shade.canvas, 0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    if (warm > 0) {
      c.globalAlpha = warm * 0.79;
      c.drawImage(shadow.canvas, 0, 0, w, h);
    }
    l.globalCompositeOperation = 'source-over';
    l.globalAlpha = ice;
    pool(l, 0, h * 0.45, w * 0.43, h * 0.42, '#759bff', 0.26);
    pool(l, w, h * 0.45, w * 0.41, h * 0.36, '#7ac5ff', 0.21);
    l.globalAlpha = edge;
    l.drawImage(spill.canvas, 0, 0, w, h);
    l.globalAlpha = warm;
    l.drawImage(tabletop.canvas, 0, 0, w, h);
    l.globalAlpha = 1;
    for (const { r, song, left, strength, delay, hold } of reflections) {
      if (ice > 0) glint(r, left, ice * 0.55, false, false, 0);
      const gain = afterglow
        ? (song ? 1 : 0.47) * S(delay, delay + 130, t) * (1 - S(hold, hold + 335, t))
        : S(delay, delay + 235, t) * (1 - S(hold, hold + 760, t));
      if (gain <= 0) continue;
      if (song) {
        pool(l, r.x + r.w * 0.4, r.y + r.h * 0.54, r.w * 1.7, r.h * 1.6, '#ff6900', 0.33 * gain);
        pool(l, r.x + r.w * 0.39, r.y, r.w * 0.93, r.h * 0.27, '#ffc362', 0.87 * gain);
        pool(l, r.x, r.y + r.h * 0.3, r.w * 0.26, r.h * 0.68, '#ffbd48', 0.65 * gain);
        l.save();
        l.globalAlpha = gain;
        l.strokeStyle = '#ffcb70';
        l.lineWidth = 1.6;
        round(l, r, 1);
        l.stroke();
        l.restore();
      }
      glint(
        r,
        song || left,
        gain * strength,
        true,
        song,
        S(delay, delay + (afterglow ? 305 : 680), t)
      );
    }
    for (const [i, badge] of badges.entries()) {
      const f = afterglow
        ? S(315, 435, t) * (1 - S(790, afterglowDuration, t))
        : S(2190 + i * 75, 2400 + i * 75, t) * (1 - S(3090, 3420, t));
      badge.style.opacity = String(f);
      badge.style.transform = 'translate(-50%,-50%) scale(' + (0.9 + 0.1 * f) + ')';
    }
    return night * (mobile ? 0.88 : 0.67);
  };
}
