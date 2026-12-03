import { describe, expect, it } from 'vitest';
import { GROUP_STARTERS, MIXED_STARTERS } from '../../client/src/components/deck/preset-decks';
import { resolveBuiltInDeckPointTableRules } from '../../client/src/lib/deckPointTableClient';
import { validateDeckConfig } from '../../src/domain/rules/deck-construction';

describe('新手教程入门牌表', () => {
  const starters = [...GROUP_STARTERS, ...MIXED_STARTERS];
  const rules = resolveBuiltInDeckPointTableRules(new Date('2026-12-03T00:00:00Z'));

  it('每副牌表都可以通过独立的标识恢复到编辑器', () => {
    expect(new Set(starters.map((starter) => starter.id)).size).toBe(starters.length);
  });

  it.each(starters)('$name 符合收录时的标准构筑，封面歌曲可以在牌表中找到', (starter) => {
    expect(validateDeckConfig(starter.deck, rules).errors).toEqual([]);
    expect(starter.deck.main_deck.lives.map((card) => card.card_code)).toContain(
      starter.featuredLive
    );
  });
});
