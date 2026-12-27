import { entranceMeshSteps, finishEntranceMesh } from '@/lib/cardEntranceMesh';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import { onEffectIdle } from '@/lib/effectIdle';
import { rimLight } from './mia/portraitLight';
import { isScenicPortrait } from './scenic/motion';
import { portraitLight, trioProjection } from './scenic/portraitLight';

export type PortraitMesh = ReturnType<typeof finishEntranceMesh>;

/** A context and its textures belong to their canvas. Attach that very canvas to
 * the scene on demand, without copying pixels or running any idle animation. */
export class PortraitSurface {
  readonly canvas = document.createElement('canvas');
  private readonly steps: ReturnType<typeof entranceMeshSteps>;
  private mesh: PortraitMesh | undefined;
  private started = false;

  constructor(
    readonly profile: CardEntranceProfile,
    readonly image: HTMLImageElement,
    readonly blink: HTMLImageElement | null,
    reduced = false
  ) {
    this.canvas.width = this.canvas.height = 1;
    const id = reduced ? '' : profile.id;
    this.steps = entranceMeshSteps(
      this.canvas,
      image,
      profile.mesh,
      profile.blink && blink ? { image: blink, faces: profile.blink.faces } : undefined,
      id === 'mia' ? rimLight : isScenicPortrait(id) ? portraitLight(id) : '',
      id === 'royal-trio' ? trioProjection : ''
    );
  }

  advance() {
    if (this.mesh !== undefined) return true;
    this.started = true;
    const step = this.steps.next();
    if (step.done) this.mesh = step.value;
    return step.done;
  }

  get lost() {
    return (
      this.started &&
      (this.mesh === null || (this.canvas.getContext('webgl')?.isContextLost() ?? true))
    );
  }

  /** A play may arrive halfway through preparation. Consume the remaining work immediately. */
  renderer() {
    this.started = true;
    if (this.mesh === undefined) this.mesh = finishEntranceMesh(this.steps);
    return this.mesh;
  }

  dispose() {
    this.mesh?.dispose();
    if (this.started && this.mesh !== null)
      this.canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
    this.mesh = null;
  }
}

/** One speculative GPU surface per board/viewer, separate from the decoded image cache. */
export class PortraitStandby {
  private surface?: PortraitSurface;
  private cancel?: () => void;
  pause() {
    this.cancel?.();
    this.cancel = undefined;
  }
  clear() {
    this.pause();
    this.surface?.dispose();
    this.surface = undefined;
  }
  retain(id: string | undefined) {
    if (this.surface?.profile.id !== id) this.clear();
  }
  prepare(profile: CardEntranceProfile, image: HTMLImageElement, blink: HTMLImageElement | null) {
    if (!this.matches(profile, image, blink)) {
      this.clear();
      this.surface = new PortraitSurface(profile, image, blink);
    }
    const step = () => {
      try {
        if (this.surface && !this.surface.advance()) this.cancel = onEffectIdle(step);
      } catch {
        this.clear();
      }
    };
    this.pause();
    this.cancel = onEffectIdle(step);
  }
  private matches(
    profile: CardEntranceProfile,
    image: HTMLImageElement,
    blink: HTMLImageElement | null
  ) {
    const s = this.surface;
    return s && s.profile === profile && s.image === image && s.blink === blink && !s.lost;
  }
  take(profile: CardEntranceProfile, image: HTMLImageElement, blink: HTMLImageElement | null) {
    if (!this.matches(profile, image, blink)) return;
    this.pause();
    const result = this.surface;
    this.surface = undefined;
    return result;
  }
}
