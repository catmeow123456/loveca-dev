import type { PlayerViewState } from '@game/online/types';
import { getEntranceStageTarget } from './cardEntranceLanding';
import type { DoubleRelaySource } from './doubleRelayEntrance';

export const ginkoFlowerTimeline = {
  relay: { charge: 150, depart: 350, portraitAt: 1300 },
  copy: { extract: 150, silkArrive: 475, silkEnd: 730, receive: 1030, total: 1250, reduced: 200 },
  notice: { hold: 1000, fade: 200 },
  // Keep all three stitches and the complete-knot hold; tighten the approach and docking.
  knot: { start: 420, first: 570, second: 720, tied: 900, dock: 1030, end: 1250 },
} as const;
export const flowerClamp = (n: number) => Math.max(0, Math.min(1, n));
export const flowerEase = (n: number) => {
  const t = flowerClamp(n);
  return t * t * (3 - 2 * t);
};

export function getKahoRelaySource(
  view: PlayerViewState,
  objectId: string,
  imagePath: (code: string) => string
): DoubleRelaySource | undefined {
  const source = view.match.entrance?.kahoRelays?.find((r) => r.objectId === objectId)?.source;
  if (!source) return undefined;
  const object = view.objects[source.objectId];
  const code = object?.frontInfo?.cardCode;
  return object?.surface === 'FRONT' && code
    ? {
        ...source,
        cardCode: code,
        imagePath: imagePath(code),
        side: object.ownerSeat === view.match.viewerSeat ? 'self' : 'opponent',
      }
    : undefined;
}

export function getAbilityTransferSource(
  view: PlayerViewState,
  imagePath: (code: string) => string
) {
  const transfer = view.match.entrance?.abilityTransfer;
  if (!transfer) return undefined;
  const target = getEntranceStageTarget(view, transfer.hostObjectId);
  const source = view.objects[transfer.sourceObjectId];
  const code = source?.frontInfo?.cardCode;
  if (!target || source?.surface !== 'FRONT' || !code) return undefined;
  return {
    ...transfer,
    target,
    imagePath: imagePath(code),
    name: source.frontInfo?.nameCn || source.frontInfo?.nameJp || code,
    side: source.ownerSeat === view.match.viewerSeat ? ('self' as const) : ('opponent' as const),
  };
}
export type AbilityTransferSource = NonNullable<ReturnType<typeof getAbilityTransferSource>>;
