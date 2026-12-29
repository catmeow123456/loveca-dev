import { lazy, useState } from 'react';
import { useTextPresentation } from '@/lib/appPresentation';
import { resolveStageScene, type StageScene } from './scenes/catalog';

// The effect environment uses the normal client, deck store and game flow.
// Keep the experiment out of the deployed client and other dev servers.
export const LocalStageField =
  import.meta.env.DEV && import.meta.env.MODE === 'effect-local'
    ? lazy(() => import('./StageField').then(({ StageField }) => ({ default: StageField })))
    : null;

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

export interface LocalStageSetting {
  className?: string;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  scene: StageScene;
  onSceneChange: (scene: StageScene) => void;
}

// Only the local build should include scene names or read the stage preferences.
export const useLocalStage = LocalStageField ? useStagePreferences : () => undefined;

export function useStagePreferences(): LocalStageSetting | undefined {
  const textOnly = useTextPresentation();
  const [enabled, setEnabled] = useState(() => readPreference(enabledKey) !== 'false');
  const [scene, setScene] = useState(() => resolveStageScene(readPreference(sceneKey)));
  if (textOnly) return undefined;
  return {
    className: enabled ? `cloud-stage stage-scene-${scene}` : undefined,
    enabled,
    scene,
    onChange(next) {
      setEnabled(next);
      remember(enabledKey, String(next));
    },
    onSceneChange(next) {
      setScene(next);
      remember(sceneKey, next);
    },
  };
}
