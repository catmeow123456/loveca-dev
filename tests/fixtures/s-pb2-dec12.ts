import { createHeartRequirement, type AnyCardData } from '../../src/domain/entities/card';
import { BladeHeartEffect, CardType, HeartColor } from '../../src/shared/types/enums';

// Rule fields from cards_export_2026-12-12.json. Alternate rarities share all rule fields.
const primary = {
  'PL!S-pb2-003-PP': {
    rare: 'PP',
    cardType: CardType.MEMBER,
    nameJp: '松浦果南',
    nameCn: '松浦果南',
    groupNames: ['Aqours'],
    unitName: '「AZALEA」',
    unitNameRaw: 'AZALEA',
    cost: 13,
    blade: 3,
    cardTextJp:
      '【ライブ開始時】『Aqours』のメンバーの名前を１つ選ぶ。その後、自分のデッキの一番下のカードを控え室に置く。これにより選んだ名前を持つメンバーカードが控え室に置かれた場合、そのカードを手札に加え、ライブ終了時まで、[ブレード][ブレード][ブレード]を得る。',
    cardTextCn:
      '【LIVE开始时】选择１个『Aqours』的成员的名字。此后，将自己的卡组底的卡片放置入休息室。因此将持有选择的名字的成员放置入休息室的场合，将那张卡将入手牌，LIVE结束时为止，获得[ブレード][ブレード][ブレード]。',
    hearts: [
      { color: HeartColor.RED, count: 2 },
      { color: HeartColor.GREEN, count: 2 },
      { color: HeartColor.BLUE, count: 1 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.GREEN }],
  },
  'PL!S-pb2-012-P+': {
    rare: 'P+',
    cardType: CardType.MEMBER,
    nameJp: '松浦果南',
    nameCn: '松浦果南',
    groupNames: ['Aqours'],
    unitName: '「AZALEA」',
    unitNameRaw: 'AZALEA',
    cost: 11,
    blade: 4,
    cardTextJp:
      '【登場】自分の控え室からコスト２以下のメンバーカードを１枚手札に加える。\n\n【ライブ成功時】自分のステージに名前の異なる『AZALEA』のメンバーが３人いる場合、自分のエネルギーデッキから、エネルギーカードを１枚ウェイト状態で置く。',
    cardTextCn:
      '【登场】从自己的休息室将１张费用小于等于２的成员卡加入手牌。\n\n【LIVE成功时】自己的舞台上存在３名名称各不相同的『AZALEA』的成员的场合，从自己的能量卡组，将１张能量卡以待机状态放置入能量区。',
    hearts: [
      { color: HeartColor.RED, count: 1 },
      { color: HeartColor.GREEN, count: 2 },
      { color: HeartColor.BLUE, count: 1 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.RED }],
  },
  'PL!S-pb2-017-P+': {
    rare: 'P+',
    cardType: CardType.MEMBER,
    nameJp: '小原鞠莉',
    nameCn: '小原鞠莉',
    groupNames: ['Aqours'],
    unitName: '「GuiltyKiss」',
    unitNameRaw: 'Guilty Kiss',
    cost: 13,
    blade: 3,
    cardTextJp:
      '【登場】自分のステージにほかの『Guilty Kiss』のメンバーがいる場合、以下から１つを選ぶ。\n・カードを１枚引く。\n・ライブ終了時まで、[青ハート]と、「【自動】相手のパフォーマンスフェイズ終了時、相手は余剰ハートをすべて失う。」を得る。',
    cardTextCn:
      '【登场】自己的舞台上存在其他的『Guilty Kiss』的成员的场合，从以下选择１项。\n・抽１张卡。\n・LIVE结束时为止，获得[青ハート]和，「【自动】对方的表演阶段结束时，对方失去所有剩余HEART。」。',
    hearts: [
      { color: HeartColor.RED, count: 2 },
      { color: HeartColor.GREEN, count: 2 },
      { color: HeartColor.BLUE, count: 2 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.BLUE }],
  },
  'PL!S-pb2-024-N': {
    rare: 'N',
    cardType: CardType.MEMBER,
    nameJp: '津島善子',
    nameCn: '津岛善子',
    groupNames: ['Aqours'],
    unitName: '「GuiltyKiss」',
    unitNameRaw: 'Guilty Kiss',
    cost: 7,
    blade: 1,
    cardTextJp:
      '【登場】手札を１枚控え室に置いてもよい：自分のデッキの上からカードを４枚見る。その中から『Guilty Kiss』のカードを１枚公開して手札に加えてもよい。残りを控え室に置く。',
    cardTextCn:
      '【登场】可以将１张手牌放置入休息室：检视自己的卡组顶的４张卡片。可以将其中的１张『Guilty Kiss』的卡片公开并加入手牌。其余的放置入休息室。',
    hearts: [
      { color: HeartColor.GREEN, count: 1 },
      { color: HeartColor.BLUE, count: 2 },
    ],
  },
  'PL!S-pb2-025-N': {
    rare: 'N',
    cardType: CardType.MEMBER,
    nameJp: '国木田花丸',
    nameCn: '国木田花丸',
    groupNames: ['Aqours'],
    unitName: '「AZALEA」',
    unitNameRaw: 'AZALEA',
    cost: 4,
    blade: 0,
    cardTextJp:
      '【登场】手札を１枚控え室に置いてもよい：自分のデッキの上からカードを５枚見る。その中から『AZALEA』のカードを１枚公開して手札に加えてもよい。残りを控え室に置く。',
    cardTextCn:
      '【登场】可以将１张手牌放置入休息室：检视自己的卡组顶的５张卡片。可以将其中的１张『AZALEA』的卡片公开并加入手牌。其余的放置入休息室。',
    hearts: [{ color: HeartColor.GREEN, count: 2 }],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.GREEN }],
  },
  'PL!S-pb2-027-N': {
    rare: 'N',
    cardType: CardType.MEMBER,
    nameJp: '黒澤ルビィ',
    nameCn: '黑泽露比',
    groupNames: ['Aqours'],
    unitName: '「CYaRon！」',
    unitNameRaw: 'CYaRon！',
    cost: 5,
    blade: 2,
    cardTextJp:
      '【登場】手札を１枚控え室に置いてもよい：自分のデッキの上からカードを３枚見る。その中から『CYaRon！』のカードを１枚公開して手札に加えてもよい。残りを控え室に置く。',
    cardTextCn:
      '【登场】可以将１张手牌放置入休息室：检视自己的卡组顶的３张卡片。可以将其中的１张『CYaRon！』的卡片公开并加入手牌。其余的放置入休息室。',
    hearts: [
      { color: HeartColor.RED, count: 1 },
      { color: HeartColor.BLUE, count: 1 },
    ],
  },
  'PL!S-pb2-028-N': {
    rare: 'N',
    cardType: CardType.MEMBER,
    nameJp: '高海千歌',
    nameCn: '高海千歌',
    groupNames: ['Aqours'],
    unitName: '「CYaRon！」',
    unitNameRaw: 'CYaRon！',
    cost: 2,
    blade: 1,
    cardTextJp:
      '【起動】このメンバーをステージから控え室に置く：自分の控え室からライブカードを1枚手札に加える。',
    cardTextCn: '【起动】将此成员从舞台放置入休息室：从自己的休息室将１张LIVE卡加入手牌。',
    hearts: [{ color: HeartColor.GREEN, count: 1 }],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.GREEN }],
  },
  'PL!S-pb2-029-N': {
    rare: 'N',
    cardType: CardType.MEMBER,
    nameJp: '桜内梨子',
    nameCn: '樱内梨子',
    groupNames: ['Aqours'],
    unitName: '「GuiltyKiss」',
    unitNameRaw: 'Guilty Kiss',
    cost: 2,
    blade: 1,
    cardTextJp:
      '【起動】このメンバーをステージから控え室に置く：自分の控え室からメンバーカードを１枚手札に加える。',
    cardTextCn: '【起动】将此成员从舞台放置入休息室：从自己的休息室将１张成员卡加入手牌。',
    hearts: [{ color: HeartColor.BLUE, count: 1 }],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.BLUE }],
  },
  'PL!S-pb2-033-N': {
    rare: 'N',
    cardType: CardType.MEMBER,
    nameJp: '津島善子',
    nameCn: '津岛善子',
    groupNames: ['Aqours'],
    unitName: '「GuiltyKiss」',
    unitNameRaw: 'Guilty Kiss',
    cost: 15,
    blade: 6,
    cardTextJp:
      '【自動】【ターン１回】自分がエールしたとき、エールにより公開された自分のカードの中にライブカードがある場合、ライブ終了時まで、[青ハート][青ハート]を得る。',
    cardTextCn:
      '【自动】【１回合１次】自己进行声援时，因声援被公开的自己的卡片中存在LIVE卡的场合，LIVE结束时为止，获得[青ハート][青ハート]。',
    hearts: [
      { color: HeartColor.RED, count: 2 },
      { color: HeartColor.GREEN, count: 2 },
      { color: HeartColor.BLUE, count: 1 },
    ],
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.BLUE }],
  },
  'PL!S-pb2-037-L': {
    rare: 'L',
    cardType: CardType.LIVE,
    nameJp: 'Wake up, Challenger!!',
    nameCn: 'Wake up, Challenger!!',
    groupNames: ['Aqours'],
    score: 2,
    cardTextJp:
      '【ライブ開始時】自分のステージにいるコスト４以下のメンバーをすべてアクティブにする。',
    cardTextCn: '【LIVE开始时】将存在于自己的舞台的费用小于等于４的所有成员变为活跃状态。',
    requirements: createHeartRequirement({ GREEN: 1, BLUE: 1, RAINBOW: 4 }),
    bladeHearts: [{ effect: BladeHeartEffect.HEART, heartColor: HeartColor.RAINBOW }],
  },
} as const;
const prints = {
  ...primary,
  'PL!S-pb2-003-R': { ...primary['PL!S-pb2-003-PP'], rare: 'R' },
  'PL!S-pb2-012-R': { ...primary['PL!S-pb2-012-P+'], rare: 'R' },
  'PL!S-pb2-017-R': { ...primary['PL!S-pb2-017-P+'], rare: 'R' },
} as const;
type PrintCode = keyof typeof prints;

export function getPb2CardDefinition<K extends PrintCode>(
  code: K
): Extract<AnyCardData, { cardType: (typeof prints)[K]['cardType'] }>;
export function getPb2CardDefinition(code: string): AnyCardData;
export function getPb2CardDefinition(code: string): AnyCardData {
  if (!Object.hasOwn(prints, code)) throw new Error(`Missing December 12 print: ${code}`);
  const row = prints[code as PrintCode];
  return {
    ...row,
    cardCode: code,
    name: row.nameCn,
    cardText: row.cardTextCn,
  };
}

export const december12Prints = Object.keys(prints).map(getPb2CardDefinition);
