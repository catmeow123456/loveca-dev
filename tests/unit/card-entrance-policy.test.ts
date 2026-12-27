import { afterEach, expect, it, vi } from 'vitest';
import type { PlayerViewState } from '../../src/online/types';
import {
  canPresentCardEntrance,
  tracksOpponentCards,
} from '../../client/src/lib/cardEntrancePolicy';
import {
  readBattleEffectsEnabled,
  saveBattleEffectsEnabled,
} from '../../client/src/lib/battleEffects';
import type { BattleSurfaceKind } from '../../client/src/store/battleSurfaceCapabilities';
afterEach(() => vi.unstubAllGlobals());
it('allows player battles, excludes tutorial, spectator, replay and read-only views', () => {
  for (const surface of [
    'LOCAL_DEBUG',
    'REMOTE_DEBUG',
    'SOLITAIRE',
    'ONLINE',
  ] as BattleSurfaceKind[]) {
    expect(canPresentCardEntrance({ surface, isReadOnly: false })).toBe(true);
    expect(canPresentCardEntrance({ surface, isReadOnly: true })).toBe(false);
  }
  for (const surface of [
    'TUTORIAL',
    'AI_DEBUG',
    'SPECTATOR_READONLY',
    'REPLAY_READONLY',
  ] as BattleSurfaceKind[])
    expect(canPresentCardEntrance({ surface, isReadOnly: false })).toBe(false);
});
it('defaults on, remembers a local opt-out and supports opting back in', () => {
  const values = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => values.get(k),
      setItem: (k: string, v: string) => values.set(k, v),
    },
  });
  expect(readBattleEffectsEnabled()).toBe(true);
  values.set('loveca-card-entrance-enabled', 'false');
  expect(readBattleEffectsEnabled()).toBe(false);
  saveBattleEffectsEnabled(false);
  expect(readBattleEffectsEnabled()).toBe(false);
  saveBattleEffectsEnabled(true);
  expect(readBattleEffectsEnabled()).toBe(true);
});
it('storage failures do not prevent entering a battle or toggling', () => {
  vi.stubGlobal('window', {
    get localStorage() {
      throw Error('unavailable');
    },
  });
  expect(readBattleEffectsEnabled()).toBe(true);
  expect(() => saveBattleEffectsEnabled(false)).not.toThrow();
});

it('retains the opponent board only for public cues that measure an opponent card', () => {
  function view(cue: object, surface = 'FRONT', viewerSeat = 'SECOND') {
    return {
      match: { viewerSeat, entrance: cue },
      objects: { guest: { surface, ownerSeat: 'FIRST' } },
    } as unknown as PlayerViewState;
  }

  for (const cue of [
    { izumiReplay: { targetObjectId: 'guest' } },
    { miraiReturn: { sourceObjectId: 'guest' } },
    { solitudeRain: { targetObjectId: 'guest' } },
    { rinaLiveSwap: { hostObjectId: 'guest' } },
    { shizukuRole: { hostObjectId: 'guest' } },
  ]) {
    expect(tracksOpponentCards(view(cue))).toBe(true);
    expect(tracksOpponentCards(view(cue, 'FRONT', 'FIRST'))).toBe(false);
    expect(tracksOpponentCards(view(cue, 'BACK'))).toBe(false);
  }
  expect(tracksOpponentCards(view({ izumiReplay: { targetObjectId: 'gone' } }))).toBe(false);
  expect(tracksOpponentCards(view({ setsushizuCannon: { sourceObjectId: 'guest' } }))).toBe(false);
  expect(tracksOpponentCards(null)).toBe(false);
});
