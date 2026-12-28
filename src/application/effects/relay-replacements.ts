import { getGroupIdentityKey, type GroupIdentityName } from '../../shared/utils/card-identity.js';

/** The two facts must belong to one outgoing member, even during a double relay. */
export function hasRelayMemberWithCardsBelow(value: unknown, group: GroupIdentityName): boolean {
  return (
    Array.isArray(value) &&
    value.some(
      (entry) =>
        Array.isArray(entry?.withCardsBelow?.groupKeys) &&
        entry.withCardsBelow.groupKeys.includes(getGroupIdentityKey(group))
    )
  );
}

interface RelayReplacement {
  readonly cardId: string;
  readonly effectiveCost: number;
}

/** Read the replacement's effective cost captured before it left the stage. */
export function parseRelayReplacements(value: unknown): readonly RelayReplacement[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): RelayReplacement[] => {
    if (!entry || typeof entry !== 'object') return [];
    const { cardId, effectiveCost } = entry as Record<string, unknown>;
    return typeof cardId === 'string' &&
      typeof effectiveCost === 'number' &&
      Number.isFinite(effectiveCost)
      ? [{ cardId, effectiveCost }]
      : [];
  });
}
