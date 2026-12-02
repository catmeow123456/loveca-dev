import { describe, expect, it } from 'vitest';
import {
  confirmActiveEffectStep,
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  S_PB2_011_CONTINUOUS_CENTER_GUILTY_KISS_WAITING_AQOURS_BLADE_ABILITY_ID as CONTINUOUS,
  S_PB2_011_ON_ENTER_WAIT_LOWER_BLADE_OPPONENT_ABILITY_ID as ON_ENTER,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { returnStageMemberToHandAndEnqueueTriggers } from '../../src/application/card-effects/runtime/return-stage-member-to-hand';
import {
  createConfirmEffectStepCommand,
  createPlayMemberToSlotCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { createCardInstance, createHeartIcon } from '../../src/domain/entities/card';
import {
  emitGameEvent,
  registerCards,
  updatePlayer,
  type GameState,
} from '../../src/domain/entities/game';
import {
  addCardToStatefulZone,
  getActiveEnergyIds,
  placeCardInSlot,
  removeCardFromSlot,
} from '../../src/domain/entities/zone';
import { createEnterStageEvent } from '../../src/domain/events/game-events';
import {
  addLiveModifier,
  getMemberEffectiveBladeCount,
  getMemberOriginalBladeCount,
} from '../../src/domain/rules/live-modifiers';
import {
  CardType,
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { gameWithCards, live, member, P1, P2 } from '../helpers/card-effect-zone-fixture';
import {
  getDecember02LiveData,
  getDecember02MemberData,
} from '../helpers/december-02-draft-effects';

const BASE = 'PL!S-pb2-011';
const SOURCE = 'riko';
const TARGET = 'lower-blade';
const EQUAL = 'equal-blade';
const CENTER = SlotPosition.CENTER;
const LEFT = SlotPosition.LEFT;
const RIGHT = SlotPosition.RIGHT;
const ACTIVE = OrientationState.ACTIVE;
const WAITING = OrientationState.WAITING;
const FACE_UP = { face: FaceState.FACE_UP, orientation: ACTIVE };
const WAITING_FACE_UP = { ...FACE_UP, orientation: WAITING };

function setup(ownLives: readonly string[] = ['guilty-kiss-live']): GameState {
  const cards = [
    member(SOURCE, getDecember02MemberData(`${BASE}-P+`)),
    member('kanan', {
      cardCode: 'PL!S-pb2-021-R',
      groupNames: ['Aqours'],
      unitName: 'AZALEA',
      blade: 2,
      hearts: [createHeartIcon(HeartColor.GREEN, 10)],
    }),
    member('not-aqours', {
      blade: 10,
      cardText: '『Aqours』',
      groupNames: ['Liella!'],
    }),
    live('guilty-kiss-live', getDecember02LiveData('PL!S-pb2-042')),
    live('azalea-live', {
      ...getDecember02LiveData('PL!S-pb2-041'),
      cardText: '『Guilty Kiss』',
    }),
    member('own-deck'),
    member('opponent-deck', {}, P2),
    member(TARGET, { blade: 8 }, P2),
    member(EQUAL, getDecember02MemberData(`${BASE}-R`), P2),
    member('opponent-waiting-side', { blade: 4, groupNames: ['Aqours'] }, P2),
    live('opponent-guilty-kiss-live', getDecember02LiveData('PL!S-pb2-042'), P2),
  ];
  let game = updatePlayer(
    { ...gameWithCards(cards), currentPhase: GamePhase.MAIN_PHASE },
    P1,
    (player) => ({
      ...player,
      memberSlots: placeCardInSlot(
        placeCardInSlot(
          placeCardInSlot(player.memberSlots, LEFT, 'kanan', WAITING_FACE_UP),
          CENTER,
          SOURCE,
          FACE_UP
        ),
        RIGHT,
        'not-aqours',
        WAITING_FACE_UP
      ),
      mainDeck: { ...player.mainDeck, cardIds: ['own-deck'] },
      liveZone: ownLives.reduce(
        (zone, cardId) => addCardToStatefulZone(zone, cardId, FACE_UP),
        player.liveZone
      ),
    })
  );
  game = updatePlayer(game, P2, (player) => ({
    ...player,
    memberSlots: placeCardInSlot(
      placeCardInSlot(
        placeCardInSlot(player.memberSlots, LEFT, TARGET, FACE_UP),
        CENTER,
        EQUAL,
        FACE_UP
      ),
      RIGHT,
      'opponent-waiting-side',
      WAITING_FACE_UP
    ),
    mainDeck: { ...player.mainDeck, cardIds: ['opponent-deck'] },
    liveZone: addCardToStatefulZone(player.liveZone, 'opponent-guilty-kiss-live', FACE_UP),
  }));
  return addLiveModifier(game, {
    kind: 'BLADE',
    target: 'SOURCE_MEMBER',
    playerId: P2,
    sourceCardId: TARGET,
    abilityId: 'test:blade-minus-one',
    countDelta: -1,
  });
}

function queueEntry(game: GameState) {
  const event = createEnterStageEvent(SOURCE, ZoneType.HAND, CENTER, P1, P1);
  return enqueueTriggeredCardEffects(
    emitGameEvent(game, event),
    [TriggerCondition.ON_ENTER_STAGE],
    {
      enterStageEvents: [event],
    }
  );
}

describe('PL!S-pb2-011 费用13 樱内梨子', () => {
  it('registers separate continuous and on-enter paragraphs across rarities', () => {
    for (const rare of ['P+', 'R', 'UNSEEN']) {
      expect(getCardAbilityDefinitionsForCardCode(`${BASE}-${rare}`)).toEqual([
        expect.objectContaining({
          abilityId: CONTINUOUS,
          baseCardCodes: [BASE],
          requiredSourceSlots: [CENTER],
          effectText:
            '【常时】【中央】只要存在于自己的LIVE卡区的卡片全部为『Guilty Kiss』，获得等同于存在于自己的舞台的左侧区域和右侧区域的待机状态的『Aqours』的成员持有的[ブレード]合计数量的[ブレード]。',
        }),
        expect.objectContaining({
          abilityId: ON_ENTER,
          baseCardCodes: [BASE],
          effectText:
            '【登场】将存在于对方的舞台的，持有的[ブレード]的数量比此成员少的１名成员变为待机状态。',
        }),
      ]);
    }
  });

  it('reads the waiting side member’s effective BLADE after its own AZALEA bonus', () => {
    const game = setup();
    expect(getMemberOriginalBladeCount(game, P1, 'kanan')).toBe(2);
    expect(getMemberEffectiveBladeCount(game, P1, 'kanan')).toBe(4);
    expect(getMemberOriginalBladeCount(game, P1, SOURCE)).toBe(4);
    expect(getMemberEffectiveBladeCount(game, P1, SOURCE)).toBe(8);
    expect(getMemberEffectiveBladeCount(game, P2, EQUAL)).toBe(8);

    const activeSupport = updatePlayer(game, P1, (player) => ({
      ...player,
      memberSlots: placeCardInSlot(player.memberSlots, LEFT, 'kanan', FACE_UP),
    }));
    expect(getMemberEffectiveBladeCount(activeSupport, P1, SOURCE)).toBe(4);
    const sourceMoved = updatePlayer(game, P1, (player) => ({
      ...player,
      memberSlots: placeCardInSlot(
        removeCardFromSlot(player.memberSlots, CENTER),
        RIGHT,
        SOURCE,
        FACE_UP
      ),
    }));
    expect(getMemberEffectiveBladeCount(sourceMoved, P1, SOURCE)).toBe(4);
  });

  it('requires that every card in the LIVE zone be Guilty Kiss without reading face-down identity', () => {
    const game = setup(['guilty-kiss-live', 'azalea-live']);
    expect(getMemberEffectiveBladeCount(game, P1, SOURCE)).toBe(4);
    for (const cardId of ['guilty-kiss-live', 'azalea-live']) {
      const faceDown = updatePlayer(setup([]), P1, (player) => ({
        ...player,
        liveZone: addCardToStatefulZone(player.liveZone, cardId, {
          ...FACE_UP,
          face: FaceState.FACE_DOWN,
        }),
      }));
      expect(getMemberEffectiveBladeCount(faceDown, P1, SOURCE)).toBe(4);
    }
  });

  it('plays for 13 energy in RULES mode and counts waiting Aqours with an empty LIVE zone', () => {
    const energies = Array.from({ length: 13 }, (_, index) => {
      const id = `energy-${index}`;
      return createCardInstance({ cardType: CardType.ENERGY, cardCode: id, name: id }, P1, id);
    });
    let game = updatePlayer(registerCards(setup([]), energies), P1, (player) => ({
      ...player,
      hand: { ...player.hand, cardIds: [SOURCE] },
      memberSlots: removeCardFromSlot(player.memberSlots, CENTER),
      energyZone: energies.reduce(
        (zone, card) => addCardToStatefulZone(zone, card.instanceId, FACE_UP),
        player.energyZone
      ),
    }));
    game = updatePlayer(game, P2, (player) => ({
      ...player,
      liveZone: { ...player.liveZone, cardIds: [], cardStates: new Map() },
    }));
    const session = createGameSession();
    session.restoreRuntimeState({ authorityState: game, currentPublicSeq: 0 });
    const played = session.executeCommand(
      createPlayMemberToSlotCommand(P1, SOURCE, CENTER, { relayMode: 'NONE' })
    );
    expect(played.success, played.error).toBe(true);
    expect(getActiveEnergyIds(session.state!.players[0].energyZone)).toHaveLength(0);
    expect(getMemberEffectiveBladeCount(session.state!, P1, SOURCE)).toBe(8);
    const selection = session.state!.activeEffect!;
    expect(selection.selectableCardIds).toEqual([TARGET]);
    expect(
      session.executeCommand(createConfirmEffectStepCommand(P1, selection.id, TARGET)).success
    ).toBe(true);
    expect(session.state!.players[1].memberSlots.cardStates.get(TARGET)?.orientation).toBe(WAITING);
  });

  it('uses strict effective BLADE comparisons for both players and emits a waiting event', () => {
    const game = resolvePendingCardEffects(queueEntry(setup())).gameState;
    const effect = game.activeEffect!;
    expect(effect).toMatchObject({
      abilityId: ON_ENTER,
      selectableCardIds: [TARGET],
      confirmSelectionLabel: '变为待机状态',
    });
    for (const invalid of [EQUAL, SOURCE, null]) {
      expect(confirmActiveEffectStep(game, P1, effect.id, invalid)).toBe(game);
    }
    const resolved = confirmActiveEffectStep(game, P1, effect.id, TARGET);
    expect(resolved.players[1].memberSlots.cardStates.get(TARGET)?.orientation).toBe(WAITING);
    expect(resolved.players[1].memberSlots.cardStates.get(EQUAL)?.orientation).toBe(ACTIVE);
    expect(
      resolved.eventLog.some(
        ({ event }) =>
          event.eventType === TriggerCondition.ON_MEMBER_STATE_CHANGED &&
          event.cardInstanceId === TARGET
      )
    ).toBe(true);
    expect(resolved.activeEffect).toBeNull();
  });

  it('uses the original stage object’s last known BLADE after the source re-enters on the side', () => {
    const queued = queueEntry(setup());
    const left = returnStageMemberToHandAndEnqueueTriggers(
      queued,
      P1,
      SOURCE,
      enqueueTriggeredCardEffects
    );
    expect(left).toBeTruthy();
    const state = updatePlayer(left!.gameState, P1, (player) => ({
      ...player,
      hand: { ...player.hand, cardIds: [] },
      memberSlots: placeCardInSlot(
        removeCardFromSlot(player.memberSlots, RIGHT),
        RIGHT,
        SOURCE,
        FACE_UP
      ),
    }));
    const reentered = emitGameEvent(
      state,
      createEnterStageEvent(SOURCE, ZoneType.HAND, RIGHT, P1, P1)
    );
    expect(getMemberEffectiveBladeCount(reentered, P1, SOURCE)).toBe(4);
    const started = resolvePendingCardEffects(reentered).gameState;
    expect(started.activeEffect?.selectableCardIds).toEqual([TARGET]);
    const resolved = confirmActiveEffectStep(started, P1, started.activeEffect!.id, TARGET);
    expect(resolved.players[1].memberSlots.cardStates.get(TARGET)?.orientation).toBe(WAITING);
  });

  it('rechecks targets at submit when newly gained BLADE invalidates the only choice', () => {
    const game = resolvePendingCardEffects(queueEntry(setup())).gameState;
    const state = addLiveModifier(game, {
      kind: 'BLADE',
      target: 'SOURCE_MEMBER',
      playerId: P2,
      sourceCardId: TARGET,
      abilityId: 'test:blade-plus-one',
      countDelta: 1,
    });
    const resolved = confirmActiveEffectStep(state, P1, game.activeEffect!.id, TARGET);
    expect(resolved.players[1].memberSlots.cardStates.get(TARGET)?.orientation).toBe(ACTIVE);
    expect(resolved.activeEffect).toBeNull();
  });
});
