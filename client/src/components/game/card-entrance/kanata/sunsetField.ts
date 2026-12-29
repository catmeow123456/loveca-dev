import { entranceTimeline as timing } from '@/lib/cardEntranceTimeline';
import { appendCardFrame, getMemberFrame } from '@/lib/cardFrame';
import { onEffectIdle } from '@/lib/effectIdle';
import { smooth } from './kanataTimeline';

type C = CanvasRenderingContext2D;
function tabletop(board: HTMLElement) {
  return (
    board.querySelector('[data-battle-tabletop]') ??
    board.querySelector('[data-perspective-surface="mobile-self"]')
  );
}

/** The first canvas copy can synchronously rasterize every face in the reflection
 * at once, even for decoded <img>s. Prime one visible stage face per idle frame.
 * Never request an image or reuse this scratch canvas as a snapshot of the board. */
export function warmSunsetReflections() {
  let stop = onEffectIdle(() => {
    const board = document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
    const root = board && tabletop(board);
    if (!root) return;
    const faces = Array.from(
      root.querySelectorAll<HTMLImageElement>(
        '[data-battle-ui-anchor*="-stage-"] [data-card-surface] img'
      )
    );
    if (!faces.length) return;
    const tile = document.createElement('canvas');
    tile.width = 24;
    tile.height = 34;
    const ctx = tile.getContext('2d');
    if (!ctx) return;
    const next = () => {
      const img = faces.shift();
      if (!img) return;
      if (
        img.isConnected &&
        img.complete &&
        img.naturalWidth &&
        img.clientWidth &&
        getComputedStyle(img).visibility === 'visible'
      ) {
        try {
          ctx.drawImage(img, 0, 0, tile.width, tile.height);
        } catch {
          // A browser may discard a decoded face. The live scene samples it again.
        }
      }
      if (faces.length) stop = onEffectIdle(next);
    };
    next();
  });
  return () => stop();
}

function context(canvas: HTMLCanvasElement) {
  const result = canvas.getContext('2d');
  if (!result) throw new Error('Canvas unavailable');
  return result;
}

function glow(
  c: C,
  x: number,
  y: number,
  u: number,
  v: number,
  color: string,
  power: number,
  angle = 0
) {
  if (power < 0.001) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(u, v);
  c.globalAlpha *= power;
  const gradient = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [r, a] of [
    [0, 'ff'],
    [0.12, 'db'],
    [0.36, '81'],
    [0.66, '29'],
    [1, '00'],
  ] as const)
    gradient.addColorStop(r, color + a);
  c.fillStyle = gradient;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

export function sunsetField(
  canvas: HTMLCanvasElement,
  b: DOMRect,
  desktop: boolean,
  board: HTMLElement,
  objectId: string
) {
  const { width: w, height: h } = b;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1, Math.sqrt(970000 / (w * h)));
  function start(node = document.createElement('canvas')) {
    node.width = Math.round(w * dpr);
    node.height = Math.round(h * dpr);
    const c = context(node);
    c.scale(dpr, dpr);
    return c;
  }
  const ctx = start(canvas),
    sky = start(),
    pool = start(),
    gild = start();
  let seed = 7786;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sx = w * 0.5 + Math.min(w * 0.3, h * 0.219),
    sy = h * (desktop ? 0.427 : 0.451);
  const width = Math.min(w * 0.55, h * 0.84);
  // Peach caustics on a violet ground. Preserve some readable table detail at the edges.
  sky.globalCompositeOperation = 'source-over';
  glow(sky, w * 0.38, h * 0.32, width, h * 0.7, '#8259b1', 0.4, -0.5);
  glow(sky, sx, sy - h * 0.09, width * 0.95, h * 0.62, '#de8181', 0.5, -0.21);
  glow(sky, sx, sy, width, h * 0.19, '#ff825d', 0.67, -0.03);
  glow(sky, sx, sy, width * 0.32, h * 0.28, '#ffbf85', 0.7);
  glow(sky, sx, sy, width * 0.137, h * 0.089, '#fff2bc', 0.93);
  for (let i = 0; i < 34; i++) {
    const x = sx + (random() - 0.55) * width * 1.75;
    const y = sy - (0.024 + 0.42 * random() ** 2) * h;
    glow(
      sky,
      x,
      y,
      (random() * 0.29 + 0.13) * width,
      h * (0.002 + random() * 0.017),
      '#ffb479',
      0.016 + 0.14 * random(),
      -0.065
    );
  }
  // A feathered slit of low sun fixed in the same position as the specular pool.
  glow(sky, sx, sy, width * 0.73, h * 0.007, '#ffca71', 0.64, -0.011);
  glow(sky, sx, sy, width * 0.27, h * 0.0022, '#ffffce', 0.96, -0.011);
  for (let i = 0; i < 18; i++) {
    const angle = -0.63 + random() * 0.38;
    glow(
      sky,
      sx - h * 0.22,
      sy + -h * 0.22 * Math.tan(angle),
      h * 0.85,
      h * (0.006 + 0.039 * random()),
      '#ffd096',
      random() * 0.09,
      angle
    );
  }
  const ribbons = Array.from({ length: desktop ? 500 : 250 }, () => {
    const z = random() ** 1.55;
    const dx = (random() + random() + random() - 1.5) * (0.18 + z * 0.34);
    const x = sx + dx * width,
      y = sy + h * (0.008 + z * 0.337);
    return { x, y, z, dx, phase: random() * 6.28, stretch: random(), a: random() ** 2 };
  });
  const gleams = Array.from({ length: desktop ? 58 : 30 }, () => {
    const far = random();
    const side = random() < 0.5 ? -1 : 1;
    return {
      x: w * 0.5 + side * (0.13 + 0.54 * random()) * width,
      y: h * (0.06 + 0.79 * random()),
      r: 1.1 + (1 - far) ** 6 * h * 0.026,
      phase: random() * 6.28,
      far,
    };
  });
  const root = tabletop(board);
  // Keep the stationary tabletop out of the live blur pass. Use a small, soft
  // reflection plate baked once from only the visible public stage faces.
  const reflection = document.createElement('canvas');
  const down = 1 / 7;
  reflection.width = Math.ceil(w * down);
  reflection.height = Math.ceil(h * down);
  const rough = context(reflection);
  rough.scale(down, down);
  const targetCard = root?.querySelector(
    `[data-battle-ui-anchor*="-stage-"] [data-object-id="${CSS.escape(objectId)}"]`
  );
  const cards = Array.from(
    root?.querySelectorAll<HTMLElement>(
      '[data-card-surface],.battle-hand-zone .battle-card-face,.battle-deck-pile:has(img),[data-battle-ui-anchor$="-energy-zone"] [data-object-id]'
    ) ?? []
  );
  for (const el of cards) {
    if (targetCard && (targetCard.contains(el) || el.contains(targetCard))) continue;
    const r = el.getBoundingClientRect();
    const x = r.left - b.left,
      y = r.top - b.top;
    if (!r.width || !r.height || y + r.height < 0 || y > h) continue;
    const frame = getMemberFrame(el, r);
    const radius = Math.min(7, r.width * 0.08);
    const near = x + r.width * 0.5 < sx ? x + r.width : x;
    if (
      el.closest('[data-battle-ui-anchor*="-stage-"]') &&
      getComputedStyle(el).visibility === 'visible'
    ) {
      const img = el.querySelector('img');
      if (img?.naturalWidth) {
        rough.save();
        if (frame) {
          rough.beginPath();
          appendCardFrame(rough, x, y, r.width, r.height, radius, frame);
          rough.clip();
        }
        rough.translate(x + r.width * 0.5, y + r.height * 0.5);
        const sideways = r.width > r.height;
        const rw = sideways ? r.height : r.width,
          rh = sideways ? r.width : r.height;
        if (sideways) rough.rotate(Math.PI / 2);
        rough.drawImage(img, -rw * 0.5, -rh * 0.5, rw, rh);
        rough.restore();
      }
    }
    const gain = 0.13 + 0.43 * Math.max(0, 1 - Math.hypot((near - sx) / w, (y - sy) / h) * 1.48);
    gild.save();
    gild.beginPath();
    appendCardFrame(gild, x, y, r.width, r.height, radius, frame);
    gild.clip();
    const shade = gild.createLinearGradient(
      near,
      y,
      near + (near === x ? 1 : -1) * r.width * 0.8,
      y + r.height * 0.33
    );
    shade.addColorStop(0, '#ffe4a8');
    shade.addColorStop(0.3, '#ffac6050');
    shade.addColorStop(1, '#ff967000');
    gild.globalAlpha = gain;
    gild.fillStyle = shade;
    gild.fill();
    gild.strokeStyle = shade;
    gild.lineWidth = 3.4;
    gild.stroke();
    gild.restore();
  }
  pool.globalCompositeOperation = 'lighter';
  glow(pool, sx, sy + h * 0.122, width * 0.49, h * 0.3, '#ff844b', 0.24, -0.1);
  glow(pool, sx, sy + h * 0.158, width * 0.23, h * 0.31, '#ffb879', 0.27, 0.06);
  const soft = document.createElement('canvas');
  soft.width = reflection.width;
  soft.height = reflection.height;
  const frost = context(soft);
  frost.filter = 'blur(.85px)';
  frost.drawImage(reflection, 0, 0);
  const origin = { x: w * 0.5, y: h * 0.42 };
  return (
    t: number,
    focus: number,
    fx: number,
    fy: number,
    end?: { x: number; y: number; width: number }
  ) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.globalAlpha = 0.28 * focus;
    ctx.drawImage(soft, 0, 0, w, h);
    ctx.restore();
    const rise = smooth(15, 355, t);
    const skyWeight = rise * (1 - smooth(1290, 1840, t));
    const shift = (1 - rise) * 0.09 + 0.023 * smooth(335, 1400, t);
    if (skyWeight > 0) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1 + shift, 1 + shift);
      ctx.translate(-sx, -sy);
      ctx.globalAlpha = skyWeight;
      ctx.drawImage(sky.canvas, 0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(pool.canvas, 0, 0, w, h);
      const pulse = 1 + 0.08 * Math.cos(t * 0.006);
      glow(ctx, fx + width * 0.11, fy + h * 0.04, width * 0.31, h * 0.29, '#ffb476', 0.29 * pulse);
      glow(ctx, sx, sy + h * 0.01, width * 0.39, h * 0.023, '#ffcd7f', 0.22 * pulse);
      for (const p of ribbons) {
        const beat = 0.5 + 0.5 * Math.sin(p.phase + t * 0.0046 + p.dx * 9);
        const k = (1 - p.z * 0.89) * Math.exp(-Math.abs(p.dx) * 6);
        const size = (1.5 + p.stretch * width * 0.08) * (1 + p.z * 0.5);
        const x = p.x + Math.sin(t * 0.0016 + p.phase) * 5 * p.z,
          y = p.y + 2 * p.z * Math.cos(t * 0.0024 + p.x * 0.055);
        const u = (0.16 + 0.84 * beat) * k;
        if (u < 0.035) continue;
        ctx.globalAlpha = skyWeight * 0.82 * u * (0.11 + p.a * 0.89);
        ctx.fillStyle = p.a < 0.3 ? '#ffa46c' : '#fff5c5';
        ctx.beginPath();
        ctx.ellipse(
          x,
          y,
          Math.max(0.6, size * (beat * 0.48 + 0.52)),
          (0.45 + p.z * 2) * (0.35 + p.a),
          -0.03,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of gleams) {
        const opacity = 0.5 + 0.5 * Math.cos(p.phase + t * 0.004);
        const x = p.x - t * 0.022 * (1.1 - p.far * 0.8),
          y = p.y - Math.sin(p.phase + t * 0.0021) * 10;
        ctx.globalAlpha = skyWeight * opacity * (p.r < 3 ? 0.93 : 0.26);
        glow(ctx, x, y, p.r * 1.6, p.r * 1.6, '#ffd795', 0.89);
        if (p.r < 3) {
          ctx.fillStyle = '#ffe1b0';
          ctx.beginPath();
          ctx.arc(x, y, p.r * 0.53, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gather =
      smooth(1300, 1600, t) *
      (1 - smooth(timing.landingAt, timing.landingAt + timing.flight - 5, t));
    if (gather > 0 && end) {
      const fly = smooth(timing.landingAt, timing.landingAt + timing.travel, t);
      const x = origin.x + (end.x - b.left - origin.x) * fly;
      const y = origin.y + (end.y - b.top - origin.y) * fly;
      const footprint = end.width;
      glow(ctx, x, y, footprint * 2.25, footprint * 2.12, '#fe9555', gather * 0.51);
      glow(ctx, x, y, footprint * 1.43, footprint * 1.73, '#ffe7bb', gather * 0.63);
      glow(ctx, x, y, Math.min(w * 0.42, footprint * 3), 15, '#ffc878', gather * 0.66, -0.1);
    }
    ctx.globalAlpha = 0.9 * focus * (1 - 0.68 * skyWeight);
    ctx.drawImage(gild.canvas, 0, 0, w, h);
    ctx.restore();
  };
}
