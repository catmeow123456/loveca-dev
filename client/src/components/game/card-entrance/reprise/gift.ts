import { fade, glow, pulse, stops, type C, type Point } from '../ren/light';
import { type Stage, type Room, point } from './drape';
import { gleam, bulbs } from './optics';

// Twist one length of ribbon through the window light. Its near and far
// selvedges trade places as the shiny side turns towards the viewer.
function satin(
  c: C,
  at: Point,
  side: number,
  width: number,
  rise: number,
  t: number,
  sparkle: number
) {
  const unfurl = fade(74, 804, t);
  const crest = 0.649 * unfurl + 0.173;
  c.save();
  c.translate(at.x, at.y);
  c.scale(side * width, rise);
  const edge = (i: number, s: number) => {
    const k = i / 52;
    const turn = Math.sin(k * 8.4 - 1.05 - 0.95 * unfurl);
    const y =
      -0.574 * Math.sin(k * 3.76) * (0.56 + 0.44 * unfurl) -
      0.261 * k +
      (0.34 + 0.19 * s) * turn * 0.127;
    const x = k + 0.078 * Math.sin(k * 6.95 - unfurl) + s * 0.011 * turn;
    c.lineTo(x, y);
  };
  c.fillStyle = stops(c.createLinearGradient(0, 0, 1, 0), [
    [0, '#9e0e2a00'],
    [0.134, '#8e0323'],
    [0.252, '#ff2145'],
    [0.329, '#ffc9a3'],
    [0.391, '#d91430'],
    [0.523, '#830e25'],
    [0.649, '#f42344'],
    [0.804, '#ff9a77'],
    [1, '#b9002800'],
  ]);
  c.beginPath();
  for (let i = 0; i <= 52; i++) edge(i, -1);
  for (let i = 52; i >= 0; i--) edge(i, 1);
  c.closePath();
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = stops(c.createLinearGradient(crest - 0.102, 0, crest + 0.091, 0), [
    [0, '#ff9a6700'],
    [0.56, '#ffdfacdb'],
    [1, '#ffe69800'],
  ]);
  c.globalAlpha *= sparkle;
  c.fillRect(-0.1, -1, 1.2, 2);
  c.restore();
  c.strokeStyle = '#ffdd9dcb';
  c.lineWidth = 0.0025;
  c.stroke();
  c.restore();
}

export function gift(r: Room): Stage {
  const { w, h, scale: u } = r;
  const lights = bulbs(r, 24, u * 31, (x, y, red, g, b) =>
    Math.abs(x - 0.5) > 0.237 && y < 0.791 && red > 222 && g > 148 && b < g ? g : 0
  );
  return (c, f, _, p, t) => {
    const glint = pulse(t, 623, 305);
    glow(c, p.x, h * 0.224, w * 0.387, h * 0.61, '#ffb374', 0.387 + 0.33 * glint);
    c.save();
    c.globalAlpha *= 1 - fade(1090, 1350, t);
    satin(c, { x: w * 0.092, y: h * 0.69 }, 1, w * 0.561, h * 0.467, t, glint);
    satin(c, { x: w * 0.862, y: h * 0.758 }, 1, w * 0.286, h * 0.585, t - 95, glint);
    c.restore();
    for (const a of lights) {
      const on = pulse(t, 262 + a.f * 916, 121);
      glow(c, a.x, a.y, (11 + on * 21) * u, (11 + on * 21) * u, '#ffb845', 0.313 + 0.53 * on);
      if (a.r > 0.66) gleam(c, a, (4 + 8 * a.r) * u, '#ffda93', on * 0.719, 0.137, 0.61);
    }
    gleam(f, point(p, 0.697, 0.175), u * 12, '#ffdf8b', pulse(t, 437, 105), -0.61);
    gleam(f, point(p, 0.834, 0.434), u * 17, '#fff5ac', pulse(t, 744, 88), 0.307);
    gleam(f, point(p, 0.739, 0.586), u * 12, '#ffce82', pulse(t, 882, 99), -0.25, 0.761);
  };
}
