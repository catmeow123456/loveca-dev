import { expect, it } from 'vitest';
import { getUnknownCardEffectPlaceholders } from '../../client/src/lib/cardEffectTokens';
import '../../src/application/card-effect-runner';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { getActivatedAbilityUiConfigs } from '../../src/application/card-effects/runtime/activated-ability-ui';
import { hasPendingAbilityStarterHandler } from '../../src/application/card-effects/runtime/starter-registry';
import { getBaseCardCode, VALID_RARITIES } from '../../src/shared/utils/card-code';
import { december12PrPrints } from '../fixtures/pr-dec12';

it.each(december12PrPrints)('$cardCode 的完整印刷能力按基础编号覆盖全部罕度', (card) => {
  const base = getBaseCardCode(card.cardCode);
  const definitions = getCardAbilityDefinitionsForCardCode(card.cardCode);
  const onEnter = card.cardTextJp!.startsWith('【登場】');
  expect(card.cardTextJp).toMatch(/^【(登場|ライブ開始時)】/);
  expect(definitions).toHaveLength(1);
  const [definition] = definitions;
  const sameText = december12PrPrints.filter((print) => print.cardTextJp === card.cardTextJp);
  expect(definition.baseCardCodes.slice().sort()).toEqual(
    sameText.map((print) => getBaseCardCode(print.cardCode)).sort()
  );
  expect(definition).toMatchObject({
    category: onEnter ? 'ON_ENTER' : 'LIVE_START',
    sourceZone: onEnter ? 'PLAYED_MEMBER' : 'STAGE_MEMBER',
    triggerCondition: onEnter ? 'ON_ENTER_STAGE' : 'ON_LIVE_START',
    implemented: true,
    queued: true,
    effectText: card.cardTextCn,
  });
  expect(hasPendingAbilityStarterHandler(definition.abilityId)).toBe(true);
  expect(getUnknownCardEffectPlaceholders(definition.effectText)).toEqual([]);
  expect(definition.activatedUi).toBeUndefined();
  for (const code of [base, ...VALID_RARITIES.map((rare) => base + '-' + rare), base + '-PR＋']) {
    expect(getCardAbilityDefinitionsForCardCode(code)).toEqual(definitions);
    expect(getActivatedAbilityUiConfigs(code)).toEqual([]);
  }
});
