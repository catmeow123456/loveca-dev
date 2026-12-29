// IDs are saved in the browser. The label and the artwork may change independently.
export const stageScenes = [
  { id: 'cloud', name: '云上花舞台' },
  { id: 'after-school', name: '放学后' },
] as const;

export type StageScene = (typeof stageScenes)[number]['id'];

export function resolveStageScene(stored: string | null): StageScene {
  return stageScenes.find(({ id }) => id === stored)?.id ?? 'cloud';
}
