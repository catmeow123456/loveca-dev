import { describe, expect, it } from 'vitest';
import { collectBp9Cues, consumeBp9Transition } from '../../client/src/lib/bp9Sec';
import { dinerReturnSurface, dinerTier } from '../../client/src/lib/hasuDiner';
import { entranceLoadingPlan } from '../../client/src/lib/entranceLoadingPlan';
import { fieldEffectPreparation } from '../../client/src/lib/fieldEffectPreparation';
import {
  HS_BP9_009_ACTIVATED_WAIT_GIVE_BLADE_ABILITY_ID as GIVE,
  HS_BP9_011_ACTIVATED_STACK_RETURN_DIFFERENT_MEMBER_ABILITY_ID as ACT,
} from '../../src/application/card-effects/ability-ids';
import { SlotPosition as S } from '../../src/shared/types/enums';
import { live, member, P1, P2 } from '../helpers/modifier-workflow-fixtures';
import { codes, energy, printed, setup } from '../helpers/december-28-draft';

const hasu = (id: string, cost = 4) =>
  member('hasu-' + id, id, P1, { cost, groupNames: ['蓮ノ空'] });
function transition(t: ReturnType<typeof setup>, command: () => void) {
  const read = () => [P1, P2].map((p) => t.session.getPlayerViewState(p)!);
  const seq = t.session.getCurrentPublicEventSeq();
  const before = read();
  command();
  const after = read();
  const events = t.session.getPublicEventsSince(seq);
  const cues = collectBp9Cues(before[0], after[0], events);
  expect(collectBp9Cues(before[1], after[1], events)).toEqual(cues);
  expect(collectBp9Cues(before[1], after[1], [])).toEqual([]);
  expect(collectBp9Cues(after[0], after[0], events)).toEqual([]);
  expect(after[0].match.entrance).toBeUndefined();
  const nextSeq = t.session.getCurrentPublicEventSeq();
  const cursor = { view: before[1], epoch: 1, publicSeq: seq };
  const log = { presentationEpoch: 1, currentPublicSeq: nextSeq, cursorSeq: seq, events: [] };
  const pending = consumeBp9Transition(cursor, after[1], log);
  expect(pending.cues).toEqual([]);
  const complete = { ...log, cursorSeq: nextSeq, events };
  const result = consumeBp9Transition(pending.cursor, after[1], complete);
  expect(result.cues).toEqual(cues);
  for (const baseline of [
    null,
    result.cursor,
    { ...cursor, epoch: 2 },
    { ...cursor, view: before[0] },
  ])
    expect(consumeBp9Transition(baseline, after[1], complete).cues).toEqual([]);
  return { cues, pre: before[1], post: after[1], events, pending };
}

describe('BP9 SEC · 2费安养寺姬芽与17费桂城泉的公开演出', () => {
  it('待机和离场选择都不预演，确认目标后才给刀，从休息室补第三张只播一次联动', () => {
    const t = setup({
      own: [printed('hime'), printed('izumi')],
      inHand: [hasu('next', 3)],
      energyCount: 1,
      below: [
        [S.CENTER, member('one')],
        [S.CENTER, member('two')],
      ],
    });
    const tap = transition(t, () => t.activate('hime', GIVE));
    expect(tap.cues).toEqual([]);
    const zip = transition(t, () => t.pick('izumi'));
    expect(zip.cues).toEqual([
      {
        kind: 'zip',
        source: 'obj_izumi',
        giver: 'obj_hime',
        seat: 'FIRST',
        slot: 'CENTER',
        from: 'LEFT',
      },
    ]);
    expect(
      collectBp9Cues(
        zip.pre,
        zip.post,
        zip.events.filter((e) => e.type !== 'EffectFeedback')
      )
    ).toEqual([]);
    const left = transition(t, () => t.play('next', S.LEFT));
    expect(left.cues).toEqual([]);
    expect(left.post.objects.obj_izumi?.frontInfo?.blade).toBe(8);
    const drop = transition(t, () => t.pick('izumi'));
    expect(drop.pending.reserve).toEqual(['obj_hime']);
    expect(drop.pending.surface).toBeUndefined();
    expect(drop.cues).toEqual([
      {
        kind: 'stack',
        tier: 3,
        clasp: true,
        source: 'obj_izumi',
        seat: 'FIRST',
        slot: 'CENTER',
        ride: { id: 'obj_hime', print: codes.hime },
      },
    ]);
    expect(drop.post.objects.obj_izumi).toMatchObject({
      hasIzumiTrio: true,
      frontInfo: { blade: 10 },
    });
    expect(drop.post.objects.obj_hime?.grantsHimeBlade).toBe(true);
    expect(
      collectBp9Cues(
        drop.pre,
        drop.post,
        drop.events.filter((e) => e.type !== 'CardMovedPublic')
      )
    ).toEqual([]);
    expect(dinerReturnSurface(drop.post, 'obj_izumi')).toBeUndefined();
  });
  it('从手牌垫姬芽不借用休息室，LIVE和能量不算层数，异名回手同时收回三心和一刀', () => {
    const t = setup({
      own: [printed('izumi')],
      inHand: [printed('hime')],
      energyCount: 2,
      below: [
        [S.LEFT, member('one')],
        [S.LEFT, member('two')],
        [S.LEFT, live('song')],
        [S.LEFT, energy('battery')],
      ],
    });
    const cost = transition(t, () => t.activate('izumi', ACT));
    expect(cost.cues).toEqual([]);
    expect(cost.post.objects.obj_izumi?.frontInfo?.blade).toBe(7);
    expect(cost.post.objects.obj_hime?.frontInfo).toBeUndefined();
    const objects = cost.post.objects;
    expect(
      dinerTier(objects.obj_izumi, [
        objects.obj_one,
        objects.obj_two,
        objects.obj_song,
        objects.obj_battery,
      ])
    ).toBe(2);
    const meal = transition(t, () => t.pick('hime'));
    expect(meal.pending.surface).toEqual(dinerReturnSurface(meal.post, 'obj_izumi'));
    expect(meal.pending.reserve).toEqual([]);
    expect(meal.cues).toMatchObject([{ kind: 'stack', tier: 3, clasp: true, ride: undefined }]);
    expect(meal.post.objects.obj_izumi?.frontInfo?.blade).toBe(9);
    expect(dinerReturnSurface(meal.post, 'obj_izumi')).toEqual({
      effectId: meal.post.activeEffect?.id,
      stepId: 'HS_BP9_011_RETURN',
    });
    expect(dinerReturnSurface(meal.post, 'obj_hime')).toBeUndefined();
    const returned = transition(t, () => t.pick('one'));
    expect(returned.cues).toMatchObject([{ kind: 'unstack', source: 'obj_izumi' }]);
    expect(returned.post.objects.obj_izumi?.hasIzumiTrio).toBeUndefined();
    expect(returned.post.objects.obj_izumi?.frontInfo?.blade).toBe(8);
    expect(returned.post.objects.obj_hime?.grantsHimeBlade).toBe(true);
    expect(dinerReturnSurface(returned.post, 'obj_izumi')).toBeUndefined();
  });
  it.each([0, 1, 2, 3])('普通成员从手牌叠入，原有 %i 张时仅在跨过门槛的那次完成汉堡', (n) => {
    const t = setup({
      own: [printed('izumi')],
      inHand: [hasu('new')],
      energyCount: 1,
      below: Array.from({ length: n }, (_, i) => [S.LEFT, member('old-' + i)]),
    });
    t.activate('izumi', ACT);
    const { cues, post, pending } = transition(t, () => t.pick('new'));
    if (n === 3) expect(pending.surface).toBeUndefined();
    expect(cues).toMatchObject(
      n === 3 ? [] : [{ kind: 'stack', tier: n + 1, clasp: false, ride: undefined }]
    );
    expect(!!post.objects.obj_izumi?.hasIzumiTrio).toBe(n >= 2);
    if (n > 0) expect(transition(t, () => t.pick(n === 3 ? 'old-0' : undefined)).cues).toEqual([]);
  });
  it('姬芽可以单独滑到其他莲之空成员，智能模式只准备已公开的来源', () => {
    const t = setup({
      own: [printed('hime'), hasu('host')],
      inHand: [hasu('next', 3), printed('izumi')],
      energyCount: 1,
    });
    const { post } = transition(t, () => t.play('next', S.LEFT));
    const hints = fieldEffectPreparation(post, 'bp9', true);
    expect(hints).toMatchObject({ diner: false });
    expect(hints?.prints).toContain(codes.hime);
    expect(hints?.prints).not.toContain(codes.izumi);
    expect(transition(t, () => t.pick('host')).cues).toMatchObject([
      { kind: 'stack', source: 'obj_host', tier: 0, clasp: true, ride: { id: 'obj_hime' } },
    ]);
  });
  it('智能模式能从本方手牌准备登场，未上场不加载汉堡，减少动态时跳过整组', () => {
    const t = setup({ inHand: [printed('izumi')] });
    const own = t.session.getPlayerViewState(P1)!;
    const view = { ...own, match: { ...own.match, entranceAssetIds: ['izumi-bp9'] } };
    expect(entranceLoadingPlan(view, 'smart').decode).toEqual(['izumi-bp9']);
    for (const mode of ['smart', 'save'] as const)
      expect(entranceLoadingPlan(view, mode, {}, true)).toEqual({
        immediate: [],
        later: [],
        decode: [],
      });
    expect(fieldEffectPreparation(view, 'bp9', true)).toBeNull();
  });
  it.each([true, false])('17费泉抽二后，未公开的手牌与选择都不触发垫入，跳过 %s', (skip) => {
    const t = setup({
      inHand: [printed('izumi')],
      deck: [hasu('visible'), member('private-other'), member('end')],
      energyCount: 17,
    });
    const { pre, post, cues } = transition(t, () => t.play('izumi'));
    expect(fieldEffectPreparation(pre, 'bp9', true)).toBeNull();
    expect(fieldEffectPreparation(post, 'bp9', true)).toMatchObject({
      diner: true,
      prints: [codes.izumi],
    });
    expect(fieldEffectPreparation(post, 'bp9', false)).toMatchObject({ diner: false, prints: [] });
    expect(cues).toEqual([]);
    expect(JSON.stringify(post)).not.toMatch(/private-other|hasu-visible/);
    const result = transition(t, () => t.pick(skip ? undefined : 'visible'));
    expect(result.cues).toMatchObject(skip ? [] : [{ kind: 'stack', tier: 1, clasp: false }]);
    expect(dinerReturnSurface(result.post, 'obj_izumi')).toBeUndefined();
  });
  it('同编号普通印刷照常结算但不播放这两张的专属演出', () => {
    const other = (key: 'hime' | 'izumi') => {
      const code = codes[key].replace('-SEC', '-P');
      return member(code, key, P1, { ...printed(key).data, cardCode: code });
    };
    const t = setup({
      own: [other('hime'), other('izumi')],
      inHand: [hasu('next', 3)],
      energyCount: 1,
      below: [
        [S.CENTER, member('one')],
        [S.CENTER, member('two')],
      ],
    });
    t.activate('hime', GIVE);
    expect(transition(t, () => t.pick('izumi')).cues).toEqual([]);
    t.play('next', S.LEFT);
    const result = transition(t, () => t.pick('izumi'));
    expect(result.cues).toEqual([]);
    expect(result.post.objects.obj_izumi?.frontInfo?.blade).toBe(10);
  });
});
