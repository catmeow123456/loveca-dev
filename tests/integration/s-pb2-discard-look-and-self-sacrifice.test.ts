import { describe, expect, it } from 'vitest';
import { resolvePendingCardEffects } from '../../src/application/card-effect-runner';
import {
  N_BP8_017_ACTIVATED_SELF_TO_WAITING_RECOVER_LIVE_ABILITY_ID as CHIKA,
  S_BP7_005_ACTIVATED_DISCARD_TWO_DELEGATE_TWO_ON_ENTER_ABILITY_ID as DELEGATE,
  S_CL1_009_ACTIVATED_SELF_SACRIFICE_RECOVER_MEMBER_ABILITY_ID as RIKO,
  S_PB2_024_ON_ENTER_DISCARD_LOOK_TOP_GUILTY_KISS_ABILITY_ID as YOSHIKO,
  S_PB2_025_ON_ENTER_DISCARD_LOOK_TOP_AZALEA_ABILITY_ID as HANAMARU,
  S_PB2_027_ON_ENTER_DISCARD_LOOK_TOP_CYARON_ABILITY_ID as RUBY,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID } from '../../src/application/card-effects/runtime/public-card-selection-confirmation';
import { PUBLIC_REVEAL_DWELL_STEP_ID } from '../../src/application/card-effects/runtime/public-reveal-dwell';
import {
  createActivateAbilityCommand,
  createAutoAdvancePublicCardSelectionCommand,
  createAutoAdvancePublicRevealCommand,
  createConfirmEffectStepCommand,
  createPlayMemberToSlotCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import {
  createCardInstance,
  type CardInstance,
  type MemberCardData,
} from '../../src/domain/entities/card';
import { emitGameEvent, updatePlayer, type GameState } from '../../src/domain/entities/game';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import {
  createEnterWaitingRoomEvent,
  type EnterWaitingRoomEvent,
} from '../../src/domain/events/game-events';
import { createPublicObjectId } from '../../src/online/projector';
import {
  CardType,
  GamePhase,
  OrientationState,
  SlotPosition,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { getBaseCardCode } from '../../src/shared/utils/card-code';
import { getPb2CardDefinition } from '../fixtures/s-pb2-dec12';
import { gameWith, hand, live, member, P1, P2, stage } from '../helpers/modifier-workflow-fixtures';

const ids = (cards: readonly CardInstance[]) => cards.map(({ instanceId }) => instanceId);

function setup(
  data: MemberCardData,
  options: {
    deck?: readonly CardInstance[];
    waiting?: readonly CardInstance[];
    otherHand?: readonly CardInstance[];
    onStage?: readonly CardInstance[];
    energyCount?: number;
  } = {}
) {
  const {
    deck = [member('tail')],
    waiting = [],
    otherHand = [],
    onStage = [],
    energyCount = data.cost,
  } = options;
  const source = createCardInstance(data, P1, 'source');
  const energy = Array.from({ length: energyCount }, (_, i) =>
    createCardInstance(
      { cardType: CardType.ENERGY, cardCode: 'energy', name: 'energy' },
      P1,
      `e${i}`
    )
  );
  const game = gameWith([source, ...deck, ...waiting, ...otherHand, ...onStage, ...energy]);
  const state = updatePlayer(stage(hand(game, [source, ...otherHand]), onStage), P1, (player) => ({
    ...player,
    mainDeck: { ...player.mainDeck, cardIds: ids(deck) },
    waitingRoom: { ...player.waitingRoom, cardIds: ids(waiting) },
    energyZone: energy.reduce(
      (zone, card) => addCardToStatefulZone(zone, card.instanceId),
      player.energyZone
    ),
  }));
  let now = 1000;
  const session = createGameSession({ now: () => now });
  session.restoreRuntimeState({
    authorityState: { ...state, currentPhase: GamePhase.MAIN_PHASE, turnCount: 2, isStarted: true },
    currentPublicSeq: 0,
  });
  expect(session.manualOperationMode).toBe('RULES');
  return {
    session,
    play: () =>
      session.executeCommand(createPlayMemberToSlotCommand(P1, 'source', SlotPosition.RIGHT)),
    confirm: (cardId?: string, option?: string, cards?: readonly string[]) =>
      session.executeCommand(
        createConfirmEffectStepCommand(
          P1,
          session.state!.activeEffect!.id,
          cardId,
          undefined,
          undefined,
          option,
          cards
        )
      ),
    advance: (earlyBy = 0) => {
      const effect = session.state!.activeEffect!;
      const deadline = effect.publicRevealAutoAdvanceAt ?? effect.publicCardSelectionAutoAdvanceAt!;
      now = deadline - earlyBy;
      return session.executeCommand(
        effect.stepId === PUBLIC_REVEAL_DWELL_STEP_ID
          ? createAutoAdvancePublicRevealCommand(
              P2,
              effect.id,
              deadline,
              effect.publicRevealGeneration!
            )
          : createAutoAdvancePublicCardSelectionCommand(P2, effect.id, deadline)
      );
    },
  };
}

function waitingMoves(state: GameState) {
  return state.eventLog
    .map(({ event }) => event)
    .filter(
      (event): event is EnterWaitingRoomEvent =>
        event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM
    )
    .map(({ fromZone, cardInstanceIds }) => [fromZone, cardInstanceIds]);
}

describe.each([
  {
    data: getPb2CardDefinition('PL!S-pb2-024-N'),
    abilityId: YOSHIKO,
    count: 4,
    unit: 'Guilty Kiss',
  },
  { data: getPb2CardDefinition('PL!S-pb2-025-N'), abilityId: HANAMARU, count: 5, unit: 'AZALEA' },
  { data: getPb2CardDefinition('PL!S-pb2-027-N'), abilityId: RUBY, count: 3, unit: 'CYaRon!' },
])('$data.cardCode 费用$data.cost「$data.name」', ({ data, abilityId, count, unit }) => {
  const discard = member('discard');
  const match = createCardInstance(data, P1, 'matching-member');
  const song = live('matching-live', 'matching-live', { unitName: unit });
  const decoys = Array.from({ length: count - 2 }, (_, i) => {
    const id = `decoy-${i}`;
    return member(id, id, P1, { groupNames: ['Aqours', unit], unitName: 'other', cardText: unit });
  });
  const inspected = [match, ...decoys, song];
  const tail = live('tail', 'tail', { unitName: unit });
  const deck = [...inspected, tail];

  it('登记全罕度，实际付费登场后私密检视，只公开所选小队卡并整批移动余牌', () => {
    const base = getBaseCardCode(data.cardCode);
    for (const code of [data.cardCode, `${base}-UNSEEN`]) {
      expect(getCardAbilityDefinitionsForCardCode(code)).toEqual([
        expect.objectContaining({
          abilityId,
          baseCardCodes: [base],
          implemented: true,
          queued: true,
          triggerCondition: TriggerCondition.ON_ENTER_STAGE,
          effectText: data.cardTextCn,
          delegatedOnEnterFromWaitingRoomPolicy: {
            decision: 'ALLOW',
            reason: 'PLAYER_RESOURCE_COST',
          },
        }),
      ]);
    }
    const { session, play, confirm, advance } = setup(data, { deck, otherHand: [discard] });
    expect(play().success).toBe(true);
    expect(
      [...session.state!.players[0].energyZone.cardStates.values()].filter(
        ({ orientation }) => orientation === OrientationState.WAITING
      )
    ).toHaveLength(data.cost);
    expect(session.state!.activeEffect).toMatchObject({
      abilityId,
      effectText: data.cardTextCn,
      selectableCardIds: ['discard'],
      skipSelectionLabel: '不发动',
    });
    expect(confirm('source').success).toBe(false);
    expect(confirm('discard').success).toBe(true);
    expect(session.state!.activeEffect).toMatchObject({
      effectText: data.cardTextCn,
      selectableCardIds: ids([match, song]),
      inspectionCardIds: ids(inspected),
      confirmSelectionLabel: '公开并加入手牌',
      skipSelectionLabel: '全部放置入休息室',
    });
    const surfaces = (playerId: string) => {
      const view = session.getPlayerViewState(playerId)!;
      return ids(inspected).map((id) => view.objects[createPublicObjectId(id)]?.surface);
    };
    expect(surfaces(P1)).toEqual(inspected.map(() => 'FRONT'));
    expect(surfaces(P2)).toEqual(inspected.map(() => 'BACK'));
    expect(session.getPlayerViewState(P2)!.activeEffect?.selectableObjectIds).toBeUndefined();
    for (const id of ids([...decoys, tail])) expect(confirm(id).success).toBe(false);
    expect(confirm(undefined, undefined, ids([match, song])).success).toBe(false);
    expect(confirm(song.instanceId).success).toBe(true);
    expect(session.state!.activeEffect?.stepId).toBe(PUBLIC_REVEAL_DWELL_STEP_ID);
    expect(session.state!.inspectionZone.revealedCardIds).toEqual(ids([song]));
    expect(surfaces(P2)).toEqual(inspected.map((card) => (card === song ? 'FRONT' : 'BACK')));
    expect(advance(1).success).toBe(false);
    expect(session.state!.players[0].hand.cardIds).toEqual([]);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['discard']);
    expect(advance().success).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toEqual(ids([song]));
    expect(session.state!.players[0].mainDeck.cardIds).toEqual(ids([tail]));
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(ids([discard, match, ...decoys]));
    expect(waitingMoves(session.state!)).toEqual([
      [ZoneType.HAND, ['discard']],
      [ZoneType.MAIN_DECK, ids([match, ...decoys])],
    ]);
    expect(session.state!.inspectionZone.cardIds).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.pendingAbilities).toEqual([]);
  });

  it('能量不足不能登场，登场后可以放弃费用，空手直接结束', () => {
    expect(setup(data, { deck, energyCount: data.cost - 1 }).play().success).toBe(false);
    for (const otherHand of [[discard], []]) {
      const { session, play, confirm } = setup(data, { deck, otherHand });
      expect(play().success).toBe(true);
      if (otherHand.length) expect(confirm().success).toBe(true);
      expect(session.state!.players[0].mainDeck.cardIds).toEqual(ids(deck));
      expect(session.state!.players[0].hand.cardIds).toEqual(ids(otherHand));
      expect(waitingMoves(session.state!)).toEqual([]);
      expect(session.state!.activeEffect).toBeNull();
    }
  });

  it.each([true, false])('已弃手后选零张，保留私密检视直到确认（有目标 %s）', (hasTarget) => {
    const top = hasTarget ? inspected : [...decoys, member('first'), member('last')];
    const { session, play, confirm } = setup(data, { deck: [...top, tail], otherHand: [discard] });
    expect(play().success).toBe(true);
    expect(confirm('discard').success).toBe(true);
    expect(session.state!.inspectionZone.cardIds).toEqual(ids(top));
    expect(session.state!.activeEffect?.selectableCardIds).toEqual(
      hasTarget ? ids([match, song]) : []
    );
    expect(confirm().success).toBe(true);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(ids([discard, ...top]));
    expect(session.state!.players[0].hand.cardIds).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
  });

  it('短库保留原顺序并洗回费用牌，仅检视实际可用牌', () => {
    const { session, play, confirm } = setup(data, { deck: [match], otherHand: [discard] });
    expect(play().success).toBe(true);
    expect(confirm('discard').success).toBe(true);
    expect(session.state!.inspectionZone.cardIds).toEqual(ids([match, discard]));
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual([]);
    expect(session.state!.activeEffect?.selectableCardIds).toEqual(ids([match]));
    expect(confirm().success).toBe(true);
    expect(waitingMoves(session.state!)).toEqual([
      [ZoneType.HAND, ['discard']],
      [ZoneType.MAIN_DECK, ids([match, discard])],
    ]);
    expect(session.state!.activeEffect).toBeNull();
  });

  it('仅在授予调用显式免除发动费用时，空手也能按原卡的小队和张数检视', () => {
    // Exercise the workflow contract with a synthetic grant, independently of host eligibility.
    const host = member('host');
    const game = updatePlayer(stage(gameWith([host, ...deck]), [host]), P1, (player) => ({
      ...player,
      mainDeck: { ...player.mainDeck, cardIds: ids(deck) },
    }));
    const invoke = (waiveActivationCosts: boolean) =>
      resolvePendingCardEffects({
        ...game,
        currentPhase: GamePhase.MAIN_PHASE,
        pendingAbilities: [
          {
            id: 'grant',
            sourceCardId: host.instanceId,
            controllerId: P1,
            abilityId,
            mandatory: true,
            timingId: TriggerCondition.ON_ENTER_STAGE,
            eventIds: [],
            onEnterInvocation: {
              definitionSourceCardCode: data.cardCode,
              waiveActivationCosts,
              grantId: 'synthetic-grant',
            },
          },
        ],
      }).gameState;
    expect(invoke(false).inspectionZone.cardIds).toEqual([]);
    expect(invoke(true).activeEffect).toMatchObject({
      sourceCardId: host.instanceId,
      effectText: data.cardTextCn,
      inspectionCardIds: ids(inspected),
      selectableCardIds: ids([match, song]),
    });
  });

  it('渡边曜再次发动时需另外弃手，结算后继续曜的登场能力', () => {
    const you = member('PL!S-bp7-005-P', 'you', P1, {
      cost: 15,
      blade: 6,
      groupNames: ['Aqours'],
      unitName: '「CYaRon！」',
    });
    const { session, play, confirm } = setup(data, {
      deck,
      onStage: [member('other-group'), you],
      otherHand: [member('one'), member('two'), discard],
    });
    expect(play().success).toBe(true);
    expect(confirm().success).toBe(true);
    expect(session.executeCommand(createActivateAbilityCommand(P1, 'you', DELEGATE)).success).toBe(
      true
    );
    expect(confirm(undefined, undefined, ['one', 'two']).success).toBe(true);
    expect(confirm('source').success).toBe(true);
    expect(confirm(undefined, 'target-first').success).toBe(true);
    expect(session.state!.activeEffect).toMatchObject({
      abilityId,
      sourceCardId: 'source',
      selectableCardIds: ['discard'],
    });
    expect(confirm('discard').success).toBe(true);
    expect(session.state!.inspectionZone.cardIds).toEqual(ids(inspected));
    expect(confirm().success).toBe(true);
    expect(session.state!.activeEffect?.sourceCardId).toBe('you');
    expect(confirm('one').success).toBe(true);
    expect(confirm('you').success).toBe(true);
    expect(session.state!.delegatedAbilitySequence).toBeNull();
    expect(session.state!.activeEffect).toBeNull();
    expect(
      session.state!.eventLog.filter(
        ({ event }) => event.eventType === TriggerCondition.ON_ENTER_STAGE
      )
    ).toHaveLength(1);
  });
});

const chika = getPb2CardDefinition('PL!S-pb2-028-N');
const riko = getPb2CardDefinition('PL!S-pb2-029-N');
describe.each([
  { data: chika, abilityId: CHIKA, targets: ['song'], chosen: 'song', invalid: 'member' },
  { data: riko, abilityId: RIKO, targets: ['member', 'source'], chosen: 'source', invalid: 'song' },
])('$data.cardCode 费用2「$data.name」', ({ data, abilityId, targets, chosen, invalid }) => {
  it('实际登场并起动，先离场再按实时休息室强制选择1张，展示结束才入手', () => {
    const base = getBaseCardCode(data.cardCode);
    for (const code of [data.cardCode, `${base}-UNSEEN`]) {
      expect(getCardAbilityDefinitionsForCardCode(code)).toEqual([
        expect.objectContaining({
          abilityId,
          baseCardCodes: expect.arrayContaining([base]),
          implemented: true,
          effectText: data.cardTextCn,
          activatedUi: expect.objectContaining({ text: data.cardTextCn }),
        }),
      ]);
    }
    const { session, play, confirm, advance } = setup(data, {
      waiting: [live('song'), member('member')],
    });
    expect(play().success).toBe(true);
    expect(
      session.executeCommand(
        createActivateAbilityCommand(P1, 'source', abilityId === CHIKA ? RIKO : CHIKA)
      ).success
    ).toBe(false);
    expect(
      session.executeCommand(createActivateAbilityCommand(P1, 'source', abilityId)).success
    ).toBe(true);
    expect(session.state!.players[0].memberSlots.slots[SlotPosition.RIGHT]).toBeNull();
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['song', 'member', 'source']);
    expect(
      session
        .state!.eventLog.map(({ event }) => event.eventType)
        .filter(
          (type) =>
            type === TriggerCondition.ON_LEAVE_STAGE ||
            type === TriggerCondition.ON_ENTER_WAITING_ROOM
        )
    ).toEqual([TriggerCondition.ON_LEAVE_STAGE, TriggerCondition.ON_ENTER_WAITING_ROOM]);
    expect(waitingMoves(session.state!)).toEqual([[ZoneType.MEMBER_SLOT, ['source']]]);
    expect(session.state!.activeEffect).toMatchObject({
      abilityId,
      effectText: data.cardTextCn,
      selectableCardIds: targets,
      canSkipSelection: false,
    });
    expect(confirm().success).toBe(false);
    expect(confirm(invalid).success).toBe(false);
    expect(confirm(chosen).success).toBe(true);
    expect(session.state!.activeEffect).toMatchObject({
      stepId: PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID,
      revealedCardIds: [chosen],
    });
    expect(advance(1).success).toBe(false);
    expect(session.state!.players[0].waitingRoom.cardIds).toContain(chosen);
    expect(session.state!.players[0].hand.cardIds).toEqual([]);
    expect(advance().success).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toEqual([chosen]);
    expect(session.state!.players[0].waitingRoom.cardIds).not.toContain(chosen);
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.pendingAbilities).toEqual([]);
  });

  it('目标离开再进入休息室时，旧选择不能回收新对象', () => {
    const { session, play, confirm, advance } = setup(data, {
      waiting: [live('song'), member('member')],
    });
    expect(play().success).toBe(true);
    expect(
      session.executeCommand(createActivateAbilityCommand(P1, 'source', abilityId)).success
    ).toBe(true);
    expect(confirm(chosen).success).toBe(true);
    session.restoreRuntimeState({
      authorityState: emitGameEvent(
        session.state!,
        createEnterWaitingRoomEvent([chosen], ZoneType.HAND, P1, P1)
      ),
      currentPublicSeq: 0,
    });
    expect(advance().success).toBe(true);
    expect(session.state!.players[0].waitingRoom.cardIds).toContain(chosen);
    expect(session.state!.players[0].hand.cardIds).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
  });

  it('展示结束时目标已不在休息室，则不改选或退还离场费用', () => {
    const { session, play, confirm, advance } = setup(data, {
      waiting: [live('song'), member('member')],
    });
    expect(play().success).toBe(true);
    expect(
      session.executeCommand(createActivateAbilityCommand(P1, 'source', abilityId)).success
    ).toBe(true);
    expect(confirm(chosen).success).toBe(true);
    session.restoreRuntimeState({
      authorityState: updatePlayer(session.state!, P1, (player) => ({
        ...player,
        waitingRoom: {
          ...player.waitingRoom,
          cardIds: player.waitingRoom.cardIds.filter((id) => id !== chosen),
        },
        mainDeck: { ...player.mainDeck, cardIds: [...player.mainDeck.cardIds, chosen] },
      })),
      currentPublicSeq: 0,
    });
    expect(advance().success).toBe(true);
    expect(session.state!.players[0].mainDeck.cardIds).toContain(chosen);
    expect(session.state!.players[0].hand.cardIds).toEqual([]);
    expect(session.state!.players[0].memberSlots.slots[SlotPosition.RIGHT]).toBeNull();
    expect(session.state!.activeEffect).toBeNull();
  });
});

it('PL!S-pb2-028 费用2「高海千歌」没有LIVE仍能自送，保留费用且无公开', () => {
  const { session, play, confirm } = setup(chika);
  expect(play().success).toBe(true);
  expect(session.executeCommand(createActivateAbilityCommand(P1, 'source', CHIKA)).success).toBe(
    true
  );
  if (session.state!.activeEffect) {
    expect(session.state!.activeEffect.selectableCardIds).toEqual([]);
    expect(confirm().success).toBe(true);
  }
  expect(session.state!.activeEffect).toBeNull();
  expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['source']);
  expect(session.state!.players[0].hand.cardIds).toEqual([]);
});
