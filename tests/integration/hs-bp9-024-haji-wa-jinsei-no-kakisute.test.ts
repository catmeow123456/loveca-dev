import { GAME_STATE_SCHEMA_VERSION } from '../../src/server/services/replay-constants';
import {
  rehydrateAuthorityGameState,
  serializeReplayPayload,
} from '../../src/server/services/replay-payload-serialization';
import { describe, expect, it } from 'vitest';
import { createConfirmEffectStepCommand } from '../../src/application/game-commands';
import { HS_BP9_024_LIVE_SUCCESS_PURPLE_PAYMENT_SCORE_ABILITY_ID as SUCCESS } from '../../src/application/card-effects/ability-ids';
import { createHeartRequirement } from '../../src/domain/entities/card';
import { emitGameEvent } from '../../src/domain/entities/game';
import { createEnterLiveZoneEvent } from '../../src/domain/events/game-events';
import { getLiveCardScoreModifier } from '../../src/domain/rules/live-modifiers';
import { getRemainingHeartCount } from '../../src/application/effects/remaining-hearts';
import {
  FaceState,
  HeartColor as H,
  SlotPosition as S,
  ZoneType as Z,
} from '../../src/shared/types/enums';
import { live, member, P1, P2 } from '../helpers/modifier-workflow-fixtures';
import { energy, setup, song } from '../helpers/december-28-draft';
import { publicBattleLogViews } from '../helpers/public-battle-log-views';

function host(
  purple: number,
  generic: number,
  all = 0,
  extra: Partial<Record<H, number>> = {},
  hasu = true
) {
  const hearts = {
    [H.PINK]: 2,
    [H.GREEN]: 2,
    [H.BLUE]: 2,
    [H.PURPLE]: purple,
    [H.RED]: generic,
    [H.RAINBOW]: all,
    ...extra,
  };
  return member('host', 'host', P1, {
    groupNames: [hasu ? '蓮ノ空' : 'Aqours'],
    blade: 0,
    hearts: Object.entries(hearts)
      .filter(([, count]) => count > 0)
      .map(([color, count]) => ({ color: color as H, count })),
  });
}
function ordered(t: ReturnType<typeof setup>) {
  if (t.effect()?.abilityId === 'system:select-pending-card-effect')
    t.run(createConfirmEffectStepCommand(P1, t.effect().id, undefined, undefined, true));
  else if (t.effect()) t.pick();
}
const bonus = (t: ReturnType<typeof setup>, id = 'haji') =>
  getLiveCardScoreModifier(t.state().liveResolution, id);
describe('PL!HS-bp9-024 分数6「羞耻不过人生的过眼云烟」', () => {
  it.each(['three', 'split', 'energy', 'wrong'])(
    '减免按单名莲之空宿主下方成员数，实判差2 %s',
    (mode) => {
      const t = setup({
        own: [
          host(2, 4, 0, {}, mode !== 'wrong'),
          member('second', 'second', P1, { groupNames: ['蓮ノ空'], hearts: [], blade: 0 }),
        ],
        inHand: [song('haji')],
        below: [
          [S.LEFT, member('a')],
          [S.LEFT, member('b')],
          [mode === 'split' ? S.CENTER : S.LEFT, mode === 'energy' ? energy('e') : member('c')],
          [S.LEFT, live('under')],
        ],
      });
      t.setLive(['haji']);
      expect(t.state().liveResolution.liveRequirementReductions.get('haji')).toBeUndefined();
      t.pick();
      expect(t.state().liveResolution.liveRequirementReductions.get('haji') ?? 0).toBe(
        mode === 'three' ? 2 : 0
      );
      t.judge();
      expect(t.state().liveResolution.liveResults.get('haji')).toBe(mode === 'three');
      if (mode !== 'three') {
        expect(t.state().liveResolution.liveHeartPayments?.get('haji')).toBeUndefined();
        expect(t.effect()?.abilityId).not.toBe(SUCCESS);
        return;
      }
      expect(t.effect().abilityId).toBe(SUCCESS);
      expect(bonus(t)).toBe(0);
      t.pick();
      expect(bonus(t)).toBe(1);
      expect(t.state().liveResolution.playerScores.get(P1)).toBe(7);
      const feedback = t
        .events()
        .filter(
          (e) =>
            e.type === 'EffectFeedback' &&
            e.targets.some((x) => x.changes.some((c) => c.kind === 'SCORE'))
        );
      expect(feedback).toMatchObject([
        {
          actorSeat: 'FIRST',
          sourceObjectId: 'obj_haji',
          targets: [{ objectId: 'obj_haji', changes: [{ kind: 'SCORE', delta: 1 }] }],
        },
      ]);
      for (const who of [P1, P2])
        expect(t.session.getPlayerRecoveryFrame(who, 0)?.publicEvents).toEqual(t.events());
      // Numeric feedback is a separate channel and must not generate duplicate history entries.
      for (const rows of publicBattleLogViews(t.events())) {
        expect(rows.some((r) => r.eventIds.includes(feedback[0]!.eventId))).toBe(false);
        expect(JSON.stringify(rows)).not.toContain('other-private-deck');
      }
    }
  );
  it.each([
    [0, 6, 2, 0],
    [1, 6, 1, 0],
    [2, 6, 0, 1],
    [2, 8, 0, 1],
    [3, 8, 0, 1],
  ])('紫%d 红%d ALL%d 按实付判分', (purple, red, all, score) => {
    const t = setup({ own: [host(purple, red, all)], inHand: [song('haji')] });
    t.setLive(['haji']);
    t.pick();
    t.judge();
    expect(t.state().liveResolution.liveResults.get('haji')).toBe(true);
    const paid =
      t
        .state()
        .liveResolution.liveHeartPayments!.get('haji')!
        .hearts.find((h) => h.color === H.PURPLE)?.count ?? 0;
    expect(paid + getRemainingHeartCount(t.state(), P1, H.PURPLE)).toBe(purple);
    expect(paid >= 2).toBe(!!score);
    t.pick();
    expect(bonus(t)).toBe(score);
  });
  it.each([true, false])('另一首歌必须使用的紫心不能再加分，倒序 %s', (reverse) => {
    const other = live('other', 'other', { requirements: createHeartRequirement({ PURPLE: 2 }) });
    const t = setup({ own: [host(2, 8)], inHand: [song('haji'), other] });
    t.setLive(reverse ? ['other', 'haji'] : ['haji', 'other']);
    t.pick();
    t.judge();
    expect(t.state().liveResolution.liveResults.get('haji')).toBe(true);
    expect(getRemainingHeartCount(t.state(), P1, H.PURPLE)).toBe(0);
    t.pick();
    expect(bonus(t)).toBe(0);
  });
  it.each([2, 3, 4])('两首同卡独立使用%d紫，不能重复分配', (purple) => {
    const t = setup({
      own: [host(purple, 16, 0, { PINK: 4, GREEN: 4, BLUE: 4 })],
      inHand: [song('haji', 'a'), song('haji', 'b')],
    });
    t.setLive(['a', 'b']);
    ordered(t);
    t.judge();
    expect(t.state().liveResolution.liveResults.get('b')).toBe(true);
    ordered(t);
    expect(bonus(t, 'a')).toBe(1);
    expect(bonus(t, 'b')).toBe(Number(purple >= 4));
    expect(t.state().liveResolution.playerScores.get(P1)).toBe(purple >= 4 ? 14 : 13);
    expect(t.state().pendingAbilities).toEqual([]);
  });
  it('与分数2「La Bella Patria」同时成功，保留剩余绿心，ALL 本身不算绿', () => {
    for (const [green, all, leftGreen, leftAll] of [
      [0, 5, 0, 1],
      [4, 1, 1, 0],
      [5, 1, 1, 1],
    ]) {
      const bella = live('PL!N-bp3-027-L', 'bella', {
        score: 2,
        requirements: createHeartRequirement({ YELLOW: 2, GREEN: 2, RAINBOW: 1 }),
      });
      const t = setup({
        own: [
          host(2, 7, all, { GREEN: green, YELLOW: 2 }),
          member('niji', 'niji', P1, { groupNames: ['虹ヶ咲'], blade: 0, hearts: [] }),
        ],
        inHand: [song('haji'), bella],
      });
      t.setLive(['haji', 'bella']);
      t.pick();
      t.judge();
      expect(getRemainingHeartCount(t.state(), P1, H.GREEN)).toBe(leftGreen);
      expect(getRemainingHeartCount(t.state(), P1, H.RAINBOW)).toBe(leftAll);
      ordered(t);
      expect(bonus(t)).toBe(1);
    }
  });
  it('判定后的剩余池清空不改实付，离开重进的 LIVE 不继承旧结算', () => {
    for (const reenter of [false, true]) {
      const t = setup({ own: [host(2, 9)], inHand: [song('haji')] });
      t.setLive(['haji']);
      t.pick();
      t.judge();
      const state = rehydrateAuthorityGameState(
        serializeReplayPayload(t.state(), 'AUTHORITY_GAME_STATE', GAME_STATE_SCHEMA_VERSION)
      );
      expect(state.liveResolution.liveHeartPayments?.get('haji')?.hearts).toContainEqual({
        color: H.PURPLE,
        count: 2,
      });
      const game = {
        ...state,
        liveResolution: { ...state.liveResolution, playerRemainingHearts: new Map([[P1, []]]) },
      };
      t.restore(
        reenter
          ? emitGameEvent(game, createEnterLiveZoneEvent('haji', Z.HAND, P1, P1, FaceState.FACE_UP))
          : game
      );
      t.pick();
      expect(bonus(t)).toBe(reenter ? 0 : 1);
    }
  });
});
