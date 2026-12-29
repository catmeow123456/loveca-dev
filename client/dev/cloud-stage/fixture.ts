import { useGameStore } from '@/store/gameStore';
import { createGameSession } from '@game/application/game-session';
import {
  createCardInstance,
  createHeartRequirement,
  type AnyCardData,
} from '@game/domain/entities/card';
import { registerCards, updatePlayer } from '@game/domain/entities/game';
import { placeCardInSlot } from '@game/domain/entities/zone';
import {
  CardType,
  FaceState,
  GameMode,
  GamePhase,
  OrientationState,
  SlotPosition,
  SubPhase,
  TurnType,
} from '@game/shared/types/enums';
import diner from './cards.json';
import muse from '../bokuhika/cards.json';
import hasu from '../seras/cards.json';
import secret from '../kotori-ayumu/cards.json';
import nico from '../nico/cards.json';
import nijigasaki from '../solitude-rain/cards.json';
import liella from '../mirai/cards.json';

const pictures = import.meta.glob<string>(
  [
    './images/*.webp',
    '../{bokuhika,seras,kotori-ayumu,nico,solitude-rain,mirai}/images/*.{webp,png}',
  ],
  { eager: true, query: '?url', import: 'default' }
);
const artwork = new Map(
  Object.entries(pictures).map(([path, url]) => [
    path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')),
    url,
  ])
);
const catalogue = [...diner, ...muse, ...hasu, ...secret, ...nico, ...nijigasaki, ...liella];
function lookup(code: string): AnyCardData {
  const row = catalogue.find((r) => r.cardCode === code);
  if (!row || !artwork.has(code)) throw new Error('Missing preview card ' + code);
  return {
    ...row,
    name: row.nameCn,
    cardText: row.cardTextCn,
    unitName: row.unitName ?? undefined,
    hearts: row.hearts ?? [],
    bladeHearts: row.bladeHearts ?? [],
    ...(row.cardType === 'LIVE'
      ? {
          requirements: createHeartRequirement(
            Object.fromEntries((row.requirements ?? []).map((h) => [h.color, h.count]))
          ),
        }
      : {}),
  } as unknown as AnyCardData;
}

const light = 'PL!-pb2-039-L';
const dash = 'PL!-sd1-019-SD';
const youth = 'PL!-sd1-020-SD';
const bloom = 'PL!HS-bp8-017-SECL';
const icy = 'PL!HS-bp8-020-L';
const mirai = 'PL!SP-bp7-028-L';
const rain = 'PL!N-bp8-026-SECL';
const energy = { cardCode: 'ENERGY', name: '能量', cardType: CardType.ENERGY } as const;
const up = { face: FaceState.FACE_UP, orientation: OrientationState.ACTIVE };
const active = (ids: string[]) => ({
  cardIds: ids,
  cardStates: new Map(ids.map((id) => [id, up])),
});

export type Scene = 'stage' | 'live';

/** Two reproducible starting deals. All play beyond this point goes through the shared session. */
export function deal(scene: Scene) {
  const showcase = scene === 'stage';
  const session = createGameSession({ cardEntrance: 'LOCAL' });
  let game = session.createGame('cloud-stage-' + Date.now(), 'p1', '我方', 'p2', '对手');
  const loaded = new Map<string, AnyCardData>();
  for (const owner of ['p1', 'p2']) {
    const self = owner === 'p1';
    const cards: ReturnType<typeof createCardInstance>[] = [];
    const group = (codes: string[]) =>
      codes.map((code) => {
        const data = code === 'ENERGY' ? energy : (loaded.get(code) ?? lookup(code));
        loaded.set(code, data);
        const id = owner + '-' + cards.length;
        cards.push(createCardInstance(data, owner, id));
        return id;
      });
    const members = group(
      self
        ? showcase
          ? ['PL!HS-bp9-009-SEC', 'PL!-pb1-019-N', 'PL!HS-bp8-008-SEC']
          : ['PL!-sd1-001-SD', 'PL!-sd1-009-SD', 'PL!-sd1-003-SD']
        : ['PL!SP-sd1-007-SD', 'PL!SP-sd1-002-SD', 'PL!SP-sd1-009-SD']
    );
    const hand = group(
      self
        ? [light, 'PL!-bp8-009-SEC', 'PL!HS-bp9-011-SEC', 'PL!HS-cl1-001-CL', 'PL!-bp8-003-SEC']
        : [mirai, 'PL!SP-sd1-006-SD', 'PL!SP-sd1-001-SD', 'PL!SP-sd1-008-SD', 'PL!SP-sd1-003-SD']
    );
    const live = group(showcase ? (self ? [bloom, icy] : [mirai, rain]) : []);
    const success = group(self ? [dash, youth] : [light, bloom]);
    const fuel = group(Array<string>(6).fill('ENERGY'));
    const reserve = group(Array<string>(6).fill('ENERGY'));
    const deckPattern = self
      ? ['PL!-sd1-005-SD', 'PL!-sd1-008-SD', 'PL!-sd1-002-SD']
      : ['PL!SP-sd1-010-SD', 'PL!SP-sd1-004-SD', 'PL!SP-sd1-005-SD'];
    const waiting = group(Array.from({ length: self ? 11 : 9 }, (_, i) => deckPattern[i % 3]));
    const main = group(
      Array.from(
        {
          length:
            60 - (hand.length + members.length + success.length + live.length + waiting.length),
        },
        (_, i) => deckPattern[i % 3]
      )
    );
    game = registerCards(game, cards);
    game = updatePlayer(game, owner, (p) => ({
      ...p,
      hand: { ...p.hand, cardIds: hand },
      mainDeck: { ...p.mainDeck, cardIds: main },
      waitingRoom: { ...p.waitingRoom, cardIds: waiting },
      energyZone: { ...p.energyZone, ...active(fuel) },
      energyDeck: { ...p.energyDeck, cardIds: reserve },
      successZone: { ...p.successZone, ...active(success) },
      liveZone: { ...p.liveZone, ...active(live) },
      memberSlots: [SlotPosition.LEFT, SlotPosition.CENTER, SlotPosition.RIGHT].reduce(
        (slots, position, i) => placeCardInSlot(slots, position, members[i], up),
        p.memberSlots
      ),
    }));
  }
  session.restoreRuntimeState({
    authorityState: {
      ...game,
      turnCount: 5,
      isStarted: true,
      currentPhase: showcase ? GamePhase.MAIN_PHASE : GamePhase.LIVE_SET_PHASE,
      currentSubPhase: showcase ? SubPhase.NONE : SubPhase.LIVE_SET_FIRST_PLAYER,
      currentTurnType: showcase ? TurnType.FIRST_PLAYER_TURN : TurnType.LIVE_PHASE,
      activePlayerIndex: 0,
      waitingPlayerId: null,
      waitingForInput: false,
      manualOperationMode: showcase ? 'FREE' : 'RULES',
    },
    currentPublicSeq: 0,
  });
  const store = useGameStore.getState();
  store.loadCardData([...loaded.values()]);
  useGameStore.setState({
    gameSession: session,
    gameMode: GameMode.DEBUG,
    viewingPlayerId: 'p1',
    playerViewState: null,
    remoteSession: null,
    replaySession: null,
    getCardImagePath: (code) => artwork.get(code) ?? '/back.jpg',
    ui: {
      ...store.ui,
      battleAnimationOcclusions: [],
      battleFeedbackEvents: [],
      hoveredCardId: null,
      selectedCardId: null,
      cardDetail: null,
    },
  });
  useGameStore.getState().syncState();
}
