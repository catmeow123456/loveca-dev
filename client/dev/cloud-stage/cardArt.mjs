import { readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

// Read the existing public image bucket setting only. The browser never
// chooses a host and no request headers, cookies or deck data are forwarded.
export function imageOrigin(repo) {
  try {
    const config = path.resolve(repo, '../local-tools/loveca-effect-env/image-origin.json');
    const url = new URL(JSON.parse(readFileSync(config, 'utf8')).origin);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^\/loveca-cards\/?$/.test(url.pathname)
    )
      return null;
    return url.origin + '/loveca-cards';
  } catch {
    return null; // The self-contained practice positions also work without the shared workspace.
  }
}

// Only an exported basename can become a public object key. Do not use a
// supplied URL, user-provided deck field, or the query string for this path.
export function imageStem(filename) {
  return typeof filename === 'string' && /^[a-z0-9_!+＋-]+\.(webp|png|jpe?g)$/i.test(filename)
    ? path.parse(filename).name
    : null;
}

const maxBytes = 3 * 1024 * 1024;
async function readPublicWebp(origin, size, stem) {
  const response = await fetch(origin + '/' + size + '/' + encodeURIComponent(stem) + '.webp', {
    signal: AbortSignal.timeout(2600),
    redirect: 'error',
    credentials: 'omit',
    headers: { Accept: 'image/webp' },
  });
  const type = response.headers.get('content-type')?.split(';')[0].trim();
  if (
    !response.ok ||
    type !== 'image/webp' ||
    !response.body ||
    Number(response.headers.get('content-length')) > maxBytes
  ) {
    await response.body?.cancel();
    return null;
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > maxBytes) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

async function texture(input, size, fromBucket) {
  const asset = sharp(input, { limitInputPixels: fromBucket ? 3_000_000 : 16_000_000 });
  const { width, height, format } = await asset.metadata();
  if (!width || !height || (fromBucket && format !== 'webp')) return null;
  // The common renderer expects portrait textures, even for LIVE. It rotates
  // a song on the table. The bucket usually already has the right orientation.
  if (fromBucket && width < height) {
    // A truncated WebP can have a readable header. Verify the pixels before
    // caching the original compressed bytes without another lossy encoding.
    await asset.raw().toBuffer();
    return input;
  }
  return asset
    .rotate(width > height ? 90 : 0)
    .resize({ width: { thumb: 160, medium: 450, large: 720 }[size], withoutEnlargement: true })
    .webp({ quality: 90 })
    .toBuffer();
}

export async function loadPrint(origin, print, size) {
  if (!print.stage && origin && print.stem) {
    try {
      const bytes = await readPublicWebp(origin, size, print.stem);
      const data = bytes && (await texture(bytes, size, true));
      if (data) return { data, source: 'public' };
    } catch {
      // A timeout, bad image or offline connection must not interrupt a game.
    }
  }
  if (print.art) {
    try {
      const data = await texture(print.art, size, false);
      if (data) return { data, source: print.stage ? 'stage' : 'local' };
    } catch {
      // The optional shared image folder may have moved since indexing.
    }
  }
  return null;
}
