import { entranceMeshSteps, finishEntranceMesh } from '@/lib/cardEntranceMesh';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import { onEffectIdle } from '@/lib/effectIdle';
import ginkoLight from './ginko/portrait.glsl?raw';
import renLight from './ren/light.glsl?raw';
import summerLight from './summer/portrait.glsl?raw';
import { isSummerProfile, palette } from './summer/stage';
import { getRepriseRole } from './reprise/roles';
import { repriseLight } from './reprise/material';
import { rimLight } from './mia/portraitLight';
import { isScenicPortrait } from './scenic/motion';
import { portraitLight, trioProjection } from './scenic/portraitLight';

// Speculation and a cold play must compile exactly the same material. Ginko's
// relay is only known at the public event, so never borrow a solo mesh for it.
function material(profile: CardEntranceProfile, relay: boolean) {
  const { id } = profile;
  if (id === 'ginko') return ginkoLight.replaceAll('IS_RELAY', relay ? '1.0' : '0.0');
  if (id === 'ren') return renLight;
  if (id === 'mia') return rimLight;
  if (isScenicPortrait(id)) return portraitLight(id);
  if (isSummerProfile(profile))
    return summerLight.replaceAll('ARTIST_INDEX', palette[profile.id].shader + '.0');
  const role = getRepriseRole(id);
  return role ? repriseLight(role) : '';
}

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
    reduced = false,
    relay = false
  ) {
    this.canvas.width = this.canvas.height = 1;
    const id = reduced ? '' : profile.id;
    this.steps = entranceMeshSteps(
      this.canvas,
      image,
      profile.mesh,
      profile.blink && blink ? { image: blink, faces: profile.blink.faces } : undefined,
      reduced ? '' : material(profile, relay),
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
