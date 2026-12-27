import { EFFECT_ASSET_CACHE } from './effectAssetPolicy';

export const EFFECT_LOADING_KEY = 'loveca-battle-effect-loading';
export type EffectLoadingMode = 'smart' | 'save';

export function readEffectLoadingMode(): EffectLoadingMode {
  try {
    if (localStorage.getItem(EFFECT_LOADING_KEY) === 'save') return 'save';
  } catch {
    // A locked-down browser can still change the setting for this board.
  }
  return 'smart';
}

export function writeEffectLoadingMode(mode: EffectLoadingMode) {
  try {
    localStorage.setItem(EFFECT_LOADING_KEY, mode);
  } catch {
    // React owns the live preference even when storage is unavailable.
  }
}

export interface EffectStorageUsage {
  count: number;
  bytes: number;
}

/** Count payloads in our own cache, not the origin's estimated storage or JS heap. */
export async function readEffectStorage(
  storage: CacheStorage,
  sizes = new Map<string, number>()
): Promise<EffectStorageUsage> {
  const usage = { count: 0, bytes: 0 };
  if (!(await storage.has(EFFECT_ASSET_CACHE))) return usage;
  const cache = await storage.open(EFFECT_ASSET_CACHE);
  for (const request of await cache.keys()) {
    // Content-hashed names are immutable. Reopening the menu starts a fresh scan.
    const known = sizes.get(request.url);
    if (known !== undefined) {
      usage.bytes += known;
      usage.count++;
      continue;
    }
    const response = await cache.match(request);
    if (!response?.ok) continue;
    const length = Number(response.headers.get('content-length'));
    // Omit stale entries removed between keys() and match(). Read at most one body at a time.
    const bytes =
      length > 0 && !response.headers.has('content-encoding')
        ? length
        : (await response.blob()).size;
    sizes.set(request.url, bytes);
    usage.bytes += bytes;
    usage.count++;
  }
  return usage;
}

export async function clearEffectStorage(storage: CacheStorage) {
  try {
    if (typeof navigator !== 'undefined')
      navigator.serviceWorker?.controller?.postMessage('loveca:clear-effect-cache');
  } catch {
    // CacheStorage can still be available when service workers are restricted.
  }
  await storage.delete(EFFECT_ASSET_CACHE);
}
