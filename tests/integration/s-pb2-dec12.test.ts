import { expect, it } from 'vitest';
import { getUnknownCardEffectPlaceholders } from '../../client/src/lib/cardEffectTokens';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { getActivatedAbilityUiConfigs } from '../../src/application/card-effects/runtime/activated-ability-ui';
import { hasPendingAbilityStarterHandler } from '../../src/application/card-effects/runtime/starter-registry';
import { isMemberCardData } from '../../src/domain/entities/card';
import { CardType } from '../../src/shared/types/enums';
import { getBaseCardCode, VALID_RARITIES } from '../../src/shared/utils/card-code';
import { december12Prints } from '../fixtures/s-pb2-dec12';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const timing = new Map([
  ['【自動】', ['AUTO', 'ON_CHEER']],
  ['【登場】', ['ON_ENTER', 'ON_ENTER_STAGE']],
  ['【登场】', ['ON_ENTER', 'ON_ENTER_STAGE']],
  ['【ライブ開始時】', ['LIVE_START', 'ON_LIVE_START']],
  ['【ライブ成功時】', ['LIVE_SUCCESS', 'ON_LIVE_SUCCESS']],
  ['【起動】', ['ACTIVATED']],
]);

it.each(december12Prints)(
  'matches the printed segments, tokens and all rarities of $cardCode',
  (card) => {
    const base = getBaseCardCode(card.cardCode);
    const definitions = getCardAbilityDefinitionsForCardCode(card.cardCode);
    const jp = card.cardTextJp!.split('\n\n');
    const cn = card.cardTextCn!.split('\n\n');
    expect(definitions).toHaveLength(jp.length);
    expect(cn).toHaveLength(jp.length);
    expect(new Set(definitions.map((d) => d.abilityId)).size).toBe(jp.length);
    for (const [index, text] of cn.entries()) {
      const [category, trigger] = timing.get(jp[index].match(/^【[^】]+】/)![0])!;
      const sourceZone =
        category === 'ON_ENTER'
          ? 'PLAYED_MEMBER'
          : card.cardType === CardType.LIVE
            ? 'LIVE_CARD'
            : 'STAGE_MEMBER';
      const d = definitions.find((definition) => definition.effectText === text)!;
      expect(d).toMatchObject({
        baseCardCodes: expect.arrayContaining([base]),
        category,
        sourceZone,
        implemented: true,
        queued: category !== 'ACTIVATED',
      });
      expect(d.triggerCondition).toBe(trigger);
      expect(getUnknownCardEffectPlaceholders(text)).toEqual([]);
      if (d.queued) expect(hasPendingAbilityStarterHandler(d.abilityId)).toBe(true);
      else expect(d.activatedUi).toMatchObject({ abilityId: d.abilityId, text });
    }
    const expectedUi = cn.filter((text) => text.startsWith('【起动】'));
    for (const code of [base, ...VALID_RARITIES.map((rare) => `${base}-${rare}`), `${base}-P＋`]) {
      expect(getCardAbilityDefinitionsForCardCode(code)).toEqual(definitions);
      expect(getActivatedAbilityUiConfigs(code).map((option) => option.text)).toEqual(expectedUi);
    }
  }
);

it.each(december12Prints.filter(isMemberCardData))(
  'charges the printed cost of $cardCode in RULES',
  (card) => {
    expectMemberPlayAtPrintedCost(card);
  }
);
