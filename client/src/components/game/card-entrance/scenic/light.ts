import { random, plate, linear, disc, pool, type Ctx } from './paint';
import { cap, smooth, type Pose, type Layout, type Phase } from './motion';
import { scenery } from './scenery';
import { appendCardFrame, getMemberFrame } from '@/lib/cardFrame';

export function tableLight(v: Layout, board: HTMLElement, objectId: string) {
  const { w, h, top, left, id } = v;
  const table = plate(v, Math.min(1.28, Math.sqrt(1230000 / (w * h))));
  const sx = w * (id === 'kosuzu' ? 0.699 : id === 'rin-hanayo' ? 0.652 : 0.485);
  const sy = h * 0.16;
  const source = board.querySelector(
    '[data-battle-tabletop],[data-perspective-surface=mobile-self]'
  );
  const known = new Set<string>();
  const col = id === 'kosuzu' ? '#ffefac' : id === 'rin-hanayo' ? '#ffe3cd' : '#ffc370';
  const cool = id === 'kosuzu' ? '#64aaa4' : id === 'rin-hanayo' ? '#9cdbfd' : '#d58e86';
  // Only rendered shapes. No card textures, hands, or logical zones are read.
  const surfaces =
    source?.querySelectorAll<HTMLElement>('[data-card-surface],.battle-deck-pile:has(img)') ?? [];
  for (const el of surfaces) {
    if (
      el.closest('[data-object-id]')?.getAttribute('data-object-id') === objectId ||
      getComputedStyle(el).visibility !== 'visible'
    )
      continue;
    const b = el.getBoundingClientRect();
    if (!b.width || !b.height) continue;
    const x = b.left - left,
      y = b.top - top,
      a = b.width,
      d = b.height;
    const mark = [x, y, a, d].map(Math.round).join('/');
    if (known.has(mark)) continue;
    known.add(mark);
    const cx = x + a / 2,
      cy = y + d / 2;
    const hx = sx < cx ? x : x + a,
      hy = sy < cy ? y : y + d;
    const cut = linear(table, [hx, hy], [cx, cy], col + 'ce', [0.24, col + '57'], cool + '00');
    table.save();
    table.beginPath();
    appendCardFrame(table, x, y, a, d, Math.min(6, 0.078 * a), getMemberFrame(el, b));
    table.clip();
    table.globalAlpha = 0.39;
    table.fillStyle = cut;
    table.fill();
    table.globalAlpha = 0.82;
    table.lineWidth = 3;
    table.strokeStyle = cut;
    table.stroke();
    table.restore();
  }
  return table.canvas;
}

function petal(
  c: Ctx,
  x: number,
  y: number,
  a: number,
  r: number,
  twist: number,
  alpha: number,
  colour: string
) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(r, r * (0.17 + 0.83 * Math.abs(Math.sin(twist))));
  c.beginPath();
  c.moveTo(-1, 0);
  c.bezierCurveTo(-0.41, -0.81, 0.24, -0.79, 0.95, -0.24);
  c.quadraticCurveTo(1.11, -0.116, 0.784, 0.083);
  c.quadraticCurveTo(1.25, 0.25, 0.789, 0.41);
  c.bezierCurveTo(0.031, 0.659, -0.671, 0.389, -1, 0);
  c.globalAlpha *= alpha;
  c.fillStyle = linear(c, [-0.83, 0.41], [0.55, -0.43], colour, '#ffb4c5', '#fff8eb');
  c.fill();
  c.beginPath();
  c.moveTo(-1, 0);
  c.quadraticCurveTo(0.144, 0.16, 0.817, 0.088);
  c.lineWidth = 0.072;
  c.strokeStyle = '#ffecd996';
  c.stroke();
  c.restore();
}

function sparkle(c: Ctx, x: number, y: number, r: number, alpha: number, angle: number) {
  if (alpha < 0.012) return;
  pool(c, x, y, r * 2.66, r * 2.66, '#ffec96', alpha * 0.44, 0, true);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.globalAlpha *= alpha;
  for (let k = 0; k < 2; k++) {
    c.rotate(Math.PI * 0.5);
    c.beginPath();
    c.moveTo(-r, 0);
    c.quadraticCurveTo(0, -r * 0.101, r, 0);
    c.quadraticCurveTo(0, r * 0.12, -r, 0);
    c.fillStyle = '#fff9e0';
    c.fill();
  }
  c.restore();
  pool(c, x, y, r * 0.21, r * 0.21, '#ffffff', alpha);
}

// Expose a smaller part of the same room on the card as the wide portrait
// folds in. Draw once at setup, with no second copy of the portrait on the card.
function printScenery(
  v: Layout,
  paper: HTMLCanvasElement,
  world: HTMLCanvasElement,
  sun: HTMLCanvasElement
) {
  const width = (paper.width = 422),
    height = (paper.height = 590);
  const c = paper.getContext('2d');
  if (!c) return;
  const [reg, dx, dy] = v.view.register;
  const scale = Math.max(width / v.w, height / v.h, (height * reg) / v.height) * 1.045;
  const w = v.w * scale,
    h = v.h * scale;
  const x = Math.max(width - w, Math.min(0, width * 0.5 + height * dx - w * 0.5));
  const y = Math.max(height - h, Math.min(0, height * (0.5 + dy) - (v.topCenter - v.top) * scale));
  c.drawImage(world, x, y, w, h);
  c.globalAlpha = 0.69;
  c.drawImage(sun, x, y, w, h);
}

export function lighting(
  v: Layout,
  board: HTMLElement,
  objectId: string,
  back: HTMLCanvasElement,
  front: HTMLCanvasElement,
  paper: HTMLCanvasElement
) {
  const { id, w, h, top, left, height: s, width: span } = v;
  const r = random(436);
  const { world, sun, fore } = scenery(v);
  printScenery(v, paper, world, sun);
  const table = tableLight(v, board, objectId);
  const dpi = Math.min(1.3, window.devicePixelRatio, Math.sqrt(1380000 / (w * h)));
  const under = plate(v, dpi, back),
    over = plate(v, dpi, front);
  const particles = Array.from({ length: v.narrow ? 49 : 93 }, (_, i) => {
    const x = r(),
      y = 0.08 + r() * 0.8,
      z = r();
    return {
      x,
      y,
      z,
      t: r() * Math.PI * 2,
      colour: r() > 0.32 ? '#ffefb5' : '#fffbeb',
      d: i % 11 === 0,
    };
  });
  const petals = Array.from({ length: 15 }, (_, i) => {
    const sign = i % 2 === 0 ? 1 : -1;
    return { x: sign * (0.298 + r() * 0.423), y: r() * 0.873 - 0.57, z: r(), t: r() * 7 };
  });
  const gems =
    id === 'royal-trio'
      ? [
          [0.261, 0.129, 0.44, 0.047],
          [0.458, 0.121, 0.754, 0.057],
          [0.694, 0.152, 1.031, 0.052],
          [0.485, 0.473, 1.31, 0.037],
        ]
      : [
          [0.652, 0.153, 0.489, 0.055],
          [0.245, 0.588, 1.121, 0.033],
        ];
  return (ms: number, f: Phase, pose: Pose) => {
    const t = ms * 0.001;
    const opening = 1 - (1 - cap(ms / 756)) ** 3;
    const depth = smooth(0, 227, ms) * (1 - smooth(1288, 1922, ms));
    under.clearRect(0, 0, w, h);
    over.clearRect(0, 0, w, h);
    if (depth > 0.001) {
      under.save();
      const zoom = (1 - opening) * 0.038;
      under.globalAlpha = depth;
      under.drawImage(world, -w * zoom * 0.5, -h * zoom * 0.44, w * (1 + zoom), h * (1 + zoom));
      const drift = (opening - 0.5) * s * 0.014;
      under.globalAlpha = depth * (0.4 + 0.48 * f.light);
      under.drawImage(sun, drift - w * 0.014, -h * 0.012, w * 1.028, h * 1.024);
      under.restore();
    }
    under.save();
    under.globalCompositeOperation = 'lighter';
    under.globalAlpha = 0.94 * f.focus * (1 - 0.916 * depth);
    under.drawImage(table, 0, 0, w, h);
    under.restore();
    if (depth > 0.001) {
      const bright = f.light * (1 - smooth(1240, 1550, ms));
      over.save();
      over.globalAlpha = 0.74 * bright;
      const dx = s * 0.036 * (1 - opening) - s * 0.009 * t;
      over.drawImage(fore, dx - w * 0.032, -h * 0.037, w * 1.064, h * 1.067);
      over.restore();
      for (const a of particles) {
        const x =
          a.x * w + (a.z * 0.033 + 0.016) * s * (Math.sin(a.t + t * 1.56) * 0.56 + 0.21 * t);
        const y = a.y * h - (a.z * 0.072 + 0.031) * s * t;
        const rad = Math.max(0.43, s * (a.d ? 0.013 : 0.00335) * (0.18 + a.z ** 2));
        const strength = (0.36 + 0.33 * Math.sin(a.t + t * 3.47)) * bright;
        const c = a.z > 0.955 ? over : under;
        pool(c, x, y, rad * 2.4, rad * 2.4, a.colour, strength * 0.43, 0, true);
        disc(c, x, y, rad, a.colour, strength * 0.937, 0.68);
      }
      if (id === 'rin-hanayo')
        for (const a of petals) {
          const x = w * 0.5 + span * (a.x - 0.091 * t + 0.042 * Math.sin(a.t + t * 3.36));
          const y =
            h * 0.48 + s * (a.y + (0.132 + a.z * 0.141) * t + 0.024 * Math.sin(t * 3.3 + a.t));
          const z = a.z * 0.9 + 0.67;
          const c = a.z > 0.55 ? over : under;
          const clear =
            1 -
            (1 - smooth(0.194, 0.338, Math.abs(x - w * 0.5) / span)) *
              (1 - smooth(0.145, 0.309, Math.abs(y - (v.topCenter - top - s * 0.201)) / s));
          petal(
            c,
            x,
            y,
            a.t * 0.61 + Math.sin(a.t + t * 2.7) * 1.18,
            s * 0.0134 * z,
            2.4 * t + a.t,
            bright * (0.46 + 0.42 * a.z) * clear,
            '#ea476a'
          );
        }
      for (const [xx, yy, beat, scale] of gems) {
        const alpha = smooth(beat - 0.15, beat, t) * (1 - smooth(beat, beat + 0.27, t)) * bright;
        const x = w * 0.5 + span * (xx - 0.5) * f.entry;
        const y = v.topCenter - top + s * (yy - 0.5) * f.entry;
        sparkle(over, x, y, s * scale * alpha, alpha * 0.975, 0.059 + t * 0.235);
      }
    }
    const contact = smooth(1260, 1508, ms) * (1 - smooth(1795, 2240, ms));
    if (contact > 0.001) {
      const x = pose.x - left,
        y = pose.y - top;
      pool(under, x, y, pose.h * 0.861, pose.h * 0.886, v.view.tint, 0.68 * contact, 0, true);
      pool(
        under,
        x + pose.h * 0.181,
        y - pose.h * 0.217,
        pose.h * 0.49,
        pose.h * 0.392,
        v.view.glint,
        0.445 * contact,
        0,
        true
      );
    }
  };
}
