import { fade, glow, stops, type C } from './light';

// Sample the cross section of a velvet wing. The folds narrow around a
// gather near the sleeve, then flare. Only the inner piped edge catches the key.
const palettes: [number, string][] = [
  [0, '#485887'],
  [0.014, '#30457a'],
  [0.039, '#182955'],
  [0.109, '#243670'],
  [0.14, '#2d4380'],
  [0.181, '#273971'],
  [0.222, '#1d2656'],
  [0.3, '#101941'],
  [0.35, '#0f1a3e'],
  [0.405, '#1a2850'],
  [0.46, '#1b2850cc'],
  [0.55, '#111837c6'],
  [0.64, '#0a132ead'],
  [0.745, '#10194080'],
  [0.82, '#1c24495e'],
  [1, '#0a132600'],
];
/** One offscreen texture per entrance, shared by all its frames. */
export function createWingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 742;
  canvas.height = 1130;
  const c = canvas.getContext('2d')!;
  const curve = (y: number) =>
    y < 0 ? Math.pow(-y / 357, 1.69) * 109 : Math.pow(y / 360, 1.77) * 378;
  const cross = document.createElement('canvas');
  cross.width = 1024;
  cross.height = 1;
  const brush = cross.getContext('2d')!;
  brush.fillStyle = stops(brush.createLinearGradient(0, 0, 1024, 0), palettes);
  brush.fillRect(0, 0, 1024, 1);
  for (let row = 0; row < canvas.height; row++) {
    const y = row - 590,
      a = curve(y);
    const z = 257 + Math.sqrt(y * y + 4900) * 0.63;
    const x = a + 18;
    c.drawImage(cross, x, row, z, 1);
  }
  c.globalCompositeOperation = 'source-atop';
  const rim = stops(c.createLinearGradient(0, 165, 0, 847), [
    [0, '#70c8ff00'],
    [0.28, '#96dcff68'],
    [0.64, '#ffd9b6eb'],
    [0.77, '#efd0bea8'],
    [1, '#b699fd18'],
  ]);
  for (const [shift, weight, alpha] of [
    [0, 18, 0.09],
    [0, 4.8, 0.49],
    [1.3, 1.5, 1],
    [5, 0.91, 0.64],
    [11, 0.57, 0.4],
  ]) {
    c.beginPath();
    for (let row = 0; row < 998; row += 4) c.lineTo(18 + curve(row - 590) + shift, row);
    c.lineWidth = weight;
    c.strokeStyle = rim;
    c.globalAlpha = alpha;
    c.stroke();
  }
  c.globalAlpha = 1;
  glow(c, 76, 368, 116, 346, '#618fde', 0.33, 0.21);
  glow(c, 32, 498, 88, 144, '#ac826b', 0.31, 0.3);
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = stops(c.createLinearGradient(0, 0, 0, 1080), [
    [0, '#fff'],
    [0.57, '#fff'],
    [0.68, '#ffffffbf'],
    [0.76, '#ffffff3d'],
    [0.88, '#ffffff00'],
  ]);
  c.fillRect(0, 0, 742, 1130);
  return canvas;
}
export function wing(
  c: C,
  x: number,
  y: number,
  unit: number,
  material: HTMLCanvasElement,
  t: number,
  weight = 1,
  side = 1
) {
  if (weight < 0.001) return;
  c.save();
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha *= weight;
  c.translate(x, y);
  c.scale(unit * side, unit);
  const pull = 46 * (1 - fade(0, 796, t)) + Math.sin(0.0018 * t) * 6;
  c.drawImage(material, -18 - pull, -590);
  c.globalCompositeOperation = 'screen';
  glow(c, 21 - pull, -118, 67, 237, '#f8bb8d', 0.17, 0.27);
  glow(c, 15 - pull, -84, 27, 127, '#ffcf9c', 0.18, 0.2);
  c.restore();
}
