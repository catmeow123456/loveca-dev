import type { GameAction, GameState } from '../domain/entities/game.js';
import type { EnergyPlacedByCardEffectEvent } from '../domain/events/game-events.js';
import { isEnergyPlacementPath } from '../online/energy-placement.js';
import { createPublicObjectId, getSeatForPlayer } from '../online/projector.js';
import type { PublicCardInfo, PublicEventDraft } from '../online/types.js';
import { TriggerCondition } from '../shared/types/enums.js';
import { publicSourceActionLabel } from './public-movement-summary.js';

type Move = Extract<PublicEventDraft, { type: 'CardMovedPublic' }>;

type Placement = EnergyPlacedByCardEffectEvent;

function matchesResolution(action: GameAction, placement: Placement): boolean {
  const { playerId, abilityId, sourceCardId, pendingAbilityId } = placement.cause;
  const { payload } = action;
  if (
    action.type !== 'RESOLVE_ABILITY' ||
    action.playerId !== playerId ||
    payload.abilityId !== abilityId ||
    payload.sourceCardId !== sourceCardId ||
    payload.pendingAbilityId !== pendingAbilityId
  )
    return false;
  if (pendingAbilityId) return true;

  // 直接起动不一定经过队列。此时只接受实际放置清单逐张一致的结算动作。
  const ids = payload.placedEnergyCardIds;
  return (
    Array.isArray(ids) &&
    ids.length === placement.placedEnergyCardIds.length &&
    ids.every((id, i) => id === placement.placedEnergyCardIds[i])
  );
}

function matchPublicMoves(
  next: GameState,
  group: readonly Placement[],
  moves: ReadonlyMap<string, Move | null>,
  ambiguous: ReadonlySet<string>
) {
  const matched = new Map<Move, Placement>();
  for (const placement of group) {
    const owner = getSeatForPlayer(next, placement.targetPlayerId);
    if (!owner) return;
    for (const id of placement.placedEnergyCardIds) {
      const move = moves.get(createPublicObjectId(id));
      if (ambiguous.has(id) || !move || move.movementBatchId || move.to?.ownerSeat !== owner)
        return;
      matched.set(move, placement);
    }
  }
  return matched;
}

/** 只标注能够逐张核对的公开移动。规则事件提供放置时的状态，不从最终横竖或操作人反推。 */
export function projectEnergyPlacementMoves(
  previous: GameState,
  next: GameState,
  events: readonly PublicEventDraft[],
  firstSeq: number,
  visibleCard: (id: string) => PublicCardInfo | undefined
): ReadonlyMap<PublicEventDraft, PublicEventDraft> {
  const result = new Map<PublicEventDraft, PublicEventDraft>();
  const moves = new Map<string, Move | null>();
  for (const event of events) {
    if (event.type !== 'CardMovedPublic' || !event.card || !isEnergyPlacementPath(event)) continue;
    const id = event.card.publicObjectId;
    moves.set(id, moves.has(id) ? null : event);
  }
  if (!moves.size) return result;

  // 同次能力可给双方放置。未入队的直接起动逐条核验，不把相邻的两次起动拼在一起。
  const groups = new Map<string | Placement, Placement[]>();
  const seen = new Set<string>();
  const ambiguous = new Set<string>();
  for (const { event } of next.eventLog.slice(previous.eventLog.length)) {
    if (
      event.eventType !== TriggerCondition.ON_ENERGY_PLACED_BY_CARD_EFFECT ||
      !('placedEnergyCardIds' in event)
    )
      continue;
    for (const id of event.placedEnergyCardIds) {
      if (seen.has(id)) ambiguous.add(id);
      seen.add(id);
    }
    if (!event.placedEnergyCardIds.length) continue;
    const key = event.cause.pendingAbilityId ?? event;
    const group = groups.get(key) ?? [];
    group.push(event);
    groups.set(key, group);
  }
  if (!groups.size) return result;

  const actions = next.actionHistory.slice(previous.actionHistory.length);
  let batch = 0;
  for (const group of groups.values()) {
    const first = group[0]!;
    const { abilityId, sourceCardId, playerId, pendingAbilityId } = first.cause;
    const controllerSeat = getSeatForPlayer(next, playerId);
    if (!abilityId || !controllerSeat) continue;
    if (
      group.some(
        ({ cause }) =>
          cause.playerId !== playerId ||
          cause.abilityId !== abilityId ||
          cause.sourceCardId !== sourceCardId
      )
    )
      continue;
    const resolutions = actions.filter((action) => matchesResolution(action, first));
    if (
      !resolutions.length ||
      (!pendingAbilityId && resolutions.length !== 1) ||
      resolutions.some((a) => a.payload.publicEffectSummary)
    )
      continue;

    const sourceCard = visibleCard(sourceCardId);
    if (!sourceCard) continue;
    const matched = matchPublicMoves(next, group, moves, ambiguous);
    if (!matched) continue;
    const sourceActionLabel = publicSourceActionLabel(abilityId);
    const batchId = `${next.gameId}:energy:${firstSeq}:${batch++}`;
    for (const [move, { orientation }] of matched) {
      result.set(move, {
        ...move,
        movementBatchId: `${batchId}:${orientation}`,
        energyPlacement: { sourceCard, controllerSeat, sourceActionLabel, orientation },
      });
    }
  }
  return result;
}
