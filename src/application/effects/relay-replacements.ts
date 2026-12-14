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
