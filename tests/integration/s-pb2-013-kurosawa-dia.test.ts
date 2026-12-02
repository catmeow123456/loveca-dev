import { describe, expect, it } from 'vitest';
import {
  S_PB2_013_CONTINUOUS_HAND_COST_MINUS_THREE_IF_AZALEA_GREEN_FIVE_ABILITY_ID as CONTINUOUS,
  S_PB2_013_ON_ENTER_AZALEA_GREEN_TEN_RECOVER_LIVE_ABILITY_ID as ON_ENTER,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID } from '../../src/application/card-effects/runtime/public-card-selection-confirmation';
import { getHandMemberEffectiveCost } from '../../src/application/effects/play-member-cost';
import {
  createAutoAdvancePublicCardSelectionCommand,
  createConfirmEffectStepCommand,
  createPlayMemberToSlotCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { queryNormalMemberPlay } from '../../src/application/normal-member-play';
import { createCardInstance, createHeartIcon } from '../../src/domain/entities/card';
import { registerCards, updatePlayer } from '../../src/domain/entities/game';
import {
  addCardToStatefulZone,
  getActiveEnergyIds,
  placeCardInSlot,
} from '../../src/domain/entities/zone';
import { addLiveModifier } from '../../src/domain/rules/live-modifiers';
import { getMemberEffectiveCost } from '../../src/domain/rules/member-effective-cost';
import { createPublicObjectId, projectPlayerViewState } from '../../src/online/projector';
import {
  CardType,
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
} from '../../src/shared/types/enums';
import { gameWithCards, live, member, P1, P2 } from '../helpers/card-effect-zone-fixture';
import {
  getDecember02LiveData,
  getDecember02MemberData,
} from '../helpers/december-02-draft-effects';

const BASE = 'PL!S-pb2-013';
const SOURCE = 'dia';
const TARGET = 'amazing-travel-dna';
const FILLER = 'stage-support';
const CENTER = SlotPosition.CENTER;
const FACE_UP = { face: FaceState.FACE_UP, orientation: OrientationState.ACTIVE };

function setup({
  rare = 'P+',
  energyCount = 20,
  greenCount = 4,
  greenBonus = 0,
  includeRecoveryTarget = true,
} = {}) {
  const energies = Array.from({ length: energyCount }, (_, index) => {
    const id = `energy-${index}`;
    return createCardInstance({ cardType: CardType.ENERGY, cardCode: id, name: id }, P1, id);
  });
  const cards = [
    member(SOURCE, getDecember02MemberData(`${BASE}-${rare}`)),
    member(FILLER, {
      cost: 6,
      unitNameRaw: 'AZALEA',
      unitName: 'Azalea',
      groupNames: ['Aqours'],
      hearts: [createHeartIcon(HeartColor.GREEN, greenCount)],
    }),
    member('text-only-stage', {
      unitNameRaw: 'CYaRon!',
      groupNames: ['Aqours'],
      cardText: '『AZALEA』',
      hearts: [createHeartIcon(HeartColor.GREEN, 12)],
    }),
    member('waiting-azalea-member', { unitName: 'AZALEA' }),
    live('guilty-kiss-live', getDecember02LiveData('PL!S-pb2-042')),
    live(TARGET, getDecember02LiveData('PL!S-pb2-041')),
    member('own-deck'),
    member('opponent-deck', {}, P2),
  ];
  let game = registerCards(gameWithCards(cards), energies);
  game = updatePlayer({ ...game, currentPhase: GamePhase.MAIN_PHASE }, P1, (player) => ({
    ...player,
    mainDeck: { ...player.mainDeck, cardIds: ['own-deck'] },
    hand: { ...player.hand, cardIds: [SOURCE] },
    waitingRoom: {
      ...player.waitingRoom,
      cardIds: [
        'waiting-azalea-member',
        'guilty-kiss-live',
        ...(includeRecoveryTarget ? [TARGET] : []),
      ],
    },
    energyZone: energies.reduce(
      (zone, card) => addCardToStatefulZone(zone, card.instanceId, FACE_UP),
      player.energyZone
    ),
    memberSlots: placeCardInSlot(
      placeCardInSlot(player.memberSlots, SlotPosition.LEFT, FILLER, {
        ...FACE_UP,
        orientation: OrientationState.WAITING,
      }),
      SlotPosition.RIGHT,
      'text-only-stage',
      FACE_UP
    ),
  }));
  game = updatePlayer(game, P2, (player) => ({
    ...player,
    mainDeck: { ...player.mainDeck, cardIds: ['opponent-deck'] },
  }));
  if (greenBonus !== 0) {
    game = addLiveModifier(game, {
      kind: 'HEART',
      target: 'SOURCE_MEMBER',
      playerId: P1,
      sourceCardId: FILLER,
      abilityId: 'test:green-heart',
      hearts: [createHeartIcon(HeartColor.GREEN, greenBonus)],
    });
  }
  let now = 10_000;
  const session = createGameSession({ now: () => now });
  session.restoreRuntimeState({ authorityState: game, currentPublicSeq: 0 });
  return {
    session,
    setNow: (next: number) => {
      now = next;
    },
  };
}

function play(session: ReturnType<typeof createGameSession>, slot: SlotPosition = CENTER) {
  return session.executeCommand(
    createPlayMemberToSlotCommand(P1, SOURCE, slot, {
      relayMode: slot === CENTER ? 'NONE' : 'SINGLE',
    })
  );
}

describe('PL!S-pb2-013 费用20 黑泽黛雅', () => {
  it('registers independent hand continuous and on-enter definitions across rarities', () => {
    for (const rare of ['P+', 'R', 'UNSEEN']) {
      expect(getCardAbilityDefinitionsForCardCode(`${BASE}-${rare}`)).toEqual([
        expect.objectContaining({
          abilityId: CONTINUOUS,
          baseCardCodes: [BASE],
          sourceZone: 'HAND',
          effectText:
            '【常时】只要存在于自己的舞台的『AZALEA』的成员持有的[緑ハート]合计大于等于５个，存在于手牌的此成员卡的费用减少３。',
        }),
        expect.objectContaining({
          abilityId: ON_ENTER,
          baseCardCodes: [BASE],
          effectText:
            '【登场】存在于自己的舞台的『AZALEA』的成员持有的[緑ハート]合计大于等于１０个的场合，从自己的休息室将１张『AZALEA』的LIVE卡加入手牌。',
        }),
      ]);
    }
  });

  it('requires and spends the full printed 20 in RULES mode when the AZALEA total is four', () => {
    const insufficient = setup({ energyCount: 17 });
    expect(play(insufficient.session).success).toBe(false);
    expect(insufficient.session.state?.players[0].hand.cardIds).toEqual([SOURCE]);
    expect(getActiveEnergyIds(insufficient.session.state!.players[0].energyZone)).toHaveLength(17);

    const { session } = setup();
    expect(session.state?.manualOperationMode).toBe('RULES');
    expect(getHandMemberEffectiveCost(session.state!, P1, SOURCE)).toBe(20);
    const played = play(session);
    expect(played.success, played.error).toBe(true);
    expect(getActiveEnergyIds(session.state!.players[0].energyZone)).toHaveLength(0);
    expect(session.state?.players[0].memberSlots.slots[CENTER]).toBe(SOURCE);
    expect(session.state?.players[0].waitingRoom.cardIds).toContain(TARGET);
    expect(session.state?.activeEffect?.selectableCardIds ?? []).toEqual([]);
  });

  it('spends 17 using effective green Hearts and publicly takes the chosen LIVE at exactly ten', () => {
    const { session, setNow } = setup({ rare: 'R', greenBonus: 1 });
    expect(getHandMemberEffectiveCost(session.state!, P1, SOURCE)).toBe(17);
    const playQuery = queryNormalMemberPlay(session.state!, {
      playerId: P1,
      cardId: SOURCE,
      targetSlot: CENTER,
      relayMode: 'NONE',
    });
    expect(playQuery).toMatchObject({
      ok: true,
      plan: {
        modifiedCost: 17,
        actualEnergyCost: 17,
        costModifiers: [expect.objectContaining({ id: CONTINUOUS, amount: 3 })],
      },
    });
    const played = play(session);
    expect(played.success, played.error).toBe(true);
    expect(getActiveEnergyIds(session.state!.players[0].energyZone)).toHaveLength(3);
    expect(getHandMemberEffectiveCost(session.state!, P1, SOURCE)).toBeNull();
    expect(getMemberEffectiveCost(session.state!, P1, SOURCE)).toBe(20);
    const effect = session.state!.activeEffect!;
    expect(effect).toMatchObject({
      abilityId: ON_ENTER,
      selectableCardIds: [TARGET],
      canSkipSelection: false,
      confirmSelectionLabel: '加入手牌',
    });
    for (const wrong of [null, 'waiting-azalea-member', 'guilty-kiss-live']) {
      expect(
        session.executeCommand(createConfirmEffectStepCommand(P1, effect.id, wrong)).success
      ).toBe(false);
    }
    expect(
      session.executeCommand(createConfirmEffectStepCommand(P1, effect.id, TARGET)).success
    ).toBe(true);
    const reveal = session.state!.activeEffect!;
    const deadline = reveal.publicCardSelectionAutoAdvanceAt!;
    expect(reveal).toMatchObject({
      stepId: PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID,
      revealedCardIds: [TARGET],
    });
    for (const playerId of [P1, P2]) {
      expect(
        projectPlayerViewState(session.state!, playerId, { now: 10_000 }).activeEffect
      ).toMatchObject({ revealedObjectIds: [createPublicObjectId(TARGET)] });
    }
    expect(session.state?.players[0].hand.cardIds).toEqual([]);
    setNow(deadline - 1);
    expect(
      session.executeCommand(createAutoAdvancePublicCardSelectionCommand(P2, effect.id, deadline))
        .success
    ).toBe(false);
    setNow(deadline);
    expect(
      session.executeCommand(createAutoAdvancePublicCardSelectionCommand(P2, effect.id, deadline))
        .success
    ).toBe(true);
    expect(session.state?.players[0].hand.cardIds).toEqual([TARGET]);
    expect(session.state?.players[0].waitingRoom.cardIds).toEqual([
      'waiting-azalea-member',
      'guilty-kiss-live',
    ]);
    expect(session.state?.activeEffect).toBeNull();
  });

  it('takes its discount before relay, then checks recovery after the replaced AZALEA member leaves', () => {
    const { session } = setup({ energyCount: 11, greenCount: 5 });
    const played = play(session, SlotPosition.LEFT);
    expect(played.success, played.error).toBe(true);
    const player = session.state!.players[0];
    expect(getActiveEnergyIds(player.energyZone)).toEqual([]);
    expect(player.memberSlots.slots[SlotPosition.LEFT]).toBe(SOURCE);
    expect(player.waitingRoom.cardIds).toEqual(expect.arrayContaining([TARGET, FILLER]));
    expect(player.hand.cardIds).toEqual([]);
    expect(session.state?.activeEffect?.selectableCardIds ?? []).toEqual([]);
  });

  it('continues when ten green Hearts are present but no matching LIVE remains', () => {
    const { session } = setup({ greenCount: 5, includeRecoveryTarget: false });
    expect(play(session).success).toBe(true);
    const effect = session.state?.activeEffect;
    expect(effect?.selectableCardIds ?? []).toEqual([]);
    if (effect) {
      expect(session.executeCommand(createConfirmEffectStepCommand(P1, effect.id)).success).toBe(
        true
      );
    }
    expect(session.state?.players[0].hand.cardIds).toEqual([]);
    expect(session.state?.pendingAbilities).toEqual([]);
    expect(session.state?.activeEffect).toBeNull();
  });
});
