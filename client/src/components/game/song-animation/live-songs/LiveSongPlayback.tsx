import { useContext, useLayoutEffect, useRef } from 'react';
import { MotionConfigContext } from 'framer-motion';
import { useGameStore } from '@/store/gameStore';
import type { EffectImageCache } from '@/lib/effectImageCache';
import type { LiveSongPresentation } from '@/lib/liveSong';
import { HeartColor } from '@game/shared/types/enums';
import type { EffectFeedbackChange } from '@game/online';
import type { LiveSongResult } from '@game/shared/live-song';
import { EffectFeedbackValue } from '../../EffectFeedbackLayer';
import { measure, land, reflect, rim, wash, type Stage } from './stage';
import { clamp, ease, fade, pulse } from './paint';
import { polarity, exchange } from './magnet';
import { dawn, spectrum } from './sunlight';
import { aquarium } from './aquarium';
import { train } from './train';
import { spotlight } from './spotlight';
import { film } from './film';
import { cage } from './cage';
import './liveSongs.css';

const timing: Record<LiveSongResult['kind'], number> = {
  polarity: 1530,
  attraction: 1070,
  spectrum: 1770,
  dawn: 2140,
  aquarium: 2880,
  train: 1740,
  spotlight: 1690,
  shutter: 1930,
  cage: 2130,
};

function changeFor(result: LiveSongResult): EffectFeedbackChange[] {
  switch (result.kind) {
    case 'attraction':
      return [];
    case 'spotlight':
      if (!result.scored) return [];
      break;
    case 'polarity':
      return [0, 1].map(() => ({ kind: 'HEART', color: HeartColor.PINK, delta: 1 }));
    case 'train':
      return [{ kind: 'REQUIREMENT', color: HeartColor.RAINBOW, delta: -1 }];
  }
  return [{ kind: 'SCORE', delta: 1 }];
}
function draw(s: Stage, t: number, move?: ReturnType<typeof exchange>) {
  const {
    cue: { result, reprise },
  } = s;
  if (reprise) {
    const col =
      result.kind === 'aquarium' ? '#89fff1' : result.kind === 'spectrum' ? '#ebadff' : '#ffcf98';
    wash(s, '#0c1331', 0.35);
    reflect(s, s.song, col, 0.8);
    land(s, s.center, t, col, 0.55);
    return;
  }
  switch (result.kind) {
    case 'polarity':
      return polarity(s, t);
    case 'attraction':
      return move?.paint(t);
    case 'spectrum':
      return spectrum(s, t, result.colors);
    case 'dawn':
      return dawn(s, t);
    case 'aquarium':
      return aquarium(s, t);
    case 'train':
      return train(s, t, result.signal === 'ready');
    case 'spotlight':
      return spotlight(s, t, result.scored);
    case 'shutter':
      return film(s, t, result.count, result.drew);
    case 'cage':
      return cage(s, t, result.count);
  }
}

export function LiveSongPlayback({
  cue,
  images,
  reduced: deviceReduced,
  onDone,
}: {
  cue: LiveSongPresentation;
  images: EffectImageCache;
  reduced: boolean;
  onDone: () => void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const motion = useContext(MotionConfigContext);
  const reduced = deviceReduced || motion.reducedMotion === 'always';
  const { result, reprise } = cue;
  useLayoutEffect(() => {
    const node = layer.current!,
      canvas = node.querySelector('canvas')!;
    const labels = Array.from(node.querySelectorAll<HTMLElement>('.effect-result-label'));
    const swap = result.kind === 'attraction';
    const direct = result.kind === 'polarity' || result.kind === 'spotlight';
    const quick = result.kind === 'train' && result.signal === 'ready';
    const ms = reduced ? 480 : reprise ? 860 : quick ? 1030 : timing[result.kind];
    const start = performance.now() + (swap ? 0 : reduced ? 40 : 185);
    const hit =
      reprise || quick
        ? 0.53
        : direct
          ? 0.6
          : result.kind === 'aquarium' || result.kind === 'shutter' || result.kind === 'cage'
            ? 0.795
            : 0.725;
    const art = useGameStore.getState().getCardImagePath;
    const folded =
      direct &&
      !cue.subjects.some(
        (id) =>
          id &&
          document.querySelector('[data-card-surface][data-object-id="' + CSS.escape(id) + '"]')
      );
    const urls =
      reduced || reprise || (direct && !folded)
        ? []
        : cue.faces.map((code) => (code ? art(code) : null));
    for (const url of urls) if (url) void images.load(url).catch(() => {});
    let faces: Stage['faces'] | undefined;
    let layout: ReturnType<typeof measure>, move: ReturnType<typeof exchange>;
    let raf = 0,
      settle = 0,
      done = false;
    const clear = () => {
      move?.reset();
      move = undefined;
      layout = undefined;
    };
    function finish() {
      if (done) return;
      done = true;
      clear();
      onDone();
    }
    function tick(now: number) {
      if (done) return;
      const t = (now - start) / ms;
      if (document.hidden || t >= 1) return finish();
      if (t >= 0) {
        try {
          if (!layout) {
            faces ??= urls.map((url) => (url ? images.ready(url) : undefined));
            layout = measure(canvas, cue, faces);
            if (layout) {
              const { stage: s, left, top } = layout;
              if (swap && !reduced) move = exchange(layout);
              if (swap && !move) return finish();
              const marks = direct ? s.targets : [s.song];
              labels.forEach((el, i) => {
                const b = marks[i];
                // Measure the localized, skinned feedback (including its punch-in)
                // rather than guessing the width of the score/requirement glyph.
                const half = Math.min(s.w / 2, Math.ceil(el.offsetWidth * 0.565) + 5);
                el.style.left = left + Math.min(s.w - half, Math.max(half, b.x)) + 'px';
                el.style.top = top + b.y + Math.min(b.h * 0.24, 30) + 'px';
              });
            } else if (t * ms > 440) return finish();
          }
          if (layout) {
            const { stage: s } = layout;
            if (reduced) {
              if (direct && s.focusVisible) s.targets.forEach((b) => rim(s.c, b, '#ffcc99', 0.73));
              else if (!direct && s.sourceVisible) rim(s.c, s.song, '#ffcc99', 0.73);
            } else {
              s.c.clearRect(0, 0, s.w, s.h);
              canvas.style.opacity = String(fade(t, 0, 0.116, 0.827, 1));
              draw(s, t, move);
            }
            const alpha = reduced ? 1 : fade(t, hit - 0.044, hit + 0.034, 0.92, 1);
            const scale = reduced
              ? 1
              : 0.85 +
                0.15 * ease(t, hit - 0.055, hit + 0.047) +
                0.118 * pulse(t, hit + 0.048, 0.044);
            for (const el of labels) {
              el.style.opacity = String(alpha);
              const fit = direct && !s.focusVisible && s.mobile ? 0.78 : 1;
              el.style.transform = 'translate(-50%,-50%) scale(' + scale * fit + ')';
            }
            if (reduced) {
              // Keep a still cue without repeatedly depositing more light.
              window.clearTimeout(settle);
              settle = window.setTimeout(finish, ms * (1 - clamp(t)));
              return;
            }
          }
        } catch {
          // Losing a drawing surface must never strand an entrance receipt.
          return finish();
        }
      }
      raf = requestAnimationFrame(tick);
    }
    const hide = () => {
      if (document.hidden) finish();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    const resize = () => {
      if (reduced || swap) {
        finish();
        return;
      }
      clear();
      window.clearTimeout(settle);
      settle = window.setTimeout(clear, 235);
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('keydown', escape);
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', resize, true);
    tick(performance.now());
    return () => {
      done = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
      clear();
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', resize, true);
    };
  }, [cue, result, reprise, images, reduced, onDone]);

  return (
    <div
      className="live-song-playback"
      ref={layer}
      data-live-song={result.kind}
      data-reprise={reprise}
    >
      <canvas aria-hidden="true" />
      {changeFor(result).map((change, i) => (
        <div className="effect-result-label" key={i}>
          <EffectFeedbackValue change={change} />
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
