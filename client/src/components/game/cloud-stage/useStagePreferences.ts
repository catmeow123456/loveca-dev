import { useMemo, useState } from 'react';
import { useTextPresentation } from '@/lib/appPresentation';
import { resolveStageScene, type StageScene } from './scenes/catalog';

// Personal display preferences, independent of room state and the other player.
const enabledKey = 'loveca.cloud-stage.enabled';
const sceneKey = 'loveca.cloud-stage.scene';

function readPreference(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private browsing may limit storage. Keep the in-session preference.
  }
}

export interface BattleStageSetting {
  className?: string;
  enabled: boolean;
  unavailable: boolean;
  onUnavailable: () => void;
  onChange: (enabled: boolean) => void;
  scene: StageScene;
  onSceneChange: (scene: StageScene) => void;
}

export function useStagePreferences({ enabledByDefault = false } = {}) {
  const textOnly = useTextPresentation();
  const [preferred, setPreferred] = useState(() => {
    const saved = readPreference(enabledKey);
    return saved === null ? enabledByDefault : saved === 'true';
  });
  const [scene, setScene] = useState(() => resolveStageScene(readPreference(sceneKey)));
  // A failed lazy import is cached until a reload. Keep the user's saved choice for next time.
  const [unavailable, setUnavailable] = useState(false);
  const enabled = preferred && !unavailable;
  return useMemo<BattleStageSetting | undefined>(() => {
    if (textOnly) return undefined;
    return {
      className: enabled ? `cloud-stage stage-scene-${scene}` : undefined,
      enabled,
      unavailable,
      onUnavailable: () => setUnavailable(true),
      scene,
      onChange(next) {
        setPreferred(next);
        remember(enabledKey, String(next));
      },
      onSceneChange(next) {
        setScene(next);
        remember(sceneKey, next);
      },
    };
  }, [enabled, scene, textOnly, unavailable]);
}
