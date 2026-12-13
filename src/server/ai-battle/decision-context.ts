import type { PlayerViewState, PublicEvent, Seat, ViewFrontCardInfo } from '../../online/types.js';
import { describePublicDraw } from '../../online/draw-summary.js';
import {
  describeEnergyPlacement,
  groupEnergyPlacementMoves,
  isEnergyPlacementMove,
} from '../../online/energy-placement.js';
import { describePublicInspection } from '../../online/inspection-summary.js';
import { describePublicRecovery, isRecoverySummary } from '../../online/recovery-summary.js';
import type { AiDecisionInput, AiSelection } from './protocol.js';
import { summarizeAiSelfResources } from './visible-resources.js';

export interface AiPublicObservation {
  readonly events: readonly PublicEvent[];
  readonly throughPublicSeq: number;
  readonly droppedEventCount: number;
}

type Resources = Pick<
  AiDecisionInput['state']['selfResources'],
  | 'activeEnergyCount'
  | 'stageHeartTotal'
  | 'stageHeartCounts'
  | 'activeMemberBladeTotal'
  | 'handLiveCount'
> & { readonly stageMemberCount: number; readonly handCardCount: number };

export interface AiAcceptedDecision {
  readonly turn: number;
  readonly purpose: AiDecisionInput['purpose'];
  readonly source: 'MODEL' | 'MECHANICAL' | 'FALLBACK';
  readonly actions: readonly string[];
  /** Historical identities, not reusable current hand cards or stage contributions. */
  readonly selectedCards: readonly Pick<
    ViewFrontCardInfo,
    'cardCode' | 'nameJp' | 'nameCn' | 'cardType' | 'cost' | 'score'
  >[];
  readonly effect?: AiDecisionInput['effect'];
  /** Command-level observations, not the ability's promised outcome or the model's rationale. */
  readonly resultSummary?: string;
  readonly resourcesBefore: Resources;
  readonly resourcesAfter?: Resources;
}

export interface AiDecisionContextInput {
  readonly recentDecisions: readonly AiAcceptedDecision[];
  readonly lastAction?: AiAcceptedDecision;
  readonly knownDeckTop?: {
    readonly frontInfo: ViewFrontCardInfo;
    readonly learnedAtPublicSeq: number;
  };
}

const resources = (value: AiDecisionInput['state']['selfResources']): Resources => ({
  activeEnergyCount: value.activeEnergyCount,
  stageHeartTotal: value.stageHeartTotal,
  stageHeartCounts: value.stageHeartCounts,
  activeMemberBladeTotal: value.activeMemberBladeTotal,
  handLiveCount: value.handLiveCount,
  stageMemberCount: value.stageMembers.length,
  handCardCount: value.handCards.length,
});

function describeObservedResult(
  before: Resources,
  after: Resources,
  events: readonly PublicEvent[],
  seat: Seat
) {
  const changes = [
    `舞台成员 ${before.stageMemberCount}→${after.stageMemberCount}`,
    `手牌 ${before.handCardCount}→${after.handCardCount}`,
    `手中 LIVE ${before.handLiveCount}→${after.handLiveCount}`,
    `活跃能量 ${before.activeEnergyCount}→${after.activeEnergyCount}`,
    `舞台 HEART ${before.stageHeartTotal}→${after.stageHeartTotal}`,
    `活跃 BLADE ${before.activeMemberBladeTotal}→${after.activeMemberBladeTotal}`,
  ];
  for (const group of groupEnergyPlacementMoves(events).slice(-4)) {
    const { sourceCard, sourceActionLabel } = group[0]!.energyPlacement;
    const detail = describeEnergyPlacement(group, (owner) => (owner === seat ? '我方' : '对方'));
    changes.push(`${sourceCard.cardCode} ${sourceActionLabel}效果，${detail}`);
  }
  const completed = events
    .filter(
      (event): event is Extract<PublicEvent, { type: 'CardEffectSummary' }> =>
        event.type === 'CardEffectSummary' && event.summaryStatus === 'COMPLETED'
    )
    .slice(-4)
    .map((event) => {
      const source = event.sourceCard?.cardCode ?? '来源未公开';
      if (event.draw) return `${source} ${describePublicDraw(event)}`;
      if (event.effectKind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND' && event.summaryId) {
        return `${source} ${describePublicInspection(event)}`;
      }
      if (isRecoverySummary(event)) {
        // 保留明确的实际回手数，避免将支付费用或独立的能量效果误读为获得手牌。
        const count = event.recoveredCards.length + event.hiddenRecoveredCardCount;
        return `${source} 回收结算完成：实际回手 ${count} 张。${describePublicRecovery(event)}`;
      }
      if (event.effectKind === 'DIRECT_MILL_TOP') {
        const refresh = event.refreshCount ? `，卡组刷新 ${event.refreshCount} 次` : '';
        return `${source} 从卡组顶累计向休息室移动 ${event.waitingRoomCardCount} 张${refresh}`;
      }
      const selected =
        event.selectedCards !== undefined || event.hiddenSelectedCardCount !== undefined
          ? `：实际选牌 ${(event.selectedCards?.length ?? 0) + (event.hiddenSelectedCardCount ?? 0)} 张`
          : '';
      return `${source} ${event.effectKind === 'ARRANGE_INSPECTED_DECK_TOP' ? '置顶' : '检视选牌'}结算完成${selected}`;
    });
  return `本次命令后：${changes.join('；')}${completed.length ? `。已完成卡效：${completed.join('；')}` : ''}`;
}

/** A bounded player memory. Only observed fronts/public movements and accepted selections enter it. */
export class AiDecisionContext {
  publicSeq = 0;
  private turn: number | null = null;
  private recentDecisions: AiAcceptedDecision[] = [];
  private lastAction: AiAcceptedDecision | undefined;
  private knownDeckTop: AiDecisionContextInput['knownDeckTop'];
  private previous: {
    mainDeckCount: number;
    objects: Record<string, ViewFrontCardInfo>;
    zones: Record<string, readonly (ViewFrontCardInfo | null)[]>;
  } | null = null;

  constructor(private readonly seat: Seat) {}

  observe(view: PlayerViewState, observation?: AiPublicObservation): void {
    this.startTurn(view.match.turnCount);
    const mainDeckCount = view.table.zones[`${this.seat}_MAIN_DECK`].count;
    if (observation) {
      const gap =
        observation.droppedEventCount > 0 || observation.throughPublicSeq < this.publicSeq;
      if (gap) {
        this.knownDeckTop = undefined;
        this.previous = null;
      }
      const events = observation.events.filter((event) => gap || event.seq > this.publicSeq);
      const resetDeck = events.some(
        (event) =>
          (event.type === 'DeckRefreshed' && event.ownerSeat === this.seat) ||
          (event.type === 'PlayerDeclared' &&
            event.actorSeat === this.seat &&
            (event.declarationType === 'MULLIGAN' || event.declarationType.includes('SHUFFLE')))
      );
      let observedDeckDelta = 0;
      for (const event of events) {
        if (event.type !== 'CardMovedPublic' && event.type !== 'CardRevealedAndMoved') continue;
        const fromDeck = event.from?.ownerSeat === this.seat && event.from.zone === 'MAIN_DECK';
        const toDeck = event.to?.ownerSeat === this.seat && event.to.zone === 'MAIN_DECK';
        const count = event.type === 'CardMovedPublic' ? (event.count ?? 1) : 1;
        observedDeckDelta += (toDeck ? count : 0) - (fromDeck ? count : 0);
        // Conservatively discard position knowledge on every own deck movement, including a draw.
        if (fromDeck || toDeck) this.knownDeckTop = undefined;
        if (!toDeck || event.to?.index !== 0 || resetDeck || gap) continue;
        if (event.type === 'CardMovedPublic' && (event.count ?? 1) !== 1) continue;
        let front = event.card ? this.previous?.objects[event.card.publicObjectId] : undefined;
        // A private inspection return need not expose card identity in the public log. Its source
        // index refers to the pre-command visible inspection, never to a facedown deck instance.
        if (!front && event.from?.ownerSeat === this.seat && event.from.index !== undefined) {
          front =
            this.previous?.zones[`${this.seat}_${event.from.zone}`]?.[event.from.index] ??
            undefined;
        }
        if (front) this.knownDeckTop = { frontInfo: front, learnedAtPublicSeq: event.seq };
      }
      if (resetDeck) this.knownDeckTop = undefined;
      // Hidden-to-hidden draws need not emit a public movement. A count mismatch proves
      // unaccounted deck movement, not the identity of the new top. Clear even a top learned
      // in this batch: the unreported movement may have happened after that return.
      if (this.previous && mainDeckCount !== this.previous.mainDeckCount + observedDeckDelta)
        this.knownDeckTop = undefined;
      this.publicSeq = observation.throughPublicSeq;
    } else if (this.previous && mainDeckCount !== this.previous.mainDeckCount) {
      this.knownDeckTop = undefined;
    }
    this.previous = {
      mainDeckCount,
      objects: Object.fromEntries(
        Object.entries(view.objects).flatMap(([id, card]) =>
          card.surface === 'FRONT' && card.frontInfo ? [[id, card.frontInfo]] : []
        )
      ),
      zones: Object.fromEntries(
        Object.entries(view.table.zones).map(([id, zone]) => [
          id,
          (zone.objectIds ?? []).map((oid) => {
            const card = view.objects[oid];
            return card?.surface === 'FRONT' ? (card.frontInfo ?? null) : null;
          }),
        ])
      ),
    };
    // Keep snapshots independent from callers and subsequent mutable test fixtures.
    this.previous = globalThis.structuredClone(this.previous);
  }

  accepted(
    input: AiDecisionInput,
    selection: AiSelection,
    source: AiAcceptedDecision['source'],
    after?: PlayerViewState,
    observation?: AiPublicObservation
  ): void {
    this.startTurn(input.state.turn);
    const refs = selection.kind === 'ACTION' ? [selection.actionRef] : selection.cardRefs;
    const selected = refs.map((ref) =>
      input.space.candidates.find((candidate) => candidate.ref === ref)!
    );
    const beforeResources = resources(input.state.selfResources);
    const afterResources = after
      ? resources(summarizeAiSelfResources(after, this.seat))
      : undefined;
    // A queue observation may overlap earlier events. Do not attribute an old/opponent result
    // to this command, or claim complete effect results across a public-event gap.
    const newOwnEvents =
      observation && observation.droppedEventCount === 0
        ? observation.events.filter(
            (event) =>
              event.seq > this.publicSeq &&
              event.seq <= observation.throughPublicSeq &&
              (isEnergyPlacementMove(event)
                ? event.energyPlacement.controllerSeat
                : event.actorSeat) === this.seat
          )
        : [];
    const action: AiAcceptedDecision = {
      turn: input.state.turn,
      purpose: input.purpose,
      source,
      actions:
        input.purpose === 'MULLIGAN'
          ? selected.length
            ? selected.map((candidate) => `换回卡组：${candidate.description.split('；')[0]}`)
            : ['起手换牌：全部保留']
          : selected.map((candidate) => candidate.description.split('；')[0]),
      selectedCards: selected.flatMap((candidate) => {
        const card = candidate.objectId
          ? input.state.objects[candidate.objectId]?.frontInfo
          : undefined;
        if (!card) return [];
        const { cardCode, nameJp, nameCn, cardType, cost, score } = card;
        return [{ cardCode, nameJp, nameCn, cardType, cost, score }];
      }),
      ...(input.effect ? { effect: input.effect } : {}),
      resourcesBefore: beforeResources,
      ...(afterResources
        ? {
            resourcesAfter: afterResources,
            resultSummary: describeObservedResult(
              beforeResources,
              afterResources,
              newOwnEvents,
              this.seat
            ),
          }
        : {}),
    };
    this.lastAction = globalThis.structuredClone(action);
    if (source !== 'MECHANICAL')
      this.recentDecisions = [...this.recentDecisions, this.lastAction].slice(-4);
  }

  input(turn: number): AiDecisionContextInput {
    this.startTurn(turn);
    return globalThis.structuredClone({
      recentDecisions: this.recentDecisions,
      ...(this.lastAction ? { lastAction: this.lastAction } : {}),
      ...(this.knownDeckTop ? { knownDeckTop: this.knownDeckTop } : {}),
    });
  }

  private startTurn(turn: number): void {
    if (this.turn !== turn) {
      this.turn = turn;
      this.recentDecisions = [];
      this.lastAction = undefined;
    }
  }
}
