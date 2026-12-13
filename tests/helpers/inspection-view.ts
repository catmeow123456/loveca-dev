import { expect } from 'vitest';
import { createPublicObjectId } from '../../src/online/projector';
import type { PlayerViewState, Seat } from '../../src/online/types';

/** 自己检视牌顶时保留顺序。对手只知道公开顺序和剩余牌背数量，不能按真实实例查牌背。 */
export function expectInspectionView(
  view: PlayerViewState,
  inspected: readonly string[],
  revealed: readonly string[] = [],
  owner: Seat = 'FIRST'
) {
  const own = view.match.viewerSeat === owner;
  const zone = view.table.zones[`${owner}_INSPECTION_ZONE`];
  const ids = zone.objectIds ?? [];
  expect(zone.count).toBe(inspected.length);
  expect(ids).toHaveLength(inspected.length);
  expect(new Set(ids).size).toBe(ids.length);
  const fronts = (own ? inspected : revealed).map(createPublicObjectId);
  expect(ids.slice(0, fronts.length)).toEqual(fronts);
  for (const id of fronts) expect(view.objects[id]?.surface).toBe('FRONT');
  if (own) return;
  expect(view.activeEffect?.inspectionObjectIds).toBeUndefined();
  expect(view.activeEffect?.selectableObjectIds ?? []).toEqual([]);
  const serialized = JSON.stringify(view);
  for (const id of inspected) {
    if (!revealed.includes(id))
      expect(serialized).not.toContain(JSON.stringify(createPublicObjectId(id)));
  }
  for (const id of ids.slice(fronts.length)) {
    expect(view.objects[id]?.surface).toBe('BACK');
    expect(view.objects[id]?.frontInfo).toBeUndefined();
  }
}
