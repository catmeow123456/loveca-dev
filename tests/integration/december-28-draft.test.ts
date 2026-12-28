import { describe, expect, it } from 'vitest';
import { getCardAbilityDefinitionsForCardCode as lookup } from '../../src/application/card-effects/definitions/lookup';
import { getBaseCardCode, VALID_RARITIES } from '../../src/shared/utils/card-code';
import { getWaitingRoomDelegatableOnEnterDefinitions } from '../../src/application/card-effects/runtime/delegatable-definitions';
import { getCopyableOnEnterDefinitions } from '../../src/application/card-effects/runtime/temporary-on-enter-ability-grants';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';
import { codes, printed } from '../helpers/december-28-draft';
import rows from '../fixtures/december-28-draft.json';

describe('12月28日全系列新增能力', () => {
  it.each(Object.values(rows))('$cardCode $nameCn 全罕度能力与导出正文', (row) => {
    const base = getBaseCardCode(row.cardCode);
    const paragraphs = row.cardTextCn.split('\n\n');
    if (base === 'PL!-bp9-009') paragraphs.push(row.cardTextCn);
    for (const code of [row.cardCode, ...VALID_RARITIES.map((r) => base + '-' + r)]) {
      const defs = lookup(code);
      expect(defs.map((d) => d.effectText)).toEqual(paragraphs);
      expect(new Set(defs.map((d) => d.abilityId)).size).toBe(paragraphs.length);
      defs.forEach((d, i) => {
        expect(d.baseCardCodes).toContain(base);
        expect(d.implemented).toBe(true);
        expect(d.queued).toBe(!['ACTIVATED', 'CONTINUOUS'].includes(d.category));
        if (d.category === 'ACTIVATED') expect(d.activatedUi?.text).toBe(paragraphs[i]);
      });
    }
  });
  it.each(['maki', 'nico', 'hime', 'izumi', 'tomari', 'plus', 'relay'] as const)(
    '%s 规则模式实付印刷费用',
    (key) => expectMemberPlayAtPrintedCost(printed(key).data)
  );
  it('只提供登场定义，费用2冬毬需要舞台宿主', () => {
    for (const code of [codes.nico, codes.izumi, codes.relay, codes.tomari, codes.plus]) {
      expect(getCopyableOnEnterDefinitions(code).map((d) => d.category)).toEqual(['ON_ENTER']);
    }
    expect(getWaitingRoomDelegatableOnEnterDefinitions(codes.plus)).toEqual([]);
  });
});
