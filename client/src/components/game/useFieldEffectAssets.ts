import { useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useGameStore } from '@/store/gameStore';
import { EffectImageCache } from '@/lib/effectImageCache';
import { fieldEffectPreparation } from '@/lib/fieldEffectPreparation';
import { onEffectIdle } from '@/lib/effectIdle';
import { EffectLoadingContext } from './EffectLoadingProvider';
import { warmSea, releaseSea } from './bp8-sec/sea';
import ingredients from './card-entrance/diner/cheeseburger.webp';

/** The cue reader still owns timing. Only keep public card surfaces for this viewer. */
export function useFieldEffectAssets(family: 'bp8' | 'bp9', enabled: boolean) {
  const view = useGameStore((s) => s.playerViewState);
  const path = useGameStore((s) => s.getCardImagePath);
  const { mode, paused, hidden } = useContext(EffectLoadingContext);
  const context = view?.match.matchId + ':' + view?.match.viewerSeat;
  const [cache] = useState(() => new EffectImageCache());
  const active = enabled && !hidden && !!view && !view.match.endInfo;
  const hints = useMemo(
    () => (active && !paused ? fieldEffectPreparation(view, family, mode === 'smart') : null),
    [active, paused, view, family, mode]
  );
  const sea = !!hints?.sea;
  const diner = !!(hints && 'diner' in hints && hints.diner);
  const warm = !!hints;
  const key = JSON.stringify(hints?.prints ?? []);

  useLayoutEffect(
    () => () => {
      cache.clear();
      if (family === 'bp8') releaseSea();
    },
    [cache, context, active, family]
  );
  useEffect(() => {
    if (!warm) {
      cache.preload([]);
      return;
    }
    return onEffectIdle(() => {
      if (family === 'bp9') void import('./bp9-sec/paintField').catch(() => {});
      if (sea) warmSea();
      const urls = (JSON.parse(key) as string[]).map((code) => path(code));
      if (diner) urls.unshift(ingredients);
      if (family === 'bp8') urls.push('/back.jpg');
      cache.preload(urls);
    });
  }, [context, family, warm, sea, diner, key, cache, path]);
  return cache;
}
