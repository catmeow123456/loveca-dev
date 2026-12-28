import type { CardEntranceProfile } from './cardEntranceProfiles';
import type { EffectImageCache } from './effectImageCache';

export const ENTRANCE_LOAD_TIMEOUT_MS = 2000;
/** The portrait and physical card must be ready. Decorations share their deadline, never extend it. */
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
  const decorations = new Set<HTMLImageElement>();
  let timer: ReturnType<typeof setTimeout>;
  let abort: () => void = () => {};
  let stopped = false;
  const abortError = () => new DOMException('Entrance cancelled', 'AbortError');
  const guard = () => {
    if (stopped || signal.aborted) throw abortError();
  };
  const load = async (url: string, required = true) => {
    guard();
    const warm = portraits?.ready(url);
    if (warm) return warm;
    const image = makeImage();
    pendingImages.push(image);
    if (!required) decorations.add(image);
    image.fetchPriority = required ? 'high' : 'low';
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    guard();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Empty entrance image');
    decorations.delete(image);
    return image;
  };
  const optional = async (art?: CardEntranceProfile['loadArt'], after?: Promise<unknown>) => {
    if (!art) return null;
    try {
      const { default: url } = await art();
      // A second full-size eye texture can starve the main portrait on a cold
      // connection. Resolve both URLs together, but give the portrait the link first.
      if (after) await after;
      return await load(url, false);
    } catch {
      // Missing scenery or eyes keep the intact portrait. Cancellation still wins.
      guard();
      return null;
    }
  };
  const deadline = new Promise<null>((resolve, reject) => {
    abort = () => reject(abortError());
    signal.addEventListener('abort', abort, { once: true });
    timer = setTimeout(() => resolve(null), ENTRANCE_LOAD_TIMEOUT_MS);
  });
  try {
    guard();
    const portrait = profile.loadArt().then(({ default: url }) => load(url));
    const required = Promise.all([
      portrait,
      cardUrl ? load(cardUrl) : Promise.resolve(null),
      Promise.all([...new Set(preludeCardUrls)].map((url) => load(url))),
    ]);
    const [faces, blink, backdrop] = await Promise.all([
      Promise.race([required, deadline]),
      Promise.race([optional(reduced ? undefined : profile.blink?.loadArt, portrait), deadline]),
      Promise.race([optional(!reduced && cardUrl ? profile.loadBackdrop : undefined), deadline]),
      typeof document === 'undefined'
        ? undefined
        : Promise.race([
            document.fonts.load('900 32px "Loveca Entrance"', profile.name).catch(() => {}),
            deadline,
          ]),
    ]);
    guard();
    if (!faces) throw new Error('Entrance asset timeout');
    // Late images must not appear partway through the shot. Never detach borrowed art.
    for (const image of decorations) image.removeAttribute('src');
    return { portrait: faces[0], card: faces[1], blink, backdrop };
  } catch (error) {
    for (const image of pendingImages) image.removeAttribute('src');
    throw error;
  } finally {
    stopped = true;
    clearTimeout(timer!);
    signal.removeEventListener('abort', abort);
  }
}
