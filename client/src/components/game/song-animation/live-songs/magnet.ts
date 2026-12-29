import { SlotPosition } from '@game/shared/types/enums';
import { type Stage, type measure, foldedMembers, reflect, rim, wash } from './stage';
import {
  arc,
  cardPoint,
  clamp,
  ease,
  fade,
  glint,
  heart,
  light,
  point,
  pulse,
  rand,
  rounded,
  sparks,
  stroke,
  type Point,
} from './paint';

const ruby = '#ff3759',
  rose = '#ff5fba';
function field(s: Stage, a: Point, b: Point, t: number, alpha: number) {
  const { c, u } = s;
  if (alpha < 0.005) return;
  const span = Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
  c.save();
  c.translate(a.x, a.y);
  c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  c.globalAlpha *= alpha;
  const g = c.createLinearGradient(0, 0, span, 0);
  g.addColorStop(0, ruby);
  g.addColorStop(0.48, '#ffddca');
  g.addColorStop(1, rose);
  c.lineCap = 'round';
  // Dipoles share one flow. Long paths return outside both poles, with
  // individual filings catching the traversing wave a little out of phase.
  for (let i = 0; i < 22; i++) {
    const band = (Math.floor(i / 2) + 0.6) / 11;
    const sign = i % 2 === 0 ? 1 : -1;
    const bend = Math.min(u * 0.84, span * 0.49) * band * sign;
    const bow = span * 0.33 * band * band;
    const path = (v: number) => {
      const k = 1 - v;
      return point(span * v * v * (3 - 2 * v) + 3 * k * v * (2 * v - 1) * bow, 4 * v * k * bend);
    };
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-bow, (bend * 4) / 3, span + bow, (bend * 4) / 3, span, 0);
    stroke(c, g, 1.07, 0.36 * (1 - band * 0.61));
    c.beginPath();
    for (let j = 0; j < 24; j++) {
      const seed = i * 28 + j;
      const v = ((j + rand(seed)) / 24 + t * (0.49 - 0.2 * band) * (i % 2 ? 1 : -1) + 1) % 1;
      const p = path(v),
        q = path(Math.min(1, v + 0.006 + rand(seed + 202) * 0.014));
      const jitter = (rand(seed + 31) - 0.5) * u * 0.047;
      c.moveTo(p.x, p.y + jitter);
      c.lineTo(q.x, q.y + jitter);
    }
    stroke(
      c,
      g,
      Math.max(0.6, u * 0.0047),
      0.24 + 0.73 * pulse(band, 0.5 + 0.45 * Math.sin(t * 8), 0.27)
    );
    const p = path(clamp((t - 0.22 * band) * 1.36));
    if (i % 3 === 0) glint(c, p, u * 0.033, '#ffe4d9', 0.9);
  }
  c.restore();
}

export function polarity(s: Stage, t: number) {
  const {
    c,
    targets: [a, b],
    u,
    focusVisible,
  } = s;
  const source = point((a.x + b.x) / 2, (a.y + b.y) / 2 + (s.cue.opponent ? 1 : -1) * a.h * 0.73);
  const col = '#ff668f';
  wash(s, '#1b0824', 0.69);
  light(c, source, u * 2.1, u * 0.87, '#b40954', 0.57);
  const split = ease(t, 0.26, 0.63);
  if (focusVisible) field(s, a, b, t, fade(t, 0.03, 0.24, 0.57, 0.87));
  reflect(s, source, col, 0.86, rose);
  foldedMembers(s, t, col);
  for (const [i, to] of [a, b].entries()) {
    const ink = i === 0 ? ruby : rose;
    const p = arc(
      source,
      to,
      split,
      u * (s.cue.opponent ? 0.098 : 0.082) * (s.cue.opponent ? -1 : 1)
    );
    const on = ease(t, 0.45, 0.65);
    if (focusVisible) {
      rim(c, to, ink, 0.25 + on * 0.75, ease(t, 0, 0.45));
      light(c, p, u * 0.54, u * 0.52, ink, 0.58);
      const k = fade(t, 0.08, 0.25, 0.58, 0.74);
      heart(c, point(p.x + (i ? 1 : -1) * u * 0.107 * (1 - split), p.y), u * 0.115 * k, ink, k);
      sparks(c, to, (t - 0.61) / 0.38, u * 0.53, ink);
      glint(c, cardPoint(to, 0, -0.46), u * 0.22, ink, pulse(t, 0.62, 0.096));
    }
  }
  if (focusVisible) glint(c, source, u * 0.193, '#ffbbb6', pulse(t, 0.28, 0.068), -0.21);
}

/** Move the two real stacks from their old slot centres to their committed
 * positions. No floating copies, image requests or writes to the game model. */
export function exchange(layout: NonNullable<ReturnType<typeof measure>>) {
  const { stage: s, areas } = layout;
  const { c, cue, slots, targets, focusVisible, u } = s;
  if (cue.result.kind !== 'attraction' || !focusVisible || slots.length !== 3) return;
  const side = cue.result.from === SlotPosition.LEFT ? 0 : 2;
  const nodes = targets.map((_, i) => areas[i ? side : 1]);
  if (!nodes.every((n) => n && n.firstElementChild)) return;
  const stacks = nodes.map((n, i) => {
    const slot = n!,
      element = slot.firstElementChild as HTMLElement;
    const { translate, rotate, scale } = element.style;
    const z = slot.style.zIndex;
    slot.style.zIndex = i ? '14' : '15';
    // This is the real stack. CSS rotates it about the slot centre, which
    // perspective can offset from the middle of the print's bounding box.
    const target = targets[i];
    const plane = target.frame?.style;
    const x = plane ? target.x - (plane.left + plane.width / 2 - layout.left) : 0;
    const y = plane ? target.y - (plane.top + plane.height / 2 - layout.top) : 0;
    return {
      element,
      card: { ...target, x, y },
      reset: () => {
        element.style.translate = translate;
        element.style.rotate = rotate;
        element.style.scale = scale;
        slot.style.zIndex = z;
      },
    };
  });
  const paint = (t: number) => {
    const a = slots[side],
      b = slots[1];
    const snap = ease(t, 0.2, 0.69);
    const mid = arc(a, b, 0.5);
    const pull = pulse(t, 0.2, 0.09) * 0.044;
    const impact = pulse(t, 0.705, 0.04);
    const travel = snap - pull + 0.025 * pulse(t, 0.695, 0.041);
    const lift = Math.sin(Math.PI * snap);
    const head = targets[0];
    const diff = b.x - a.x;
    wash(s, '#180f2b', 0.53);
    light(c, mid, u * 1.4, u * 0.75, ruby, 0.52 * lift + 0.22);
    field(s, a, b, t, fade(t, 0.01, 0.17, 0.56, 0.78));
    reflect(s, mid, rose, 0.65);
    stacks.forEach(({ element, card }, i) => {
      const target = targets[i];
      const dx = diff * (travel - 1) * (i ? -1 : 1);
      const dy =
        (a.y - b.y) * (1 - snap) * (i ? -1 : 1) +
        (cue.opponent ? 1 : -1) * (i ? -1 : 1) * head.h * lift * (i ? 0.28 : 0.55);
      const angle = (i ? -0.09 : 0.12) * lift * Math.sign(diff);
      const scale = 1 + (i ? -0.14 : 0.109) * lift - 0.06 * impact;
      element.style.translate = dx + 'px ' + dy + 'px';
      element.style.rotate = angle + 'rad';
      element.style.scale = String(scale);
      const p = point(target.x + dx, target.y + dy);
      light(c, p, head.w * 1.11, head.h * 0.93, i ? ruby : rose, 0.19 + lift * 0.5);
      c.save();
      c.translate(p.x - card.x, p.y - card.y);
      c.rotate(angle);
      c.scale(scale, scale);
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = '#000000';
      rounded(c, card);
      c.fill();
      c.globalCompositeOperation = 'source-over';
      rim(c, card, i ? ruby : rose, i ? 0.55 : 0.91);
      c.restore();
    });
    const contact = cardPoint(head, 0, 0.48);
    const hit = pulse(t, 0.692, 0.066);
    light(c, contact, u * 0.99, u * 0.1, '#ffbbaf', hit);
    glint(c, contact, u * 0.26, '#fff2e6', hit);
    sparks(c, contact, (t - 0.68) / 0.31, u * 0.64, '#ff95a5', 42);
  };
  return { paint, reset: () => stacks.forEach((n) => n.reset()) };
}
