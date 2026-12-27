import type { CardEntranceProfile } from './cardEntranceProfiles';
import type { EffectImageCache } from './effectImageCache';

export const ENTRANCE_LOAD_TIMEOUT_MS = 2000;
/** A ready portrait can be borrowed. Cold requests keep the original deadline and abort path. */
export async function prepareEntranceAssets(
  profile: CardEntranceProfile,
  cardUrl: string | null,
  signal: AbortSignal,
  makeImage: () => HTMLImageElement = () => new Image(),
  preludeCardUrls: readonly string[] = [],
  portraits?: EffectImageCache,
  reduced = false
): Promise<{
  portrait: HTMLImageElement;
  card: HTMLImageElement | null;
  blink: HTMLImageElement | null;
  backdrop: HTMLImageElement | null;
}> {
  const pendingImages: HTMLImageElement[] = [];
  let timer: ReturnType<typeof setTimeout>;
  let abort: () => void = () => {};
  let stopped = false;
  const abortError = () => new DOMException('Entrance cancelled', 'AbortError');
  const guard = () => {
    if (stopped || signal.aborted) throw abortError();
  };
  const load = async (url: string) => {
    guard();
    const warm = portraits?.ready(url);
    if (warm) return warm;
    const image = makeImage();
    pendingImages.push(image);
    image.src = url;
    await image.decode();
    guard();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Empty entrance image');
    return image;
  };
  const optional = async (art?: CardEntranceProfile['loadArt']) => {
    if (!art) return null;
    try {
      const { default: url } = await art();
      return await load(url);
    } catch {
      // A missing eye patch or scene keeps the original portrait. Cancellation
      // and the common preparation deadline still end this presentation.
      guard();
      return null;
    }
  };
  const interrupted = new Promise<never>((_, reject) => {
    abort = () => reject(abortError());
    signal.addEventListener('abort', abort, { once: true });
    timer = setTimeout(() => reject(new Error('Entrance asset timeout')), ENTRANCE_LOAD_TIMEOUT_MS);
  });
  try {
    guard();
    return await Promise.race([
      Promise.all([
        profile.loadArt().then(({ default: url }) => load(url)),
        cardUrl ? load(cardUrl) : Promise.resolve(null),
        optional(reduced ? undefined : profile.blink?.loadArt),
        optional(!reduced && cardUrl ? profile.loadBackdrop : undefined),
        // Prelude faces and backs share the same cancellable decode deadline.
        Promise.all([...new Set(preludeCardUrls)].map(load)),
        // Share the existing preparation deadline; a missing font keeps a readable fallback.
        typeof document === 'undefined'
          ? Promise.resolve()
          : document.fonts.load('900 32px "Loveca Entrance"', profile.name).catch(() => {}),
      ]).then(([portrait, card, blink, backdrop]) => ({ portrait, card, blink, backdrop })),
      interrupted,
    ]);
  } catch (error) {
    for (const image of pendingImages) image.removeAttribute('src');
    throw error;
  } finally {
    stopped = true;
    clearTimeout(timer!);
    signal.removeEventListener('abort', abort);
  }
}
