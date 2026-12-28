import { describe, expect, it } from 'vitest';
import {
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  SP_BP9_022_ON_ENTER_RELAY_BELOW_WAIT_OPPONENT_ABILITY_ID as RELAY,
  SP_BP9_011_ON_ENTER_STACK_DECK_TOP_ABILITY_ID as ENTER,
} from '../../src/application/card-effects/ability-ids';
import { hasRelayMemberWithCardsBelow } from '../../src/application/effects/relay-replacements';
import { addLiveModifier } from '../../src/domain/rules/live-modifiers';
import { emitGameEvent } from '../../src/domain/entities/game';
import { createEnterStageEvent } from '../../src/domain/events/game-events';
import { getGroupIdentityKey } from '../../src/shared/utils/card-identity';
import { projectPlayerViewState } from '../../src/online/projector';
import {
  HeartColor as H,
  OrientationState as O,
  SlotPosition as S,
  TriggerCondition as T,
  ZoneType as Z,
} from '../../src/shared/types/enums';
import { live, member, P1, P2 } from '../helpers/modifier-workflow-fixtures';
import { codes, count, energy, printed, setup } from '../helpers/december-28-draft';
import { publicBattleLogViews } from '../helpers/public-battle-log-views';

const liella = (id: string) =>
  member('Liella-' + id, id, P1, { cost: 4, groupNames: ['Liella!'], hearts: [] });
describe('PL!SP-bp9-011 费用2「鬼冢冬毬」', () => {
  it.each(['tomari', 'plus'] as const)('%s 真实登场放置卡组顶，成员触发一次，剩余牌保密', (key) => {
    const t = setup({
      inHand: [printed(key)],
      energyCount: 2,
      deck: [liella('moved'), member('unseen')],
    });
    t.play(key);
    expect(t.player().memberSlots.memberBelow.CENTER).toEqual(['moved']);
    expect(t.history(T.ON_MEMBER_PLACED_BELOW_MEMBER)).toMatchObject([
      {
        hostCardId: key,
        movedCardId: 'moved',
        fromZone: Z.MAIN_DECK,
        cause: { sourceCardId: key, playerId: P1, abilityId: ENTER },
      },
    ]);
    const moves = t
      .events()
      .filter((e) => e.type === 'CardMovedPublic' && e.from?.zone === Z.MAIN_DECK);
    expect(moves).toMatchObject([
      { actorSeat: 'FIRST', to: { zone: Z.MEMBER_SLOT, slot: S.CENTER } },
    ]);
    for (const who of [P1, P2]) {
      expect(JSON.stringify(projectPlayerViewState(t.state(), who))).toContain('Liella-moved');
      expect(t.session.getPlayerRecoveryFrame(who, 0)?.publicEvents).toEqual(t.events());
    }
    expect(JSON.stringify(t.events())).not.toContain('unseen');
    for (const rows of publicBattleLogViews(t.events()))
      expect(JSON.stringify(rows)).not.toContain('unseen');
  });
  it('复制登场能力使用实际舞台宿主，牌库顶仅移动一次', () => {
    const t = setup({ own: [liella('host')], deck: [member('top'), member('next')] });
    const g = resolvePendingCardEffects({
      ...t.state(),
      pendingAbilities: [
        {
          id: 'copy',
          abilityId: ENTER,
          controllerId: P1,
          sourceCardId: 'host',
          eventIds: [],
          mandatory: true,
          timingId: T.ON_ENTER_STAGE,
          onEnterInvocation: {
            definitionSourceCardCode: codes.plus,
            grantId: 'copy',
            waiveActivationCosts: true,
          },
        },
      ],
    }).gameState;
    expect(g.players[0].memberSlots.memberBelow.LEFT).toEqual(['top']);
    expect(g.players[0].mainDeck.cardIds).toEqual(['next']);
    expect(g.pendingAbilities).toEqual([]);
  });
  it('最后1张 LIVE 也能叠放，刷新不产生成员事件', () => {
    const t = setup({
      inHand: [printed('tomari')],
      energyCount: 2,
      deck: [live('top-live')],
      waiting: [member('refill')],
    });
    t.play('tomari');
    expect(t.player().memberSlots.memberBelow.CENTER).toEqual(['top-live']);
    expect(t.player().mainDeck.cardIds).toEqual(['refill']);
    expect(t.events().filter((e) => e.type === 'DeckRefreshed')).toHaveLength(1);
    expect(t.history(T.ON_MEMBER_PLACED_BELOW_MEMBER)).toHaveLength(0);
  });
  it('空牌库登场时先刷新，公开移动只显示下置的卡', () => {
    const t = setup({
      inHand: [printed('tomari')],
      energyCount: 2,
      deck: [],
      waiting: [liella('hidden-one'), liella('hidden-two')],
    });
    t.play('tomari');
    const [remaining] = t.player().mainDeck.cardIds;
    const [moved] = t.player().memberSlots.memberBelow.CENTER;
    expect([remaining, moved].sort()).toEqual(['hidden-one', 'hidden-two']);
    expect(t.events().filter((e) => e.type === 'DeckRefreshed')).toHaveLength(1);
    expect(
      t.events().filter((e) => e.type === 'CardMovedPublic' && e.from?.zone === Z.MAIN_DECK)
    ).toMatchObject([
      {
        actorSeat: 'FIRST',
        card: { publicObjectId: 'obj_' + moved },
        to: { zone: Z.MEMBER_SLOT, slot: S.CENTER },
      },
    ]);
    expect(JSON.stringify(t.session.getPlayerViewState(P2))).not.toContain(remaining);
    expect(JSON.stringify(t.events())).not.toContain(remaining);
    expect(t.effect()).toBeNull();
  });
  it.each([false, true])('来源离场重登后不叠，空卡组可先刷新 %s', (reenter) => {
    const t = setup({ own: [printed('plus')], deck: [], waiting: [liella('available')] });
    const event = createEnterStageEvent('plus', Z.HAND, S.LEFT, P1, P1);
    let g = enqueueTriggeredCardEffects(emitGameEvent(t.state(), event), [T.ON_ENTER_STAGE], {
      enterStageEvents: [event],
    });
    if (reenter) g = emitGameEvent(g, createEnterStageEvent('plus', Z.HAND, S.LEFT, P1, P1));
    const result = resolvePendingCardEffects(g).gameState;
    expect(result.players[0].memberSlots.memberBelow.LEFT).toEqual(reenter ? [] : ['available']);
    expect(result.pendingAbilities).toEqual([]);
  });
  it.each([false, true])('其他 Liella! 按宿主计数，能量和 LIVE 也计，自己不计 %s', (match) => {
    const t = setup({
      own: [printed('plus'), liella('other'), match ? liella('third') : member('other-group')],
      below: [
        [S.LEFT, member('self')],
        [S.CENTER, energy('battery')],
        [match ? S.CENTER : S.LEFT, member('under')],
        [S.RIGHT, live('below-live')],
      ],
    });
    t.open();
    expect(count(t.state(), 'plus', H.RED)).toBe(0);
    t.pick();
    expect(count(t.state(), 'plus', H.RED)).toBe(match ? 2 : 1);
    expect(count(t.state(), 'other', H.RED)).toBe(0);
  });
});
const foes = [member('foe', 'five', P2, { cost: 5 }), member('high', 'six', P2, { cost: 6 })];
describe('PL!SP-bp9-022 费用7「鬼冢冬毬」', () => {
  it.each([member('under'), energy('battery'), live('lower-live')])(
    '换手前有 $instanceId，离场清空后按快照结算',
    (below) => {
      const t = setup({
        own: [liella('old')],
        below: [[S.LEFT, below]],
        inHand: [printed('relay')],
        energyCount: 3,
        foes,
      });
      t.play('relay', S.LEFT);
      expect(t.history(T.ON_ENTER_STAGE)).toMatchObject([
        {
          relayReplacements: [
            { cardId: 'old', withCardsBelow: { groupKeys: [getGroupIdentityKey('Liella!')] } },
          ],
        },
      ]);
      expect(t.effect().abilityId).toBe(RELAY);
      expect(t.effect().selectableCardIds).toEqual(['five']);
      expect(t.player().memberSlots.memberBelow.LEFT).toEqual([]);
      expect(t.player().memberSlots.energyBelow.LEFT).toEqual([]);
      expect(t.session.executeCommand(t.select('six')).success).toBe(false);
      t.pick('five');
      expect(t.state().players[1].memberSlots.cardStates.get('five')?.orientation).toBe(O.WAITING);
      expect(t.history(T.ON_MEMBER_STATE_CHANGED)).toMatchObject([
        { cause: { playerId: P1, sourceCardId: 'relay', abilityId: RELAY } },
      ]);
    }
  );
  it('当前费用和目标实例重验，失效不改朝向', () => {
    const t = setup({
      own: [liella('old')],
      below: [[S.LEFT, member('below')]],
      inHand: [printed('relay')],
      energyCount: 3,
      foes,
    });
    t.restore(
      addLiveModifier(t.state(), {
        kind: 'MEMBER_COST',
        memberCardId: 'six',
        playerId: P2,
        countDelta: -1,
        sourceCardId: 'six',
        abilityId: 'discount',
      })
    );
    t.play('relay', S.LEFT);
    expect(t.effect().selectableCardIds).toEqual(['five', 'six']);
    t.restore(emitGameEvent(t.state(), createEnterStageEvent('six', Z.HAND, S.CENTER, P2, P2)));
    t.pick('six');
    expect(t.history(T.ON_MEMBER_STATE_CHANGED)).toHaveLength(0);
    expect(t.effect()).toBeNull();
  });
  it('普通登场、非 Liella! 或无下方卡均不待机，双换手事实不拼接', () => {
    for (const own of [[], [liella('old')], [member('old', 'old', P1, { cost: 4 })]]) {
      const t = setup({
        own,
        below: own[0]?.data.cardCode === 'old' ? [[S.LEFT, member('under')]] : [],
        energyCount: 7,
        inHand: [printed('relay')],
        foes,
      });
      t.play('relay', S.LEFT);
      expect(t.effect()).toBeNull();
      expect(t.history(T.ON_MEMBER_STATE_CHANGED)).toHaveLength(0);
    }
    expect(
      hasRelayMemberWithCardsBelow(
        [
          { cardId: 'liella' },
          { cardId: 'other', withCardsBelow: { groupKeys: [getGroupIdentityKey('Aqours')] } },
        ],
        'Liella!'
      )
    ).toBe(false);
  });
  it('再次发动登场能力不重放历史换手', () => {
    const t = setup({ own: [printed('relay')], foes });
    const g = resolvePendingCardEffects({
      ...t.state(),
      pendingAbilities: [
        {
          id: 'repeat',
          abilityId: RELAY,
          controllerId: P1,
          sourceCardId: 'relay',
          eventIds: [],
          mandatory: true,
          timingId: T.ON_ENTER_STAGE,
          onEnterInvocation: {
            definitionSourceCardCode: codes.relay,
            grantId: 'repeat',
            waiveActivationCosts: true,
          },
          metadata: {
            relayReplacements: [
              { withCardsBelow: { groupKeys: [getGroupIdentityKey('Liella!')] } },
            ],
          },
        },
      ],
    }).gameState;
    expect(g.pendingAbilities).toEqual([]);
    expect(g.activeEffect).toBeNull();
  });
});
