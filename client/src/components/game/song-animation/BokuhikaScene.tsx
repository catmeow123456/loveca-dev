import { useLayoutEffect, useRef, useState } from 'react';
import type { EffectImageCache } from '@/lib/effectImageCache';
import { BOKUHIKA_CAST, type BokuhikaContribution } from './bokuhikaCast';
import { bokuhikaImageUrls } from './bokuhikaAssets';
import { loadBokuhikaRenderer, prepareBokuhikaImages } from './bokuhikaLoading';
import { createCanvasFlower } from './bokuhika/canvasFlower';
import type { Lotus } from './bokuhika/lotus';
import './bokuhika.css';

export type BokuhikaMode = 'moving' | 'light' | 'still';
export interface BokuhikaSceneProps {
  images: EffectImageCache;
  /** The current cue's visible song is the only valid return target. */
  sourceObjectId?: string;
  contribution: BokuhikaContribution;
  elapsed: number;
  reducedMotion?: boolean;
  onReady?: (mode: BokuhikaMode) => void;
  onUnavailable: () => void;
}

/** Deterministic frames shared by the real player and the local preview controls. */
export function BokuhikaScene(props: BokuhikaSceneProps) {
  const { images, sourceObjectId, contribution, elapsed, reducedMotion } = props;
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [mode, setMode] = useState<BokuhikaMode>();
  const paint = useRef<(() => void) | null>(null);
  const members = contribution.members.join(',');
  useLayoutEffect(() => {
    const root = host.current!;
    const controller = new AbortController();
    const { signal } = controller;
    let scene: Lotus | undefined, art: HTMLImageElement[] | undefined;
    let simple = false;
    let width = 0,
      height = 0;
    setMode(undefined);
    function unavailable() {
      if (signal.aborted) return;
      controller.abort();
      latest.current.onUnavailable();
    }
    // A failed or lost context uses the already decoded atlas sources. Do not load or play twice.
    function still() {
      if (signal.aborted || simple || !art) return;
      simple = true;
      paint.current = null;
      scene?.dispose();
      scene = undefined;
      delete root.dataset.receiver;
      try {
        scene = createCanvasFlower(root, art, contribution, sourceObjectId, true);
        scene.measure();
      } catch {
        unavailable();
        return;
      }
      setMode('still');
      latest.current.onReady?.('still');
    }
    function draw() {
      if (signal.aborted || simple) return;
      try {
        scene?.draw(latest.current.elapsed);
      } catch {
        still();
      }
    }
    const observer = new ResizeObserver(() => {
      if (signal.aborted || !scene || (width === root.clientWidth && height === root.clientHeight))
        return;
      width = root.clientWidth;
      height = root.clientHeight;
      try {
        scene.measure();
        draw();
      } catch {
        if (simple) unavailable();
        else still();
      }
    });
    const drawing = reducedMotion ? Promise.resolve(null) : loadBokuhikaRenderer();
    prepareBokuhikaImages(images, bokuhikaImageUrls, signal, drawing).then(
      ({ images: loaded, createRenderer }) => {
        if (signal.aborted) return;
        art = loaded;
        width = root.clientWidth;
        height = root.clientHeight;
        observer.observe(root);
        if (!createRenderer) return still();
        try {
          const accelerated = createRenderer(root, loaded, contribution, sourceObjectId, still);
          scene =
            accelerated ?? createCanvasFlower(root, loaded, contribution, sourceObjectId, false);
          scene.measure();
          scene.draw(latest.current.elapsed);
          paint.current = draw;
          const next = accelerated ? 'moving' : 'light';
          setMode(next);
          latest.current.onReady?.(next);
        } catch {
          return still();
        }
      },
      unavailable
    );
    return () => {
      controller.abort();
      observer.disconnect();
      paint.current = null;
      scene?.dispose();
      delete root.dataset.receiver;
    };
  }, [images, sourceObjectId, members, contribution.scoreBonus, reducedMotion]);
  useLayoutEffect(() => {
    paint.current?.();
  }, [elapsed]);
  const names = BOKUHIKA_CAST.filter((m) => contribution.members.includes(m.id)).map(
    (m) => m.label
  );
  return (
    <div
      ref={host}
      className="bokuhika-scene"
      data-testid="bokuhika-scene"
      data-ready={!!mode}
      data-simple={mode === 'still' || mode === 'light'}
      data-renderer={mode}
      role="img"
      aria-label={`我们是合而为一的光芒 · 计入 ${contribution.scoreBonus} 人 ${names.join('、')}`}
    />
  );
}
