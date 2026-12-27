import { knotPaths, knotFlowerPetals, knotViewBox } from '@/lib/ginkoKnotShape';
import { ginkoFlowerTimeline as clock } from '@/lib/ginkoFlowerTransfer';
import { OrientationState } from '@game/shared/types/enums';
import {
  clamp,
  mix,
  curve,
  pulse,
  fade,
  stops,
  spark,
  glow,
  seed,
  type Point,
  type C,
} from '../ren/light';

const { knot: beat, copy } = clock;
type Rect = { left: number; top: number; width: number; height: number };
const random = seed(145),
  lint = Array.from({ length: 24 }, (_, i) => ({
    i,
    u: random(),
    a: random() * 6.28,
    v: random(),
    s: random(),
  }));

function hem(
  c: C,
  path: Point[],
  width: number,
  color: string | CanvasGradient,
  dx = 0,
  dy = 0,
  dash = false
) {
  c.save();
  c.translate(dx, dy);
  c.beginPath();
  path.forEach((v, i) => (i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y)));
  c.lineCap = c.lineJoin = 'round';
  c.lineWidth = width;
  c.strokeStyle = color;
  if (dash) c.setLineDash([0.48, 2.6]);
  c.stroke();
  c.restore();
}
function pin(c: C, at: Point, a: number, size: number, opacity: number) {
  c.save();
  c.translate(at.x, at.y);
  c.rotate(a);
  c.scale(size, size);
  c.globalAlpha *= opacity;
  glow(c, -8, 0, 35, 9, '#ffdb9b', 0.56);
  c.fillStyle = stops(c.createLinearGradient(0, -1.85, 0, 1.85), [
    [0, '#b17848'],
    [0.34, '#fffdea'],
    [0.56, '#ffdb8a'],
    [1, '#782f32'],
  ]);
  c.beginPath();
  c.moveTo(8, 0);
  c.lineTo(-16, -1.55);
  c.bezierCurveTo(-23, -2.4, -23, 2.4, -16, 1.55);
  c.fill();
  c.beginPath();
  c.ellipse(-17.5, 0, 2, 0.62, 0, 0, 6.29);
  c.fillStyle = '#8c2a44';
  c.fill();
  spark(c, 5, 0, 4.5, '#fff6da', 0.9, 0.1);
  c.restore();
}
function unravel(c: C, from: Point, to: Point, t: number, scale: number) {
  const w = to.x - from.x,
    h = to.y - from.y,
    D = Math.hypot(w, h);
  const rise = Math.min(132, Math.max(D * 0.25, 38), Math.min(to.y, from.y) * 0.36);
  const bendA = { x: from.x + w * 0.28, y: from.y - rise };
  const bendB = { x: to.x - w * 0.19, y: to.y - rise * 0.71 };
  const at = (u: number) => curve(from, bendA, bendB, to, u);
  const head = fade(71, copy.silkArrive, t),
    tail = fade(320, copy.silkEnd, t);
  const p = at(head),
    q = at(Math.max(0.001, head - 0.011));
  const g = pulse(t, 140, 119);
  glow(c, from.x, from.y, 111 * scale, 120 * scale, '#fe698c', 0.71 * g);
  glow(c, from.x, from.y, 63 * scale, 57 * scale, '#ffbc72', 0.72 * g);
  spark(c, from.x, from.y, 24 * scale, '#ffd894', g * 0.96, t * 0.0021);
  if (head <= 0.001) return;
  const f = fade(56, 146, t) * (1 - fade(492, copy.silkEnd, t));
  c.save();
  c.globalAlpha *= f;
  for (let s = -1; s < 2; s++) {
    const points = Array.from({ length: 81 }, (_, k) => {
      const u = mix(tail, head, k / 80);
      const b = at(u),
        apart = Math.sin((Math.PI * k) / 80) * Math.min(D * 0.055, 23);
      return {
        x: b.x + s * apart * Math.cos(u * 5.25 + t * 0.003) * 0.38,
        y: b.y + s * apart * Math.sin(u * 9.3 - t * 0.004),
      };
    });
    const line = s === 0 ? 3.9 : 1.35;
    hem(c, points, line * 6, s ? '#ff97682c' : '#fe607929');
    hem(c, points, line * 2.3, s ? '#b3433b47' : '#88293d8c', 0, 0.92);
    hem(c, points, line * 1.43, s ? '#e8905e' : '#dc4764');
    hem(c, points, line * 0.78, s ? '#ffe98a' : '#ffa7a6', -0.25, -0.53);
    hem(c, points, 0.91, '#fffce0', -0.25, -1.13);
    if (!s) hem(c, points, 1.48, '#fffcda', 0, 0.39, true);
  }
  for (const { i, u, a, v, s } of lint) {
    if (u > head || u < tail) continue;
    const n = at(u),
      d = Math.min(1, (head - u) * 5) * scale;
    const x = n.x + d * 13 * Math.sin(a),
      y = n.y + d * (Math.sin(a * 4) * v * 39 - 16);
    if (i % 6 === 0) spark(c, x, y, 4 + 6 * s, '#f5ad72', 0.93, a * 0.16);
    else glow(c, x, y, 3 + s * 4, 3 + s * 4, '#ffcd75', 0.95);
  }
  glow(c, p.x, p.y, 45 * scale, 36 * scale, '#ffc269', 0.9);
  spark(c, p.x, p.y, 16 * scale, '#ffb078', 0.91, 0.02);
  pin(c, p, Math.atan2(p.y - q.y, p.x - q.x), scale, 1 - fade(356, 432, t));
  c.restore();
}
function cord(c: C, all: Point[], q: number, thin = false) {
  if (q < 0.003) return;
  const n = q * (all.length - 1),
    i = Math.floor(n);
  const path = all.slice(0, i + 1);
  const a = all[i]!,
    b = all[i + 1];
  if (b) path.push({ x: mix(a.x, b.x, n - i), y: mix(a.y, b.y, n - i) });
  const width = thin ? 3.9 : 5.45;
  const weave = stops(c.createLinearGradient(-18, -20, 9, 48), [
    [0, '#ff8993'],
    [0.26, '#e34e6b'],
    [0.53, '#ff807b'],
    [0.72, '#c43259'],
    [1, '#ee7688'],
  ]);
  hem(c, path, width + 3.2, '#23091983', 0, 1.12);
  hem(c, path, width + 1.9, '#ffe19c', -0.08, -0.09);
  hem(c, path, width + 0.83, '#83253e');
  hem(c, path, width - 0.13, weave, 0, -0.33);
  hem(c, path, 0.97, '#ffc09e', 0.63, 0.72, true);
  hem(c, path, 1.2, '#fff4cb', -0.68, -1.39);
  if (thin && q > 0.91) {
    const p = path.at(-1)!;
    c.save();
    c.translate(p.x, p.y);
    c.globalAlpha *= fade(0.91, 1, q);
    c.fillStyle = '#a25734';
    c.fillRect(-2.99, -5, 5.98, 6.7);
    c.fillStyle = stops(c.createLinearGradient(-2.65, 0, 2.65, 0), [
      [0, '#f6b655'],
      [0.39, '#fff4bb'],
      [0.54, '#ffe9a2'],
      [1, '#c87539'],
    ]);
    c.fillRect(-2.7, -4.5, 5.4, 5.6);
    c.restore();
  }
}
function sew(c: C, elapsed: number) {
  const stitches: [Point[], number, number][] = [
    [knotPaths.upper, beat.start, beat.first],
    [knotPaths.left, beat.first, beat.second],
    [knotPaths.right, beat.second, beat.tied - 42],
  ];
  const k = fade(beat.second - 49, beat.tied - 20, elapsed);
  for (const [path, d] of [
    [knotPaths.tailLeft, -1],
    [knotPaths.tailRight, 1],
  ] as const) {
    const tails = path.map(({ x, y }) => ({
      x:
        x +
        d *
          (y * y * 0.0036) *
          Math.sin((elapsed - 655 - y) * 0.016) *
          (1 - fade(833, 1060, elapsed)),
      y,
    }));
    cord(c, tails, k, true);
  }
  for (const [path, from, to] of stitches) {
    const f = clamp((elapsed - from) / (to - from));
    cord(c, path, f);
    if (f > 0 && f < 1) {
      const i = Math.floor(f * (path.length - 1)),
        p = path[i]!,
        n = path[Math.min(path.length - 1, i + 2)]!;
      glow(c, p.x, p.y, 15, 16, '#ffca8c', 0.8);
      pin(c, p, Math.atan2(n.y - p.y, n.x - p.x), 1, 0.55 + 0.45 * Math.sin(f * Math.PI));
    }
  }
  const bloom = fade(770, 869, elapsed);
  if (bloom === 0) return;
  cord(c, knotPaths.center, bloom, true);
  c.save();
  c.rotate((1 - bloom) * -0.91);
  const lift = 1 + pulse(elapsed, 882, 73) * 0.21;
  for (const [i, petal] of knotFlowerPetals.entries()) {
    const progress = fade(774 + i * 11, 842 + i * 9, elapsed);
    if (!progress) continue;
    c.save();
    c.scale(progress * lift, progress * lift);
    c.beginPath();
    petal.forEach((v, j) => (j ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y)));
    c.closePath();
    c.lineWidth = 1.28;
    c.strokeStyle = '#782e42';
    c.stroke();
    c.fillStyle = stops(c.createRadialGradient(0, 0, 0, -0.95, -1.05, 12), [
      [0, '#ef886e'],
      [0.27, '#fbb8ab'],
      [0.6, '#fff6e1'],
      [1, '#fff'],
    ]);
    c.fill();
    c.restore();
  }
  c.globalAlpha *= bloom;
  c.fillStyle = '#f6ad56';
  c.beginPath();
  c.arc(0, 0, 3, 0, 6.29);
  c.fill();
  spark(c, -1, -1, 4, '#fff2a7', 1, 0.4);
  c.restore();
}

export function paintAbilityKnot(
  c: C,
  from: Point,
  to: Point,
  target: Rect,
  t: number,
  objectId: string,
  orientation?: OrientationState
) {
  const sw = window.innerWidth;
  const scale = Math.min(
    1.62,
    Math.max(0.87, Math.min(target.width, target.height) / 68),
    sw / 362
  );
  const above = target.top - 65 * scale;
  // If there is no open runway above the card (seat 2 or a short board), sew toward the table centre.
  const below = above - 39 * scale < Math.min(144, window.innerHeight * 0.21);
  const knot = { x: to.x, y: below ? target.top + target.height + 49 * scale : above };
  const dock = fade(beat.dock, beat.end, t);
  // Measure the invisible DOM marker so horizontal cards and both seats land exactly.
  const marker = document
    .querySelector(`[data-ginko-knot-marker="${CSS.escape(objectId)}"]`)
    ?.getBoundingClientRect();
  const sideways = orientation === OrientationState.WAITING;
  const markerScale = marker?.width
    ? (sideways ? marker.height : marker.width) / knotViewBox.width
    : Math.min(34, Math.max(22, target.width * 0.3)) / knotViewBox.width;
  const destination = marker?.width
    ? {
        x:
          marker.left +
          markerScale * (sideways ? knotViewBox.height + knotViewBox.y : -knotViewBox.x),
        y: marker.top + markerScale * (sideways ? -knotViewBox.x : -knotViewBox.y),
      }
    : { x: target.left + target.width - 20, y: target.top + target.height - 29 };

  const x = mix(knot.x, destination.x, dock),
    y = mix(knot.y, destination.y, dock);
  const size = mix(scale, markerScale, dock);
  const lit = fade(190, 471, t) * (1 - fade(1080, 1238, t));
  const hit = pulse(t, 911, 86);
  c.save();
  // A pool of ink behind the needle, local enough to leave both hands fully visible.
  glow(c, x, y + 14 * size, size * 148, size * 147, '#1b0c29', lit * 0.91);
  glow(c, x, y, size * 85, size * 79, '#5b182f', lit * 0.41);
  if (t < copy.silkEnd) unravel(c, from, knot, t, Math.min(1, scale));
  if (t < beat.start) {
    c.restore();
    return;
  }
  const receipt = pulse(t, 1098, 120);
  glow(
    c,
    to.x,
    target.top + (below ? target.height : 0),
    target.width * 1.27,
    target.height * 0.448,
    '#ffb652',
    receipt * 0.78
  );
  glow(c, x, y, 112 * size, 96 * size, '#ff9070', 0.17 * lit + 0.5 * hit);
  glow(c, x, y, 69 * size, 63 * size, '#f28472', 0.16 * lit);
  c.save();
  c.translate(x, y);
  c.rotate((sideways ? Math.PI / 2 : 0) * dock);
  c.scale(size, size);
  c.globalAlpha = fade(beat.start, beat.start + 35, t);
  sew(c, t);
  c.restore();
  if (t > 825 && dock < 1) {
    const f = fade(825, 1125, t);
    for (const { i, a, v, s } of lint) {
      if (i % 2 !== 0) continue;
      const d = size * (24 + f * 51) * (0.56 + v * 0.59);
      const dx = x + d * Math.cos(a),
        dy = y + d * Math.sin(a);
      const alpha = pulse(t, 933 + s * 38, 84);
      if (i % 4 === 0) spark(c, dx, dy, (4 + 5 * v) * size, '#ffe08a', alpha, 0.17);
      else glow(c, dx, dy, 4, 4, '#fff4b7', alpha);
    }
    spark(c, x - 9 * size, y - 9 * size, 10 * size, '#ffda92', hit, 0.22);
  }
  c.restore();
}
