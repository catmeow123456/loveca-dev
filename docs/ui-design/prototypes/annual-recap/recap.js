// This prototype uses invented opening dates and main-deck observations, all in Beijing time.
const coverBlossom = 'assets/album-blossom.svg';
const cardBackArt = '../../../../assets/back.jpg';
document.documentElement.style.setProperty('--cover-blossom', `url("${coverBlossom}")`);
const art = {
  kaho: 'assets/kaho.webp',
  kanon: '../player-home/assets/kanon-card.webp',
  ayumu: 'assets/ayumu.webp',
  honoka: '../player-home/assets/honoka-card.webp',
};
const defaultFan = [art.ayumu, art.kanon, art.honoka];
const seasonTones = { S1: 'amber', S2: 'violet', S3: 'jade' };
const builds = {
  flower: { label: '莲之空 · 花帆', groups: ['莲之空'], image: art.kaho },
  liella: { label: 'Liella! · 香音', groups: ['Liella!'], image: art.kanon },
  duet: {
    label: 'Liella! · 可香',
    groups: ['Liella!'],
    image: art.kanon,
  },
  shiki: {
    label: 'Liella! · 四季',
    groups: ['Liella!'],
    image: 'assets/PL!SP-sd1-019-SD.webp',
  },
  mix: {
    label: '莲之空 × 虹咲',
    groups: ['莲之空', '虹咲'],
    image: art.ayumu,
  },
  muse: { label: 'μ’s · 穗乃果', groups: ['μ’s'], image: art.honoka },
  niji: { label: '虹咲 · 步梦', groups: ['虹咲'], image: art.ayumu },
};
for (const [build, id, name] of [
  ['flower', 'flower', '莲之空 · 花帆轴'],
  ['liella', 'liella', 'Liella! · 香音轴'],
  ['duet', 'liella', 'Liella! · 香音轴'],
  ['niji', 'niji', '虹咲 · 步梦轴'],
  ['muse', 'muse', 'μ’s · 穗乃果轴'],
]) {
  builds[build].classification = { status: 'CLASSIFIED', id, name };
}
builds.mix.classification = { status: 'AMBIGUOUS' };
builds.shiki.classification = { status: 'UNKNOWN' };
// Public starter prints for the invented opening snapshots. Each row is a base code, title,
// cost/score, copy count and LIVE flag. Atlas tiles follow this same print order.
const samplePrints = {
  flower: [
    ['PL!HS-sd1-001', '日野下花帆', 9, 2, false],
    ['PL!HS-sd1-002', '村野沙耶香', 11, 2, false],
    ['PL!HS-sd1-003', '大泽瑠璃乃', 7, 2, false],
    ['PL!HS-sd1-004', '百生吟子', 11, 4, false],
    ['PL!HS-sd1-005', '徒町小铃', 13, 4, false],
    ['PL!HS-sd1-006', '安养寺姬芽', 15, 4, false],
    ['PL!HS-sd1-007', '赛拉丝·柳田·利林费尔德', 4, 2, false],
    ['PL!HS-sd1-008', '桂城泉', 13, 2, false],
    ['PL!HS-sd1-009', '日野下花帆', 2, 4, false],
    ['PL!HS-sd1-010', '村野沙耶香', 4, 4, false],
    ['PL!HS-sd1-011', '大泽瑠璃乃', 4, 4, false],
    ['PL!HS-sd1-012', '百生吟子', 4, 2, false],
    ['PL!HS-sd1-013', '徒町小铃', 2, 2, false],
    ['PL!HS-sd1-014', '安养寺姬芽', 9, 2, false],
    ['PL!HS-sd1-015', '赛拉丝·柳田·利林费尔德', 2, 4, false],
    ['PL!HS-sd1-016', '桂城泉', 9, 4, false],
    ['PL!HS-sd1-017', '痛感夏意', 2, 4, true],
    ['PL!HS-sd1-018', 'Dream Believers（105期Ver.）', 3, 2, true],
    ['PL!HS-sd1-019', 'I Do Me!', 5, 4, true],
    ['PL!HS-sd1-020', 'Link to the FUTURE（104期Ver.）', 6, 2, true],
  ],
  liella: [
    ['PL!SP-sd1-001', '涩谷香音', 11, 4, false],
    ['PL!SP-sd1-002', '唐可可', 11, 2, false],
    ['PL!SP-sd1-003', '岚千砂都', 15, 2, false],
    ['PL!SP-sd1-004', '平安名堇', 11, 2, false],
    ['PL!SP-sd1-005', '叶月恋', 9, 2, false],
    ['PL!SP-sd1-006', '樱小路希奈子', 2, 2, false],
    ['PL!SP-sd1-007', '米女芽衣', 7, 2, false],
    ['PL!SP-sd1-008', '若菜四季', 4, 2, false],
    ['PL!SP-sd1-009', '鬼冢夏美', 13, 2, false],
    ['PL!SP-sd1-010', '薇恩·玛格丽特', 13, 2, false],
    ['PL!SP-sd1-011', '鬼冢冬毬', 7, 2, false],
    ['PL!SP-sd1-012', '涩谷香音', 9, 4, false],
    ['PL!SP-sd1-013', '唐可可', 4, 2, false],
    ['PL!SP-sd1-014', '岚千砂都', 4, 2, false],
    ['PL!SP-sd1-015', '平安名堇', 4, 2, false],
    ['PL!SP-sd1-016', '叶月恋', 4, 2, false],
    ['PL!SP-sd1-017', '樱小路希奈子', 4, 2, false],
    ['PL!SP-sd1-018', '米女芽衣', 4, 2, false],
    ['PL!SP-sd1-019', '若菜四季', 2, 2, false],
    ['PL!SP-sd1-020', '鬼冢夏美', 2, 2, false],
    ['PL!SP-sd1-021', '薇恩·玛格丽特', 9, 2, false],
    ['PL!SP-sd1-022', '鬼冢冬毬', 9, 2, false],
    ['PL!SP-sd1-023', 'WE WILL!!', 1, 4, true],
    ['PL!SP-sd1-024', 'Shake It Up☆☆☆', 2, 4, true],
    ['PL!SP-sd1-025', '未来有如风一般', 3, 2, true],
    ['PL!SP-sd1-026', '我的Symphony  〜涩谷香音Ver.〜', 4, 2, true],
  ],
  niji: [
    ['PL!N-sd1-001', '上原步梦', 13, 2, false],
    ['PL!N-sd1-002', '中须霞', 9, 2, false],
    ['PL!N-sd1-003', '樱坂雫', 9, 2, false],
    ['PL!N-sd1-004', '朝香果林', 11, 2, false],
    ['PL!N-sd1-005', '宫下爱', 11, 2, false],
    ['PL!N-sd1-006', '近江彼方', 2, 2, false],
    ['PL!N-sd1-007', '优木雪菜', 13, 2, false],
    ['PL!N-sd1-008', '艾玛·维尔德', 7, 2, false],
    ['PL!N-sd1-009', '天王寺璃奈', 7, 2, false],
    ['PL!N-sd1-010', '三船栞子', 11, 2, false],
    ['PL!N-sd1-011', '米娅·泰勒', 2, 2, false],
    ['PL!N-sd1-012', '钟岚珠', 9, 2, false],
    ['PL!N-sd1-013', '上原步梦', 4, 2, false],
    ['PL!N-sd1-014', '中须霞', 9, 2, false],
    ['PL!N-sd1-015', '樱坂雫', 4, 2, false],
    ['PL!N-sd1-016', '朝香果林', 9, 2, false],
    ['PL!N-sd1-017', '宫下爱', 4, 2, false],
    ['PL!N-sd1-018', '近江彼方', 9, 2, false],
    ['PL!N-sd1-019', '优木雪菜', 4, 2, false],
    ['PL!N-sd1-020', '艾玛·维尔德', 4, 2, false],
    ['PL!N-sd1-021', '天王寺璃奈', 4, 2, false],
    ['PL!N-sd1-022', '三船栞子', 4, 2, false],
    ['PL!N-sd1-023', '米娅·泰勒', 4, 2, false],
    ['PL!N-sd1-024', '钟岚珠', 4, 2, false],
    ['PL!N-sd1-025', 'Colorful Dreams! Colorful Smiles!', 1, 4, true],
    ['PL!N-sd1-026', '梦想是我们的太阳啊', 2, 4, true],
    ['PL!N-sd1-027', 'Just Believe!!!', 3, 2, true],
    ['PL!N-sd1-028', 'Dream with You', 4, 2, true],
  ],
  muse: [
    ['PL!-sd1-001', '高坂穗乃果', 11, 4, false],
    ['PL!-sd1-002', '绚濑绘里', 2, 2, false],
    ['PL!-sd1-003', '南琴梨（南小鸟）', 13, 4, false],
    ['PL!-sd1-004', '园田海未', 11, 4, false],
    ['PL!-sd1-005', '星空凛', 2, 2, false],
    ['PL!-sd1-006', '西木野真姬', 9, 2, false],
    ['PL!-sd1-007', '东条希', 7, 2, false],
    ['PL!-sd1-008', '小泉花阳', 4, 2, false],
    ['PL!-sd1-009', '矢泽日香（矢泽妮可）', 15, 2, false],
    ['PL!-sd1-011', '绚濑绘里', 4, 2, false],
    ['PL!-sd1-012', '南琴梨（南小鸟）', 4, 4, false],
    ['PL!-sd1-013', '园田海未', 4, 4, false],
    ['PL!-sd1-014', '星空凛', 9, 2, false],
    ['PL!-sd1-015', '西木野真姬', 9, 2, false],
    ['PL!-sd1-016', '东条希', 4, 2, false],
    ['PL!-sd1-017', '小泉花阳', 9, 2, false],
    ['PL!-sd1-018', '矢泽日香（矢泽妮可）', 9, 2, false],
    ['PL!-sd1-010', '高坂穗乃果', 4, 4, false],
    ['PL!-sd1-019', '开始: 前进!!', 1, 4, true],
    ['PL!-sd1-020', '终将听到青春的声音', 2, 4, true],
    ['PL!-sd1-021', '未来的某一天', 3, 2, true],
    ['PL!-sd1-022', '如今的我们', 4, 2, true],
  ],
  guests: [
    ['LL-bp5-001', 'Live with a smile!', 1, 2, true],
    ['LL-bp5-002', 'Bring the LOVE！', 4, 2, true],
  ],
};
const personalCardSheet = 'assets/personal-card-sheet.webp';
const personalPrints = new Map(
  Object.values(samplePrints)
    .flat()
    .map(([code, name, value, , live], tile) => [
      code,
      { code, name, value, cardType: live ? 'LIVE' : 'MEMBER', tile },
    ])
);
// A build ID in the demo stands for one observed main-deck fingerprint, independent of its saved source.
const demoMainDecks = {};
for (const id of ['flower', 'liella', 'niji', 'muse']) {
  const deck = samplePrints[id].map(([code, , , count]) => ({ code, count }));
  deck.at(-1).count -= 2;
  const guest = samplePrints.guests[id === 'flower' || id === 'niji' ? 0 : 1];
  demoMainDecks[id] = [...deck.filter((slot) => slot.count), { code: guest[0], count: 2 }];
}
// Two revisions and a mixed list use four copies of each of the following starter prints.
function fourCopies(starter, slots) {
  return slots.map((number) => ({ code: samplePrints[starter][number - 1][0], count: 4 }));
}
demoMainDecks.duet = fourCopies('liella', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 23, 24, 25]);
demoMainDecks.shiki = fourCopies(
  'liella',
  [1, 3, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 25, 26]
);
demoMainDecks.mix = [
  ...fourCopies('flower', [1, 3, 5, 9, 11, 15, 17]),
  ...fourCopies('niji', [1, 4, 8, 13, 16, 22, 25, 27]),
];
// The saved deck ID identifies a player's list entry across edits. The build identifies the cards played.
const deckNames = {
  flower: '花帆的练习牌组',
  liella: '香音主唱',
  mix: '莲之空 × 虹咲',
  niji: '周末的虹咲',
  duo: '双人舞台',
  afternoon: '午后的花帆',
  encore: '再唱一首',
  live: 'LIVE 试奏',
  weekend: '周末试牌',
  tempo: '香音快攻',
  bloom: '花开的时候',
  mu: '从 START:DASH!! 开始',
};
function savedDecks(...ids) {
  return ids.map((id) => ({ id, name: deckNames[id] }));
}
function matches(mode, dates, deck, sourceDeckId) {
  return dates.map((stamp) => {
    const [day, time] = stamp.split('T');
    return { mode, date: '2026-' + day, time, deck, sourceDeckId, mainDeck: demoMainDecks[deck] };
  });
}
// One entry per practice start, with Beijing time when available.
const practice = [
  ...matches('对墙打', ['03-08', '03-15T10:12']),
  ...matches('对墙打', ['04-06T16:40', '05-02T14:05'], 'flower', 'afternoon'),
  ...matches('对墙打', ['05-02T14:32', '06-19T02:16', '07-11T11:15'], 'muse', 'mu'),
  ...matches('对墙打', ['07-11T11:43', '08-01T16:10', '09-19T06:18'], 'niji', 'weekend'),
  ...matches('对墙打', ['10-12T18:02', '10-12T18:41'], 'flower', 'bloom'),
  ...matches('对墙打', ['10-13T19:12', '10-13T20:09', '10-13T20:40'], 'duet', 'encore'),
  ...matches(
    '对墙打',
    ['10-15T12:27', '10-15T20:03', '10-15T20:35', '10-15T21:07'],
    'liella',
    'tempo'
  ),
  ...matches(
    '对墙打',
    ['10-17T09:13', '10-17T12:20', '10-17T18:12', '10-17T19:10', '10-17T19:44', '10-17T20:01'],
    'liella',
    'liella'
  ),
  ...matches('对墙打', ['10-17T20:26', '10-17T21:02', '10-17T21:13'], 'shiki', 'live'),
  ...matches('对墙打', ['10-17T21:29', '10-17T21:46', '10-17T21:58'], 'duet', 'encore'),
  ...matches('对墙打', ['10-18T13:18', '10-18T14:08', '10-18T14:49'], 'niji', 'duo'),
  ...matches('对墙打', ['11-03T19:04', '11-11T18:50'], 'mix', 'archived'),
  ...matches('对墙打', ['11-11T19:28', '11-24T20:40'], 'muse'),
];
// The season, played deck and score after each settled match belong to the same sample seat.
const demoOpponents = { boat: '小纸船', wind: '晚风', sun: '晴子', guru: '咕噜', salt: '海盐' };
function opponentSeat(matchId, id, viewerSeat, winnerSeat) {
  return {
    matchId,
    opponentUserId: id,
    opponentDisplayName: demoOpponents[id],
    viewerSeat,
    winnerSeat,
  };
}
function seasonMatches(season, viewerSeat, results) {
  let before = 1000;
  return results.map(([day, deck, after, opponent, winnerSeat, sourceDeckId = deck], index) => {
    const row = {
      ...matches('排位', [day], deck, sourceDeckId)[0],
      ...opponentSeat(season + '-' + index, opponent, viewerSeat, winnerSeat),
      season,
      before,
      after,
      ratedOrder: index + 1,
      settled: true,
    };
    before = after;
    return row;
  });
}
const rankedSample = [
  ...seasonMatches('S1', 'FIRST', [
    ['04-11', 'flower', 1016, 'wind', 'FIRST'],
    ['04-19', 'flower', 1031, 'boat', 'FIRST'],
    ['05-16', 'flower', 1018, 'sun', 'SECOND'],
    ['05-23', 'liella', 1034, 'sun', 'FIRST'],
    ['06-06', 'flower', 1047, 'wind', 'FIRST'],
    ['06-13', 'flower', 1063, 'boat', 'FIRST', 'afternoon'],
    ['06-27', 'flower', 1051, 'salt', 'SECOND'],
  ]),
  ...seasonMatches('S2', 'SECOND', [
    ['07-04', 'flower', 1015, 'sun', 'SECOND'],
    ['07-18', 'liella', 1030, 'boat', 'SECOND'],
    ['07-25', 'mix', 1016, 'boat', 'FIRST'],
    ['08-08', 'liella', 1032, 'wind', 'SECOND'],
    ['08-15', 'liella', 1045, 'boat', 'SECOND'],
    ['08-22', 'liella', 1031, 'boat', 'FIRST'],
    ['09-05', 'liella', 1048, 'boat', 'SECOND', 'tempo'],
    ['09-12', 'flower', 1063, 'salt', 'SECOND'],
    ['09-26', 'liella', 1077, 'wind', 'SECOND'],
  ]),
  ...seasonMatches('S3', 'FIRST', [
    ['10-03', 'liella', 1014, 'boat', 'FIRST'],
    ['10-04', 'mix', 1028, 'wind', 'FIRST'],
    ['10-10', 'mix', 1044, 'guru', 'FIRST'],
    ['10-17T16:15', 'flower', 1030, 'sun', 'SECOND'],
    ['10-25', 'mix', 1046, 'boat', 'FIRST'],
    ['10-31', 'mix', 1033, 'salt', 'SECOND'],
    ['11-01', 'liella', 1019, 'wind', 'SECOND'],
    ['11-07', 'mix', 1036, 'sun', 'FIRST'],
    ['11-14', 'mix', 1051, 'wind', 'FIRST'],
    ['11-15', 'flower', 1066, 'boat', 'FIRST'],
    ['11-21', 'mix', 1080, 'guru', 'FIRST'],
    ['11-28', 'mix', 1093, 'wind', 'FIRST'],
  ]),
];
const social = [
  ['03-21', '房间约战', 'boat', 'niji', 'SECOND'],
  ['05-09', '房间约战', 'wind', 'niji', 'FIRST'],
  ['06-12T00:26', '公共桌匹配', 'boat', 'flower', 'FIRST'],
  ['08-14', '公共桌匹配', 'boat', 'flower', 'SECOND'],
  ['08-21T01:14', '娱乐模式', 'boat', 'niji', 'FIRST'],
  ['10-17T03:42', '娱乐模式', 'guru', 'niji', 'SECOND'],
  ['10-24', '房间约战', 'boat', 'niji', 'SECOND'],
  ['11-06T21:12', '娱乐模式', 'sun', 'niji', 'FIRST'],
].map(([stamp, mode, opponent, deck, winnerSeat]) => ({
  ...matches(mode, [stamp], deck, deck)[0],
  ...opponentSeat('social-' + stamp, opponent, 'SECOND', winnerSeat),
  finished: true,
  variant: mode === '娱乐模式' ? '海克斯' : undefined,
}));
const debug = matches('双人调试', ['03-11', '06-14T01:27', '06-15', '09-27T06:08']);
const profiles = {
  regular: {
    logs: [...practice, ...debug, ...social, ...rankedSample],
    saved: savedDecks(...Object.keys(deckNames)),
    // The frozen demo boards have 87 distinct players. See annual-recap-rank.test.ts.
    annualRankPercent: 88,
    standings: {
      S1: { rank: 15, total: 60, closedDay: '2026-07-01' },
      S2: { rank: 8, total: 65, closedDay: '2026-10-01' },
      S3: { rank: 4, total: 82, closedDay: null },
    },
    wallpaperPublishDays: ['2026-05-03', '2026-08-16'],
    badges: [
      { season: 'S1', awardedDay: '2026-06-30', image: 'assets/first-ranked-season.webp' },
      { season: 'S2' },
      { season: 'S3' },
    ],
  },
  practice: {
    logs: practice,
    saved: savedDecks(
      'afternoon',
      'mu',
      'weekend',
      'bloom',
      'encore',
      'tempo',
      'liella',
      'live',
      'duo'
    ),
  },
  debug: { logs: debug, saved: [] },
  social: { logs: social, saved: savedDecks('niji', 'flower') },
  rookie: {
    logs: [...practice.slice(0, 3), social[0], rankedSample[0]],
    saved: savedDecks('niji', 'flower', 'afternoon'),
  },
  legacy: { logs: matches('排位', ['03-14', '04-11', '06-27']), saved: [] },
  tied: {
    logs: [
      ...matches('排位', ['06-13', '08-15'], 'liella'),
      ...matches('排位', ['06-20', '09-12'], 'niji'),
    ].map((row) => ({ ...row, settled: true })),
    saved: [],
  },
  library: { logs: [], saved: savedDecks('flower', 'liella') },
  empty: { logs: [], saved: [] },
};
const groups = [
  '莲之空',
  'Liella!',
  '虹咲',
  'Aqours',
  'μ’s',
  'Saint Snow',
  'A-RISE',
  'Sunny Passion',
];
// Fictional ranked seat counts, grouped by the complete set of groups in each main deck.
const rankedLineups = [
  { groups: ['莲之空'], byMonth: [0, 0, 6, 6, 11, 12, 18, 20, 20, 35, 19] },
  { groups: ['Liella!'], byMonth: [0, 0, 7, 12, 15, 19, 21, 22, 21, 29, 28] },
  { groups: ['虹咲'], byMonth: [0, 0, 5, 7, 8, 7, 11, 6, 5, 3, 2] },
  { groups: ['Aqours'], byMonth: [0, 0, 11, 11, 15, 14, 20, 21, 19, 23, 22] },
  { groups: ['μ’s'], byMonth: [0, 0, 3, 6, 8, 8, 12, 14, 12, 14, 12] },
  { groups: ['莲之空', 'Liella!'], byMonth: [0, 0, 2, 5, 8, 12, 13, 17, 21, 28, 25] },
  { groups: ['莲之空', '虹咲'], byMonth: [0, 0, 3, 9, 14, 21, 23, 29, 36, 49, 44] },
  { groups: ['Liella!', 'Aqours'], byMonth: [0, 0, 1, 3, 4, 7, 7, 9, 12, 16, 14] },
  { groups: ['Liella!', 'Sunny Passion'], byMonth: [0, 0, 0, 1, 2, 1, 2, 3, 3, 4, 2] },
  { groups: ['虹咲', 'μ’s'], byMonth: [0, 0, 1, 2, 3, 4, 5, 6, 7, 10, 9] },
  { groups: ['Aqours', 'Saint Snow'], byMonth: [0, 0, 0, 1, 3, 3, 4, 3, 4, 5, 4] },
  { groups: ['μ’s', 'A-RISE'], byMonth: [0, 0, 1, 1, 1, 2, 4, 2, 4, 4, 3] },
];
// Fictional LIVE slots for the same seat samples, independent of which members were in the deck.
const rankedLiveGroups = [...groups, null]
  .map((group) => ({
    group,
    byMonth: rankedLineups[0].byMonth.map((_, month) =>
      rankedLineups.reduce((sum, lineup) => {
        const [main, side] = lineup.groups;
        const other = main === 'Aqours' && !side ? 2 : 0;
        const sideCount = side ? 4 : 0;
        const count =
          (group === main ? 12 - sideCount - other : 0) +
          (group === side ? sideCount : 0) +
          (group === null ? other : 0);
        return sum + count * lineup.byMonth[month];
      }, 0)
    ),
  }))
  .filter((row) => row.byMonth.some(Boolean));
// Fictional starts by Beijing hour, in chronological order from midnight.
const activity = {
  hours: {
    practice: [
      54, 40, 21, 12, 6, 4, 8, 19, 30, 46, 63, 77, 100, 91, 109, 121, 141, 112, 91, 107, 115, 123,
      104, 77,
    ],
    human: [
      66, 35, 25, 11, 5, 3, 4, 10, 20, 37, 46, 58, 89, 73, 81, 84, 97, 102, 118, 157, 193, 209, 172,
      104,
    ],
  },
  entertainment: { hextech: 208, sealed: 86, constructed: 90, other: 8 },
};
// Synthetic participants and preset decks, processed by summarize-matches.ts.
// Demo release and simulated seats, aggregated with the same published-snapshot classifier as the annual export.
const annualArchetypes = {
  releaseVersion: 1,
  eligibleSeats: 2423,
  unknownSeats: 1631,
  ambiguousSeats: 0,
  top: [
    { name: '绿莲', uses: 356, rank: 1 },
    { name: '蓝紫', uses: 94, rank: 2 },
    { name: '彩虹混合', uses: 93, rank: 3 },
    { name: '加分星', uses: 84, rank: 4 },
    { name: '可香三神', uses: 83, rank: 5 },
  ],
  seasons: [
    { name: 'S1', eligibleSeats: 782, uses: [114, 36, 36, 16, 33] },
    { name: 'S2', eligibleSeats: 778, uses: [117, 30, 37, 31, 20] },
    { name: 'S3', eligibleSeats: 863, uses: [125, 28, 20, 37, 30] },
  ],
  tiedOutside: 0,
};
// Only the common two-cost cards present in the prototype's sample decks.
const excludedCardCodes = [
  'PL!HS-sd1-009',
  'PL!HS-sd1-015',
  'PL!SP-sd1-006',
  'PL!N-sd1-006',
  'PL!N-sd1-011',
  'PL!-sd1-002',
  'PL!-sd1-005',
];
const cardUsage = [
  { code: 'PL!HS-sd1-009-SD', rate: 0.2955747978462847 },
  { code: 'PL!HS-sd1-006-SD', rate: 0.29473638161454646 },
  { code: 'PL!HS-sd1-001-SD', rate: 0.2940339925903092 },
  { code: 'PL!HS-sd1-012-SD', rate: 0.29332008947702526 },
  { code: 'PL!SP-sd1-019-SD', rate: 0.27720961872464434 },
  { code: 'PL!HS-sd1-004-SD', rate: 0.249 },
  { code: 'PL!SP-sd1-024-SD', rate: 0.22719724696278712 },
  { code: 'PL!SP-sd1-023-SD', rate: 0.2269318968681394 },
  { code: 'PL!SP-sd1-025-SD', rate: 0.21148166769144905 },
  { code: 'PL!SP-sd1-026-SD', rate: 0.16963711126304826 },
  { code: 'PL!S-sd1-020-SD', rate: 0.16237179462327672 },
];
const cardPartners = [
  {
    cardCodes: ['PL!SP-sd1-023-SD', 'PL!SP-sd1-024-SD'],
    buildCount: 169,
    totalBuilds: 493,
    playerCount: 154,
    lift: 2.3699226305609282,
  },
  {
    cardCodes: ['PL!HS-PR-019-RM', 'PL!HS-bp2-022-L+', 'PL!HS-bp5-008-R'],
    buildCount: 180,
    totalBuilds: 493,
    playerCount: 129,
    lift: 2.738888888888889,
  },
  {
    cardCodes: ['PL!HS-sd1-004-SD', 'PL!HS-sd1-010-SD', 'PL!HS-sd1-011-SD', 'PL!HS-sd1-015-SD'],
    buildCount: 181,
    totalBuilds: 493,
    playerCount: 138,
    lift: 2.7237569060773477,
  },
];
const recapCards = {
  'PL!SP-sd1-025-SD': {
    name: '未来有如风一般',
    cardType: 'LIVE',
    value: 3,
    group: 'Liella!',
    image: 'assets/PL!SP-sd1-025-SD.webp',
    text: '',
    hearts: '红2紫2无色3',
  },
  'PL!SP-sd1-026-SD': {
    name: '我的Symphony  〜涩谷香音Ver.〜',
    cardType: 'LIVE',
    value: 4,
    group: 'Liella!',
    image: 'assets/PL!SP-sd1-026-SD.webp',
    text: '【LIVE开始时】自己的能量大于等于9张的场合，此卡的分数+1。',
    hearts: '红4紫4无色3',
  },
  'PL!S-sd1-020-SD': {
    name: 'JIMO-AI Dash!',
    cardType: 'LIVE',
    value: 2,
    group: 'Aqours',
    image: 'assets/PL!S-sd1-020-SD.webp',
    text: '【LIVE成功时】每有1名存在于自己的舞台的『Aqours』的成员，抽1张卡。之后，将与因此抽取的张数相同张数的手牌放置入休息室。',
    hearts: '红1绿1蓝1无色3',
  },

  'PL!HS-sd1-009-SD': {
    name: '日野下花帆',
    cardType: 'MEMBER',
    value: 2,
    group: '莲之空',
    image: 'assets/PL!HS-sd1-009-SD.webp',
    text: '【起动】将此成员从舞台放置入休息室：从自己的休息室将1张LIVE卡加入手牌。',
    hearts: '绿1',
    blades: 1,
  },
  'PL!HS-sd1-006-SD': {
    name: '安养寺姬芽',
    cardType: 'MEMBER',
    value: 15,
    group: '莲之空',
    image: 'assets/PL!HS-sd1-006-SD.webp',
    text: '【登场】自己的舞台中存在「大泽瑠璃乃」或「百生吟子」或「徒町小铃」的场合，将1张能量变为活跃状态，从自己的休息室将1张『莲之空』的LIVE卡加入手牌。\n\n【LIVE开始时】可以支付[E]：LIVE结束时为止，获得[Blade][Blade]。',
    hearts: '粉2绿2蓝2紫1',
    blades: 5,
  },
  'PL!HS-sd1-001-SD': {
    name: '日野下花帆',
    cardType: 'MEMBER',
    value: 9,
    group: '莲之空',
    image: 'assets/PL!HS-sd1-001-SD.webp',
    text: '【自动】此成员被从舞台放置入休息室时，此成员曾与费用大于等于10的『莲之空』的成员换手的场合，将2张能量变为活跃状态。',
    hearts: '绿3',
    blades: 2,
  },
  'PL!HS-sd1-012-SD': {
    name: '百生吟子',
    cardType: 'MEMBER',
    value: 4,
    group: '莲之空',
    image: 'assets/PL!HS-sd1-012-SD.webp',
    text: '',
    hearts: '绿2',
    blades: 1,
  },
  'PL!SP-sd1-019-SD': {
    name: '若菜四季',
    cardType: 'MEMBER',
    value: 2,
    group: 'Liella!',
    image: 'assets/PL!SP-sd1-019-SD.webp',
    text: '',
    hearts: '紫1',
    blades: 2,
  },
  'PL!SP-sd1-023-SD': {
    name: 'WE WILL!!',
    cardType: 'LIVE',
    value: 1,
    group: 'Liella!',
    image: 'assets/PL!SP-sd1-023-SD.webp',
    text: '',
    hearts: '红1紫1无色1',
  },
  'PL!SP-sd1-024-SD': {
    name: 'Shake It Up☆☆☆',
    cardType: 'LIVE',
    value: 2,
    group: 'Liella!',
    image: 'assets/PL!SP-sd1-024-SD.webp',
    text: '',
    hearts: '红1紫1无色3',
  },
  'PL!HS-PR-019-RM': {
    name: '百生吟子',
    cardType: 'MEMBER',
    value: 2,
    group: '莲之空',
    image: 'assets/PL!HS-PR-019-RM.webp',
    text: '【登场】将自己卡组顶的3张卡放置入休息室。那些卡片皆为持有[绿心]的成员卡的场合，LIVE结束时为止，获得[绿心]。',
    hearts: '绿1',
    blades: 1,
  },
  'PL!HS-bp2-022-L+': {
    name: 'AOKUHARUKA',
    cardType: 'LIVE',
    value: 2,
    group: '莲之空',
    image: 'assets/PL!HS-bp2-022-L+.webp',
    text: '【LIVE开始时】自己的休息室存在大于等于3张『Cerise Bouquet』的LIVE卡的场合，此卡的分数+1。',
    hearts: '绿4无色1',
  },
  'PL!HS-bp5-008-R': {
    name: '桂城泉',
    cardType: 'MEMBER',
    value: 4,
    group: '莲之空',
    image: 'assets/PL!HS-bp5-008-R.webp',
    text: '【登场】可以将此成员变为待机状态，将1张手牌放置入休息室：检视自己卡组顶的5张卡。可以从其中将1张费用大于等于9的『莲之空』的成员卡公开并加入手牌。其余的卡片放置入休息室。',
    hearts: '紫1',
    blades: 2,
  },
  'PL!HS-sd1-004-SD': {
    name: '百生吟子',
    cardType: 'MEMBER',
    value: 11,
    group: '莲之空',
    image: 'assets/PL!HS-sd1-004-SD.webp',
    text: '【登场】可以将1张手牌的『莲之空』的卡片放置入休息室：从自己的休息室将1张成员卡加入手牌。\n\n【常时】只要自己的舞台中存在「日野下花帆」或「徒町小铃」或「安养寺姬芽」，获得[绿心]。',
    hearts: '粉1绿1蓝1紫1',
    blades: 3,
  },
  'PL!HS-sd1-010-SD': {
    name: '村野沙耶香',
    cardType: 'MEMBER',
    value: 4,
    group: '莲之空',
    image: 'assets/PL!HS-sd1-010-SD.webp',
    text: '',
    hearts: '蓝1紫1',
    blades: 1,
  },
  'PL!HS-sd1-011-SD': {
    name: '大泽瑠璃乃',
    cardType: 'MEMBER',
    value: 4,
    group: '莲之空',
    image: 'assets/PL!HS-sd1-011-SD.webp',
    text: '',
    hearts: '粉1紫1',
    blades: 1,
  },
  'PL!HS-sd1-015-SD': {
    name: '赛拉丝·柳田·利林费尔德',
    cardType: 'MEMBER',
    value: 2,
    group: '莲之空',
    image: 'assets/PL!HS-sd1-015-SD.webp',
    text: '【起动】将此成员从舞台放置入休息室：从自己的休息室将1张成员卡加入手牌。',
    hearts: '紫1',
    blades: 1,
  },
};

const soundTracks = {
  cue: '../../../../assets/music/music-start.mp3',
  theme: '../../../../assets/music/event-menu-theme.mp3',
};
window.openAnnualAlbum({
  profiles,
  builds,
  deckSlots: demoMainDecks,
  personalPrints,
  rankedLiveGroups,
  nonRankedLiveGroups: [
    { group: '虹咲', byMonth: [12, 48, 48, 48, 72, 72, 96, 96, 120, 120, 144] },
    { group: '莲之空', byMonth: [12, 24, 24, 48, 48, 72, 72, 96, 96, 120, 120] },
  ],
  activity,
  annualArchetypes,
  cardUsage,
  excludedCardCodes,
  cardPartners,
  recapCards,
  art,
  coverBlossom,
  cardBackArt,
  personalCardSheet,
  soundTracks,
  name: '小满',
  reportEnd: '2026-11-30',
  demo: true,
});
