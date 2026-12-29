import { useContext, useLayoutEffect, useRef } from 'react';
import { MotionConfigContext } from 'framer-motion';
import { useGameStore } from '@/store/gameStore';
import type { EffectImageCache } from '@/lib/effectImageCache';
import type { LiveSongPresentation } from '@/lib/liveSong';
import { HeartColor } from '@game/shared/types/enums';
import type { EffectFeedbackChange } from '@game/online';
import { liveSongScore, type LiveSongResult } from '@game/shared/live-song';
import { EffectFeedbackValue } from '../../EffectFeedbackLayer';
import { measure, land, reflect, rim, wash, type Stage } from './stage';
import { clamp, ease, fade, pulse } from './paint';
import { polarity, exchange } from './magnet';
import { aquarium } from './aquarium';
import { spotlight } from './spotlight';
import { nightBackdrop, loadNight } from './nightAssets';
import { loadSunny, sunnyTextures } from './sunny/assets';
import './liveSongs.css';

const timing: Record<LiveSongResult['kind'], number> = {
  sunny: 2460,
  dreamer: 3440,
  door: 2210,
  aurora: 2470,
  glass: 1160,
  polarity: 1530,
  attraction: 1070,
  aquarium: 2880,
  spotlight: 1690,
};

function changeFor(result: LiveSongResult): EffectFeedbackChange[] {
  const points = liveSongScore(result);
  if (points !== undefined) return points > 0 ? [{ kind: 'SCORE', delta: points }] : [];
  switch (result.kind) {
    case 'sunny':
      return [{ kind: 'BLADE', delta: result.blades }];
    case 'attraction':
      return [];
    case 'spotlight':
      return result.scored ? [{ kind: 'SCORE', delta: 1 }] : [];
    case 'polarity':
      return [0, 1].map(() => ({ kind: 'HEART', color: HeartColor.PINK, delta: 1 }));
  }
  return [];
}
function draw(s: Stage, t: number, move?: ReturnType<typeof exchange>) {
  const {
    cue: { result, reprise },
  } = s;
  if (reprise && result.kind === 'aquarium') {
    const col = '#89fff1';
    wash(s, '#0c1331', 0.35);
    reflect(s, s.song, col, 0.8);
    land(s, s.center, t, col, 0.55);
    return;
  }
  switch (result.kind) {
    case 'sunny':
      // A folded or unavailable surface still gets the actual gain.
      if (s.focusVisible) rim(s.c, s.targets[0], '#ffcc65', fade(t, 0.05, 0.26, 0.71, 0.98));
      return;
    case 'polarity':
      return polarity(s, t);
    case 'attraction':
      return move?.paint(t);
    case 'aquarium':
      return aquarium(s, t);
    case 'spotlight':
      return spotlight(s, t, result.scored);
  }
}

export function LiveSongPlayback({
  cue,
  images,
  songImages,
  reduced: deviceReduced,
  onDone,
}: {
  cue: LiveSongPresentation;
  images: EffectImageCache;
  songImages: EffectImageCache;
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
    const sunny = result.kind === 'sunny';
    const backdrop = nightBackdrop(result.kind);
    const nocturne = !reduced && (result.kind === 'glass' || !!backdrop);
    const direct = sunny || result.kind === 'polarity' || result.kind === 'spotlight';
    let ms = reduced ? (sunny ? 440 : 480) : reprise ? (sunny ? 900 : 860) : timing[result.kind];
    const preparedAt = performance.now();
    let start =
      preparedAt + (swap ? 0 : reduced ? 40 : sunny ? 90 : result.kind === 'glass' ? 42 : 185);
    const hit = reprise ? 0.53 : direct ? 0.6 : result.kind === 'glass' ? 0.66 : 0.795;
    const art = useGameStore.getState().getCardImagePath;
    const folded =
      direct &&
      !sunny &&
      !cue.subjects.some(
        (id) =>
          id &&
          document.querySelector('[data-card-surface][data-object-id="' + CSS.escape(id) + '"]')
      );
    const mobile = !document.querySelector('[data-battle-tabletop]');
    const urls = sunny
      ? cue.faces.map((code) => (mobile && code ? art(code) : null))
      : reduced || reprise || (direct && !folded)
        ? []
        : cue.faces.map((code) => (code ? art(code) : null));
    if (!sunny && !nocturne) for (const url of urls) if (url) void images.load(url).catch(() => {});
    let faces: Stage['faces'] | undefined;
    let layout: ReturnType<typeof measure>, move: ReturnType<typeof exchange>;
    let raf = 0,
      settle = 0,
      done = false;
    let sky: ReturnType<typeof import('./sunny/sunlight').sunnyScene> | undefined;
    let evening: typeof import('./night').night | undefined;
    let background: HTMLImageElement | undefined;
    let preparing = sunny || nocturne;
    const ready = async (cache: EffectImageCache, url: string | null | undefined) =>
      url ? cache.load(url).catch(() => undefined) : undefined;
    if (nocturne) {
      void Promise.all([
        loadNight().then((m) => {
          if (!done && preparing) evening = m.night;
        }),
        ready(songImages, reprise ? null : backdrop).then((image) => {
          if (!done && preparing) background = image;
        }),
        ...urls.map((url) => ready(images, url)),
      ])
        .catch(() => {})
        .finally(() => {
          preparing = false;
        });
    }
    if (sunny) {
      const textures = reduced || reprise ? [] : sunnyTextures;
      void Promise.all([
        loadSunny(),
        Promise.all(urls.map((url) => ready(images, url))),
        Promise.all(textures.map((url) => ready(songImages, url))),
      ])
        .then(([renderer, people, scene]) => {
          if (!done && preparing)
            sky = renderer.sunnyScene(canvas, labels[0], cue, people, scene, reduced);
        })
        .catch(() => {})
        .finally(() => {
          preparing = false;
        });
    }
    const clear = () => {
      sky?.reset();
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
      if (preparing && now >= start && !document.hidden) {
        // Keep a slow first decode inside the existing deadline. A late arrival
        // may warm the cache but must not replace an in-progress fallback.
        if (now - preparedAt < (reduced ? 120 : 520)) {
          start = now;
          raf = requestAnimationFrame(tick);
          return;
        }
        preparing = false;
      }
      // A missing optional chunk must never spend a full fireworks window
      // showing an empty canvas. Give the real award the still-cue duration.
      if (nocturne && !preparing && !evening) ms = 480;
      const t = (now - start) / ms;
      if (document.hidden || t >= 1) return finish();
      if (t >= 0) {
        try {
          if (sky) {
            if (sky.paint(t)) {
              if (reduced) settle = window.setTimeout(finish, ms * (1 - clamp(t)));
              else raf = requestAnimationFrame(tick);
              return;
            }
            sky = undefined;
            canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
          }
          if (layout?.moved()) clear();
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
            const still = reduced || (nocturne && !evening);
            if (still) {
              if (direct && s.focusVisible) s.targets.forEach((b) => rim(s.c, b, '#ffcc99', 0.73));
              else if (!direct && s.sourceVisible)
                rim(s.c, s.song, result.kind === 'glass' ? '#ff3866' : '#ffcc99', 0.73);
            } else {
              s.c.clearRect(0, 0, s.w, s.h);
              canvas.style.opacity = String(fade(t, 0, 0.116, 0.827, 1));
              if (evening) evening(s, t, background);
              else draw(s, t, move);
            }
            const alpha = still ? 1 : fade(t, hit - 0.044, hit + 0.034, 0.92, 1);
            const scale = still
              ? 1
              : 0.85 +
                0.15 * ease(t, hit - 0.055, hit + 0.047) +
                0.118 * pulse(t, hit + 0.048, 0.044);
            for (const el of labels) {
              el.style.opacity = String(alpha);
              const fit = direct && !s.focusVisible && s.mobile ? 0.78 : 1;
              el.style.transform = 'translate(-50%,-50%) scale(' + scale * fit + ')';
            }
            if (still) {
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
  }, [cue, result, reprise, images, songImages, reduced, onDone]);

  return (
    <div
      className="live-song-playback"
      ref={layer}
      data-live-song={result.kind}
      data-reprise={reprise}
    >
      <canvas aria-hidden="true" />
      {changeFor(result).map((change, i) => (
        <div
          className={
            result.kind === 'sunny'
              ? 'effect-result-label effect-result-label--gain'
              : 'effect-result-label'
          }
          key={i}
        >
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
