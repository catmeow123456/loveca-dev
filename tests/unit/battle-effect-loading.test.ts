import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerViewState } from '../../src/online/types';
import { HS_BP8_008_ACTIVATED_DISCARD_REPLAY_OTHER_EDELNOTE_MEMBER_ABILITY_ID as IZUMI_REPLAY } from '../../src/application/card-effects/ability-ids';
import { entranceLoadingPlan } from '../../client/src/lib/entranceLoadingPlan';
import { cardEntranceProfiles } from '../../client/src/lib/cardEntranceProfiles';
import { bp8FieldPrints } from '../../client/src/lib/bp8Sec';
import { bp9FieldPrints } from '../../client/src/lib/bp9Sec';
import { fieldEffectPreparation } from '../../client/src/lib/fieldEffectPreparation';
import { effectPixelRatio } from '../../client/src/lib/effectPixelRatio';
import {
  EFFECT_ASSET_CACHE,
  FIRST_ENTRANCE_BATCH_BYTES,
} from '../../client/src/lib/effectAssetPolicy';
import {
  clearEffectStorage,
  readEffectLoadingMode,
  readEffectStorage,
  writeEffectLoadingMode,
  EFFECT_LOADING_KEY,
} from '../../client/src/lib/battleEffectStorage';

const print = (id: string) => cardEntranceProfiles.find((p) => p.id === id)!.baseCode + '-SEC';
const face = (cardCode: string, ownerSeat = 'FIRST', surface = 'FRONT') => ({
  surface,
  ownerSeat,
  frontInfo: { cardCode },
});
function table(
  options: {
    hand?: string[];
    allowed?: string[];
    cards?: Record<string, ReturnType<typeof face>>;
    reveal?: string[];
  } = {}
) {
  return {
    match: {
      viewerSeat: 'FIRST',
      entranceAssetIds: options.allowed ?? ['ginko', 'kanata', 'mia', 'natsumi', 'ren', 'unknown'],
    },
    table: {
      zones: {
        hidden: { zone: 'HAND', ownerSeat: 'SECOND', objectIds: ['other'] },
        own: {
          zone: 'HAND',
          ownerSeat: 'FIRST',
          objectIds: options.hand ?? ['back', 'm1', 'wrong', 'm2', 'kanata', 'excluded', 'rare'],
        },
        stage: { zone: 'MEMBER_SLOT', slotMap: { LEFT: 'member', RIGHT: 'covered' } },
        deck: { zone: 'MAIN_DECK', ownerSeat: 'FIRST', objectIds: ['deck'] },
      },
    },
    objects: {
      back: face(print('natsumi'), 'FIRST', 'BACK'),
      other: face(print('ren'), 'SECOND'),
      wrong: face(print('ginko'), 'SECOND'),
      m1: face(print('mia')),
      m2: face(print('mia')),
      kanata: face(print('kanata')),
      rare: face(print('natsumi').replace('-SEC', '-P')),
      excluded: face(print('honoka')),
      member: face('normal'),
      covered: face(bp9FieldPrints[0]!, 'SECOND', 'BACK'),
      deck: face(bp8FieldPrints.karin),
      ...options.cards,
    },
    activeEffect: options.reveal ? { revealedObjectIds: options.reveal } : undefined,
  } as unknown as PlayerViewState;
}
const empty = { immediate: [], later: [], decode: [] };
afterEach(() => vi.unstubAllGlobals());
describe('match effect preparation', () => {
  it('prepares at most two distinct eligible prints from our hand before the combined manifest', () => {
    const view = table();
    const mb = 1024 * 1024;
    const sizes = { kanata: 4 * mb, mia: 2 * mb, ginko: 3 * mb, ren: 2 * mb, natsumi: 2 * mb };
    const plan = entranceLoadingPlan(view, 'smart', sizes);
    expect(plan.decode).toEqual(['mia', 'kanata']);
    expect(plan.immediate).toEqual(['mia', 'kanata', 'ren']);
    expect(plan.immediate.reduce((n, id) => n + sizes[id as keyof typeof sizes], 0)).toBe(
      FIRST_ENTRANCE_BATCH_BYTES
    );
    expect(plan.later).toEqual(['ginko', 'natsumi']);
    expect(entranceLoadingPlan(view, 'save')).toEqual({
      immediate: ['mia'],
      later: [],
      decode: ['mia'],
    });
    expect(
      entranceLoadingPlan({ ...view, match: { ...view.match, viewerSeat: 'SECOND' } }, 'save')
        .immediate
    ).toEqual(['ren']);
  });
  it('uses the existing smart budget for a public Izumi guest while the player chooses', () => {
    const view = table({
      allowed: ['seras-bp8', 'kanata', 'mia', 'ren'],
      cards: {
        member: face(print('seras-bp8')),
        covered: face(print('ren'), 'FIRST', 'BACK'),
      },
    });
    const choice = {
      ...view,
      activeEffect: {
        abilityId: IZUMI_REPLAY,
        selectableObjectIds: ['other', 'covered', 'member'],
      },
    } as unknown as PlayerViewState;
    const plan = entranceLoadingPlan(choice, 'smart');
    expect(plan.immediate).toEqual(['seras-bp8', 'mia']);
    expect(plan.decode).toEqual(['seras-bp8', 'mia']);
    expect(entranceLoadingPlan(choice, 'save').decode).toEqual(['mia']);
    expect(entranceLoadingPlan(choice, 'smart', {}, true).decode).toEqual(['mia', 'kanata']);
    expect(entranceLoadingPlan(view, 'smart').decode).toEqual(['mia', 'kanata']);
    const opponent = { ...choice, match: { ...choice.match, viewerSeat: 'SECOND' as const } };
    expect(entranceLoadingPlan(opponent, 'smart').decode).toEqual(['seras-bp8', 'ren']);
    const restricted = { ...choice, match: { ...choice.match, entranceAssetIds: ['mia'] } };
    expect(entranceLoadingPlan(restricted, 'smart').decode).toEqual(['mia']);
  });
  it('charges a shared scene only once, and excludes eyes and scenery in reduced motion', () => {
    const ids = ['nozomi', 'hanayo', 'nico'];
    const view = table({
      hand: ids,
      allowed: ids,
      cards: Object.fromEntries(ids.map((id) => [id, face(print(id))])),
    });
    const mb = 1024 * 1024;
    const sizes = {
      nozomi: 2 * mb,
      hanayo: 2 * mb,
      nico: 2 * mb,
      'nozomi-blink': mb,
      'hanayo-blink': mb,
      'bay-stage': 2 * mb,
    };
    expect(entranceLoadingPlan(view, 'smart', sizes)).toEqual({
      immediate: ['nozomi', 'hanayo'],
      later: ['nico'],
      decode: ['nozomi', 'hanayo'],
    });
    expect(entranceLoadingPlan(view, 'smart', sizes, true).immediate).toEqual(ids);
    expect(entranceLoadingPlan(view, 'save', sizes).immediate).toEqual(['nozomi']);
  });
  it('does not credit a shared stadium to the first batch when its first user is deferred', () => {
    const view = table({ allowed: ['mia', 'dia-pb2', 'ruby-pb2'] });
    const mb = 1024 * 1024;
    const sizes = { mia: 4 * mb, 'dia-pb2': 3 * mb, 'ruby-pb2': 3 * mb, 'aqours-stadium': 2 * mb };
    const plan = entranceLoadingPlan(view, 'smart', sizes);
    expect(plan.immediate).toEqual(['mia']);
    expect(plan.later).toEqual(['dia-pb2', 'ruby-pb2']);
  });
  it('never consults an opposing hand or main deck, even in a view with overprovided faces', () => {
    const v = table();
    for (const id of ['other', 'deck'])
      Object.defineProperty(v.objects, id, {
        get: () => {
          throw new Error('private object accessed');
        },
      });
    expect(entranceLoadingPlan(v, 'save').decode).toEqual(['mia']);
    expect(fieldEffectPreparation(v, 'bp8', true)).toBeNull();
    expect(fieldEffectPreparation(v, 'bp9', true)).toBeNull();
  });
  it('has no save-mode fallback to another seat, skips unavailable or finished matches', () => {
    const v = table({ hand: ['wrong', 'back', 'rare'] });
    expect(entranceLoadingPlan(v, 'save')).toEqual(empty);
    expect(entranceLoadingPlan(v, 'smart').decode).toEqual([]);
    expect(
      entranceLoadingPlan({ ...v, match: { ...v.match, entranceAssetIds: [] } }, 'smart')
    ).toEqual(empty);
    const finished = { ...v, match: { ...v.match, endInfo: {} } } as PlayerViewState;
    expect(entranceLoadingPlan(finished, 'smart')).toEqual(empty);
    expect(fieldEffectPreparation(finished, 'bp8', true)).toBeNull();
  });
  it('only uses public stage members, public reveals and our own Karin hint', () => {
    const karin = table({ cards: { m1: face(bp8FieldPrints.karin) } });
    expect(fieldEffectPreparation(karin, 'bp8', false)).toEqual({ sea: true, prints: [] });
    const m1 = face(bp8FieldPrints.rin);
    expect(fieldEffectPreparation(table({ cards: { m1 } }), 'bp8', true)).toBeNull();
    const rin = table({ cards: { m1, member: face(bp8FieldPrints.rin, 'SECOND') } });
    expect(fieldEffectPreparation(rin, 'bp8', true)).toEqual({ sea: false, prints: [] });
    const v = table({
      cards: { m1, member: face(bp9FieldPrints[0]!, 'SECOND') },
      reveal: ['covered', 'kanata', 'kanata'],
    });
    expect(fieldEffectPreparation(v, 'bp9', true)?.prints).toEqual([
      print('kanata'),
      bp9FieldPrints[0],
    ]);
    expect(fieldEffectPreparation(v, 'bp9', false)?.prints).not.toContain(bp9FieldPrints[0]);
    expect(fieldEffectPreparation(v, 'bp8', true)).toBeNull();
  });
});
describe('effect storage and pixel budgets', () => {
  it('defaults to smart even on corrupt/denied storage and saves the mode independently', () => {
    const getItem = vi.fn(() => 'oops'),
      setItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem, setItem });
    expect(readEffectLoadingMode()).toBe('smart');
    writeEffectLoadingMode('save');
    expect(setItem).toHaveBeenCalledWith(EFFECT_LOADING_KEY, 'save');
    getItem.mockReturnValue('save');
    expect(readEffectLoadingMode()).toBe('save');
    const denied = () => {
      throw new Error('disabled');
    };
    vi.stubGlobal('localStorage', { getItem: denied, setItem: denied });
    expect(readEffectLoadingMode()).toBe('smart');
    expect(() => writeEffectLoadingMode('save')).not.toThrow();
  });
  it('does not create an empty cache or delete any other cache', async () => {
    const storage = { has: vi.fn(async () => false), open: vi.fn(), delete: vi.fn() };
    const postMessage = vi.fn();
    vi.stubGlobal('navigator', { serviceWorker: { controller: { postMessage } } });
    expect(await readEffectStorage(storage as unknown as CacheStorage)).toEqual({
      bytes: 0,
      count: 0,
    });
    expect(storage.open).not.toHaveBeenCalled();
    await clearEffectStorage(storage as unknown as CacheStorage);
    expect(postMessage).toHaveBeenCalledWith('loveca:clear-effect-cache');
    expect(postMessage.mock.invocationCallOrder[0]).toBeLessThan(
      storage.delete.mock.invocationCallOrder[0]!
    );
    expect(storage.delete.mock.calls).toEqual([[EFFECT_ASSET_CACHE]]);
  });
  it('can still delete when the worker is unavailable or an old controller was detached', async () => {
    const storage = { delete: vi.fn() };
    vi.stubGlobal('navigator', {
      serviceWorker: {
        controller: {
          postMessage() {
            throw new Error('detached');
          },
        },
      },
    });
    await clearEffectStorage(storage as unknown as CacheStorage);
    expect(storage.delete.mock.calls).toEqual([[EFFECT_ASSET_CACHE]]);
  });
  it('reports only present successful payloads, reusing known immutable sizes while the menu is open', async () => {
    const keys = ['a', 'b', 'c', 'gone', 'failed'].map((url) => ({ url }));
    const match = vi.fn(async ({ url }: { url: string }) => {
      if (url === 'gone') return undefined;
      if (url === 'failed') return new Response('', { status: 404 });
      return new Response('abc', {
        headers:
          url === 'a'
            ? { 'content-length': '3' }
            : url === 'b'
              ? { 'content-encoding': 'gzip', 'content-length': '2' }
              : {},
      });
    });
    const storage = {
      has: async () => true,
      open: vi.fn(async () => ({ keys: async () => keys, match })),
    } as unknown as CacheStorage;
    const memory = new Map<string, number>();
    expect(await readEffectStorage(storage, memory)).toEqual({ bytes: 9, count: 3 });
    expect(storage.open).toHaveBeenCalledWith(EFFECT_ASSET_CACHE);
    keys.shift();
    keys.push({ url: 'new' });
    expect(await readEffectStorage(storage, memory)).toEqual({ bytes: 9, count: 3 });
    expect(match).toHaveBeenCalledTimes(8);
  });
  it('preserves typical narrow-screen resolution and limits high-DPI light more than moving faces', () => {
    expect(effectPixelRatio(390, 844, 'card', 3)).toBe(2);
    expect(effectPixelRatio(390, 844, 'light', 2)).toBe(2);
    expect(effectPixelRatio(1366, 768, 'light', 1)).toBe(1);
    const area = 1728 * 873;
    expect(area * effectPixelRatio(1728, 873, 'light', 2) ** 2).toBeCloseTo(2180000);
    expect(area * effectPixelRatio(1728, 873, 'card', 2) ** 2).toBeCloseTo(4194304);
    expect(effectPixelRatio(3840, 2160, 'card', 2)).toBe(1);
    expect(effectPixelRatio(7680, 4320, 'card', 2) * 7680).toBeLessThanOrEqual(4096);
  });
});
