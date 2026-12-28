import type { AiHeartLink } from '@/lib/aiEffects';
import type { BattleAnimationOcclusion } from '@/store/gameStore';
import type { PlayerViewState } from '@game/online';
import { ENTRANCE_WAIT_LIMIT_MS } from '@game/shared/card-entrance';

type Match = Pick<PlayerViewState['match'], 'entrance' | 'viewerSeat'>;
export type Share = AiHeartLink & { afterSeq: number; throughSeq: number };
export type PendingShare = Share & {
  at: number;
  arrival?: { id: string; deadlineAt: number };
  sawEntrance?: boolean;
};

const includesCard = (link: AiHeartLink, id: string) =>
  id === link.sourceId || id === link.targetId;

/** Bind once to the public arrival, so another entrance cannot keep an old grant alive. */
export function queueShare(link: Share, match: Match, now: number): PendingShare {
  const wait = match.entrance;
  const arrival =
    wait?.waitingSeats.includes(match.viewerSeat) &&
    wait.objectIds.some((id) => includesCard(link, id))
      ? { id: wait.id, deadlineAt: wait.deadlineAt }
      : undefined;
  return { ...link, at: now + 460, arrival };
}

/** Each source keeps its flight. Only one numeric fallback belongs to a target in this batch. */
export function receiptCount(link: Share, flights: readonly Share[]) {
  const grants = flights.filter(
    (other) =>
      other.targetId === link.targetId &&
      other.afterSeq === link.afterSeq &&
      other.throughSeq === link.throughSeq
  );
  return grants[0]?.key === link.key ? grants.length : 0;
}

/** Only the two participating faces can delay a share. No rule timers or ACKs. */
export function advanceShares(
  pending: readonly PendingShare[],
  match: Match,
  occlusions: readonly BattleAnimationOcclusion[],
  now: number,
  wallTime: number
) {
  const waiting: PendingShare[] = [];
  const ready: Share[] = [];
  const wait = match.entrance;
  for (const link of pending) {
    const bound = link.arrival;
    if (bound && (wallTime >= bound.deadlineAt || (wait && wait.id !== bound.id))) continue;
    const covers = occlusions.filter((o) => includesCard(link, o.objectId));
    const entering = covers.some((o) => o.eventId.startsWith('entrance:'));
    // A local cover can be observed before the matching window, or during its teardown.
    if (!bound && now - link.at >= (entering || link.sawEntrance ? ENTRANCE_WAIT_LIMIT_MS : 2000))
      continue;
    if (entering) {
      waiting.push(link.sawEntrance ? link : { ...link, sawEntrance: true });
      continue;
    }
    // A lazy player may still be mounting. Once it has owned this card, impact releases
    // the cover before the curtain and the other player's acknowledgement finish.
    if (
      !link.sawEntrance &&
      bound &&
      wait?.id === bound.id &&
      wait.waitingSeats.includes(match.viewerSeat) &&
      wait.objectIds.some((id) => includesCard(link, id))
    ) {
      waiting.push(link);
    } else if (!covers.length && now >= link.at) {
      ready.push(link);
    } else if (now - link.at < 2000) {
      waiting.push(link);
    }
  }
  return { waiting, ready };
}
