import {
  clamp,
  dot,
  ease,
  fade,
  filament,
  glint,
  light,
  mix,
  point,
  pulse,
  rand,
  rounded,
  shaft,
  stroke,
  type Box,
  type Ink,
} from './paint';

type Rect = { x: number; y: number; width: number; height: number };
const amber = '#ffab38',
  cream = '#fff0b2';

/** All positions stay in the judgment drawer. Its strip is already scrolling
 * to the new cards. Follow the same scroll and the same flip clock. */
export function ticketLights(
  c: Ink,
  strip: Rect,
  stub: Rect,
  image: HTMLImageElement,
  lamps: readonly (Box & { delay: number })[],
  scroll: number,
  time: number,
  emerge: number
) {
  const w = stub.width,
    h = stub.height;
  const edge = strip.x + strip.width;
  const ox = Math.max(strip.x + w * 0.55, Math.min(edge - w * 0.55, stub.x + w / 2));
  const bottom = stub.y + h - 1;
  const q = ease(time, 12, 146);
  c.save();
  c.beginPath();
  c.roundRect(strip.x + 1, strip.y + 1, strip.width - 2, strip.height - 2, 4);
  c.clip();
  if (time < 160 && image.complete && image.naturalWidth) {
    // The perforations, foil and paper all turn in the same local space.
    c.save();
    c.translate(ox - q * w * 0.59, stub.y + h * (0.5 - 0.47 * q));
    c.rotate(-q * 0.34);
    c.scale(1 - q * 0.43, 1 - q * 0.43);
    c.globalAlpha = 1 - ease(time, 82, 157);
    const box = { x: 0, y: 0, w, h };
    light(c, box, w * 1.4, h, amber, 0.9);
    rounded(c, box);
    c.save();
    c.clip();
    c.drawImage(image, -w / 2, -h / 2, w, h);
    const shine = c.createLinearGradient(-w * 0.6, -h * 0.4, w * 0.6, h * 0.4);
    shine.addColorStop(0, '#fa801600');
    shine.addColorStop(0.38, '#fff2c344');
    shine.addColorStop(0.5, '#fffde5cf');
    shine.addColorStop(0.62, '#ffdb5224');
    shine.addColorStop(1, '#ffa74190');
    c.fillStyle = shine;
    c.fillRect(-w / 2, -h / 2, w, h);
    c.fillStyle = '#ffcb56';
    c.fillRect(-w / 2, h * 0.32, w, h * 0.18);
    for (let i = 0; i <= 13; i++) {
      const x = w * (i / 13 - 0.5);
      dot(c, x, h * 0.32, i % 13 ? 1.22 : 4, '#512b13', 0.9);
      if (i % 13) dot(c, x, h * 0.32 + 1, 1.1, cream);
    }
    c.restore();
    rounded(c, box);
    stroke(c, amber, 4, 0.84);
    stroke(c, '#fff7d9', 1.5);
    glint(c, point(w * (ease(time, 0, 76) - 0.5), h * 0.32), w * 0.25, amber);
    c.restore();
  }
  const last = lamps[lamps.length - 1];
  const lineEnd = last.x - scroll + last.w * 0.47;
  const a = fade(time, 13, 72, emerge + last.delay + 97, emerge + last.delay + 300);
  const path = (t: number) =>
    point(
      mix(ox - w * 0.29, lineEnd, t),
      bottom - h * 0.16 * (1 - ease(t, 0, 0.48)) - h * 0.19 * Math.sin(Math.PI * t) * (1 - t)
    );
  const head = clamp((time - 9) / (emerge + last.delay));
  filament(c, path, head, 1, amber, 1.9, a);
  glint(
    c,
    path(head),
    w * 0.18,
    cream,
    a * (1 - ease(time, emerge + last.delay, emerge + last.delay + 45))
  );
  for (const lamp of lamps) {
    const x = lamp.x - scroll;
    if (x < strip.x - w || x > edge + w) continue;
    const dt = time - lamp.delay - emerge;
    const glow = fade(dt, -65, -18, 92, 292);
    if (glow <= 0) continue;
    const flash = pulse(dt, 7, 42);
    const p = point(x, lamp.y + lamp.h * 0.488);
    const y = p.y - lamp.h * (0.74 + 0.48 * flash);
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const sign of [-1, 1])
      shaft(c, p, point(x + sign * w * (0.12 + 0.22 * flash), y), w * 0.59, amber, glow * 0.46);
    light(c, p, w * 0.93, h * 0.37, amber, 0.73 * glow);
    light(c, p, w * 0.75, 4, cream, glow);
    glint(c, p, w * (0.11 + 0.2 * flash), cream, glow);
    for (let i = 0; i < 13; i++) {
      const age = (dt + 53 - 39 * rand(i)) / 321;
      if (age < 0 || age > 1) continue;
      dot(
        c,
        x + (rand(i + 57) - 0.5) * w * (0.26 + 0.74 * age),
        p.y - h * age * (0.3 + 0.6 * rand(i + 17)),
        0.55 + 1.08 * rand(i + 23),
        cream,
        glow * (1 - age)
      );
    }
    c.restore();
  }
  c.restore();
}
