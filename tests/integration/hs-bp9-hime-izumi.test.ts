import { describe, expect, it } from 'vitest';
import { createActivateAbilityCommand } from '../../src/application/game-commands';
import {
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  HS_BP9_009_ACTIVATED_WAIT_GIVE_BLADE_ABILITY_ID as GIVE,
  HS_BP9_009_AUTO_LEAVE_STACK_SELF_ABILITY_ID as STACK,
  HS_BP9_011_ACTIVATED_STACK_RETURN_DIFFERENT_MEMBER_ABILITY_ID as ACT,
  HS_BP9_011_ON_ENTER_DRAW_STACK_MEMBER_ABILITY_ID as DRAW,
  HS_BP9_007_AUTO_RECOVER_HIGH_SCORE_HASUNOSORA_LIVE_ABILITY_ID as RECOVER,
} from '../../src/application/card-effects/ability-ids';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import { playMemberFromZoneToStageSlotWithReplacement } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { emitGameEvent, updatePlayer, type GameState } from '../../src/domain/entities/game';
import {
  createEnterStageEvent,
  createEnterWaitingRoomEvent,
} from '../../src/domain/events/game-events';
import {
  addLiveModifier,
  getMemberEffectiveBladeCount,
} from '../../src/domain/rules/live-modifiers';
import { removeMemberBelowMember } from '../../src/domain/entities/zone';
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

const hasu = (id: string, cost = 4) =>
  member('hasu-' + id, id, P1, { cost, groupNames: ['蓮ノ空'], blade: 1 });
const blades = (g: GameState, id: string) => getMemberEffectiveBladeCount(g, P1, id);
const leave = (game: GameState, id: string) =>
  sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers(
    game,
    P1,
    id,
    enqueueTriggeredCardEffects
  )!.gameState;
const reenter = (game: GameState, id: string, slot = S.LEFT) =>
  playMemberFromZoneToStageSlotWithReplacement(leave(game, id), P1, {
    cardId: id,
    sourceZone: Z.WAITING_ROOM,
    toSlot: slot,
  })!.gameState;
describe('PL!HS-bp9-009 费用2「安养寺姬芽」', () => {
  it('待机给其他成员，离场与换手登场独立，叠入后两种加刀同时有效', () => {
    const t = setup({
      own: [printed('hime'), hasu('receiver'), member('other-group')],
      inHand: [hasu('new', 3)],
      energyCount: 1,
    });
    t.activate('hime', GIVE);
    expect(t.effect().selectableCardIds).toEqual(['receiver', 'other-group']);
    expect(t.player().memberSlots.cardStates.get('hime')?.orientation).toBe(O.WAITING);
    expect(t.history(T.ON_MEMBER_STATE_CHANGED)).toMatchObject([
      { cause: { abilityId: GIVE, sourceCardId: 'hime' } },
    ]);
    expect(t.session.executeCommand(t.select('hime')).success).toBe(false);
    expect(t.session.executeCommand(t.select()).success).toBe(false);
    t.pick('receiver');
    expect(blades(t.state(), 'receiver')).toBe(2);
    expect(t.session.executeCommand(createActivateAbilityCommand(P1, 'hime', GIVE)).success).toBe(
      false
    );
    t.play('new', S.LEFT);
    expect(t.effect().abilityId).toBe(STACK);
    expect(t.effect().selectableCardIds).toEqual(['receiver']);
    expect(t.player().waitingRoom.cardIds).toEqual(['hime']);
    expect(t.history(T.ON_MEMBER_PLACED_BELOW_MEMBER)).toHaveLength(0);
    t.pick('receiver');
    expect(t.history(T.ON_LEAVE_STAGE)).toHaveLength(1);
    expect(t.history(T.ON_ENTER_WAITING_ROOM)).toHaveLength(1);
    expect(t.history(T.ON_MEMBER_PLACED_BELOW_MEMBER)).toMatchObject([
      {
        movedCardId: 'hime',
        hostCardId: 'receiver',
        fromZone: Z.WAITING_ROOM,
        cause: { abilityId: STACK },
      },
    ]);
    expect(t.player().memberSlots.memberBelow.CENTER).toEqual(['hime']);
    expect(blades(t.state(), 'receiver')).toBe(3);
    expect(t.player().waitingRoom.cardIds).toEqual([]);
    expect(t.effect()).toBeNull();
    const moves = t
      .events()
      .filter((e) => e.type === 'CardMovedPublic' && e.card?.cardCode === codes.hime);
    expect(moves).toMatchObject([
      { actorSeat: 'FIRST', to: { zone: Z.WAITING_ROOM } },
      {
        actorSeat: 'FIRST',
        from: { zone: Z.WAITING_ROOM },
        to: { zone: Z.MEMBER_SLOT, slot: S.CENTER },
      },
    ]);
    for (const rows of publicBattleLogViews(t.events()))
      expect(rows.some((row) => row.eventIds.includes(moves[1]!.eventId))).toBe(true);
  });
  it.each(['none', 'old', 'new', 'host', 'cost'])('非换手离场重验休息室对象与宿主 %s', (mode) => {
    const t = setup({ own: [printed('hime'), hasu('host', mode === 'none' ? 3 : 4)] });
    let g = leave(t.state(), 'hime');
    const stale = (game: GameState) =>
      emitGameEvent(game, createEnterWaitingRoomEvent(['hime'], Z.HAND, P1, P1));
    if (mode === 'old') g = stale(g);
    t.restore(resolvePendingCardEffects(g).gameState);
    if (mode === 'new') t.restore(stale(t.state()));
    if (mode === 'host') t.restore(reenter(t.state(), 'host', S.CENTER));
    if (mode === 'cost')
      t.restore(
        addLiveModifier(t.state(), {
          kind: 'MEMBER_COST',
          memberCardId: 'host',
          sourceCardId: 'host',
          abilityId: 'discount',
          playerId: P1,
          countDelta: -1,
        })
      );
    if (['new', 'host', 'cost'].includes(mode)) t.pick('host');
    expect(t.effect()).toBeNull();
    expect(t.history(T.ON_MEMBER_PLACED_BELOW_MEMBER)).toHaveLength(0);
    expect(t.player().waitingRoom.cardIds).toContain('hime');
  });
  it.each([true, false])('换手登场抽二和自身离场叠入可以分别先结算 %s', (drawFirst) => {
    const t = setup({
      own: [printed('hime')],
      inHand: [printed('izumi')],
      energyCount: 15,
      deck: [hasu('drawn'), member('hidden'), member('rest')],
    });
    t.play('izumi', S.LEFT);
    expect(t.effect().abilityId).toBe('system:select-pending-card-effect');
    const pending = t.state().pendingAbilities;
    expect(pending.map((a) => a.abilityId).sort()).toEqual([DRAW, STACK].sort());
    const choose = (id: string) => {
      if (t.effect()?.abilityId === 'system:select-pending-card-effect')
        t.pick(pending.find((a) => a.abilityId === id)!.sourceCardId);
      expect(t.effect().abilityId).toBe(id);
      if (id === DRAW) t.pick('drawn');
      else t.pick('izumi');
    };
    choose(drawFirst ? DRAW : STACK);
    choose(drawFirst ? STACK : DRAW);
    expect(t.player().memberSlots.memberBelow.LEFT).toEqual(
      drawFirst ? ['drawn', 'hime'] : ['hime', 'drawn']
    );
    expect(t.player().hand.cardIds).toEqual(['hidden']);
    expect(t.history(T.ON_MEMBER_PLACED_BELOW_MEMBER)).toHaveLength(2);
    expect(t.effect()).toBeNull();
    expect(t.state().pendingAbilities).toEqual([]);
  });
  it('顶层离场时下方成员不再次诱发，非莲之空宿主无刀', () => {
    const t = setup({ own: [member('host')], below: [[S.LEFT, printed('hime')]] });
    expect(blades(t.state(), 'host')).toBe(1);
    const g = leave(t.state(), 'host');
    expect(g.pendingAbilities).toHaveLength(0);
    expect(g.players[0].waitingRoom.cardIds).toContain('hime');
  });
});
describe('PL!HS-bp9-011 费用17「桂城泉」', () => {
  it.each([false, true])(
    '抽二后可选刚抽的莲之空成员，隐藏信息不出现在日志和对手视图 %s',
    (skip) => {
      const t = setup({
        inHand: [printed('izumi')],
        energyCount: 17,
        deck: [hasu('private-first'), member('private-second'), member('unseen')],
      });
      t.play('izumi');
      expect(t.effect().abilityId).toBe(DRAW);
      expect(t.player().hand.cardIds).toEqual(['private-first', 'private-second']);
      expect(t.effect().selectableCardIds).toEqual(['private-first']);
      expect(JSON.stringify(projectPlayerViewState(t.state(), P2))).not.toMatch(
        /private-first|private-second/
      );
      expect(t.session.executeCommand(t.select('private-second')).success).toBe(false);
      expect(t.session.executeCommand(t.select('private-first', P2)).success).toBe(false);
      expect(JSON.stringify(t.events())).not.toMatch(/private-first|private-second/);
      t.pick(skip ? undefined : 'private-first');
      expect(t.player().memberSlots.memberBelow.CENTER).toEqual(skip ? [] : ['private-first']);
      expect(t.history(T.ON_MEMBER_PLACED_BELOW_MEMBER)).toHaveLength(skip ? 0 : 1);
      expect(t.effect()).toBeNull();
      expect(
        t.events().filter((e) => e.type === 'CardEffectSummary' && e.abilityId === DRAW)
      ).toMatchObject([{ actorSeat: 'FIRST', draw: { requestedCount: 2, actualCount: 2 } }]);
      for (const rows of publicBattleLogViews(t.events())) {
        expect(rows.filter((row) => row.effectSummary?.kind === 'DRAW')).toHaveLength(1);
        expect(JSON.stringify(rows)).not.toContain('private-second');
      }
    }
  );
  it('登场抽二跨刷新，旧来源已重登仍抽但不叠', () => {
    const t = setup({
      own: [printed('izumi')],
      deck: [hasu('last')],
      waiting: [hasu('again'), hasu('more')],
    });
    const event = createEnterStageEvent('izumi', Z.HAND, S.LEFT, P1, P1);
    const pending = enqueueTriggeredCardEffects(
      emitGameEvent(t.state(), event),
      [T.ON_ENTER_STAGE],
      { enterStageEvents: [event] }
    );
    t.restore(resolvePendingCardEffects(reenter(pending, 'izumi')).gameState);
    expect(t.player().hand.cardIds).toHaveLength(2);
    expect(t.state().actionHistory.some((a) => a.payload.type === 'REFRESH')).toBe(true);
    expect(t.effect()).toBeNull();
    expect(t.history(T.ON_MEMBER_PLACED_BELOW_MEMBER)).toEqual([]);
  });
  it('支付[E]后叠入，成员数到3才加桃绿蓝和刀，异名回手后即时失效', () => {
    const t = setup({
      own: [printed('izumi')],
      inHand: [printed('hime'), member('wrong')],
      energyCount: 2,
      marked: true,
      below: [
        [S.LEFT, member('same', 'same', P1, { name: '安養寺姫芽' })],
        [S.LEFT, member('different')],
        [S.LEFT, live('song')],
        [S.LEFT, energy('battery')],
      ],
    });
    expect(blades(t.state(), 'izumi')).toBe(7);
    t.activate('izumi', ACT);
    expect(t.session.executeCommand(t.select('battery')).success).toBe(false);
    t.pick('energy-1');
    expect(t.state().actionHistory.filter((a) => a.type === 'PAY_COST')).toMatchObject([
      { payload: { amount: 1, energyCardIds: ['energy-1'] } },
    ]);
    expect(t.effect().selectableCardIds).toEqual(['hime']);
    t.pick('hime');
    expect(blades(t.state(), 'izumi')).toBe(9);
    for (const color of [H.PINK, H.GREEN, H.BLUE]) expect(count(t.state(), 'izumi', color)).toBe(2);
    expect(t.effect().selectableCardIds).toEqual(['different']);
    for (const id of ['same', 'hime', 'song', 'battery'])
      expect(t.session.executeCommand(t.select(id)).success).toBe(false);
    t.pick('different');
    expect(t.player().hand.cardIds).toEqual(['wrong', 'different']);
    expect(t.history(T.ON_ENTER_HAND)).toMatchObject([
      { fromZone: Z.MEMBER_SLOT, cardInstanceId: 'different' },
    ]);
    expect(blades(t.state(), 'izumi')).toBe(8);
    expect(count(t.state(), 'izumi', H.GREEN)).toBe(1);
    expect(t.history(T.ON_LEAVE_STAGE)).toEqual([]);
    expect(t.session.executeCommand(createActivateAbilityCommand(P1, 'izumi', ACT)).success).toBe(
      false
    );
    expect(t.history(T.ON_MEMBER_PLACED_BELOW_MEMBER)).toHaveLength(1);
    expect(
      t
        .events()
        .filter(
          (e) =>
            e.type === 'CardMovedPublic' && e.from?.zone === Z.MEMBER_SLOT && e.to?.zone === Z.HAND
        )
    ).toMatchObject([{ actorSeat: 'FIRST' }]);
  });
  it.each(['noHand', 'skip', 'return', 'stale'])(
    '可选操作不退费用或次数，重登可重新起动 %s',
    (mode) => {
      const t = setup({
        own: [printed('izumi')],
        energyCount: 2,
        inHand: mode === 'noHand' ? [] : [hasu('new')],
        below: [[S.LEFT, member('other')]],
      });
      t.activate('izumi', ACT);
      if (mode === 'skip') t.pick();
      if (mode === 'return' || mode === 'stale') {
        t.pick('new');
        if (mode === 'stale')
          t.restore(
            updatePlayer(t.state(), P1, (p) => ({
              ...p,
              memberSlots: removeMemberBelowMember(p.memberSlots, S.LEFT, 'other'),
            }))
          );
        t.pick(mode === 'stale' ? 'other' : undefined);
      }
      expect(t.player().hand.cardIds).not.toContain('other');
      expect(t.effect()).toBeNull();
      expect(t.session.executeCommand(createActivateAbilityCommand(P1, 'izumi', ACT)).success).toBe(
        false
      );
      t.restore(reenter(t.state(), 'izumi'));
      t.activate('izumi', ACT);
      expect(
        t
          .state()
          .actionHistory.filter(
            (a) => a.payload.step === 'ABILITY_USE' && a.payload.abilityId === ACT
          )
      ).toHaveLength(2);
    }
  );
  it('精确能量支付前重登失效，选手牌前重登保留已付费用', () => {
    for (const marked of [true, false]) {
      const t = setup({ own: [printed('izumi')], energyCount: 2, marked, inHand: [hasu('new')] });
      t.activate('izumi', ACT);
      t.restore(reenter(t.state(), 'izumi'));
      t.pick(marked ? 'energy-0' : 'new');
      expect(t.effect()).toBeNull();
      expect(t.history(T.ON_MEMBER_PLACED_BELOW_MEMBER)).toEqual([]);
      expect(t.state().actionHistory.filter((a) => a.type === 'PAY_COST')).toHaveLength(
        marked ? 0 : 1
      );
    }
  });
  it('叠入诱发的回收能力须等可选回手步骤完成', () => {
    const ginko = member('PL!HS-bp9-007-P', 'ginko', P1, {
      name: '百生吟子',
      groupNames: ['蓮ノ空'],
    });
    const t = setup({
      own: [printed('izumi')],
      inHand: [ginko],
      energyCount: 1,
      below: [[S.LEFT, member('other')]],
      waiting: [live('recover', 'recover', { score: 5, groupNames: ['蓮ノ空'] })],
    });
    t.activate('izumi', ACT);
    t.pick('ginko');
    expect(t.state().pendingAbilities.map((p) => p.abilityId)).toEqual([RECOVER]);
    expect(t.effect().abilityId).toBe(ACT);
    t.pick('other');
    expect(t.effect().abilityId).toBe(RECOVER);
    expect(t.effect().selectableCardIds).toEqual(['recover']);
    t.pick('recover');
    t.advancePublicCard();
    expect(t.player().hand.cardIds).toEqual(['other', 'recover']);
    expect(t.effect()).toBeNull();
    expect(t.state().pendingAbilities).toEqual([]);
  });
});
