import { useId } from 'react';
import { Check } from 'lucide-react';
import { stageScenes } from './scenes/catalog';
import type { BattleStageSetting } from './useStagePreferences';

export function StageScenePicker({
  scene,
  onSceneChange,
}: Pick<BattleStageSetting, 'scene' | 'onSceneChange'>) {
  const group = useId();
  return (
    <fieldset className="stage-scene-picker">
      <legend>舞台场景</legend>
      <div className="stage-scene-options">
        {stageScenes.map(({ id, name }) => (
          <label key={id} className="stage-scene-option">
            <input
              type="radio"
              name={group}
              value={id}
              checked={scene === id}
              onChange={() => onSceneChange(id)}
            />
            <span aria-hidden="true" className={`stage-scene-preview stage-scene-${id}`}>
              {scene === id && <Check size={17} strokeWidth={3} />}
            </span>
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
