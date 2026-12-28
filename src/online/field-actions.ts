import {
  BP6_006_ACTIVATED_DISCARD_CHOOSE_COLOR_REVEAL_FIVE_MUSE_HAND_BLADE_ABILITY_ID as maki,
  N_BP7_006_ACTIVATED_MILL_TOP_THREE_CHOOSE_ENERGY_OR_BLADE_ABILITY_ID as kanata,
  S_BP7_005_ACTIVATED_DISCARD_TWO_DELEGATE_TWO_ON_ENTER_ABILITY_ID as you,
  SP_BP7_007_LIVE_SUCCESS_MORE_ENERGY_ACTIVATE_SIX_ABILITY_ID as meiReady,
  HS_BP6_006_LIVE_SUCCESS_WAIT_SKIP_NEXT_ACTIVE_ABILITY_ID as hime,
} from '../application/card-effects/ability-ids.js';
import { getCardActiveEffect, getPlayerById, type GameState } from '../domain/entities/game.js';
import { bp67FieldCards as prints } from '../shared/bp67-field.js';
import { FaceState, HeartColor, OrientationState } from '../shared/types/enums.js';
import { createPublicObjectId, getSeatForPlayer } from './projector.js';
import type { EffectFeedbackPublicEvent, PublicEventSource, PublicFieldAction } from './types.js';

type Draft = Omit<EffectFeedbackPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>;
const list = (value: unknown): string[] =>
  Array.isArray(value) && value.every((x) => typeof x === 'string') ? value : [];

/** Narrow receipts for effects with no unambiguous movement or numerical event.
 * Only the current command is considered. All member and energy references are
 * checked against the public table, independently of the acting/viewing seat. */
export function buildPublicFieldActions(
  before: GameState,
  after: GameState,
  {
    source,
    isPublicCard,
  }: {
    source: PublicEventSource;
    isPublicCard: (state: GameState, cardId: string) => boolean;
  }
): Draft[] {
  const output: Draft[] = [];
  const actions = after.actionHistory.slice(before.actionHistory.length);
  for (const action of actions) {
    if (action.type !== 'RESOLVE_ABILITY' || !action.playerId) continue;
    const p = action.payload;
    const { sourceCardId: id, abilityId: ability } = p;
    if (
      typeof id !== 'string' ||
      (ability !== maki && ability !== kanata && ability !== meiReady && ability !== hime)
    )
      continue;
    const code = after.cardRegistry.get(id)?.data.cardCode;
    const player = getPlayerById(after, action.playerId);
    const seat = getSeatForPlayer(after, action.playerId);
    if (!player || !seat) continue;
    if (
      !Object.values(player.memberSlots.slots).includes(id) ||
      player.memberSlots.cardStates.get(id)?.face !== FaceState.FACE_UP ||
      !isPublicCard(after, id)
    )
      continue;
    const send = (fieldAction: PublicFieldAction) =>
      output.push({
        type: 'EffectFeedback',
        source,
        actorSeat: seat,
        mode: 'APPLIED',
        sourceObjectId: createPublicObjectId(id),
        targets: [],
        fieldAction,
      });

    if (ability === maki && code === prints.maki && p.step === 'REVEAL_TOP_FIVE_CONFIRM_RESULT') {
      const visible = getCardActiveEffect(after);
      const shown = visible?.revealedCardIds;
      const color = Object.values(HeartColor).find((c) => c === p.selectedHeartColor);
      if (
        !shown?.length ||
        !color ||
        visible?.sourceCardId !== id ||
        visible.abilityId !== ability ||
        visible.publicRevealAutoAdvanceAt == null
      )
        continue;
      const inspected = list(p.inspectedCardIds);
      if (
        visible.id !== p.pendingAbilityId ||
        inspected.length !== shown.length ||
        shown.some((key, i) => inspected[i] !== key || !isPublicCard(after, key))
      )
        continue;
      const hits = new Set(list(p.matchingColorCardIds));
      send({ kind: 'REVEAL_MATCHES', color, matches: shown.map((key) => hits.has(key)) });
    }

    if (ability === kanata && code === prints.kanata && p.step === 'MILL_COST_CHOOSE_EFFECT') {
      const visible = getCardActiveEffect(after);
      const shown = visible?.revealedCardIds;
      const moved = list(p.movedCardIds);
      const hits = new Set(list(p.matchingCardIds));
      // An empty deck can refresh immediately after the cost. In that case
      // the public reveal, not the shuffled deck, owns these three faces.
      if (
        visible?.sourceCardId !== id ||
        visible.abilityId !== ability ||
        visible.controllerId !== action.playerId ||
        visible.revealToOpponentOnly ||
        visible.publicRevealAutoAdvanceAt == null ||
        !visible.publicRevealGeneration ||
        shown?.length !== 3 ||
        moved.length !== shown.length ||
        shown.some(
          (key, i) =>
            moved[i] !== key ||
            !after.cardRegistry.has(key) ||
            (p.refreshCount !== 1 && !isPublicCard(after, key))
        ) ||
        !hits.size ||
        [...hits].some((key) => !shown.includes(key))
      )
        continue;
      send({
        kind: 'MILL_MATCHES',
        publicRevealGeneration: visible.publicRevealGeneration,
        matches: shown.map((key) => hits.has(key)),
      });
    }

    if (
      ability === hime &&
      code === prints.hime &&
      p.step === 'WAIT_SOURCE_SKIP_NEXT_ACTIVE' &&
      p.previousOrientation === OrientationState.ACTIVE &&
      p.nextOrientation === OrientationState.WAITING &&
      player.memberSlots.cardStates.get(id)?.orientation === OrientationState.WAITING
    ) {
      send({ kind: 'WAIT_MEMBER' });
    }
    if (
      (code === prints.mei && ability === meiReady) ||
      (code === prints.kanata && ability === kanata)
    ) {
      const ids = list(p.activatedEnergyCardIds);
      const objectIds = ids
        .filter(
          (key) =>
            player.energyZone.cardIds.includes(key) &&
            player.energyZone.cardStates.get(key)?.orientation === OrientationState.ACTIVE &&
            isPublicCard(after, key)
        )
        .map(createPublicObjectId);
      if (objectIds.length) send({ kind: 'ACTIVATE_ENERGY', objectIds });
    }
  }

  // A child with its own selection can span several commands. Only cross the
  // gap when the runner actually starts the second child, including a pair
  // fully resolved in one command. A skipped child never receives the baton.
  const previous = before.delegatedAbilitySequence;
  const start = actions.find(
    (a) =>
      a.type === 'RESOLVE_ABILITY' &&
      a.payload.abilityId === you &&
      a.payload.step === 'START_DELEGATED_ON_ENTER_SEQUENCE'
  );
  if (!start && (previous?.parentAbilityId !== you || !previous.remainingAbilities.length))
    return output;
  const controller = start?.playerId ?? previous?.controllerId;
  const lead = start?.payload.sourceCardId ?? previous?.parentSourceCardId;
  if (
    !controller ||
    typeof lead !== 'string' ||
    after.cardRegistry.get(lead)?.data.cardCode !== prints.you
  )
    return output;
  const seat = getSeatForPlayer(after, controller);
  const stage = getPlayerById(after, controller)?.memberSlots;
  if (!seat || !stage) return output;
  const current = after.delegatedAbilitySequence;
  const done = actions.find(
    (a) =>
      a.type === 'RESOLVE_ABILITY' &&
      a.payload.sourceCardId === lead &&
      a.payload.abilityId === you &&
      a.payload.step === 'DELEGATED_ABILITY_SEQUENCE_COMPLETE'
  );
  const sequence = current?.parentSourceCardId === lead ? current : done?.payload;
  if (!sequence || list(sequence.skippedAbilityIds).length) return output;
  const count = list(sequence.resolvedAbilityIds).length;
  const order = start
    ? list(start.payload.delegatedSourceCardIds)
    : [getCardActiveEffect(before)?.sourceCardId, previous?.remainingAbilities[0]?.sourceCardId];
  const from = start ? 0 : (previous?.resolvedAbilityIds.length ?? 0);
  if (
    count <= from ||
    order.length !== 2 ||
    !order.includes(lead) ||
    order[0] === order[1] ||
    !order.every(
      (key) =>
        key &&
        Object.values(stage.slots).includes(key) &&
        stage.cardStates.get(key)?.face === FaceState.FACE_UP &&
        isPublicCard(after, key)
    )
  )
    return output;
  for (let i = from; i < Math.min(2, count); i++) {
    output.push({
      type: 'EffectFeedback',
      source,
      actorSeat: seat,
      mode: 'APPLIED',
      sourceObjectId: createPublicObjectId(lead),
      targets: [],
      fieldAction: {
        kind: 'INVOKE_ON_ENTER',
        memberObjectId: createPublicObjectId(order[i]!),
        ...(i ? { fromObjectId: createPublicObjectId(order[0]!) } : {}),
      },
    });
  }
  return output;
}
