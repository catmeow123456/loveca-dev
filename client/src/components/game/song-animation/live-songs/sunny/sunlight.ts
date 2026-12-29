import { avenue, prepareAvenue } from './avenue';
import type { LiveSongPresentation } from '@/lib/liveSong';
import {
  layout,
  type Arena,
  type Card,
  type Point,
  point,
  pulse,
  fade,
  mix,
  glint,
  rand,
  ease,
  clamp,
  rounded,
} from './arena';
import { prepareWind, scatter, spot, flutter, garlands, garlandLink, curlingTail } from './wind';
import { sweep, below, face, trim, radiant, flare } from './light';

const { sin, cos, abs, min, max, PI } = Math;
export function prepareSunny() {
  prepareWind();
  prepareAvenue();
}

function daylight(s: Arena, t: number, a: number, sky: HTMLImageElement | undefined) {
  if (a < 0.002) return;
  const { w, h, c, mobile } = s;
  c.save();

  const z = 1.037 + 0.047 * (1 - ease(t, 0.07, 0.87));
  const dx = w * (z - 1),
    dy = h * (z - 1);
  if (sky?.naturalWidth) {
    const crop = mobile ? 0.7 : 1;
    c.globalAlpha = a;
    c.drawImage(
      sky,
      sky.width * (1 - crop) * 0.55,
      0,
      sky.width * crop,
      sky.height,
      -dx * (0.76 - 0.47 * t),
      -dy * (0.7 - 0.34 * t),
      w * z,
      h * z
    );
  } else {
    c.globalAlpha = a;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#165baf');
    g.addColorStop(0.49, '#34b9f1');
    g.addColorStop(1, '#f3f0b4');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
  c.restore();
}
function heart(s: Arena, t: number, amt: number, img: HTMLImageElement | undefined) {
  const { c, hub, radius: r, u, mobile } = s;

  const appear = ease(t, 0.204, 0.427),
    lift = ease(t, 0.51, 0.862);
  const size =
    r *
    0.895 *
    mix(0.38, 1, 1 - (1 - appear) ** 1.4) *
    (1 + 0.07 * pulse(t, 0.4, 0.068) - 0.24 * lift);
  const a = amt * fade(t, 0.211, 0.351, 0.62, 0.741);
  const x = hub.x + r * (-0.345 * (1 - appear) + 0.126 * sin((t - 0.27) * 9.2) + 1.55 * lift);
  const y =
    hub.y + r * ((1 - appear) * 1.04 - 0.052 - 0.063 * sin((t - 0.24) * 7.46)) - u * 0.549 * lift;
  const rot = -0.18 + 0.132 * sin(11 * t) - 0.12 * lift;
  const knot = point(x - 0.82 * size * sin(rot), y + 0.82 * size * cos(rot));
  const border = (b: Card) =>
    point(b.x + Math.sign(hub.x - b.x) * b.w * 0.258, b.y + (hub.y > b.y ? 1 : -1) * b.h * 0.495);
  const shared = amt * fade(t, 0.222, 0.371, 0.58, 0.728);
  // The lines are anchored at both ends and spread in unison. No transfer out of
  // the other player's cards, and no strokes over their faces.
  const ribbon = ['#ff5279', '#ffbc26', '#31dcb8'];
  for (const [i, b] of s.choir.entries()) {
    const d = border(b),
      n = (b.x - hub.x) / max(1, r);
    const out = Math.sign(n) || -1;
    garlandLink(
      c,
      d,
      knot,
      -out * s.toward * r * min(0.41, 0.21 + abs(n * 0.08)),
      r * 0.115,
      max(3, r * 0.084),
      ribbon[i],
      shared * 0.92,
      2.25 + i * 1.49 + t * 4
    );
  }
  const start = border(s.lead);
  const barrier = s.cards.find(
    (b) =>
      b.w > b.h &&
      Math.abs(b.x - s.lead.x) < b.w * 0.72 &&
      Math.abs(b.y - s.lead.y) < s.lead.h * 1.3
  );
  if (barrier) {
    const sign = s.lead.x > hub.x ? -1 : 1;
    start.x = s.lead.x + sign * s.lead.w * 0.39;
    start.y = s.lead.y - s.toward * s.lead.h * 0.472;
    const elbow = point(
      barrier.x + sign * (barrier.w * 0.61 + 3),
      barrier.y - s.toward * barrier.h * 0.12
    );
    garlandLink(
      c,
      start,
      elbow,
      sign * s.toward * barrier.w * 0.072,
      r * 0.037,
      max(3, r * 0.079),
      '#ff5371',
      shared,
      1.14 + t * 5.15
    );
    garlandLink(
      c,
      elbow,
      knot,
      -s.toward * r * 0.26,
      r * 0.09,
      max(3, r * 0.097),
      '#ff5371',
      shared,
      2.45 + t * 5.15
    );
  } else
    garlandLink(
      c,
      start,
      knot,
      s.toward * r * 0.56,
      r * 0.19,
      max(3, r * 0.103),
      '#ff5371',
      shared,
      1.14 + t * 5.15
    );
  if (a < 0.005 || !img?.naturalWidth) return;
  const q = point(x, y);
  c.save();
  spot(c, x, y, size * 2.13, size * 2.18, '#fff5b2', a * 0.66);
  const peak = pulse(t, 0.469, 0.069);
  spot(c, x, y, size * 3.1, size * 0.21, '#fff7bf', a * 0.69 * peak);
  spot(c, x, y, size * 1.78, size * 1.53, '#ffda67', a * 0.58);
  if (peak > 0.01) {
    c.save();
    c.translate(q.x, q.y);
    c.globalAlpha = a * peak * 0.72;
    for (let j = 0; j < 19; j++) {
      const ang = j * 2.399 + 0.72 * t,
        len = (1.0 + rand(j + 826) * 1.44) * size;
      c.save();
      c.rotate(ang);
      const g = c.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0.29, '#fffce9');
      g.addColorStop(1, '#ffffea00');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(len, size * 0.103);
      c.lineTo(len, -size * 0.049);
      c.fill();
      c.restore();
    }
    c.restore();
  }
  curlingTail(c, knot, size * (0.17 + ease(t, 0.52, 0.73) * 0.75), t, a * 0.94);
  c.globalAlpha = a;
  c.translate(x, y);
  c.rotate(rot);
  c.scale(size * (0.94 + 0.05 * cos(t * 8.3)), size);
  c.drawImage(img, -1, -0.927, 2, 1.86);
  c.fillStyle = '#ef8b16';
  c.beginPath();
  c.moveTo(0, 0.794);
  c.lineTo(-0.095, 0.988);
  c.lineTo(0.112, 0.97);
  c.closePath();
  c.fill();
  c.fillStyle = '#fff3af';
  c.beginPath();
  c.ellipse(0, 0.892, 0.052, 0.022, -0.1, 0, PI * 2);
  c.fill();
  c.restore();
  glint(
    c,
    point(x - 0.68 * size, y - 0.48 * size),
    size * (0.16 + peak * 0.152),
    '#fff7be',
    a * 0.96,
    -0.13
  );
  glint(
    c,
    point(x + 0.793 * size, y - 0.27 * size),
    size * 0.24,
    '#ffeb82',
    a * pulse(t, 0.54, 0.055),
    0.37
  );
}
function draw(
  s: Arena,
  t: number,
  reprise: boolean,
  reduced: boolean,
  textures: readonly (HTMLImageElement | undefined)[]
) {
  const { c, w, h, lead, choir, u } = s;
  c.clearRect(0, 0, w, h);
  if (t <= 0 || t >= 1) return 0;
  const mini = reprise || reduced;
  const open = mini ? fade(t, 0, 0.19, 0.59, 1) : fade(t, 0.03, 0.295, 0.675, 0.949);
  const air = mini ? open * (reduced ? 0.14 : 0.38) : open;
  const hit = mini ? fade(t, 0, 0.26, 0.67, 1) : fade(t, 0.356, 0.609, 0.782, 0.97);
  const entry = mini ? open : fade(t, 0, 0.106, 0.27, 0.48);
  const pulseLight = mini ? 0 : pulse(t, 0.62, 0.089);
  const echo = mini ? open : fade(t, 0.235, 0.331, 0.682, 0.772);
  c.save();
  if (!mini) {
    daylight(s, t, 0.996 * air, textures[0]);
    sweep(s, t, 1);
    avenue(s, t, open);
    garlands(s, t, open * 0.89);
    scatter(s, t, false, open);
    radiant(s, t, fade(t, 0.028, 0.213, 0.58, 0.915));
    flutter(s, t, open, false);
    heart(s, t, open, textures[1]);
  } else if (!reduced) {
    spot(c, s.hub.x, s.hub.y, w * 0.63, h * 0.45, '#5ccffb', open * 0.64);
    spot(c, s.hub.x, s.hub.y, w * 0.52, h * 0.29, '#fff4ac', open * 0.48);
    if (reprise) flutter(s, t, 0.56, true);
  }
  const strength = (b: Card) => {
    if (b.role === 'lead')
      return {
        heat: max(hit, 0.52 * open),
        shade: 0,
        shine: mini ? ease(t, 0.09, 0.44) : ease(t, 0.422, 0.682),
      };
    if (b.role === 'choir') {
      const delay = choir.indexOf(b) * 0.037;
      return {
        heat: mini ? open * 0.79 : fade(t, 0.115 + delay, 0.28 + delay, 0.54, 0.757) * 0.965,
        shade: 0.046,
        shine: mini ? ease(t, 0, 0.49) : ease(t, 0.158 + delay, 0.39 + delay),
      };
    }
    if (b.role === 'live') return { heat: entry, shade: 0.04, shine: ease(t, 0.016, 0.24) };
    return { heat: 0, shade: 0.235, shine: 0 };
  };
  if (!mini) flare(s, t, 0.58 * open + 0.31 * pulseLight);
  // In the brief encore, avoid bringing the entire far side up again on phones.
  const visibleCards =
    mini && s.mobile ? s.cards.filter((b) => !b.echo || b.role === 'lead') : s.cards;
  if (mini && s.mobile && lead.echo)
    spot(c, w * 0.5, lead.y, w, lead.h * 1.13, '#09224e', echo * 0.97);
  for (const b of visibleCards) {
    const { heat } = strength(b);
    below(s, b, b.echo ? echo : air, heat);
  }
  spot(c, lead.x, lead.y, lead.w * 1.7, lead.w * 1.55, '#ffcb36', 0.84 * pulseLight);
  if (!mini) {
    const contact = lead.y - s.toward * lead.h * 0.45;
    spot(c, lead.x, contact, u * 0.43, lead.h * 0.09, '#fffddb', 0.88 * pulseLight, -0.04);
  }
  for (const b of visibleCards) {
    const { heat, shade, shine } = strength(b);
    face(s, b, t, heat, b.echo ? echo : air, shine, shade);
  }
  if (!mini) {
    scatter(s, t, true, air);
    flutter(s, t, 1, true);
    if (pulseLight > 0.03) {
      const x = lead.x - lead.w * 0.465,
        y = lead.y - s.toward * lead.h * 0.49;
      glint(c, point(x, y), lead.w * 0.31, '#ffd750', pulseLight, 0.24);
      spot(c, x, y, u * 0.23, lead.h * 0.023, '#fff8aa', pulseLight * 0.96, -0.27);
      glint(
        c,
        point(lead.x + lead.w * 0.45, lead.y + s.toward * lead.h * 0.34),
        lead.w * 0.16,
        '#fff299',
        pulseLight * 0.95,
        -0.2
      );
    }
    trim(s, air);
  }
  c.restore();
  return mini ? fade(t, 0.05, 0.21, 0.74, 0.986) : fade(t, 0.551, 0.646, 0.835, 0.964);
}
/** The common player owns timing, escaping, cleanup and the receipt. */
export function sunnyScene(
  canvas: HTMLCanvasElement,
  label: HTMLElement,
  cue: LiveSongPresentation,
  faces: readonly (HTMLImageElement | undefined)[],
  textures: readonly (HTMLImageElement | undefined)[],
  reduced: boolean
) {
  let box: ReturnType<typeof layout>;
  const reprise = !!cue.reprise;
  return {
    reset() {
      box = undefined;
    },
    paint(t: number) {
      if (!box || box.changed()) box = layout(canvas, cue, faces);
      if (!box) return false;
      const { a } = box;
      const opacity = draw(a, reduced ? 0.5 : t, reprise, reduced, textures);
      const b = a.lead;
      const scale = reduced
        ? 1
        : 0.84 + 0.24 * opacity + 0.135 * pulse(t, reprise ? 0.27 : 0.66, 0.056);
      Object.assign(label.style, {
        opacity: String(opacity),
        left: a.left + b.x + 'px',
        top: a.top + b.y + b.h * 0.24 + 'px',
        transform: 'translate(-50%,-50%) scale(' + scale + ')',
      });
      return true;
    },
  };
}
