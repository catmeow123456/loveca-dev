import { getBaseCardCode } from './card-code.js';

export interface CardIdentityLike {
  readonly cardCode?: string;
  readonly name?: string;
  readonly workNames?: readonly string[];
  readonly groupNames?: readonly string[];
  readonly unitName?: string;
}

export type GroupIdentityName =
  | "μ's"
  | '蓮ノ空'
  | 'Liella!'
  | '虹ヶ咲'
  | 'Aqours'
  | 'SunnyPassion'
  | 'A-RISE'
  | 'SaintSnow'
  | 'いきづらい部！';

export type GroupIdentityKey =
  | 'muse'
  | 'hasunosora'
  | 'liella'
  | 'nijigasaki'
  | 'aqours'
  | 'sunny-passion'
  | 'a-rise'
  | 'saint-snow'
  | 'ikizurai';

export interface DifferentNamedCardMatch<T> {
  readonly item: T;
  readonly name: string;
  readonly normalizedName: string;
}

export interface DifferentStructuredUnitCardMatch<T> {
  readonly item: T;
  readonly unitName: string;
  readonly normalizedUnitName: string;
}

export interface CardUnitIdentity {
  readonly key: string;
  readonly name: string;
}

export interface RequiredCardNameAssignment<T> {
  readonly item: T;
  readonly requiredName: string;
}

const CARD_NAME_ALIAS_GROUPS: readonly (readonly string[])[] = [
  ['高坂穂乃果', '高坂穗乃果'],
  ['絢瀬絵里', '绚濑绘里'],
  ['南ことり', '南琴梨', '南琴梨（南小鸟）', '南小鸟'],
  ['園田海未', '园田海未'],
  ['星空凛'],
  ['西木野真姫', '西木野真姬'],
  ['東條希', '东条希'],
  ['小泉花陽', '小泉花阳'],
  ['矢澤にこ', '矢泽日香', '矢泽日香（妮可）', '矢泽日香（矢泽妮可）', '矢泽妮可', '妮可'],
  ['高海千歌'],
  ['桜内梨子', '樱内梨子'],
  ['松浦果南'],
  ['黒澤ダイヤ', '黑泽黛雅'],
  ['渡辺曜', '渡边曜'],
  ['津島善子', '津岛善子'],
  ['国木田花丸'],
  ['小原鞠莉'],
  ['黒澤ルビィ', '黑泽露比'],
  ['上原歩夢', '上原步梦'],
  ['中須かすみ', '中须霞'],
  ['桜坂しずく', '樱坂雫'],
  ['朝香果林'],
  ['宮下愛', '宫下爱'],
  ['近江彼方'],
  ['優木せつ菜', '优木雪菜'],
  ['エマ・ヴェルデ', '艾玛·维尔德'],
  ['天王寺璃奈'],
  ['三船栞子'],
  ['ミア・テイラー', '米娅·泰勒'],
  ['鐘嵐珠', '钟岚珠'],
  ['澁谷かのん', '渋谷かのん', '涩谷香音', '涉谷香音'],
  ['唐可可'],
  ['嵐千砂都', '岚千砂都'],
  ['平安名すみれ', '平安名堇'],
  ['葉月恋', '叶月恋'],
  ['桜小路きな子', '樱小路希奈子'],
  ['米女メイ', '米女芽衣'],
  ['若菜四季'],
  ['鬼塚夏美', '鬼冢夏美'],
  ['ウィーン・マルガレーテ', '薇恩・玛格丽特'],
  ['鬼塚冬毬', '鬼冢冬毬'],
  ['日野下花帆'],
  ['村野さやか', '村野沙耶香'],
  ['乙宗梢'],
  ['夕霧綴理', '夕雾缀理'],
  ['大沢瑠璃乃', '大泽瑠璃乃', '大泽琉璃乃'],
  ['藤島慈', '藤岛慈'],
  ['百生吟子'],
  ['徒町小鈴', '徒町小铃'],
  ['安養寺姫芽', '安养寺姬芽'],
  [
    'セラス柳田リリエンフェルト',
    'セラス 柳田 リリエンフェルト',
    '赛拉丝柳田利林费尔德',
    '赛拉丝·柳田·利林费尔德',
  ],
  ['錦上マイカ', '锦上舞香'],
  ['桂城泉'],
  ['綺羅ツバサ', '绮罗翼'],
  ['優木あんじゅ', '优木杏树'],
  ['統堂英玲奈', '统堂英玲奈'],
  ['鹿角聖良', '鹿角圣良'],
  ['鹿角理亞', '鹿角理亚'],
  ['柊摩央'],
  ['聖澤悠奈', '圣泽悠奈'],
];

const MEMBER_NAME_KEYS = new Map(
  CARD_NAME_ALIAS_GROUPS.flatMap((aliases) =>
    aliases.map((alias) => [normalizeCardName(alias), normalizeCardName(aliases[0])] as const)
  )
);

const GROUP_IDENTITY_GROUPS: readonly {
  readonly canonicalName: GroupIdentityName;
  readonly key: GroupIdentityKey;
  readonly aliases: readonly string[];
}[] = [
  { canonicalName: "μ's", key: 'muse', aliases: ["μ's", 'μ', 'muse', 'ラブライブ！'] },
  {
    canonicalName: '蓮ノ空',
    key: 'hasunosora',
    aliases: ['蓮ノ空', '莲之空', 'Hasunosora'],
  },
  {
    canonicalName: 'Liella!',
    key: 'liella',
    aliases: [
      'Liella!',
      'Liella',
      'リエラ',
      'スーパースター',
      'superstar',
      'ラブライブ！スーパースター!!',
    ],
  },
  {
    canonicalName: 'SunnyPassion',
    key: 'sunny-passion',
    aliases: ['SunnyPassion', 'Sunny Passion', 'サニーパッション'],
  },
  {
    canonicalName: '虹ヶ咲',
    key: 'nijigasaki',
    aliases: [
      '虹咲',
      '虹ヶ咲',
      'Nijigasaki',
      'ラブライブ！虹ヶ咲学園スクールアイドル同好会',
    ],
  },
  {
    canonicalName: 'Aqours',
    key: 'aqours',
    aliases: ['Aqours', 'ラブライブ！サンシャイン!!'],
  },
  {
    canonicalName: 'A-RISE',
    key: 'a-rise',
    aliases: ['A-RISE', 'ARISE', 'A RISE'],
  },
  {
    canonicalName: 'SaintSnow',
    key: 'saint-snow',
    aliases: ['SaintSnow', 'Saint Snow'],
  },
  {
    canonicalName: 'いきづらい部！',
    key: 'ikizurai',
    aliases: [
      'いきづらい部！',
      'いきづらい部!',
      'いきづらい部',
      'イキヅライブ！LOVELIVE!BLUEBIRD',
      'イキヅライブ!LOVELIVE!BLUEBIRD',
      'イキヅライブ',
      'LOVELIVE!BLUEBIRD',
      'IKZL',
      'Ikizurai',
    ],
  },
];

export const KNOWN_GROUP_IDENTITY_NAMES: readonly GroupIdentityName[] = Object.freeze(
  GROUP_IDENTITY_GROUPS.map((group) => group.canonicalName)
);

const HASUNOSORA_TRIPLE_UNIT_BASE_CARD_CODES = new Set([
  'PL!HS-bp2-020',
  'PL!HS-bp5-018',
  'PL!HS-sd1-020',
]);

const HASUNOSORA_UNIT_IDENTITIES: readonly {
  readonly key: string;
  readonly name: string;
  readonly aliases: readonly string[];
}[] = [
  {
    key: 'cerise-bouquet',
    name: 'Cerise Bouquet',
    aliases: ['cerise-bouquet', 'Cerise Bouquet', 'スリーズブーケ'],
  },
  {
    key: 'dollchestra',
    name: 'DOLLCHESTRA',
    aliases: ['dollchestra', 'DOLLCHESTRA'],
  },
  {
    key: 'mira-cra-park',
    name: 'Mira-Cra Park!',
    aliases: ['mira-cra-park', 'Mira-Cra Park!', 'みらくらぱーく！', 'みらくらぱーく!'],
  },
];

export function cardBelongsToUnit(card: CardIdentityLike, unitName: string): boolean {
  const cardUnitKeys = new Set(getCardUnitIdentities(card).map((identity) => identity.key));
  return getUnitIdentitiesFromStructuredText(unitName).some((identity) =>
    cardUnitKeys.has(identity.key)
  );
}

export function getCardUnitIdentities(card: CardIdentityLike): readonly CardUnitIdentity[] {
  const identities: CardUnitIdentity[] = [...getUnitIdentitiesFromStructuredText(card.unitName)];

  if (card.cardCode && HASUNOSORA_TRIPLE_UNIT_BASE_CARD_CODES.has(getBaseCardCode(card.cardCode))) {
    identities.push(
      ...HASUNOSORA_UNIT_IDENTITIES.map(({ key, name }) => ({
        key,
        name,
      }))
    );
  }

  return [
    ...new Map(
      identities
        .filter((identity) => identity.key.length > 0)
        .map((identity) => [identity.key, identity])
    ).values(),
  ];
}

export function getSharedCardUnitIdentity(
  firstCard: CardIdentityLike,
  ...otherCards: readonly CardIdentityLike[]
): CardUnitIdentity | null {
  const otherUnitKeys = otherCards.map(
    (card) => new Set(getCardUnitIdentities(card).map((identity) => identity.key))
  );
  return (
    getCardUnitIdentities(firstCard).find((identity) =>
      otherUnitKeys.every((keys) => keys.has(identity.key))
    ) ?? null
  );
}

export function cardsShareUnitIdentity(
  firstCard: CardIdentityLike,
  secondCard: CardIdentityLike
): boolean {
  return getSharedCardUnitIdentity(firstCard, secondCard) !== null;
}

export function cardBelongsToGroup(card: CardIdentityLike, groupName: string): boolean {
  if (cardHasHasunosoraTripleUnitIdentity(card, groupName)) {
    return true;
  }

  const groupIdentity = getGroupIdentity(groupName);
  if (!groupIdentity) {
    return false;
  }

  return cardMatchesGroupIdentity(card, groupIdentity);
}

export function getKnownCardGroupIdentityName(card: CardIdentityLike): GroupIdentityName | null {
  return (
    GROUP_IDENTITY_GROUPS.find((group) => cardMatchesGroupIdentity(card, group))?.canonicalName ??
    null
  );
}

export function getCardGroupIdentityKeys(card: CardIdentityLike): readonly GroupIdentityKey[] {
  return [
    ...new Set(getStructuredGroupIdentityNames(card).map((name) => getGroupIdentityKey(name))),
  ].sort();
}

export function getGroupIdentityKey(groupName: GroupIdentityName): GroupIdentityKey {
  const group = GROUP_IDENTITY_GROUPS.find((candidate) => candidate.canonicalName === groupName);
  if (!group) {
    throw new Error(`Unknown group identity: ${groupName}`);
  }
  return group.key;
}

export function getCardNameCandidates(
  card: CardIdentityLike,
  options: { readonly groupName?: string } = {}
): readonly string[] {
  const nameCandidates = splitCardNameCandidates(card.name);
  if (!options.groupName) {
    return nameCandidates;
  }

  const groupIdentity = getGroupIdentity(options.groupName);
  if (!groupIdentity || !cardMatchesGroupIdentity(card, groupIdentity)) {
    return [];
  }

  const groupNames = getGroupIdentityNamesForNameMapping(card, nameCandidates.length);
  if (nameCandidates.length > 1 && groupNames.length === nameCandidates.length) {
    return nameCandidates.filter((_, index) => groupNames[index] === groupIdentity.canonicalName);
  }

  return nameCandidates;
}

export function getNormalizedCardNameCandidates(
  card: CardIdentityLike,
  options: { readonly groupName?: string } = {}
): readonly string[] {
  return [...new Set(getCardNameCandidates(card, options).map(normalizeCardName).filter(Boolean))];
}

export function normalizeCardName(value: string | undefined): string {
  return value?.replace(/[\s・·]/g, '') ?? '';
}

/** A member identity key; strict card titles and displayed names keep their original semantics. */
export function normalizeMemberName(value: string | undefined): string {
  const name = normalizeCardName(value);
  return MEMBER_NAME_KEYS.get(name) ?? name;
}

export function getCanonicalMemberNameCandidates(
  card: CardIdentityLike,
  options: { readonly groupName?: string } = {}
): readonly string[] {
  return [...new Set(getCardNameCandidates(card, options).map(normalizeMemberName).filter(Boolean))];
}

export function cardNameAliasMatches(card: CardIdentityLike, name: string): boolean {
  const normalizedAliases = getNormalizedCardNameAliases(name);
  return getNormalizedCardNameCandidates(card).some((candidate) =>
    normalizedAliases.includes(candidate)
  );
}

export function cardNameMatchesAnyAlias(
  card: CardIdentityLike,
  names: readonly string[]
): boolean {
  return names.some((name) => cardNameAliasMatches(card, name));
}

/**
 * Assigns distinct card instances to distinct required member-name slots.
 *
 * Multi-name cards contribute at most one identity. The backtracking search is
 * intentionally maximum matching rather than candidate-order greedy matching.
 */
export function assignCardsToRequiredNames<T>(
  items: readonly T[],
  requiredNames: readonly string[],
  getCard: (item: T) => CardIdentityLike | null | undefined
): readonly RequiredCardNameAssignment<T>[] {
  if (items.length < requiredNames.length) {
    return [];
  }

  const assignments: RequiredCardNameAssignment<T>[] = [];
  const usedItemIndexes = new Set<number>();

  const search = (requiredNameIndex: number): boolean => {
    if (requiredNameIndex >= requiredNames.length) {
      return true;
    }

    const requiredName = requiredNames[requiredNameIndex];
    for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
      if (usedItemIndexes.has(itemIndex)) {
        continue;
      }
      const item = items[itemIndex];
      const card = getCard(item);
      if (!card || !cardNameAliasMatches(card, requiredName)) {
        continue;
      }

      usedItemIndexes.add(itemIndex);
      assignments.push({ item, requiredName });
      if (search(requiredNameIndex + 1)) {
        return true;
      }
      assignments.pop();
      usedItemIndexes.delete(itemIndex);
    }
    return false;
  };

  return search(0) ? assignments : [];
}

function getNormalizedCardNameAliases(name: string): readonly string[] {
  const normalizedName = normalizeCardName(name);
  const aliasGroup = CARD_NAME_ALIAS_GROUPS.find((aliases) =>
    aliases.some((alias) => normalizeCardName(alias) === normalizedName)
  );
  return (aliasGroup ?? [name]).map((alias) => normalizeCardName(alias));
}

export function selectDifferentNamedCards<T>(
  items: readonly T[],
  getCard: (item: T) => CardIdentityLike | null | undefined,
  options: {
    readonly nameComparison?: 'CARD_NAME' | 'MEMBER_IDENTITY';
    readonly groupName?: string;
    readonly minCount?: number;
    readonly maxCount?: number;
    readonly excludedNormalizedNames?: readonly string[];
    readonly getSecondaryKey?: (item: T) => string | number | null | undefined;
  } = {}
): readonly DifferentNamedCardMatch<T>[] {
  const normalizeName =
    options.nameComparison === 'MEMBER_IDENTITY' ? normalizeMemberName : normalizeCardName;
  const candidates = items.flatMap((item) => {
    const card = getCard(item);
    if (!card) {
      return [];
    }
    const names = getCardNameCandidates(card, { groupName: options.groupName });
    if (names.length === 0) {
      return [];
    }
    const secondaryKey = options.getSecondaryKey?.(item);
    return [
      {
        item,
        names,
        secondaryKey:
          secondaryKey === null || secondaryKey === undefined ? null : String(secondaryKey),
      },
    ];
  });
  const maxCount = Math.min(options.maxCount ?? candidates.length, candidates.length);
  const minCount = Math.min(options.minCount ?? maxCount, maxCount);
  const selected = findDifferentNameAssignment(
    candidates,
    maxCount,
    new Set((options.excludedNormalizedNames ?? []).map(normalizeName)),
    new Set(),
    normalizeName
  );
  return selected.length >= minCount ? selected : [];
}

export function hasAtLeastDifferentNamedCards<T>(
  items: readonly T[],
  minCount: number,
  getCard: (item: T) => CardIdentityLike | null | undefined,
  options: {
    readonly nameComparison?: 'CARD_NAME' | 'MEMBER_IDENTITY';
    readonly groupName?: string;
    readonly excludedNormalizedNames?: readonly string[];
    readonly getSecondaryKey?: (item: T) => string | number | null | undefined;
  } = {}
): boolean {
  return (
    selectDifferentNamedCards(items, getCard, {
      ...options,
      minCount,
      maxCount: minCount,
    }).length >= minCount
  );
}

export function selectDifferentStructuredUnitCardsWithGroup<T>(
  items: readonly T[],
  getCard: (item: T) => CardIdentityLike | null | undefined,
  options: {
    readonly groupName: string;
    readonly minCount?: number;
  }
): readonly DifferentStructuredUnitCardMatch<T>[] {
  const candidates = items.flatMap((item) => {
    const card = getCard(item);
    const unitName = card?.unitName?.trim();
    const normalizedUnitName = normalizeStructuredUnitName(unitName);
    if (!card || !unitName || !normalizedUnitName) {
      return [];
    }
    return [
      {
        item,
        unitName,
        normalizedUnitName,
        belongsToGroup: cardBelongsToGroup(card, options.groupName),
      },
    ];
  });
  const minCount = options.minCount ?? 2;
  const selected = findDifferentStructuredUnitAssignment(
    candidates,
    minCount,
    new Set()
  );
  return selected.length >= minCount && selected.some((match) => match.belongsToGroup)
    ? selected.map(({ belongsToGroup: _belongsToGroup, ...match }) => match)
    : [];
}

export function cardHasHasunosoraTripleUnitIdentity(
  card: CardIdentityLike,
  unitName: string
): boolean {
  if (
    !card.cardCode ||
    !HASUNOSORA_TRIPLE_UNIT_BASE_CARD_CODES.has(getBaseCardCode(card.cardCode))
  ) {
    return false;
  }

  const normalizedUnitName = normalizeGroupIdentityText(unitName);
  return HASUNOSORA_UNIT_IDENTITIES.some((identity) =>
    identity.aliases.some((alias) => normalizeGroupIdentityText(alias) === normalizedUnitName)
  );
}

function getGroupIdentity(groupName: string):
  | {
      readonly canonicalName: GroupIdentityName;
      readonly key: GroupIdentityKey;
      readonly aliases: readonly string[];
    }
  | undefined {
  const normalizedGroupName = normalizeGroupIdentityText(groupName);
  return GROUP_IDENTITY_GROUPS.find((group) =>
    group.aliases.some((alias) => normalizeGroupIdentityText(alias) === normalizedGroupName)
  );
}

function cardMatchesGroupIdentity(
  card: CardIdentityLike,
  groupIdentity: {
    readonly canonicalName: GroupIdentityName;
    readonly key: GroupIdentityKey;
    readonly aliases: readonly string[];
  }
): boolean {
  const structuredGroupNames = getStructuredGroupIdentityNames(card);
  if (structuredGroupNames.length > 0) {
    return structuredGroupNames.includes(groupIdentity.canonicalName);
  }

  const normalizedAliases = groupIdentity.aliases.map((alias) => normalizeGroupIdentityText(alias));
  return getStructuredIdentityTextCandidates(card).some((value) =>
    matchesAnyNormalizedAlias(value, normalizedAliases)
  );
}

function getStructuredGroupIdentityNames(card: CardIdentityLike): readonly GroupIdentityName[] {
  return [...new Set(getStructuredGroupIdentityNamesInOrder(card))];
}

function getStructuredGroupIdentityNamesInOrder(
  card: CardIdentityLike
): readonly GroupIdentityName[] {
  // Deep Blue's printed continuous identity applies in every zone and to every rarity.
  const grantedNames: readonly GroupIdentityName[] =
    card.cardCode && getBaseCardCode(card.cardCode) === 'PYHN-ad2-001' ? ['Aqours'] : [];
  return [
    ...new Set([
      ...getIdentityNamesFromTexts(getStructuredIdentityTextCandidates(card)),
      ...grantedNames,
    ]),
  ];
}

function getGroupIdentityNamesForNameMapping(
  card: CardIdentityLike,
  expectedNameCount: number
): readonly GroupIdentityName[] {
  const fromGroupNames = getIdentityNamesFromTexts(card.groupNames ?? []);
  if (fromGroupNames.length === expectedNameCount) {
    return fromGroupNames;
  }

  const fromWorkNames = getIdentityNamesFromTexts(card.workNames ?? []);
  if (fromWorkNames.length === expectedNameCount) {
    return fromWorkNames;
  }

  return [];
}

function getIdentityNamesFromTexts(texts: readonly (string | undefined)[]): readonly GroupIdentityName[] {
  return texts.flatMap((text) =>
    (text ?? '').split(/\n/g).flatMap((value) => {
      const normalizedAliasesByGroup = GROUP_IDENTITY_GROUPS.map((group) => ({
        group,
        normalizedAliases: group.aliases.map((alias) => normalizeGroupIdentityText(alias)),
      }));
      return normalizedAliasesByGroup
        .filter(({ normalizedAliases }) => matchesAnyNormalizedAlias(value, normalizedAliases))
        .map(({ group }) => group.canonicalName);
    })
  );
}

function getStructuredIdentityTextCandidates(
  card: CardIdentityLike
): readonly (string | undefined)[] {
  return [...(card.groupNames ?? []), ...(card.workNames ?? [])].flatMap((value) =>
    value.split(/\n/g)
  );
}

function matchesAnyNormalizedAlias(
  value: string | undefined,
  normalizedAliases: readonly string[]
): boolean {
  const normalizedValue = normalizeGroupIdentityText(value);
  return normalizedAliases.some(
    (alias) =>
      normalizedValue === alias || (alias !== 'ラブライブ!' && normalizedValue.includes(alias))
  );
}

function normalizeGroupIdentityText(value: string | undefined): string {
  return (
    value
      ?.replace(/[『』「」'’]/g, '')
      .replace(/！/g, '!')
      .toLowerCase() ?? ''
  );
}

function normalizeStructuredUnitName(value: string | undefined): string {
  const normalizedValue = normalizeGroupIdentityText(value);
  // 官方印刷为 lily white，当前结构化导出为「lilywhite」；两者是同一小队。
  if (normalizedValue === 'lily white') return 'lilywhite';
  if (normalizedValue === 'guilty kiss') return 'guiltykiss';
  const hasunosoraIdentity = HASUNOSORA_UNIT_IDENTITIES.find((identity) =>
    identity.aliases.some((alias) => normalizeGroupIdentityText(alias) === normalizedValue)
  );
  return hasunosoraIdentity?.key ?? normalizedValue;
}

function createCardUnitIdentity(unitName: string): CardUnitIdentity {
  const normalizedUnitName = normalizeStructuredUnitName(unitName);
  const knownIdentity = HASUNOSORA_UNIT_IDENTITIES.find(
    (identity) => identity.key === normalizedUnitName
  );
  return knownIdentity
    ? { key: knownIdentity.key, name: knownIdentity.name }
    : { key: normalizedUnitName, name: unitName.trim() };
}

function getUnitIdentitiesFromStructuredText(
  unitNames: string | undefined
): readonly CardUnitIdentity[] {
  return (unitNames ?? '')
    .split(/[\/／\r\n]+/g)
    .map((unitName) => unitName.trim())
    .filter(Boolean)
    .map(createCardUnitIdentity);
}

function splitCardNameCandidates(value: string | undefined): readonly string[] {
  if (!value) {
    return [];
  }
  return [...new Set(value.split(/[&＆]/g).map((name) => name.trim()).filter(Boolean))];
}

function findDifferentNameAssignment<T>(
  candidates: readonly {
    readonly item: T;
    readonly names: readonly string[];
    readonly secondaryKey: string | null;
  }[],
  maxCount: number,
  usedNames: ReadonlySet<string>,
  usedSecondaryKeys: ReadonlySet<string>,
  normalizeName: (name: string) => string
): readonly DifferentNamedCardMatch<T>[] {
  const normalizedCandidates = candidates.map((candidate) => ({
    ...candidate,
    names: candidate.names.map((name) => ({ name, normalizedName: normalizeName(name) })),
  }));
  const excludedNames = new Set(usedNames);
  const excludedSecondaryKeys = new Set(usedSecondaryKeys);

  // Each card (or shared secondary key, such as cost) can supply at most one name.
  // Augmenting paths can reassign a DUO to its other name without enumerating subsets.
  const maximumMatchingCount = (startIndex: number, limit: number): number => {
    if (limit <= 0) return 0;

    const namesByGroup: Set<string>[] = [];
    const secondaryGroupIndexes = new Map<string, number>();
    for (let index = startIndex; index < normalizedCandidates.length; index += 1) {
      const candidate = normalizedCandidates[index]!;
      if (candidate.secondaryKey !== null && excludedSecondaryKeys.has(candidate.secondaryKey)) {
        continue;
      }
      let groupIndex =
        candidate.secondaryKey === null
          ? undefined
          : secondaryGroupIndexes.get(candidate.secondaryKey);
      if (groupIndex === undefined) {
        groupIndex = namesByGroup.length;
        namesByGroup.push(new Set());
        if (candidate.secondaryKey !== null) {
          secondaryGroupIndexes.set(candidate.secondaryKey, groupIndex);
        }
      }
      for (const { normalizedName } of candidate.names) {
        if (normalizedName && !excludedNames.has(normalizedName)) {
          namesByGroup[groupIndex]!.add(normalizedName);
        }
      }
    }

    const ownerByName = new Map<string, number>();
    const augment = (groupIndex: number, visitedNames: Set<string>): boolean => {
      for (const name of namesByGroup[groupIndex]!) {
        if (visitedNames.has(name)) continue;
        visitedNames.add(name);
        const owner = ownerByName.get(name);
        if (owner === undefined || augment(owner, visitedNames)) {
          ownerByName.set(name, groupIndex);
          return true;
        }
      }
      return false;
    };

    for (let groupIndex = 0; groupIndex < namesByGroup.length; groupIndex += 1) {
      if (augment(groupIndex, new Set()) && ownerByName.size >= limit) {
        return limit;
      }
    }
    return ownerByName.size;
  };

  const targetCount = maximumMatchingCount(0, maxCount);
  const selected: DifferentNamedCardMatch<T>[] = [];
  // Keep the previous candidate/name preference for stable selections and replay records.
  // Accept a choice only if the remaining graph can still complete a maximum assignment.
  for (
    let index = 0;
    index < normalizedCandidates.length && selected.length < targetCount;
    index += 1
  ) {
    const candidate = normalizedCandidates[index]!;
    if (candidate.secondaryKey !== null && excludedSecondaryKeys.has(candidate.secondaryKey)) {
      continue;
    }
    for (const { name, normalizedName } of candidate.names) {
      if (!normalizedName || excludedNames.has(normalizedName)) continue;
      excludedNames.add(normalizedName);
      if (candidate.secondaryKey !== null) excludedSecondaryKeys.add(candidate.secondaryKey);
      const remainingCount = targetCount - selected.length - 1;
      if (maximumMatchingCount(index + 1, remainingCount) === remainingCount) {
        selected.push({ item: candidate.item, name, normalizedName });
        break;
      }
      excludedNames.delete(normalizedName);
      if (candidate.secondaryKey !== null) excludedSecondaryKeys.delete(candidate.secondaryKey);
    }
  }
  return selected;
}

function findDifferentStructuredUnitAssignment<T>(
  candidates: readonly {
    readonly item: T;
    readonly unitName: string;
    readonly normalizedUnitName: string;
    readonly belongsToGroup: boolean;
  }[],
  minCount: number,
  usedUnitNames: ReadonlySet<string>
): readonly (DifferentStructuredUnitCardMatch<T> & { readonly belongsToGroup: boolean })[] {
  if (minCount === 0) {
    return [];
  }

  let best: readonly (DifferentStructuredUnitCardMatch<T> & {
    readonly belongsToGroup: boolean;
  })[] = [];
  for (const [index, candidate] of candidates.entries()) {
    if (usedUnitNames.has(candidate.normalizedUnitName)) {
      continue;
    }
    const nextUsedUnitNames = new Set(usedUnitNames);
    nextUsedUnitNames.add(candidate.normalizedUnitName);
    const rest = findDifferentStructuredUnitAssignment(
      candidates.slice(index + 1),
      minCount - 1,
      nextUsedUnitNames
    );
    const selected = [candidate, ...rest];
    if (selected.length >= minCount && selected.some((match) => match.belongsToGroup)) {
      return selected;
    }
    if (
      selected.length > best.length ||
      (selected.length === best.length &&
        selected.some((match) => match.belongsToGroup) &&
        !best.some((match) => match.belongsToGroup))
    ) {
      best = selected;
    }
  }

  return best;
}
