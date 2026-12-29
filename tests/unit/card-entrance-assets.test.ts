import {
  entranceCards,
  isEntranceCard,
  collectEntranceAssetIds,
} from '../../src/shared/card-entrance';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  prepareEntranceAssets,
  ENTRANCE_LOAD_TIMEOUT_MS,
} from '../../client/src/lib/cardEntranceAssets';
import {
  cardEntranceProfiles,
  defineEntranceProfiles,
  getCardEntranceProfile,
} from '../../client/src/lib/cardEntranceProfiles';
import {
  entranceTimeline as t,
  entrancePortraitFrame,
  entranceRemaining,
} from '../../client/src/lib/cardEntranceTimeline';
import { EffectImageCache } from '../../client/src/lib/effectImageCache';
// Explicitly exercise the no-eye-art path; registrations may gain blinking later.
const plainProfile = { ...cardEntranceProfiles[0]!, blink: undefined, loadBackdrop: undefined };
const art = (url: string) => () => Promise.resolve({ default: url });
type Ready = (assets: Awaited<ReturnType<typeof prepareEntranceAssets>>) => void;
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function imageFactory() {
  const images: {
    src: string;
    decode: ReturnType<typeof vi.fn>;
    removeAttribute: ReturnType<typeof vi.fn>;
    naturalWidth: number;
    naturalHeight: number;
    gate: ReturnType<typeof deferred<void>>;
  }[] = [];
  const make = () => {
    const gate = deferred<void>();
    const image = {
      src: '',
      naturalWidth: 1061,
      naturalHeight: 1483,
      gate,
      decode: vi.fn(() => gate.promise),
      removeAttribute: vi.fn(),
    };
    images.push(image);
    return image as unknown as HTMLImageElement;
  };
  return { images, make };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe('entrance registration and resources', () => {
  it('validates unique identities and resolves every registered asset and rarity', async () => {
    expect(cardEntranceProfiles.map((p) => p.baseCode).sort()).toEqual(
      Object.values(entranceCards).sort()
    );
    const first = cardEntranceProfiles[0]!;
    expect(() => defineEntranceProfiles([first, { ...first, id: 'another' }])).toThrow();
    expect(() => defineEntranceProfiles([first, { ...first, baseCode: 'OTHER' }])).toThrow();
    for (const p of cardEntranceProfiles) {
      expect(getCardEntranceProfile(`${p.baseCode}-SEC`)).toBe(p);
      if (p.baseCode !== entranceCards.natsumi && p.baseCode !== entranceCards['izumi-bp9'])
        expect(getCardEntranceProfile(`${p.baseCode}-FUTURE`)).toBe(p);
      expect(getCardEntranceProfile(`${p.baseCode}0-PP`)).toBeUndefined();
      expect((await p.loadArt()).default).toMatch(/\.(?:png|webp)(?:\?|$)/);
      if (p.blink) expect((await p.blink.loadArt()).default).toMatch(/\.png(?:\?|$)/);
      if (p.loadBackdrop)
        expect((await p.loadBackdrop()).default).toMatch(/\.(?:png|webp)(?:\?|$)/);
    }
  });
  it('reuses ready art, skips reduced eye imports and leaves a borrowed portrait intact on abort', async () => {
    const { images, make } = imageFactory();
    const cache = new EffectImageCache(make);
    const profile = cardEntranceProfiles.find((p) => p.id === 'kanata')!;
    const url = (await profile.loadArt()).default;
    const preloaded = cache.warm(url);
    images[0]!.gate.resolve();
    const art = await preloaded;
    const eye = vi.fn(profile.blink!.loadArt);
    const reduced = await prepareEntranceAssets(
      { ...profile, blink: { ...profile.blink!, loadArt: eye } },
      null,
      new AbortController().signal,
      make,
      [],
      cache,
      true
    );
    expect(reduced).toEqual({ portrait: art, card: null, blink: null, backdrop: null });
    expect(eye).not.toHaveBeenCalled();
    expect(images).toHaveLength(1);
    const controller = new AbortController();
    const foreground = prepareEntranceAssets(
      { ...profile, blink: undefined },
      'card',
      controller.signal,
      make,
      [],
      cache
    );
    controller.abort();
    await expect(foreground).rejects.toMatchObject({ name: 'AbortError' });
    expect(cache.ready(url)).toBe(art);
    expect(images[0]!.removeAttribute).not.toHaveBeenCalled();
    expect(images[1]!.removeAttribute).toHaveBeenCalledWith('src');
    cache.clear();
  });
  it.each(['natsumi', 'izumi-bp9'] as const)(
    'keeps BP9 %s SEC-only in authority, preload and the stage lookup',
    (id) => {
      const base = entranceCards[id];
      const code = base + '-SEC';
      expect(isEntranceCard(code)).toBe(true);
      expect(collectEntranceAssetIds([code, code])).toEqual([id]);
      expect(getCardEntranceProfile(code)?.id).toBe(id);
      for (const other of [base, base + '-R', base + '-P', code + '-ALT', base + '-FUTURE']) {
        expect(isEntranceCard(other)).toBe(false);
        expect(collectEntranceAssetIds([other])).toEqual([]);
        expect(getCardEntranceProfile(other)).toBeUndefined();
      }
    }
  );

  it('shares one optional moon scene across all four Ginko prints', async () => {
    const profiles = ['R+', 'P', 'P+', 'SEC'].map((rarity) =>
      getCardEntranceProfile(`${entranceCards.ginko}-${rarity}`)
    );
    expect(profiles[0]?.id).toBe('ginko');
    for (const profile of profiles) expect(profile).toBe(profiles[0]);
    expect((await profiles[0]?.loadBackdrop?.())?.default).toMatch(/moon\.webp(?:\?|$)/);
  });

  it.each(['ok', 'corrupt', 'missing', 'reduced'] as const)(
    'treats scenery as optional and avoids requesting it in reduced motion (%s)',
    async (mode) => {
      const { images, make } = imageFactory();
      const loadBackdrop = vi.fn(art('scene.png'));
      if (mode === 'missing') loadBackdrop.mockRejectedValue(new Error('missing scene'));
      const work = prepareEntranceAssets(
        { ...plainProfile, loadArt: art('portrait.png'), loadBackdrop },
        mode === 'reduced' ? null : 'card.png',
        new AbortController().signal,
        make
      );
      await vi.waitFor(() =>
        expect(images).toHaveLength(mode === 'reduced' ? 1 : mode === 'missing' ? 2 : 3)
      );
      for (const image of images) {
        if (mode === 'corrupt' && image.src === 'scene.png')
          image.gate.reject(new Error('bad PNG'));
        else image.gate.resolve();
      }
      const ready = await work;
      expect(loadBackdrop).toHaveBeenCalledTimes(mode === 'reduced' ? 0 : 1);
      expect(ready.portrait.src).toBe('portrait.png');
      expect(ready.backdrop?.src ?? null).toBe(mode === 'ok' ? 'scene.png' : null);
    }
  );
  it('never starts a late scene download after skipping a ready portrait', async () => {
    const { images, make } = imageFactory();
    const scene = deferred<{ default: string }>();
    const controller = new AbortController();
    const result = prepareEntranceAssets(
      { ...plainProfile, loadBackdrop: () => scene.promise },
      'card.png',
      controller.signal,
      make
    );
    await vi.waitFor(() => expect(images).toHaveLength(2));
    for (const image of images) image.gate.resolve();
    controller.abort();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    scene.resolve({ default: 'late.png' });
    await Promise.resolve();
    expect(images).toHaveLength(2);
    for (const image of images) expect(image.removeAttribute).toHaveBeenCalledWith('src');
  });
  it('waits for both images to decode, without loading other registered art', async () => {
    const { images, make } = imageFactory();
    const loadArt = vi.fn(art('portrait.png'));
    const ready = vi.fn<Ready>();
    const work = prepareEntranceAssets(
      { ...plainProfile, loadArt },
      'card.png',
      new AbortController().signal,
      make
    ).then(ready);
    await vi.waitFor(() => expect(images).toHaveLength(2));
    images[0]!.gate.resolve();
    await Promise.resolve();
    expect(ready).not.toHaveBeenCalled();
    images[1]!.gate.resolve();
    await work;
    expect(loadArt).toHaveBeenCalledTimes(1);
    expect(ready.mock.calls[0]![0].portrait.src).toBe('portrait.png');
    expect(ready.mock.calls[0]![0].card?.src).toBe('card.png');
  });
  it('waits for both public relay faces under the same cancellation deadline', async () => {
    const { images, make } = imageFactory();
    const controller = new AbortController();
    const ready = vi.fn<Ready>();
    const result = prepareEntranceAssets(
      { ...plainProfile, loadArt: art('portrait.png') },
      'card.png',
      controller.signal,
      make,
      ['source-a.png', 'source-b.png']
    ).then(ready);
    const rejected = expect(result).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(images).toHaveLength(4));
    for (const image of images.filter((i) => i.src !== 'source-b.png')) image.gate.resolve();
    await Promise.resolve();
    expect(ready).not.toHaveBeenCalled();
    controller.abort();
    await rejected;
    images.find((i) => i.src === 'source-b.png')!.gate.resolve();
    await Promise.resolve();
    expect(ready).not.toHaveBeenCalled();
    expect(images.every((i) => i.removeAttribute.mock.calls[0]?.[0] === 'src')).toBe(true);
  });
  it('prepares the optional blink before starting and falls back to the original portrait on a broken eye image', async () => {
    for (const fails of [false, true]) {
      const { images, make } = imageFactory();
      const rurino = cardEntranceProfiles.find((p) => p.id === 'rurino')!;
      const profile = {
        ...rurino,
        loadArt: art('portrait.png'),
        blink: { ...rurino.blink!, loadArt: art('eyes.png') },
      };
      const ready = vi.fn<Ready>();
      const work = prepareEntranceAssets(profile, null, new AbortController().signal, make).then(
        ready
      );
      await vi.waitFor(() => expect(images).toHaveLength(1));
      expect(images[0]!.src).toBe('portrait.png');
      images[0]!.gate.resolve();
      await vi.waitFor(() => expect(images).toHaveLength(2));
      expect(ready).not.toHaveBeenCalled();
      const eyes = images.find((i) => i.src === 'eyes.png')!;
      if (fails) eyes.gate.reject(new Error('eye decode failed'));
      else eyes.gate.resolve();
      await work;
      expect(ready.mock.calls[0]![0].portrait.src).toBe('portrait.png');
      expect(ready.mock.calls[0]![0].blink).toBe(fails ? null : eyes);
    }
  });
  it('keeps the portrait usable when the optional eye module cannot be imported', async () => {
    const { images, make } = imageFactory();
    const original = cardEntranceProfiles[0]!;
    const work = prepareEntranceAssets(
      {
        ...original,
        loadArt: art('portrait.png'),
        blink: {
          ...original.blink!,
          loadArt: () => Promise.reject(new Error('chunk offline')),
        },
      },
      null,
      new AbortController().signal,
      make
    );
    await vi.waitFor(() => expect(images).toHaveLength(1));
    images[0]!.gate.resolve();
    expect(await work).toMatchObject({ portrait: images[0], card: null, blink: null });
  });
  it('keeps ready art and the scene if the eyes stall, without extending the deadline', async () => {
    vi.useFakeTimers();
    const { images, make } = imageFactory();
    const original = cardEntranceProfiles[0]!;
    const ready = vi.fn<Ready>();
    const work = prepareEntranceAssets(
      {
        ...original,
        loadArt: art('portrait.png'),
        blink: { ...original.blink!, loadArt: art('eyes.png') },
        loadBackdrop: art('scene.png'),
      },
      'card.png',
      new AbortController().signal,
      make,
      ['relay.png']
    ).then(ready);
    await vi.advanceTimersByTimeAsync(0);
    images.find((i) => i.src === 'portrait.png')!.gate.resolve();
    await vi.advanceTimersByTimeAsync(0);
    const eye = images.find((i) => i.src === 'eyes.png')!;
    for (const image of images) {
      const optional = image === eye || image.src === 'scene.png';
      expect(image).toMatchObject({ fetchPriority: optional ? 'low' : 'high' });
      if (image !== eye) image.gate.resolve();
    }
    await vi.advanceTimersByTimeAsync(ENTRANCE_LOAD_TIMEOUT_MS - 1);
    expect(ready).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await work;
    expect(ready.mock.calls[0]?.[0]).toMatchObject({
      portrait: { src: 'portrait.png' },
      card: { src: 'card.png' },
      blink: null,
      backdrop: { src: 'scene.png' },
    });
    expect(eye.removeAttribute).toHaveBeenCalledWith('src');
    for (const image of images)
      if (image !== eye) expect(image.removeAttribute).not.toHaveBeenCalled();
    eye.gate.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(ready).toHaveBeenCalledTimes(1);
  });
  it('does not start a scene request after a timed-out import or discard the ready portrait', async () => {
    vi.useFakeTimers();
    const { images, make } = imageFactory();
    const scene = deferred<{ default: string }>();
    const work = prepareEntranceAssets(
      { ...plainProfile, loadArt: art('portrait.png'), loadBackdrop: () => scene.promise },
      'card.png',
      new AbortController().signal,
      make
    );
    await vi.advanceTimersByTimeAsync(0);
    for (const image of images) image.gate.resolve();
    await vi.advanceTimersByTimeAsync(ENTRANCE_LOAD_TIMEOUT_MS);
    expect(await work).toMatchObject({ portrait: { src: 'portrait.png' }, backdrop: null });
    scene.resolve({ default: 'late.png' });
    await vi.advanceTimersByTimeAsync(0);
    expect(images).toHaveLength(2);
  });
  it('does not start a late blink import after skip and releases already decoded images', async () => {
    const { images, make } = imageFactory();
    const gate = deferred<{ default: string }>(),
      controller = new AbortController();
    const rurino = cardEntranceProfiles.find((p) => p.id === 'rurino')!;
    const work = prepareEntranceAssets(
      {
        ...rurino,
        loadArt: art('portrait.png'),
        blink: { ...rurino.blink!, loadArt: () => gate.promise },
      },
      null,
      controller.signal,
      make
    );
    const rejected = expect(work).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(images).toHaveLength(1));
    images[0]!.gate.resolve();
    controller.abort();
    await rejected;
    gate.resolve({ default: 'late-eyes.png' });
    await Promise.resolve();
    await Promise.resolve();
    expect(images).toHaveLength(1);
    expect(images[0]!.removeAttribute).toHaveBeenCalledWith('src');
  });
  it('font rejection retains the decoded art and allows fallback typography', async () => {
    vi.stubGlobal('document', {
      fonts: { load: vi.fn().mockRejectedValue(new Error('font offline')) },
    });
    const { images, make } = imageFactory();
    const work = prepareEntranceAssets(
      { ...plainProfile, loadArt: art('portrait.png') },
      null,
      new AbortController().signal,
      make
    );
    await vi.waitFor(() => expect(images).toHaveLength(1));
    images[0]!.gate.resolve();
    expect((await work).portrait.src).toBe('portrait.png');
  });
  it('uses fallback type if the font is still pending at the common deadline', async () => {
    vi.useFakeTimers();
    const font = deferred<void>();
    vi.stubGlobal('document', { fonts: { load: () => font.promise } });
    const { images, make } = imageFactory();
    const work = prepareEntranceAssets(
      { ...plainProfile, loadArt: art('portrait.png') },
      null,
      new AbortController().signal,
      make
    );
    await vi.advanceTimersByTimeAsync(0);
    images[0]!.gate.resolve();
    await vi.advanceTimersByTimeAsync(ENTRANCE_LOAD_TIMEOUT_MS);
    expect((await work).portrait).toBe(images[0]);
    font.resolve();
  });
  it.each(['card.png', 'relay.png'])(
    'still requires %s even when everything else is ready',
    async (url) => {
      vi.useFakeTimers();
      const { images, make } = imageFactory();
      const work = prepareEntranceAssets(
        { ...plainProfile, loadArt: art('portrait.png') },
        'card.png',
        new AbortController().signal,
        make,
        ['relay.png']
      );
      const rejected = expect(work).rejects.toThrow('timeout');
      await vi.advanceTimersByTimeAsync(0);
      for (const image of images) if (image.src !== url) image.gate.resolve();
      await vi.advanceTimersByTimeAsync(ENTRANCE_LOAD_TIMEOUT_MS);
      await rejected;
      for (const image of images) expect(image.removeAttribute).toHaveBeenCalledWith('src');
    }
  );
  it('cancellation prevents a late import from starting a new image', async () => {
    const gate = deferred<{ default: string }>(),
      controller = new AbortController();
    const { images, make } = imageFactory();
    const result = prepareEntranceAssets(
      { ...plainProfile, loadArt: () => gate.promise },
      null,
      controller.signal,
      make
    );
    const rejected = expect(result).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await rejected;
    gate.resolve({ default: 'late.png' });
    await Promise.resolve();
    await Promise.resolve();
    expect(images).toHaveLength(0);
  });
  it('times out decoding and releases pending images', async () => {
    vi.useFakeTimers();
    const { images, make } = imageFactory();
    const result = prepareEntranceAssets(
      { ...plainProfile, loadArt: art('slow.png') },
      'card.png',
      new AbortController().signal,
      make
    );
    const rejected = expect(result).rejects.toThrow('timeout');
    await vi.advanceTimersByTimeAsync(ENTRANCE_LOAD_TIMEOUT_MS);
    await rejected;
    expect(images.every((i) => i.removeAttribute.mock.calls[0]?.[0] === 'src')).toBe(true);
  });
  it('rejects decode failures and permits a fresh later attempt', async () => {
    const p = { ...plainProfile, loadArt: art('portrait.png') };
    const first = imageFactory();
    const result = prepareEntranceAssets(p, null, new AbortController().signal, first.make);
    const rejected = expect(result).rejects.toThrow('decode failed');
    await vi.waitFor(() => expect(first.images).toHaveLength(1));
    first.images[0]!.gate.reject(new Error('decode failed'));
    await rejected;
    const next = imageFactory();
    const retry = prepareEntranceAssets(p, null, new AbortController().signal, next.make);
    await vi.waitFor(() => expect(next.images).toHaveLength(1));
    next.images[0]!.gate.resolve();
    expect((await retry).card).toBeNull();
  });
});
describe('one entrance clock', () => {
  it('preserves the agreed phases and keeps completion after every impact effect', () => {
    expect(t.portraitEnd).toBe(1950);
    expect(t.total).toBe(2740);
    expect(entrancePortraitFrame(0, false).opacity).toBe(0);
    expect(entrancePortraitFrame(t.portrait.enter, false).opacity).toBe(1);
    expect(entrancePortraitFrame(t.portraitEnd, false).finished).toBe(true);
    expect(t.landingAt).toBeLessThan(t.portraitEnd);
    expect(t.impactDuration).toBeGreaterThanOrEqual(
      t.impact.contact + t.impact.spread + t.impact.neighbors
    );
    expect(entranceRemaining(5000, t.landingAt, 5100)).toBe(t.landingAt - 100);
    expect(entranceRemaining(5000, t.landingAt, 9000)).toBe(0);
  });
  it('reduced motion has no entrance displacement or label transition', () => {
    expect(entrancePortraitFrame(0, true)).toMatchObject({
      x: 0,
      label: 1,
      opacity: 1,
      finished: false,
    });
    expect(entrancePortraitFrame(t.reduced, true).finished).toBe(true);
  });
});
