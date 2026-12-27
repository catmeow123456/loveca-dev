import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PortraitStandby } from '../../client/src/components/game/card-entrance/portraitStandby';
import { prepareScenePortrait } from '../../client/src/components/game/card-entrance/scenePortrait';
import { warmSunsetReflections } from '../../client/src/components/game/card-entrance/kanata/sunsetField';
import { cardEntranceProfiles } from '../../client/src/lib/cardEntranceProfiles';

const gpu = vi.hoisted(() => ({
  light: vi.fn(),
  steps: vi.fn(),
  dispose: vi.fn(),
  loseContext: vi.fn(),
  isContextLost: vi.fn(() => false),
  fail: false,
}));
vi.mock('../../client/src/lib/cardEntranceMesh', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../client/src/lib/cardEntranceMesh')>()),
  *entranceMeshSteps(...args: unknown[]) {
    gpu.light(args[4]);
    gpu.steps('context');
    yield;
    if (gpu.fail) throw new Error('link failed');
    gpu.steps('texture');
    yield;
    return { draw: vi.fn(), dispose: gpu.dispose };
  },
}));

const profile = cardEntranceProfiles.find((p) => p.id === 'kanata')!;
const art = {} as HTMLImageElement;
const blink = {} as HTMLImageElement;
let standby: PortraitStandby;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    hidden: false,
    body: { appendChild: vi.fn() },
    createElement: () => ({
      style: {},
      remove: vi.fn(),
      removeAttribute: vi.fn(),
      getContext: () => ({ isContextLost: gpu.isContextLost, getExtension: () => gpu }),
    }),
  });
  vi.stubGlobal('window', {
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 1),
    cancelAnimationFrame: clearTimeout,
    requestIdleCallback: (callback: () => void) => setTimeout(callback, 1),
    cancelIdleCallback: clearTimeout,
  });
  standby = new PortraitStandby();
});
afterEach(() => {
  standby.clear();
  gpu.fail = false;
  gpu.isContextLost.mockReturnValue(false);
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
describe('one staged portrait per viewer', () => {
  it('primes only rendered public stage images, one per idle frame, until cancelled', () => {
    const drawImage = vi.fn();
    const loaded = { isConnected: true, complete: true, naturalWidth: 500, clientWidth: 100 };
    const last = { ...loaded };
    const faces = [
      loaded,
      { ...loaded, isConnected: false },
      { ...loaded, clientWidth: 0 },
      { ...loaded, complete: false },
      { ...loaded, hidden: true },
      last,
      { ...loaded },
    ];
    const querySelectorAll = vi.fn(() => faces);
    vi.stubGlobal('getComputedStyle', (img: { hidden?: boolean }) => ({
      visibility: img.hidden ? 'hidden' : 'visible',
    }));
    vi.stubGlobal('document', {
      hidden: false,
      querySelector: () => ({ querySelector: () => ({ querySelectorAll }) }),
      createElement: () => ({ getContext: () => ({ drawImage }) }),
    });
    const stop = warmSunsetReflections();
    expect(drawImage).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(querySelectorAll).toHaveBeenCalledWith(expect.stringContaining('-stage-'));
    expect(drawImage.mock.calls[0]?.[0]).toBe(loaded);
    vi.advanceTimersByTime(8);
    expect(drawImage).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2);
    expect(drawImage.mock.calls[1]?.[0]).toBe(last);
    stop();
    vi.runAllTimers();
    expect(drawImage).toHaveBeenCalledTimes(2);
  });

  it('shares unfinished work with playback, then transfers ownership once', () => {
    standby.prepare(profile, art, blink);
    expect(gpu.steps).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(gpu.steps.mock.calls).toEqual([['context']]);
    const active = standby.take(profile, art, blink)!;
    expect(active.canvas.width).toBe(1);
    expect(standby.take(profile, art, blink)).toBeUndefined();
    expect(active.renderer()).toBe(active.renderer());
    standby.clear();
    vi.runAllTimers();
    expect(gpu.steps.mock.calls).toEqual([['context'], ['texture']]);
    expect(gpu.loseContext).not.toHaveBeenCalled();
    active.dispose();
    active.dispose();
    expect(gpu.dispose).toHaveBeenCalledTimes(1);
    expect(gpu.loseContext).toHaveBeenCalledTimes(1);
  });

  it.each([
    'ren',
    'ruby-pb2',
    'ginko',
    'kanan-mari',
    'nozomi',
    'nico',
    'rina',
    'seras-bp8',
    'shizuku',
    'honoka',
  ])('transfers the staged scene material for %s and leaves release to its owner', (id) => {
    const scene = cardEntranceProfiles.find((p) => p.id === id)!;
    standby.prepare(scene, art, null);
    vi.runAllTimers();
    expect(gpu.light).toHaveBeenCalledTimes(1);
    expect(gpu.light.mock.calls[0]![0].length).toBeGreaterThan(50);
    const controller = new AbortController();
    const take = prepareScenePortrait(standby, scene, art, null, controller.signal, false);
    const rig = take()!;
    expect(rig.mesh).toBeTruthy();
    expect(gpu.light).toHaveBeenCalledTimes(1);
    controller.abort();
    standby.clear();
    expect(gpu.dispose).not.toHaveBeenCalled();
    rig.dispose();
    expect(gpu.dispose).toHaveBeenCalledTimes(1);
    expect(take()).toBeNull();
  });
  it('drops an aborted, unclaimed scene and builds the public Ginko relay with the right material', () => {
    const moon = cardEntranceProfiles.find((p) => p.id === 'ginko')!;
    standby.prepare(moon, art, null);
    vi.runAllTimers();
    const controller = new AbortController();
    const take = prepareScenePortrait(standby, moon, art, null, controller.signal, true);
    expect(gpu.light.mock.calls[0]![0]).toContain('received = 0.0');
    expect(gpu.light.mock.calls[1]![0]).toContain('received = 1.0');
    controller.abort();
    expect(take()).toBeNull();
    expect(gpu.dispose).toHaveBeenCalledTimes(1);
    standby.clear();
    expect(gpu.dispose).toHaveBeenCalledTimes(2);
  });
  it('pauses and resumes the same work, refuses changed inputs, releases a stale candidate', () => {
    standby.prepare(profile, art, blink);
    vi.advanceTimersByTime(2);
    standby.pause();
    vi.runAllTimers();
    expect(gpu.steps).toHaveBeenCalledTimes(1);
    standby.retain(profile.id);
    standby.prepare(profile, art, blink);
    vi.runAllTimers();
    expect(gpu.steps).toHaveBeenCalledTimes(2);
    expect(standby.take(profile, art, null)).toBeUndefined();
    expect(standby.take(profile, blink, blink)).toBeUndefined();
    expect(standby.take({ ...profile }, art, blink)).toBeUndefined();
    standby.retain('mia');
    expect(gpu.dispose).toHaveBeenCalledTimes(1);
    expect(gpu.loseContext).toHaveBeenCalledTimes(1);
    expect(standby.take(profile, art, blink)).toBeUndefined();
  });

  it('ignores hidden or cancelled work and never lends a lost context', () => {
    standby.prepare(profile, art, blink);
    standby.clear();
    vi.runAllTimers();
    expect(gpu.steps).not.toHaveBeenCalled();
    standby.prepare(profile, art, blink);
    vi.stubGlobal('document', { ...document, hidden: true });
    vi.runAllTimers();
    expect(gpu.steps).not.toHaveBeenCalled();
    vi.stubGlobal('document', { ...document, hidden: false });
    standby.prepare(profile, art, blink);
    vi.runAllTimers();
    gpu.isContextLost.mockReturnValue(true);
    expect(standby.take(profile, art, blink)).toBeUndefined();
  });

  it('drops partial GPU resources on a speculative failure and allows a fresh retry', () => {
    gpu.fail = true;
    standby.prepare(profile, art, blink);
    vi.runAllTimers();
    expect(standby.take(profile, art, blink)).toBeUndefined();
    expect(gpu.loseContext).toHaveBeenCalledTimes(1);
    gpu.fail = false;
    standby.prepare(profile, art, blink);
    vi.runAllTimers();
    const result = standby.take(profile, art, blink)!;
    expect(result.renderer()).toBeTruthy();
    result.dispose();
    expect(gpu.loseContext).toHaveBeenCalledTimes(2);
  });
});
