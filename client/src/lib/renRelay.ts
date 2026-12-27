import type { PlayerViewState } from '@game/online/types';
import { entranceCards } from '@game/shared/card-entrance';
import { ZoneType } from '@game/shared/types/enums';
import { cardCodeMatchesBase } from '@game/shared/utils/card-code';
import { getEntranceStageTarget, sameEntranceTarget } from './cardEntranceLanding';

/** The online public log can arrive later than the board. Compare the two public
 * board projections at the entrance boundary, never log indices or private zones. */
export function getRenRelay(before: PlayerViewState, after: PlayerViewState, host: string) {
  const window = before.match.entrance;
  if (
    !window?.objectIds.includes(host) ||
    after.match.entrance ||
    after.match.endInfo ||
    before.match.matchId !== after.match.matchId ||
    before.match.viewerSeat !== after.match.viewerSeat ||
    before.match.turnCount !== after.match.turnCount ||
    after.match.seq <= before.match.seq
  )
    return null;
  const target = getEntranceStageTarget(before, host);
  if (
    !target ||
    !cardCodeMatchesBase(target.cardCode, entranceCards.ren) ||
    !sameEntranceTarget(target, getEntranceStageTarget(after, host))
  )
    return null;

  for (const stage of Object.values(after.table.zones)) {
    if (stage.zone !== ZoneType.MEMBER_SLOT || !stage.ownerSeat) continue;
    const slot = Object.keys(stage.slotMap ?? {}).find((s) => stage.slotMap?.[s] === host);
    if (!slot) continue;
    const previous = Object.values(before.table.zones).find(
      (z) =>
        z.zone === ZoneType.MEMBER_SLOT &&
        z.ownerSeat === stage.ownerSeat &&
        z.slotMap?.[slot] === host
    );
    if (!previous) return null;
    const prior = previous.memberBelow?.[slot] ?? [];
    const next = stage.memberBelow?.[slot] ?? [];
    if (next.length !== prior.length + 1 || !prior.every((old) => next.includes(old))) return null;
    const id = next.find((card) => !prior.includes(card));
    if (!id) return null;
    const waiting = (view: PlayerViewState) =>
      Object.values(view.table.zones).find(
        (z) => z.zone === ZoneType.WAITING_ROOM && z.ownerSeat === stage.ownerSeat
      )?.objectIds;
    const cardCode = before.objects[id]?.frontInfo?.cardCode;
    if (
      !waiting(before)?.includes(id) ||
      waiting(after)?.includes(id) ||
      before.objects[id]?.surface !== 'FRONT' ||
      after.objects[id]?.surface !== 'FRONT' ||
      !cardCode ||
      after.objects[id].frontInfo?.cardCode !== cardCode
    )
      return null;

    // Exactly one member joined this host. Compare opaque instance IDs as-is;
    // a card that only stacks should not light the ability glint.
    const oldInstances = new Set(
      before.objects[host].activatedAbilityUiConfigs?.map((c) => c.abilityInstanceId)
    );
    const grant = !!after.objects[host].activatedAbilityUiConfigs?.some(
      (c) => c.abilityInstanceId && !oldInstances.has(c.abilityInstanceId)
    );
    return {
      id,
      host,
      slot,
      grant,
      pp: target.cardCode.endsWith('-PP'),
      side: stage.ownerSeat === after.match.viewerSeat ? 'self' : 'opponent',
      eventId: `ren-relay:${window.id}:${host}:${id}`,
    } as const;
  }
  return null;
}
export type RenRelayCue = NonNullable<ReturnType<typeof getRenRelay>>;
