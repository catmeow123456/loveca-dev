import {
  BP6_006_ACTIVATED_DISCARD_CHOOSE_COLOR_REVEAL_FIVE_MUSE_HAND_BLADE_ABILITY_ID as maki,
  N_BP7_006_ACTIVATED_MILL_TOP_THREE_CHOOSE_ENERGY_OR_BLADE_ABILITY_ID as kanata,
  S_BP7_005_ACTIVATED_DISCARD_TWO_DELEGATE_TWO_ON_ENTER_ABILITY_ID as you,
  SP_BP7_007_LIVE_SUCCESS_MORE_ENERGY_ACTIVATE_SIX_ABILITY_ID as meiReady,
  HS_BP6_006_LIVE_SUCCESS_WAIT_SKIP_NEXT_ACTIVE_ABILITY_ID as hime,
  PL_BP9_009_ON_ENTER_CHOOSE_ORIGINAL_WAIT_ABILITY_ID as nicoEnter,
  PL_BP9_009_LIVE_START_CHOOSE_ORIGINAL_WAIT_ABILITY_ID as nicoLive,
  PL_BP9_022_CONTINUOUS_BIBI_WAIT_REPLACEMENT_ABILITY_ID as winter,
} from '../application/card-effects/ability-ids.js';
import {
  getCardActiveEffect,
  getPlayerById,
  type GameAction,
  type GameState,
} from '../domain/entities/game.js';
import { bp67FieldCards as prints } from '../shared/bp67-field.js';
import { entranceCards } from '../shared/card-entrance.js';
import { cardCodeMatchesBase } from '../shared/utils/card-code.js';
import { FaceState, HeartColor, OrientationState } from '../shared/types/enums.js';
import { createPublicObjectId, getSeatForPlayer } from './projector.js';
import type { EffectFeedbackPublicEvent, PublicEventSource, PublicFieldAction } from './types.js';

type Draft = Omit<EffectFeedbackPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>;
const list = (value: unknown): string[] =>
  Array.isArray(value) && value.every((x) => typeof x === 'string') ? value : [];

type IsPublic = (state: GameState, cardId: string) => boolean;

function publicOpponent(
  state: GameState,
  playerId: string,
  targetPlayerId: unknown,
  id: string,
  orientation: OrientationState,
  isPublic: IsPublic
) {
  if (typeof targetPlayerId !== 'string' || targetPlayerId === playerId) return false;
  const opponent = getPlayerById(state, targetPlayerId);
  return (
    !!opponent &&
    Object.values(opponent.memberSlots.slots).includes(id) &&
    opponent.memberSlots.cardStates.get(id)?.orientation === orientation &&
    isPublic(state, id)
  );
}

/** Attach the replaced batch to its actual grant, never a second +2 event.
 * No information about an offered or abandoned choice leaves authority. */
export function winterFieldAction(
  after: GameState,
  action: GameAction | undefined,
  isPublicCard: IsPublic
): PublicFieldAction | undefined {
  if (!action?.playerId || action.payload.abilityId !== winter) return;
  const {
    sourceCardId: id,
    grantingLiveCardId: live,
    replacedTargetCardIds,
    targetPlayerId,
    step,
  } = action.payload;
  const player = getPlayerById(after, action.playerId);
  const targets = list(replacedTargetCardIds);
  if (
    player &&
    step === 'REPLACE_OPPONENT_WAIT_WITH_PURPLE_HEARTS' &&
    typeof id === 'string' &&
    Object.values(player.memberSlots.slots).includes(id) &&
    isPublicCard(after, id) &&
    typeof live === 'string' &&
    player.successZone.cardIds.includes(live) &&
    cardCodeMatchesBase(after.cardRegistry.get(live)?.data.cardCode ?? '', 'PL!-bp9-022') &&
    isPublicCard(after, live) &&
    targets.length &&
    targets.every((key) =>
      publicOpponent(after, player.id, targetPlayerId, key, OrientationState.ACTIVE, isPublicCard)
    )
  )
    return {
      kind: 'WINTER_RETURN',
      liveObjectId: createPublicObjectId(live),
      objectIds: targets.map(createPublicObjectId),
    };
  return undefined;
}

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
    isPublicCard: IsPublic;
  }
): Draft[] {
  const output: Draft[] = [];
  const actions = after.actionHistory.slice(before.actionHistory.length);
  for (const action of actions) {
    if (action.type !== 'RESOLVE_ABILITY' || !action.playerId) continue;
    const p = action.payload;
    const { sourceCardId: id, abilityId: ability } = p;
    const nicoWait = ability === nicoEnter || ability === nicoLive;
    if (
      typeof id !== 'string' ||
      (!nicoWait &&
        ability !== maki &&
        ability !== kanata &&
        ability !== meiReady &&
        ability !== hime)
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

    if (
      nicoWait &&
      code &&
      cardCodeMatchesBase(code, entranceCards['nico-bp9']) &&
      p.step === 'WAIT_OPPONENT_MEMBER' &&
      p.previousOrientation === OrientationState.ACTIVE &&
      p.nextOrientation === OrientationState.WAITING &&
      typeof p.targetCardId === 'string' &&
      publicOpponent(
        after,
        player.id,
        p.targetPlayerId,
        p.targetCardId,
        OrientationState.WAITING,
        isPublicCard
      )
    )
      send({ kind: 'WAIT_OPPONENT', objectId: createPublicObjectId(p.targetCardId) });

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
