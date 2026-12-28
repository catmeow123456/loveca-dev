import coreUrl from './impact-textures/Particle02.png';
import rayUrl from './impact-textures/Line6.png';
import fleckUrl from './impact-textures/Particle01.png';
import ringUrl from './impact-textures/Shock_wave_ring0011.png';

export interface LandingImpactTextures {
  core: HTMLCanvasElement;
  ray: HTMLCanvasElement;
  fleck: HTMLCanvasElement;
  ring: HTMLCanvasElement;
}

// These tiny shared textures are optional decoration. Decode on idle or during the portrait;
// they must never extend the entrance clock or the authority's acknowledgement.
let prepared: Promise<LandingImpactTextures | null> | undefined;
export function prepareLandingImpactTextures(): Promise<LandingImpactTextures | null> {
  if (prepared) return prepared;
  prepared = Promise.all([
    prepareSprite(coreUrl, [231, 240, 255]),
    prepareSprite(rayUrl, [178, 210, 255]),
    prepareSprite(fleckUrl, [218, 229, 255]),
    prepareRingSprite(),
  ])
    .then(([core, ray, fleck, ring]) => ({ core, ray, fleck, ring }))
    .catch(() => {
      prepared = undefined;
      return null;
    });
  return prepared;
}

async function prepareSprite(url: string, tint: [number, number, number]) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  // These tiny sprites are read back immediately for tinting. A GPU upload and
  // synchronous readback here would compete with the portrait on slow devices.
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !canvas.width || !canvas.height) throw new Error('Impact texture unavailable');
  ctx.drawImage(image, 0, 0);
  // Original CC0 sprites store luminosity on opaque black, for additive blending.
  // Convert luminosity to alpha once so transparent regions never paint black boxes.
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const light = Math.max(pixels.data[i]!, pixels.data[i + 1]!, pixels.data[i + 2]!);
    pixels.data[i + 3] = Math.round((pixels.data[i + 3]! * light) / 255);
    pixels.data[i] = tint[0];
    pixels.data[i + 1] = tint[1];
    pixels.data[i + 2] = tint[2];
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

async function prepareRingSprite() {
  // Effekseer's ring texture is a strip: its bright top is the outward edge,
  // the uneven fading tail points inward. Wrap it once during preparation.
  const strip = await prepareSprite(ringUrl, [182, 212, 255]);
  const source = strip.getContext('2d')!.getImageData(0, 0, strip.width, strip.height);
  const ring = document.createElement('canvas');
  ring.width = ring.height = 512;
  const ctx = ring.getContext('2d');
  if (!ctx) throw new Error('Impact ring unavailable');
  const pixels = ctx.createImageData(ring.width, ring.height);
  // Copy complete RGBA pixels without creating a typed-array view for every texel.
  const from = new Uint32Array(source.data.buffer);
  const to = new Uint32Array(pixels.data.buffer);
  const center = ring.width / 2;
  const outer = center - 8;
  const thickness = outer * 0.16;
  const innerSquared = (outer - thickness) ** 2;
  // This optional texture lands well after the portrait. A cold Math.atan2
  // loop over the entire annulus must not monopolise the opening frame.
  let slice = performance.now();
  for (let y = 0; y < ring.height; y++) {
    if (y % 16 === 0 && performance.now() - slice >= 2) {
      await new Promise(requestAnimationFrame);
      slice = performance.now();
    }
    const dy = y + 0.5 - center;
    for (let x = 0; x < ring.width; x++) {
      const dx = x + 0.5 - center;
      const squared = dx * dx + dy * dy;
      if (squared > outer * outer || squared < innerSquared) continue;
      const radius = Math.sqrt(squared);
      const turn = Math.atan2(dy, dx) / (Math.PI * 2) + 0.5;
      const sx = Math.floor(turn * strip.width * 4) % strip.width;
      const sy = Math.min(
        strip.height - 1,
        Math.floor(((outer - radius) / thickness) * strip.height)
      );
      to[y * ring.width + x] = from[sy * strip.width + sx]!;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return ring;
}
