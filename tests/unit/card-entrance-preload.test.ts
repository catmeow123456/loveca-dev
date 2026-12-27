import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  preloadEntranceProfiles,
  ENTRANCE_PRELOAD_TIMEOUT_MS,
} from '../../client/src/lib/cardEntrancePreload';
import { cardEntranceProfiles } from '../../client/src/lib/cardEntranceProfiles';
import { EffectImageCache } from '../../client/src/lib/effectImageCache';

type Download = (typeof cardEntranceProfiles)[number]['loadArt'];

class FakeImage {
  naturalWidth = 1061;
  naturalHeight = 1483;
  decode = vi.fn(async () => {});
  static images: FakeImage[] = [];
  src = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  removeAttribute = vi.fn();
  constructor() {
    FakeImage.images.push(this);
  }
}
const profile = (id: string, blink = true) => ({
  ...cardEntranceProfiles[0]!,
  // Fake profiles choose their own scenery, independently of the first real registration.
  loadBackdrop: undefined,
  id,
  loadArt: vi.fn(() => Promise.resolve({ default: `${id}.png` })),
  blink: blink
    ? {
        ...cardEntranceProfiles[0]!.blink!,
        loadArt: vi.fn(() => Promise.resolve({ default: `${id}-eyes.png` })),
      }
    : undefined,
});
const settleImages = () => FakeImage.images.forEach((image) => image.onload?.());

beforeEach(() => {
  vi.useFakeTimers();
  FakeImage.images = [];
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal('document', { fonts: { load: vi.fn(() => Promise.resolve([])) } });
});
afterEach(async () => {
  settleImages();
  await vi.runAllTimersAsync();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('nonblocking entrance preload', () => {
  it('starts asynchronously, deduplicates profiles and loads only one portrait/eyes pair at a time', async () => {
    const first = profile('first'),
      second = profile('second', false);
    const stop = preloadEntranceProfiles([first, first, second]);
    expect(first.loadArt).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeImage.images.map((image) => image.src)).toEqual(['first.png', 'first-eyes.png']);
    expect(second.loadArt).not.toHaveBeenCalled();
    // Background work is independent of the 2 second playback preparation deadline.
    await vi.advanceTimersByTimeAsync(3000);
    expect(FakeImage.images[0]!.removeAttribute).not.toHaveBeenCalled();
    settleImages();
    await vi.advanceTimersByTimeAsync(0);
    expect(first.loadArt).toHaveBeenCalledTimes(1);
    expect(FakeImage.images.at(-1)!.src).toBe('second.png');
    stop();
  });

  it('orders a viewer plan, borrows only decoded candidates and cancels the delayed batch', async () => {
    const portraits = new EffectImageCache();
    const downloaded = new Set<Download>();
    const first = profile('own'),
      later = profile('later'),
      other = profile('other');
    const plan = { immediate: ['own'], later: ['later'], decode: ['own'] };
    const stop = preloadEntranceProfiles([other, later, first], false, {
      plan,
      portraits,
      downloaded,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(portraits.ready('own.png')).toBe(FakeImage.images[0]);
    expect(portraits.ready('own-eyes.png')).toBe(FakeImage.images[1]);
    expect([...downloaded]).toEqual([first.loadArt, first.blink!.loadArt]);
    expect(other.loadArt).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4999);
    expect(later.loadArt).not.toHaveBeenCalled();
    stop();
    await vi.advanceTimersByTimeAsync(3000);
    expect(later.loadArt).not.toHaveBeenCalled();
    portraits.clear();
    expect(portraits.ready('own.png')).toBeUndefined();
  });
  it('continues the batch when a foreground candidate cannot allocate a standby renderer', async () => {
    const a = profile('a');
    const b = profile('b', false);
    const portraits = new EffectImageCache();
    const prepare = vi.fn(() => {
      throw new Error('no context');
    });
    const stop = preloadEntranceProfiles([a, b], false, {
      plan: { immediate: ['a', 'b'], decode: ['a'], later: [] },
      downloaded: new Set(),
      portraits,
      prepare,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(prepare).toHaveBeenCalledWith(
      a,
      portraits.ready('a.png'),
      portraits.ready('a-eyes.png')
    );
    expect(FakeImage.images.at(-1)!.src).toBe('b.png');
    stop();
    portraits.clear();
  });

  it('spaces lower-priority transfers, skips eyes in reduced motion and retries failed images', async () => {
    const work = {
      plan: { immediate: ['a'], later: ['b', 'c'], decode: [] },
      portraits: new EffectImageCache(),
      downloaded: new Set<Download>(),
    };
    const batch = [profile('a'), profile('b'), profile('c')];
    const stop = preloadEntranceProfiles(batch, true, work);
    await vi.advanceTimersByTimeAsync(0);
    FakeImage.images[0]!.onerror!();
    await vi.advanceTimersByTimeAsync(5000);
    expect(FakeImage.images.map((i) => i.src)).toEqual(['a.png', 'b.png']);
    settleImages();
    await vi.advanceTimersByTimeAsync(2499);
    expect(FakeImage.images).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    settleImages();
    await vi.advanceTimersByTimeAsync(0);
    expect([...work.downloaded]).toEqual([batch[1]!.loadArt, batch[2]!.loadArt]);
    stop();
    const again = preloadEntranceProfiles([...batch, profile('d')], true, {
      ...work,
      plan: { ...work.plan, later: ['b', 'c', 'd'] },
    });
    await vi.advanceTimersByTimeAsync(0);
    settleImages();
    await vi.advanceTimersByTimeAsync(5000);
    expect(FakeImage.images.map((i) => i.src)).toEqual([
      'a.png',
      'b.png',
      'c.png',
      'a.png',
      'd.png',
    ]);
    expect(FakeImage.images.every((i) => !i.decode.mock.calls.length)).toBe(true);
    again();
  });

  it('reuses a background across viewer plans and never lends it as a blink frame', async () => {
    const loadBackdrop = vi.fn(() => Promise.resolve({ default: 'bay.webp' }));
    const profiles = ['nico', 'hanayo', 'nozomi'].map((id) => ({
      ...profile(id, false),
      loadBackdrop,
    }));
    const portraits = new EffectImageCache();
    const downloaded = new Set<Download>();
    const prepare = vi.fn();
    const start = (own: string) =>
      preloadEntranceProfiles(profiles, false, {
        plan: { immediate: [own], later: [], decode: [own] },
        portraits,
        downloaded,
        prepare,
      });
    for (const p of profiles) {
      const stop = start(p.id);
      await vi.advanceTimersByTimeAsync(0);
      settleImages();
      await vi.advanceTimersByTimeAsync(0);
      expect(prepare).toHaveBeenLastCalledWith(p, portraits.ready(p.id + '.png'), null);
      stop();
    }
    expect(loadBackdrop).toHaveBeenCalledTimes(1);
    expect(FakeImage.images.filter((i) => i.src === 'bay.webp')).toHaveLength(1);
    expect(portraits.ready('bay.webp')).toBeUndefined();
  });
  it.each([false, true])(
    'warms shared scenery only once and only in full motion (reduced=%s)',
    async (reduced) => {
      const loadBackdrop = vi.fn(() => Promise.resolve({ default: 'stadium.png' }));
      const profiles = ['dia', 'ruby'].map((id) => ({ ...profile(id, false), loadBackdrop }));
      const stop = preloadEntranceProfiles(profiles, reduced);
      await vi.advanceTimersByTimeAsync(0);
      settleImages();
      await vi.advanceTimersByTimeAsync(0);
      expect(FakeImage.images.map((image) => image.src)).toEqual(
        reduced ? ['dia.png', 'ruby.png'] : ['dia.png', 'stadium.png', 'ruby.png']
      );
      if (reduced) expect(loadBackdrop).not.toHaveBeenCalled();
      stop();
    }
  );

  it('shares in-flight URLs between matches, lets them finish on leave and stops the old queue', async () => {
    const first = profile('shared'),
      second = profile('never');
    const stop = preloadEntranceProfiles([first, second]);
    await vi.advanceTimersByTimeAsync(0);
    stop();
    const stopNext = preloadEntranceProfiles([first]);
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeImage.images).toHaveLength(2);
    expect(FakeImage.images.every((image) => image.removeAttribute.mock.calls.length === 0)).toBe(
      true
    );
    settleImages();
    await vi.advanceTimersByTimeAsync(0);
    expect(second.loadArt).not.toHaveBeenCalled();
    expect(FakeImage.images.every((image) => image.onload === null && image.onerror === null)).toBe(
      true
    );
    stopNext();
  });

  it('continues after image/import failures and retries failed URLs in another game', async () => {
    const broken = profile('broken'),
      next = profile('after-error', false);
    broken.blink!.loadArt.mockRejectedValue(new Error('missing module'));
    const stop = preloadEntranceProfiles([broken, next]);
    await vi.advanceTimersByTimeAsync(0);
    FakeImage.images[0]!.onerror!();
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeImage.images.at(-1)!.src).toBe('after-error.png');
    stop();
    const stopRetry = preloadEntranceProfiles([broken]);
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeImage.images.filter((image) => image.src === 'broken.png')).toHaveLength(2);
    stopRetry();
  });

  it('releases stalled image requests and proceeds without blocking on the font', async () => {
    globalThis.document.fonts.load = vi.fn(() => new Promise<FontFace[]>(() => {}));
    const stop = preloadEntranceProfiles([
      profile('stalled', false),
      profile('after-timeout', false),
    ]);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(ENTRANCE_PRELOAD_TIMEOUT_MS);
    expect(FakeImage.images[0]!.removeAttribute).toHaveBeenCalledWith('src');
    expect(FakeImage.images.at(-1)!.src).toBe('after-timeout.png');
    stop();
  });

  it('does not download after cancellation before the timer or a delayed module resolves', async () => {
    const first = profile('not-started');
    preloadEntranceProfiles([first])();
    await vi.advanceTimersByTimeAsync(0);
    expect(first.loadArt).not.toHaveBeenCalled();
    let resolve!: (value: { default: string }) => void;
    const delayed = profile('delayed', false);
    delayed.loadArt.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    const stop = preloadEntranceProfiles([delayed]);
    await vi.advanceTimersByTimeAsync(0);
    stop();
    resolve({ default: 'late.png' });
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeImage.images).toHaveLength(0);
  });

  it('moves past a stalled import and ignores its late result', async () => {
    let resolve!: (value: { default: string }) => void;
    const delayed = profile('stalled-import', false);
    delayed.loadArt.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    const stop = preloadEntranceProfiles([delayed, profile('after-import-timeout', false)]);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(ENTRANCE_PRELOAD_TIMEOUT_MS);
    expect(FakeImage.images.map((image) => image.src)).toEqual(['after-import-timeout.png']);
    resolve({ default: 'too-late.png' });
    await vi.advanceTimersByTimeAsync(0);
    expect(FakeImage.images).toHaveLength(1);
    stop();
  });
});
