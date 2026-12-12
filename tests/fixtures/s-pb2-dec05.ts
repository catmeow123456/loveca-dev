import { createHeartRequirement, type AnyCardData } from '../../src/domain/entities/card';
import { BladeHeartEffect, CardType, HeartColor } from '../../src/shared/types/enums';

// Rule fields from cards_export_2026-12-05.json, including the previous Ruby print for comparison.
const prints = {
  'PL!S-pb2-005-R': {
    cardType: CardType.MEMBER,
    nameJp: '渡辺曜',
    nameCn: '渡边曜',
    rare: 'R',
    groupNames: ['Aqours'],
    unitName: '「CYaRon！」',
    unitNameRaw: 'CYaRon！',
    cost: 10,
    blade: 5,
    hearts: [
      { color: HeartColor.RED, count: 1 },
      { color: HeartColor.BLUE, count: 1 },
    ],
    cardTextJp:
      '【自動】【ターン１回】自分がエールしたとき、エールにより公開された自分のカードの中に『Aqours』のライブカードがある場合、追加で２枚エールを行う。\n\n【ライブ成功時】エールにより公開された自分のカードが１０枚以上ある場合、カードを１枚引く。',
    cardTextCn:
      '【自动】【１回合１次】自己进行声援时，因声援被公开的自己的卡片中存在『Aqours』的LIVE卡的场合，追加进行２张卡片的声援。\n\n【LIVE成功时】因声援被公开的自己的卡片大于等于１０张的场合，抽１张卡。',
  },
  'PL!S-pb2-009-PP': {
    cardType: CardType.MEMBER,
    nameJp: '黒澤ルビィ',
    nameCn: '黑泽露比',
    rare: 'PP',
    groupNames: ['Aqours'],
    unitName: '「CYaRon！」',
    unitNameRaw: 'CYaRon！',
    cost: 4,
    blade: 1,
    hearts: [
      { color: HeartColor.RED, count: 1 },
      { color: HeartColor.GREEN, count: 1 },
      { color: HeartColor.BLUE, count: 1 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.RED }],
    cardTextJp: '【登場】相手はカードを２枚引く。',
    cardTextCn: '【登场】对方抽２张卡。',
  },
  'PL!S-pb2-018-R': {
    cardType: CardType.MEMBER,
    nameJp: '黒澤ルビィ',
    nameCn: '黑泽露比',
    rare: 'R',
    groupNames: ['Aqours'],
    unitName: '「CYaRon！」',
    unitNameRaw: 'CYaRon！',
    cost: 15,
    blade: 7,
    hearts: [
      { color: HeartColor.RED, count: 3 },
      { color: HeartColor.GREEN, count: 1 },
      { color: HeartColor.BLUE, count: 1 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.RED }],
    cardTextJp:
      '【登場】自分の控え室から『CYaRon！』のライブカードを２枚まで手札に加える。その後、相手は自身の控え室からライブカードを２枚まで手札に加える。',
    cardTextCn:
      '【登场】从自己的休息室将至多２张『CYaRon！』的LIVE卡加入手牌。此后，对方从自身的休息室将至多２张LIVE卡加入手牌。',
  },
  'PL!S-pb2-018-P+': {
    cardType: CardType.MEMBER,
    nameJp: '黒澤ルビィ',
    nameCn: '黑泽露比',
    rare: 'P+',
    groupNames: ['Aqours'],
    unitName: '「CYaRon！」',
    unitNameRaw: 'CYaRon！',
    cost: 15,
    blade: 7,
    hearts: [
      { color: HeartColor.RED, count: 3 },
      { color: HeartColor.GREEN, count: 1 },
      { color: HeartColor.BLUE, count: 1 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.RED }],
    cardTextJp:
      '【登場】自分の控え室から『CYaRon！』のライブカードを２枚まで手札に加える。その後、相手は自身の控え室からライブカードを２枚まで手札に加える。',
    cardTextCn:
      '【登场】从自己的休息室将至多２张『CYaRon！』的LIVE卡加入手牌。此后，对方从自身的休息室将至多２张LIVE卡加入手牌。',
  },
  'PL!S-pb2-020-N': {
    cardType: CardType.MEMBER,
    nameJp: '桜内梨子',
    nameCn: '樱内梨子',
    rare: 'N',
    groupNames: ['Aqours'],
    unitName: '「GuiltyKiss」',
    unitNameRaw: 'Guilty Kiss',
    cost: 2,
    blade: 2,
    hearts: [],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.BLUE }],
    cardTextJp:
      '【登場】自分のデッキの上からカードを４枚控え室に置く。それらがすべて同じユニット名を持つカードの場合、[赤ハート]か[緑ハート]か[青ハート]のうち、１つを選ぶ。ライブ終了時まで、選んだハートを１つ得る。',
    cardTextCn:
      '【登场】将自己的卡组顶的４张卡片放置入休息室。那些卡片全部持有相同UNIT名的场合，从[赤ハート]、[緑ハート]、[青ハート]中，选择１个。LIVE结束时为止，获得１个选择的HEART。',
  },
  'PL!S-pb2-023-N': {
    cardType: CardType.MEMBER,
    nameJp: '渡辺曜',
    nameCn: '渡边曜',
    rare: 'N',
    groupNames: ['Aqours'],
    unitName: '「CYaRon！」',
    unitNameRaw: 'CYaRon！',
    cost: 9,
    blade: 1,
    hearts: [{ color: HeartColor.RED, count: 4 }],
    cardTextJp:
      '【ライブ開始時】自分のライブカード置き場に『CYaRon！』のカードがある場合、ライブ終了時まで、[ブレード][ブレード][ブレード]を得る。',
    cardTextCn:
      '【LIVE开始时】自己的LIVE卡区存在『CYaRon！』的卡片的场合，LIVE结束时为止，获得[ブレード][ブレード][ブレード]。',
  },
  'PL!S-pb2-031-N': {
    cardType: CardType.MEMBER,
    nameJp: '黒澤ダイヤ',
    nameCn: '黑泽黛雅',
    rare: 'N',
    groupNames: ['Aqours'],
    unitName: '「AZALEA」',
    unitNameRaw: 'AZALEA',
    cost: 9,
    blade: 4,
    hearts: [
      { color: HeartColor.GREEN, count: 2 },
      { color: HeartColor.BLUE, count: 1 },
    ],
    cardTextJp:
      '【登場】手札を１枚控え室に置いてもよい：自分のデッキの上からカードを５枚見る。その中から必要ハートに[緑ハート]を含むライブカードを１枚公開して手札に加えてもよい。残りを控え室に置く。',
    cardTextCn:
      '【登场】可以将１张手牌放置入休息室：检视自己的卡组顶的５张卡片。可以将其中的１张必要HEART包含[緑ハート]的LIVE卡公开并加入手牌。其余的放置入休息室。',
  },
  'PL!S-pb2-040-L': {
    cardType: CardType.LIVE,
    nameJp: 'Braveheart Coaster',
    nameCn: 'Braveheart Coaster',
    rare: 'L',
    groupNames: ['Aqours'],
    unitName: '「CYaRon！」',
    unitNameRaw: 'CYaRon！',
    score: 2,
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.RAINBOW }],
    requirements: createHeartRequirement({ RED: 3, RAINBOW: 2 }),
    cardTextJp:
      '【ライブ開始時】自分のステージに『CYaRon！』のメンバーが２人以上いる場合、自分と相手の手札の枚数の合計が１２枚以上あるなら、このカードのスコアを＋１して必要ハートを[赤ハート]増やし、自分と相手のエネルギーの合計が１５枚以上あるなら、このカードのスコアを＋１して必要ハートを[赤ハート]増やす。',
    cardTextCn:
      '【LIVE开始时】自己的舞台上存在大于等于２名『CYaRon！』的成员的场合，如果自己和对方的手牌的张数合计大于等于１２张，此卡的分数＋１且必要HEART增加[赤ハート]，如果自己和对方的能量合计大于等于１５张，此卡的分数＋１且必要HEART增加[赤ハート]。',
  },
  'PL!S-pb2-E14-LLE': {
    cardType: CardType.ENERGY,
    nameJp: 'Aqours',
    nameCn: 'Aqours',
    rare: 'LLE',
    groupNames: ['Aqours'],
  },
} as const;

type PrintCode = keyof typeof prints;

export function getPb2CardDefinition<K extends PrintCode>(
  code: K
): Extract<AnyCardData, { cardType: (typeof prints)[K]['cardType'] }>;
export function getPb2CardDefinition(code: string): AnyCardData;
export function getPb2CardDefinition(code: string): AnyCardData {
  if (!Object.hasOwn(prints, code)) throw new Error(`Missing December 5 print: ${code}`);
  const row = prints[code as PrintCode];
  return {
    ...row,
    cardCode: code,
    name: row.nameCn,
    cardText: 'cardTextCn' in row ? row.cardTextCn : undefined,
  };
}

export const december5Prints = Object.keys(prints).map(getPb2CardDefinition);
