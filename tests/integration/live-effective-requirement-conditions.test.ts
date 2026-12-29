import { describe, expect, it } from 'vitest';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
} from '../../src/application/game-commands';
import { createHeartRequirement } from '../../src/domain/entities/card';
import { emitGameEvent, updatePlayer, type GameState } from '../../src/domain/entities/game';
import { updateCardState } from '../../src/domain/entities/zone';
import { createEnterStageEvent } from '../../src/domain/events/game-events';
import {
  addLiveModifier,
  collectLiveModifiers,
  getEffectiveLiveRequirement,
  getLiveCardScoreModifier,
} from '../../src/domain/rules/live-modifiers';
import { projectPlayerViewState } from '../../src/online/projector';
import {
  BladeHeartEffect,
  FaceState,
  HeartColor as H,
  SlotPosition,
  SubPhase,
  ZoneType,
} from '../../src/shared/types/enums';
import { count, setup } from '../helpers/december-28-draft';
import {
  gameWith,
  live,
  liveZone,
  member,
  stage,
  P1,
  P2,
} from '../helpers/modifier-workflow-fixtures';
import { createNovember07DraftCard } from '../helpers/november-07-draft-effects';

function kanon() {
  return member('PL!SP-bp5-012-N', 'kanon', P1, {
    name: '涩谷香音',
    cost: 2,
    groupNames: ['Liella!'],
    blade: 0,
    hearts: [{ color: H.YELLOW, count: 1 }],
  });
}
function change(game: GameState, id: string, color: H, countDelta: number) {
  return addLiveModifier(game, {
    kind: 'REQUIREMENT',
    sourceCardId: id,
    liveCardId: id,
    abilityId: 'other-effect-' + countDelta,
    modifiers: [{ color, countDelta }],
  });
}

describe('费用 2「涩谷香音」按单张 Liella! LIVE 实际必要 HEART 判断', () => {
  it.each([false, true])(
    '「起始是你的天空」先结算，黄紫从 5 变 6，两张「Killer Kyun☆」各减一，额外一心 %s',
    (extra) => {
      const sky = live('PL!SP-sd2-023-P', 'sky', {
        score: 1,
        groupNames: ['Liella!'],
        requirements: createHeartRequirement({ YELLOW: 1, RAINBOW: 2 }),
      });
      const songs = [
        createNovember07DraftCard('PL!SP-ad1-003', P1, 'a'),
        createNovember07DraftCard('PL!SP-ad1-003', P1, 'b'),
        sky,
      ];
      const cheer = [
        H.YELLOW,
        H.RED,
        H.RED,
        H.RED,
        H.PURPLE,
        H.PURPLE,
        H.PURPLE,
        H.PURPLE,
        H.PURPLE,
        H.PINK,
      ];
      const t = setup({
        own: [
          member('left', 'left', P1, {
            blade: 10,
            hearts: [
              { color: H.RED, count: 1 },
              { color: H.YELLOW, count: 2 },
              { color: H.PURPLE, count: 2 },
            ],
          }),
          kanon(),
          member('right', 'right', P1, {
            blade: 0,
            hearts: [
              { color: H.RED, count: 1 },
              { color: H.PINK, count: extra ? 2 : 1 },
            ],
          }),
        ],
        success: [live('success-1'), live('success-2')],
        inHand: songs,
        // Setting three songs draws the first three cards before cheer.
        deck: [
          member('draw-1'),
          member('draw-2'),
          member('draw-3'),
          ...cheer.map((heartColor, i) =>
            member('cheer-' + i, 'cheer-' + i, P1, {
              bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor }],
            })
          ),
          member('unseen'),
        ],
      });
      t.setLive(['a', 'b', 'sky']);
      expect(count(t.state(), 'kanon', H.YELLOW)).toBe(1);
      t.pick('sky');
      t.pick();
      expect(count(t.state(), 'kanon', H.YELLOW)).toBe(2);
      expect(sky.data.requirements.totalRequired).toBe(3);
      expect(
        getEffectiveLiveRequirement(t.state(), 'sky', sky.data.requirements).totalRequired
      ).toBe(12);
      for (const seat of [P1, P2])
        expect(
          projectPlayerViewState(t.state(), seat).objects.obj_kanon.frontInfo?.modifierDelta
            ?.heartDeltas
        ).toEqual([{ color: H.YELLOW, count: 1 }]);
      const updates = t
        .events()
        .flatMap((event) =>
          event.type === 'EffectFeedback' && event.mode === 'UPDATE' ? event.targets : []
        )
        .filter((target) => target.objectId === 'obj_kanon')
        .flatMap((target) => target.changes);
      expect(updates).toEqual([{ kind: 'HEART', color: H.YELLOW, delta: 1 }]);
      for (const id of ['a', 'b']) {
        if (t.effect()?.abilityId === 'system:select-pending-card-effect') t.pick(id);
        if (t.effect()?.stepId === 'CONFIRM_ONLY_EFFECT') t.pick();
      }
      const resolved = t
        .state()
        .actionHistory.filter(
          (a) => a.payload.step === 'YELLOW_PURPLE_SIX_REDUCE_SOURCE_COLORLESS_REQUIREMENT'
        );
      expect(resolved.map((a) => [a.payload.heartCount, a.payload.reduction])).toEqual([
        [6, 1],
        [6, 1],
      ]);
      t.run(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
      if (t.effect()?.abilityId === 'system:select-pending-card-effect')
        t.run(createConfirmEffectStepCommand(P1, t.effect().id, undefined, undefined, true));
      t.judge();
      expect([...t.state().liveResolution.liveResults.values()]).toEqual([extra, extra, extra]);
      expect(
        t
          .state()
          .liveResolution.playerLiveJudgmentHearts.get(P1)
          ?.reduce((s, h) => s + h.count, 0)
      ).toBe(extra ? 20 : 19);
    }
  );
  it.each([true, false])('对方常时增加需求也要计算，不依赖出场方的扫描顺序 %s', (first) => {
    const owner = first ? P1 : P2;
    const opponent = first ? P2 : P1;
    const source = member('PL!SP-bp5-012-N', 'kanon', owner, {
      hearts: [{ color: H.YELLOW, count: 1 }],
    });
    const tax = member('PL!SP-bp2-010-P', 'tax', opponent, { cost: 15 });
    const song = {
      ...live('test', 'song', {
        groupNames: ['Liella!'],
        requirements: createHeartRequirement({ YELLOW: 1, RAINBOW: 6 }),
      }),
      ownerId: owner,
    };
    const g = liveZone(
      stage(stage(gameWith([source, tax, song]), [source], owner), [tax], opponent),
      song
    );
    const active = (game: GameState) =>
      collectLiveModifiers(game).filter((m) => m.kind === 'HEART' && m.sourceCardId === 'kanon');
    expect(active(g)).toHaveLength(1);
    expect(active(change(g, 'song', H.RAINBOW, -1))).toHaveLength(0);
    expect(active(g)).toHaveLength(1);
  });
  it('同一首盖放的 LIVE 修正后同时满足费用 2「涩谷香音」和费用 15「优木雪菜」，对方看不到加心', () => {
    const k = kanon();
    const setsuna = member('PL!N-pb1-007-R', 'setsuna', P1, { cost: 15, hearts: [] });
    const song = live('test', 'song', {
      groupNames: ['Liella!'],
      requirements: createHeartRequirement({
        PINK: 1,
        RED: 1,
        YELLOW: 1,
        GREEN: 1,
        BLUE: 1,
        RAINBOW: 2,
      }),
    });
    const g = liveZone(stage(gameWith([k, setsuna, song]), [k, setsuna]), song);
    const active = change(g, 'song', H.PURPLE, 1);
    const hidden = updatePlayer(active, P1, (p) => ({
      ...p,
      liveZone: updateCardState(p.liveZone, 'song', { face: FaceState.FACE_DOWN }),
    }));
    for (const [id, color] of [
      ['kanon', H.YELLOW],
      ['setsuna', H.RAINBOW],
    ] as const) {
      const delta = (game: GameState, viewer: string) =>
        projectPlayerViewState(game, viewer).objects['obj_' + id].frontInfo?.modifierDelta
          ?.heartDeltas ?? [];
      expect(delta(g, P1)).toEqual([]);
      expect(delta(hidden, P1)).toEqual([{ color, count: 1 }]);
      expect(delta(hidden, P2)).toEqual([]);
      expect(delta(active, P2)).toEqual([{ color, count: 1 }]);
    }
  });
  it('两首不能合计，单曲跨过门槛即时生效，降到 7 或移出则消失', () => {
    const a = live('a', 'a', {
      groupNames: ['Liella!'],
      requirements: createHeartRequirement({ RED: 4 }),
    });
    const b = live('b', 'b', {
      groupNames: ['Liella!'],
      requirements: createHeartRequirement({ YELLOW: 4 }),
    });
    const k = kanon();
    const g = liveZone(liveZone(stage(gameWith([k, a, b]), [k]), a), b);
    expect(count(g, 'kanon', H.YELLOW)).toBe(1);
    const raised = change(g, 'a', H.RED, 4);
    expect(count(raised, 'kanon', H.YELLOW)).toBe(2);
    expect(count(change(raised, 'a', H.RED, -1), 'kanon', H.YELLOW)).toBe(1);
    expect(
      count(
        updatePlayer(raised, P1, (p) => ({ ...p, liveZone: { ...p.liveZone, cardIds: ['b'] } })),
        'kanon',
        H.YELLOW
      )
    ).toBe(1);
  });
});

describe('按结算当时的指定色需求判断', () => {
  it.each([
    ['PL!S-bp5-013-N', '黑泽黛雅', H.GREEN],
    ['PL!S-bp5-017-N', '小原鞠莉', H.BLUE],
  ] as const)('%s 费用 4「%s」只在成功后获得心，不能用于判定', (code, name, color) => {
    for (const mode of ['success', 'fail', 'recheck', 'reenter']) {
      const source = member(code, 'source', P1, { name, cost: 4, hearts: [], blade: 0 });
      const song = live('test', 'song', { requirements: createHeartRequirement({ [color]: 3 }) });
      const helper = member('helper', 'helper', P1, {
        blade: 0,
        hearts: [{ color, count: mode === 'fail' ? 3 : 4 }],
      });
      const t = setup({ own: [source, helper], inHand: [song] });
      t.setLive(['song']);
      expect(t.effect()).toBeNull();
      t.restore(change(t.state(), 'song', color, 1));
      expect(count(t.state(), 'source', color)).toBe(0);
      t.judge();
      expect(t.state().liveResolution.liveResults.get('song')).toBe(mode !== 'fail');
      expect(count(t.state(), 'source', color)).toBe(0);
      if (mode === 'fail') {
        expect(t.effect()).toBeNull();
        expect(t.state().pendingAbilities).toHaveLength(0);
        continue;
      }
      expect(t.effect().sourceCardId).toBe('source');
      expect(t.effect().effectText).toMatch(/^【LIVE成功时】/);
      if (mode === 'reenter') {
        t.restore(
          emitGameEvent(
            t.state(),
            createEnterStageEvent('source', ZoneType.HAND, SlotPosition.LEFT, P1, P1)
          )
        );
      }
      if (mode === 'recheck') t.restore(change(t.state(), 'song', color, -1));
      t.pick();
      expect(count(t.state(), 'source', color)).toBe(mode === 'success' ? 1 : 0);
      expect(t.state().liveResolution.playerLiveJudgmentHearts.get(P1)).toEqual([
        { color, count: 4 },
      ]);
    }
  });
  it('费用 4「高海千歌」在 LIVE 开始时按当时的红心需求判断', () => {
    const source = member('PL!S-bp6-010-N', 'source', P1, { cost: 4, hearts: [] });
    const song = live('test', 'song', { requirements: createHeartRequirement({ RED: 3 }) });
    for (const stays of [true, false]) {
      const t = setup({ own: [source] });
      t.restore(
        change(liveZone(stage(gameWith([source, song]), [source]), song), 'song', H.RED, 1)
      );
      t.open();
      if (!stays) t.restore(change(t.state(), 'song', H.RED, -1));
      t.pick();
      expect(count(t.state(), 'source', H.RED)).toBe(stays ? 1 : 0);
    }
  });
  it.each(['ordinary', 'sealed', 'reenter'])(
    '费用 17「樱内梨子」只累计 Aqours LIVE 的有效红绿蓝需求 %s',
    (mode) => {
      const source = member('PL!S-bp6-002-P', 'source', P1, { cost: 17, hearts: [] });
      const song = live('test', 'song', {
        groupNames: ['Aqours'],
        requirements: createHeartRequirement({ RED: 3, BLUE: 4, GREEN: 4, RAINBOW: 2 }),
      });
      const t = setup({ own: [source] });
      t.restore(
        change(liveZone(stage(gameWith([source, song]), [source]), song), 'song', H.RED, 1)
      );
      if (mode === 'sealed') t.restore({ ...t.state(), rulesetId: 'SEALED_HALF_GRAY_V1' });
      t.open();
      if (mode === 'reenter') {
        t.restore(
          emitGameEvent(
            t.state(),
            createEnterStageEvent('source', ZoneType.HAND, SlotPosition.LEFT, P1, P1)
          )
        );
      }
      t.pick();
      expect(count(t.state(), 'source', H.RAINBOW)).toBe(mode === 'ordinary' ? 2 : 0);
    }
  );
  it.each([
    [6, 2, 1],
    [8, -1, 0],
  ])(
    '分数 6「Distortion」同时计入已有红色修正和本次 CatChu! 增加的红心 %i %i',
    (red, delta, bonus) => {
      const source = member('test', 'member', P1, { unitName: 'CatChu!', name: '澁谷かのん' });
      const song = live('PL!SP-pb2-048-L', 'song', {
        score: 6,
        groupNames: ['Liella!'],
        requirements: createHeartRequirement({ RED: red, RAINBOW: 9 }),
      });
      const t = setup({ own: [source], inHand: [song] });
      t.setLive(['song']);
      // The pending effect must recheck changes made after its preview.
      t.restore(change(t.state(), 'song', H.RED, delta));
      t.pick();
      const required = getEffectiveLiveRequirement(t.state(), 'song', song.data.requirements);
      expect(required.colorRequirements.get(H.RED)).toBe(red + delta + 1);
      expect(getLiveCardScoreModifier(t.state().liveResolution, 'song')).toBe(bonus);
    }
  );
});
