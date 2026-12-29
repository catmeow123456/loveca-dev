import { describe, expect, it } from 'vitest';
import {
  createConfirmEffectChoiceCommand,
  createConfirmStepCommand,
  createSubmitScoreCommand,
  createSelectSuccessLiveCommand,
} from '../../src/application/game-commands';
import {
  PL_BP9_009_ON_ENTER_CHOOSE_ORIGINAL_WAIT_ABILITY_ID as ENTER,
  PL_BP9_009_LIVE_START_CHOOSE_ORIGINAL_WAIT_ABILITY_ID as START,
} from '../../src/application/card-effects/ability-ids';
import { emitGameEvent } from '../../src/domain/entities/game';
import { createEnterStageEvent } from '../../src/domain/events/game-events';
import { addLiveModifier } from '../../src/domain/rules/live-modifiers';
import { addMemberWaitProtectionUntilLiveEnd } from '../../src/domain/rules/member-wait-protections';
import { moveMemberBetweenSlots } from '../../src/application/effects/member-state';
import { bibiLight, currentBibiLight } from '../../client/src/lib/bibiLights';
import { consumeEffectFeedback } from '../../client/src/lib/effectFeedback';
import { projectPlayerViewState } from '../../src/online/projector';
import {
  HeartColor as H,
  OrientationState as O,
  SlotPosition as S,
  SubPhase,
  TriggerCondition as T,
  ZoneType as Z,
} from '../../src/shared/types/enums';
import { live, member, P1, P2 } from '../helpers/modifier-workflow-fixtures';
import { count, printed, setup, song } from '../helpers/december-28-draft';
import { publicBattleLogViews } from '../helpers/public-battle-log-views';

const bibi = (id: string, cost = 4) => member('TEST-' + id, id, P1, { cost, unitName: 'BiBi' });
const sides = [bibi('left'), printed('maki'), bibi('right')];
const hidden = member('HIDDEN-OTHER', 'secret-hand');
const hand = [bibi('ok'), bibi('big', 5), hidden];
describe('PL!-bp9-006 费用2「西木野真姬」', () => {
  it('离场和手牌登场可分别放弃，没有手牌也能离场', () => {
    for (const decline of ['leave', 'play', 'noHand']) {
      const t = setup({ own: sides, inHand: decline === 'noHand' ? [] : hand });
      t.open();
      expect(t.effect().canSkipSelection).toBe(true);
      if (decline === 'leave') t.pick();
      else t.option('LEAVE');
      if (decline === 'play') t.pick();
      expect(t.effect()).toBeNull();
      expect(t.player().memberSlots.slots[S.CENTER]).toBe(decline === 'leave' ? 'maki' : null);
      expect(t.history(T.ON_LEAVE_STAGE)).toHaveLength(Number(decline !== 'leave'));
      expect(t.history(T.ON_ENTER_STAGE)).toHaveLength(0);
    }
  });
  it('按实际离场位置登场，候选私密且非法输入不移动，登场事件续行', () => {
    const t = setup({ own: sides, inHand: hand });
    t.open();
    t.restore(moveMemberBetweenSlots(t.state(), P1, 'maki', S.RIGHT)!.gameState);
    t.option('LEAVE');
    expect(t.effect().selectableCardIds).toEqual(['ok']);
    expect(t.player().waitingRoom.cardIds).toEqual(['maki']);
    expect(JSON.stringify(projectPlayerViewState(t.state(), P2))).not.toMatch(
      /TEST-ok|HIDDEN-OTHER|secret-hand/
    );
    for (const cmd of [t.select('big'), t.select('secret-hand'), t.select('ok', P2)])
      expect(t.session.executeCommand(cmd).success).toBe(false);
    t.pick('ok');
    expect(t.player().memberSlots.slots[S.RIGHT]).toBe('ok');
    expect(t.history(T.ON_ENTER_STAGE)).toMatchObject([
      { fromZone: Z.HAND, toSlot: S.RIGHT, cardInstanceId: 'ok' },
    ]);
    expect(t.state().pendingAbilities).toEqual([]);
    expect(t.state().actionHistory.filter((a) => a.type === 'PAY_COST')).toEqual([]);
    const events = t.events().filter((e) => e.type === 'CardMovedPublic');
    expect(events).toMatchObject([
      { actorSeat: 'FIRST', to: { zone: Z.WAITING_ROOM } },
      { actorSeat: 'FIRST', to: { zone: Z.MEMBER_SLOT } },
    ]);
    for (const rows of publicBattleLogViews(t.events()))
      expect(JSON.stringify(rows)).not.toContain('HIDDEN-OTHER');
  });
  it('不能以旧对象送走重登的自己，非三名 BiBi 时无可选操作', () => {
    const t = setup({ own: sides, inHand: hand });
    t.open();
    t.restore(emitGameEvent(t.state(), createEnterStageEvent('maki', Z.HAND, S.CENTER, P1, P1)));
    t.option('LEAVE');
    expect(t.history(T.ON_LEAVE_STAGE)).toEqual([]);
    const two = setup({ own: sides.slice(0, 2) });
    two.open();
    if (two.effect()) two.pick();
    expect(two.player().memberSlots.slots[S.CENTER]).toBe('maki');
  });
});

const foe = (id: string, blade: number, heart: number) =>
  member('foe-' + id, id, P2, {
    blade,
    hearts: [{ color: H.BLUE, count: heart }],
    groupNames: ['Aqours'],
  });
const foes = [foe('blade', 2, 3), foe('heart', 3, 2), foe('neither', 3, 3)];
describe('PL!-bp9-009 费用15「矢泽日香（矢泽妮可）」', () => {
  it.each(['BLADE', 'HEART'] as const)('仅向双方展示 %s 的实际目标，换席不回放', (branch) => {
    const t = setup({ inHand: [printed('nico')], energyCount: 15, foes });
    t.play('nico');
    t.branch(branch);
    const id = branch.toLowerCase();
    const view = (player: string) => projectPlayerViewState(t.state(), player);
    const before = view(P1);
    const read = () => ({
      context: 'FIRST',
      events: t.events(),
      currentPublicSeq: t.events().at(-1)?.seq ?? 0,
    });
    const initial = consumeEffectFeedback(null, read());
    expect(t.events().some((e) => e.type === 'EffectFeedback' && e.fieldAction)).toBe(false);
    t.pick(id);
    const { events, cursor } = consumeEffectFeedback(initial.cursor, read());
    const waits = events.filter((e) => e.fieldAction?.kind === 'WAIT_OPPONENT');
    expect(waits).toHaveLength(1);
    expect(waits[0]!.fieldAction).toEqual({ kind: 'WAIT_OPPONENT', objectId: 'obj_' + id });
    for (const who of [P1, P2]) {
      expect(bibiLight(waits[0]!, view(who))).toEqual({
        source: 'obj_nico',
        seat: 'FIRST',
        opponents: ['obj_' + id],
      });
    }
    expect(bibiLight(waits[0]!, before)).toBeUndefined();
    expect(consumeEffectFeedback(cursor, read()).events).toEqual([]);
    expect(consumeEffectFeedback(initial.cursor, { ...read(), context: 'SECOND' }).events).toEqual(
      []
    );
  });

  it('中央登场和 LIVE 开始独立选择，额外刀和心不改变原本值', () => {
    const t = setup({ inHand: [printed('nico')], energyCount: 15, foes });
    t.play('nico');
    expect(t.effect().abilityId).toBe(ENTER);
    expect(t.session.executeCommand(t.select()).success).toBe(false);
    expect(
      t.session.executeCommand(
        createConfirmEffectChoiceCommand(P1, t.effect().id, {
          selectedEffectOptionIds: ['BLADE', 'HEART'],
        })
      ).success
    ).toBe(false);
    t.restore(
      addLiveModifier(t.state(), {
        kind: 'BLADE',
        target: 'SOURCE_MEMBER',
        playerId: P2,
        sourceCardId: 'blade',
        abilityId: 'bonus',
        countDelta: 4,
      })
    );
    t.branch('BLADE');
    expect(t.effect().selectableCardIds).toEqual(['blade']);
    expect(t.session.executeCommand(t.select('heart')).success).toBe(false);
    t.pick('blade');
    t.restore(
      addLiveModifier(t.state(), {
        kind: 'HEART',
        target: 'SOURCE_MEMBER',
        playerId: P2,
        sourceCardId: 'heart',
        abilityId: 'bonus',
        hearts: [{ color: H.PINK, count: 4 }],
      })
    );
    t.open();
    expect(t.effect().abilityId).toBe(START);
    t.branch('HEART');
    expect(t.effect().selectableCardIds).toEqual(['heart']);
    t.pick('heart');
    expect(t.history(T.ON_MEMBER_STATE_CHANGED)).toHaveLength(2);
    expect(
      t
        .events()
        .flatMap((e) => (e.type === 'EffectFeedback' && e.fieldAction ? [e.fieldAction] : []))
    ).toEqual([{ kind: 'WAIT_OPPONENT', objectId: 'obj_heart' }]);
    for (const id of ['blade', 'heart'])
      expect(t.state().players[1].memberSlots.cardStates.get(id)?.orientation).toBe(O.WAITING);
    expect(t.state().players[1].memberSlots.cardStates.get('neither')?.orientation).toBe(O.ACTIVE);
    expect(t.state().pendingAbilities).toEqual([]);
  });
  it('两侧不触发，中央触发后移位仍按触发事实处理，无目标分支可选', () => {
    const t = setup({ inHand: [printed('nico')], energyCount: 15, foes: [foes[1]] });
    t.play('nico', S.LEFT);
    expect(t.effect()).toBeNull();
    t.open();
    expect(t.effect()).toBeNull();
    t.restore(moveMemberBetweenSlots(t.state(), P1, 'nico', S.CENTER)!.gameState);
    t.open();
    t.restore(moveMemberBetweenSlots(t.state(), P1, 'nico', S.RIGHT)!.gameState);
    t.branch('BLADE');
    expect(t.effect()).toBeNull();
    expect(t.history(T.ON_MEMBER_STATE_CHANGED)).toHaveLength(0);
    expect(t.events().some((e) => e.type === 'EffectFeedback' && e.fieldAction)).toBe(false);
  });
  it.each(['protected', 'later', 'reenter', 'replacement'])('重验目标与待机替代 %s', (mode) => {
    const t = setup({
      own: [bibi('ally'), printed('nico')],
      foes,
      success: mode === 'replacement' ? [live('PL!-bp9-022-L', 'winter')] : [],
    });
    const protect = () =>
      t.restore(
        addMemberWaitProtectionUntilLiveEnd(t.state(), {
          affectedPlayerId: P2,
          sourceCardId: 'test',
          abilityId: 'protect',
        })
      );
    if (mode === 'protected') protect();
    t.open();
    t.branch('BLADE');
    if (mode === 'later') protect();
    if (mode === 'reenter')
      t.restore(emitGameEvent(t.state(), createEnterStageEvent('blade', Z.HAND, S.LEFT, P2, P2)));
    if (mode !== 'protected') t.pick('blade');
    expect(t.effect()).toBeNull();
    expect(t.history(T.ON_MEMBER_STATE_CHANGED)).toHaveLength(0);
    expect(count(t.state(), 'nico', H.PURPLE)).toBe(mode === 'replacement' ? 4 : 2);
    const field = t
      .events()
      .filter((e) => e.type === 'EffectFeedback')
      .filter((e) => e.fieldAction);
    if (mode !== 'replacement') return expect(field).toHaveLength(0);
    expect(field).toHaveLength(1);
    const event = field[0]!;
    expect(event.fieldAction).toEqual({
      kind: 'WINTER_RETURN',
      liveObjectId: 'obj_winter',
      objectIds: ['obj_blade'],
    });
    for (const who of [P1, P2]) {
      const view = projectPlayerViewState(t.state(), who);
      const light = bibiLight(event, view);
      expect(light).toEqual({
        source: 'obj_nico',
        seat: 'FIRST',
        opponents: ['obj_blade'],
        song: 'obj_winter',
      });
      expect(bibiLight({ ...event, targets: [] }, view)).toBeUndefined();
      const foe = view.objects.obj_blade;
      expect(
        bibiLight(event, {
          ...view,
          objects: {
            ...view.objects,
            obj_blade: { ...foe, surface: 'BACK', frontInfo: undefined },
          },
        })
      ).toBeUndefined();
      expect(bibiLight({ ...event, fieldAction: undefined }, view)).toBeUndefined();
      expect(
        currentBibiLight(light!, {
          ...view,
          table: {
            ...view.table,
            zones: {
              ...view.table.zones,
              FIRST_SUCCESS_ZONE: { ...view.table.zones.FIRST_SUCCESS_ZONE!, objectIds: [] },
            },
          },
        })
      ).toBeFalsy();
    }
  });
});

function side(id: string, name: string) {
  return member('name-' + id, id, P1, { name, blade: 0, hearts: [{ color: H.PURPLE, count: 1 }] });
}
const maki = '西木野真姫',
  nico = '矢澤にこ';
const duos = maki + '&' + nico;
describe('PL!-bp9-019 分数2「狡猾的磁力日」', () => {
  it.each([
    [maki, nico, true],
    [nico, maki, true],
    [duos, maki, true],
    [duos, duos, true],
    [maki, maki, false],
    [duos, 'other', false],
  ] as const)('两侧 %s / %s，各占一个姓名', (a, b, ok) => {
    const t = setup({
      own: [side('left', a), member('middle', 'middle', P1, { blade: 0 }), side('right', b)],
      inHand: [song('magnetic')],
    });
    t.setLive(['magnetic']);
    expect(count(t.state(), 'left', H.PINK)).toBe(0);
    t.pick();
    for (const id of ['left', 'right']) expect(count(t.state(), id, H.PINK)).toBe(Number(ok));
    t.judge();
    expect(t.state().liveResolution.liveResults.get('magnetic')).toBe(ok);
    if (!ok) return;
    expect(t.effect().selectableCardIds).toEqual(['left', 'right']);
    expect(t.session.executeCommand(t.select('middle')).success).toBe(false);
    expect(t.session.executeCommand(t.select()).success).toBe(false);
    t.pick('right');
    expect(t.player().memberSlots.slots).toMatchObject({ CENTER: 'right', RIGHT: 'middle' });
    expect(t.history(T.ON_MEMBER_SLOT_MOVED)).toHaveLength(2);
    expect(count(t.state(), 'right', H.PINK)).toBe(1);
    if (t.state().currentSubPhase === SubPhase.RESULT_FIRST_SUCCESS_EFFECTS)
      t.run(createConfirmStepCommand(P1, SubPhase.RESULT_FIRST_SUCCESS_EFFECTS));
    t.run(createSubmitScoreCommand(P1));
    t.run(createSubmitScoreCommand(P2));
    t.run(createConfirmStepCommand(P1, SubPhase.RESULT_ANIMATION));
    t.run(createSelectSuccessLiveCommand(P1, 'magnetic'));
    t.run(createConfirmStepCommand(P1, SubPhase.RESULT_SETTLEMENT));
    expect(count(t.state(), 'right', H.PINK)).toBe(0);
  });
  it('成功移动独立于开始条件，不选已在中央的人', () => {
    const t = setup({
      own: [
        side('left', maki),
        side('mid', nico),
        member('other', 'other', P1, { hearts: [{ color: H.PINK, count: 3 }] }),
      ],
      inHand: [song('magnetic')],
    });
    t.setLive(['magnetic']);
    t.pick();
    t.judge();
    expect(t.effect().selectableCardIds).toEqual(['left']);
    t.pick('left');
    expect(t.player().memberSlots.slots[S.CENTER]).toBe('left');
  });
});
