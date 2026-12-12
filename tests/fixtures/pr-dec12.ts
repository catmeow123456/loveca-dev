import type { MemberCardData } from '../../src/domain/entities/card';
import { BladeHeartEffect, CardType, HeartColor } from '../../src/shared/types/enums';

// Rule fields from the ten new PR members in cards_export_2026-12-12.json.
const replaceSelf = {
  cost: 4,
  blade: 2,
  cardTextJp:
    '【ライブ開始時】自分のデッキの一番下のカードを控え室に置く。それがライブカードの場合、このメンバーをデッキの一番下に置く。そうしたとき、自分の手札からコスト４以下のメンバーカードを１枚ウェイト状態でステージに登場させてもよい。これにより登場したメンバーが持つ【登場】能力は発動しない。',
  cardTextCn:
    '【LIVE开始时】将自己的卡组底的卡片放置入休息室。那张卡是LIVE卡的场合，将此成员放置入卡组底。如此做时，可以从自己的手牌将１张费用小于等于４的成员卡以待机状态登场。因此登场的成员持有的【登场】能力不会发动。',
} as const;

const returnSelf = {
  cost: 9,
  blade: 3,
  cardTextJp: '【登場】自分のステージにメンバーが３人以上いない場合、このメンバーを手札に戻す。',
  cardTextCn: '【登场】自己的舞台上不存在大于等于３名成员的场合，将此成员放回手牌。',
} as const;

const lookFive = {
  cost: 13,
  blade: 5,
  cardTextJp:
    '【登場】手札を１枚控え室に置いてもよい：自分のデッキの上からカードを５枚見る。その中からメンバーカードを１枚公開して手札に加えてもよい。残りを控え室に置く。',
  cardTextCn:
    '【登场】可以将１张手牌放置入休息室：检视自己的卡组顶的５张卡片。可以将其中的１张成员卡公开并加入手牌。其余的放置入休息室。',
} as const;

const moreHand = {
  cost: 15,
  blade: 4,
  cardTextJp:
    '【ライブ開始時】自分の手札の枚数が相手より多い場合、カードを１枚引き、ライブ終了時まで、[ブレード][ブレード][ブレード]を得る。',
  cardTextCn:
    '【LIVE开始时】自己的手牌的张数比对方多的场合，抽１张卡，LIVE结束时为止，获得[ブレード][ブレード][ブレード]。',
} as const;

const members = {
  'PL!-PR-029-PR': {
    ...moreHand,
    nameCn: '小泉花阳',
    nameJp: '小泉花陽',
    groupNames: ['μ’s'],
    unitName: '「Printemps」',
    unitNameRaw: 'Printemps',
    hearts: [
      { color: HeartColor.PINK, count: 3 },
      { color: HeartColor.YELLOW, count: 3 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.YELLOW }],
  },
  'PL!HS-PR-048-PR': {
    ...lookFive,
    nameCn: '村野沙耶香',
    nameJp: '村野さやか',
    groupNames: ['蓮ノ空'],
    unitName: '「DOLLCHESTRA」',
    unitNameRaw: 'DOLLCHESTRA',
    hearts: [
      { color: HeartColor.GREEN, count: 3 },
      { color: HeartColor.BLUE, count: 1 },
      { color: HeartColor.YELLOW, count: 1 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.GREEN }],
  },
  'PL!HS-PR-049-PR': {
    ...replaceSelf,
    nameCn: '徒町小铃',
    nameJp: '徒町小鈴',
    groupNames: ['蓮ノ空'],
    unitName: '「DOLLCHESTRA」',
    unitNameRaw: 'DOLLCHESTRA',
    hearts: [
      { color: HeartColor.RED, count: 1 },
      { color: HeartColor.PINK, count: 1 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.BLUE }],
  },
  'PL!N-PR-042-PR': {
    ...lookFive,
    nameCn: '中须霞',
    nameJp: '中須かすみ',
    groupNames: ['虹ヶ咲'],
    unitName: '「QU4RTZ」',
    unitNameRaw: 'QU4RTZ',
    hearts: [
      { color: HeartColor.RED, count: 1 },
      { color: HeartColor.BLUE, count: 1 },
      { color: HeartColor.YELLOW, count: 3 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.YELLOW }],
  },
  'PL!N-PR-043-PR': {
    ...moreHand,
    nameCn: '艾玛·维尔德',
    nameJp: 'エマ・ヴェルデ',
    groupNames: ['虹ヶ咲'],
    unitName: '「QU4RTZ」',
    unitNameRaw: 'QU4RTZ',
    hearts: [
      { color: HeartColor.GREEN, count: 3 },
      { color: HeartColor.YELLOW, count: 3 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.GREEN }],
  },
  'PL!N-PR-044-PR': {
    ...returnSelf,
    nameCn: '钟岚珠',
    nameJp: '鐘嵐珠',
    groupNames: ['虹ヶ咲'],
    unitName: '「R3BIRTH」',
    unitNameRaw: 'R3BIRTH',
    hearts: [
      { color: HeartColor.RED, count: 2 },
      { color: HeartColor.BLUE, count: 2 },
      { color: HeartColor.PURPLE, count: 2 },
    ],
  },
  'PL!S-PR-051-PR': {
    ...returnSelf,
    nameCn: '松浦果南',
    nameJp: '松浦果南',
    groupNames: ['Aqours'],
    unitName: '「AZALEA」',
    unitNameRaw: 'AZALEA',
    hearts: [
      { color: HeartColor.RED, count: 2 },
      { color: HeartColor.BLUE, count: 2 },
      { color: HeartColor.PURPLE, count: 2 },
    ],
  },
  'PL!S-PR-052-PR': {
    ...replaceSelf,
    nameCn: '黑泽黛雅',
    nameJp: '黒澤ダイヤ',
    groupNames: ['Aqours'],
    unitName: '「AZALEA」',
    unitNameRaw: 'AZALEA',
    hearts: [
      { color: HeartColor.RED, count: 1 },
      { color: HeartColor.PINK, count: 1 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.GREEN }],
  },
  'PL!SP-PR-038-PR': {
    ...lookFive,
    nameCn: '岚千砂都',
    nameJp: '嵐千砂都',
    groupNames: ['Liella!'],
    unitName: '「5yncri5e!」',
    unitNameRaw: '5yncri5e!',
    hearts: [
      { color: HeartColor.BLUE, count: 1 },
      { color: HeartColor.YELLOW, count: 1 },
      { color: HeartColor.PURPLE, count: 3 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.PURPLE }],
  },
  'PL!SP-PR-039-PR': {
    ...returnSelf,
    nameCn: '薇恩·玛格丽特',
    nameJp: 'ウィーン・マルガレーテ',
    groupNames: ['Liella!'],
    unitName: '「KALEIDOSCORE」',
    unitNameRaw: 'KALEIDOSCORE',
    hearts: [
      { color: HeartColor.RED, count: 2 },
      { color: HeartColor.BLUE, count: 2 },
      { color: HeartColor.PURPLE, count: 2 },
    ],
  },
} as const;

export function getPrCardDefinition(code: string): MemberCardData {
  if (!Object.hasOwn(members, code)) throw new Error(`Unknown PR print: ${code}`);
  const row = members[code as keyof typeof members];
  return {
    ...row,
    cardCode: code,
    cardType: CardType.MEMBER,
    rare: 'PR',
    name: row.nameCn,
    cardText: row.cardTextCn,
  };
}

export const december12PrPrints = Object.keys(members).map(getPrCardDefinition);
