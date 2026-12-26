import { describe, expect, it } from 'vitest';
import {
  assignCardsToRequiredNames,
  cardBelongsToGroup,
  cardBelongsToUnit,
  cardNameAliasMatches,
  cardNameMatchesAnyAlias,
  cardsShareUnitIdentity,
  getCardGroupIdentityKeys,
  getKnownCardGroupIdentityName,
  getCardNameCandidates,
  getCardUnitIdentities,
  getSharedCardUnitIdentity,
  hasAtLeastDifferentNamedCards,
  KNOWN_GROUP_IDENTITY_NAMES,
  normalizeMemberName,
  selectDifferentNamedCards,
  selectDifferentStructuredUnitCardsWithGroup,
} from '../../src/shared/utils/card-identity';

const llBp1001 = {
  cardCode: 'LL-bp1-001-R＋',
  name: '上原歩夢&澁谷かのん&日野下花帆',
  groupNames: [
    'ラブライブ！虹ヶ咲学園スクールアイドル同好会',
    'ラブライブ！スーパースター!!',
    '蓮ノ空女学院スクールアイドルクラブ',
  ],
};

const THREE_NAME_MEMBER_CASES = [
  {
    cardCode: 'LL-bp1-001-R＋',
    name: '上原歩夢&澁谷かのん&日野下花帆',
    works: [
      'ラブライブ！虹ヶ咲学園スクールアイドル同好会',
      'ラブライブ！スーパースター!!',
      '蓮ノ空女学院スクールアイドルクラブ',
    ],
    expected: {
      '虹ヶ咲': '上原歩夢',
      'Liella!': '澁谷かのん',
      '蓮ノ空': '日野下花帆',
    },
  },
  {
    cardCode: 'LL-bp2-001-R＋',
    name: '渡辺 曜&鬼塚夏美&大沢瑠璃乃',
    works: [
      'ラブライブ！サンシャイン!!',
      'ラブライブ！スーパースター!!',
      '蓮ノ空女学院スクールアイドルクラブ',
    ],
    expected: {
      Aqours: '渡辺 曜',
      'Liella!': '鬼塚夏美',
      '蓮ノ空': '大沢瑠璃乃',
    },
  },
  {
    cardCode: 'LL-bp3-001-R＋',
    name: '園田海未&津島善子&天王寺璃奈',
    works: [
      'ラブライブ！',
      'ラブライブ！サンシャイン!!',
      'ラブライブ！虹ヶ咲学園スクールアイドル同好会',
    ],
    expected: {
      "μ's": '園田海未',
      Aqours: '津島善子',
      '虹ヶ咲': '天王寺璃奈',
    },
  },
  {
    cardCode: 'LL-bp4-001-R＋',
    name: '絢瀬絵里&朝香果林&葉月 恋',
    works: [
      'ラブライブ！',
      'ラブライブ！虹ヶ咲学園スクールアイドル同好会',
      'ラブライブ！スーパースター!!',
    ],
    expected: {
      "μ's": '絢瀬絵里',
      '虹ヶ咲': '朝香果林',
      'Liella!': '葉月 恋',
    },
  },
  {
    cardCode: 'LL-bp6-001-R＋',
    name: '南 ことり&黒澤ダイヤ&徒町小鈴',
    works: ['ラブライブ！', 'ラブライブ！サンシャイン!!', '蓮ノ空女学院スクールアイドルクラブ'],
    expected: {
      "μ's": '南 ことり',
      Aqours: '黒澤ダイヤ',
      '蓮ノ空': '徒町小鈴',
    },
  },
] as const;

describe('card identity helpers', () => {
  it('identifies Maika across scripts while preserving distinct printed titles', () => {
    const jp = { name: '錦上マイカ', groupNames: ['蓮ノ空'], unitName: '「スリーズブーケ」' };
    const cn = { ...jp, name: '锦上舞香' };
    expect(cardNameAliasMatches(jp, cn.name)).toBe(true);
    expect(cardNameAliasMatches(cn, jp.name)).toBe(true);
    expect(normalizeMemberName(jp.name)).toBe(normalizeMemberName(cn.name));
    expect(selectDifferentNamedCards([jp, cn], (card) => card)).toHaveLength(2);
    expect(
      selectDifferentNamedCards([jp, cn], (card) => card, {
        nameComparison: 'MEMBER_IDENTITY',
        minCount: 1,
      })
    ).toHaveLength(1);
    expect(cardBelongsToGroup(jp, '莲之空')).toBe(true);
    expect(cardBelongsToUnit(jp, 'Cerise Bouquet')).toBe(true);
    expect(cardBelongsToUnit(jp, 'DOLLCHESTRA')).toBe(false);
    expect(cardNameAliasMatches(cn, '百生吟子')).toBe(false);
  });

  it('matches the printed Guilty Kiss name to the exported unit identity', () => {
    expect(cardBelongsToUnit({ unitName: '「GuiltyKiss」' }, 'Guilty Kiss')).toBe(true);
    expect(
      cardsShareUnitIdentity({ unitName: 'Guilty Kiss' }, { unitName: '「GuiltyKiss」' })
    ).toBe(true);
    expect(cardBelongsToUnit({ unitName: 'Guilty Kiss extra' }, 'GuiltyKiss')).toBe(false);
  });

  it('matches the exported lilywhite identity with the printed lily white spelling', () => {
    expect(cardBelongsToUnit({ unitName: '「lilywhite」' }, 'lily white')).toBe(true);
    expect(cardBelongsToUnit({ unitName: '『lily white』' }, 'lilywhite')).toBe(true);
    expect(cardsShareUnitIdentity({ unitName: 'lily white' }, { unitName: '「lilywhite」' })).toBe(true);
    expect(cardBelongsToUnit({ unitName: 'BiBi' }, 'lily white')).toBe(false);
    expect(cardBelongsToUnit({ unitName: 'lily white extra' }, 'lilywhite')).toBe(false);
  });
  it('uses maximum matching for distinct required name slots instead of candidate-order greed', () => {
    const multi = { id: 'multi', name: '国木田花丸＆優木せつ菜' };
    const hanamaru = { id: 'hanamaru', name: '国木田花丸' };
    const chisato = { id: 'chisato', name: '岚千砂都' };

    expect(
      assignCardsToRequiredNames(
        [multi, hanamaru, chisato],
        ['国木田花丸', '優木せつ菜', '嵐千砂都'],
        (card) => card
      )
    ).toEqual([
      { item: hanamaru, requiredName: '国木田花丸' },
      { item: multi, requiredName: '優木せつ菜' },
      { item: chisato, requiredName: '嵐千砂都' },
    ]);
  });

  it('does not let one multi-name card satisfy more than one required name slot', () => {
    expect(
      assignCardsToRequiredNames(
        [
          { id: 'triple', name: '国木田花丸&優木せつ菜&嵐千砂都' },
          { id: 'other-a', name: '高海千歌' },
          { id: 'other-b', name: '桜内梨子' },
        ],
        ['国木田花丸', '優木せつ菜', '嵐千砂都'],
        (card) => card
      )
    ).toEqual([]);
  });
  it('splits Q62 multi-name cards into separate name candidates', () => {
    expect(getCardNameCandidates(llBp1001)).toEqual(['上原歩夢', '澁谷かのん', '日野下花帆']);
    expect(getCardNameCandidates({ name: '園田海未＆津島善子＆天王寺璃奈' })).toEqual([
      '園田海未',
      '津島善子',
      '天王寺璃奈',
    ]);
  });

  it('matches aliases against every identity of a Q62 multi-name card', () => {
    const llBp2001 = {
      cardCode: 'LL-bp2-001-R＋',
      name: '渡辺 曜&鬼塚夏美&大沢瑠璃乃',
    };

    expect(cardNameAliasMatches(llBp2001, '渡边曜')).toBe(true);
    expect(cardNameAliasMatches(llBp2001, '鬼塚夏美')).toBe(true);
    expect(cardNameAliasMatches(llBp2001, '大泽琉璃乃')).toBe(true);
    expect(cardNameMatchesAnyAlias(llBp2001, ['藤島慈', '大沢瑠璃乃'])).toBe(true);
    expect(cardNameAliasMatches(llBp2001, '藤島慈')).toBe(false);
  });

  it.each(['南ことり', '南琴梨', '南琴梨（南小鸟）', '南小鸟'])(
    'matches Kotori alias %s against the canonical Japanese name',
    (name) => {
      expect(cardNameAliasMatches({ name }, '南ことり')).toBe(true);
      expect(cardNameAliasMatches({ name: '南ことり' }, name)).toBe(true);
    }
  );

  it.each([
    '矢澤にこ',
    '矢澤 にこ',
    '矢泽日香',
    '矢泽日香（妮可）',
    '矢泽日香（矢泽妮可）',
    '矢泽妮可',
    '妮可',
  ])(
    'matches Nico alias %s against the canonical Japanese name',
    (name) => {
      expect(cardNameAliasMatches({ name }, '矢澤にこ')).toBe(true);
      expect(cardNameAliasMatches({ name: '矢澤にこ' }, name)).toBe(true);
    }
  );

  it('matches the exported Nico name within a combined card without substring matching', () => {
    const name = '绚濑绘里&西木野真姬&矢泽日香（矢泽妮可）';
    for (const query of ['矢澤にこ', '矢泽日香', '矢泽妮可', '矢泽日香（矢泽妮可）']) {
      expect(cardNameAliasMatches({ name }, query)).toBe(true);
      expect(cardNameAliasMatches({ name: '矢泽日香（矢泽妮可）的应援歌' }, query)).toBe(false);
    }
    expect(cardNameAliasMatches({ name }, '東條希')).toBe(false);
  });

  it('matches the production Chinese names for Dia and Kosuzu', () => {
    for (const name of ['黒澤ダイヤ', '黒澤 ダイヤ', '黑泽黛雅']) {
      expect(cardNameAliasMatches({ name }, '黒澤ダイヤ')).toBe(true);
    }
    for (const name of ['徒町小鈴', '徒町 小鈴', '徒町小铃']) {
      expect(cardNameAliasMatches({ name }, '徒町小鈴')).toBe(true);
    }
  });

  it('normalizes official groupNames and series text to canonical group identities', () => {
    expect(cardBelongsToGroup({ groupNames: ['ラブライブ！'] }, "μ's")).toBe(true);
    expect(cardBelongsToGroup({ groupNames: ['ラブライブ！スーパースター!!'] }, 'Liella!')).toBe(
      true
    );
    expect(
      cardBelongsToGroup(
        { groupNames: ['ラブライブ！虹ヶ咲学園スクールアイドル同好会'] },
        '虹ヶ咲'
      )
    ).toBe(true);
    expect(cardBelongsToGroup({ groupNames: ['ラブライブ！スーパースター!!'] }, "μ's")).toBe(
      false
    );
    expect(getCardGroupIdentityKeys(llBp1001)).toEqual(['hasunosora', 'liella', 'nijigasaki']);
  });

  it('recognizes Ikizurai group and work identity from IKZL records', () => {
    const ikizuraiEnergy = {
      cardCode: 'IKZL-PR-001-PR',
      name: 'いきづらい部！',
      workNames: ['イキヅライブ！LOVELIVE!BLUEBIRD'],
    };

    expect(KNOWN_GROUP_IDENTITY_NAMES).toContain('いきづらい部！');
    expect(cardBelongsToGroup({ groupNames: ['いきづらい部！'] }, 'いきづらい部！')).toBe(true);
    expect(cardBelongsToGroup(ikizuraiEnergy, 'いきづらい部！')).toBe(true);
    expect(cardBelongsToGroup(ikizuraiEnergy, 'IKZL')).toBe(true);
    expect(getCardGroupIdentityKeys(ikizuraiEnergy)).toEqual(['ikizurai']);
  });

  it('matches Hasunosora unit aliases from structured unitName only', () => {
    expect(cardBelongsToUnit({ unitName: 'スリーズブーケ' }, 'Cerise Bouquet')).toBe(true);
    expect(cardBelongsToUnit({ unitName: 'Cerise Bouquet' }, 'スリーズブーケ')).toBe(true);
    expect(cardBelongsToUnit({ unitName: 'みらくらぱーく！' }, 'Mira-Cra Park!')).toBe(true);
    expect(
      cardBelongsToUnit(
        {
          cardCode: 'PL!HS-test-L',
          cardText:
            'すべての領域にあるこのカードは『スリーズブーケ』、『DOLLCHESTRA』、『みらくらぱーく！』として扱う。',
        },
        'スリーズブーケ'
      )
    ).toBe(false);
    expect(
      cardBelongsToUnit({ cardCode: 'PL!HS-bp5-018-L' }, 'Cerise Bouquet')
    ).toBe(true);
  });

  it('collects structured and base-code continuous UNIT identities without treating groups as UNITs', () => {
    expect(getCardUnitIdentities({ unitName: 'みらくらぱーく！' })).toEqual([
      { key: 'mira-cra-park', name: 'Mira-Cra Park!' },
    ]);
    expect(getCardUnitIdentities({ groupNames: ["μ's", 'Aqours'] })).toEqual([]);

    for (const cardCode of [
      'PL!HS-bp2-020-UNSEEN',
      'PL!HS-bp5-018-UNSEEN',
      'PL!HS-sd1-020-UNSEEN',
    ]) {
      expect(getCardUnitIdentities({ cardCode })).toEqual([
        { key: 'cerise-bouquet', name: 'Cerise Bouquet' },
        { key: 'dollchestra', name: 'DOLLCHESTRA' },
        { key: 'mira-cra-park', name: 'Mira-Cra Park!' },
      ]);
    }
  });

  it('preserves compound structured UNIT names split by slash or newline without splitting middle dots', () => {
    const compound = { unitName: 'Aqours/SaintSnow\nA・ZU・NA' };

    expect(getCardUnitIdentities(compound)).toEqual([
      { key: 'aqours', name: 'Aqours' },
      { key: 'saintsnow', name: 'SaintSnow' },
      { key: 'a・zu・na', name: 'A・ZU・NA' },
    ]);
    expect(cardBelongsToUnit(compound, 'Aqours')).toBe(true);
    expect(cardBelongsToUnit(compound, 'SaintSnow')).toBe(true);
    expect(cardBelongsToUnit(compound, 'Aqours／SaintSnow')).toBe(true);
    expect(cardBelongsToUnit(compound, 'A・ZU・NA')).toBe(true);
    expect(cardBelongsToUnit(compound, 'A・ZU')).toBe(false);
  });

  it('finds a stable shared UNIT identity across aliases and continuous multi-UNIT identities', () => {
    const auroraFlower = { cardCode: 'PL!HS-bp5-018-NEW_RARITY' };
    const dollchestraMember = { unitName: 'DOLLCHESTRA' };

    expect(getSharedCardUnitIdentity(auroraFlower, dollchestraMember)).toEqual({
      key: 'dollchestra',
      name: 'DOLLCHESTRA',
    });
    expect(getSharedCardUnitIdentity(dollchestraMember, auroraFlower)).toEqual({
      key: 'dollchestra',
      name: 'DOLLCHESTRA',
    });
    expect(cardsShareUnitIdentity(auroraFlower, dollchestraMember)).toBe(true);
    expect(
      cardsShareUnitIdentity(
        { unitName: 'スリーズブーケ' },
        { unitName: 'DOLLCHESTRA' }
      )
    ).toBe(false);
    expect(cardsShareUnitIdentity({ groupNames: ["μ's"] }, { groupNames: ["μ's"] })).toBe(false);
  });

  it.each(THREE_NAME_MEMBER_CASES)(
    'filters $cardCode names by aligned group identity source',
    ({ cardCode, name, works, expected }) => {
      const workNamesOnly = {
        cardCode,
        name,
        workNames: [works.join('\n')],
      };
      const groupNamesAndWorkNames = {
        cardCode,
        name,
        groupNames: works,
        workNames: [works.join('\n')],
      };

      for (const [groupName, expectedName] of Object.entries(expected)) {
        expect(getCardNameCandidates(workNamesOnly, { groupName })).toEqual([expectedName]);
        expect(getCardNameCandidates(groupNamesAndWorkNames, { groupName })).toEqual([
          expectedName,
        ]);
      }
    }
  );

  it('keeps group identity union while name mapping refuses unaligned union sources', () => {
    const mixedSources = {
      cardCode: 'LL-bp1-001-R＋',
      name: '上原歩夢&澁谷かのん&日野下花帆',
      groupNames: ['ラブライブ！虹ヶ咲学園スクールアイドル同好会'],
      workNames: ['ラブライブ！スーパースター!!\n蓮ノ空女学院スクールアイドルクラブ'],
    };

    expect(getCardGroupIdentityKeys(mixedSources)).toEqual(['hasunosora', 'liella', 'nijigasaki']);
    expect(getCardNameCandidates(mixedSources, { groupName: '虹ヶ咲' })).toEqual([
      '上原歩夢',
      '澁谷かのん',
      '日野下花帆',
    ]);
  });

  it('matches different names with one contributed name per member', () => {
    expect(
      hasAtLeastDifferentNamedCards(
        [
          llBp1001,
          { name: '日野下花帆' },
          { name: '村野さやか' },
        ],
        3,
        (card) => card
      )
    ).toBe(true);

    expect(
      hasAtLeastDifferentNamedCards(
        [llBp1001, { name: '日野下花帆' }, { name: '日野 下花帆' }],
        3,
        (card) => card
      )
    ).toBe(false);
  });

  it('selects different structured unit names with at least one required group member', () => {
    const kaho = {
      cardCode: 'PL!HS-bp1-001-R',
      name: '日野下花帆',
      groupNames: ['蓮ノ空女学院スクールアイドルクラブ'],
      unitName: 'スリーズブーケ',
    };
    const yoshiko = {
      cardCode: 'PL!S-bp1-001-R',
      name: '津島善子',
      groupNames: ['ラブライブ！サンシャイン!!'],
      unitName: 'Guilty Kiss',
    };

    expect(
      selectDifferentStructuredUnitCardsWithGroup([kaho, yoshiko], (card) => card, {
        groupName: '蓮ノ空',
      }).map((match) => match.item.cardCode)
    ).toEqual(['PL!HS-bp1-001-R', 'PL!S-bp1-001-R']);
  });

  it('does not count cards without structured unitName for different-unit checks', () => {
    const rurino = {
      cardCode: 'PL!HS-bp1-005-P',
      name: '大沢瑠璃乃',
      groupNames: ['蓮ノ空女学院スクールアイドルクラブ'],
      unitName: 'みらくらぱーく!',
    };
    const llBp2001 = {
      cardCode: 'LL-bp2-001-R＋',
      name: '渡辺 曜&鬼塚夏美&大沢瑠璃乃',
      groupNames: [
        'ラブライブ！サンシャイン!!',
        'ラブライブ！スーパースター!!',
        '蓮ノ空女学院スクールアイドルクラブ',
      ],
    };

    expect(
      selectDifferentStructuredUnitCardsWithGroup([rurino, llBp2001], (card) => card, {
        groupName: '蓮ノ空',
      })
    ).toEqual([]);
  });

  it('normalizes Hasunosora unit aliases before comparing structured unit names', () => {
    const jpMiracra = {
      cardCode: 'PL!HS-bp1-005-P',
      groupNames: ['蓮ノ空女学院スクールアイドルクラブ'],
      unitName: 'みらくらぱーく！',
    };
    const enMiracra = {
      cardCode: 'PL!HS-bp1-006-P',
      groupNames: ['蓮ノ空女学院スクールアイドルクラブ'],
      unitName: 'Mira-Cra Park!',
    };

    expect(
      selectDifferentStructuredUnitCardsWithGroup([jpMiracra, enMiracra], (card) => card, {
        groupName: '蓮ノ空',
      })
    ).toEqual([]);
  });
});


describe('PYHN-ad2-001 Deep Blue all-zone Aqours identity', () => {
  it.each(['AD', 'L', 'SEC', 'UNSEEN'])(
    'all three group queries agree for %s without adding schema fields',
    (rare) => {
      const card = { cardCode: `PYHN-ad2-001-${rare}`, name: 'Deep Blue' };
      expect(cardBelongsToGroup(card, 'Aqours')).toBe(true);
      expect(cardBelongsToGroup(card, 'ラブライブ！サンシャイン!!')).toBe(true);
      expect(getCardGroupIdentityKeys(card)).toEqual(['aqours']);
      expect(getKnownCardGroupIdentityName(card)).toBe('Aqours');
      expect(cardBelongsToGroup(card, '虹ヶ咲')).toBe(false);
    }
  );
  it('does not grant the identity from a display name or neighboring base number', () => {
    for (const card of [
      { name: 'Deep Blue' },
      { cardCode: 'PYHN-ad2-002-AD', name: 'Deep Blue' },
    ]) {
      expect(cardBelongsToGroup(card, 'Aqours')).toBe(false);
      expect(getCardGroupIdentityKeys(card)).toEqual([]);
      expect(getKnownCardGroupIdentityName(card)).toBeNull();
    }
  });
});
