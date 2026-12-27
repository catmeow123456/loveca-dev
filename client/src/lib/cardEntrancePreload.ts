import type { CardEntranceProfile } from './cardEntranceProfiles';
import type { EffectImageCache } from './effectImageCache';
import type { EntranceLoadingPlan } from './entranceLoadingPlan';

// Background preparation gets time to finish on slow links; playback keeps its own short deadline.
export const ENTRANCE_PRELOAD_TIMEOUT_MS = 120_000;
const pendingImages = new Map<string, Promise<boolean>>();
const FIRST_DEFERRED_MS = 5000;
const BETWEEN_DEFERRED_MS = 2500;

/** Keep only in-flight downloads. HTTP/SW caches retain files, not a permanent decoded-image map. */
function preloadImage(url: string): Promise<boolean> {
  const pending = pendingImages.get(url);
  if (pending) return pending;

  const work = new Promise<boolean>((resolve) => {
    const image = new Image();
    image.fetchPriority = 'low';
    image.decoding = 'async';
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      image.removeAttribute('src');
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), ENTRANCE_PRELOAD_TIMEOUT_MS);
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.src = url;
  }).finally(() => pendingImages.delete(url));
  pendingImages.set(url, work);
  return work;
}

/**
 * One profile at a time (portrait, optional eyes and shared scenery). Never gates a game command or playback.
 * Stop queues on disable/leave, but let the current bounded downloads finish for later games.
 * A presentation's abort must not cancel this separate Image consumer of the same cached URL.
 */
export function preloadEntranceProfiles(
  profiles: readonly CardEntranceProfile[],
  reduced = false,
  work?: {
    plan: EntranceLoadingPlan;
    portraits: EffectImageCache;
    downloaded: Set<CardEntranceProfile['loadArt']>;
    prepare?: (
      profile: CardEntranceProfile,
      image: HTMLImageElement,
      blink: HTMLImageElement | null
    ) => void;
  }
): () => void {
  let stopped = false;
  let delay: ReturnType<typeof setTimeout> | undefined;
  const requested = new Set<string>();
  const registered = new Map(profiles.map((profile) => [profile.id, profile]));
  const unique = work
    ? [...work.plan.immediate, ...work.plan.later].flatMap((id) => {
        const profile = registered.get(id);
        if (!profile) return [];
        // Rebuilding the plan after a play must not charge another 2.5 s for
        // each deferred image that was already fetched in this match.
        if (
          work.plan.later.includes(id) &&
          work.downloaded.has(profile.loadArt) &&
          (reduced || !profile.blink || work.downloaded.has(profile.blink.loadArt)) &&
          (reduced || !profile.loadBackdrop || work.downloaded.has(profile.loadBackdrop))
        )
          return [];
        return [profile];
      })
    : [...registered.values()];
  const load = async (
    importArt: CardEntranceProfile['loadArt'],
    decode: boolean
  ): Promise<HTMLImageElement | undefined> => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!decode && work?.downloaded.has(importArt)) return;
      const asset = await Promise.race([
        importArt(),
        new Promise<undefined>((resolve) => {
          timeout = setTimeout(() => resolve(undefined), ENTRANCE_PRELOAD_TIMEOUT_MS);
        }),
      ]);
      if (!asset || stopped) return;
      const url = asset.default;
      if (requested.has(url)) return;
      requested.add(url);
      if (work && decode) {
        const image = await work.portraits.warm(url);
        if (!stopped) work.downloaded.add(importArt);
        return image;
      }
      if ((await preloadImage(url)) && !stopped) work?.downloaded.add(importArt);
      return undefined;
    } finally {
      clearTimeout(timeout);
    }
  };
  // Yield initial board work; there is deliberately no loading screen or awaited readiness gate.
  const timer = setTimeout(() => {
    if (stopped || !unique.length) return;
    void document.fonts
      .load('900 32px "Loveca Entrance"', unique.map((profile) => profile.name).join(''))
      .catch(() => {});
    let delayed = false;
    const advance = async () => {
      while (!stopped && unique.length) {
        const profile = unique.shift()!;
        const decode = !!work?.plan.decode.includes(profile.id);
        // Failure of one asset cannot prevent the other profiles from being warmed.
        const [portrait, blink] = await Promise.allSettled([
          load(profile.loadArt, decode),
          !reduced && profile.blink ? load(profile.blink.loadArt, decode) : undefined,
          !reduced && profile.loadBackdrop ? load(profile.loadBackdrop, false) : undefined,
        ]);
        if (
          !stopped &&
          !reduced &&
          work?.prepare &&
          work.plan.decode[0] === profile.id &&
          portrait?.status === 'fulfilled' &&
          portrait.value
        ) {
          try {
            work.prepare(
              profile,
              portrait.value,
              blink?.status === 'fulfilled' ? (blink.value ?? null) : null
            );
          } catch {
            // GPU preparation is optional. Continue downloading the remaining profiles.
          }
        }
        if (!stopped && unique.length && work?.plan.later.includes(unique[0]!.id)) {
          delay = setTimeout(advance, delayed ? BETWEEN_DEFERRED_MS : FIRST_DEFERRED_MS);
          delayed = true;
          return;
        }
      }
    };
    void advance();
  }, 0);
  return () => {
    stopped = true;
    clearTimeout(timer);
    clearTimeout(delay);
  };
}
