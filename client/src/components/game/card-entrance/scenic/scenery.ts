import type { Layout } from './motion';
import { random, plate, linear, disc, pool, ray, blur, type Ctx } from './paint';

// Softly end each scenic plate beyond the depth of field. A portrait may be
// much wider than it is tall, especially in a portrait phone viewport.
function falloff(
  c: Ctx,
  v: Layout,
  y: number,
  scale: number,
  start: number,
  fadeOut: number,
  stop: number
) {
  c.save();
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = linear(
    c,
    [0, y + start * scale],
    [0, y + stop * scale],
    '#ffffff00',
    [0.149, '#ffffffff'],
    [(fadeOut - start) / (stop - start), '#ffffffff'],
    '#ffffff00'
  );
  c.fillRect(0, 0, v.w, v.h);
  c.restore();
}

function flowerArch(v: Layout, world: Ctx, sun: Ctx, fore: Ctx) {
  const { w, h, width: span, topCenter, top, height: s } = v;
  const x = w * 0.5,
    y = topCenter - top;
  const r = random(9934);
  pool(world, x, y - s * 0.17, span * 0.84, s * 1.03, '#5fa9d4', 0.79);
  pool(world, x + s * 0.03, y - s * 0.26, s * 0.63, s * 0.58, '#c4eff4', 0.97);
  pool(world, x - s * 0.165, y + s * 0.08, s * 0.74, s * 0.5, '#ffb9ae', 0.51);
  const side = plate(v, 0.735);
  // Airy summer sky through the centre. A distant garland and two layers of
  // silk catch the light, with the visible folds ending outside the frame.
  const sky = plate(v, 0.48);
  pool(sky, x + s * 0.246, y - s * 0.273, s * 0.76, s * 0.922, '#91d4ec', 0.876);
  for (let i = 0; i < 53; i++) {
    const tx = x + s * (r() - 0.5) * 1.68,
      ty = y - s * 0.56 + r() * 0.7 * s;
    pool(
      sky,
      tx,
      ty,
      s * (0.056 + r() * 0.11),
      s * (0.023 + r() * 0.04),
      '#fffdf7',
      0.516 * r(),
      -0.12
    );
  }
  world.drawImage(blur(sky, s * 0.004), 0, 0, w, h);
  for (let i = 0; i < 236; i++) {
    const u = (i + 0.75 * r()) / 236;
    const theta = u * Math.PI * 1.089 - 0.0445 * Math.PI;
    const off = (r() - 0.5) * s * 0.087;
    const cx = x + Math.cos(theta) * (s * 0.586 + off);
    const cy = y + 0.062 * s - Math.sin(theta) * (s * 0.626 + off);
    const col = ['#bfd984', '#91ceac', '#f3aaa6', '#f5d8da', '#fff1eb', '#fae2c7'][
      Math.floor(r() * 6)
    ];
    pool(
      side,
      cx,
      cy,
      s * (0.018 + 0.048 * r()),
      s * (0.022 + 0.032 * r()),
      col,
      0.539 + 0.46 * r()
    );
  }
  for (let i = 0; i < 3; i++) {
    side.beginPath();
    side.ellipse(
      x,
      y + 0.044 * s,
      s * (0.568 + i * 0.022),
      s * (0.591 + i * 0.022),
      0,
      -Math.PI * 1.13,
      0.1 * Math.PI
    );
    side.strokeStyle = i === 1 ? '#fff3c224' : '#fff3ce61';
    side.lineWidth = s * 0.0034;
    side.stroke();
  }
  // The two edges of a distant, backlit wedding pavilion.
  for (const sign of [-1, 1]) {
    const fx = x + sign * 0.524 * s;
    side.save();
    side.translate(fx, y);
    side.scale(sign, 1);
    side.fillStyle = linear(
      side,
      [-0.137 * s, 0],
      [0.142 * s, 0],
      '#74acc100',
      '#effffd46',
      '#fffcfb7b',
      '#7ed5da00'
    );
    side.fillRect(-0.141 * s, -s, 0.282 * s, 1.74 * s);
    for (let i = 0; i < 7; i++) {
      const z = (i - 3.5) * 0.025;
      side.beginPath();
      side.moveTo(s * (z - 0.391), -s * 0.956);
      side.bezierCurveTo(
        s * (-0.12 + z),
        -s * 0.38,
        s * (0.281 + z),
        -0.121 * s,
        s * (0.58 + z),
        -0.001 * s
      );
      side.bezierCurveTo(
        0.37 * s,
        -0.026 * s,
        (-0.04 + z) * s,
        -0.168 * s,
        s * (z - 0.477),
        -s * 0.956
      );
      side.fillStyle = linear(
        side,
        [0, -s * 0.63],
        [0, 0.04 * s],
        '#fffdfe18',
        '#fbf0ff35',
        '#ecfff22c',
        '#f8ffff00'
      );
      side.fill();
      side.strokeStyle = '#fff5d921';
      side.lineWidth = 0.0027 * s;
      side.stroke();
    }
    for (let i = 0; i < 74; i++) {
      const dy = r();
      const tx = (r() - 0.5) * 0.26 * s + dy * 0.11 * s;
      const ty = dy * s * 0.746 - s * 0.422;
      const palette = ['#d88d99', '#ffcced', '#fff2c7', '#fffef5', '#98af70', '#428388', '#7fb7a5'];
      pool(
        side,
        tx,
        ty,
        s * (0.016 + 0.09 * r() ** 2),
        s * (0.016 + 0.05 * r() ** 2),
        palette[Math.floor(r() * palette.length)],
        r() * 0.72 + 0.134,
        r() * 6
      );
    }
    side.restore();
  }
  falloff(side, v, y, s, -0.967, 0.088, 0.463);
  world.drawImage(blur(side, s * 0.0039), 0, 0, w, h);
  for (let i = 0; i < 76; i++) {
    const sign = r() < 0.5 ? -1 : 1;
    const tx = x + sign * (0.28 + r() * 0.582) * s,
      ty = y + (r() - 0.57) * 0.91 * s;
    const size = s * (0.003 + r() ** 4 * 0.025);
    disc(world, tx, ty, size, r() > 0.39 ? '#ffeada' : '#b8faff', 0.21 + 0.48 * r());
  }
  for (let i = 0; i < 7; i++)
    ray(
      sun,
      x + s * (0.34 + r() * 0.34),
      y - s * 0.78,
      -s * (0.69 + r() * 0.618),
      s * 1.146,
      s * 0.012,
      s * 0.044,
      '#fffae4',
      r() * 0.135 + 0.081
    );
  pool(sun, x + s * 0.241, y - s * 0.396, s * 0.605, s * 0.563, '#fffce3', 0.721);
  pool(sun, x + s * 0.4, y - s * 0.342, s * 0.214, s * 0.366, '#fff9eb', 0.635);
  // Two broad, softly focused folds. A passing foreground scarf catches the sun.
  for (const sign of [-1, 1]) {
    fore.save();
    fore.translate(x, y);
    fore.scale(sign, 1);
    for (let i = 0; i < 4; i++) {
      const lift = i * 0.017 * s;
      fore.beginPath();
      fore.moveTo(-0.37 * s, 0.6 * s);
      fore.bezierCurveTo(
        0.51 * s,
        0.1 * s + lift,
        0.546 * s,
        0.29 * s + lift,
        0.948 * s,
        -0.13 * s
      );
      fore.bezierCurveTo(0.721 * s, 0.463 * s, 0.153 * s, 0.301 * s + lift, -0.37 * s, 0.679 * s);
      fore.fillStyle = linear(
        fore,
        [0.23 * s, 0.39 * s],
        [0.77 * s, 0.227 * s],
        '#ead6ff00',
        '#fceffc43',
        '#c7faff55',
        '#fff6de00'
      );
      fore.fill();
    }
    fore.restore();
  }
}

function palace(v: Layout, world: Ctx, sun: Ctx, fore: Ctx) {
  const { w, h, topCenter, top, height: s } = v;
  const x = w * 0.5,
    y = topCenter - top;
  const r = random(81574);
  pool(world, x, y - s * 0.136, s * 0.97, s * 0.756, '#70435d', 0.8);
  pool(world, x, y - s * 0.282, s * 0.694, s * 0.74, '#bf7964', 0.65);
  const crystal = plate(v, 0.78);
  for (let row = -2; row <= 2; row++) {
    const rear = Math.abs(row);
    const tx = x + row * s * 0.321;
    const ty = y - s * (0.398 - 0.068 * rear);
    const width = s * (0.143 - 0.018 * rear);
    crystal.save();
    crystal.translate(tx, ty);
    crystal.beginPath();
    crystal.arc(0, 0, width, Math.PI, Math.PI * 2);
    crystal.lineTo(width, 0.71 * s);
    crystal.lineTo(-width, 0.71 * s);
    crystal.closePath();
    crystal.fillStyle = linear(
      crystal,
      [0, -width],
      [0, 0.62 * s],
      '#ffe4ba',
      '#ffca9e',
      '#c37291',
      '#475792',
      '#321d3b'
    );
    crystal.fill();
    crystal.lineWidth = s * 0.042;
    crystal.strokeStyle = '#440f29ac';
    crystal.stroke();
    crystal.strokeStyle = '#e6b973';
    crystal.lineWidth = s * 0.008;
    crystal.stroke();
    crystal.clip();
    crystal.strokeStyle = '#fff0aab9';
    crystal.lineWidth = 0.0032 * s;
    for (let i = -7; i <= 7; i++) {
      const dx = i * 0.578 * width;
      for (const sign of [-1, 1]) {
        crystal.beginPath();
        crystal.moveTo(dx, -width);
        crystal.lineTo(dx + sign * 0.43 * s, 0.75 * s);
        crystal.stroke();
      }
    }
    crystal.fillStyle = '#69314f87';
    crystal.fillRect(-0.006 * s, -width, 0.012 * s, s * 0.65);
    crystal.fillRect(-width, 0.06 * s, 2 * width, 0.009 * s);
    crystal.restore();
    for (const sign of [-1, 1]) {
      const post = tx + sign * width;
      crystal.fillStyle = linear(
        crystal,
        [post - 0.021 * s, 0],
        [post + 0.021 * s, 0],
        '#210f30',
        '#c98340',
        '#743444',
        '#37182d'
      );
      crystal.fillRect(post - 0.016 * s, ty, 0.032 * s, s * 0.56);
      crystal.fillStyle = '#e9b168';
      crystal.fillRect(post - 0.03 * s, ty - 0.01 * s, 0.06 * s, 0.021 * s);
      for (let i = 0; i < 3; i++)
        crystal.fillRect(post - 0.026 * s, ty + 0.018 * s * i, 0.052 * s, 0.006 * s);
    }
  }
  falloff(crystal, v, y, s, -0.89, -0.032, 0.264);
  const towers = blur(crystal, s * 0.0046);
  world.save();
  world.globalAlpha = 0.731;
  world.drawImage(towers, 0, 0, w, h);
  world.restore();
  pool(world, x - 0.45 * s, y - 0.046 * s, 0.541 * s, 0.467 * s, '#59457d', 0.426);
  pool(world, x + 0.43 * s, y + 0.065 * s, 0.563 * s, 0.43 * s, '#8a3a4f', 0.416);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const offset = i * 0.018;
      world.save();
      world.translate(x + sign * 0.71 * s, y);
      world.scale(sign, 1);
      world.beginPath();
      world.moveTo((-offset - 0.14) * s, -0.82 * s);
      world.bezierCurveTo(
        s * (-0.09 + offset),
        s * -0.126,
        s * (0.038 + offset),
        s * -0.193,
        s * (0.391 + offset),
        0.003 * s
      );
      world.quadraticCurveTo(s * 0.103, s * -0.177, (-offset - 0.116) * s, -0.82 * s);
      world.fillStyle = linear(
        world,
        [0, -s * 0.64],
        [0, s * 0.027],
        '#20172942',
        '#7f193234',
        '#b3292628',
        '#1f112100'
      );
      world.fill();
      world.restore();
    }
  }
  for (const sign of [-1, 1]) {
    const tx = x + sign * s * 0.59;
    pool(world, tx, y + 0.093 * s, 0.376 * s, 0.51 * s, '#32092f', 0.7);
    pool(world, tx, y + 0.097 * s, 0.198 * s, 0.4 * s, sign < 0 ? '#6b143e' : '#742941', 0.65);
    for (let i = 0; i < 58; i++) {
      const dx = tx + (r() - 0.5) * s * 0.34,
        dy = y + (r() - 0.49) * s * 0.8;
      disc(world, dx, dy, s * (0.0017 + r() ** 3 * 0.018), '#ffcf84', 0.174 + 0.45 * r());
    }
    for (let i = 0; i < 6; i++) {
      const offset = (r() - 0.52) * s * 0.28;
      ray(
        sun,
        x + sign * s * 0.36 + offset,
        y - 0.643 * s,
        -sign * s * (0.466 + r() * 0.29),
        s * 1.013,
        s * 0.009,
        s * 0.087,
        '#ffcd8a',
        r() * 0.096 + 0.05
      );
    }
    for (let i = 0; i < 6; i++) {
      const rx = x + sign * (0.518 + r() * 0.21) * s,
        ry = y + (0.044 + r() * 0.34) * s;
      pool(fore, rx, ry, s * 0.102, s * 0.134, '#ff7d23', 0.367);
      disc(fore, rx, ry, s * (0.0065 + r() * 0.017), '#ffcf70', 0.67, 0.73);
    }
  }
  pool(sun, x, y - 0.426 * s, 0.773 * s, 0.384 * s, '#ffe6a9', 0.757);
  pool(sun, x - 0.332 * s, y - 0.318 * s, 0.51 * s, 0.56 * s, '#ffe8bc', 0.469);
}

export function scenery(v: Layout) {
  const dpi = Math.min(1.14, Math.sqrt(1320000 / (v.w * v.h)));
  const world = plate(v, dpi),
    sun = plate(v, dpi * 0.78),
    fore = plate(v, 0.48);
  if (v.id === 'rin-hanayo') flowerArch(v, world, sun, fore);
  else palace(v, world, sun, fore);
  const y = v.topCenter - v.top;
  falloff(world, v, y, v.height, -1.13, 0.34, 0.712);
  falloff(sun, v, y, v.height, -0.894, 0.19, 0.596);
  falloff(fore, v, y, v.height, -0.825, 0.253, 0.62);
  return {
    world: world.canvas,
    sun: blur(sun, v.height * 0.0024),
    fore: blur(fore, v.width * 0.0067),
  };
}
