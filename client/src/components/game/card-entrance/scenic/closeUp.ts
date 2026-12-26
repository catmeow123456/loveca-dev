import { smooth, mix, type Layout, type Pose, type Phase } from './motion';
import { tableLight } from './light';
import { blur, caustic, disc, linear, plate, pool, random, ray, sprig, type Ctx } from './paint';

const W = 646,
  H = 902;
function surface(canvas: HTMLCanvasElement) {
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  if (!c) throw Error('No portrait backing');
  return c;
}

function mat(c: Ctx) {
  const r = random(73512);
  c.fillStyle = linear(c, [0, 0], [W * 0.7, H * 0.48], '#bdd6a2', '#fffdea', '#ebeccd', '#82a28c');
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 92; i++) {
    const x = W * r(),
      y = r() * 0.42 * H,
      s = H * (0.015 + r() * 0.089);
    pool(c, x, y, s * 1.7, s, i % 4 ? '#a9c589' : '#fffaaf', 0.06 + r() * 0.22, -0.28);
  }
  pool(c, W * 0.76, 0, W * 0.81, H * 0.34, '#fffbe0', 0.91);
  c.save();
  c.translate(W * 0.4, H * 0.442);
  c.rotate(0.114);
  c.beginPath();
  c.rect(-W, -H * 0.17, 2 * W, H);
  c.clip();
  c.fillStyle = linear(
    c,
    [0, -H * 0.158],
    [0, H * 0.477],
    '#968d48',
    '#baad64',
    '#9ea357',
    '#708051',
    '#29474a'
  );
  c.fillRect(-W, -H * 0.17, 2 * W, H);
  // Rows of rushes and staggered stitches recede under the forearm.
  for (let j = -30; j < 86; j++) {
    const y = j * 9.7;
    c.fillStyle = linear(
      c,
      [0, y],
      [0, y + 10],
      '#19392bc1',
      '#293d2d41',
      '#fff2b655',
      '#fcf2d62c',
      '#84764856'
    );
    c.fillRect(-W, y, W * 2, 10);
    for (let i = -23; i < 33; i++) {
      const x = (i + (j % 2) * 0.5) * 23;
      c.fillStyle = r() > 0.6 ? '#102d2330' : '#fff5c21b';
      c.fillRect(x, y + 1, 23 * r(), 1 + r() * 5);
      c.fillStyle = '#263b263f';
      c.fillRect(x, y, 1.1, 6);
    }
  }
  c.restore();
  pool(c, W * 0.5, H * 0.473, W * 0.83, H * 0.21, '#121e16', 0.95, 0.094);
  pool(c, W * 0.52, H * 0.492, W * 0.674, H * 0.105, '#0c1510', 0.94, 0.099);
  pool(c, W * 0.2, H * 0.598, W * 0.446, H * 0.09, '#f5e475', 0.43, -0.14);
  // The lower edge of the mat catches a cool reflection from the glass.
  c.fillStyle = linear(
    c,
    [W * 0.41, H * 0.558],
    [W * 0.324, H * 0.965],
    '#06464b00',
    [0.28, '#0b493b73'],
    [0.52, '#084139da'],
    [0.82, '#063e44fd'],
    '#062f3c'
  );
  c.fillRect(0, H * 0.476, W, H);
  for (let i = 0; i < 25; i++) {
    const y = H * (0.825 + r() * 0.237),
      x = W * r();
    pool(c, x, y, 8 + r() * 84, 6 + r() * 43, '#0fc8ab', r() * 0.24, 0.22);
  }
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.moveTo(-15, H * (0.862 + i * 0.019));
    c.bezierCurveTo(
      W * 0.28,
      H * 1.108,
      W * 0.57,
      H * (0.787 + i * 0.025),
      W + 20,
      H * (0.914 + i * 0.02)
    );
    c.lineWidth = i === 0 ? 2 : 0.89;
    c.strokeStyle = linear(c, [0, H], [W, H], '#dcffa569', '#9af2ba39', '#fff7980a', '#fdf5af62');
    c.stroke();
  }
  pool(c, W * 0.79, H * 0.957, W * 0.37, H * 0.127, '#70c9a6', 0.41, -0.27);
  pool(c, W * 0.23, H * 0.976, W * 0.42, H * 0.12, '#079896', 0.34, 0.532);
  for (let i = 0; i < 22; i++)
    disc(
      c,
      r() * W,
      H * (0.812 + r() * 0.213),
      H * (0.002 + r() ** 6 * 0.049),
      '#bcffde',
      0.19 * r()
    );
}

function panes(v: Layout) {
  const { w, h, frameHeight: s } = v;
  const c = plate(v, 0.61);
  const x = w * 0.5,
    y = v.topCenter - v.top;
  // Project an oblique window on the tabletop, broken up by a maple canopy.
  c.save();
  c.translate(x + s * 0.075, y - s * 0.2);
  c.transform(1, -0.128, -0.627, 0.804, 0, 0);
  const step = s * 0.324;
  for (let row = -3; row < 4; row++)
    for (let col = -5; col < 6; col++) {
      const x = col * step,
        y = row * step * 1.26;
      c.fillStyle = linear(c, [x, y], [x, y + step * 1.26], '#fff4abef', '#fff8b5a3', '#bde78e83');
      c.fillRect(x + 8, y + 8, step - 16, step * 1.26 - 16);
    }
  c.restore();
  c.globalCompositeOperation = 'destination-in';
  const g = c.createRadialGradient(x + s * 0.213, y, 0, x + s * 0.213, y, s * 1.16);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.4, '#fffd');
  g.addColorStop(0.86, '#ffffff5d');
  g.addColorStop(1, '#fff0');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'destination-out';
  const r = random(55741);
  for (let i = 0; i < 23; i++) {
    const side = i % 3 ? -1 : 1;
    sprig(
      c,
      x + side * s * (0.66 + r() * 0.47),
      y + s * (r() * 1.22 - 0.58),
      s * (0.41 + r() * 0.54),
      side > 0 ? Math.PI - r() * 0.96 : r() - 0.26,
      '#153520',
      '#2c4a38',
      0.52 + 0.48 * r()
    );
  }
  return blur(c, s * 0.0058);
}

export function closeUpLighting(
  v: Layout,
  board: HTMLElement,
  objectId: string,
  back: HTMLCanvasElement,
  front: HTMLCanvasElement,
  paper: HTMLCanvasElement
) {
  const { w, h, top, left, frameHeight: base } = v;
  const table = tableLight(v, board, objectId);
  const source = panes(v);
  const under = plate(v, Math.min(1.28, Math.sqrt(1320000 / (w * h))), back);
  const over = surface(front);
  mat(surface(paper));
  const r = random(827);
  const sparks = Array.from({ length: 56 }, () => ({ x: r(), y: r(), q: r(), t: r() * 8 }));
  return (ms: number, f: Phase, p: Pose, folded = false) => {
    const t = ms * 0.001,
      x = p.x - left,
      y = p.y - top,
      s = p.h;
    const warmth = smooth(64, 486, ms) * (1 - smooth(1311, 2190, ms));
    const lift = smooth(0, 320, ms) * (1 - smooth(1606, 2130, ms));
    under.clearRect(0, 0, w, h);
    if (f.focus > 0.001) {
      under.save();
      under.globalAlpha = warmth * 0.418;
      under.globalCompositeOperation = 'screen';
      const dx = base * (0.034 * (1 - f.entry) - 0.011 * t);
      under.drawImage(source, dx - w * 0.02, -h * 0.023, w * 1.04, h * 1.046);
      under.globalAlpha = warmth * 0.806;
      under.drawImage(table, 0, 0, w, h);
      under.restore();
      pool(
        under,
        w * 0.5 + base * 0.41,
        h * 0.163,
        base * 0.57,
        base * 0.51,
        '#fff4b6',
        0.349 * warmth,
        0,
        true
      );
      pool(
        under,
        w * 0.5 - base * 0.387,
        h * 0.73,
        base * 0.35,
        base * 0.24,
        '#8bd6af',
        0.313 * warmth,
        -0.43,
        true
      );
      pool(under, x - s * 0.123, y + s * 0.117, s * 0.66, s * 0.73, '#031019', 0.93 * lift, -0.09);
      pool(
        under,
        x - s * 0.107,
        y + s * 0.094,
        s * 0.516,
        s * 0.642,
        '#031419',
        0.83 * lift,
        -0.032
      );
      for (const a of sparks) {
        const xx = w * a.x + s * 0.052 * Math.sin(a.t + t * 0.91),
          yy = h * a.y - s * (0.02 + 0.049 * a.q) * t;
        const alpha = warmth * (0.415 + 0.312 * Math.sin(a.t + t * 2.8));
        const size = s * (0.0009 + 0.0021 * a.q ** 3);
        pool(under, xx, yy, size * 4, size * 4, '#fff8b2', alpha * 0.67, 0, true);
        disc(under, xx, yy, size, '#fffcd3', alpha);
      }
    }
    if (ms >= 1670) return;
    over.clearRect(0, 0, W, H);
    const travelled = f.register;
    const day = f.light * (1 - smooth(1220, 1610, ms));
    // Glass marble on the rush mat. Follow the artwork's return into print.
    const mx = W * mix(0.249, 0.342, travelled),
      my = H * mix(0.608, 0.729, travelled);
    pool(over, mx - 48, my + 17, 107, 22, '#dfff79', 0.46 * day, -0.27, true);
    caustic(over, mx, my, H * 0.031);
    const fleck = day * marbleFlash(ms, 889, 333);
    pool(over, mx + 12, my - 19, 48, 46, '#fffaca', 0.94 * fleck, 0.25, true);
    pool(over, mx + 12, my - 19, 66, 2.4, '#fffde6', fleck, -0.18);
    pool(over, mx + 12, my - 19, 2.4, 26, '#fffde6', fleck, -0.18);
    const slide = mix(W * 1.6, W * 0.57, smooth(38, 1078, ms));
    ray(over, slide, -50, -W * 0.782, H * 1.152, 87, 202, '#fff8c7', day * 0.145);
    ray(over, slide + 76, -50, -W * 0.792, H * 1.152, 6, 14, '#fffecc', day * 0.128);
    pool(over, W * 0.826, H * 0.048, W * 0.55, H * 0.277, '#fff7be', 0.34 * day);
    // While the sleeve itself is translucent, only show the window reflected
    // on it. The portrait never shares a pixel with a card on the table.
    const glaze = folded ? smooth(1100, 1200, ms) : 1 - smooth(105, 219, ms);
    if (glaze > 0) {
      over.save();
      over.globalAlpha = glaze;
      over.fillStyle = linear(
        over,
        [W * 0.72, 0],
        [W * 0.29, H],
        '#f3ebb6',
        '#8dae8b',
        '#285652',
        '#092f3a'
      );
      over.fillRect(0, 0, W, H);
      over.globalAlpha = glaze * 0.69;
      over.drawImage(source, 0, 0, W, H);
      over.restore();
    }
  };
}
const marbleFlash = (t: number, peak: number, half: number) =>
  smooth(peak - half, peak, t) * (1 - smooth(peak, peak + half, t));
