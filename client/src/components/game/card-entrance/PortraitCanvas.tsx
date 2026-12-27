import {
  createContext,
  useContext,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type RefObject,
} from 'react';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import { PortraitSurface, type PortraitStandby } from './portraitStandby';
export type { PortraitMesh, PortraitSurface } from './portraitStandby';

export const PortraitStandbyContext = createContext<PortraitStandby | null>(null);

export function PortraitCanvas({
  target,
  profile,
  image,
  blink = null,
  reduced = false,
  className,
  aspectRatio,
}: {
  target: RefObject<PortraitSurface | null>;
  profile: CardEntranceProfile;
  image: HTMLImageElement;
  blink?: HTMLImageElement | null;
  reduced?: boolean;
  className: string;
  aspectRatio?: string;
}) {
  const standby = useContext(PortraitStandbyContext);
  const host = useRef<HTMLSpanElement>(null);
  const current = useRef<PortraitSurface | null>(null);
  useLayoutEffect(() => {
    const surface =
      (!reduced && standby?.take(profile, image, blink)) ||
      new PortraitSurface(profile, image, blink, reduced);
    const { canvas } = surface;
    canvas.className = className;
    if (aspectRatio) canvas.style.aspectRatio = aspectRatio;
    host.current!.appendChild(canvas);
    current.current = surface;
    return () => {
      current.current = null;
      canvas.remove();
      surface.dispose();
    };
  }, [standby, profile, image, blink, reduced, className, aspectRatio]);
  useImperativeHandle(target, () => current.current!);
  return <span ref={host} style={{ display: 'contents' }} />;
}
