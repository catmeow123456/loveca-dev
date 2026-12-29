import {
  type C,
  type Box,
  type P,
  p,
  box,
  mix,
  time,
  smooth,
  out,
  u,
  min,
  max,
  halo,
  gloss,
  stroke,
  withAlpha,
  local,
  rgba,
  rounded,
  motes,
  beam,
} from '../../bp9-sec/drawing';
import { corners, palmLight } from './lens';
import { cameraWink } from './wink';

const pearl = '#fff5d7';
const cache = new WeakMap<
  HTMLImageElement,
  { subject: HTMLCanvasElement; shadow: HTMLCanvasElement }
>();

// The palm and hair already have contours. Only the near sleeve, the skirt
// and a tiny clipped curl touch a print edge. Let that foreground fall out of
// focus in a separate layer, leaving the original illustration intact.
function planes(portrait: HTMLImageElement) {
  const ready = cache.get(portrait);
  if (ready) return ready;
  const subject = document.createElement('canvas');
  const w = (subject.width = portrait.naturalWidth);
  const h = (subject.height = portrait.naturalHeight);
  const a = subject.getContext('2d')!;
  a.drawImage(portrait, 0, 0);
  a.globalCompositeOperation = 'source-atop';
  halo(a, w * 0.18, h * 0.17, w * 0.53, h * 0.46, '#fff6bd', 0.28, -0.35);
  halo(a, w * 0.99, h * 0.63, w * 0.3, h * 0.31, '#ff916e', 0.29);
  halo(a, w * 0.46, h * 0.99, w * 0.65, h * 0.36, '#1f092c', 0.84);
  // Erase only the gradient's painted area, preserving the uncovered face.
  a.globalCompositeOperation = 'destination-out';
  const fade = (x: number, y: number, x1: number, y1: number, from: number) => {
    const g = a.createLinearGradient(w * x, h * y, w * x1, h * y1);
    for (const [offset, alpha] of [
      [0, 1],
      [0.19, 0.95],
      [0.5, 0.52],
      [0.79, 0.1],
      [1, 0],
    ])
      g.addColorStop(offset, rgba('#ffffff', 1 - alpha));
    a.fillStyle = g;
    a.fillRect(0, h * from - 1, w, h * (1 - from) + 1);
  };
  fade(0.988, 0, 1, 0, 0);
  // There is clear air between the curl and shoulder at this height.
  fade(0.816, 0.61, 0.987, 0.622, 0.32);
  fade(0, 0.739, 0, 0.944, 0);
  const shadow = document.createElement('canvas');
  shadow.width = Math.ceil(w * 0.38) + 64;
  shadow.height = Math.ceil(h * 0.38) + 64;
  const q = shadow.getContext('2d')!;
  q.filter = 'blur(9px)';
  q.drawImage(subject, 32, 32, w * 0.38, h * 0.38);
  q.filter = 'none';
  q.globalCompositeOperation = 'source-in';
  q.fillStyle = '#130b2b';
  q.fillRect(0, 0, shadow.width, shadow.height);
  const result = { subject, shadow };
  cache.set(portrait, result);
  return result;
}

// Establish soft occlusion before the first exposure. The public board remains
// visible outside the subject, including the piles that receive the flash.
export function shield(c: C, m: P, d: number, t: number) {
  const a = time(t, 0, 89, 1240, 1585);
  if (a <= 0) return;
  local(c, m.x, m.y - 0.012 * d, 0, d * 0.778, d * 0.93, () => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, rgba('#16213e', a));
    g.addColorStop(0.64, rgba('#191d34', a));
    g.addColorStop(0.74, rgba('#191d34', a * 0.86));
    g.addColorStop(0.9, rgba('#1d1a34', a * 0.19));
    g.addColorStop(1, rgba('#191d34', 0));
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
  });
}

// Keep the illumination in table space. Only the edge facing the light can
// glint; the dark edge must stay attached to its actual public card.
export function spill(c: C, m: P, d: number, t: number, l: { receivers: Box[]; light: boolean }) {
  const focus = time(t, 32, 338, 1215, 1610);
  const pulse = time(t, 716, 843, 870, 1135);
  const shut = time(t, 1460, 1651, 1670, 1970);
  const src = p(m.x - (0.332 * focus + 0.008) * d, m.y - d * (0.16 * focus + 0.018));
  const power = focus * 0.39 + pulse * 0.43 + shut * 0.68;
  if (power < 0.002) return;
  halo(c, src.x, src.y, d * 0.68, d * 0.45, '#ffad72', power * 0.55, -0.27);
  halo(c, src.x, src.y, d * 0.72, d * 0.031, '#ffe9b6', pulse * 0.48 + shut * 0.6, -0.115);
  halo(c, m.x + d * 0.355, m.y + d * 0.22, d * 0.42, d * 0.49, '#ff8f9e', focus * 0.39);
  for (const b of l.receivers) {
    const dx = src.x - b.x,
      dy = src.y - b.y;
    const distance = Math.hypot(dx, dy);
    const visible = 0.12 + 0.88 * smooth(Math.abs(b.x - m.x) / d, 0.33, 0.565);
    const amt =
      ((shut * 0.68 + (power - shut * 0.68) * visible) / (1 + 1.75 * (distance / d) ** 2)) *
      (l.light ? 0.76 : 1);
    if (amt < 0.03) continue;
    const x = b.x + Math.sign(dx) * b.w * 0.48,
      y = b.y + Math.sign(dy) * b.h * 0.48;
    const dx1 = dx / max(1, distance),
      dy1 = dy / max(1, distance);
    const extent = (Math.abs(dx1) * b.w + Math.abs(dy1) * b.h) * 0.5;
    const g = c.createLinearGradient(
      b.x + extent * dx1,
      b.y + extent * dy1,
      b.x - extent * dx1,
      b.y - extent * dy1
    );
    g.addColorStop(0, '#fffbd8');
    g.addColorStop(0.24, rgba('#ffd191', 0.53));
    g.addColorStop(0.68, rgba('#ff998a', 0.05));
    g.addColorStop(1, rgba('#ffc871', 0));
    c.save();
    rounded(c, b.x, b.y, b.w, b.h, max(b.w * 0.054, 2), b.frame);
    stroke(c, g, 1.22, amt * 0.75);
    c.clip();
    c.fillStyle = g;
    withAlpha(c, amt * 0.38, () => c.fill());
    halo(c, x, y, b.w * 0.62, b.h * 0.53, pearl, amt * 0.45);
    c.restore();
    halo(c, x, y, b.w * 0.98, b.w * 0.21, '#ffcc85', amt * 0.59);
  }
}

function guides(c: C, guide: Box, d: number, t: number, front: boolean, seat: number) {
  const a = time(t, 64, 283, 1560, 1750);
  if (!a) return;
  // Two corners behind the curls and two on the front focal plane. They
  // converge to the four corners of the actual card as the shutter closes.
  const { x, y, w, h } = guide;
  const len = d * mix(0.074, 0.043, seat);
  c.save();
  c.beginPath();
  c.rect(x - w, y - (front ? 0 : h), w * 2, h);
  c.clip();
  c.save();
  c.shadowColor = rgba('#392338', a * 0.69);
  c.shadowBlur = 3;
  c.shadowOffsetY = 1;
  corners(c, guide, a, len, pearl);
  c.restore();
  const side = front ? 1 : -1;
  for (const dir of [-1, 1]) {
    const ex = x + dir * w * 0.5,
      ey = y + side * h * 0.5;
    const fade = c.createLinearGradient(ex, ey, ex, y);
    fade.addColorStop(0, rgba(pearl, 0.9));
    fade.addColorStop(0.34, rgba('#fff5ce', front ? 0.29 : 0.69));
    fade.addColorStop(0.64, rgba(pearl, front ? 0.08 : 0.48));
    fade.addColorStop(1, rgba(pearl, 0));
    c.beginPath();
    c.moveTo(ex, ey - side * len);
    c.lineTo(ex, y);
    stroke(c, fade, 1.03, a * 0.89);
    const line = c.createLinearGradient(ex, ey, x, ey);
    line.addColorStop(0, rgba(pearl, 0.91));
    line.addColorStop(0.74, rgba(pearl, 0));
    c.beginPath();
    c.moveTo(ex - dir * len, ey);
    c.lineTo(x, ey);
    stroke(c, line, 0.86, a * 0.87);
    const tick = time(t, 248, 403, 419, 670);
    halo(c, ex, ey, len * 1.37, 2.8, pearl, a * (0.41 + 0.47 * tick));
    if (dir === -1 && !front) gloss(c, ex, ey, d * 0.019, pearl, tick, 0.91, -0.18);
  }
  c.restore();
}

export function openPortrait(
  c: C,
  portrait: HTMLImageElement,
  m: P,
  d: number,
  border: Box,
  t: number,
  shutter: number
) {
  const { subject, shadow } = planes(portrait);
  const lock = out(u(t, 36, 406)),
    seat = smooth(t, 1340, 1585);
  // The field of light never becomes a second, larger card. The sky
  // develops between the four existing marks as they close in.
  const plate = box(
    m.x,
    m.y + 0.009 * d * (1 - seat),
    min(border.w, d * 0.654),
    min(border.h, d * 0.907)
  );
  const guide = box(
    plate.x,
    plate.y,
    plate.w + d * (0.014 + 0.265 * (1 - lock)),
    plate.h + d * (0.014 + 0.113 * (1 - lock))
  );
  // Match the centre and separation of both eyes to the supplied SEC.
  // The pull finishes before the wipe reaches either eye.
  const eyes = p(
    mix(m.x + 0.028 * d, border.x + 0.0975 * border.w, seat),
    mix(m.y - 0.226 * d, border.y - 0.143 * border.h, seat)
  );
  const w = mix(d * mix(0.768, 0.852, lock), border.w * 0.872, seat),
    h = (w * portrait.naturalHeight) / portrait.naturalWidth;
  const x = eyes.x - (w * 560) / 1062,
    y = eyes.y - (h * 376) / 1480;
  const palm = p(x + 0.102 * w, y + 0.337 * h);
  const flash = time(t, 743, 845, 864, 1070);
  const glow = time(t, 32, 310, 1280, 1590);
  c.save();
  if (shutter > 0) {
    const yy = border.y + border.h * (shutter - 0.5);
    c.beginPath();
    c.rect(0, yy, c.canvas.width, c.canvas.height);
    c.clip();
  }
  // One continuous field in the open shot. The opaque picture boundary
  // resolves only while the finder closes back onto the print.
  const back = time(t, 0, 117, 1335, 1630);
  // Expose the background first. These stops stay opaque under the face
  // and torso while the hair, ribbon and dress appear against it.
  halo(c, m.x, m.y - 0.234 * d, 0.62 * d, 0.51 * d, '#253f64', back);
  halo(c, m.x, m.y + 0.399 * d, 0.69 * d, 0.475 * d, '#21132c', back);
  halo(c, m.x, m.y + 0.474 * d, 0.543 * d, 0.218 * d, '#240e28', back * 0.93);
  halo(c, m.x - 0.29 * d, m.y + 0.3 * d, 0.384 * d, 0.359 * d, '#52283a', back * 0.94);
  halo(c, m.x + 0.29 * d, m.y + 0.26 * d, 0.398 * d, 0.412 * d, '#421a34', back * 0.96);
  halo(c, m.x, m.y - 0.095 * d, d * 0.62, d * 0.75, '#203d60', glow * 0.88);
  halo(c, m.x - 0.336 * d, m.y - 0.28 * d, d * 0.44, d * 0.52, '#96eaff', glow * 0.71, -0.43);
  halo(c, palm.x, palm.y - 0.061 * h, 0.44 * d, 0.36 * d, '#ffe39a', glow * (0.71 + 0.27 * flash));
  halo(c, m.x + 0.335 * d, m.y - 0.267 * d, 0.28 * d, 0.45 * d, '#81c6fc', glow * 0.65, -0.17);
  halo(c, m.x + 0.33 * d, m.y + 0.155 * d, 0.32 * d, 0.39 * d, '#fc6f93', glow * 0.67);
  halo(c, m.x, m.y + 0.33 * d, 0.56 * d, 0.255 * d, '#250f31', glow * 0.97);
  beam(
    c,
    p(m.x - 0.5 * d, m.y - 0.67 * d),
    p(m.x - 0.095 * d, m.y + 0.22 * d),
    0.014 * d,
    0.225 * d,
    '#fff4c8',
    glow * 0.62,
    true
  );
  const expose = smooth(t, 1414, 1566);
  const plateMask = () => rounded(c, plate.x, plate.y, plate.w, plate.h, min(plate.w * 0.072, 20));
  if (expose > 0) {
    c.save();
    plateMask();
    c.clip();
    const sky = c.createLinearGradient(
      m.x - 0.25 * d,
      m.y - 0.32 * d,
      m.x + 0.2 * d,
      m.y + 0.37 * d
    );
    sky.addColorStop(0, '#a5e2f8');
    sky.addColorStop(0.36, '#5180ac');
    sky.addColorStop(0.88, '#591d55');
    sky.addColorStop(1, '#301631');
    c.fillStyle = sky;
    withAlpha(c, expose, () => c.fill());
    halo(
      c,
      m.x - 0.28 * border.w,
      m.y - 0.26 * border.h,
      0.56 * border.w,
      0.36 * border.h,
      '#fff3c4',
      expose * 0.86
    );
    c.restore();
  }
  guides(c, guide, d, t, false, seat);
  c.save();
  if (seat > 0) {
    const extra = (1 - seat) * d * 0.53;
    rounded(c, plate.x, plate.y, plate.w + extra, plate.h + extra, min(plate.w * 0.072, 20));
    c.clip();
  }
  const reveal = smooth(t, 94, 238);
  const q = w / (portrait.naturalWidth * 0.38);
  withAlpha(c, 0.68 * reveal, () =>
    c.drawImage(
      shadow,
      x - 32 * q + 0.014 * w,
      y - 32 * q + 0.022 * h,
      shadow.width * q,
      shadow.height * q
    )
  );
  withAlpha(c, reveal, () => {
    c.drawImage(subject, x, y, w, h);
    // Restore the unfeathered sleeve inside the plate. Both passes use the
    // very same image coordinates. No second pose can show through.
    withAlpha(c, expose, () => {
      plateMask();
      c.clip();
      c.drawImage(portrait, x, y, w, h);
    });
    if (portrait.naturalWidth === 1062 && portrait.naturalHeight === 1480)
      local(c, x, y, 0, w / 1062, h / 1480, () => cameraWink(c, t));
  });
  palmLight(c, t, palm, w, h, y);
  // Lens light rolls over the rim of the upper ribbon. The arm closest to
  // the lens disappears into the same soft rose reflection as the table.
  const sweep = time(t, 65, 286, 352, 657);
  halo(c, x + 0.373 * w, y + 0.076 * h, w * 0.44, h * 0.147, '#fff9d8', 0.69 * sweep, -0.25);
  halo(c, x + 0.947 * w, y + 0.16 * h, w * 0.192, h * 0.116, '#ffe5b3', 0.53 * glow);
  halo(c, x + 0.987 * w, y + 0.598 * h, w * 0.25, h * 0.36, '#ffb69f', 0.47 * glow, -0.21);
  halo(c, x + 0.945 * w, y + 0.672 * h, w * 0.34, h * 0.089, '#ff99a9', glow * 0.45, -0.86);
  halo(c, x + 0.13 * w, y + 0.733 * h, w * 0.187, h * 0.168, '#ffdab5', glow * 0.24);
  const focusTick = time(t, 56, 294, 525, 821);
  if (focusTick > 0) {
    const settle = smooth(t, 165, 500);
    corners(
      c,
      box(
        eyes.x,
        eyes.y,
        0.247 * d * (1 + 0.53 * (1 - settle)),
        0.19 * d * (1 + 0.47 * (1 - settle))
      ),
      focusTick * 0.84,
      d * 0.018,
      settle > 0.96 ? '#fff4aa' : '#ffffff'
    );
  }
  motes(c, p(m.x, m.y + 0.26 * d), d * 0.94, d * 0.37, 20, t / 1760, pearl, glow * 0.69, 33, -58);
  c.restore();
  guides(c, guide, d, t, true, seat);
  c.restore();
}
