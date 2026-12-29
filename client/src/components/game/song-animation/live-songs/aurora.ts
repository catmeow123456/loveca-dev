import {
  clamp,
  dot,
  ease,
  fade,
  glint,
  light,
  mix,
  point,
  pulse,
  rand,
  tau,
  type Point,
} from './paint';
import { land, reflect, wash, type Stage } from './stage';

const hues = ['#20fca5', '#ff4d99', '#7860ff'];
const strips = new Map<string, HTMLCanvasElement>();
function silk(col: string) {
  const cached = strips.get(col);
  if (cached) return cached;
  const img = document.createElement('canvas');
  img.width = 28;
  img.height = 240;
  const c = img.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 240);
  g.addColorStop(0, col + '00');
  g.addColorStop(0.23, col + '0b');
  g.addColorStop(0.5, col + '52');
  g.addColorStop(0.65, col + '88');
  g.addColorStop(0.756, col + 'de');
  g.addColorStop(0.79, '#cbffe3');
  g.addColorStop(0.805, col + 'e0');
  g.addColorStop(0.853, col + '4b');
  g.addColorStop(1, col + '00');
  c.fillStyle = g;
  c.fillRect(0, 0, 28, 240);
  c.globalCompositeOperation = 'destination-in';
  const mask = c.createLinearGradient(0, 0, 28, 0);
  mask.addColorStop(0, '#0000');
  mask.addColorStop(0.34, '#000c');
  mask.addColorStop(0.5, '#000');
  mask.addColorStop(0.66, '#000c');
  mask.addColorStop(1, '#0000');
  c.fillStyle = mask;
  c.fillRect(0, 0, 28, 240);
  strips.set(col, img);
  return img;
}

// A sample belongs to its curtain for the whole performance. The same folds
// that lift off the sleeves turn through one another above the LIVE print.
function ribbon(s: Stage, t: number, index: number, flower: Point, up: number) {
  const { w, h, u, c, mobile } = s;
  const origin = s.focusVisible ? s.targets[index] : s.song;
  const start = point(origin.x, origin.y + up * origin.h * 0.32);
  const dir = index - 1;
  const curve = tau * (index / 3 - 0.25) + 0.21 * Math.sin(t * 3.81) + 0.1;
  const col = hues[index],
    ray = silk(col);
  const progress = t - 0.033 * (index === 1 ? 1 : index === 2 ? 2 : 0);
  const amount = fade(progress, 0.025, 0.219, 0.684, 0.84);
  if (amount < 0.005) return;
  const flow = ease(progress, 0.038, 0.311),
    bud = ease(t, 0.311, 0.608);
  const bloom = fade(t, 0.469, 0.63, 0.71, 0.861);
  const radius = Math.min(w * 0.267, h * 0.322, u * 0.89) * (1.05 + 0.07 * Math.sin(t * 8));
  const span = (0.62 + index * 0.11) * w;
  const reach = Math.min(h * 0.475, u * 1.53);
  const phase = progress * 4.61 + index * 2.46;
  const petal = (v: number, depth: number, fold = false) => {
    const bend = Math.sin(Math.PI * v);
    const twist =
      curve + v * 0.35 + 0.132 * Math.sin(v * tau + phase) - 0.16 + depth * 0.39 + (fold ? 0.9 : 0);
    const length =
      radius *
      (0.97 + 0.06 * Math.cos(6 * t + index)) *
      bend ** 1.11 *
      (1 - 0.39 * depth) *
      (fold ? 0.765 : 1);
    const width =
      radius *
      (0.335 * Math.sin(v * tau) * bend ** 0.98 + 0.055 * bend * Math.sin(v * 7 - phase)) *
      (1 - depth * 0.72) *
      (fold ? 0.73 : 1);
    return {
      x: flower.x + length * Math.cos(twist) + width * Math.sin(twist),
      y: flower.y - up * (length * Math.sin(twist) - width * Math.cos(twist)) * 0.89,
      twist,
    };
  };
  const length = mobile ? 192 : 308;
  let last = start;
  // The head of the silk catches the light first, then the rest rises into view.
  const lift = pulse(progress, 0.15, 0.096);
  light(c, start, u * 0.57, u * 0.49, col, lift * 0.73);
  if (s.focusVisible)
    light(c, origin, origin.w * 0.68, origin.h * 0.66, col, amount * (0.35 + lift * 0.33));
  for (let j = 0; j <= length; j++) {
    const v = j / length;
    const ripple = Math.sin(v * 7 - phase) * 0.68 + 0.32 * Math.sin(v * 11 + phase * 0.7);
    const sweep = (index === 2 ? -1 : 1) * (v - 0.5);
    const wind = (sweep + 0.055 * ripple) * span;
    const x = w * (0.5 + dir * 0.11) + wind;
    const y =
      start.y +
      up *
        reach *
        (0.695 -
          dir * 0.168 +
          0.201 * Math.cos(phase * 0.48 + v * 5.65) +
          ripple * 0.172 +
          0.194 * sweep);
    const unfold = flow * (0.86 + 0.14 * flow);
    const arc = Math.sin(v * Math.PI);
    const { x: px, y: py, twist } = petal(v, 0);
    const p = point(mix(mix(start.x, x, unfold), px, bud), mix(mix(start.y, y, unfold), py, bud));
    const side = clamp(Math.abs(v - 0.5) * 2);
    const taper = 1 - ease(side, 0.63, 1) * (1 - 0.45 * bud);
    const ripples =
      Math.sin(v * 41 + phase * 2.4) * 0.23 +
      Math.sin(v * 13 - phase) * 0.53 +
      Math.sin(v * 7 + phase) * 0.24;
    const wisps = 0.68 + 0.296 * rand(j + index * 101) + 0.107 * Math.sin(phase * 5 + v * 84);
    const step = Math.hypot(p.x - last.x, p.y - last.y);
    const thickness = Math.min(10, step * 1.65 + 0.82);
    last = p;
    const liftHeight = (1 + 0.22 * ripples) * (0.79 + 0.21 * wisps);
    const len =
      mix(reach * 1.19, radius * (0.48 + 0.39 * arc), bud) * liftHeight * (0.57 + 0.43 * flow);
    // Compensate for the local sample density, especially as parallel
    // strands converge in the narrow view. Do not clip their colour to white.
    const strength =
      amount *
      taper *
      wisps *
      (0.81 + 0.17 * ripples) *
      (0.46 + 0.54 * flow) *
      (0.76 + 0.24 * ease(v, 0.012, 0.31)) *
      (1 - 0.53 * bud * (1 - arc)) *
      clamp((step / thickness) * 2.15);
    const bearing = twist + (v - 0.5) * Math.PI * 1.16 - (index === 2 ? tau : 0);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(
      mix(up > 0 ? Math.PI : 0, (up > 0 ? Math.PI - bearing : bearing) + Math.PI * 0.5, bud) +
        0.119 * ripple
    );
    c.globalAlpha = clamp(strength * (0.499 - 0.05 * bud));
    c.drawImage(ray, -thickness, -len * 0.79, thickness * 2, len);
    c.globalAlpha = clamp(strength * 0.042);
    c.drawImage(ray, -thickness * 4.3, -len * 0.81, thickness * 8.6, len * 1.12);
    c.restore();
    if (j % 5 === 0) {
      const dx = (rand(j + 84) - 0.5) * u * 0.14;
      const dy = (0.17 + 0.82 * rand(j + 146)) * u * 0.59 * up;
      const time = (rand(j + 45) + t * 1.23) % 1;
      dot(
        c,
        p.x + dx * time,
        p.y + dy * time,
        1.35 * rand(j + 66),
        col,
        amount * Math.sin(time * Math.PI)
      );
    }
    if (j % 51 === 12) glint(c, p, u * 0.041, col, 0.63 * pulse(v, 0.82 * flow, 0.091) * amount);
  }
  if (bloom > 0.01) {
    // Threads close back towards a common luminous centre. Length changes
    // continuously through the fold so they never read as a nested outline.
    c.save();
    c.lineWidth = Math.max(1.2, radius * 0.017);
    for (const fold of [true, false]) {
      const n = fold ? 13 : 19;
      const energy = fold ? 0.74 * ease(t, 0.51, 0.642) : 1;
      for (let i = 0; i < n; i++) {
        const f = i / n;
        c.beginPath();
        c.moveTo(flower.x, flower.y);
        for (let j = 1; j <= 41; j++) {
          const p = petal(j / 41, f, fold);
          c.lineTo(p.x, p.y);
        }
        c.strokeStyle = col;
        c.globalAlpha = energy * bloom * (1 - f) ** 1.18 * (0.367 + 0.045 * Math.sin(i - 0.4));
        c.stroke();
      }
    }
    const vein = petal(0.504, 0.26, true);
    light(c, vein, radius * 0.46, radius * 0.22, col, bloom * 0.26, vein.twist * -up);
    c.restore();
  }
  light(
    c,
    point(
      flower.x + radius * 0.62 * Math.cos(curve),
      flower.y - up * radius * 0.53 * Math.sin(curve)
    ),
    radius * 0.84,
    radius * 0.61,
    col,
    bloom * 0.36,
    curve
  );
}

export function aurora(s: Stage, t: number, sky?: HTMLImageElement) {
  const { c, w, h, center, u, song } = s;
  // In the compact self view the stage is above the resource row. Use
  // the open half of the table and keep the lobe nearest an edge on screen.
  const up = s.focusVisible && s.targets[0].y > h * 0.493 ? -1 : 1;
  const margin = Math.min(w * 0.319, h * 0.319);
  const flower = s.sourceVisible
    ? point(
        Math.min(w - margin, Math.max(margin, song.x)),
        Math.min(h - margin, Math.max(margin, song.y + up * song.h * 0.32))
      )
    : center;
  const peak = pulse(t, 0.646, 0.117);
  wash(s, '#040b26', 0.844);
  if (sky) {
    c.globalAlpha = 0.119 + 0.09 * peak;
    c.drawImage(sky, -w * t * 0.11, -0.05 * h, w * 1.16, h * 1.12);
    c.globalAlpha = 1;
  }
  const diffuse = fade(t, 0.12, 0.36, 0.597, 0.804);
  light(c, point(w * 0.31, h * 0.44), w * 0.53, h * 0.68, '#0c997c', diffuse * 0.46);
  light(c, point(w * 0.75, h * 0.52), w * 0.39, h * 0.52, '#601ba5', diffuse * 0.36);
  reflect(s, flower, '#5bffd0', 1.21 + peak, '#f287ff', 0.69);
  c.save();
  c.globalCompositeOperation = 'screen';
  for (const i of [2, 0, 1]) ribbon(s, t, i, flower, up);
  const focus = fade(t, 0.532, 0.646, 0.722, 0.824);
  light(c, flower, u * 0.6, u * 0.46, '#ffb175', focus * 0.82);
  glint(c, flower, u * 0.16, '#fff2ac', focus, 0.22);
  for (let i = 0; i < 19; i++) {
    const a = t * 0.77 + tau * rand(i + 53);
    const r = u * (0.051 + rand(i) * 0.142) * ease(t, 0.509, 0.733);
    dot(
      c,
      flower.x + Math.cos(a) * r,
      flower.y + Math.sin(a) * r,
      0.81 + u * 0.004 * rand(i + 78),
      '#fff8bc',
      focus * (0.5 + 0.49 * Math.sin(t * 34 + i))
    );
  }
  c.restore();
  land(s, flower, t, '#91ffcc', 0.794);
}
