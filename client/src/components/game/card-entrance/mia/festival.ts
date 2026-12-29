import { entranceTimeline as timing } from '@/lib/cardEntranceTimeline';
import { appendCardFrame, getMemberFrame } from '@/lib/cardFrame';
import { cap, smooth, framing, type Pose, type Bounds } from './motion';
type Ctx = CanvasRenderingContext2D;

function pool(ctx: Ctx, x: number, y: number, r: number, v: number, c: string, a: number) {
  if (a < 0.002 || r <= 0 || v <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, v);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [p, s] of [
    [0, 'ff'],
    [0.145, 'db'],
    [0.36, '75'],
    [0.62, '24'],
    [1, '00'],
  ] as const)
    g.addColorStop(p, c + s);
  ctx.globalAlpha = cap(a);
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function createFestival(
  canvas: HTMLCanvasElement,
  board: HTMLElement,
  bounds: Bounds,
  slot: HTMLElement | null
) {
  const { w, h, narrow } = framing(bounds);
  const dpi = Math.min(1.35, window.devicePixelRatio, Math.sqrt(1150000 / (w * h)));
  const plane = (node = document.createElement('canvas')) => {
    node.width = Math.round(w * dpi);
    node.height = Math.round(h * dpi);
    const ctx = node.getContext('2d')!;
    ctx.scale(dpi, dpi);
    return ctx;
  };
  const ctx = plane(canvas);
  const mist = plane(),
    table = plane();
  const unit = Math.min(w * (narrow ? 1.2 : 0.85), h);
  let seed = 2345;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const left = {
    x: w * 0.5 - Math.min(w * 0.418, h * 0.336),
    y: h * (narrow ? 0.28 : 0.305),
  };
  const right = {
    x: w * 0.5 + Math.min(w * (narrow ? 0.257 : 0.396), h * 0.367),
    y: h * (narrow ? 0.206 : 0.38),
  };
  pool(mist, w * 0.5, h * 0.45, unit * 0.64, h * 0.78, '#224678', 0.7);
  pool(mist, w * 0.53, h * 0.61, unit * 0.61, h * 0.42, '#027e91', 0.53);
  pool(mist, left.x, left.y, unit * 0.46, unit * 0.38, '#8a347d', 0.37);
  pool(mist, w * 0.52, h * 0.77, unit * 0.63, h * 0.15, '#08556d', 0.56);
  // Defocused festival lights on the far bank, reflected in the falling sparks.
  const bokeh = Array.from({ length: narrow ? 68 : 132 }, () => {
    const side = random() > 0.48 ? 1 : -1;
    const depth = random();
    return {
      x: w * 0.5 + side * unit * (0.185 + random() * 0.61),
      y: h * (0.484 + random() * 0.146) + side * unit * 0.028,
      size: unit * (0.0019 + depth ** 4 * 0.014),
      phase: random() * Math.PI * 2,
      tone: ['#ffe297', '#fff9eb', '#64fadc', '#ff8eab', '#53c9ff'][Math.floor(random() * 5)],
      brightness: 0.125 + random() * 0.39,
    };
  });
  for (const p of bokeh) {
    pool(mist, p.x, p.y, p.size * 4, p.size * 3.7, p.tone, p.brightness * 0.52);
    pool(mist, p.x, p.y + unit * 0.045, p.size * 0.83, p.size * 5, p.tone, p.brightness * 0.27);
  }
  // Geometry from the current, rendered table only. Never sample a hand or a face.
  const surface = board.querySelector(
    '[data-battle-tabletop],[data-perspective-surface=mobile-self]'
  );
  for (const el of surface?.querySelectorAll<HTMLElement>(
    '[data-card-surface],.battle-hand-zone .battle-card-face,.battle-deck-pile:has(img)'
  ) ?? []) {
    if (
      (slot && (slot.contains(el) || el.contains(slot))) ||
      getComputedStyle(el).visibility !== 'visible'
    )
      continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const x = r.left - bounds.left,
      y = r.top - bounds.top;
    const cx = x + r.width / 2;
    const vertical = y + r.height / 2 > h * 0.44;
    const source = cx < w * 0.51 ? left : right;
    const start = source.x > cx ? x + r.width : x;
    const ey = vertical ? y : y + r.height;
    const color = source === left ? '#ffc5ec' : '#92fff3';
    const fade = table.createLinearGradient(
      start,
      ey,
      cx,
      ey + (vertical ? 1 : -1) * r.height * 0.67
    );
    fade.addColorStop(0, color + 'e2');
    fade.addColorStop(0.32, color + '3e');
    fade.addColorStop(1, color + '00');
    table.save();
    table.beginPath();
    appendCardFrame(
      table,
      x,
      y,
      r.width,
      r.height,
      Math.min(7, r.width * 0.09),
      getMemberFrame(el, r)
    );
    table.clip();
    table.fillStyle = fade;
    table.globalAlpha = 0.43;
    table.fill();
    table.lineWidth = 3;
    table.globalAlpha = 0.95;
    table.strokeStyle = fade;
    table.stroke();
    table.restore();
  }

  function burst(
    center: { x: number; y: number },
    delay: number,
    radius: number,
    strands: number,
    colors: string[]
  ) {
    // Three-dimensional shell, ballistic fall and exponential drag. Same shell
    // rhythm for the whole fan, small differences in depth and burn lifetime.
    const sparks = Array.from({ length: strands }, (_, i) => {
      const az = i * 2.399963 + random() * 0.061;
      const layer = i % 7 === 0 ? 0.55 : i % 4 === 0 ? 0.78 : 1;
      const depth = random() * 1.77 - 0.89;
      const len = Math.sqrt(1 - depth * depth) * layer * radius * (0.93 + random() * 0.13);
      return {
        dx: Math.cos(az) * len,
        dy: Math.sin(az) * len * 0.966,
        z: depth,
        life: 0.8 + random() * 0.54,
        width: Math.max(0.5, unit * 0.0013) * (0.63 + random() * 0.78),
        color: colors[Math.floor(random() * colors.length)],
        phase: random() * 6.28,
      };
    });
    return (t: number) => {
      const s = (t - delay) / 1000;
      if (s < 0 || s > 1.38) return;
      const { x, y } = center;
      const flash = smooth(0.0, 0.086, s) * (1 - smooth(0.08, 0.44, s));
      pool(
        ctx,
        x,
        y,
        radius * 1.44,
        radius * 1.34,
        colors[0],
        0.34 * flash + 0.1 * (1 - smooth(0.1, 1, s))
      );
      pool(ctx, x, y, radius * 0.34, radius * 0.34, '#ffe2cf', 0.57 * flash);
      pool(ctx, x, y, radius * 0.042, radius * 0.042, '#fff5d8', 0.98 * flash);
      const distance = (s: number) => 1 - Math.exp(-Math.max(0, s) * 4.28);
      const gravity = (s: number) => radius * 0.285 * s * s;
      const now = distance(s);
      const tail = Math.min(s, 0.08 + s * 0.36);
      const earlier = distance(s - tail);
      const middle = distance(s - tail * 0.44);
      const midY = gravity(s - tail * 0.44),
        farY = gravity(s - tail),
        dy = gravity(s);
      for (const p of sparks) {
        const life = s / p.life;
        const energy =
          smooth(0, 0.09, life) *
          (1 - smooth(0.36, 1, life)) *
          (0.82 + 0.18 * Math.cos(p.phase + 10 * s));
        if (energy < 0.01) continue;
        const sx = x + p.dx * now,
          sy = y + p.dy * now + dy;
        const mx = x + p.dx * middle,
          my = y + p.dy * middle + midY;
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = 0.29 * energy;
        ctx.lineWidth = p.width * 0.79;
        ctx.beginPath();
        ctx.moveTo(x + p.dx * earlier, y + p.dy * earlier + farY);
        ctx.lineTo(mx, my);
        ctx.stroke();
        ctx.globalAlpha = 0.71 * energy;
        ctx.lineWidth = p.width * 1.05;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.globalAlpha = 0.35 * energy;
        ctx.lineWidth = p.width * 3.6;
        ctx.stroke();
        ctx.globalAlpha = energy * 0.97;
        ctx.fillStyle = life > 0.48 ? '#ffe1a1' : '#fff9ed';
        ctx.beginPath();
        ctx.arc(sx, sy, p.width * (0.88 + 0.52 * energy), 0, 6.29);
        ctx.fill();
        if (p.z > 0.2 && p.width > 1)
          pool(ctx, sx, sy, 7 * p.width, 6 * p.width, p.color, 0.34 * energy);
      }
    };
  }
  const plume = burst(left, 95, unit * (narrow ? 0.244 : 0.283), narrow ? 96 : 146, [
    '#ff719c',
    '#ffa6cf',
    '#ffd4b4',
    '#be92fa',
  ]);
  const blue = burst(right, 475, unit * (narrow ? 0.159 : 0.186), narrow ? 72 : 106, [
    '#45e5d8',
    '#9ff6ff',
    '#80bfff',
    '#ffbfa6',
  ]);
  const gold = burst(
    { x: left.x + unit * 0.126, y: left.y + unit * 0.225 },
    790,
    unit * 0.081,
    54,
    ['#ffcf7e', '#ff9d85']
  );
  const motes = Array.from({ length: 31 }, () => ({
    x: w * 0.5 + (random() - 0.5) * unit * 1.37,
    y: h * (0.16 + 0.62 * random()),
    r: random() ** 3 * unit * 0.006 + 0.6,
    p: random() * 6.28,
    rate: random() * 0.68 + 0.32,
  }));
  return function light(t: number, p: Pose) {
    ctx.clearRect(0, 0, w, h);
    const strength = smooth(0, 265, t) * (1 - smooth(1270, 1930, t));
    if (strength > 0.001) {
      ctx.save();
      ctx.globalAlpha = strength;
      ctx.drawImage(mist.canvas, 0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const b of bokeh) {
        ctx.fillStyle = b.tone;
        ctx.globalAlpha = strength * b.brightness * (0.68 + 0.29 * Math.sin(t * 0.003 + b.phase));
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size, 0, 6.29);
        ctx.fill();
      }
      plume(t);
      blue(t);
      gold(t);
      for (const f of motes) {
        const x = f.x + Math.cos(t * 0.0019 + f.p) * 10,
          y = f.y - t * f.rate * 0.041;
        const alpha = strength * (0.5 + 0.48 * Math.cos(t * 0.004 + f.p)) * 0.55;
        pool(ctx, x, y, f.r * 2.05, f.r * 2.05, '#ffd7aa', alpha);
      }
      ctx.restore();
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha =
      0.75 * smooth(10, 288, t) * (1 - smooth(1660, 2240, t)) * (1 - 0.57 * strength);
    ctx.drawImage(table.canvas, 0, 0, w, h);
    const cx = p.x - bounds.left,
      cy = p.y - bounds.top;
    const light =
      smooth(1160, 1400, t) *
      (1 - smooth(timing.landingAt + 70, timing.landingAt + timing.flight, t));
    const half = p.height * 0.5,
      edge = Math.sin((p.yaw * Math.PI) / 180);
    pool(ctx, cx, cy, half * 1.68, half * 1.54, '#43dcc8', light * 0.29);
    pool(
      ctx,
      cx - half * 0.3,
      cy - half * 0.14,
      half * 1.33,
      half * 0.78,
      '#cf8bd9',
      light * (0.17 + 0.19 * Math.abs(edge))
    );
    pool(
      ctx,
      cx - half * 0.07,
      cy,
      half * 0.97,
      half * 1.2,
      '#ffedca',
      light * (0.16 + 0.24 * Math.abs(edge))
    );
    ctx.restore();
  };
}
