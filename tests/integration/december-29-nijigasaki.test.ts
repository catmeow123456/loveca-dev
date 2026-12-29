import { describe, expect, it } from 'vitest';
import {
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import {
  N_BP9_005_LIVE_START_DIVERDIVA_CHOICES_ABILITY_ID as AI,
  N_BP9_007_ON_ENTER_OWN_EFFECT_GAIN_SCORE_ABILITY_ID as SETSUNA,
  N_BP9_025_LIVE_SUCCESS_MATCHING_CHEER_TO_HAND_ABILITY_ID as SWEET,
  PL_N_BP3_007_ACTIVATED_PAY_TWO_SEND_SELF_PLAY_SETUNA_ATTACH_ENERGY_ABILITY_ID as PLAY,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode as lookup } from '../../src/application/card-effects/definitions/lookup';
import { sendStageMemberToWaitingRoomAndEnqueueLeaveStageTriggers as leave } from '../../src/application/card-effects/runtime/leave-stage-triggers';
import {
  playMemberBelowCardToEmptySlot,
  playMembersFromWaitingRoomToEmptySlots,
} from '../../src/application/effects/member-state';
import { moveRevealedCheerCardsAndEnqueueTriggers } from '../../src/application/card-effects/runtime/revealed-cheer-movement-triggers';
import {
  createConfirmEffectChoiceCommand,
  createConfirmEffectStepCommand,
  createAutoAdvancePublicCardSelectionCommand,
} from '../../src/application/game-commands';
import {
  createHeartRequirement,
  type HeartIcon,
  type BladeHearts,
} from '../../src/domain/entities/card';
import { emitGameEvent, type GameState } from '../../src/domain/entities/game';
import { createEnterStageEvent } from '../../src/domain/events/game-events';
import {
  addLiveModifier,
  getMemberEffectiveBladeCount as blades,
  getPlayerLiveScoreModifier as score,
} from '../../src/domain/rules/live-modifiers';
import { getMemberEffectiveCost as cost } from '../../src/domain/rules/member-effective-cost';
import { projectPlayerViewState } from '../../src/online/projector';
import {
  BladeHeartEffect as B,
  CardType,
  HeartColor as H,
  SlotPosition as S,
  TriggerCondition as T,
  ZoneType as Z,
  OrientationState as O,
} from '../../src/shared/types/enums';
import rows from '../fixtures/december-29-nijigasaki.json';
import { setup } from '../helpers/december-28-draft';
import { publicBattleLogViews } from '../helpers/public-battle-log-views';
import { member, live, P1, P2 } from '../helpers/modifier-workflow-fixtures';

const aiCode = 'PL!N-bp9-005-P+',
  setsunaCode = 'PL!N-bp9-007-P',
  sweetCode = 'PL!N-bp9-025-SECL';
const printed = (code: typeof aiCode | typeof setsunaCode, id: string) => {
  const row = rows[code];
  return member(code, id, P1, {
    ...row,
    cardType: CardType.MEMBER,
    name: row.nameCn,
    cardText: row.cardTextCn,
    hearts: row.hearts as HeartIcon[],
    bladeHearts: row.bladeHearts as BladeHearts,
  });
};
const ai = () => printed(aiCode, 'ai');
const setsuna = () => printed(setsunaCode, 'setsuna');
const karin = () =>
  member('karin', 'karin', P1, { name: '朝香果林', cost: 12, unitName: 'DiverDiva', blade: 1 });
const sweet = () => {
  const row = rows[sweetCode];
  return live(sweetCode, 'sweet', {
    ...row,
    cardType: CardType.LIVE,
    name: row.nameCn,
    cardText: row.cardTextCn,
    bladeHearts: row.bladeHearts as BladeHearts,
    requirements: createHeartRequirement(
      Object.fromEntries(row.requirements.map((x) => [x.color, x.count]))
    ),
  });
};
const remove = (g: GameState, id: string) =>
  leave(g, P1, id, enqueueTriggeredCardEffects)!.gameState;
const alterCost = (g: GameState, id: string, delta: number) =>
  addLiveModifier(g, {
    kind: 'MEMBER_COST',
    memberCardId: id,
    sourceCardId: id,
    playerId: P1,
    countDelta: delta,
    abilityId: 'other',
  });
const blade = (heartColor: H) => [{ effect: B.HEART, heartColor }];

describe('12月29日虹咲全罕度登记', () => {
  it.each([
    [aiCode, AI, T.ON_LIVE_START],
    [setsunaCode, SETSUNA, T.ON_ENTER_STAGE],
    [sweetCode, SWEET, T.ON_LIVE_SUCCESS],
  ] as const)('%s 精确核对卡文和时点', (code, abilityId, triggerCondition) => {
    const base = code.slice(0, code.lastIndexOf('-'));
    for (const print of [code, base + '-SEC', base + '-P＋']) {
      expect(lookup(print)).toMatchObject([
        {
          abilityId,
          baseCardCodes: [base],
          triggerCondition,
          queued: true,
          implemented: true,
          effectText: rows[code].cardTextCn,
        },
      ]);
    }
  });
});

describe('费用4「宫下爱」', () => {
  it('异名时可连续两次选刀，包含自身，拒绝无关目标、非法分支和跳过', () => {
    const t = setup({ own: [ai(), karin(), member('other')] });
    t.open();
    expect(t.effect().metadata?.total).toBe(2);
    expect(
      t.session.executeCommand(
        createConfirmEffectChoiceCommand(P1, t.effect().id, { selectedEffectOptionIds: ['BAD'] })
      ).success
    ).toBe(false);
    for (let i = 1; i <= 2; i++) {
      t.branch('BLADE');
      expect(t.effect().selectableCardIds).toEqual(['ai', 'karin']);
      expect(t.session.executeCommand(t.select('other')).success).toBe(false);
      expect(t.session.executeCommand(t.select()).success).toBe(false);
      t.pick('ai');
      expect(blades(t.state(), P1, 'ai')).toBe(i);
    }
    expect(t.effect()).toBeNull();
  });
  it('实际LIVE开始两次选刀，额外的声援使蓝心需求满足', () => {
    const song = live('song', 'song', { requirements: createHeartRequirement({ BLUE: 2 }) });
    const t = setup({
      own: [ai(), karin()],
      inHand: [song],
      deck: [
        member('draw'),
        member('one'),
        member('two'),
        member('three', 'three', P1, { bladeHearts: blade(H.BLUE) }),
        member('tail'),
      ],
    });
    t.setLive(['song']);
    for (let i = 0; i < 2; i++) {
      t.branch('BLADE');
      t.pick('ai');
    }
    t.judge();
    expect(t.state().resolutionZone.cardIds).toEqual(
      expect.arrayContaining(['one', 'two', 'three'])
    );
    expect(t.state().liveResolution.liveResults.get('song')).toBe(true);
  });
  it('先复制有效费用再加刀，来源离场不移除已给他人的修正，目标离场清除', () => {
    const t = setup({ own: [ai(), karin()] });
    t.open();
    t.branch('COST');
    expect(t.effect().selectableCardIds).toEqual(['karin']);
    expect(t.session.executeCommand(t.select('ai')).success).toBe(false);
    t.restore(alterCost(t.state(), 'ai', 3));
    t.pick('karin');
    expect(cost(t.state(), P1, 'karin')).toBe(7);
    t.branch('BLADE');
    t.pick('karin');
    t.restore(remove(t.state(), 'ai'));
    expect(cost(t.state(), P1, 'karin')).toBe(7);
    expect(blades(t.state(), P1, 'karin')).toBe(2);
    t.restore(remove(t.state(), 'karin'));
    expect(t.state().liveResolution.liveModifiers.filter((m) => m.abilityId === AI)).toHaveLength(
      0
    );
  });
  it.each(['宮下愛', '宫下爱', '朝香果林&宮下愛'])(
    '与来源共享姓名的%s不能多选，但仍是其他成员',
    (name) => {
      const t = setup({ own: [ai(), member('same', 'same', P1, { name, unitName: 'DiverDiva' })] });
      t.open();
      t.branch('COST');
      t.pick('same');
      expect(cost(t.state(), P1, 'same')).toBe(4);
      expect(t.effect()).toBeNull();
    }
  );
  it('只有自己时费用分支无目标，续行且不会改为获得刀', () => {
    const t = setup({ own: [ai()] });
    t.open();
    t.branch('COST');
    expect(t.effect()).toBeNull();
    expect(blades(t.state(), P1, 'ai')).toBe(0);
  });
  it('离场后按原对象的最终费用处理，同卡重登不继承旧目标选择', () => {
    const t = setup({ own: [ai(), karin()] });
    t.restore(alterCost(t.state(), 'ai', 5));
    t.open();
    t.branch('COST');
    t.restore(remove(t.state(), 'ai'));
    t.pick('karin');
    expect(cost(t.state(), P1, 'karin')).toBe(9);
    t.branch('BLADE');
    const g = remove(t.state(), 'karin');
    t.restore(
      playMembersFromWaitingRoomToEmptySlots(g, P1, [{ cardId: 'karin', toSlot: S.CENTER }])!
        .gameState
    );
    t.pick('karin');
    expect(blades(t.state(), P1, 'karin')).toBe(1);
    expect(t.effect()).toBeNull();
  });
  it('两张下方授予分别结算，在同一个目标上叠加，宿主本身不属于DiverDiva', () => {
    const host = member('LL-bp8-001-SEC', 'host', P1, {
      name: '矢澤にこ&宮下愛&セラス 柳田 リリエンフェルト',
      cost: 15,
    });
    const t = setup({
      own: [host, karin()],
      below: [
        [S.LEFT, ai()],
        [S.LEFT, printed(aiCode, 'copy')],
      ],
    });
    t.open();
    const ids = t.state().pendingAbilities.map((a) => a.abilityInstanceId);
    expect(new Set(ids).size).toBe(2);
    t.option(t.state().pendingAbilities[1]!.id);
    for (const instance of ids.reverse()) {
      for (let i = 0; i < 2; i++) {
        expect(t.effect().abilityInstanceId).toBe(instance);
        t.branch('BLADE');
        expect(t.effect().selectableCardIds).toEqual(['karin']);
        t.pick('karin');
      }
    }
    expect(blades(t.state(), P1, 'karin')).toBe(5);
  });
});

describe('费用13「优木雪菜」', () => {
  it('从手牌按正常费用登场不加分', () => {
    const t = setup({ inHand: [setsuna()], energyCount: 13 });
    t.play('setsuna');
    expect(t.player().memberSlots.slots.CENTER).toBe('setsuna');
    expect(score(t.state().liveResolution, P1)).toBe(0);
    expect(
      t.state().actionHistory.some((a) => a.payload.step === 'NOT_ENTERED_BY_OWN_CARD_EFFECT')
    ).toBe(true);
  });
  it('实际换手登场不加分', () => {
    const t = setup({
      own: [member('relay', 'relay', P1, { cost: 12 })],
      inHand: [setsuna()],
      energyCount: 1,
    });
    t.play('setsuna', S.LEFT);
    expect(t.player().memberSlots.slots.LEFT).toBe('setsuna');
    expect(t.player().waitingRoom.cardIds).toContain('relay');
    expect(score(t.state().liveResolution, P1)).toBe(0);
  });
  it('卡效使下方成员独立登场，按本次登场记录判定', () => {
    const t = setup({ own: [member('host')], below: [[S.LEFT, setsuna()]] });
    const g = playMemberBelowCardToEmptySlot(t.state(), P1, {
      hostCardId: 'host',
      fromSlot: S.LEFT,
      cardId: 'setsuna',
      toSlot: S.CENTER,
    })!.gameState;
    const pending = enqueueTriggeredCardEffects(g, [T.ON_ENTER_STAGE]);
    expect(score(resolvePendingCardEffects(pending).gameState.liveResolution, P1)).toBe(1);
  });
  it('旧雪菜支付2能量从手牌登场，合计分数只加一次，实际LIVE成功时生效', () => {
    const source = member('PL!N-bp3-007-R', 'old', P1, { cost: 9, name: '優木せつ菜' });
    const song = (id: string) =>
      live(id, id, { score: 2, requirements: createHeartRequirement({ RED: 1 }) });
    const t = setup({
      own: [source],
      inHand: [setsuna(), song('song1'), song('song2')],
      energyCount: 3,
    });
    t.activate('old', PLAY);
    t.pick('setsuna');
    expect(t.player().memberSlots.slots.LEFT).toBe('setsuna');
    expect(t.player().memberSlots.energyBelow.LEFT).toHaveLength(1);
    expect(score(t.state().liveResolution, P1)).toBe(1);
    t.setLive(['song1', 'song2']);
    t.judge();
    expect(t.state().liveResolution.playerScores.get(P1)).toBe(5);
    t.restore(remove(t.state(), 'setsuna'));
    expect(score(t.state().liveResolution, P1)).toBe(0);
    expect(t.state().liveResolution.playerScores.get(P1)).toBe(4);
  });
  it.each(['own', 'opponent', 'reentry', 'invocation', 'relay'])(
    '只认本次真实登场事件 %s',
    (mode) => {
      const t = setup({ waiting: [setsuna()] });
      const played = playMembersFromWaitingRoomToEmptySlots(
        t.state(),
        P1,
        [{ cardId: 'setsuna', toSlot: S.LEFT }],
        O.WAITING,
        mode === 'opponent' ? P2 : P1
      )!;
      let g = played.gameState;
      if (mode === 'relay')
        g = emitGameEvent(
          g,
          createEnterStageEvent('setsuna', Z.HAND, S.LEFT, P1, P1, { replacedMemberCardId: 'old' })
        );
      g = enqueueTriggeredCardEffects(g, [T.ON_ENTER_STAGE]);
      expect(g.pendingAbilities.map((a) => a.abilityId)).toEqual([SETSUNA]);
      if (mode === 'reentry') {
        g = remove(g, 'setsuna');
        g = playMembersFromWaitingRoomToEmptySlots(g, P1, [
          { cardId: 'setsuna', toSlot: S.LEFT },
        ])!.gameState;
      }
      if (mode === 'invocation')
        g = {
          ...g,
          pendingAbilities: g.pendingAbilities.map((a) => ({
            ...a,
            eventIds: [],
            onEnterInvocation: {
              definitionSourceCardCode: setsunaCode,
              grantId: 'copy',
              waiveActivationCosts: true,
            },
          })),
        };
      const done = resolvePendingCardEffects(g).gameState;
      expect(score(done.liveResolution, P1)).toBe(mode === 'own' ? 1 : 0);
      expect(done.pendingAbilities).toHaveLength(0);
    }
  );
});
describe('分数4「Sweet Eyes」', () => {
  function perform(orange = true, niji = true, enough = true) {
    const stage = member('stage', 'stage', P1, {
      groupNames: [niji ? '虹ヶ咲' : 'Aqours'],
      blade: 5,
      hearts: enough
        ? [
            { color: H.RED, count: 4 },
            { color: H.BLUE, count: 5 },
          ]
        : [],
    });
    const other = member('other', 'other', P1, {
      groupNames: ['Aqours'],
      blade: 0,
      hearts: enough ? [{ color: H.YELLOW, count: 1 }] : [],
    });
    const red = member('red', 'red', P1, {
      groupNames: ['Liella!'],
      hearts: [],
      bladeHearts: blade(H.RED),
    });
    const blue = member('blue', 'blue', P1, { hearts: [], bladeHearts: blade(H.BLUE) });
    const miss = member('miss', 'miss', P1, {
      hearts: [{ color: H.RED, count: 1 }],
      bladeHearts: blade(H.PINK),
    });
    const marker = live('marker', 'marker', { bladeHearts: blade(orange ? H.ORANGE : H.RED) });
    const blank = member('blank', 'blank', P1, { cost: 1, bladeHearts: [] });
    const t = setup({
      own: [stage, other],
      inHand: [sweet()],
      deck: [member('draw'), red, blue, miss, marker, blank, member('private-unseen-tail')],
    });
    t.setLive(['sweet']);
    t.judge();
    expect(t.state().liveResolution.liveResults.get('sweet')).toBe(enough);
    const select = (ids: string[]) =>
      createConfirmEffectStepCommand(
        P1,
        t.effect().id,
        undefined,
        undefined,
        undefined,
        undefined,
        ids
      );
    return { ...t, selectMany: select };
  }

  it('实际声援公开橙判心LIVE可回收两张成员，先向双方展示，再原子移入手牌，记录实际发动方', () => {
    const t = perform();
    expect(t.effect()).toMatchObject({
      abilityId: SWEET,
      selectableCardIds: ['stage'],
      canSkipSelection: false,
    });
    for (const id of [undefined, 'other', 'red'])
      expect(t.session.executeCommand(t.select(id)).success).toBe(false);
    t.pick('stage');
    expect(t.effect()).toMatchObject({
      selectableCardIds: ['red', 'blue'],
      minSelectableCards: 0,
      maxSelectableCards: 2,
    });
    for (const ids of [['red', 'red'], ['red', 'miss'], ['red', 'blue', 'blank'], ['marker']])
      expect(t.session.executeCommand(t.selectMany(ids)).success).toBe(false);
    t.run(t.selectMany(['blue', 'red']));
    expect(t.player().hand.cardIds).toEqual(['draw']);
    expect(t.state().resolutionZone.cardIds).toEqual(expect.arrayContaining(['red', 'blue']));
    for (const viewer of [P1, P2])
      expect(projectPlayerViewState(t.state(), viewer).activeEffect).toMatchObject({
        revealedObjectIds: ['obj_blue', 'obj_red'],
      });
    expect(
      t.session.executeCommand(
        createAutoAdvancePublicCardSelectionCommand(
          P1,
          t.effect().id,
          t.effect().publicCardSelectionAutoAdvanceAt!
        )
      ).success
    ).toBe(false);
    t.advancePublicCard();
    expect(t.player().hand.cardIds).toEqual(['draw', 'blue', 'red']);
    expect(t.effect()).toBeNull();
    expect(t.history(T.ON_REVEALED_CHEER_CARDS_MOVED)).toMatchObject([
      {
        movedCardIds: ['blue', 'red'],
        destination: 'HAND',
        controllerId: P1,
        cause: { abilityId: SWEET, sourceCardId: 'sweet', playerId: P1 },
      },
    ]);
    const moves = t
      .events()
      .filter((e) => e.type === 'CardMovedPublic' && e.from?.zone === Z.RESOLUTION_ZONE);
    expect(moves).toMatchObject([
      { actorSeat: 'FIRST', to: { zone: Z.HAND } },
      { actorSeat: 'FIRST', to: { zone: Z.HAND } },
    ]);
    for (const view of [t.events(), ...publicBattleLogViews(t.events())]) {
      expect(JSON.stringify(view)).not.toContain('private-unseen-tail');
    }
    const other = projectPlayerViewState(t.state(), P2);
    expect(other.objects.obj_blue?.frontInfo).toBeFalsy();
    expect(other.objects.obj_red?.frontInfo).toBeFalsy();
  });
  it('无橙判心时不能拿两张，抽中红判心的LIVE不会出现在可回收成员中', () => {
    const t = perform(false);
    t.pick('stage');
    expect(t.effect().maxSelectableCards).toBe(1);
    expect(t.effect().selectableCardIds).toEqual(['red', 'blue']);
    expect(t.session.executeCommand(t.selectMany(['red', 'blue'])).success).toBe(false);
    t.run(t.selectMany(['red']));
    t.advancePublicCard();
    expect(t.player().hand.cardIds).toEqual(['draw', 'red']);
  });
  it('历史橙判心仍扩展上限，已移动的卡不能再拿；授予判心也能选', () => {
    const t = perform();
    const moved = moveRevealedCheerCardsAndEnqueueTriggers(
      t.state(),
      P1,
      ['marker', 'blue'],
      'WAITING_ROOM',
      { sourceCardId: 'stage', controllerId: P1, id: 'earlier', abilityId: 'earlier' }
    )!;
    t.restore(
      addLiveModifier(moved.gameState, {
        kind: 'CHEER_CARD_BLADE_HEART_GRANT',
        playerId: P1,
        heartColor: H.RED,
        maxMemberCost: 1,
      })
    );
    t.pick('stage');
    expect(t.effect().selectableCardIds).toEqual(['red', 'blank']);
    expect(t.effect().maxSelectableCards).toBe(2);
    t.run(t.selectMany(['red', 'blank']));
    t.advancePublicCard();
    expect(t.player().hand.cardIds).toEqual(['draw', 'red', 'blank']);
  });
  it('有效HEART和判心替换即时重算，ALL不替其他颜色；可选0张且不展示', () => {
    const t = perform();
    t.restore(
      addLiveModifier(t.state(), {
        kind: 'CHEER_CARD_HEART_COLOR_REPLACEMENT',
        playerId: P1,
        fromColors: [H.BLUE],
        toColor: H.RAINBOW,
      })
    );
    t.restore(
      addLiveModifier(t.state(), {
        kind: 'HEART',
        target: 'TARGET_MEMBER',
        playerId: P1,
        sourceCardId: 'other',
        targetMemberCardId: 'stage',
        abilityId: 'bonus',
        hearts: [{ color: H.PINK, count: 1 }],
      })
    );
    t.pick('stage');
    expect(t.effect().selectableCardIds).toEqual(['red', 'miss']);
    t.run(t.selectMany([]));
    expect(t.effect()).toBeNull();
    expect(t.history(T.ON_REVEALED_CHEER_CARDS_MOVED)).toEqual([]);
  });
  it('替换后的ALL判心可与成员的ALL心匹配，橙判心改色后上限降为1', () => {
    const t = perform();
    t.restore(
      addLiveModifier(t.state(), {
        kind: 'CHEER_CARD_HEART_COLOR_REPLACEMENT',
        playerId: P1,
        fromColors: [H.ORANGE, H.BLUE],
        toColor: H.RAINBOW,
      })
    );
    t.restore(
      addLiveModifier(t.state(), {
        kind: 'HEART',
        target: 'TARGET_MEMBER',
        playerId: P1,
        sourceCardId: 'other',
        targetMemberCardId: 'stage',
        abilityId: 'bonus',
        hearts: [{ color: H.RAINBOW, count: 1 }],
      })
    );
    t.pick('stage');
    expect(t.effect().selectableCardIds).toEqual(['red', 'blue']);
    expect(t.effect().maxSelectableCards).toBe(1);
    t.run(t.selectMany(['blue']));
    t.advancePublicCard();
    expect(t.player().hand.cardIds).toEqual(['draw', 'blue']);
  });
  it('展示期间一张失效则整批不回手', () => {
    const t = perform();
    t.pick('stage');
    t.run(t.selectMany(['red', 'blue']));
    t.restore(
      addLiveModifier(t.state(), {
        kind: 'CHEER_CARD_HEART_COLOR_REPLACEMENT',
        playerId: P1,
        fromColors: [H.RED],
        toColor: H.GREEN,
      })
    );
    t.advancePublicCard();
    expect(t.player().hand.cardIds).toEqual(['draw']);
    expect(t.history(T.ON_REVEALED_CHEER_CARDS_MOVED)).toHaveLength(0);
    expect(t.effect()).toBeNull();
  });
  it('公开展示期间一张声援卡已离开，另一张不单独回手，流程继续', () => {
    const t = perform();
    t.pick('stage');
    t.run(t.selectMany(['red', 'blue']));
    const moved = moveRevealedCheerCardsAndEnqueueTriggers(t.state(), P1, ['red'], 'WAITING_ROOM', {
      sourceCardId: 'stage',
      controllerId: P1,
      id: 'earlier',
      abilityId: 'earlier',
    })!;
    t.restore(moved.gameState);
    t.advancePublicCard();
    expect(t.player().hand.cardIds).toEqual(['draw']);
    expect(t.state().resolutionZone.cardIds).toContain('blue');
    expect(t.effect()).toBeNull();
  });
  it('无同色候选仍要先选成员；没有虹咲成员时正常结束；失败时不触发', () => {
    const t = perform();
    t.restore(
      addLiveModifier(t.state(), {
        kind: 'CHEER_CARD_HEART_COLOR_REPLACEMENT',
        playerId: P1,
        fromColors: [H.RED, H.BLUE],
        toColor: H.GREEN,
      })
    );
    t.pick('stage');
    expect(t.effect()).toBeNull();
    const none = perform(true, false);
    expect(none.effect().stepId).toBe('CONFIRM_ONLY_EFFECT');
    none.pick();
    expect(none.effect()).toBeNull();
    const fail = perform(true, true, false);
    expect(fail.effect()).toBeNull();
    expect(fail.state().pendingAbilities).toEqual([]);
  });
});
