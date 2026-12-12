import { describe, expect, it } from 'vitest';
import { resolvePendingCardEffects } from '../../src/application/card-effect-runner';
import { PR_ON_ENTER_DISCARD_LOOK_FIVE_MEMBER_ABILITY_ID as LOOK_FIVE } from '../../src/application/card-effects/ability-ids';
import {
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
import { updatePlayer } from '../../src/domain/entities/game';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import { createPublicObjectId } from '../../src/online/projector';
import {
  CardType,
  GamePhase,
  SlotPosition,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { getPrCardDefinition } from '../fixtures/pr-dec12';
import { gameWith, hand, live, member, P1, P2, stage } from '../helpers/modifier-workflow-fixtures';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const sayaka = getPrCardDefinition('PL!HS-PR-048-PR');
const kasumi = getPrCardDefinition('PL!N-PR-042-PR');
const chisato = getPrCardDefinition('PL!SP-PR-038-PR');
const cost = live('cost');
const target = member('other-group', 'target', P1, { groupNames: ['Aqours'], cost: 15 });
const cards = [live('one'), member('two'), live('three'), live('four'), target, member('six')];
const ids = (items: readonly CardInstance[]) => items.map((c) => c.instanceId);

function enter(data: MemberCardData, deck: readonly CardInstance[] = cards) {
  const source = createCardInstance(data, P1, 'source');
  const energy = Array.from({ length: data.cost }, (_, i) =>
    createCardInstance({ cardCode: 'energy', name: '能量', cardType: CardType.ENERGY }, P1, 'e' + i)
  );
  const game = hand(gameWith([source, cost, ...deck, ...energy]), [source, cost]);
  let now = 1000;
  const session = createGameSession({ now: () => now });
  const state = updatePlayer(game, P1, (p) => ({
    ...p,
    energyZone: energy.reduce((zone, c) => addCardToStatefulZone(zone, c.instanceId), p.energyZone),
    mainDeck: { ...p.mainDeck, cardIds: ids(deck) },
  }));
  session.restoreRuntimeState({
    authorityState: { ...state, isStarted: true, currentPhase: GamePhase.MAIN_PHASE, turnCount: 2 },
    currentPublicSeq: 0,
  });
  expect(session.manualOperationMode).toBe('RULES');
  expect(
    session.executeCommand(createPlayMemberToSlotCommand(P1, 'source', SlotPosition.LEFT)).success
  ).toBe(true);
  expect(session.state!.activeEffect).toMatchObject({
    abilityId: LOOK_FIVE,
    effectText: data.cardTextCn,
    selectableCardIds: ['cost'],
    canSkipSelection: true,
  });
  return {
    session,
    select: (id?: string, player = P1, selected?: readonly string[]) =>
      session.executeCommand(
        createConfirmEffectStepCommand(
          player,
          session.state!.activeEffect!.id,
          id,
          undefined,
          undefined,
          undefined,
          selected
        )
      ).success,
    advance: (offset = 0) => {
      const effect = session.state!.activeEffect!;
      const at = effect.publicRevealAutoAdvanceAt!;
      now = at + offset;
      return session.executeCommand(
        createAutoAdvancePublicRevealCommand(P2, effect.id, at, effect.publicRevealGeneration!)
      ).success;
    },
  };
}

describe.each([sayaka, kasumi, chisato])('$cardCode 费用13「$nameCn」', (data) => {
  it('支付印刷费用，弃一手后仅私密检视顶五，可公开一张任意团体成员再拿取', () => {
    expectMemberPlayAtPrintedCost(data);
    const { session, select, advance } = enter(data);
    expect(select('source')).toBe(false);
    expect(select('cost')).toBe(true);
    const seen = ids(cards.slice(0, 5));
    expect(session.state!.activeEffect).toMatchObject({
      effectText: data.cardTextCn,
      inspectionCardIds: seen,
      selectableCardIds: ['two', 'target'],
      confirmSelectionLabel: '公开并加入手牌',
      canSkipSelection: true,
    });
    const surfaces = (player: string) => {
      const view = session.getPlayerViewState(player)!;
      return seen.map((id) => view.objects[createPublicObjectId(id)]?.surface);
    };
    expect(surfaces(P1)).toEqual(seen.map(() => 'FRONT'));
    expect(surfaces(P2)).toEqual(seen.map(() => 'BACK'));
    expect(session.getPlayerViewState(P2)!.activeEffect?.selectableObjectIds).toBeUndefined();
    expect(select('target', P2)).toBe(false);
    expect(select('one')).toBe(false);
    expect(select('six')).toBe(false);
    expect(select(undefined, P1, ['two', 'target'])).toBe(false);
    expect(select('target')).toBe(true);
    expect(surfaces(P2)).toEqual(['BACK', 'BACK', 'BACK', 'BACK', 'FRONT']);
    expect(advance(-1)).toBe(false);
    expect(session.state!.players[0].hand.cardIds).toEqual([]);
    expect(advance()).toBe(true);
    const result = session.state!;
    expect(result.players[0].hand.cardIds).toEqual(['target']);
    expect(result.players[0].waitingRoom.cardIds).toEqual(['cost', 'one', 'two', 'three', 'four']);
    expect(result.players[0].mainDeck.cardIds).toEqual(['six']);
    expect(
      result.eventLog
        .map(({ event }) => event)
        .filter((e) => e.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM)
    ).toMatchObject([
      { fromZone: ZoneType.HAND, cardInstanceIds: ['cost'] },
      { fromZone: ZoneType.MAIN_DECK, cardInstanceIds: ['one', 'two', 'three', 'four'] },
    ]);
    expect(result.inspectionZone.cardIds).toEqual([]);
    expect(result.activeEffect).toBeNull();
    expect(result.pendingAbilities).toEqual([]);
  });

  it('放弃费用时手牌和卡组都不移动', () => {
    const { session, select } = enter(data);
    expect(select()).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toEqual(['cost']);
    expect(session.state!.players[0].mainDeck.cardIds).toEqual(ids(cards));
    expect(session.state!.activeEffect).toBeNull();
  });

  it.each([true, false])('已付费可以不拿牌，候选存在=%s', (hasTarget) => {
    const deck = hasTarget ? cards : cards.map((_, i) => live('song' + i));
    const { session, select } = enter(data, deck);
    expect(select('cost')).toBe(true);
    expect(session.state!.activeEffect!.selectableCardIds).toEqual(
      hasTarget ? ['two', 'target'] : []
    );
    expect(select()).toBe(true);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual([
      'cost',
      ...ids(deck.slice(0, 5)),
    ]);
    expect(session.state!.players[0].hand.cardIds).toEqual([]);
    expect(session.state!.activeEffect).toBeNull();
  });
});

it('短库只检视实际可用的牌，余牌送休息室后立即刷新回空卡组', () => {
  const { session, select, advance } = enter(sayaka, [target]);
  expect(select('cost')).toBe(true);
  expect(session.state!.inspectionZone.cardIds).toEqual(['target', 'cost']);
  expect(select('target')).toBe(true);
  expect(advance()).toBe(true);
  expect(session.state!.players[0].hand.cardIds).toEqual(['target']);
  const result = session.state!;
  expect(
    result.eventLog
      .map(({ event }) => event)
      .filter((event) => event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM)
  ).toMatchObject([
    { fromZone: ZoneType.HAND, cardInstanceIds: ['cost'] },
    { fromZone: ZoneType.MAIN_DECK, cardInstanceIds: ['cost'] },
  ]);
  expect(result.players[0].waitingRoom.cardIds).toEqual([]);
  expect(result.players[0].mainDeck.cardIds).toEqual(['cost']);
});

it('显式免除授予能力的费用时在空手状态下按原卡检视，不继承宿主的选择条件', () => {
  const host = member('PL!S-pb2-024-N', 'host');
  const game = updatePlayer(stage(gameWith([host, ...cards]), [host]), P1, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: ids(cards) },
  }));
  const invoke = (waiveActivationCosts: boolean) =>
    resolvePendingCardEffects({
      ...game,
      currentPhase: GamePhase.MAIN_PHASE,
      pendingAbilities: [
        {
          id: 'granted',
          sourceCardId: 'host',
          controllerId: P1,
          abilityId: LOOK_FIVE,
          mandatory: true,
          timingId: TriggerCondition.ON_ENTER_STAGE,
          eventIds: [],
          onEnterInvocation: {
            definitionSourceCardCode: kasumi.cardCode,
            waiveActivationCosts,
            grantId: 'grant',
          },
        },
      ],
    }).gameState;
  expect(invoke(false).activeEffect).toBeNull();
  expect(invoke(true).activeEffect).toMatchObject({
    effectText: kasumi.cardTextCn,
    inspectionCardIds: ids(cards.slice(0, 5)),
    selectableCardIds: ['two', 'target'],
  });
});
