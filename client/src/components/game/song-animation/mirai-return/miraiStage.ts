import { ease } from '@/lib/miraiReturn';

type Context = CanvasRenderingContext2D;

/**
 * A single matte on the original 600 × 595 jacket. Keep the joined hands and
 * costumes together. The stage lights move behind the print, never through it.
 */
export function prepareMiraiStage(cover: HTMLImageElement): HTMLCanvasElement | null {
  const sheet = document.createElement('canvas');
  sheet.width = 600;
  sheet.height = 390;
  const g = sheet.getContext('2d');
  if (!g) return null;
  g.translate(0, -174);
  const outline = new Path2D(
    'M0 313 L16 295 18 289 Q10 286 18 271 L21 260 Q14 225 35 219 L54 218 62 206 80 221 ' +
      'L78 225 Q94 225 87 232 L91 245 81 241 86 256 78 255 Q77 266 86 282 L82 293 ' +
      'L96 339 95 353 107 384 121 342 105 343 119 318 120 310 126 302 142 282 144 241 ' +
      'Q147 210 175 213 L181 214 185 201 Q196 205 201 211 L197 216 Q204 216 207 224 ' +
      'L210 238 201 241 197 290 209 317 220 350 218 360 228 381 238 374 250 331 231 331 ' +
      'L248 291 243 291 Q251 275 264 265 L280 270 280 248 270 237 265 210 258 209 256 201 ' +
      'L268 196 265 188 Q274 181 284 182 L284 190 288 188 Q289 171 297 178 L300 193 ' +
      'Q325 205 319 229 L310 244 310 267 324 275 Q335 278 336 297 L349 341 348 352 ' +
      'L353 373 360 372 369 333 354 324 367 298 365 296 Q381 273 392 270 L390 236 ' +
      'L385 224 391 226 Q394 201 423 199 L429 201 435 191 Q448 197 454 206 L452 210 ' +
      'L461 215 456 222 458 241 451 241 447 230 Q444 257 447 279 L453 286 464 313 ' +
      'L459 322 470 350 481 378 492 376 501 342 485 338 497 305 495 303 Q508 278 520 275 ' +
      'L528 266 Q517 256 518 232 Q524 200 559 201 L571 203 Q583 206 582 220 L588 224 ' +
      'L580 234 585 252 576 250 568 263 576 280 584 284 600 324 V565 H0 Z'
  );
  g.save();
  g.clip(outline);
  g.drawImage(cover, 0, 0, 600, 595);
  g.restore();
  // Full opacity over the faces, hands and torso. Fade into the stave below.
  const skirt = g.createLinearGradient(0, 390, 0, 545);
  skirt.addColorStop(0, '#fff');
  skirt.addColorStop(0.38, '#ffffffbd');
  skirt.addColorStop(0.84, '#ffffff0a');
  skirt.addColorStop(1, '#fff0');
  const edges = g.createLinearGradient(0, 0, 600, 0);
  edges.addColorStop(0, '#fff0');
  edges.addColorStop(0.048, '#fff');
  edges.addColorStop(0.952, '#fff');
  edges.addColorStop(1, '#fff0');
  g.globalCompositeOperation = 'destination-in';
  for (const mask of [skirt, edges]) {
    g.fillStyle = mask;
    g.fillRect(0, 174, 600, 390);
  }
  return sheet;
}

export function gleam(
  g: Context,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  opacity: number
) {
  if (opacity <= 0 || !w || !h) return;
  g.save();
  g.translate(x, y);
  g.scale(w, h);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  grad.addColorStop(0, color);
  grad.addColorStop(0.42, color + '74');
  grad.addColorStop(1, color + '00');
  g.fillStyle = grad;
  g.globalAlpha *= opacity;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

const voices = ['#ffa5d0', '#ffb296', '#9bdcff', '#ffbc73', '#fff7a2'];
const hands = [
  [-194, 24],
  [-72, 20],
  [53, 18],
  [187, 20],
];

/** Local units match the jacket. Optical motion is confined to the lighting. */
export function drawMiraiStage(g: Context, sheet: HTMLCanvasElement, t: number) {
  const curtain = ease(t / 100) * (1 - ease((t - 1430) / 218));
  if (!curtain) return;
  // Keep the table out of the faces, including both ends of the crossfade.
  // Fade the rear lighting independently so no filaments bleed through.
  g.save();
  g.globalAlpha *= curtain;
  g.translate(0, -93);
  // A soft shoulder avoids leaving a dark oval on light boards after the
  // figures recede. The centre stays opaque until the last part of the fade.
  g.scale(744, 340);
  const shade = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, '#171533');
  shade.addColorStop(0.5, '#171533');
  shade.addColorStop(0.61, '#171533e5');
  shade.addColorStop(0.84, '#17153337');
  shade.addColorStop(1, '#17153300');
  g.fillStyle = shade;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
  const reveal = ease((t - 100) / 245);
  const close = ease((t - 1195) / 308);
  const light = reveal * (1 - close);
  if (!light) return;
  g.save();
  g.globalAlpha *= light;
  g.save();
  g.globalAlpha *= ease((t - 295) / 140) * (1 - ease((t - 1060) / 135));
  g.globalCompositeOperation = 'screen';
  const spread = 0.82 + ease((t - 40) / 1100) * 0.22;
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 124;
    const color = voices[i];
    const ray = g.createLinearGradient(0, -300, 0, 72);
    ray.addColorStop(0, color + '00');
    ray.addColorStop(0.6, color + '21');
    ray.addColorStop(1, color + '03');
    g.fillStyle = ray;
    g.beginPath();
    g.moveTo(x * 0.42 - 17, 60);
    g.lineTo(x * 1.55 * spread - 82, -300);
    g.lineTo(x * 1.55 * spread + 82, -300);
    g.lineTo(x * 0.42 + 17, 60);
    g.fill();
    gleam(g, x, -94, 154, 176, color, 0.53);
  }
  // Broad curved lights and fine bright filaments continue beyond the print.
  const ribbon = g.createLinearGradient(-460, 0, 460, 0);
  ribbon.addColorStop(0, '#84adff00');
  ribbon.addColorStop(0.22, '#79ddffab');
  ribbon.addColorStop(0.52, '#fab4ef');
  ribbon.addColorStop(0.79, '#ffdc78c7');
  ribbon.addColorStop(1, '#ff8dba00');
  g.strokeStyle = ribbon;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    const u = -92 + 12 * i + 18 * spread;
    g.moveTo(-476, u - 95);
    g.bezierCurveTo(-280, u - 12, -210, u + 66, 0, u);
    g.bezierCurveTo(220, u - 76, 309, u - 28, 476, u - 108);
    g.save();
    g.globalAlpha *= 0.15;
    g.lineWidth = 14;
    g.stroke();
    g.restore();
    g.lineWidth = 1.3;
    g.stroke();
  }
  // A few soft out-of-focus lights on either wing instead of a full-screen emitter.
  for (let i = 0; i < 38; i++) {
    const seed = (i * 0.618034) % 1;
    const x = (i % 2 ? -1 : 1) * (168 + seed * 294);
    const y = 86 - ((i * 97 + t * (0.026 + 0.012 * seed)) % 300);
    const r = i % 6 === 0 ? 5 + seed * 5 : 0.85 + seed * 1.7;
    g.save();
    g.globalAlpha *= ease((y + 214) / 64) * ease((86 - y) / 60) * (r > 4 ? 0.19 : 0.68);
    g.fillStyle = voices[i % 5];
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  g.restore();
  g.drawImage(sheet, -300, -193);
  g.globalCompositeOperation = 'screen';
  for (const edge of [-1, 1]) {
    gleam(g, edge * 298, -8, 89, 160, edge < 0 ? '#ffc4ec' : '#ffefad', 0.56);
  }
  for (const [i, [x, y]] of hands.entries()) {
    const a = ease((t - 240 - i * 103) / 156) * (1 - ease((t - 618 - i * 103) / 270));
    if (!a) continue;
    gleam(g, x, y, 34, 29, voices[i], a * 0.79);
    gleam(g, x, y, 25, 2, '#fff7d2', a);
    gleam(g, x, y, 2, 14, '#ffffff', a);
  }
  gleam(g, 0, 80, 425, 62, '#ffbae4', 0.38);
  gleam(g, 0, 76, 396, 6, '#fff0cb', 0.65);
  g.restore();
}
