import { FIRST_ENTRANCE_BATCH_BYTES } from './effectAssetPolicy';
import type { PlayerViewState } from '@game/online/types';
import { ZoneType } from '@game/shared/types/enums';
import type { EffectLoadingMode } from './battleEffectStorage';
import { cardEntranceProfiles, getCardEntranceProfile } from './cardEntranceProfiles';

declare const __ENTRANCE_DOWNLOAD_BYTES__: Record<string, number>;
const byId = new Map(cardEntranceProfiles.map((p) => [p.id, p]));
const MIB = 1024 * 1024;
export interface EntranceLoadingPlan {
  immediate: string[];
  later: string[];
  decode: string[];
}

/** Look at the viewer's own face-up hand only. All other candidates come from the
 * pre-existing unordered, combined cosmetic manifest, never from the opponent's hand. */
export function entranceLoadingPlan(
  view: PlayerViewState,
  mode: EffectLoadingMode,
  sizes = typeof __ENTRANCE_DOWNLOAD_BYTES__ === 'undefined' ? {} : __ENTRANCE_DOWNLOAD_BYTES__,
  reduced = false
): EntranceLoadingPlan {
  const allowed = new Set<string>(view.match.entranceAssetIds ?? []);
  const plan: EntranceLoadingPlan = { immediate: [], later: [], decode: [] };
  if (!allowed.size || view.match.endInfo) return plan;
  const hand = Object.values(view.table.zones).find(
    (zone) => zone.zone === ZoneType.HAND && zone.ownerSeat === view.match.viewerSeat
  );
  const priority = new Set<string>();
  for (const id of hand?.objectIds ?? []) {
    const obj = view.objects[id];
    if (obj?.surface !== 'FRONT' || !obj.frontInfo || obj.ownerSeat !== view.match.viewerSeat)
      continue;
    const profile = getCardEntranceProfile(obj.frontInfo.cardCode);
    if (profile && allowed.has(profile.id)) priority.add(profile.id);
  }
  // Two main/eye pairs fit the separate 32 MiB decoded portrait cache. Save mode
  // prepares at most one visible candidate and never walks the combined list.
  plan.decode = [...priority].slice(0, mode === 'save' ? 1 : 2);
  if (mode === 'save') {
    plan.immediate = plan.decode;
    return plan;
  }
  const candidates = new Set([
    ...priority,
    ...cardEntranceProfiles.map((p) => p.id).filter((id) => allowed.has(id)),
  ]);
  let budget = FIRST_ENTRANCE_BATCH_BYTES;
  const scenes = new Set<string>();
  for (const id of candidates) {
    const profile = byId.get(id);
    const scene = !reduced && profile?.loadBackdrop?.assetId;
    const eyes = !reduced && profile?.blink ? (sizes[id + '-blink'] ?? 0) : 0;
    const background = scene && !scenes.has(scene) ? (sizes[scene] ?? 0) : 0;
    const size = (sizes[id] ?? 3 * MIB) + eyes + background;
    if (size <= budget || !plan.immediate.length) {
      plan.immediate.push(id);
      budget -= size;
      if (scene) scenes.add(scene);
    } else {
      plan.later.push(id);
    }
  }
  return plan;
}
