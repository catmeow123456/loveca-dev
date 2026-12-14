import { expect, it } from 'vitest';
import { getUnknownCardEffectPlaceholders } from '../../client/src/lib/cardEffectTokens';
import '../../src/application/card-effect-runner';
import {
  GENERIC_ON_ENTER_SELF_POSITION_CHANGE_ABILITY_ID as CHANGE_POSITION,
  HS_AD2_003_CONTINUOUS_TWO_HIGH_COST_MEMBERS_GAIN_THREE_BLADE_ABILITY_ID as MEGUMI,
  N_AD1_001_AUTO_ON_CHEER_SEND_NO_BLADE_HEART_ADDITIONAL_CHEER_ABILITY_ID as KANATA,
  S_AD2_001_ON_ENTER_NEXT_HAND_MEMBER_COST_REDUCTION_ABILITY_ID as KANAN_ENTER,
  S_AD2_001_LIVE_START_DISCARD_OTHER_MEMBERS_GAIN_HEART_ABILITY_ID as KANAN_LIVE,
  SP_AD1_002_AUTO_HIGH_COST_MEMBER_MOVED_GAIN_TWO_BLADE_ABILITY_ID as SHIKI,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { getActivatedAbilityUiConfigs } from '../../src/application/card-effects/runtime/activated-ability-ui';
import { hasPendingAbilityStarterHandler } from '../../src/application/card-effects/runtime/starter-registry';
import { getBaseCardCode, VALID_RARITIES } from '../../src/shared/utils/card-code';
import prints from '../fixtures/december-13-draft-effects.json';
import { getDecember13MemberData } from '../helpers/december-13-draft-effects';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const abilities = {
  'PL!HS-ad2-003': [[MEGUMI, '【常时】', 'CONTINUOUS', undefined]],
  'PL!N-ad1-001': [[KANATA, '【自動】【ターン１回】', 'AUTO', 'ON_CHEER']],
  'PL!S-ad2-001': [
    [KANAN_ENTER, '【登場】', 'ON_ENTER', 'ON_ENTER_STAGE'],
    [KANAN_LIVE, '【ライブ開始時】', 'LIVE_START', 'ON_LIVE_START'],
  ],
  'PL!SP-ad1-002': [
    [CHANGE_POSITION, '【登場】', 'ON_ENTER', 'ON_ENTER_STAGE'],
    [SHIKI, '【自動】【ターン１回】', 'AUTO', 'ON_MEMBER_SLOT_MOVED'],
  ],
} as const;

it('covers the four DRAFT members from the December 13 AD export', () => {
  expect(prints.map((row) => row.cardCode).sort()).toEqual(
    Object.keys(abilities)
      .map((base) => base + '-AD')
      .sort()
  );
});

it.each(prints)('$cardCode $nameCn 的时点、完整卡文及处理入口覆盖全罕度', (row) => {
  const base = getBaseCardCode(row.cardCode);
  const expected = abilities[base as keyof typeof abilities];
  const paragraphs = row.cardTextCn.split('\n\n');
  const japanese = row.cardTextJp.split('\n\n');
  const definitions = getCardAbilityDefinitionsForCardCode(base);
  expect(row).toMatchObject({ status: 'DRAFT', cardType: 'MEMBER', rare: 'AD' });
  expect(paragraphs).toHaveLength(expected.length);
  expect(japanese).toHaveLength(expected.length);
  expect(definitions).toHaveLength(expected.length);
  expected.forEach(([abilityId, tag, category, trigger], index) => {
    const definition = definitions.find((d) => d.abilityId === abilityId)!;
    expect(japanese[index].startsWith(tag)).toBe(true);
    expect(definition.baseCardCodes).toContain(base);
    expect(definition).toMatchObject({
      implemented: true,
      category,
      sourceZone: category === 'ON_ENTER' ? 'PLAYED_MEMBER' : 'STAGE_MEMBER',
      queued: !!trigger,
      effectText: paragraphs[index],
    });
    expect(definition.triggerCondition).toBe(trigger);
    expect(definition.perTurnLimit).toBe(category === 'AUTO' ? 1 : undefined);
    expect(hasPendingAbilityStarterHandler(abilityId)).toBe(!!trigger);
    expect(getUnknownCardEffectPlaceholders(definition.effectText)).toEqual([]);
    expect(definition.activatedUi).toBeUndefined();
  });
  for (const rare of [...VALID_RARITIES, 'P＋', 'UNSEEN']) {
    const code = base + '-' + rare;
    expect(getCardAbilityDefinitionsForCardCode(code)).toEqual(definitions);
    expect(getActivatedAbilityUiConfigs(code)).toEqual([]);
  }
});

it.each(prints)('$cardCode 按印刷费用验证普通登场的能量不足与实付', ({ cardCode }) => {
  expectMemberPlayAtPrintedCost(getDecember13MemberData(cardCode));
});
