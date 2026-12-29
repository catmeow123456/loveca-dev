import { lazy, useState } from 'react';
import { useTextPresentation } from '@/lib/appPresentation';

// The effect environment uses the normal client, deck store and game flow.
// Keep the experiment out of the deployed client and other dev servers.
export const LocalStageField =
  import.meta.env.DEV && import.meta.env.MODE === 'effect-local'
    ? lazy(() => import('./StageField').then(({ StageField }) => ({ default: StageField })))
    : null;

const preference = 'loveca.cloud-stage.enabled';

export interface LocalStageSetting {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}

export function useLocalStage(): LocalStageSetting | undefined {
  const textOnly = useTextPresentation();
  const [enabled, setEnabled] = useState(() => {
    if (!LocalStageField) return false;
    try {
      return localStorage.getItem(preference) !== 'false';
    } catch {
      return true;
    }
  });
  if (!LocalStageField || textOnly) return undefined;
  return {
    enabled,
    onChange(next) {
      setEnabled(next);
      try {
        localStorage.setItem(preference, String(next));
      } catch {
        // Private browsing may limit storage. Keep the in-session preference.
      }
    },
  };
}
