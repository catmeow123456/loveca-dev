import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGameStore } from '@/store/gameStore';
import { getEntranceStageTarget, sameEntranceTarget } from '@/lib/cardEntranceLanding';
import { collectBattleAnimationAnchors } from '@/lib/battleAnimationEvents';
import { BATTLE_UI_ANCHORS, getBattleSuccessLiveZoneAnchor } from '@/lib/battleUiAnchors';
import { ENTRANCE_LOAD_TIMEOUT_MS } from '@/lib/cardEntranceAssets';
import type { EffectImageCache } from '@/lib/effectImageCache';
import type { HonokaMemoryPresentation } from '@/lib/honokaMemoryPresentation';
import { HonokaMemoryStage } from './honoka-memory-stage/HonokaMemoryStage';
import {
  memoryDuration,
  type MemoryLayout,
  type MemoryRect,
} from './honoka-memory-stage/honokaMemoryTimeline';

const rect = (r?: {
  left: number;
  top: number;
  width: number;
  height: number;
}): MemoryRect | undefined =>
  r?.width && r.height ? { x: r.left, y: r.top, width: r.width, height: r.height } : undefined;
const anchor = (id: string) =>
  rect(document.querySelector(`[data-battle-ui-anchor="${id}"]`)?.getBoundingClientRect());

/** Shared barrier owns synchronization; this component only owns its current visual window. */
export function HonokaMemoryPlayback({
  presentation,
  images,
  reduced,
  onDone,
}: {
  presentation: HonokaMemoryPresentation;
  images: EffectImageCache;
  reduced: boolean;
  onDone: () => void;
}) {
  const { cue, target, side } = presentation;
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  }, [onDone]);
  const [imagesReady, setImagesReady] = useState(false);
  const ready = reduced || imagesReady;
  const [frame, setFrame] = useState<{ elapsed: number; layout: MemoryLayout } | null>(null);
  const valid = useGameStore((s) =>
    sameEntranceTarget(
      target,
      s.playerViewState ? getEntranceStageTarget(s.playerViewState, target.objectId) : null
    )
  );
  useEffect(() => {
    if (!valid) done.current();
  }, [valid]);

  useEffect(() => {
    if (reduced) return;
    let cancelled = false;
    const urls = [...new Set(cue.memories.map((f) => f.image))];
    const timeout = setTimeout(() => {
      if (!cancelled) {
        cancelled = true;
        done.current();
      }
    }, ENTRANCE_LOAD_TIMEOUT_MS);
    Promise.all(urls.map((url) => images.load(url))).then(
      () => {
        if (!cancelled) {
          clearTimeout(timeout);
          setImagesReady(true);
        }
      },
      () => {
        if (!cancelled) {
          cancelled = true;
          clearTimeout(timeout);
          done.current();
        }
      }
    );
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [images, cue, reduced]);

  useLayoutEffect(() => {
    if (!ready || !valid) return;
    let raf = requestAnimationFrame(() => {
      const cards = collectBattleAnimationAnchors().cards;
      const board = anchor(BATTLE_UI_ANCHORS.BOARD);
      const host = cards.get(target.objectId);
      const member = rect(host);
      const success = anchor(getBattleSuccessLiveZoneAnchor(side));
      if (!board || !member || !success) {
        done.current();
        return;
      }
      const layout: MemoryLayout = {
        board,
        member: { ...member, frame: host?.frame },
        success,
        sourceSide: side,
        // Use the public cards from this same layout pass. The zone is the fallback when a slot is not mounted.
        memoryPositions: cue.memories.map((face) => rect(cards.get(face.objectId))),
      };
      const start = performance.now();
      const tick = (now: number) => {
        const elapsed = now - start;
        if (elapsed >= memoryDuration(cue, reduced)) {
          done.current();
          return;
        }
        setFrame({ elapsed, layout });
        raf = requestAnimationFrame(tick);
      };
      tick(start);
    });
    const cancel = () => done.current();
    window.addEventListener('resize', cancel);
    window.addEventListener('scroll', cancel, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', cancel);
      window.removeEventListener('scroll', cancel, true);
    };
  }, [ready, valid, cue, target, side, reduced]);

  return (
    <div data-honoka-memory className="pointer-events-none fixed inset-0 z-[69]">
      {frame && (
        <HonokaMemoryStage
          cue={cue}
          elapsed={frame.elapsed}
          layout={frame.layout}
          reduced={reduced}
        />
      )}
      <button type="button" className="card-entrance-skip" onClick={() => done.current()}>
        跳过演出
      </button>
    </div>
  );
}
