import type { RenRelayCue } from '@/lib/renRelay';
import {
  glow,
  ribbon,
  pulse,
  curve,
  box,
  fillet,
  spark,
  fade,
  mix,
  stops,
  type Bounds,
  type C,
} from './light';
import { tuck } from './timeline';
import { appendCardFrame } from '@/lib/cardFrame';

type Geometry = { start: Bounds; dest: Bounds; host: Bounds };
export function measure(root: Document, cue: RenRelayCue) {
  const zone = root.querySelector(
    '[data-battle-ui-anchor="' + cue.side + '-stage-' + cue.slot.toLowerCase() + '"]'
  );
  const src = root.querySelector(
    '[data-battle-ui-anchor="' + cue.side + '-waiting-room"] .battle-waiting-room-pile'
  );
  const ren = zone?.querySelector('[data-object-id="' + CSS.escape(cue.host) + '"]');
  const pass = zone?.querySelector('[data-battle-stacked-member="' + CSS.escape(cue.id) + '"]');
  const image = pass?.querySelector('img');
  if (!zone || !src || !ren || !pass || !image) return null;
  const start = box(src.getBoundingClientRect()),
    host = box(ren.getBoundingClientRect(), ren),
    dest = box(pass.getBoundingClientRect());
  if (
    !start.w ||
    !host.h ||
    !dest.w ||
    start.x < 0 ||
    start.x > innerWidth ||
    host.x < 0 ||
    host.x > innerWidth
  )
    return null;
  return { zone, image, geometry: { start, host, dest } };
}

export function paint(c: C, t: number, img: HTMLImageElement, cue: RenRelayCue, g: Geometry) {
  const { start: a, dest: b, host } = g,
    d = Math.sign(a.x - b.x) || 1;
  const distance = Math.hypot(a.x - b.x, a.y - b.y);
  const width = b.w,
    height = b.h,
    room = Math.sign(a.y - innerHeight * 0.5) || 1;
  const lift = Math.min(1.05 * height, Math.max(height * 0.56, 0.21 * distance));
  const u = fade(38, tuck, t),
    high = Math.sin(Math.PI * u),
    catchUp = fade(0, 198, t);
  const start = { x: a.x, y: a.y };
  const path = (z: number, bias = 0) =>
    curve(
      start,
      { x: mix(a.x, b.x, 0.314) + d * width * 0.34, y: mix(a.y, b.y, 0.4) - room * (lift + bias) },
      {
        x: b.x + d * Math.min(distance * 0.65, width * 1.49),
        y: b.y - room * (lift * 0.66 + bias * 0.45),
      },
      b,
      z
    );
  const p = path(u),
    zoom = 1 + high * 0.13;
  const ref = width / 100;
  const angle =
    d * room * (-0.117 * fade(0, 175, t) + 0.175 * fade(200, 380, t) - 0.058 * fade(407, tuck, t));
  const strength = fade(0, 121, t) * (1 - fade(335, tuck + 45, t));
  c.clearRect(0, 0, innerWidth, innerHeight);
  c.save();
  const chip = 8 * ref;
  // Leave Ren physically above the arriving card. The real badge and inputs
  // stay in place throughout. The clipping window is the current public face.
  c.beginPath();
  c.rect(0, 0, innerWidth, innerHeight);
  appendCardFrame(c, host.x - host.w / 2, host.y - host.h / 2, host.w, host.h, chip, host.frame);
  c.clip('evenodd');
  const begin = pulse(t, 116, 111),
    contact = pulse(t, tuck - 66, 106);
  c.globalCompositeOperation = 'lighter';
  glow(c, a.x, a.y, width * 0.95, height * 0.73, '#fdaf60', begin * 0.56);
  spark(c, a.x - d * a.w * 0.25, a.y - 0.25 * a.h, ref * 29, '#ffe6ab', begin, -0.13);
  glow(c, p.x, p.y, width * 1.48, height * 1.11, '#abbdff', strength * 0.43);
  for (const [bend, line, opacity] of [
    [-13, 2.6, 0.74],
    [13, 1.3, 0.91],
    [0, 15, 0.24],
  ]) {
    ribbon(
      c,
      (z) => path(z, bend * ref),
      Math.max(0, u - 0.68),
      u,
      ref * line,
      ['#a6a6ff02', '#d4cafa', '#ffdd97', '#fffadf'],
      strength * opacity
    );
  }
  glow(
    c,
    host.x + d * width * 0.48,
    host.y,
    width * 0.53,
    height * 0.94,
    '#ffbf72',
    contact * 0.58
  );
  c.globalCompositeOperation = 'source-over';
  if (t <= tuck + 9) {
    const w = mix(a.w, b.w, catchUp) * zoom,
      h = mix(a.h, b.h, catchUp) * zoom;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(angle);
    c.transform(1 - 0.053 * high, high * 0.045 * d, 0, 1 - 0.08 * high, 0, 0);
    const r = { x: 0, y: 0, w, h };
    fillet(c, r, w * 0.058);
    c.shadowColor = '#100728a8';
    c.shadowOffsetX = ref * 6 * high;
    c.shadowOffsetY = ref * (3 + high * 16);
    c.shadowBlur = ref * (3 + 15 * high);
    c.fillStyle = '#392b47';
    c.fill();
    c.shadowColor = 'transparent';
    c.clip();
    c.drawImage(img, -w / 2, -h / 2, w, h);
    c.lineWidth = ref * 2.8;
    c.strokeStyle = '#ffefb6';
    c.stroke();
    const band = mix(-1.05, 0.98, fade(60, 469, t)) * w;
    c.fillStyle = stops(
      c.createLinearGradient(band - w * 0.45, -h * 0.19, band + w * 0.45, h * 0.19),
      [
        [0, '#faeeee00'],
        [0.37, '#d9b4ff27'],
        [0.46, '#ffe4a962'],
        [0.53, '#ffffe994'],
        [0.8, '#fbe7ee00'],
      ]
    );
    c.fill();
    c.restore();
  }
  c.restore();
  // Only a newly exposed, matching activated ability gets the second response.
  if (!cue.grant || t < 404) return;
  const pass = pulse(t, 554, 102),
    sparkle = pulse(t, 663, 80);
  const v = fade(438, 797, t);
  const jewel = {
    x: host.x + host.w * (cue.pp ? -0.036 : -0.079),
    y: host.y - host.h * (cue.pp ? 0.099 : 0.087),
  };
  const hand = curve(
    { x: b.x + d * width * 0.47, y: b.y + height * 0.29 },
    { x: b.x + d * width * 0.5, y: b.y - height * 0.29 },
    { x: jewel.x, y: jewel.y + height * 0.31 },
    jewel,
    fade(452, 661, t)
  );
  c.save();
  c.globalCompositeOperation = 'lighter';
  glow(c, hand.x, hand.y, width * 0.48, height * 0.42, '#ffbe69', 0.6 * pass + 0.4 * sparkle);
  glow(c, jewel.x, jewel.y, width * 0.83, height * 0.68, '#ffcc8c', sparkle * 0.31);
  c.save();
  fillet(c, host, chip);
  c.clip();
  const s = mix(0.98, -0.96, v) * width;
  c.fillStyle = stops(
    c.createLinearGradient(
      host.x + s - 0.34 * width,
      host.y - 0.18 * height,
      host.x + s + 0.39 * width,
      host.y + 0.19 * height
    ),
    [
      [0, '#dfdcff00'],
      [0.17, '#ffd99836'],
      [0.47, '#ffeac788'],
      [0.59, '#fff0cd55'],
      [1, '#edd6ff00'],
    ]
  );
  c.fill();
  c.lineWidth = ref * 4.1;
  c.strokeStyle = 'rgba(255,212,129,' + 0.95 * pulse(t, 650, 122) + ')';
  c.stroke();
  c.restore();
  spark(c, hand.x, hand.y, ref * 17, '#ffd192', pass, -0.19);
  spark(c, jewel.x, jewel.y, ref * 29, '#ffcf85', sparkle, 0.18);
  glow(c, jewel.x, jewel.y, width * 0.8, 3.7 * ref, '#fff6cb', 0.76 * sparkle, -0.24);
  c.restore();
}
