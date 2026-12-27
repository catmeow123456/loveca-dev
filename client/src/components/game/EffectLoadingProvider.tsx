import { createContext, useCallback, useMemo, useState, useEffect, type ReactNode } from 'react';
import { useGameStore } from '@/store/gameStore';
import {
  readEffectLoadingMode,
  writeEffectLoadingMode,
  type EffectLoadingMode,
} from '@/lib/battleEffectStorage';

interface EffectLoading {
  mode: EffectLoadingMode;
  setMode: (mode: EffectLoadingMode) => void;
  pauseForMatch: () => void;
  paused: boolean;
  hidden: boolean;
}
export const EffectLoadingContext = createContext<EffectLoading>({
  mode: 'smart',
  setMode: () => {},
  pauseForMatch: () => {},
  paused: false,
  hidden: false,
});

/** The preference is site-local. Clearing downloads stops speculation only for this match. */
export function EffectLoadingProvider({ children }: { children: ReactNode }) {
  const matchId = useGameStore((s) => s.playerViewState?.match.matchId);
  const [mode, select] = useState(readEffectLoadingMode);
  const [pausedMatch, setPausedMatch] = useState<string>();
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  const setMode = useCallback((next: EffectLoadingMode) => {
    writeEffectLoadingMode(next);
    select(next);
    setPausedMatch(undefined);
  }, []);
  const pauseForMatch = useCallback(() => setPausedMatch(matchId), [matchId]);
  const paused = !!matchId && pausedMatch === matchId;
  const value = useMemo(
    () => ({ mode, setMode, pauseForMatch, paused, hidden }),
    [mode, setMode, pauseForMatch, paused, hidden]
  );
  return <EffectLoadingContext.Provider value={value}>{children}</EffectLoadingContext.Provider>;
}
