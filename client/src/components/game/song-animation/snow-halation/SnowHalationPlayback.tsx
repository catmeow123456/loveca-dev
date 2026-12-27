import { useContext, useLayoutEffect, useRef } from 'react';
import { MotionConfigContext } from 'framer-motion';
import type { SnowHalationAward } from '@/lib/snowHalation';
import { EffectFeedbackValue } from '../../EffectFeedbackLayer';
import { createSnowHalationScene, duration, afterglowDuration } from './light';
import './snowHalation.css';

export function SnowHalationPlayback({
  awards,
  afterglow,
  reduced: deviceReduced,
  onDone,
}: {
  awards: readonly SnowHalationAward[];
  afterglow: boolean;
  reduced: boolean;
  onDone: () => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const motion = useContext(MotionConfigContext);
  const reduced = deviceReduced || motion.reducedMotion === 'always';
  useLayoutEffect(() => {
    const box = layer.current!;
    const backdrop = document.querySelector<HTMLElement>('.board-background');
    const [dark, light] = box.querySelectorAll('canvas');
    const badges = Array.from(box.querySelectorAll<HTMLElement>('.effect-result-label'));
    let render: ReturnType<typeof createSnowHalationScene>;
    let frame = 0;
    // Allow the confirmation panel to close and the real tabletop to settle.
    const start = performance.now() + (reduced ? 0 : afterglow ? 70 : 200);
    const length = reduced ? 550 : afterglow ? afterglowDuration : duration;
    function tick(now: number) {
      const t = now - start;
      if (document.hidden || t >= length) return onDone();
      if (t >= 0) {
        try {
          render ??= createSnowHalationScene(dark, light, awards, badges, reduced, afterglow);
          if (!render && t > 500) return onDone();
          if (render && !reduced) {
            backdrop?.classList.add('snow-halation-dim');
            backdrop?.style.setProperty('--snow-dim', String(render(t)));
          }
        } catch {
          // Losing a canvas must never hold the shared completion barrier.
          return onDone();
        }
      }
      frame = requestAnimationFrame(tick);
    }
    function invalidate() {
      render = undefined;
    }
    // A breakpoint change remounts the perspective surfaces with a short transition.
    let settle = 0;
    function resize() {
      invalidate();
      window.clearTimeout(settle);
      settle = window.setTimeout(invalidate, 250);
    }
    function hide() {
      if (document.hidden) onDone();
    }
    function skip(event: KeyboardEvent) {
      if (event.key === 'Escape') onDone();
    }
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', invalidate, true);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('keydown', skip);
    if (document.hidden) onDone();
    else frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', invalidate, true);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('keydown', skip);
      backdrop?.classList.remove('snow-halation-dim');
      backdrop?.style.removeProperty('--snow-dim');
    };
  }, [awards, afterglow, reduced, onDone]);

  return (
    <div
      className="snow-halation-playback"
      data-snow-scene={afterglow ? 'afterglow' : 'full'}
      ref={layer}
    >
      <canvas aria-hidden="true" />
      <canvas aria-hidden="true" />
      {awards.map((a) => (
        <div key={a.id} className="effect-result-label">
          <EffectFeedbackValue change={{ kind: 'SCORE', delta: a.delta }} />
        </div>
      ))}
      {!reduced && (
        <button type="button" className="card-entrance-skip" onClick={onDone}>
          跳过演出
        </button>
      )}
    </div>
  );
}
