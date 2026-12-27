import { glow, pulse, fade, stops, type C } from '../ren/light';
import { type Stage, type Room, point } from './drape';
import { gleam } from './optics';

function bubble(c: C, x: number, y: number, r: number, shift: number, power: number) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.globalAlpha *= power;
  const rim = stops(c.createLinearGradient(-0.62, -0.746, 0.58, 0.811), [
    [0, '#fffdf5'],
    [0.141, '#fff7ac'],
    [0.268, '#ff96da'],
    [0.407, '#b3b7ff'],
    [0.693, '#8cffff'],
    [0.846, '#fff7a7'],
    [1, '#ffb6ec'],
  ]);
  c.beginPath();
  c.arc(0, 0, 1, 0, 6.284);
  c.fillStyle = stops(c.createRadialGradient(-0.05, 0.015, 0.02, 0, 0, 1), [
    [0, '#efffff00'],
    [0.638, '#adeaff08'],
    [0.826, '#c5f5ff38'],
    [0.96, '#f9e9ffab'],
    [1, '#ffefde22'],
  ]);
  c.fill();
  c.strokeStyle = rim;
  c.lineWidth = Math.min(0.142, 0.024 + 1 / r);
  c.stroke();
  c.beginPath();
  c.arc(0, 0, 0.817, 0.374 + shift, 0.985 + shift);
  c.strokeStyle = rim;
  c.lineWidth = 0.097;
  c.lineCap = 'round';
  c.stroke();
  c.fillStyle = '#fffef9';
  c.beginPath();
  c.ellipse(-0.422, -0.61, 0.285, 0.109, -0.56, 0, 6.284);
  c.fill();
  c.restore();
}

export function prism({ w, h, seeded, scale: u, map, phone }: Room): Stage {
  const sun = map(0.721, 0.622);
  const foam = seeded.slice(0, 22).sort((a, b) => a.r - b.r);
  return (c, f, _, p, t) => {
    const glowTime = pulse(t, 787, 348);
    const rising = fade(-334, 1828, t);
    glow(c, sun.x, sun.y, w * 0.413, h * 0.54, '#ffefa8', 0.383 + glowTime * 0.507);
    // Broad spectral caustic in the mist, kept behind the portrait.
    c.save();
    c.translate(w * 0.484, h * (0.426 - 0.233 * rising));
    c.rotate(0.397);
    c.fillStyle = stops(c.createLinearGradient(0, -h * 0.164, 0, h * 0.174), [
      [0, '#ff99b900'],
      [0.3, '#ffa1bd61'],
      [0.45, '#fff9b273'],
      [0.569, '#b2fae85d'],
      [0.721, '#87b6ff73'],
      [1, '#a58af800'],
    ]);
    c.fillRect(-w, -h * 0.17, w * 2, 0.35 * h);
    c.restore();
    for (const a of foam) {
      const side = a.i % 2 ? 1 : -1;
      const depth = a.r * a.r;
      const y = h * (a.y * 0.923 + 0.198 - rising * (0.136 + 0.252 * depth));
      const x =
        w *
        (0.5 +
          side * (0.116 + 0.418 * a.x + 0.164 * phone + 0.037 * Math.sin(a.phase + t * 0.0027)));
      const size = (5 + 36 * depth) * u;
      const front = Math.abs(x - p.x) > 0.462 * p.w && depth > 0.51;
      const layer = front ? f : c;
      bubble(layer, x, y, size, Math.sin(a.phase + t * 0.0021) * 0.343, 0.43 + depth * 0.34);
      if (a.f > 0.6)
        gleam(
          layer,
          { x: x - 0.422 * size, y: y - 0.61 * size },
          size * 0.671,
          '#fffbdd',
          pulse(t, 361 + a.a * 923, 142) * 0.89,
          -0.165,
          0.629
        );
    }
    gleam(f, point(p, 0.682, 0.121), u * 12, '#fffcd6', pulse(t, 463, 95), 0.231, 0.872);
    gleam(f, point(p, 0.347, 0.678), u * 15, '#fff6af', pulse(t, 948, 114), -0.23, 0.731);
  };
}
