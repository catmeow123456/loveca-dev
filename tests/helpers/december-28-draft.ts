import { expect } from 'vitest';
import { createGameSession } from '../../src/application/game-session';
import {
  createAutoAdvancePublicCardSelectionCommand,
  createActivateAbilityCommand,
  createAutoAdvancePublicEffectChoiceCommand,
  createConfirmEffectChoiceCommand,
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createPlayMemberToSlotCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import {
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  createCardInstance,
  createHeartRequirement,
  type CardInstance,
  type HeartIcon,
  type BladeHearts,
} from '../../src/domain/entities/card';
import { emitGameEvent, updatePlayer, type GameState } from '../../src/domain/entities/game';
import {
  addCardToStatefulZone,
  addEnergyBelowMember,
  addMemberBelowMember,
} from '../../src/domain/entities/zone';
import { createLiveStartEvent } from '../../src/domain/events/game-events';
import {
  CardType,
  GamePhase,
  HeartColor,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  TurnType,
} from '../../src/shared/types/enums';
import { getMemberEffectiveHeartIcons } from '../../src/domain/rules/live-modifiers';
import { gameWith, stage, hand, live, member, P1, P2 } from './modifier-workflow-fixtures';
import rows from '../fixtures/december-28-draft.json';

export const codes = {
  maki: 'PL!-bp9-006-P',
  nico: 'PL!-bp9-009-P',
  magnetic: 'PL!-bp9-019-SECL',
  hime: 'PL!HS-bp9-009-SEC',
  izumi: 'PL!HS-bp9-011-SEC',
  haji: 'PL!HS-bp9-024-L',
  tomari: 'PL!SP-bp9-011-P',
  plus: 'PL!SP-bp9-011-P+',
  relay: 'PL!SP-bp9-022-N',
} as const;
export function printed(key: Exclude<keyof typeof codes, 'magnetic' | 'haji'>, id: string = key) {
  const row = rows[codes[key]];
  return member(row.cardCode, id, P1, {
    ...row,
    cardType: CardType.MEMBER,
    name: row.nameCn,
    cardText: row.cardTextCn,
    hearts: ('hearts' in row ? row.hearts : []) as HeartIcon[],
    bladeHearts: ('bladeHearts' in row ? row.bladeHearts : []) as BladeHearts,
  });
}
export function song(key: 'magnetic' | 'haji', id: string = key) {
  const row = rows[codes[key]];
  return live(row.cardCode, id, {
    ...row,
    cardType: CardType.LIVE,
    name: row.nameCn,
    cardText: row.cardTextCn,
    requirements: createHeartRequirement(
      Object.fromEntries(row.requirements.map(({ color, count }) => [color, count]))
    ),
    bladeHearts: row.bladeHearts as BladeHearts,
  });
}
export const energy = (id: string) =>
  createCardInstance({ cardCode: 'LL-E-001-SD', name: '能量', cardType: CardType.ENERGY }, P1, id);
export function count(game: GameState, id: string, color: HeartColor) {
  return getMemberEffectiveHeartIcons(game, P1, id)
    .filter((h) => h.color === color)
    .reduce((s, h) => s + h.count, 0);
}
export function setup(
  options: {
    own?: CardInstance[];
    foes?: CardInstance[];
    inHand?: CardInstance[];
    deck?: CardInstance[];
    waiting?: CardInstance[];
    below?: [SlotPosition, CardInstance][];
    energyCount?: number;
    marked?: boolean;
    success?: CardInstance[];
  } = {}
) {
  const {
    own = [],
    foes = [],
    inHand = [],
    deck = Array.from({ length: 26 }, (_, i) => member('private-deck-' + i)),
    waiting = [],
    below = [],
    energyCount = 0,
    success = [],
  } = options;
  const other = member('other-private-deck', 'other-private-deck', P2);
  const energies = Array.from({ length: energyCount }, (_, i) => energy('energy-' + i));
  const all = [
    ...own,
    ...foes,
    ...inHand,
    ...deck,
    ...waiting,
    ...below.map(([, card]) => card),
    ...energies,
    other,
    ...success,
  ];
  expect(new Set(all.map((c) => c.instanceId)).size).toBe(all.length);
  let game = hand(stage(stage(gameWith(all), own), foes, P2), inHand);
  game = updatePlayer(game, P1, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
    waitingRoom: { ...p.waitingRoom, cardIds: waiting.map((c) => c.instanceId) },
    successZone: { ...p.successZone, cardIds: success.map((c) => c.instanceId) },
    energyZone: energies.reduce((z, c) => addCardToStatefulZone(z, c.instanceId), p.energyZone),
    memberSlots: below.reduce(
      (slots, [slot, card]) =>
        card.data.cardType === CardType.ENERGY
          ? addEnergyBelowMember(slots, slot, card.instanceId)
          : addMemberBelowMember(slots, slot, card.instanceId),
      p.memberSlots
    ),
  }));
  game = updatePlayer(game, P2, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: [other.instanceId] },
  }));
  let now = 100;
  const session = createGameSession({ now: () => now });
  const restore = (authorityState: GameState) =>
    session.restoreRuntimeState({ authorityState, currentPublicSeq: 0 });
  restore({
    ...game,
    isStarted: true,
    turnCount: 2,
    currentPhase: GamePhase.MAIN_PHASE,
    currentSubPhase: SubPhase.NONE,
    currentTurnType: TurnType.FIRST_PLAYER_TURN,
    energyActivePhaseSkips: options.marked
      ? [{ playerId: P1, energyCardId: 'energy-0', sourceCardId: 'marker', abilityId: 'marker' }]
      : [],
  });
  expect(session.manualOperationMode).toBe('RULES');
  const state = () => session.state!;
  const effect = () => state().activeEffect!;
  const player = () => state().players[0];
  const run = (cmd: GameCommand) => {
    const result = session.executeCommand(cmd);
    expect(
      result.success,
      cmd.type + ' ' + (effect()?.stepId ?? '') + ' ' + (result.error ?? '')
    ).toBe(true);
  };
  const select = (id?: string, who = P1, option?: string) =>
    createConfirmEffectStepCommand(who, effect().id, id, undefined, undefined, option);
  const pick = (id?: string) => run(select(id));
  const option = (id: string) => run(select(undefined, P1, id));
  const branch = (id: string) => {
    run(createConfirmEffectChoiceCommand(P1, effect().id, { selectedEffectOptionIds: [id] }));
    now = effect().publicEffectChoiceAutoAdvanceAt!;
    expect(now).toBeGreaterThan(0);
    run(createAutoAdvancePublicEffectChoiceCommand(P2, effect().id, now));
  };
  const advancePublicCard = () => {
    now = effect().publicCardSelectionAutoAdvanceAt!;
    expect(now).toBeGreaterThan(0);
    run(createAutoAdvancePublicCardSelectionCommand(P2, effect().id, now));
  };
  const open = () => {
    const event = createLiveStartEvent(P1, []);
    const pending = enqueueTriggeredCardEffects(
      emitGameEvent(state(), event),
      [TriggerCondition.ON_LIVE_START],
      { liveStartEvents: [event] }
    );
    restore(resolvePendingCardEffects(pending).gameState);
  };
  const setLive = (ids: string[]) => {
    restore({
      ...state(),
      currentPhase: GamePhase.LIVE_SET_PHASE,
      currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
    });
    for (const id of ids) run(createSetLiveCardCommand(P1, id, true));
    run(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
    run(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  };
  const judge = () => {
    if (state().currentSubPhase === SubPhase.PERFORMANCE_LIVE_START_EFFECTS)
      run(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    run(createSubmitJudgmentCommand(P1, new Map()));
    run(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
  };
  const play = (id: string, slot = SlotPosition.CENTER) =>
    run(createPlayMemberToSlotCommand(P1, id, slot));
  const activate = (id: string, ability: string) =>
    run(createActivateAbilityCommand(P1, id, ability));
  return {
    session,
    state,
    restore,
    effect,
    player,
    run,
    select,
    pick,
    option,
    branch,
    advancePublicCard,
    open,
    setLive,
    judge,
    play,
    activate,
    events: () => session.getPublicEventsSince(0),
    history: (type: TriggerCondition) =>
      state()
        .eventLog.map((e) => e.event)
        .filter((e) => e.eventType === type),
  };
}
