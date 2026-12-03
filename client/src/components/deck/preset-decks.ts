/**
 * 推荐预设卡组 - 从 assets/decks/ YAML 文件同步而来
 */
import * as yaml from 'yaml';
import { DeckConfigSchema, type DeckConfig } from '@game/domain/card-data/deck-loader';
import museStarterYaml from '../../../../assets/decks/缪预组.yaml?raw';
import aqoursYaml from '../../../../assets/decks/Aqours 预组.yaml?raw';
import nijigasakiYaml from '../../../../assets/decks/虹咲预组.yaml?raw';
import liellaYaml from '../../../../assets/decks/Liella! 预组.yaml?raw';
import hasunosoraYaml from '../../../../assets/decks/莲之空预组.yaml?raw';
import saintSnowYaml from '../../../../assets/decks/Saint Snow × Aqours.yaml?raw';
import ariseYaml from '../../../../assets/decks/A-RISE × μ’s.yaml?raw';
import sunnyPassionYaml from '../../../../assets/decks/Sunny Passion × Liella!.yaml?raw';
import greenHasunosoraBp6Yaml from '../../../../assets/decks/绿莲-6弹ver.yaml?raw';
import decklog1Y9J3SYaml from '../../../../assets/decks/decklog-1Y9J3S.yaml?raw';
import decklog222H9SYaml from '../../../../assets/decks/decklog-222H9S.yaml?raw';
import decklog1YWYS4Yaml from '../../../../assets/decks/decklog-1YWYS4.yaml?raw';
import decklogN33A0Yaml from '../../../../assets/decks/decklog-N33A0.yaml?raw';

export interface PresetDeck {
  id: string;
  name: string;
  deck: DeckConfig;
}

function parsePresetDeck(source: string, filename: string): DeckConfig {
  const parsed = yaml.parse(source);
  const result = DeckConfigSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(`Invalid preset deck YAML: ${filename}`);
  }
  return result.data;
}

const museStarterDeck = parsePresetDeck(museStarterYaml, '缪预组.yaml');
const greenHasunosoraBp6Deck = parsePresetDeck(greenHasunosoraBp6Yaml, '绿莲-6弹ver.yaml');
const decklog1Y9J3SDeck = parsePresetDeck(decklog1Y9J3SYaml, 'decklog-1Y9J3S.yaml');
const decklog222H9SDeck = parsePresetDeck(decklog222H9SYaml, 'decklog-222H9S.yaml');
const decklog1YWYS4Deck = parsePresetDeck(decklog1YWYS4Yaml, 'decklog-1YWYS4.yaml');
const decklogN33A0Deck = parsePresetDeck(decklogN33A0Yaml, 'decklog-N33A0.yaml');

export interface StarterDeck extends PresetDeck {
  featuredLive: string;
}

function starterDeck(id: string, yamlSource: string, featuredLive: string): StarterDeck {
  const deck = parsePresetDeck(yamlSource, id);
  return {
    id,
    name: deck.player_name,
    featuredLive,
    deck,
  };
}

const museStarter: StarterDeck = {
  id: 'muse-starter',
  name: "μ's 预组",
  // 原有练习牌表使用角色能量异画；教程按实体预组使用 12 张普通能量。
  deck: {
    main_deck: museStarterDeck.main_deck,
    player_name: "μ's 预组",
    energy_deck: [{ card_code: 'LL-E-001-SD', count: 12 }],
  },
  featuredLive: 'PL!-sd1-019-SD',
};

export const GROUP_STARTERS: readonly StarterDeck[] = [
  museStarter,
  starterDeck('aqours', aqoursYaml, 'PL!S-sd1-019-SD'),
  starterDeck('nijigasaki', nijigasakiYaml, 'PL!N-sd1-025-SD'),
  starterDeck('liella', liellaYaml, 'PL!SP-sd1-023-SD'),
  starterDeck('hasunosora', hasunosoraYaml, 'PL!HS-sd1-017-SD'),
];

export const MIXED_STARTERS: readonly StarterDeck[] = [
  starterDeck('saintSnow', saintSnowYaml, 'PL!S-bp5-022-L'),
  starterDeck('arise', ariseYaml, 'PL!-bp5-024-L'),
  starterDeck('sunnyPassion', sunnyPassionYaml, 'PL!SP-bp5-027-L'),
];

export const PRESET_DECKS: PresetDeck[] = [
  { id: museStarter.id, name: museStarter.name, deck: museStarterDeck },
  {
    id: 'green-hasunosora-bp6',
    name: '绿莲-6弹ver',
    deck: greenHasunosoraBp6Deck,
  },
  {
    id: 'decklog-1Y9J3S',
    name: 'Liella! 加分星',
    deck: decklog1Y9J3SDeck,
  },
  {
    id: 'decklog-222H9S',
    name: 'Liella! 可香三神',
    deck: decklog222H9SDeck,
  },
  {
    id: 'decklog-1YWYS4',
    name: "μ's DGG混合",
    deck: decklog1YWYS4Deck,
  },
  {
    id: 'decklog-N33A0',
    name: '五费黛雅 Love U',
    deck: decklogN33A0Deck,
  },
];
