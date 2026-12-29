import { parse } from 'yaml';
import { useGameStore } from '@/store/gameStore';
import {
  CardDataRegistry,
  DeckConfigSchema,
  DeckLoader,
  type DeckConfig,
  type LoadedDeck,
} from '@game/domain/card-data/deck-loader';
import {
  createHeartRequirement,
  type AnyCardData,
  type BaseCardData,
  type BladeHearts,
  type HeartIcon,
} from '@game/domain/entities/card';
import { CardType } from '@game/shared/types/enums';

type Print = Omit<BaseCardData, 'name'> & {
  cost?: number;
  blade?: number;
  hearts?: HeartIcon[];
  bladeHearts?: BladeHearts;
  score?: number;
  requirements?: HeartIcon[];
};

function readPrint(print: Print): AnyCardData {
  const { requirements, ...card } = print;
  const base = {
    ...card,
    name: card.nameCn || card.nameJp || card.cardCode,
    cardText: card.cardTextCn || card.cardTextJp,
  };
  if (card.cardType === CardType.LIVE) {
    const colors: Record<string, number> = {};
    for (const h of requirements ?? []) colors[h.color] = (colors[h.color] ?? 0) + h.count;
    return {
      ...base,
      cardType: CardType.LIVE,
      score: card.score ?? 1,
      requirements: createHeartRequirement(colors),
    };
  }
  if (card.cardType === CardType.MEMBER) {
    return {
      ...base,
      cardType: CardType.MEMBER,
      cost: card.cost ?? 0,
      blade: card.blade ?? 0,
      hearts: card.hearts ?? [],
    };
  }
  return { ...base, cardType: CardType.ENERGY };
}

export async function loadCatalogue(signal: AbortSignal) {
  const response = await fetch('/stage-cards.json', { signal });
  if (!response.ok) throw new Error('未找到本地卡牌资料。仍可使用自由排练和 LIVE 排练。');
  const {
    date,
    cards,
    publicImages,
  }: {
    date: string;
    publicImages: boolean;
    cards: (Print & { hasArt: boolean; isDraft: boolean })[];
  } = await response.json();
  const registry = new CardDataRegistry();
  const missing = new Set<string>();
  const drafts = new Set<string>();
  registry.load(
    cards.map(({ hasArt, isDraft, ...print }) => {
      if (isDraft) drafts.add(print.cardCode);
      if (!hasArt) missing.add(print.cardCode);
      return readPrint(print);
    })
  );
  return {
    date,
    drafts,
    publicImages,
    registry,
    loader: new DeckLoader(registry),
    missing,
  };
}

export type Catalogue = Awaited<ReturnType<typeof loadCatalogue>>;
export const fileLimit = 128 * 1024;
export type Choice =
  | { kind: 'empty' | 'mirror' }
  | { kind: 'starter'; id: string; deck: DeckConfig }
  | { kind: 'paste' | 'file'; text: string; error?: string };

export type CheckedDeck = { deck: LoadedDeck; missing: number; drafts: number } | { error: string };

export function checkDeck(source: Choice, catalogue: Catalogue | null): CheckedDeck | null {
  if (!catalogue || !('deck' in source || 'text' in source)) return null;
  let config: DeckConfig;
  if ('deck' in source) {
    config = source.deck;
  } else {
    if (source.error) return { error: source.error };
    if (!source.text.trim())
      return source.kind === 'paste' ? null : { error: '文件为空，请重新选择。' };
    if (source.text.length > fileLimit) return { error: '卡组文本过长，请使用导出的 YAML 文件。' };
    try {
      const parsed = DeckConfigSchema.safeParse(parse(source.text, { maxAliasCount: 0 }));
      if (!parsed.success) {
        const field = parsed.error.issues[0]?.path.join('.');
        return {
          error: '请检查卡组格式' + (field ? '（' + field + '）' : '') + '，也可以重新导出 YAML。',
        };
      }
      config = parsed.data;
    } catch {
      return { error: '无法解析 YAML，请检查缩进或重新选择文件。' };
    }
  }
  const result = catalogue.loader.loadFromConfig(config);
  if (!result.success || !result.deck) return { error: result.errors.slice(0, 2).join('、') };
  if (result.warnings.length) return { error: result.warnings.join('。') };
  const deck = result.deck;
  const cards = [...deck.mainDeck, ...deck.energyDeck];
  const missing = cards.filter((c) => catalogue.missing.has(c.cardCode)).length;
  const drafts = cards.filter((c) => catalogue.drafts.has(c.cardCode)).length;
  return { deck, missing, drafts };
}

// Restore the normal store-backed local session, including its event listeners
// and restart path. The two fixed practice positions each use a separate fixture.
export function startDeckGame(catalogue: Catalogue, first: LoadedDeck, second: LoadedDeck) {
  const store = useGameStore.getState();
  const { gameSession, getCardImagePath } = useGameStore.getInitialState();
  store.leaveLocalGame();
  useGameStore.setState({
    gameSession,
    // Bypass the earlier local-only preview's cached placeholders.
    getCardImagePath: (code) => getCardImagePath(code) + '?stage-art=2-' + catalogue.date,
  });
  store.loadCardData(catalogue.registry.getAll());
  store.createGame('stage-local-' + Date.now(), 'player-1', '我方', 'player-2', '对手');
  const pack = (deck: LoadedDeck) => ({ mainDeck: deck.mainDeck, energyDeck: deck.energyDeck });
  store.initializeGame(pack(first), pack(second));
}
