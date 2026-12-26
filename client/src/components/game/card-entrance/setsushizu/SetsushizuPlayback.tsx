import { useEffect, useRef } from 'react';
import { useGameStore } from '@/store/gameStore';
import { getPublicStageMemberTarget, sameEntranceTarget } from '@/lib/cardEntranceLanding';
import { EffectImageCache } from '@/lib/effectImageCache';
import { getCardBackUrl } from '@/lib/imageService';
import type { SetsushizuSource } from '@/lib/setsushizuCannon';
import { CANNON_DURATION_MS, createCannonScene, MAX_PROJECTILES } from './scene';
import bayUrl from './bay.webp';

export function SetsushizuPlayback({
  source,
  images,
  onDone,
}: {
  source: SetsushizuSource;
  images: EffectImageCache;
  onDone: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const valid = useGameStore((s) =>
    sameEntranceTarget(
      source.target,
      getPublicStageMemberTarget(s.playerViewState, source.target.objectId)
    )
  );
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext('2d');
    if (!node || !ctx || !valid || document.hidden) {
      onDone();
      return;
    }
    let stopped = false,
      frame = 0;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(frame);
      onDone();
    };
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener('visibilitychange', hide);
    // Keep the existing six-second authority ceiling, including network and ACK margin.
    const timer = window.setTimeout(stop, 1250);
    const count = Math.min(source.count, MAX_PROJECTILES);
    // Keep temporary faces scoped to this playback. Start the opening while the
    // opponent loads the volley, so a slow face cannot hold up the two players.
    const volley = new EffectImageCache();
    const loaded: (HTMLImageElement | undefined)[] = [];
    if (source.receiver) {
      source.faces.slice(0, count).forEach((url, index) => {
        void volley
          .load(url)
          .then((image) => {
            if (!stopped) loaded[index] = image;
          })
          .catch(() => {});
      });
    }
    Promise.all([
      images.load(bayUrl),
      images.load(source.sourceUrl),
      source.shizukuUrl ? images.load(source.shizukuUrl) : undefined,
      images.load(getCardBackUrl()),
    ])
      .then(([background, setsuna, shizuku, back]) => {
        if (stopped) return;
        clearTimeout(timer);
        const energy = Array<HTMLImageElement>(count).fill(back);
        const draw = createCannonScene(ctx, source.receiver, background, setsuna, shizuku, energy);
        const start = performance.now();
        const tick = (now: number) => {
          if (stopped) return;
          const ms = Math.max(0, now - start);
          if (ms >= CANNON_DURATION_MS) {
            stop();
            return;
          }
          try {
            // Freeze the faces when the orbit appears. A missing image remains a back.
            if (ms < 800) {
              for (let i = 0; i < count; i++) energy[i] = loaded[i] ?? back;
            }
            draw(ms);
          } catch {
            stop();
            return;
          }
          node.style.opacity = String(Math.min(1, ms / 105, (CANNON_DURATION_MS - ms) / 155));
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      })
      .catch(stop);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      volley.clear();
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [source, images, valid, onDone]);
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[65] grid place-items-center overflow-hidden"
    >
      <canvas
        ref={canvas}
        width={1250}
        height={800}
        data-cannon-view={source.receiver ? 'opponent' : 'sender'}
        style={{
          opacity: 0,
          width: 'min(95vw, 130dvh)',
          maxHeight: '88dvh',
          aspectRatio: '1000/640',
          boxShadow: '0 0 0 120vmax rgb(11 15 35 / 55%), 0 18px 68px #09092388',
        }}
      />
    </div>
  );
}
