import { useEffect, useRef, useState } from 'react';
import { BokuhikaScene, type BokuhikaMode } from './BokuhikaScene';
import { BOKUHIKA_STILL_MS, bokuhikaTiming } from './bokuhika/timing';
import type { BokuhikaContribution } from './bokuhikaCast';
import type { EffectImageCache } from '@/lib/effectImageCache';

/** Only the shared barrier acknowledges playback. This component never confirms an effect. */
export function BokuhikaPlayback({
  contribution,
  sourceObjectId,
  images,
  reduced,
  onDone,
}: {
  contribution: BokuhikaContribution;
  sourceObjectId?: string;
  images: EffectImageCache;
  reduced: boolean;
  onDone: () => void;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [mode, setMode] = useState<BokuhikaMode>();
  const done = useRef(onDone);
  done.current = onDone;
  const finished = useRef(false);
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    done.current();
  };
  const endAt = useRef(Infinity);
  useEffect(() => {
    if (!mode) return;
    const start = performance.now();
    const duration =
      mode === 'still' ? BOKUHIKA_STILL_MS : bokuhikaTiming(contribution.scoreBonus).duration;
    // Switching to a static frame on context loss must never extend an existing playback.
    endAt.current = Math.min(endAt.current, start + duration);
    let raf = 0;
    const tick = (now: number) => {
      if (now >= endAt.current) return finish();
      if (mode !== 'still') setElapsed(Math.max(0, now - start));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, contribution.scoreBonus]);
  return (
    <div className="bokuhika-playback" role="status" aria-label="仆光 LIVE 成功演出">
      <BokuhikaScene
        images={images}
        sourceObjectId={sourceObjectId}
        contribution={contribution}
        elapsed={elapsed}
        reducedMotion={reduced}
        onReady={setMode}
        onUnavailable={finish}
      />
      <button
        className="card-entrance-skip"
        onClick={(event) => {
          event.stopPropagation();
          finish();
        }}
      >
        跳过演出
      </button>
    </div>
  );
}
