import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import { PortraitSurface, type PortraitStandby } from './portraitStandby';
import { getRepriseRole } from './reprise/roles';

/** A single owner hands the decoded, lit portrait to the physical landing card.
 * An aborted load releases an unclaimed surface. A second mount needs a fresh one. */
export function prepareScenePortrait(
  standby: PortraitStandby | null,
  profile: CardEntranceProfile,
  image: HTMLImageElement,
  blink: HTMLImageElement | null,
  signal: AbortSignal,
  relay: boolean
) {
  const prepare = () => {
    const surface =
      (!relay && standby?.take(profile, image, blink)) ||
      new PortraitSurface(profile, image, blink, false, relay);
    const { canvas } = surface;
    try {
      const mesh = surface.renderer();
      if (!mesh) {
        surface.dispose();
        return null;
      }
      // Keep the original one-off shader warmup before the presentation clock.
      // The idle path never paints or touches the document.
      const moon = profile.id === 'ginko';
      if (moon || getRepriseRole(profile.id)) {
        canvas.style.cssText =
          'position:fixed;top:0;left:-1700px;visibility:hidden;pointer-events:none';
        canvas.style.width = moon ? '480px' : '432px';
        canvas.style.height = moon ? '672px' : '590px';
        document.body.appendChild(canvas);
        mesh.draw(moon ? -0.27 : 0, false);
      }
      return { canvas, mesh, dispose: () => surface.dispose() };
    } catch {
      // All four scene renderers retain their own no-WebGL portrait fallback.
      surface.dispose();
      return null;
    } finally {
      canvas.remove();
      canvas.removeAttribute('style');
    }
  };
  let rig = signal.aborted ? null : prepare();
  let claimed = false;
  const release = () => {
    rig?.dispose();
    rig = null;
  };
  if (rig) signal.addEventListener('abort', release, { once: true });
  return () => {
    if (signal.aborted) return null;
    if (claimed) return prepare();
    claimed = true;
    signal.removeEventListener('abort', release);
    const result = rig;
    rig = null;
    return result;
  };
}

export type TakeScenePortrait = ReturnType<typeof prepareScenePortrait>;
