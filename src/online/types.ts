import type { SolitaireBonusView } from '../shared/types/solitaire-member-bonus.js';
import type { BattleRulesetId } from '../domain/rules/battle-ruleset.js';
import type { HextechRulesVersion, HextechId, HextechRarity } from '../domain/hextech/catalog.js';
import {
  BladeHeartEffect,
  CardType,
  FaceState,
  GameEndReason,
  GameMode,
  HeartColor,
  OrientationState,
  type SlotPosition,
} from '../shared/types/enums.js';
import type { GameState } from '../domain/entities/game.js';
import type { HeartIcon } from '../domain/entities/card.js';
import type { ActivatedAbilityUiConfig } from '../application/card-effects/ability-definition-types.js';
import type { CardDefinedSpecialMemberPlayMode } from '../shared/rules/member-play-options.js';
import type { ManualOperationMode } from '../shared/types/manual-operation-mode.js';
import type { EntranceAssetId } from '../shared/card-entrance.js';

import type { LiveSongWindow } from '../shared/live-song.js';
export type Seat = 'FIRST' | 'SECOND';

export type UndoPolicy = 'NONE' | 'LOCAL_IMMEDIATE' | 'REMOTE_IMMEDIATE' | 'REMOTE_REQUEST';

export interface UndoRuntimeCaptureCursor {
  readonly publicSeq: number;
  readonly privateSeqBySeat: Readonly<Record<Seat, number>>;
  readonly auditSeq: number;
  readonly commandSeq: number;
  readonly gameEventSeq: number;
}

export interface UndoEntrySummary {
  readonly undoEntryId: string;
  readonly actorPlayerId: string;
  readonly actorSeat: Seat;
  readonly label: string;
  readonly boundaryKey: string;
  readonly createdAt: number;
  readonly beforeCommandSeq: number;
  readonly afterCommandSeq: number;
  readonly beforePublicSeq: number;
  readonly afterPublicSeq: number;
  readonly beforeGameEventSeq: number;
  readonly afterGameEventSeq: number;
  readonly beforeCaptureCursor: UndoRuntimeCaptureCursor;
  readonly afterCaptureCursor: UndoRuntimeCaptureCursor;
  readonly hasHumanOpponentReveal: boolean;
  readonly hasRandomOrShuffle: boolean;
  /** 首版远程撤销由服务层通过最新 undoEntryId、revision 与 pending 请求失效判断对手后续操作。 */
  readonly hasOpponentFollowup: boolean;
}

export interface UndoRequestView {
  readonly requestId: string;
  readonly requesterSeat: Seat;
  readonly targetUndoEntryId: string;
  readonly targetRevision: number;
  readonly summary: string;
  readonly expiresAt: string;
}

export interface UndoGrantView {
  readonly grantId: string;
  readonly requesterSeat: Seat;
  readonly grantorSeat: Seat;
  readonly boundaryKey: string;
  readonly expiresAt: string;
}

export interface OnlineUndoView {
  readonly policy: UndoPolicy;
  readonly canUndoNow: boolean;
  readonly disabledReason: string | null;
  readonly entry: UndoEntrySummary | null;
  readonly pendingRequest: UndoRequestView | null;
  readonly grant: UndoGrantView | null;
}

export interface ManualOperationModeRequestView {
  readonly requestId: string;
  readonly requesterSeat: Seat;
  readonly targetMode: 'FREE';
  readonly targetRevision: number;
  readonly expiresAt: string;
}

export interface ManualOperationModeView {
  readonly mode: ManualOperationMode;
  readonly canSwitchNow: boolean;
  readonly disabledReason: string | null;
  readonly pendingRequest: ManualOperationModeRequestView | null;
}

export interface RankedStallView {
  /** 当前唯一负责推进对局的席位。 */
  readonly responsibleSeat: Seat;
  /** 当前责任窗口开始时间，Unix 毫秒。 */
  readonly startedAt: number;
  /** 服务端权威操作超时截止时间，Unix 毫秒。 */
  readonly deadlineAt: number;
}

export type RankedForfeitCause = 'DISCONNECT_TIMEOUT' | 'STALL_TIMEOUT';

export type ViewerSurface = 'NONE' | 'BACK' | 'FRONT';

export type PublicEventSource = 'PLAYER' | 'SYSTEM';

export type PublicWindowType =
  'SERIAL_PRIORITY' | 'INSPECTION' | 'SIMULTANEOUS_COMMIT' | 'RESULT_ANIMATION' | 'SHARED_CONFIRM';

export type WindowStatus = 'OPENED' | 'UPDATED' | 'CLOSED';

export type ViewZoneKey = `${Seat}_${string}` | 'SHARED_RESOLUTION_ZONE';

export interface ViewWindowState {
  readonly windowType: PublicWindowType;
  readonly status: WindowStatus;
  readonly actingSeat?: Seat | null;
  readonly waitingSeats: readonly Seat[];
  readonly context?: Readonly<Record<string, unknown>>;
}

export interface HextechChoiceCard {
  readonly objectId: string;
  readonly frontInfo: ViewFrontCardInfo;
  readonly zone: string;
}
export interface HextechViewState {
  readonly restrictions?: readonly {
    readonly seat: Seat;
    readonly lockedColumns: readonly SlotPosition[];
    readonly firstLiveSlotMuted: boolean;
    readonly liveSlotGrayRequirementIncreases: readonly number[];
  }[];
  readonly abilities?: readonly {
    readonly instanceId: string;
    readonly selectionLabel: string;
    readonly min: number;
    readonly max: number;
    readonly candidates: readonly HextechChoiceCard[];
  }[];
  readonly pendingSearch?: {
    readonly instanceId: string;
    readonly ownerSeat: Seat;
    readonly requiredCount?: number;
    readonly candidates?: readonly HextechChoiceCard[];
  };
  readonly rulesVersion: HextechRulesVersion;
  readonly selection?: {
    readonly turn: number;
    readonly rarity: HextechRarity;
    readonly lockedSeats: readonly Seat[];
    readonly ownOffer?: {
      readonly selectedIndex?: number;
      readonly candidates: readonly {
        readonly definitionId: HextechId;
        readonly name: string;
        readonly rulesText: string;
        readonly rerolled: boolean;
      }[];
    };
  };
  readonly owned: readonly {
    readonly instanceId: string;
    readonly definitionId: HextechId;
    readonly ownerSeat: Seat;
    readonly name: string;
    readonly rarity: HextechRarity;
    readonly rulesText: string;
    readonly acquiredTurn: number;
    readonly statusText?: string;
    readonly usage?: {
      readonly limit: 'TURN' | 'MATCH';
      readonly used: boolean;
      readonly sharedTimings: boolean;
    };
  }[];
}

export interface MatchViewState {
  readonly solitaireBonus?: SolitaireBonusView;
  readonly rulesetId: BattleRulesetId;
  readonly hextech?: HextechViewState;
  readonly matchId: string;
  readonly viewerSeat: Seat;
  readonly participants: Readonly<Record<Seat, ViewParticipant>>;
  readonly turnCount: number;
  readonly phase: string;
  readonly subPhase: string;
  /** 当前规则意义上的先攻席位；可能与开局 FIRST 席位不同。 */
  readonly firstSeat: Seat;
  readonly activeSeat: Seat | null;
  readonly prioritySeat: Seat | null;
  readonly window: ViewWindowState | null;
  readonly liveResult?: LiveResultViewState;
  /** 对局结束后的公开结果；不会包含任何隐藏区域信息。 */
  readonly endInfo: MatchEndView | null;
  readonly undo?: OnlineUndoView;
  /** 当前投影必须显式携带权威操作模式。 */
  readonly manualOperation: ManualOperationModeView;
  /** Intentionally discloses the union of both decks' entrance identities, never owners/counts/order. */
  readonly entranceAssetIds?: readonly EntranceAssetId[];
  /** 公开登场演出的双方确认与截止时间。 */
  readonly entrance?: {
    readonly id: string;
    readonly objectIds: readonly string[];
    readonly waitingSeats: readonly Seat[];
    readonly deadlineAt: number;
    readonly setsushizuCannon?: {
      readonly sourceObjectId: string;
      readonly shizukuCode?: string;
      readonly energyCount: number;
    };
    readonly snowHalationSuccess?: { readonly scoreBonus: number; readonly afterglow?: true };
    readonly liveSong?: LiveSongWindow & { readonly subjectObjectIds: readonly (string | null)[] };
    readonly solitudeRain?: {
      readonly sourceObjectId: string;
      readonly targetObjectId: string;
      readonly convertedHeartCount: number;
      readonly scoreBonus: number;
    };
    readonly miraiReturn?: {
      readonly sourceObjectId: string;
      readonly ownerSeat: Seat;
      readonly members: readonly { readonly objectId: string; readonly cardCode: string }[];
      readonly targetMemberObjectIds: readonly string[];
    };
    readonly izumiReplay?: {
      readonly sourceObjectId: string;
      readonly targetObjectId: string;
      readonly ownerSeat: Seat;
      readonly slot: SlotPosition;
      readonly previousOrientation: OrientationState;
    };
    readonly bokuhikaSuccess?: {
      readonly sourceObjectId: string;
      readonly normalizedNames: readonly string[];
      readonly scoreBonus: number;
    };
    readonly shizukuRole?: {
      readonly hostObjectId: string;
      readonly sourceObjectId: string;
      readonly hearts: readonly HeartIcon[];
    };
    readonly rinaLiveSwap?: {
      readonly hostObjectId: string;
      readonly liveObjectId: string;
      /** The public face before returning to deck, or after entering LIVE. */
      readonly liveCardCode: string;
      readonly ownerSeat: Seat;
      readonly phase: 'RETURN' | 'PLACE';
      readonly liveIndex: number;
    };
    readonly honokaMemory?: {
      readonly sourceObjectId: string;
      readonly memoryObjectIds: readonly string[];
      readonly part: 'rewards';
      readonly scoreGranted: boolean;
      readonly heartGranted: boolean;
      readonly recoveryReady: boolean;
    };
    readonly abilityTransfer?: {
      readonly hostObjectId: string;
      readonly sourceObjectId: string;
      readonly abilityId: string;
      readonly afterDiscard: boolean;
    };
    readonly kahoRelays?: readonly {
      readonly objectId: string;
      readonly source: {
        readonly objectId: string;
        readonly slot: SlotPosition;
        readonly orientation: OrientationState;
      };
    }[];
    /** Public waiting-room faces before the shuffle, never the resulting deck order. */
    readonly waitingRoomReturns?: readonly {
      readonly objectId: string;
      readonly ownerSeat: Seat;
      readonly members: readonly { readonly objectId: string; readonly cardCode: string }[];
    }[];
    /** Public stage replacements from this entry, present only for actual double relays. */
    readonly doubleRelays?: readonly {
      readonly objectId: string;
      readonly sources: readonly {
        readonly objectId: string;
        readonly slot: SlotPosition;
        readonly orientation: OrientationState;
      }[];
    }[];
  };
  /** 仅排位对局在能够唯一归责时存在；不包含任何隐藏窗口内容。 */
  readonly rankedStall?: RankedStallView;
  readonly seq: number;
}

export interface MatchEndView {
  readonly reason: GameEndReason;
  readonly winnerSeat: Seat | null;
  readonly loserSeat: Seat | null;
  /** 排位服务端判负的真实原因；主动认输和非排位终局不携带。 */
  readonly rankedForfeitCause?: RankedForfeitCause;
}

export interface ViewParticipant {
  readonly id: string;
  readonly name: string;
}

export interface LiveResultViewState {
  readonly scores: Readonly<Record<Seat, number>>;
  readonly scoreModifiers: Readonly<Record<Seat, number>>;
  readonly heartBonuses: Readonly<Record<Seat, readonly HeartIcon[]>>;
  /** Effective markers for current publicly revealed cheer objects only. Keys are public object IDs. */
  readonly effectiveCheerBladeHearts: Readonly<Record<string, readonly ViewBladeHeartItem[]>>;
  /** Actual grant provenance for currently public cheer objects only; no private source identity. */
  readonly cheerBladeHeartGrantAbilityIds?: Readonly<Record<string, string>>;
  readonly cheerHeartColorReplacements: Readonly<
    Record<
      Seat,
      {
        readonly fromColors: readonly HeartColor[];
        readonly toColor: HeartColor;
      } | null
    >
  >;
  /** 当前仅投影无色/All 必要 Heart 减少；彩色/增加修正应升级为 modifier 列表 */
  readonly requirementReductions: Readonly<Record<string, number>>;
  readonly requirementModifiers: Readonly<
    Record<
      string,
      readonly {
        color: HeartColor;
        countDelta: number;
        clearGeneric?: true;
        addToEachRequiredColor?: number;
      }[]
    >
  >;
  readonly liveCardScoreModifiers: Readonly<Record<string, number>>;
  readonly winnerSeats: readonly Seat[];
  readonly confirmedSeats: readonly Seat[];
  readonly successLiveSelection?: {
    readonly waitingSeat: Seat | null;
    readonly candidateObjectIds: readonly string[];
    readonly canSkipToWaitingRoom: boolean;
  } | null;
}

export interface ViewZoneState {
  readonly zone: string;
  readonly ownerSeat?: Seat;
  readonly count: number;
  readonly ordered: boolean;
  readonly objectIds?: readonly string[];
  readonly slotMap?: Readonly<Record<string, string | null>>;
  readonly overlays?: Readonly<Record<string, readonly string[]>>;
  /** 每个槽位主成员下方由卡牌效果堆叠的成员卡 ID */
  readonly memberBelow?: Readonly<Record<string, readonly string[]>>;
}

export interface ViewHeartIcon {
  readonly color: HeartColor;
  readonly count: number;
}

export interface ViewMemberModifierDelta {
  readonly costDelta?: number;
  readonly bladeDelta?: number;
  readonly heartDeltas?: readonly ViewHeartIcon[];
}

export interface ViewBladeHeartItem {
  readonly effect: BladeHeartEffect;
  readonly heartColor?: HeartColor;
}

export interface ViewHeartRequirement {
  readonly colorRequirements: Readonly<Partial<Record<HeartColor, number>>>;
  readonly totalRequired: number;
}

export interface TableViewState {
  readonly zones: Readonly<Record<ViewZoneKey, ViewZoneState>>;
}

export interface ViewFrontCardInfo {
  readonly cardCode: string;
  readonly nameJp?: string;
  readonly nameCn?: string;
  readonly cardType: CardType;
  readonly cost?: number;
  /** Printed outside the stage; effective for a stage member, filtered for the viewer. */
  readonly blade?: number;
  readonly score?: number;
  readonly requiredHearts?: ViewHeartRequirement;
  readonly hearts?: readonly ViewHeartIcon[];
  readonly modifierDelta?: ViewMemberModifierDelta;
  readonly bladeHearts?: readonly ViewBladeHeartItem[];
  readonly cardTextJp?: string;
  readonly cardTextCn?: string;
}

export interface ViewCardObject {
  readonly abilitiesSuppressed?: boolean;
  readonly publicObjectId: string;
  readonly ownerSeat: Seat;
  readonly controllerSeat: Seat;
  readonly cardType?: CardType;
  readonly surface: ViewerSurface;
  readonly orientation?: OrientationState;
  readonly faceState?: FaceState;
  readonly publiclyRevealed?: boolean;
  readonly judgmentResult?: boolean;
  readonly enteredStageThisTurn?: boolean;
  readonly skipsNextActivePhase?: boolean;
  readonly frontInfo?: ViewFrontCardInfo;
  readonly activatedAbilityUiConfig?: ActivatedAbilityUiConfig;
  readonly activatedAbilityUiConfigs?: readonly ActivatedAbilityUiConfig[];
  /** Viewer-owned stage member still has at least one currently available per-turn activated use. */
  readonly hasRemainingLimitedActivatedAbility?: boolean;
  /** Public stage member currently retains an earned ON_ENTER ability for this LIVE. */
  readonly hasTemporaryOnEnterAbility?: boolean;
  /** Current printed HEART replacement from Shizuku; derived, never persisted separately. */
  readonly hasTemporaryHeartRole?: boolean;
  /** Public prohibition of a possessed native/granted stage activated ability. */
  readonly activatedAbilityProhibition?: 'SERAS_LOW_COST' | 'DARK_HEXTECH';
  /** Public, derived self-protection from opponent WAITING effects; not general immunity. */
  readonly opponentWaitProtection?: 'IZUMI_EDELNOTE';
  /** Conditional +1 relay reduction into μ’s, derived from own stage and WAITING state. */
  readonly kotoriMuseRelayBonus?: boolean;
  /** Effective public continuous bonuses only. No hand or pending selection identities. */
  readonly grantsHimeBlade?: boolean;
  readonly hasIzumiTrio?: boolean;
  /** Public Ai HEART contributions to this stage member, derived from live modifiers. */
  readonly aiHeartLinks?: readonly {
    readonly sourceObjectId: string;
    readonly incarnation: string;
  }[];
  /** Nico's public, derived number of distinct effective costs below this stage incarnation. */
  readonly nicoEvidence?: {
    readonly costKinds: number;
    readonly incarnation: string;
  };
}

export interface ViewCommandScope {
  readonly zoneKeys?: readonly ViewZoneKey[];
  readonly objectIds?: readonly string[];
}

/**
 * 联机服务端投影的窄时间门禁。
 *
 * `availableAfterMs` 是生成当前 snapshot 时的剩余时间，客户端只用它
 * 驱动显示和本地倒计时；命令能否执行始终由服务端再次校验。
 */
export interface ViewCommandTimeGateAvailability {
  readonly kind: 'TIME_GATE';
  readonly windowKey: string;
  readonly availableAfterMs: number;
}

export interface ViewCommandHint {
  readonly command: string;
  readonly enabled: boolean;
  readonly reason?: string;
  readonly scope?: ViewCommandScope;
  readonly params?: Readonly<Record<string, unknown>>;
  readonly availability?: ViewCommandTimeGateAvailability;
}

export interface PermissionViewState {
  readonly availableCommands: readonly ViewCommandHint[];
}

export interface UiHintViewState {
  /** GameSession 规则自动化策略；不是桌面 UI 场景或权威来源。 */
  readonly gameMode: GameMode;
}

export interface PlayerViewState {
  readonly match: MatchViewState;
  readonly table: TableViewState;
  readonly objects: Readonly<Record<string, ViewCardObject>>;
  readonly permissions: PermissionViewState;
  readonly activeEffect?: ActiveEffectViewState | null;
  readonly pendingCostPayment?: PendingCostPaymentViewState | null;
  readonly pendingSpecialMemberPlay?: PendingSpecialMemberPlayViewState | null;
  readonly uiHints?: UiHintViewState;
}

export interface ActiveEffectViewState {
  readonly id: string;
  readonly abilityId: string;
  readonly sourceObjectId?: string;
  readonly sourceHextechInstanceId?: string;
  /** 来源曾公开时由服务端保留的展示编号；不改变来源对象当前牌区的可见性。 */
  readonly sourceCardDisplayCode?: string;
  readonly controllerSeat: Seat | null;
  readonly effectText: string;
  readonly stepId: string;
  readonly stepText: string;
  readonly waitingSeat: Seat | null;
  readonly revealedObjectIds?: readonly string[];
  /** 休息室选卡公共展示的服务端权威截止时间。 */
  readonly publicCardSelectionAutoAdvanceAt?: number;
  /** 投影时按服务端时钟计算的剩余展示时长。 */
  readonly publicCardSelectionAutoAdvanceAfterMs?: number;
  readonly publicCardSelectionOrdered?: boolean;
  /** 效果选项公开展示的服务端权威截止时间。 */
  readonly publicEffectChoiceAutoAdvanceAt?: number;
  /** 投影时按服务端时钟计算的效果选项剩余展示时长。 */
  readonly publicEffectChoiceAutoAdvanceAfterMs?: number;
  /** 通用公开卡牌展示的服务端权威截止时间。 */
  readonly publicRevealAutoAdvanceAt?: number;
  /** 通用公开卡牌展示实例的唯一代数。 */
  readonly publicRevealGeneration?: string;
  /** 投影时按服务端时钟计算的通用公开卡牌剩余展示时长。 */
  readonly publicRevealAutoAdvanceAfterMs?: number;
  readonly inspectionObjectIds?: readonly string[];
  readonly selectableObjectIds?: readonly string[];
  /** 候选对象只以匿名牌背展示，不含可关联到真实卡牌实例的对象 ID。 */
  readonly selectableObjectsFaceDown?: boolean;
  readonly selectableObjectMode?: 'SINGLE' | 'ORDERED_MULTI';
  readonly minSelectableObjects?: number;
  readonly maxSelectableObjects?: number;
  /** 精确单选步骤是否在点击卡牌后立即提交。 */
  readonly autoSubmitSingleSelection?: boolean;
  readonly selectableSlots?: readonly string[];
  readonly selectableOptions?: readonly { readonly id: string; readonly label: string }[];
  /** 当前等待玩家的通用选项建议初值，允许改选并须显式确认。 */
  readonly defaultSelectedOptionId?: string;
  readonly effectChoice?: {
    readonly mode: 'SINGLE' | 'MULTI';
    readonly options: readonly {
      readonly id: string;
      readonly text: string;
      /** 动态合法性只投影给当前等待操作的玩家。 */
      readonly selectable?: boolean;
    }[];
    readonly minSelections: number;
    readonly maxSelections: number;
    readonly publicConfirmation: true;
    readonly selectedOptionIds?: readonly string[];
  };
  readonly stageFormation?: {
    readonly playerSeat: Seat | null;
    readonly slots: readonly {
      readonly slot: string;
      readonly cardId: string | null;
      readonly objectId: string | null;
      readonly originalSlot: string;
      readonly energyBelowCount: number;
      readonly memberBelowCount: number;
    }[];
  };
  readonly numericInput?: {
    readonly min?: number;
    readonly max?: number;
    readonly integerOnly?: boolean;
    readonly label?: string;
    readonly placeholder?: string;
    readonly confirmLabel?: string;
  };
  readonly selectionLabel?: string;
  readonly confirmSelectionLabel?: string;
  readonly canResolveInOrder?: boolean;
  readonly canSkipSelection?: boolean;
  readonly skipSelectionLabel?: string;
}

export interface PendingCostPaymentViewState {
  readonly id: string;
  readonly source: string;
  readonly sourceObjectId: string;
  readonly playerSeat: Seat | null;
  readonly targetSlot?: string;
  readonly baseCost: number;
  readonly finalEnergyCost: number;
  readonly relayDiscount: number;
  readonly replacedMemberObjectId: string | null;
  readonly payableEnergyObjectIds: readonly string[];
  readonly explanation?: string;
}

export interface PendingSpecialMemberPlayViewState {
  readonly id: string;
  readonly playerSeat: Seat | null;
  readonly waiting: true;
  readonly mode?: CardDefinedSpecialMemberPlayMode;
  readonly sourceObjectId?: string;
  readonly targetSlot?: string;
  readonly candidateObjectIds?: readonly string[];
  readonly minSelectableObjects?: number;
  readonly maxSelectableObjects?: number;
  readonly stepText?: string;
  readonly selectionLabel?: string;
  readonly confirmSelectionLabel?: string;
}

export interface PublicCardInfo {
  readonly publicObjectId: string;
  readonly cardCode: string;
}

export interface PublicZoneRef {
  readonly zone: string;
  readonly ownerSeat?: Seat;
  readonly slot?: string;
  readonly index?: number;
  readonly overlayIndex?: number;
}

export interface PrivateEvent {
  readonly type: string;
  readonly eventId: string;
  readonly matchId: string;
  readonly seq: number;
  readonly timestamp: number;
  readonly seat: Seat;
  readonly relatedPublicSeq: number;
  readonly payload?: unknown;
}

export interface SealedAuditRecord {
  readonly type: string;
  readonly recordId: string;
  readonly matchId: string;
  readonly seq: number;
  readonly timestamp: number;
  readonly actorSeat?: Seat;
  readonly relatedPublicSeq: number;
  readonly payload?: unknown;
}

export interface MatchCommandRecord {
  readonly recordId: string;
  readonly matchId: string;
  readonly seq: number;
  readonly timestamp: number;
  readonly playerId: string;
  readonly actorSeat?: Seat;
  readonly commandType: string;
  readonly payload?: unknown;
  readonly idempotencyKey?: string;
  readonly status: 'ACCEPTED' | 'REJECTED';
  readonly resultingPublicSeq: number;
  readonly error?: string;
}

export interface MatchSnapshotSummary {
  readonly matchId: string;
  readonly publicSeq: number;
  readonly createdAt: number;
}

export interface PlayerRecoveryFrame {
  readonly matchId: string;
  readonly viewerSeat: Seat;
  readonly snapshotPublicSeq: number;
  readonly currentPublicSeq: number;
  readonly playerViewState: PlayerViewState;
  readonly publicEvents: readonly PublicEvent[];
  readonly privateEvents: readonly PrivateEvent[];
}

export interface AuthoritativeRecoveryFrame {
  readonly matchId: string;
  readonly snapshotPublicSeq: number;
  readonly currentPublicSeq: number;
  readonly gameState: GameState;
  readonly publicEvents: readonly PublicEvent[];
  readonly sealedAudit: readonly SealedAuditRecord[];
  readonly commandLog: readonly MatchCommandRecord[];
}

export interface BasePublicEvent {
  readonly type: string;
  readonly eventId: string;
  readonly matchId: string;
  readonly seq: number;
  readonly timestamp: number;
  readonly source: PublicEventSource;
  readonly actorSeat?: Seat;
}

export interface PhaseStartedPublicEvent extends BasePublicEvent {
  readonly type: 'PhaseStarted';
  readonly phase: string;
  readonly activeSeat: Seat | null;
  /** 仅在本回合首个活跃阶段标记。 */
  readonly turnStart?: number;
  /** 仅在权威终局时记录结果，成功 LIVE 张数与当轮得分相互独立。 */
  readonly matchResult?: {
    readonly turn: number;
    readonly reason: GameEndReason;
    readonly winnerSeat: Seat | null;
    readonly successCounts: Readonly<Record<Seat, number>>;
  };
}

export interface SubPhaseStartedPublicEvent extends BasePublicEvent {
  readonly type: 'SubPhaseStarted';
  readonly subPhase: string;
  readonly activeSeat: Seat | null;
}

export interface WindowStatusChangedPublicEvent extends BasePublicEvent {
  readonly type: 'WindowStatusChanged';
  readonly windowType: PublicWindowType | null;
  readonly status: WindowStatus;
  readonly actingSeat: Seat | null;
  readonly waitingSeats: readonly Seat[];
  readonly window: ViewWindowState | null;
}

export interface PlayerDeclaredPublicEvent extends BasePublicEvent {
  readonly type: 'PlayerDeclared';
  readonly declarationType: string;
  /** 起动费用已实际支付的能量张数，不含能量实体标识。 */
  readonly paidEnergyCount?: number;
  readonly publicValue?: string | number | boolean | null;
  /** 本次确认使双方得分全部确定时才投影。 */
  readonly liveScore?: {
    readonly turn: number;
    readonly scores: Readonly<Record<Seat, number>>;
  };
}

export interface PublicMoveSource {
  readonly sourceCard: PublicCardInfo;
  readonly controllerSeat: Seat;
  readonly sourceActionLabel: CardEffectSummarySourceActionLabel;
}

export interface CardMovedPublicEvent extends BasePublicEvent {
  readonly type: 'CardMovedPublic';
  /** 从本方 LIVE 区实际放入成功区后的公开张数，不表示胜负。 */
  readonly successLiveCount?: number;
  /** 关联检视效果的公开费用、检视数量与去向。不能用真实卡片标识替代。 */
  readonly inspectionSummaryId?: string;
  /** 同一次公开移动共享，不含私密顺序或内部结算编号。 */
  readonly movementBatchId?: string;
  /** 只说明这笔放置的来源。获得能量的玩家由 to.ownerSeat 给出。 */
  readonly energyPlacement?: PublicMoveSource & {
    readonly orientation: OrientationState;
  };
  /** 只说明移动的性质和目的地，不公开选择顺序、洗切结果或插入下标。 */
  readonly deckReturn?: PublicMoveSource & {
    readonly role: 'COST' | 'EFFECT' | 'SPECIAL_PLAY';
    readonly destination: 'TOP' | 'BOTTOM' | 'SHUFFLED_BOTTOM' | 'POSITION';
  };
  readonly card?: PublicCardInfo;
  readonly from?: PublicZoneRef;
  readonly to?: PublicZoneRef;
  readonly count?: number;
  readonly reason?: string;
}

export interface CardsInspectedSummaryPublicEvent extends BasePublicEvent {
  readonly type: 'CardsInspectedSummary';
  readonly sourceZone: string;
  readonly ownerSeat?: Seat;
  readonly count: number;
}

export interface CardRevealedPublicEvent extends BasePublicEvent {
  readonly type: 'CardRevealed';
  readonly card: PublicCardInfo;
  readonly from?: PublicZoneRef;
  readonly reason?: string;
}

export interface CardRevealedAndMovedPublicEvent extends BasePublicEvent {
  readonly type: 'CardRevealedAndMoved';
  /** 同次弃牌或同次直接堆顶的公开移动共享，各批次相互独立。 */
  readonly movementBatchId?: string;
  readonly card: PublicCardInfo;
  readonly from?: PublicZoneRef;
  readonly to?: PublicZoneRef;
  readonly reason?: string;
}

export interface DeckRefreshedPublicEvent extends BasePublicEvent {
  readonly type: 'DeckRefreshed';
  readonly ownerSeat: Seat;
  readonly movedCount: number;
  readonly mainDeckCountAfter: number;
}

export interface HextechSelectionStartedPublicEvent extends BasePublicEvent {
  readonly type: 'HextechSelectionStarted';
  readonly turn: number;
  readonly rarity: HextechRarity;
}

export interface HextechAcquiredPublicEvent extends BasePublicEvent {
  readonly type: 'HextechAcquired';
  readonly ownerSeat: Seat;
  readonly instanceId: string;
  readonly definitionId: HextechId;
  readonly name: string;
  readonly rulesText: string;
}

export type CardEffectSummaryKind =
  | 'DRAW'
  | 'DRAW_THEN_DISCARD'
  | 'DIRECT_MILL_TOP'
  | 'RECOVER_FROM_WAITING_ROOM'
  | 'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM'
  | 'DISCARD_LOOK_TOP_SELECT_TO_HAND'
  | 'ARRANGE_INSPECTED_DECK_TOP';
export type CardEffectSummaryStatus = 'STARTED' | 'COMPLETED';
export type RecoveryOutcome = 'RECOVERED' | 'DECLINED' | 'NO_TARGET' | 'TARGET_INVALID';
/** 记录规则实际采用的值，成功区的效果计数和分数可能与卡面合计不同。 */
export type EnergyActivationBasis =
  | { readonly kind: 'SUCCESS_SCORE'; readonly score: number; readonly threshold: number }
  | {
      readonly kind: 'RECOVERED_LIVE_SCORE';
      readonly group: string;
      readonly matchesGroup: boolean;
      readonly score: number | null;
      readonly threshold: number;
    }
  | { readonly kind: 'SUCCESS_GROUP_COUNT'; readonly group: string; readonly count: number };

export interface PublicEnergyActivation {
  readonly basis: EnergyActivationBasis;
  readonly conditionMet: boolean;
  /** 条件成立后，尚未受待机能量数量限制时的张数。 */
  readonly requestedCount: number;
  readonly actualCount: number;
}

export type CardEffectSummarySourceActionLabel =
  '登场' | '离场' | '起动' | 'LIVE开始' | 'LIVE成功' | '卡组刷新' | '转为待机' | '自动';

/** 抽牌本身只公开数量。后续弃牌是效果结果，和发动费用分别记录。 */
export interface PublicDrawSummary {
  readonly requestedCount: number;
  readonly actualCount: number;
  readonly energyCost?: {
    readonly kind: 'TAP_ACTIVE_ENERGY' | 'RETURN_ENERGY';
    readonly count: number;
  };
  readonly discard?: {
    readonly requestedCount: number;
    readonly actualCount: number;
    readonly cards: readonly PublicCardInfo[];
  };
}

export interface CardEffectSummaryPublicEvent extends BasePublicEvent {
  readonly type: 'CardEffectSummary';
  readonly abilityId: string;
  readonly effectKind: CardEffectSummaryKind;
  readonly summaryStatus: CardEffectSummaryStatus;
  /** 同一次多步骤结算的开始和完成共用，不含来源实例、候选或手牌标识。 */
  readonly summaryId?: string;
  readonly draw?: PublicDrawSummary;
  readonly sourceCard?: PublicCardInfo;
  readonly sourceHidden?: boolean;
  readonly sourceActionLabel?: CardEffectSummarySourceActionLabel;
  readonly sourceOrientationCost?: 'WAITING';
  readonly sourceCost?: {
    readonly kind: 'SEND_SOURCE_MEMBER_TO_WAITING_ROOM';
    readonly movementBatchId: string;
  };
  readonly energyActivation?: PublicEnergyActivation;
  /** 仅在回收结算完成后提供。公开展示选中的卡尚不代表已回到手牌。 */
  readonly recoveryOutcome?: RecoveryOutcome;
  readonly recoveredCards: readonly PublicCardInfo[];
  readonly hiddenRecoveredCardCount: number;
  readonly noRecoveredCards: boolean;
  readonly discardedCostCards?: readonly PublicCardInfo[];
  readonly hiddenDiscardedCostCardCount?: number;
  readonly inspectSourceZone?: string;
  readonly activationCostWaived?: boolean;
  readonly requestedInspectCount?: number;
  readonly actualInspectedCount?: number;
  readonly selectedCards?: readonly PublicCardInfo[];
  readonly hiddenSelectedCardCount?: number;
  readonly noSelectedCards?: boolean;
  readonly waitingRoomCardCount?: number;
  /** 关联原始移动。批次内仅折叠摘要所覆盖的方向和对象。 */
  readonly movementBatchId?: string;
  readonly requestedMillCount?: number;
  readonly refreshCount?: number;
  /** 按首次移动顺序列出已公开的不同实例。实际移动次数见 waitingRoomCardCount。 */
  readonly milledCards?: readonly PublicCardInfo[];
}

/** Public member/LIVE numerical changes for non-blocking presentation. */
export type EffectFeedbackChange =
  | { readonly kind: 'HEART' | 'REQUIREMENT'; readonly color: HeartColor; readonly delta: number }
  | { readonly kind: 'BLADE' | 'SCORE' | 'COST'; readonly delta: number };

export interface EffectFeedbackTarget {
  readonly objectId?: string;
  readonly zoneKey: ViewZoneKey;
  readonly changes: readonly EffectFeedbackChange[];
}

/** Public results that a numerical delta cannot identify. Never include hidden cards,
 * a pending choice, ability payloads or private sequence IDs. */
export type PublicFieldAction =
  | {
      readonly kind: 'REVEAL_MATCHES';
      readonly color: HeartColor;
      readonly matches: readonly boolean[];
    }
  | {
      readonly kind: 'MILL_MATCHES';
      readonly publicRevealGeneration: string;
      readonly matches: readonly boolean[];
    }
  | {
      readonly kind: 'INVOKE_ON_ENTER';
      readonly memberObjectId: string;
      readonly fromObjectId?: string;
    }
  | { readonly kind: 'ACTIVATE_ENERGY'; readonly objectIds: readonly string[] }
  | { readonly kind: 'WAIT_MEMBER' }
  | { readonly kind: 'WAIT_OPPONENT'; readonly objectId: string }
  | {
      readonly kind: 'WINTER_RETURN';
      readonly liveObjectId: string;
      readonly objectIds: readonly string[];
    };

export interface EffectFeedbackPublicEvent extends BasePublicEvent {
  readonly type: 'EffectFeedback';
  readonly mode: 'APPLIED' | 'UPDATE';
  readonly sourceObjectId?: string;
  readonly targets: readonly EffectFeedbackTarget[];
  readonly fieldAction?: PublicFieldAction;
}

export type PublicEvent =
  | HextechSelectionStartedPublicEvent
  | HextechAcquiredPublicEvent
  | EffectFeedbackPublicEvent
  | PhaseStartedPublicEvent
  | SubPhaseStartedPublicEvent
  | WindowStatusChangedPublicEvent
  | PlayerDeclaredPublicEvent
  | CardMovedPublicEvent
  | CardsInspectedSummaryPublicEvent
  | CardRevealedPublicEvent
  | CardRevealedAndMovedPublicEvent
  | DeckRefreshedPublicEvent
  | CardEffectSummaryPublicEvent;

export type PublicEventDraft =
  | Omit<HextechSelectionStartedPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<HextechAcquiredPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<EffectFeedbackPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<PhaseStartedPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<SubPhaseStartedPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<WindowStatusChangedPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<PlayerDeclaredPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<CardMovedPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<CardsInspectedSummaryPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<CardRevealedPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<CardRevealedAndMovedPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<DeckRefreshedPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>
  | Omit<CardEffectSummaryPublicEvent, 'eventId' | 'matchId' | 'seq' | 'timestamp'>;

export type PrivateEventDraft = Omit<
  PrivateEvent,
  'eventId' | 'matchId' | 'seq' | 'timestamp' | 'seat' | 'relatedPublicSeq'
>;

export type SealedAuditRecordDraft = Omit<
  SealedAuditRecord,
  'recordId' | 'matchId' | 'seq' | 'timestamp' | 'relatedPublicSeq'
>;
