import {
  finishPendingSolitaireBonuses,
  setSolitaireBonus,
  validateSolitaireBonus,
} from './solitaire-member-bonus.js';
import { continueHextechAcquisitions } from './hextech/acquire.js';
import { hasPendingHextechInput } from '../domain/hextech/state.js';
import { validateHextechAbilityCommand, applyHextechAbilityCommand } from './hextech/abilities.js';
import { getCurrentTurnSetLiveEntryEventId } from './effects/current-turn-live-zone-entries.js';
import type { BattleRulesetId } from '../domain/rules/battle-ruleset.js';
import {
  getHextechDefinition,
  HEXTECH_RULES_VERSION,
  hextechRulesVersion,
  isHextechInPool,
  type HextechPool,
} from '../domain/hextech/catalog.js';
import { assertValidHextechState, type InitialHextechSetup } from '../domain/hextech/state.js';
import { validateInitialHextechSetup } from './hextech/acquire.js';
import { applyHextechCommand, validateHextechCommand } from './hextech/selection.js';
import { secureRandomInt } from '../shared/random-source.js';
/**
 * 游戏会话管理
 *
 * 充当服务器角色，维护权威游戏状态，处理动作并自动推进阶段。
 * 为每个玩家提供独立的联机视图读取接口。
 *
 * 支持 GameMode 规则自动化策略：
 * - DEBUG: 完整双人流程，不自动处理对手流程
 * - SOLITAIRE: 对墙打策略，系统自动处理对手无输入流程
 */

import { captureCardEntrance } from './card-entrance.js';
import { projectDeckReturns } from './public-deck-return.js';
import { projectEnergyPlacementMoves } from './public-energy-placement.js';
import { projectInspection, type InspectionProjection } from './public-inspection-summary.js';
import {
  getSuccessLiveCount,
  projectPhaseMilestones,
  projectScoreConfirmation,
} from './public-live-result.js';
import {
  attachPublicMovementBatch,
  projectAbilityDeclaration,
  projectMovementSummary,
  type MovementProjection,
  type CardEffectSummaryDraft,
} from './public-movement-summary.js';
import { buildEffectFeedbackEvents } from '../online/effect-feedback.js';
import {
  ENTRANCE_WAIT_LIMIT_MS,
  DOUBLE_RELAY_ENTRANCE_EXTRA_MS,
  WAITING_RETURN_ENTRANCE_EXTRA_MS,
  KAHO_RELAY_ENTRANCE_EXTRA_MS,
  IZUMI_REPLAY_ENTRANCE_EXTRA_MS,
} from '../shared/card-entrance.js';
import { GameService, type DeckConfig, type GameOperationResult } from './game-service.js';
import { PhaseManager } from './phase-manager.js';
import {
  isOwnDeskFreeDragCommand,
  isOwnDeskFreeDragWindow,
  isResultSuccessEffectSubPhase,
} from './command-availability.js';
import { getModeAutomationPolicy, type ModeAutomationStep } from './mode-automation.js';
import { resolveSolitaireOpponentEffectCommandForExecution } from './solitaire-effect-automation.js';
import {
  applyAuthoritativeManualOperationModeToCommand,
  getManualOperationMode,
  getManualOperationModeSwitchBlockedReason,
} from './manual-operation-mode.js';
import {
  getPlayerCommandPolicyDecision,
  getRulesModeConfirmStepBlockedReason,
} from './player-command-policy.js';
import {
  CardType,
  FaceState,
  GamePhase,
  GameMode,
  GameEndReason,
  OrientationState,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../shared/types/enums.js';
import type { ManualOperationMode } from '../shared/types/manual-operation-mode.js';
import type { RandomIntegerSource } from '../shared/random-source.js';
import { resolveBlindCardSelectionToken } from '../shared/utils/blind-card-selection.js';
import type {
  GameEventLogEntry,
  GameState,
  InspectionContextState,
} from '../domain/entities/game.js';
import {
  GAME_CONFIG,
  addAction,
  getActivePlayer,
  getLiveSetCardIdsForPlayer,
  getLiveSetCardLimitForPlayer,
  getPlayerById,
  hasPendingAbilityOrChoice,
  setLiveSetCardIdsForPlayer,
  markGameEnded,
  updatePlayer,
} from '../domain/entities/game.js';
import {
  isPlayerActive,
  getActivePlayerId as getActivePlayerIdFromConfig,
} from '../shared/phase-config/index.js';
import { GameActionType, type GameAction } from './actions.js';
import {
  createMulliganAction,
  createEndPhaseAction,
  createConfirmSubPhaseAction,
  createConfirmJudgmentAction,
  createManualMoveCardAction,
  createPlayMemberAction,
  createConfirmScoreAction,
  createPerformCheerAction,
  createSelectSuccessCardAction,
  createSetLiveCardAction,
  createTapEnergyAction,
  createTapMemberAction,
} from './actions.js';
import {
  buildViewWindowState,
  createPublicObjectId,
  getSeatByPlayerIndex,
  getSeatForPlayer,
  getWindowSignature,
  projectPlayerViewState,
} from '../online/projector.js';
import { fromTransport, toTransport } from '../online/serde.js';
import {
  isZoneCardPublicFront,
  isZonePubliclyObservable,
  isZoneStrictPublicTableMove,
} from '../online/visibility.js';
import type {
  AuthoritativeRecoveryFrame,
  MatchCommandRecord,
  MatchSnapshotSummary,
  PlayerViewState,
  PlayerRecoveryFrame,
  PrivateEvent,
  PrivateEventDraft,
  PublicCardInfo,
  PublicEvent,
  PublicEventDraft,
  PublicEventSource,
  PublicZoneRef,
  SealedAuditRecord,
  SealedAuditRecordDraft,
  Seat,
  OnlineUndoView,
  UndoEntrySummary,
  UndoPolicy,
  UndoRuntimeCaptureCursor,
  WindowStatus,
  CardEffectSummaryKind,
  CardEffectSummarySourceActionLabel,
  CardEffectSummaryStatus,
} from '../online/types.js';
import type {
  GameCommand,
  MulliganCommand,
  SetLiveCardCommand,
  UnsetLiveCardCommand,
  TapMemberCommand,
  TapEnergyCommand,
  EndPhaseCommand,
  OpenInspectionCommand,
  RevealCheerCardCommand,
  RevealInspectedCardCommand,
  MoveInspectedCardToZoneCommand,
  MoveInspectedCardToTopCommand,
  MoveInspectedCardToBottomCommand,
  MoveCardToInspectionCommand,
  ReorderInspectedCardCommand,
  FinishInspectionWithArrangementCommand,
  MoveResolutionCardToZoneCommand,
  MoveTableCardCommand,
  MoveMemberToSlotCommand,
  AttachEnergyToMemberCommand,
  PlayMemberToSlotCommand,
  ActivateAbilityCommand,
  MovePublicCardToWaitingRoomCommand,
  MovePublicCardToHandCommand,
  MovePublicCardToEnergyDeckCommand,
  MoveOwnedCardToZoneCommand,
  FinishInspectionCommand,
  ConfirmCostPaymentCommand,
  ConfirmEffectStepCommand,
  ConfirmStepCommand,
  ConfirmPerformanceOutcomeCommand,
  SubmitJudgmentCommand,
  SubmitScoreCommand,
  SelectSuccessLiveCommand,
  DrawCardToHandCommand,
  DrawEnergyToZoneCommand,
  ReturnHandCardToTopCommand,
  SurrenderCommand,
  BeginSpecialMemberPlayCommand,
  ConfirmSpecialMemberPlayCommand,
  CancelSpecialMemberPlayCommand,
} from './game-commands.js';
import {
  activateCardAbility,
  confirmActiveEffectStep,
  enqueueTriggeredCardEffects,
  getActivatedAbilityLimitStatus,
  getCardAbilityDefinitions,
  isSupportedActivatedAbilityForCard,
  resolvePendingCardEffects,
} from './card-effect-runner.js';
import {
  CardAbilityCategory,
  CardAbilitySourceZone,
} from './card-effects/ability-definition-types.js';
import { getGrantedActivatedAbilityDefinition } from './card-effects/runtime/granted-member-below-abilities.js';
import { isActivatedAbilityDefinitionAvailableForSource } from './card-effects/runtime/activated-ability-availability.js';
import {
  attachPublicCardSelectionAutoAdvanceDeadline,
  getPublicCardSelectionAutoAdvanceMetadata,
  isPublicCardSelectionAutoAdvanceEffect,
} from './card-effects/runtime/public-card-selection-confirmation.js';
import {
  attachPublicEffectChoiceAutoAdvanceDeadline,
  getPublicEffectChoiceAutoAdvanceMetadata,
  isPublicEffectChoiceAutoAdvanceEffect,
} from './card-effects/runtime/public-effect-choice-confirmation.js';
import {
  attachPublicRevealAutoAdvanceAuthority,
  getPublicRevealAutoAdvanceMetadata,
  isPublicRevealDwellEffect,
} from './card-effects/runtime/public-reveal-dwell.js';
import { resolveLiveZoneToWaitingRoomTriggers } from './effects/live-zone-waiting-room-triggers.js';
import { syncHsBp6027ManualCheerAdjustment } from './card-effects/workflows/shared/revealed-cheer-selection.js';
import {
  createPendingSpecialMemberPlay,
  resolveSpecialMemberPlay,
  validateBeginSpecialMemberPlay,
  validateConfirmSpecialMemberPlay,
} from './special-member-play-procedures.js';
import { queryNormalMemberPlay } from './normal-member-play.js';
import { isLiveCardData, isMemberCardData } from '../domain/entities/card.js';
import { tapEnergy } from '../domain/entities/zone.js';
import { canMemberBeRelayedAway, type CostPaymentPlan } from '../domain/rules/cost-calculator.js';
import { getCheerDeckEdgeForPlayer } from '../domain/rules/cheer-direction.js';
import { canPlayMemberInStageSlotThisTurn } from '../domain/rules/member-turn-state.js';
import {
  canLiveCardEnterSuccessZone,
  getCurrentSuccessLiveSettlementPlayerId,
  getSuccessLiveSelectionCandidateIds,
  hasPendingSuccessLiveSelection,
  haveAllSuccessLiveSettlementsCompleted,
} from '../domain/rules/success-live-placement.js';
import {
  getOwnedInspectionCardIds,
  isActiveEffectControlledInspection,
} from '../domain/rules/inspection-control.js';
import {
  createConfirmStepCommand,
  createEndPhaseCommand,
  GameCommandType,
} from './game-commands.js';
import {
  addCardToInspectionZone,
  removeCardFromInspectionZone,
  revealInspectionZoneCard,
  reorderInspectionZoneCard,
  removeCardFromPlayerZone,
  addCardToPlayerZone,
} from './action-handlers/zone-operations.js';
import {
  RuleActionType,
  applyRuleActionResult,
  ruleActionProcessor,
} from '../domain/rules/rule-actions.js';

// ============================================
// 类型定义
// ============================================

/**
 * 自动推进的阶段列表
 * 这些阶段不需要玩家主动操作，会自动执行并推进到下一阶段
 *
 * 注意：PERFORMANCE_PHASE 和 LIVE_RESULT_PHASE 不在此列表中，
 * 因为它们需要给 UI 时间展示动画（Cheer、判定结果等）
 */
const AUTO_ADVANCE_PHASES: readonly GamePhase[] = [
  GamePhase.ACTIVE_PHASE,
  GamePhase.ENERGY_PHASE,
  GamePhase.DRAW_PHASE,
];

/**
 * 自动推进的最大次数限制，防止无限循环
 */
const MAX_AUTO_ADVANCE_ITERATIONS = 20;

/**
 * 模式自动化的最大执行次数限制，防止策略死循环。
 */
const MAX_MODE_AUTOMATION_ITERATIONS = 20;
const MAX_UNDO_HISTORY = 50;
export const MAX_AUTHORITY_SNAPSHOT_HISTORY = 64;

/**
 * 游戏会话事件类型
 */
export type GameSessionEvent =
  | { type: 'PHASE_CHANGED'; phase: GamePhase; activePlayerId: string }
  | { type: 'TURN_CHANGED'; turnNumber: number; activePlayerId: string }
  | { type: 'GAME_ENDED'; winnerId: string | null }
  | { type: 'ACTION_EXECUTED'; action: GameAction; playerId: string };

/**
 * 游戏会话选项
 */
export interface GameSessionOptions {
  readonly hextechRoundSelection?: boolean;
  readonly hextechPool?: HextechPool;
  rulesetId?: BattleRulesetId;
  /** LOCAL has one presentation viewer; REMOTE requires both participant acknowledgments. */
  cardEntrance?: 'LOCAL' | 'REMOTE';
  /** 游戏模式（默认调试模式） */
  gameMode?: GameMode;
  /** 规则模式下是否允许跳过成功 Live 入区；仅供对墙打与调试桌面开启。 */
  allowRulesModeSuccessLiveSkip?: boolean;
  /** 只有本地双人调试桌可以为双方设置成员模拟加成。 */
  allowLocalDebugMemberBonuses?: boolean;
  /** 事件监听器 */
  onEvent?: (event: GameSessionEvent) => void;
  /** 权威时钟；仅供服务端 deadline 与确定性测试使用。 */
  now?: () => number;
  /** 受信任场景与确定性测试的随机边界；普通会话不得由客户端提供。 */
  randomInt?: RandomIntegerSource;
  /**
   * 只允许历史测试夹具直接提交旧式 GameAction。
   *
   * 生产会话不得开启；玩家输入必须通过 executeCommand。
   */
  enableTestOnlyLegacyActions?: boolean;
}

interface StateTransitionOptions {
  readonly source?: PublicEventSource;
  readonly actorPlayerId?: string;
  readonly declarationActionType?: string;
  readonly declarationPublicValue?: string | number | boolean | null;
  readonly extraPublicEvents?: readonly PublicEventDraft[];
  readonly privateEventsBySeat?: Partial<Record<Seat, readonly PrivateEventDraft[]>>;
  readonly sealedAuditRecords?: readonly SealedAuditRecordDraft[];
}

interface CommandExecutionResult {
  readonly success: boolean;
  readonly gameState: GameState;
  readonly error?: string;
  readonly declarationType?: string;
  readonly declarationPublicValue?: string | number | boolean | null;
  readonly extraPublicEvents?: readonly PublicEventDraft[];
  readonly privateEventsBySeat?: Partial<Record<Seat, readonly PrivateEventDraft[]>>;
  readonly sealedAuditRecords?: readonly SealedAuditRecordDraft[];
}

interface GameSessionUndoSnapshot {
  readonly authorityState: GameState;
  readonly publicEventSeq: number;
  readonly privateEventSeq: number;
  readonly sealedAuditSeq: number;
  readonly commandSeq: number;
}

export interface GameSessionRuntimeStats {
  readonly currentPublicSeq: number;
  readonly currentPrivateSeq: number;
  readonly currentAuditSeq: number;
  readonly currentCommandSeq: number;
  readonly currentGameEventSeq: number;
  readonly publicEventCount: number;
  readonly privateEventCountBySeat: Readonly<Record<Seat, number>>;
  readonly privateEventCount: number;
  readonly sealedAuditRecordCount: number;
  readonly commandLogCount: number;
  readonly gameEventCount: number;
  readonly snapshotHistoryCount: number;
  readonly authoritySnapshotCount: number;
  readonly authoritySnapshotLimit: number;
  readonly oldestAuthoritySnapshotSeq: number | null;
  readonly newestAuthoritySnapshotSeq: number | null;
  readonly undoHistoryCount: number;
  readonly undoHistoryLimit: number;
}

export interface PublicEventsSlice {
  readonly publicEvents: readonly PublicEvent[];
  readonly truncated: boolean;
  readonly droppedEventCount: number;
}

export interface RestoreRuntimeStateInput {
  readonly authorityState: GameState;
  readonly currentPublicSeq: number;
  readonly publicEvents?: readonly PublicEvent[];
  readonly retainedPublicEventFloorSeq?: number;
  readonly currentPrivateSeq?: number;
  readonly currentPrivateSeqBySeat?: Partial<Record<Seat, number>>;
  readonly currentAuditSeq?: number;
  readonly currentCommandSeq?: number;
}

interface GameSessionUndoDraft {
  readonly snapshot: GameSessionUndoSnapshot;
  readonly actorPlayerId: string;
  readonly actorSeat: Seat;
  readonly label: string;
  readonly boundaryKey: string;
  readonly createdAt: number;
  readonly beforeCommandSeq: number;
  readonly beforePublicSeq: number;
  readonly beforeGameEventSeq: number;
  readonly beforeAuditSeq: number;
  readonly beforeCaptureCursor: UndoRuntimeCaptureCursor;
}

interface GameSessionUndoEntry {
  readonly snapshot: GameSessionUndoSnapshot;
  readonly summary: UndoEntrySummary;
}

// ============================================
// GameSession 类
// ============================================

/**
 * 游戏会话
 *
 * 管理单场游戏的生命周期，提供：
 * 1. 权威状态管理
 * 2. 动作处理与验证
 * 3. 自动阶段推进
 * 4. 玩家视角状态获取
 * 5. 对墙打模式下对手阶段自动跳过
 */
export class GameSession {
  private gameService: GameService;
  private authorityState: GameState | null = null;
  private _gameMode: GameMode;
  private options: GameSessionOptions;
  private publicEvents: PublicEvent[] = [];
  private publicEventSeq = 0;
  private retainedPublicEventFloorSeq = 0;
  private privateEventsBySeat: Record<Seat, PrivateEvent[]> = { FIRST: [], SECOND: [] };
  private privateEventSeq = 0;
  private sealedAuditRecords: SealedAuditRecord[] = [];
  private sealedAuditSeq = 0;
  private commandLog: MatchCommandRecord[] = [];
  private commandSeq = 0;
  private snapshotHistory: MatchSnapshotSummary[] = [];
  private authoritySnapshots = new Map<number, GameState>();
  private undoHistory: GameSessionUndoEntry[] = [];
  private undoEntrySeq = 0;
  /** 不随 undo 回退；保证旧客户端 timer 无法命中新建的公开展示。 */
  private publicRevealGenerationSeq = 0;
  /** restoreRuntimeState 后递增；使恢复前已经发出的旧 timer token 永久失效。 */
  private publicRevealGenerationEpoch = 0;

  constructor(options: GameSessionOptions = {}) {
    this.gameService = new GameService(new PhaseManager(), options.randomInt);
    this._gameMode = options.gameMode ?? GameMode.DEBUG;
    this.options = options;
  }

  /**
   * 获取权威游戏状态（仅供调试）
   */
  get state(): GameState | null {
    return this.authorityState;
  }

  /**
   * 获取当前游戏模式
   */
  get gameMode(): GameMode {
    return this._gameMode;
  }

  /**
   * 设置游戏模式（支持游戏内切换）
   */
  set gameMode(mode: GameMode) {
    this._gameMode = mode;
  }

  get manualOperationMode(): ManualOperationMode {
    return this.authorityState ? getManualOperationMode(this.authorityState) : 'RULES';
  }

  private canSkipSuccessLiveSelectionInRulesMode(): boolean {
    return (
      this.options.allowRulesModeSuccessLiveSkip === true || this._gameMode === GameMode.SOLITAIRE
    );
  }

  getManualOperationModeSwitchBlockedReason(): string | null {
    if (!this.authorityState) {
      return '游戏尚未开始';
    }
    return getManualOperationModeSwitchBlockedReason(this.authorityState);
  }

  /**
   * 切换权威操作模式。该控制操作不创建 undo entry，也不属于普通桌面操作。
   */
  setManualOperationMode(mode: ManualOperationMode): GameOperationResult {
    if (!this.authorityState) {
      return {
        success: false,
        gameState: null as unknown as GameState,
        error: '游戏尚未开始',
      };
    }

    if (this.manualOperationMode === mode) {
      return { success: true, gameState: this.authorityState };
    }

    const blockedReason = getManualOperationModeSwitchBlockedReason(this.authorityState);
    if (blockedReason) {
      return { success: false, gameState: this.authorityState, error: blockedReason };
    }

    this.setAuthorityState(
      {
        ...this.authorityState,
        manualOperationMode: mode,
      },
      { source: 'SYSTEM' }
    );
    return { success: true, gameState: this.authorityState };
  }

  /** @deprecated 只读兼容视图；切换必须使用 setManualOperationMode。 */
  get localFreePlay(): boolean {
    return this.manualOperationMode === 'FREE';
  }

  /**
   * 创建新游戏
   */
  createGame(
    gameId: string,
    player1Id: string,
    player1Name: string,
    player2Id: string,
    player2Name: string,
    initialHextech?: InitialHextechSetup,
    hextechSetup?: { readonly pool: HextechPool; readonly roundSelection: boolean }
  ): GameState {
    const hextechRoundSelection =
      hextechSetup?.roundSelection ?? this.options.hextechRoundSelection;
    const hextechPool =
      hextechSetup?.pool ??
      this.options.hextechPool ??
      (initialHextech?.flat().some((id) => isHextechInPool(id, 'DARK')) ? 'DARK' : 'NORMAL');
    if (initialHextech?.flat().some((id) => !isHextechInPool(id, hextechPool)))
      throw new Error('海克斯预设不能混用不同卡池');
    if (initialHextech !== undefined) {
      if (hextechRoundSelection) throw new Error('海克斯随机选择不能同时使用预设授予');
      validateInitialHextechSetup(initialHextech);
      if ((this.options.rulesetId ?? 'STANDARD') !== 'STANDARD') {
        throw new Error('首批海克斯仅支持标准规则');
      }
    }
    if (hextechRoundSelection && (this.options.rulesetId ?? 'STANDARD') !== 'STANDARD')
      throw new Error('海克斯仅支持标准规则');
    this.publicEvents = [];
    this.publicEventSeq = 0;
    this.retainedPublicEventFloorSeq = 0;
    this.privateEventsBySeat = { FIRST: [], SECOND: [] };
    this.privateEventSeq = 0;
    this.sealedAuditRecords = [];
    this.sealedAuditSeq = 0;
    this.commandLog = [];
    this.commandSeq = 0;
    this.snapshotHistory = [];
    this.authoritySnapshots = new Map();
    this.undoHistory = [];
    this.undoEntrySeq = 0;
    this.publicRevealGenerationSeq = 0;
    this.publicRevealGenerationEpoch = 0;
    const baseState = this.gameService.createGame(
      gameId,
      player1Id,
      player1Name,
      player2Id,
      player2Name,
      this.options.rulesetId ?? 'STANDARD'
    );
    const initialState: GameState =
      initialHextech === undefined && !hextechRoundSelection
        ? baseState
        : {
            ...baseState,
            hextech: {
              rulesVersion: hextechRulesVersion(hextechPool),
              owned: [],
              ...(initialHextech
                ? {
                    initialGrants: [
                      [...initialHextech[0]],
                      [...initialHextech[1]],
                    ] as InitialHextechSetup,
                  }
                : { draft: { completedRounds: 0 } }),
            },
          };
    const state = this.options.cardEntrance
      ? {
          ...initialState,
          entranceRuntime: {
            singleViewer: this.options.cardEntrance === 'LOCAL',
            seenSequence: initialState.eventSequence,
            generation: 0,
            pending: null,
          },
        }
      : initialState;
    this.setAuthorityState(state, { source: 'SYSTEM' });
    return state;
  }

  /**
   * 初始化游戏（设置卡组、抽初始手牌等）
   * 初始化后自动推进到第一个需要玩家操作的阶段
   */
  initializeGame(player1Deck: DeckConfig, player2Deck: DeckConfig): GameOperationResult {
    if (!this.authorityState) {
      return {
        success: false,
        gameState: null as unknown as GameState,
        error: '游戏尚未创建',
      };
    }

    const result = this.gameService.initializeGame(this.authorityState, player1Deck, player2Deck);

    if (result.success) {
      this.setAuthorityState(result.gameState, { source: 'SYSTEM' });
      // 自动推进阶段
      this.autoAdvance(this.authorityState);
    }

    return {
      ...result,
      gameState: this.authorityState,
    };
  }

  /**
   * 处理旧式 trusted test action。
   *
   * TEST ONLY：仅供显式开启 enableTestOnlyLegacyActions 的历史测试夹具。
   * 生产玩家入口必须提交语义化 GameCommand，由 executeCommand
   * 统一执行 RULES/FREE、pending、行动者、审计与撤销校验。
   */
  dispatchLegacyActionForTesting(action: GameAction): GameOperationResult {
    if (!this.options.enableTestOnlyLegacyActions) {
      return {
        success: false,
        gameState: this.authorityState ?? (null as unknown as GameState),
        error: '旧式测试动作入口未启用',
      };
    }

    if (!this.authorityState) {
      return {
        success: false,
        gameState: null as unknown as GameState,
        error: '游戏尚未开始',
      };
    }

    if (hasPendingHextechInput(this.authorityState))
      return { success: false, gameState: this.authorityState, error: '请先完成海克斯选择' };
    const undoDraft = this.captureUndoDraft(action.playerId, action.type);
    const result = this.gameService.processAction(this.authorityState, action);

    if (result.success) {
      this.setAuthorityState(result.gameState, {
        source: 'PLAYER',
        actorPlayerId: action.playerId,
        declarationActionType: action.type,
        privateEventsBySeat: buildLegacyActionPrivateEvents(result.gameState, action),
        sealedAuditRecords: buildLegacyActionAuditRecords(result.gameState, action),
      });

      // 发送动作执行事件
      this.emitEvent({
        type: 'ACTION_EXECUTED',
        action,
        playerId: action.playerId,
      });

      this.runPostCommitAutomation(action.playerId);
      this.finalizeUndoEntry(undoDraft);
    }

    return {
      ...result,
      gameState: this.authorityState,
    };
  }

  /**
   * 执行语义化命令
   *
   * Stage 3 起用于逐步替代直接暴露给 UI 的万能动作。
   * 当前优先覆盖检视区流程和公开声明类命令。
   */
  executeCommand(submittedCommand: GameCommand): GameOperationResult {
    if (!this.authorityState) {
      return {
        success: false,
        gameState: null as unknown as GameState,
        error: '游戏尚未开始',
      };
    }

    const command = applyAuthoritativeManualOperationModeToCommand(
      submittedCommand,
      this.manualOperationMode
    );

    const idempotencyHit = this.resolveIdempotentCommand(command);
    if (idempotencyHit) {
      return idempotencyHit;
    }

    const validated = this.validateCommand(this.authorityState, command);
    if (validated) {
      this.recordCommand(command, 'REJECTED', validated);
      this.appendSealedAuditRecord(this.authorityState, {
        type: 'COMMAND_REJECTED',
        actorSeat: getSeatForPlayer(this.authorityState, command.playerId) ?? undefined,
        payload: {
          commandType: command.type,
          playerId: command.playerId,
          idempotencyKey: command.idempotencyKey ?? null,
          error: validated,
        },
      });
      return {
        success: false,
        gameState: this.authorityState,
        error: validated,
      };
    }

    const isPublicSelectionAutoAdvance =
      command.type === GameCommandType.ACK_CARD_ENTRANCE ||
      (command.type === GameCommandType.CONFIRM_EFFECT_STEP &&
        (command.publicCardSelectionAutoAdvanceAt !== undefined ||
          command.publicEffectChoiceAutoAdvanceAt !== undefined ||
          command.publicRevealAutoAdvanceAt !== undefined ||
          command.publicRevealGeneration !== undefined));
    const isHextechCommand =
      command.type === GameCommandType.REROLL_HEXTECH ||
      command.type === GameCommandType.SELECT_HEXTECH ||
      command.type === GameCommandType.ACTIVATE_HEXTECH ||
      command.type === GameCommandType.RESOLVE_HEXTECH_SEARCH;
    const undoDraft =
      isPublicSelectionAutoAdvance || isHextechCommand
        ? null
        : this.captureUndoDraft(command.playerId, command.type);
    const result = this.applyCommand(this.authorityState, command);
    if (!result.success) {
      this.recordCommand(command, 'REJECTED', result.error);
      this.appendSealedAuditRecord(this.authorityState, {
        type: 'COMMAND_REJECTED',
        actorSeat: getSeatForPlayer(this.authorityState, command.playerId) ?? undefined,
        payload: {
          commandType: command.type,
          playerId: command.playerId,
          idempotencyKey: command.idempotencyKey ?? null,
          error: result.error ?? '命令执行失败',
        },
      });
      return {
        success: false,
        gameState: result.gameState,
        error: result.error,
      };
    }

    this.setAuthorityState(result.gameState, {
      source: 'PLAYER',
      actorPlayerId: command.playerId,
      declarationActionType: result.declarationType,
      declarationPublicValue: result.declarationPublicValue,
      extraPublicEvents: result.extraPublicEvents,
      privateEventsBySeat: result.privateEventsBySeat,
      sealedAuditRecords: result.sealedAuditRecords,
    });
    this.recordCommand(command, 'ACCEPTED');

    this.runPostCommitAutomation(command.playerId);
    if (isHextechCommand) {
      this.undoHistory = [];
    } else if (undoDraft) {
      this.finalizeUndoEntry(undoDraft);
    } else {
      this.extendLatestUndoEntryThroughAutomaticContinuation();
    }

    return {
      success: true,
      gameState: this.authorityState,
    };
  }

  private resolveIdempotentCommand(command: GameCommand): GameOperationResult | null {
    if (!this.authorityState || !command.idempotencyKey) {
      return null;
    }

    const existingRecord = this.commandLog.find(
      (record) =>
        record.playerId === command.playerId && record.idempotencyKey === command.idempotencyKey
    );
    if (!existingRecord) {
      return null;
    }

    const existingComparablePayload = createComparableCommandPayload(existingRecord.payload);
    const incomingComparablePayload = createComparableCommandPayload(command);
    if (!areTransportValuesEqual(existingComparablePayload, incomingComparablePayload)) {
      const error = '同一幂等键对应的命令载荷不一致';
      this.appendSealedAuditRecord(this.authorityState, {
        type: 'COMMAND_IDEMPOTENCY_CONFLICT',
        actorSeat: getSeatForPlayer(this.authorityState, command.playerId) ?? undefined,
        payload: {
          commandType: command.type,
          playerId: command.playerId,
          idempotencyKey: command.idempotencyKey,
          existingCommandType: existingRecord.commandType,
          existingPayload: existingComparablePayload,
          incomingPayload: incomingComparablePayload,
        },
      });
      return {
        success: false,
        gameState: this.authorityState,
        error,
      };
    }

    this.appendSealedAuditRecord(this.authorityState, {
      type: 'COMMAND_IDEMPOTENCY_REUSED',
      actorSeat: getSeatForPlayer(this.authorityState, command.playerId) ?? undefined,
      payload: {
        commandType: command.type,
        playerId: command.playerId,
        idempotencyKey: command.idempotencyKey,
        commandSeq: existingRecord.seq,
        status: existingRecord.status,
      },
    });

    if (existingRecord.status === 'REJECTED') {
      return {
        success: false,
        gameState: this.authorityState,
        error: existingRecord.error ?? '命令执行失败',
      };
    }

    return {
      success: true,
      gameState: this.authorityState,
    };
  }

  /**
   * 兼容旧的“推进阶段”玩家入口。
   *
   * 玩家请求必须翻译为语义化命令，复用 executeCommand 的模式、
   * pending workflow、行动者、审计与撤销校验。内部自动推进不经过此入口。
   *
   * @deprecated 新 UI 应直接提交 END_PHASE / CONFIRM_STEP。
   */
  advancePhase(playerId: string): GameOperationResult {
    if (!this.authorityState) {
      return {
        success: false,
        gameState: null as unknown as GameState,
        error: '游戏尚未开始',
      };
    }

    const command =
      this.authorityState.currentPhase === GamePhase.MAIN_PHASE &&
      this.authorityState.currentSubPhase === SubPhase.NONE
        ? createEndPhaseCommand(playerId)
        : createConfirmStepCommand(playerId, this.authorityState.currentSubPhase);
    return this.executeCommand(command);
  }

  canUndoLastStep(): boolean {
    return !this.authorityState?.entranceRuntime?.pending && this.undoHistory.length > 0;
  }

  undoLastStep(): GameOperationResult {
    if (!this.authorityState) {
      return {
        success: false,
        gameState: null as unknown as GameState,
        error: '游戏尚未开始',
      };
    }

    if (this.authorityState.entranceRuntime?.pending)
      return { success: false, gameState: this.authorityState, error: '请等待双方登场演出结束' };
    const entry = this.undoHistory.pop();
    if (!entry) {
      return {
        success: false,
        gameState: this.authorityState,
        error: '没有可撤销的步骤',
      };
    }

    this.restoreUndoSnapshot(entry.snapshot);

    return {
      success: true,
      gameState: this.authorityState,
    };
  }

  getUndoAvailability(playerId: string, policy: UndoPolicy = 'LOCAL_IMMEDIATE'): OnlineUndoView {
    if (policy === 'NONE') {
      return createUndoAvailability(policy, false, null, '当前桌面不支持撤销');
    }
    if (!this.authorityState) {
      return createUndoAvailability(policy, false, null, '游戏尚未开始');
    }

    if (this.authorityState.entranceRuntime?.pending)
      return createUndoAvailability(policy, false, null, '请等待双方登场演出结束');
    const viewerSeat = getSeatForPlayer(this.authorityState, playerId);
    if (!viewerSeat) {
      return createUndoAvailability(policy, false, null, '玩家不存在');
    }

    const entry = this.undoHistory.at(-1)?.summary ?? null;
    if (!entry) {
      return createUndoAvailability(policy, false, null, '没有可撤销的步骤');
    }
    if (entry.actorPlayerId !== playerId) {
      return createUndoAvailability(policy, false, entry, '只能撤销自己最近一次操作');
    }
    if (policy === 'REMOTE_REQUEST' && entry.hasRandomOrShuffle) {
      return createUndoAvailability(
        policy,
        false,
        entry,
        '该操作包含随机或洗切处理，暂不支持远程撤销'
      );
    }
    if (entry.hasOpponentFollowup) {
      return createUndoAvailability(policy, false, entry, '对手已有后续操作，不能撤销');
    }

    return createUndoAvailability(policy, true, entry, null);
  }

  undoLastStepForPlayer(playerId: string, undoEntryId: string): GameOperationResult {
    if (!this.authorityState) {
      return {
        success: false,
        gameState: null as unknown as GameState,
        error: '游戏尚未开始',
      };
    }

    const latestEntry = this.undoHistory.at(-1);
    if (!latestEntry) {
      return {
        success: false,
        gameState: this.authorityState,
        error: '没有可撤销的步骤',
      };
    }
    if (latestEntry.summary.undoEntryId !== undoEntryId) {
      return {
        success: false,
        gameState: this.authorityState,
        error: '撤销目标已变化，请刷新后重试',
      };
    }
    if (latestEntry.summary.actorPlayerId !== playerId) {
      return {
        success: false,
        gameState: this.authorityState,
        error: '只能撤销自己最近一次操作',
      };
    }

    this.undoHistory.pop();
    this.restoreUndoSnapshot(latestEntry.snapshot);

    return {
      success: true,
      gameState: this.authorityState,
    };
  }

  getRuntimeCaptureCursor(): UndoRuntimeCaptureCursor {
    return {
      publicSeq: this.publicEventSeq,
      privateSeqBySeat: {
        FIRST: latestSeq(this.privateEventsBySeat.FIRST, (event) => event.seq) ?? 0,
        SECOND: latestSeq(this.privateEventsBySeat.SECOND, (event) => event.seq) ?? 0,
      },
      auditSeq: this.sealedAuditSeq,
      commandSeq: this.commandSeq,
      gameEventSeq: this.getCurrentGameEventSeq(),
    };
  }

  restoreRuntimeState(input: RestoreRuntimeStateInput): void {
    assertValidHextechState(
      input.authorityState.hextech,
      input.authorityState.players.map((player) => player.id),
      input.authorityState.rulesetId,
      input.authorityState.turnCount
    );
    let authorityState = this.cloneForUndo(input.authorityState);
    getManualOperationMode(authorityState);
    const retainedPublicEvents = this.cloneForUndo([
      ...((input.publicEvents ?? []) as PublicEvent[]),
    ]);
    const defaultPublicFloorSeq = retainedPublicEvents[0]
      ? Math.max(0, retainedPublicEvents[0].seq - 1)
      : input.currentPublicSeq;
    const maxPrivateSeq = Math.max(
      input.currentPrivateSeq ?? 0,
      input.currentPrivateSeqBySeat?.FIRST ?? 0,
      input.currentPrivateSeqBySeat?.SECOND ?? 0
    );

    assertInspectionStateInvariant(authorityState);
    this.publicEvents = retainedPublicEvents;
    this.publicEventSeq = input.currentPublicSeq;
    this.retainedPublicEventFloorSeq = Math.max(
      0,
      input.retainedPublicEventFloorSeq ?? defaultPublicFloorSeq
    );
    this.privateEventsBySeat = { FIRST: [], SECOND: [] };
    this.privateEventSeq = maxPrivateSeq;
    this.sealedAuditRecords = [];
    this.sealedAuditSeq = input.currentAuditSeq ?? 0;
    this.commandLog = [];
    this.commandSeq = input.currentCommandSeq ?? 0;
    this.publicRevealGenerationEpoch =
      Math.max(
        authorityState.publicRevealGenerationEpoch ?? 0,
        readPublicRevealGenerationEpoch(authorityState.activeEffect?.publicRevealGeneration)
      ) + 1;
    this.publicRevealGenerationSeq = Math.max(
      authorityState.publicRevealGenerationSequence ?? 0,
      readPublicRevealGenerationSequence(authorityState.activeEffect?.publicRevealGeneration)
    );
    authorityState = this.attachPublicRevealAuthorityForCommit(authorityState);
    assertInspectionStateInvariant(authorityState);
    this.authorityState = authorityState;
    this.snapshotHistory = [];
    this.authoritySnapshots = new Map();
    this.undoHistory = [];
    this.undoEntrySeq = 0;
    this.recordAuthoritySnapshot(authorityState);
  }

  private captureUndoSnapshot(): GameSessionUndoSnapshot {
    if (!this.authorityState) {
      throw new Error('Cannot capture undo snapshot before game starts');
    }

    return {
      authorityState: this.cloneForUndo(this.authorityState),
      publicEventSeq: this.publicEventSeq,
      privateEventSeq: this.privateEventSeq,
      sealedAuditSeq: this.sealedAuditSeq,
      commandSeq: this.commandSeq,
    };
  }

  private captureUndoDraft(actorPlayerId: string, label: string): GameSessionUndoDraft {
    if (!this.authorityState) {
      throw new Error('Cannot capture undo draft before game starts');
    }

    const actorSeat = getSeatForPlayer(this.authorityState, actorPlayerId);
    if (!actorSeat) {
      throw new Error(`Cannot capture undo draft for unknown player: ${actorPlayerId}`);
    }

    return {
      snapshot: this.captureUndoSnapshot(),
      actorPlayerId,
      actorSeat,
      label,
      boundaryKey: this.getUndoBoundaryKey(this.authorityState),
      createdAt: Date.now(),
      beforeCommandSeq: this.commandSeq,
      beforePublicSeq: this.publicEventSeq,
      beforeGameEventSeq: this.getCurrentGameEventSeq(),
      beforeAuditSeq: this.sealedAuditSeq,
      beforeCaptureCursor: this.getRuntimeCaptureCursor(),
    };
  }

  private finalizeUndoEntry(draft: GameSessionUndoDraft): void {
    if (!this.authorityState) {
      return;
    }

    if (
      hasPendingHextechInput(this.authorityState) ||
      this.getUndoBoundaryKey(this.authorityState) !== draft.boundaryKey
    ) {
      this.undoHistory = [];
      return;
    }

    this.pushUndoEntry({
      snapshot: draft.snapshot,
      summary: {
        undoEntryId: `${this.authorityState.gameId}:undo:${++this.undoEntrySeq}`,
        actorPlayerId: draft.actorPlayerId,
        actorSeat: draft.actorSeat,
        label: draft.label,
        boundaryKey: draft.boundaryKey,
        createdAt: draft.createdAt,
        beforeCommandSeq: draft.beforeCommandSeq,
        afterCommandSeq: this.commandSeq,
        beforePublicSeq: draft.beforePublicSeq,
        afterPublicSeq: this.publicEventSeq,
        beforeGameEventSeq: draft.beforeGameEventSeq,
        afterGameEventSeq: this.getCurrentGameEventSeq(),
        beforeCaptureCursor: draft.beforeCaptureCursor,
        afterCaptureCursor: this.getRuntimeCaptureCursor(),
        hasHumanOpponentReveal: this.hasHumanOpponentRevealSince(draft.beforePublicSeq),
        hasRandomOrShuffle: this.hasRandomOrShuffleSince(
          draft.beforePublicSeq,
          draft.beforeAuditSeq
        ),
        // GameSession 暂不独立计算对手后续操作；远程请求式撤销在服务层用
        // 最新 undoEntryId、revision 校验和 pending 请求失效兜住 stale 请求。
        hasOpponentFollowup: false,
      },
    });
  }

  private extendLatestUndoEntryThroughAutomaticContinuation(): void {
    if (!this.authorityState) {
      return;
    }

    const latestIndex = this.undoHistory.length - 1;
    const latestEntry = this.undoHistory[latestIndex];
    if (!latestEntry) {
      return;
    }
    if (this.getUndoBoundaryKey(this.authorityState) !== latestEntry.summary.boundaryKey) {
      this.undoHistory = [];
      return;
    }

    const summary = latestEntry.summary;
    this.undoHistory[latestIndex] = {
      snapshot: latestEntry.snapshot,
      summary: {
        ...summary,
        afterCommandSeq: this.commandSeq,
        afterPublicSeq: this.publicEventSeq,
        afterGameEventSeq: this.getCurrentGameEventSeq(),
        afterCaptureCursor: this.getRuntimeCaptureCursor(),
        hasHumanOpponentReveal:
          summary.hasHumanOpponentReveal ||
          this.hasHumanOpponentRevealSince(summary.beforePublicSeq),
        hasRandomOrShuffle:
          summary.hasRandomOrShuffle ||
          this.hasRandomOrShuffleSince(
            summary.beforePublicSeq,
            summary.beforeCaptureCursor.auditSeq
          ),
      },
    };
  }

  private pushUndoEntry(entry: GameSessionUndoEntry): void {
    this.undoHistory.push(entry);
    if (this.undoHistory.length > MAX_UNDO_HISTORY) {
      this.undoHistory.shift();
    }
  }

  private restoreUndoSnapshot(snapshot: GameSessionUndoSnapshot): void {
    const currentManualOperationMode = this.manualOperationMode;
    const entranceGeneration = this.authorityState?.entranceRuntime?.generation ?? 0;
    this.authorityState = {
      ...this.cloneForUndo(snapshot.authorityState),
      ...(snapshot.authorityState.entranceRuntime
        ? {
            entranceRuntime: {
              ...snapshot.authorityState.entranceRuntime,
              generation: Math.max(
                entranceGeneration,
                snapshot.authorityState.entranceRuntime.generation
              ),
            },
          }
        : {}),
      manualOperationMode: currentManualOperationMode,
    };
    this.publicEvents = this.publicEvents.filter((event) => event.seq <= snapshot.publicEventSeq);
    this.publicEventSeq = snapshot.publicEventSeq;
    this.privateEventsBySeat = {
      FIRST: this.privateEventsBySeat.FIRST.filter(
        (event) => event.seq <= snapshot.privateEventSeq
      ),
      SECOND: this.privateEventsBySeat.SECOND.filter(
        (event) => event.seq <= snapshot.privateEventSeq
      ),
    };
    this.privateEventSeq = snapshot.privateEventSeq;
    this.sealedAuditRecords = this.sealedAuditRecords.filter(
      (record) => record.seq <= snapshot.sealedAuditSeq
    );
    this.sealedAuditSeq = snapshot.sealedAuditSeq;
    this.commandLog = this.commandLog.filter((record) => record.seq <= snapshot.commandSeq);
    this.commandSeq = snapshot.commandSeq;
    this.discardAuthoritySnapshotsAfter(snapshot.publicEventSeq);
    this.recordAuthoritySnapshot(this.authorityState);
  }

  private getUndoBoundaryKey(state: GameState): string {
    return [
      state.currentPhase,
      state.currentSubPhase,
      state.activePlayerIndex,
      state.waitingPlayerId ?? '',
    ].join('|');
  }

  private clearUndoHistoryIfBoundaryChanged(previousBoundaryKey: string): void {
    if (!this.authorityState) {
      return;
    }
    if (this.getUndoBoundaryKey(this.authorityState) !== previousBoundaryKey) {
      this.undoHistory = [];
    }
  }

  private hasHumanOpponentRevealSince(publicSeq: number): boolean {
    return this.publicEvents.some(
      (event) =>
        event.seq > publicSeq &&
        (event.type === 'CardRevealed' ||
          event.type === 'CardRevealedAndMoved' ||
          event.type === 'CardsInspectedSummary')
    );
  }

  private hasRandomOrShuffleSince(publicSeq: number, auditSeq: number): boolean {
    return (
      this.publicEvents.some((event) => event.seq > publicSeq && event.type === 'DeckRefreshed') ||
      this.sealedAuditRecords.some(
        (record) =>
          record.seq > auditSeq &&
          (record.type.toUpperCase().includes('RANDOM') ||
            record.type.toUpperCase().includes('SHUFFLE'))
      )
    );
  }

  private cloneForUndo<T>(value: T): T {
    return structuredClone(value);
  }

  private runPostCommitAutomation(triggerPlayerId: string): void {
    if (
      !this.authorityState ||
      this.authorityState.entranceRuntime?.pending ||
      hasPendingHextechInput(this.authorityState)
    ) {
      return;
    }

    this.resumeReadyLiveTransitions();
    this.autoAdvance(this.authorityState);
    this.runModeAutomationLoop(triggerPlayerId);
  }

  private resumeReadyLiveTransitions(): void {
    if (!this.authorityState) {
      return;
    }

    const result =
      this.authorityState.currentPhase === GamePhase.LIVE_SET_PHASE
        ? this.gameService.resumeReadyLiveSet(this.authorityState)
        : this.authorityState.currentPhase === GamePhase.PERFORMANCE_PHASE
          ? this.gameService.resumeReadyPerformanceEnd(this.authorityState)
          : this.gameService.resolveReadyScoreConfirm(this.authorityState);
    if (!result.success) {
      console.warn('[GameSession] LIVE 阶段恢复失败:', result.error);
      return;
    }

    if (result.gameState !== this.authorityState) {
      this.setAuthorityState(result.gameState, { source: 'SYSTEM' });
    }
  }

  private runModeAutomationLoop(triggerPlayerId: string): void {
    if (!this.authorityState) {
      return;
    }

    const policy = getModeAutomationPolicy(this._gameMode);
    let iterations = 0;

    while (
      this.authorityState &&
      !this.authorityState.entranceRuntime?.pending &&
      !hasPendingHextechInput(this.authorityState) &&
      iterations < MAX_MODE_AUTOMATION_ITERATIONS &&
      this.authorityState.currentPhase !== GamePhase.GAME_END
    ) {
      const automation = policy.getNextAutomation(this.authorityState, triggerPlayerId, this.now());
      if (!automation) {
        break;
      }

      const handled = this.applyModeAutomationStep(automation);
      if (!handled) {
        break;
      }

      iterations++;
    }

    if (iterations >= MAX_MODE_AUTOMATION_ITERATIONS) {
      console.error('[GameSession] 模式自动化达到最大迭代次数，可能存在无限循环');
    }
  }

  private applyModeAutomationStep(automation: ModeAutomationStep): boolean {
    if (!this.authorityState) {
      return false;
    }

    switch (automation.kind) {
      case 'ACTION':
        return this.applySystemAutomationAction(automation.action, automation.actorPlayerId);
      case 'COMMAND':
        return this.applySystemAutomationCommand(automation.command);
      case 'SKIP_OPPONENT_PERFORMANCE':
        this.skipOpponentPerformance(automation.actorPlayerId);
        return true;
      default:
        return false;
    }
  }

  private applySystemAutomationAction(action: GameAction, actorPlayerId: string): boolean {
    if (!this.authorityState) {
      return false;
    }

    const result = this.gameService.processAction(this.authorityState, action);
    if (!result.success) {
      console.warn('[GameSession] 模式自动化动作执行失败:', action.type, result.error);
      return false;
    }

    this.setAuthorityState(result.gameState, {
      source: 'SYSTEM',
      actorPlayerId,
      declarationActionType: action.type,
    });
    this.emitEvent({
      type: 'ACTION_EXECUTED',
      action,
      playerId: actorPlayerId,
    });
    this.resumeReadyLiveTransitions();
    this.autoAdvance(this.authorityState);

    return true;
  }

  private applySystemAutomationCommand(submittedCommand: GameCommand): boolean {
    if (!this.authorityState) {
      return false;
    }

    const recordedCommand = applyAuthoritativeManualOperationModeToCommand(
      submittedCommand,
      this.manualOperationMode
    );
    const executionCommand = resolveSolitaireOpponentEffectCommandForExecution(
      this.authorityState,
      recordedCommand
    );
    const validated = this.validateCommand(this.authorityState, executionCommand);
    if (validated) {
      this.recordCommand(recordedCommand, 'REJECTED', validated);
      this.appendSealedAuditRecord(this.authorityState, {
        type: 'COMMAND_REJECTED',
        actorSeat: getSeatForPlayer(this.authorityState, recordedCommand.playerId) ?? undefined,
        payload: {
          commandType: recordedCommand.type,
          playerId: recordedCommand.playerId,
          idempotencyKey: recordedCommand.idempotencyKey ?? null,
          error: validated,
        },
      });
      console.warn('[GameSession] 模式自动化命令校验失败:', recordedCommand.type, validated);
      return false;
    }

    const result = this.applyCommand(this.authorityState, executionCommand);
    if (!result.success) {
      this.recordCommand(recordedCommand, 'REJECTED', result.error);
      this.appendSealedAuditRecord(this.authorityState, {
        type: 'COMMAND_REJECTED',
        actorSeat: getSeatForPlayer(this.authorityState, recordedCommand.playerId) ?? undefined,
        payload: {
          commandType: recordedCommand.type,
          playerId: recordedCommand.playerId,
          idempotencyKey: recordedCommand.idempotencyKey ?? null,
          error: result.error ?? '命令执行失败',
        },
      });
      console.warn('[GameSession] 模式自动化命令执行失败:', recordedCommand.type, result.error);
      return false;
    }

    this.setAuthorityState(result.gameState, {
      source: 'SYSTEM',
      actorPlayerId: recordedCommand.playerId,
      declarationActionType: result.declarationType,
      declarationPublicValue: result.declarationPublicValue,
      extraPublicEvents: result.extraPublicEvents,
      privateEventsBySeat: result.privateEventsBySeat,
      sealedAuditRecords: result.sealedAuditRecords,
    });
    this.recordCommand(recordedCommand, 'ACCEPTED');
    this.resumeReadyLiveTransitions();
    this.autoAdvance(this.authorityState);
    return true;
  }

  /**
   * 获取指定玩家的联机视图快照
   */
  getPlayerViewState(
    playerId: string,
    options: { readonly seqOverride?: number; readonly spectator?: boolean } = {}
  ): PlayerViewState | null {
    if (!this.authorityState) {
      return null;
    }

    return projectPlayerViewState(this.authorityState, playerId, {
      seq: options.seqOverride ?? this.publicEventSeq,
      spectator: options.spectator,
      gameMode: this._gameMode,
      now: this.now(),
      allowRulesModeSuccessLiveSkip: this.canSkipSuccessLiveSelectionInRulesMode(),
      allowLocalDebugMemberBonuses: this.options.allowLocalDebugMemberBonuses,
    });
  }

  /**
   * 获取指定序号之后的公共事件
   */
  getPublicEventsSince(seq: number): readonly PublicEvent[] {
    return this.publicEvents.filter((event) => event.seq > seq);
  }

  getPublicEventsSliceSince(seq: number, maxEvents: number): PublicEventsSlice {
    if (!Number.isSafeInteger(maxEvents) || maxEvents <= 0) {
      return {
        publicEvents: this.getPublicEventsSince(seq),
        truncated: seq < this.retainedPublicEventFloorSeq,
        droppedEventCount:
          seq < this.retainedPublicEventFloorSeq ? this.retainedPublicEventFloorSeq - seq : 0,
      };
    }

    const selected: PublicEvent[] = [];
    let matchedCount = 0;
    for (let index = this.publicEvents.length - 1; index >= 0; index -= 1) {
      const event = this.publicEvents[index];
      if (!event || event.seq <= seq) {
        break;
      }
      matchedCount += 1;
      if (selected.length < maxEvents) {
        selected.push(event);
      }
    }

    selected.reverse();
    const omittedBeforeRetainedWindow =
      seq < this.retainedPublicEventFloorSeq ? this.retainedPublicEventFloorSeq - seq : 0;
    const droppedEventCount = Math.max(
      0,
      omittedBeforeRetainedWindow + matchedCount - selected.length
    );
    return {
      publicEvents: selected,
      truncated: droppedEventCount > 0,
      droppedEventCount,
    };
  }

  getPrivateEventsSince(playerId: string, seq: number): readonly PrivateEvent[] {
    if (!this.authorityState) {
      return [];
    }

    const seat = getSeatForPlayer(this.authorityState, playerId);
    if (!seat) {
      return [];
    }

    return this.privateEventsBySeat[seat].filter((event) => event.seq > seq);
  }

  getSealedAuditSince(seq: number): readonly SealedAuditRecord[] {
    return this.sealedAuditRecords.filter((record) => record.seq > seq);
  }

  getCommandLogSince(seq: number): readonly MatchCommandRecord[] {
    return this.commandLog.filter((record) => record.seq > seq);
  }

  getGameEventsSince(seq: number): readonly GameEventLogEntry[] {
    if (!this.authorityState) {
      return [];
    }

    return this.authorityState.eventLog
      .filter((entry) => entry.sequence > seq)
      .map((entry) => cloneTransportableValue(entry));
  }

  getCurrentGameEventSeq(): number {
    return this.authorityState?.eventSequence ?? 0;
  }

  getSnapshotHistory(): readonly MatchSnapshotSummary[] {
    return this.snapshotHistory;
  }

  getRuntimeStats(): GameSessionRuntimeStats {
    const snapshotSeqs = [...this.authoritySnapshots.keys()].sort((left, right) => left - right);
    const privateEventCountBySeat = {
      FIRST: this.privateEventsBySeat.FIRST.length,
      SECOND: this.privateEventsBySeat.SECOND.length,
    } satisfies Record<Seat, number>;

    return {
      currentPublicSeq: this.publicEventSeq,
      currentPrivateSeq: this.privateEventSeq,
      currentAuditSeq: this.sealedAuditSeq,
      currentCommandSeq: this.commandSeq,
      currentGameEventSeq: this.getCurrentGameEventSeq(),
      publicEventCount: this.publicEvents.length,
      privateEventCountBySeat,
      privateEventCount: privateEventCountBySeat.FIRST + privateEventCountBySeat.SECOND,
      sealedAuditRecordCount: this.sealedAuditRecords.length,
      commandLogCount: this.commandLog.length,
      gameEventCount: this.authorityState?.eventLog.length ?? 0,
      snapshotHistoryCount: this.snapshotHistory.length,
      authoritySnapshotCount: this.authoritySnapshots.size,
      authoritySnapshotLimit: MAX_AUTHORITY_SNAPSHOT_HISTORY,
      oldestAuthoritySnapshotSeq: snapshotSeqs[0] ?? null,
      newestAuthoritySnapshotSeq: snapshotSeqs.at(-1) ?? null,
      undoHistoryCount: this.undoHistory.length,
      undoHistoryLimit: MAX_UNDO_HISTORY,
    };
  }

  getAuthoritySnapshotForRecord(): GameState | null {
    return this.authorityState ? cloneGameState(this.authorityState) : null;
  }

  getAuthoritySnapshotAtOrBefore(publicSeq: number): GameState | null {
    const candidateSeq = this.getRecoverySnapshotSeqAtOrBefore(publicSeq);

    if (candidateSeq === undefined) {
      return null;
    }

    const snapshot = this.authoritySnapshots.get(candidateSeq);
    return snapshot ? cloneGameState(snapshot) : null;
  }

  getPlayerRecoveryFrame(playerId: string, publicSeq: number): PlayerRecoveryFrame | null {
    if (!this.authorityState) {
      return null;
    }

    const seat = getSeatForPlayer(this.authorityState, playerId);
    if (!seat) {
      return null;
    }

    const snapshotSeq = this.getRecoverySnapshotSeqAtOrBefore(publicSeq);
    if (snapshotSeq === undefined) {
      return null;
    }

    const snapshot = this.authoritySnapshots.get(snapshotSeq);
    if (!snapshot) {
      return null;
    }

    const clonedSnapshot = cloneGameState(snapshot);
    return {
      matchId: clonedSnapshot.gameId,
      viewerSeat: seat,
      snapshotPublicSeq: snapshotSeq,
      currentPublicSeq: this.publicEventSeq,
      playerViewState: projectPlayerViewState(clonedSnapshot, playerId, {
        seq: snapshotSeq,
        gameMode: this._gameMode,
        allowLocalDebugMemberBonuses: this.options.allowLocalDebugMemberBonuses,
      }),
      publicEvents: this.getPublicEventsSince(snapshotSeq),
      privateEvents: this.privateEventsBySeat[seat].filter(
        (event) => event.relatedPublicSeq > snapshotSeq
      ),
    };
  }

  getAuthoritativeRecoveryFrame(publicSeq: number): AuthoritativeRecoveryFrame | null {
    if (!this.authorityState) {
      return null;
    }

    const snapshotSeq = this.getRecoverySnapshotSeqAtOrBefore(publicSeq);
    if (snapshotSeq === undefined) {
      return null;
    }

    const snapshot = this.authoritySnapshots.get(snapshotSeq);
    if (!snapshot) {
      return null;
    }

    return {
      matchId: this.authorityState.gameId,
      snapshotPublicSeq: snapshotSeq,
      currentPublicSeq: this.publicEventSeq,
      gameState: cloneGameState(snapshot),
      publicEvents: this.getPublicEventsSince(snapshotSeq),
      sealedAudit: this.sealedAuditRecords.filter(
        (record) => record.relatedPublicSeq > snapshotSeq
      ),
      commandLog: this.commandLog.filter((record) => record.resultingPublicSeq > snapshotSeq),
    };
  }

  private getRecoverySnapshotSeqAtOrBefore(publicSeq: number): number | undefined {
    const snapshotSeqs = [...this.authoritySnapshots.keys()].sort((left, right) => left - right);
    if (snapshotSeqs.length === 0) {
      return undefined;
    }

    return snapshotSeqs.filter((seq) => seq <= publicSeq).at(-1);
  }

  /**
   * 获取当前公共事件序号
   */
  getCurrentPublicEventSeq(): number {
    return this.publicEventSeq;
  }

  /**
   * 获取当前活跃玩家 ID
   * 使用 phase-config 统一判断逻辑
   */
  getActivePlayerId(): string | null {
    if (!this.authorityState) {
      return null;
    }
    return getActivePlayerIdFromConfig(this.authorityState) ?? null;
  }

  /**
   * 检查指定玩家是否是当前活跃玩家
   * 使用 phase-config 统一判断逻辑，支持子阶段派生的活跃玩家
   */
  isActivePlayer(playerId: string): boolean {
    if (!this.authorityState) return false;
    return isPlayerActive(this.authorityState, playerId);
  }

  // ============================================
  // 私有方法
  // ============================================

  private validateCommand(state: GameState, command: GameCommand): string | null {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return '玩家不存在';
    }

    // 认输是终结本局的明确玩家意图。它不能被检视、费用或卡牌效果的中间步骤锁住，
    // 但一旦已经结束，仍必须由权威状态拒绝重复提交。
    if (command.type === GameCommandType.SURRENDER) {
      return state.isEnded || state.currentPhase === GamePhase.GAME_END
        ? '对局已结束，不能再认输'
        : null;
    }

    if (command.type === GameCommandType.ACK_CARD_ENTRANCE) {
      return state.entranceRuntime?.pending?.id === command.entranceId
        ? null
        : '登场演出已结束或已失效';
    }
    if (state.entranceRuntime?.pending) return '请等待双方登场演出结束';

    const policyDecision = getPlayerCommandPolicyDecision(
      state,
      command.playerId,
      command.type,
      this._gameMode,
      this.options.allowLocalDebugMemberBonuses
    );
    if (!policyDecision.allowed) {
      return policyDecision.reason ?? '当前不能执行该操作';
    }

    if (command.type === GameCommandType.SET_SOLITAIRE_MEMBER_BONUS) {
      return validateSolitaireBonus(state, command);
    }

    if (
      command.type === GameCommandType.REROLL_HEXTECH ||
      command.type === GameCommandType.SELECT_HEXTECH
    ) {
      return validateHextechCommand(state, command);
    }
    if (
      command.type === GameCommandType.ACTIVATE_HEXTECH ||
      command.type === GameCommandType.RESOLVE_HEXTECH_SEARCH
    )
      return validateHextechAbilityCommand(state, command);
    const canActError = this.validateCommandActor(state, command);
    if (canActError) {
      return canActError;
    }

    const inspectionContextError = this.validateInspectionCommandContext(state, command);
    if (inspectionContextError) {
      return inspectionContextError;
    }

    const commandAvailabilityError = this.validateCommandAvailability(state, command);
    if (commandAvailabilityError) {
      return commandAvailabilityError;
    }

    switch (command.type) {
      case GameCommandType.MULLIGAN: {
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        for (const cardId of command.cardIdsToMulligan) {
          if (!player.hand.cardIds.includes(cardId)) {
            return '换牌列表中存在不在手牌中的卡牌';
          }
        }
        return null;
      }
      case GameCommandType.SET_LIVE_CARD: {
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        if (!player.hand.cardIds.includes(command.cardId)) {
          return '卡牌当前不在手牌';
        }
        if (getManualOperationMode(state) === 'RULES' && command.faceDown !== true) {
          return 'Live 设置阶段必须将卡牌里侧放置';
        }
        return null;
      }
      case GameCommandType.UNSET_LIVE_CARD: {
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        if (!player.liveZone.cardIds.includes(command.cardId)) {
          return '卡牌当前不在己方 Live 区';
        }
        if (!getLiveSetCardIdsForPlayer(state, command.playerId).includes(command.cardId)) {
          return '只能撤回本次 Live 设置阶段盖下的卡牌';
        }
        if (player.liveZone.cardStates.get(command.cardId)?.face !== FaceState.FACE_DOWN) {
          return '只能撤回仍为里侧状态的盖牌';
        }
        return null;
      }
      case GameCommandType.TAP_MEMBER: {
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        if (player.memberSlots.slots[command.slot] !== command.cardId) {
          return '卡牌当前不在指定成员槽位';
        }
        return null;
      }
      case GameCommandType.TAP_ENERGY: {
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        if (!player.energyZone.cardIds.includes(command.cardId)) {
          return '卡牌当前不在能量区';
        }
        return null;
      }
      case GameCommandType.END_PHASE:
        return null;
      case GameCommandType.OPEN_INSPECTION: {
        if (command.count <= 0) {
          return '检视数量必须大于 0';
        }
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        const sourceZone =
          command.sourceZone === ZoneType.ENERGY_DECK ? player.energyDeck : player.mainDeck;
        const availableCount =
          command.sourceZone === ZoneType.MAIN_DECK
            ? sourceZone.cardIds.length + player.waitingRoom.cardIds.length
            : sourceZone.cardIds.length;
        if (availableCount < command.count) {
          return '来源区域卡牌数量不足';
        }
        if (
          state.inspectionContext &&
          state.inspectionContext.ownerPlayerId === command.playerId &&
          state.inspectionContext.sourceZone !== command.sourceZone
        ) {
          return '进行中的检视流程只能从同一来源区追加';
        }
        return null;
      }
      case GameCommandType.REVEAL_CHEER_CARD: {
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        if (player.mainDeck.cardIds.length === 0 && player.waitingRoom.cardIds.length === 0) {
          return '主卡组没有可翻开的应援牌';
        }
        return null;
      }
      case GameCommandType.REVEAL_INSPECTED_CARD:
      case GameCommandType.MOVE_INSPECTED_CARD_TO_TOP:
      case GameCommandType.MOVE_INSPECTED_CARD_TO_BOTTOM:
      case GameCommandType.MOVE_INSPECTED_CARD_TO_ZONE: {
        return this.validateInspectedCardOwnership(state, command.playerId, command.cardId);
      }
      case GameCommandType.MOVE_CARD_TO_INSPECTION: {
        if (!isCardInOwnedZone(state, command.playerId, command.fromZone, command.cardId)) {
          return '卡牌当前不在声明的来源区域';
        }
        return null;
      }
      case GameCommandType.REORDER_INSPECTED_CARD: {
        const ownershipError = this.validateInspectedCardOwnership(
          state,
          command.playerId,
          command.cardId
        );
        if (ownershipError) {
          return ownershipError;
        }
        const ownedCardIds = getOwnedInspectionCardIds(state, command.playerId);
        if (command.toIndex < 0 || command.toIndex >= ownedCardIds.length) {
          return '目标检视位置非法';
        }
        return null;
      }
      case GameCommandType.FINISH_INSPECTION_WITH_ARRANGEMENT: {
        return this.validateFinishInspectionWithArrangementCommand(state, command);
      }
      case GameCommandType.MOVE_RESOLUTION_CARD_TO_ZONE: {
        const ownershipError = this.validateResolutionCardOwnership(
          state,
          command.playerId,
          command.cardId
        );
        if (ownershipError) {
          return ownershipError;
        }
        if (
          command.toZone === ZoneType.MAIN_DECK &&
          command.position !== undefined &&
          command.position !== 'TOP' &&
          command.position !== 'BOTTOM'
        ) {
          return '主卡组移动位置非法';
        }
        return null;
      }
      case GameCommandType.MOVE_TABLE_CARD:
        if (
          !isZoneStrictPublicTableMove(command.fromZone) ||
          !isZoneStrictPublicTableMove(command.toZone)
        ) {
          return '跨公开/隐藏边界的移动必须使用专用命令';
        }
        if (!state.cardRegistry.has(command.cardId)) {
          return '卡牌不存在';
        }
        if (
          !isCardInOwnedZone(
            state,
            command.playerId,
            command.fromZone,
            command.cardId,
            command.sourceSlot
          )
        ) {
          return '卡牌当前不在声明的来源区域';
        }
        if (command.fromZone === ZoneType.MEMBER_SLOT && !command.sourceSlot) {
          return '成员区来源移动必须声明来源槽位';
        }
        if (command.toZone === ZoneType.MEMBER_SLOT && !command.targetSlot) {
          return '成员区目标移动必须声明目标槽位';
        }
        if (
          command.fromZone === ZoneType.MEMBER_SLOT &&
          command.toZone === ZoneType.MEMBER_SLOT &&
          command.sourceSlot === command.targetSlot &&
          state.players.find((player) => player.id === command.playerId)?.memberSlots.slots[
            command.sourceSlot!
          ] === command.cardId
        ) {
          return '目标槽位不能与来源槽位相同';
        }
        return validateCardMoveTarget(state, command.cardId, command.toZone, {
          fromZone: command.fromZone,
        });
      case GameCommandType.MOVE_MEMBER_TO_SLOT: {
        if (command.sourceSlot === command.targetSlot) {
          return '目标槽位不能与来源槽位相同';
        }
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        if (player.memberSlots.slots[command.sourceSlot] !== command.cardId) {
          return '卡牌当前不在来源成员槽位';
        }
        return null;
      }
      case GameCommandType.ATTACH_ENERGY_TO_MEMBER: {
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        if (!player.memberSlots.slots[command.targetSlot]) {
          return '目标成员槽位没有成员卡';
        }
        const card = state.cardRegistry.get(command.cardId);
        if (!card || card.data.cardType !== 'ENERGY') {
          return '只有能量牌可以附着到成员下方';
        }
        if (!isCardInOwnedZone(state, command.playerId, command.fromZone, command.cardId)) {
          return '能量牌当前不在声明的来源区域';
        }
        return null;
      }
      case GameCommandType.PLAY_MEMBER_TO_SLOT: {
        if (
          command.relayMode !== undefined &&
          !['NONE', 'SINGLE', 'DOUBLE'].includes(command.relayMode)
        ) {
          return '无效的登场支付方式';
        }
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        if (!player.hand.cardIds.includes(command.cardId)) {
          return '卡牌当前不在手牌';
        }
        const card = state.cardRegistry.get(command.cardId);
        if (!card || card.data.cardType !== 'MEMBER') {
          return '只有成员卡可以登场到成员区';
        }
        if (
          getManualOperationMode(state) === 'RULES' &&
          [
            command.targetSlot,
            ...(command.relayMode === 'DOUBLE' ? (command.relayReplacementSlots ?? []) : []),
          ].some((slot) => !canPlayMemberInStageSlotThisTurn(state, command.playerId, slot))
        ) {
          return '该成员区的成员本回合刚登场，不能再在此登场成员';
        }
        return null;
      }
      case GameCommandType.BEGIN_SPECIAL_MEMBER_PLAY: {
        if (
          hasPendingAbilityOrChoice(state) ||
          state.inspectionContext !== null ||
          (state.delegatedAbilitySequence ?? null) !== null
        ) {
          return '请先完成当前效果、检查时点或检视流程';
        }
        return validateBeginSpecialMemberPlay(state, command);
      }
      case GameCommandType.CONFIRM_SPECIAL_MEMBER_PLAY: {
        const pending = state.pendingSpecialMemberPlay ?? null;
        if (!pending || pending.id !== command.pendingId || pending.playerId !== command.playerId) {
          return '特殊登场选择窗口已失效';
        }
        return validateConfirmSpecialMemberPlay(state, command, pending);
      }
      case GameCommandType.CANCEL_SPECIAL_MEMBER_PLAY: {
        const pending = state.pendingSpecialMemberPlay ?? null;
        return pending && pending.id === command.pendingId && pending.playerId === command.playerId
          ? null
          : '特殊登场选择窗口已失效';
      }
      case GameCommandType.ACTIVATE_ABILITY: {
        if (state.activeEffect) {
          return '当前正在处理其他卡牌效果';
        }
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        const card = state.cardRegistry.get(command.cardId);
        if (!card || card.ownerId !== command.playerId) {
          return '卡牌不存在或不属于该玩家';
        }
        if (
          card.data.cardType !== CardType.MEMBER ||
          !isSupportedActivatedAbilityForCard(command.abilityId, card.data.cardCode, {
            game: state,
            playerId: command.playerId,
            sourceCardId: command.cardId,
          })
        ) {
          return '该卡牌没有这个起动效果';
        }
        const directDefinition = getCardAbilityDefinitions(card.data.cardCode).find(
          (ability) =>
            ability.category === CardAbilityCategory.ACTIVATED &&
            ability.implemented &&
            ability.abilityId === command.abilityId
        );
        if (directDefinition && command.abilityInstanceId !== undefined) {
          return '直接起动效果不接受授予能力实例';
        }
        const grantedAbility = directDefinition
          ? null
          : command.abilityInstanceId
            ? getGrantedActivatedAbilityDefinition(
                state,
                command.playerId,
                command.cardId,
                command.abilityId,
                command.abilityInstanceId
              )
            : null;
        if (!directDefinition && !grantedAbility) {
          return '该授予起动效果实例已失效';
        }
        const grantedDefinition = grantedAbility?.definition ?? null;
        const sourceZone =
          directDefinition?.sourceZone ??
          grantedDefinition?.sourceZone ??
          CardAbilitySourceZone.STAGE_MEMBER;
        if (sourceZone === CardAbilitySourceZone.WAITING_ROOM) {
          if (!player.waitingRoom.cardIds.includes(command.cardId)) {
            return '起动效果来源卡当前不在自己的休息室';
          }
        } else if (sourceZone === CardAbilitySourceZone.HAND) {
          if (!player.hand.cardIds.includes(command.cardId)) {
            return '起动效果来源卡当前不在自己的手牌';
          }
        } else if (!Object.values(player.memberSlots.slots).includes(command.cardId)) {
          return '起动效果来源成员当前不在舞台';
        }
        const sourceDefinition = directDefinition ?? grantedDefinition;
        if (
          sourceDefinition &&
          !isActivatedAbilityDefinitionAvailableForSource(
            state,
            command.playerId,
            command.cardId,
            sourceDefinition
          )
        ) {
          return '起动效果来源成员当前状态不满足发动条件';
        }
        const limitStatus = getActivatedAbilityLimitStatus(
          state,
          command.playerId,
          command.abilityId,
          command.cardId,
          command.abilityInstanceId
        );
        if (limitStatus && limitStatus.remaining <= 0) {
          return `该起动效果本回合已发动 ${limitStatus.used}/${limitStatus.limit} 次`;
        }
        return null;
      }
      case GameCommandType.MOVE_PUBLIC_CARD_TO_WAITING_ROOM:
      case GameCommandType.MOVE_PUBLIC_CARD_TO_HAND:
      case GameCommandType.MOVE_PUBLIC_CARD_TO_ENERGY_DECK: {
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        const card = state.cardRegistry.get(command.cardId);
        if (!card) {
          return '卡牌不存在';
        }
        if (
          !isCardInOwnedZone(
            state,
            command.playerId,
            command.fromZone,
            command.cardId,
            'sourceSlot' in command ? command.sourceSlot : undefined
          )
        ) {
          return '卡牌当前不在声明的公开区域';
        }
        const targetZone =
          command.type === GameCommandType.MOVE_PUBLIC_CARD_TO_ENERGY_DECK
            ? ZoneType.ENERGY_DECK
            : command.type === GameCommandType.MOVE_PUBLIC_CARD_TO_HAND
              ? ZoneType.HAND
              : ZoneType.WAITING_ROOM;
        return validateCardMoveTarget(state, command.cardId, targetZone, {
          fromZone: command.fromZone,
        });
      }
      case GameCommandType.MOVE_OWNED_CARD_TO_ZONE: {
        if (!isCardInOwnedZone(state, command.playerId, command.fromZone, command.cardId)) {
          return '卡牌当前不在声明的己方区域';
        }
        if (command.fromZone === ZoneType.HAND && command.toZone === ZoneType.LIVE_ZONE) {
          if (state.currentPhase === GamePhase.LIVE_SET_PHASE) {
            return 'Live 设置阶段手牌放入 Live 区必须使用 Live 放置命令';
          }
          const player = state.players.find((candidate) => candidate.id === command.playerId);
          if (!player) {
            return '玩家不存在';
          }
          if (
            player.liveZone.cardIds.length >= getLiveSetCardLimitForPlayer(state, command.playerId)
          ) {
            return '已达到 Live 卡放置上限';
          }
          const card = state.cardRegistry.get(command.cardId);
          if (!card || card.data.cardType !== CardType.LIVE) {
            return '只有 LIVE 卡可以自由拖入 Live 区';
          }
        }
        if (command.toZone === ZoneType.MEMBER_SLOT && !command.targetSlot) {
          return '成员区目标移动必须声明目标槽位';
        }
        const card = state.cardRegistry.get(command.cardId);
        if (
          card?.data.cardType === CardType.MEMBER &&
          command.fromZone === ZoneType.HAND &&
          command.toZone === ZoneType.MEMBER_SLOT
        ) {
          return '手牌成员登场到成员区必须使用专用登场命令';
        }
        return validateCardMoveTarget(state, command.cardId, command.toZone, {
          fromZone: command.fromZone,
        });
      }
      case GameCommandType.FINISH_INSPECTION:
        if (getOwnedInspectionCardIds(state, command.playerId).length > 0) {
          return '检视区仍有未处理的卡牌';
        }
        return null;
      case GameCommandType.CONFIRM_STEP: {
        if (state.currentSubPhase !== command.subPhase) {
          return `当前子阶段不是 ${command.subPhase}`;
        }
        if (getManualOperationMode(state) === 'RULES') {
          const blockedReason = getRulesModeConfirmStepBlockedReason(state, command.playerId);
          if (blockedReason) {
            return blockedReason;
          }
        }
        if (command.subPhase === SubPhase.RESULT_SETTLEMENT) {
          const currentSettlementPlayerId = getCurrentSuccessLiveSettlementPlayerId(state);
          const allSettlementsCompleted = haveAllSuccessLiveSettlementsCompleted(state);
          if (allSettlementsCompleted) {
            return state.liveResolution.liveWinnerIds.includes(command.playerId)
              ? null
              : '当前玩家不是本轮胜者';
          }
          if (currentSettlementPlayerId !== command.playerId) {
            return '当前不是你的成功 Live 结算顺序';
          }
          const hasCandidates =
            getSuccessLiveSelectionCandidateIds(state, command.playerId).length > 0;
          if (
            hasCandidates &&
            getManualOperationMode(state) === 'RULES' &&
            !this.canSkipSuccessLiveSelectionInRulesMode()
          ) {
            return '规则模式下必须选择1张成功 Live';
          }
          if (hasCandidates && command.skipSuccessLiveSelection !== true) {
            return '请先选择成功 Live，或使用全部放置入休息室';
          }
        }
        return null;
      }
      case GameCommandType.DRAW_CARD_TO_HAND: {
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        if (player.mainDeck.cardIds.length === 0 && player.waitingRoom.cardIds.length === 0) {
          return '主卡组没有可抽取的卡牌';
        }
        return null;
      }
      case GameCommandType.DRAW_ENERGY_TO_ZONE: {
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        if (player.energyDeck.cardIds.length === 0) {
          return '能量卡组没有可放置的卡牌';
        }
        if (player.energyDeck.cardIds[0] !== command.cardId) {
          return '只能从能量卡组顶放置能量牌';
        }
        const card = state.cardRegistry.get(command.cardId);
        if (!card) {
          return '卡牌不存在';
        }
        if (card.data.cardType !== 'ENERGY') {
          return '只有能量牌可以放置到能量区';
        }
        return null;
      }
      case GameCommandType.RETURN_HAND_CARD_TO_TOP: {
        const player = state.players.find((candidate) => candidate.id === command.playerId);
        if (!player) {
          return '玩家不存在';
        }
        if (!player.hand.cardIds.includes(command.cardId)) {
          return '卡牌当前不在手牌';
        }
        return null;
      }
      case GameCommandType.CONFIRM_COST_PAYMENT: {
        const payment = state.pendingCostPayment;
        if (!payment) {
          return '当前没有待支付费用';
        }
        if (payment.id !== command.paymentId) {
          return '费用支付请求不匹配';
        }
        if (payment.playerId !== command.playerId) {
          return '当前不是该玩家支付费用';
        }
        if (command.energyCardIds.length !== payment.finalEnergyCost) {
          return `需要选择 ${payment.finalEnergyCost} 张能量支付费用`;
        }
        const uniqueEnergyIds = new Set(command.energyCardIds);
        if (uniqueEnergyIds.size !== command.energyCardIds.length) {
          return '不能重复选择同一张能量';
        }
        for (const energyCardId of command.energyCardIds) {
          if (!payment.payableEnergyCardIds.includes(energyCardId)) {
            return '选择的能量不能用于当前费用支付';
          }
        }
        return null;
      }
      case GameCommandType.CONFIRM_EFFECT_STEP: {
        if (!state.activeEffect) {
          return '当前没有正在处理的卡牌效果';
        }
        if (state.activeEffect.id !== command.effectId) {
          return '当前处理中的卡牌效果不匹配';
        }
        const publicSelectionAutoAdvance = getPublicCardSelectionAutoAdvanceMetadata(
          state.activeEffect
        );
        if (publicSelectionAutoAdvance) {
          if (
            command.publicCardSelectionAutoAdvanceAt !== publicSelectionAutoAdvance.autoAdvanceAt
          ) {
            return '公开展示推进请求已过期';
          }
          if (this.now() < publicSelectionAutoAdvance.autoAdvanceAt) {
            return '公开展示尚未结束';
          }
          if (
            command.selectedCardId !== undefined ||
            command.selectedCardIds !== undefined ||
            command.selectedSlot !== undefined ||
            command.resolveInOrder !== undefined ||
            command.selectedOptionId !== undefined ||
            command.selectedEffectOptionIds !== undefined ||
            command.selectedNumber !== undefined ||
            command.stageFormationMoveHistory !== undefined ||
            command.stageFormationPlacements !== undefined ||
            command.publicEffectChoiceAutoAdvanceAt !== undefined ||
            command.publicRevealAutoAdvanceAt !== undefined ||
            command.publicRevealGeneration !== undefined
          ) {
            return '公开展示推进不接受玩家选择';
          }
          return null;
        }
        const publicEffectChoiceAutoAdvance = getPublicEffectChoiceAutoAdvanceMetadata(
          state.activeEffect
        );
        if (publicEffectChoiceAutoAdvance) {
          if (
            command.publicEffectChoiceAutoAdvanceAt !== publicEffectChoiceAutoAdvance.autoAdvanceAt
          ) {
            return '效果选项公开推进请求已过期';
          }
          if (this.now() < publicEffectChoiceAutoAdvance.autoAdvanceAt) {
            return '效果选项公开展示尚未结束';
          }
          if (
            command.selectedCardId !== undefined ||
            command.selectedCardIds !== undefined ||
            command.selectedSlot !== undefined ||
            command.resolveInOrder !== undefined ||
            command.selectedOptionId !== undefined ||
            command.selectedEffectOptionIds !== undefined ||
            command.selectedNumber !== undefined ||
            command.stageFormationMoveHistory !== undefined ||
            command.stageFormationPlacements !== undefined ||
            command.publicCardSelectionAutoAdvanceAt !== undefined ||
            command.publicRevealAutoAdvanceAt !== undefined ||
            command.publicRevealGeneration !== undefined
          ) {
            return '效果选项公开推进不接受玩家选择';
          }
          return null;
        }
        const publicRevealAutoAdvance = getPublicRevealAutoAdvanceMetadata(state.activeEffect);
        if (isPublicRevealDwellEffect(state.activeEffect)) {
          if (!publicRevealAutoAdvance) {
            return '公开卡牌展示尚未初始化';
          }
          if (
            command.publicRevealAutoAdvanceAt !== publicRevealAutoAdvance.autoAdvanceAt ||
            command.publicRevealGeneration !== publicRevealAutoAdvance.generation
          ) {
            return '公开卡牌展示推进请求已过期';
          }
          if (this.now() < publicRevealAutoAdvance.autoAdvanceAt) {
            return '公开卡牌展示尚未结束';
          }
          if (
            command.selectedCardId !== undefined ||
            command.selectedCardIds !== undefined ||
            command.selectedSlot !== undefined ||
            command.resolveInOrder !== undefined ||
            command.selectedOptionId !== undefined ||
            command.selectedEffectOptionIds !== undefined ||
            command.selectedNumber !== undefined ||
            command.stageFormationMoveHistory !== undefined ||
            command.stageFormationPlacements !== undefined ||
            command.publicCardSelectionAutoAdvanceAt !== undefined ||
            command.publicEffectChoiceAutoAdvanceAt !== undefined
          ) {
            return '公开卡牌展示推进不接受玩家选择';
          }
          return null;
        }
        if (command.publicCardSelectionAutoAdvanceAt !== undefined) {
          return '当前效果不接受公开展示推进';
        }
        if (command.publicEffectChoiceAutoAdvanceAt !== undefined) {
          return '当前效果不接受效果选项公开推进';
        }
        if (
          command.publicRevealAutoAdvanceAt !== undefined ||
          command.publicRevealGeneration !== undefined
        ) {
          return '当前效果不接受公开卡牌展示推进';
        }
        if (state.activeEffect.awaitingPlayerId !== command.playerId) {
          return '当前不是该玩家确认卡牌效果';
        }
        const isSelectableCardReference = (selectedCardId: string): boolean =>
          state.activeEffect?.selectableCardVisibility === 'AWAITING_PLAYER_BLIND'
            ? resolveBlindCardSelectionToken(
                state.activeEffect.selectableCardIds ?? [],
                selectedCardId,
                typeof state.activeEffect.metadata?.blindSelectionVersion === 'number'
                  ? state.activeEffect.metadata.blindSelectionVersion
                  : undefined
              ) !== null
            : state.activeEffect?.selectableCardIds?.includes(selectedCardId) === true;
        if (command.selectedCardId && !isSelectableCardReference(command.selectedCardId)) {
          return '选择的卡牌不能用于当前效果';
        }
        if (command.selectedCardIds) {
          if (state.activeEffect.selectableCardMode !== 'ORDERED_MULTI') {
            return '当前效果不能选择多张卡牌';
          }
          const uniqueSelectedCardIds = new Set(command.selectedCardIds);
          if (uniqueSelectedCardIds.size !== command.selectedCardIds.length) {
            return '不能重复选择同一张卡牌';
          }
          const minCount = state.activeEffect.minSelectableCards ?? 0;
          const maxCount =
            state.activeEffect.maxSelectableCards ??
            state.activeEffect.selectableCardIds?.length ??
            0;
          if (
            command.selectedCardIds.length < minCount ||
            command.selectedCardIds.length > maxCount
          ) {
            return '选择的卡牌数量不符合当前效果';
          }
          for (const cardId of command.selectedCardIds) {
            if (!isSelectableCardReference(cardId)) {
              return '选择的卡牌不能用于当前效果';
            }
          }
        }
        if (command.selectedCardId === null && state.activeEffect.canSkipSelection !== true) {
          return '当前效果不能不选择卡牌';
        }
        if (
          command.selectedSlot &&
          !state.activeEffect.selectableSlots?.includes(command.selectedSlot)
        ) {
          return '选择的成员区不能用于当前效果';
        }
        if (command.resolveInOrder === true && state.activeEffect.canResolveInOrder !== true) {
          return '当前效果不能顺序发动';
        }
        if (
          command.selectedOptionId &&
          !state.activeEffect.effectChoice &&
          !state.activeEffect.selectableOptions?.some(
            (option) => option.id === command.selectedOptionId
          )
        ) {
          return '选择的选项不能用于当前效果';
        }
        if (state.activeEffect.effectChoice) {
          const choice = state.activeEffect.effectChoice;
          if (
            choice.mode === 'SINGLE' &&
            (choice.minSelections !== 1 || choice.maxSelections !== 1)
          ) {
            return '当前单选效果的选择数量配置无效';
          }
          if (
            command.selectedEffectOptionIds !== undefined &&
            command.selectedOptionId !== undefined
          ) {
            return '当前效果不能同时提交新旧效果选项';
          }
          const selectedOptionIds =
            command.selectedEffectOptionIds ??
            (choice.mode === 'SINGLE' && command.selectedOptionId
              ? [command.selectedOptionId]
              : undefined);
          if (!selectedOptionIds) {
            if (command.selectedCardId !== null || state.activeEffect.canSkipSelection !== true) {
              return '当前效果需要选择效果选项';
            }
          } else {
            if (
              selectedOptionIds.length < choice.minSelections ||
              selectedOptionIds.length > choice.maxSelections ||
              (choice.mode === 'SINGLE' && selectedOptionIds.length > 1)
            ) {
              return '选择的效果选项数量不符合当前效果';
            }
            if (new Set(selectedOptionIds).size !== selectedOptionIds.length) {
              return '不能重复选择同一个效果选项';
            }
            if (
              selectedOptionIds.some((optionId) => {
                const option = choice.options.find((candidate) => candidate.id === optionId);
                return !option || option.selectable === false;
              })
            ) {
              return '选择的效果选项不能用于当前效果';
            }
          }
        } else if (command.selectedEffectOptionIds !== undefined) {
          return '当前效果不接受结构化效果选项';
        }
        if (command.stageFormationMoveHistory || command.stageFormationPlacements) {
          if (!state.activeEffect.stageFormation) {
            return '当前效果不能进行站位变换';
          }
          const validSlots = new Set(Object.values(SlotPosition));
          if (
            command.stageFormationMoveHistory?.some((entry) => !validSlots.has(entry.toSlot)) ||
            command.stageFormationPlacements?.some((entry) => !validSlots.has(entry.toSlot))
          ) {
            return '站位变换包含非法成员区';
          }
        }
        const numericInput = state.activeEffect.numericInput;
        if (numericInput) {
          if (
            typeof command.selectedNumber !== 'number' ||
            !Number.isFinite(command.selectedNumber)
          ) {
            return '当前效果需要输入数字';
          }
          if (numericInput.integerOnly === true && !Number.isInteger(command.selectedNumber)) {
            return '当前效果需要输入整数';
          }
          if (typeof numericInput.min === 'number' && command.selectedNumber < numericInput.min) {
            return '输入数字低于当前效果允许范围';
          }
          if (typeof numericInput.max === 'number' && command.selectedNumber > numericInput.max) {
            return '输入数字高于当前效果允许范围';
          }
        } else if (command.selectedNumber !== undefined) {
          return '当前效果不能输入数字';
        }
        return null;
      }
      case GameCommandType.SUBMIT_JUDGMENT:
        if (getManualOperationMode(state) === 'RULES' && command.judgmentResults.size > 0) {
          return '规则模式下应使用当前自动判定结果';
        }
        return null;
      case GameCommandType.SUBMIT_SCORE: {
        const currentScore = state.liveResolution.playerScores.get(command.playerId) ?? 0;
        if (
          getManualOperationMode(state) === 'RULES' &&
          command.adjustedScore !== undefined &&
          command.adjustedScore !== currentScore
        ) {
          return '规则模式下不能手动修改 Live 得分';
        }
        return null;
      }
      case GameCommandType.SELECT_SUCCESS_LIVE: {
        if (
          getManualOperationMode(state) === 'RULES' &&
          state.currentSubPhase !== SubPhase.RESULT_SETTLEMENT
        ) {
          return '请在成功 Live 结算流程中选择卡牌';
        }
        if (!isCardInOwnedZone(state, command.playerId, ZoneType.LIVE_ZONE, command.cardId)) {
          return '卡牌当前不在己方 Live 区';
        }
        if (!canLiveCardEnterSuccessZone(state, command.playerId, command.cardId)) {
          return '该 Live 不能放置入成功LIVE卡区';
        }
        if (state.currentSubPhase === SubPhase.RESULT_SETTLEMENT) {
          if (getCurrentSuccessLiveSettlementPlayerId(state) !== command.playerId) {
            return '当前不是你的成功 Live 结算顺序';
          }
          if (
            !getSuccessLiveSelectionCandidateIds(state, command.playerId).includes(command.cardId)
          ) {
            return '该 Live 不是本轮可进入成功区的候选';
          }
        }
        return null;
      }
      default:
        return null;
    }
  }

  private validateCommandAvailability(state: GameState, command: GameCommand): string | null {
    const isSuccessEffectWindow = isResultSuccessEffectSubPhase(state.currentSubPhase);
    const isOwnDeskFreeDragWindowOpen = isOwnDeskFreeDragWindow(
      state.currentPhase,
      state.currentSubPhase
    );

    switch (command.type) {
      case GameCommandType.MULLIGAN:
        return state.currentPhase === GamePhase.MULLIGAN_PHASE ? null : '当前不是换牌阶段';
      case GameCommandType.SET_LIVE_CARD:
        return state.currentPhase === GamePhase.LIVE_SET_PHASE ? null : '当前不是 Live 设置阶段';
      case GameCommandType.UNSET_LIVE_CARD:
        return state.currentPhase === GamePhase.LIVE_SET_PHASE &&
          (state.currentSubPhase === SubPhase.LIVE_SET_FIRST_PLAYER ||
            state.currentSubPhase === SubPhase.LIVE_SET_SECOND_PLAYER)
          ? null
          : '当前不是 Live 设置操作时点';
      case GameCommandType.END_PHASE:
        if (getManualOperationMode(state) === 'FREE') {
          return null;
        }
        return state.currentPhase === GamePhase.MAIN_PHASE &&
          state.currentSubPhase === SubPhase.NONE
          ? null
          : '只能在自己的主要阶段结束阶段';
      case GameCommandType.TAP_ENERGY:
        return isOwnDeskFreeDragWindowOpen ? null : '当前不是可自由整理阶段';
      case GameCommandType.OPEN_INSPECTION:
        return isOwnDeskFreeDragWindowOpen ? null : '当前不是可检视阶段';
      case GameCommandType.CONFIRM_COST_PAYMENT:
        return state.pendingCostPayment ? null : '当前没有待支付费用';
      case GameCommandType.CONFIRM_SPECIAL_MEMBER_PLAY:
      case GameCommandType.CANCEL_SPECIAL_MEMBER_PLAY:
        return state.pendingSpecialMemberPlay ? null : '当前没有待处理的特殊登场';
      case GameCommandType.CONFIRM_EFFECT_STEP:
        return state.activeEffect ? null : '当前没有正在处理的卡牌效果';
      case GameCommandType.ACTIVATE_ABILITY:
        return state.currentPhase === GamePhase.MAIN_PHASE &&
          state.currentSubPhase === SubPhase.NONE
          ? null
          : '当前不是可发动起动效果的主阶段';
      case GameCommandType.TAP_MEMBER:
      case GameCommandType.MOVE_MEMBER_TO_SLOT:
      case GameCommandType.ATTACH_ENERGY_TO_MEMBER:
      case GameCommandType.DRAW_CARD_TO_HAND:
      case GameCommandType.RETURN_HAND_CARD_TO_TOP:
        return isOwnDeskFreeDragWindowOpen ? null : '当前不是可自由整理阶段';
      case GameCommandType.PLAY_MEMBER_TO_SLOT:
      case GameCommandType.BEGIN_SPECIAL_MEMBER_PLAY:
        if (getManualOperationMode(state) === 'FREE') {
          return isOwnDeskFreeDragWindowOpen ? null : '当前不是可自由登场阶段';
        }
        return state.currentPhase === GamePhase.MAIN_PHASE &&
          state.currentSubPhase === SubPhase.NONE
          ? null
          : '只能在自己的主要阶段登场成员';
      case GameCommandType.MOVE_TABLE_CARD:
      case GameCommandType.MOVE_PUBLIC_CARD_TO_WAITING_ROOM:
        return this.isLiveDeskMoveStageExempt(state, command) || isOwnDeskFreeDragWindowOpen
          ? null
          : '当前不是可自由整理阶段';
      case GameCommandType.DRAW_ENERGY_TO_ZONE:
        return isOwnDeskFreeDragWindowOpen ? null : '当前不是可放置能量阶段';
      case GameCommandType.MOVE_PUBLIC_CARD_TO_HAND:
      case GameCommandType.MOVE_PUBLIC_CARD_TO_ENERGY_DECK:
        return this.isLiveDeskMoveStageExempt(state, command) || isOwnDeskFreeDragWindowOpen
          ? null
          : '当前不是可回手阶段';
      case GameCommandType.MOVE_OWNED_CARD_TO_ZONE:
        return this.isLiveDeskMoveStageExempt(state, command) || isOwnDeskFreeDragWindowOpen
          ? null
          : '当前不是可拖拽阶段';
      case GameCommandType.REVEAL_CHEER_CARD:
      case GameCommandType.MOVE_RESOLUTION_CARD_TO_ZONE:
        return state.currentSubPhase === SubPhase.PERFORMANCE_JUDGMENT || isSuccessEffectWindow
          ? null
          : '当前不是可操作判定区的子阶段';
      case GameCommandType.MOVE_CARD_TO_INSPECTION:
        return null;
      case GameCommandType.CONFIRM_PERFORMANCE_OUTCOME:
      case GameCommandType.SUBMIT_JUDGMENT:
        return state.currentSubPhase === SubPhase.PERFORMANCE_JUDGMENT
          ? null
          : '当前不是 Live 判定子阶段';
      case GameCommandType.SUBMIT_SCORE:
        if (hasPendingAbilityOrChoice(state)) {
          return '请先处理待处理的卡牌效果或费用';
        }
        return state.currentSubPhase === SubPhase.RESULT_SCORE_CONFIRM
          ? null
          : '当前不是分数确认阶段';
      case GameCommandType.SELECT_SUCCESS_LIVE:
        if (getManualOperationMode(state) === 'RULES') {
          return state.currentSubPhase === SubPhase.RESULT_SETTLEMENT
            ? null
            : '当前不是成功 Live 结算阶段';
        }
        return state.currentSubPhase === SubPhase.RESULT_SETTLEMENT ||
          state.currentSubPhase === SubPhase.PERFORMANCE_JUDGMENT ||
          isSuccessEffectWindow
          ? null
          : '当前不是成功 Live 结算阶段';
      default:
        return null;
    }
  }

  private isLiveDeskMoveStageExempt(state: GameState, command: GameCommand): boolean {
    if (!('cardId' in command)) {
      return false;
    }

    const card = state.cardRegistry.get(command.cardId);
    if (card?.data.cardType !== CardType.LIVE) {
      return false;
    }

    switch (command.type) {
      case GameCommandType.MOVE_TABLE_CARD:
        return (
          command.fromZone === ZoneType.LIVE_ZONE ||
          command.toZone === ZoneType.LIVE_ZONE ||
          command.toZone === ZoneType.SUCCESS_ZONE
        );
      case GameCommandType.MOVE_PUBLIC_CARD_TO_HAND:
      case GameCommandType.MOVE_PUBLIC_CARD_TO_WAITING_ROOM:
        return command.fromZone === ZoneType.LIVE_ZONE;
      default:
        return false;
    }
  }

  private validateInspectionCommandContext(state: GameState, command: GameCommand): string | null {
    const inspectionContext = state.inspectionContext;
    const activeEffectControlsInspection = isActiveEffectControlledInspection(
      state,
      command.playerId
    );

    if (command.type === GameCommandType.OPEN_INSPECTION && state.activeEffect) {
      return '当前正在处理卡牌效果，不能打开普通检视区';
    }

    if (
      activeEffectControlsInspection &&
      isActiveEffectBlockedInspectionCommandType(command.type)
    ) {
      return '当前检视由卡牌效果处理，请通过效果窗口确认';
    }

    if (!inspectionContext) {
      if (isInspectionCommandType(command.type)) {
        return '当前没有进行中的检视流程';
      }
      return null;
    }

    if (command.playerId !== inspectionContext.ownerPlayerId) {
      if (isInspectionCommandType(command.type)) {
        return '当前正在等待检视玩家完成操作';
      }
      return null;
    }

    if (isBlockedDuringInspection(command.type)) {
      return '当前处于检视流程，请先完成检视';
    }

    return null;
  }

  private validateCommandActor(state: GameState, command: GameCommand): string | null {
    const pendingSpecialPlay = state.pendingSpecialMemberPlay ?? null;
    if (pendingSpecialPlay) {
      if (
        pendingSpecialPlay.playerId === command.playerId &&
        (command.type === GameCommandType.CONFIRM_SPECIAL_MEMBER_PLAY ||
          command.type === GameCommandType.CANCEL_SPECIAL_MEMBER_PLAY)
      ) {
        return null;
      }
      return '当前正在等待特殊登场选择';
    }

    if (state.pendingCostPayment) {
      if (
        command.type === GameCommandType.CONFIRM_COST_PAYMENT &&
        state.pendingCostPayment.playerId === command.playerId
      ) {
        return null;
      }
      return '当前正在等待费用支付';
    }

    // 卡牌效果可让等待玩家操作另一玩家拥有的检视牌，效果 actor 授权必须先于检视 owner 闸门。
    // 公开展示的 deadline、token 与无选择载荷仍由 validateCommand 的细粒度分支校验。
    if (
      command.type === GameCommandType.CONFIRM_EFFECT_STEP &&
      (state.activeEffect?.awaitingPlayerId === command.playerId ||
        isPublicCardSelectionAutoAdvanceEffect(state.activeEffect) ||
        isPublicEffectChoiceAutoAdvanceEffect(state.activeEffect) ||
        isPublicRevealDwellEffect(state.activeEffect))
    ) {
      return null;
    }

    if (state.inspectionContext) {
      if (state.inspectionContext.ownerPlayerId === command.playerId) {
        return null;
      }
      // 非检视所有者在检视期间：不允许开启自己的检视（不支持并发检视），
      // 但自由拖拽命令仍可使用——不应因一方检视而锁死另一方桌面操作。
      if (command.type === GameCommandType.OPEN_INSPECTION) {
        return '对方正在检视，无法同时开启检视';
      }
      if (
        getManualOperationMode(state) === 'FREE' &&
        isOwnDeskFreeDragCommand(command.type) &&
        isOwnDeskFreeDragWindow(state.currentPhase, state.currentSubPhase)
      ) {
        return null;
      }
      if (this.isLiveDeskMoveStageExempt(state, command)) {
        return null;
      }
      // 非检视所有者的非自由拖拽命令在检视期间仍被拒绝
      return '当前正在等待检视玩家完成操作';
    }

    if (
      getManualOperationMode(state) === 'FREE' &&
      isOwnDeskFreeDragCommand(command.type) &&
      isOwnDeskFreeDragWindow(state.currentPhase, state.currentSubPhase)
    ) {
      return null;
    }

    if (this.isLiveDeskMoveStageExempt(state, command)) {
      return null;
    }

    if (state.waitingPlayerId !== null) {
      return state.waitingPlayerId === command.playerId ? null : '当前不是该玩家的操作时机';
    }

    return isPlayerActive(state, command.playerId) ? null : '当前不是该玩家的操作时机';
  }

  private validateInspectedCardOwnership(
    state: GameState,
    playerId: string,
    cardId: string
  ): string | null {
    if (!state.inspectionContext) {
      return '当前没有进行中的检视流程';
    }

    if (state.inspectionContext.ownerPlayerId !== playerId) {
      return '不能操作不属于自己的检视牌';
    }

    if (!state.inspectionZone.cardIds.includes(cardId)) {
      return '卡牌当前不在检视区';
    }

    const card = state.cardRegistry.get(cardId);
    if (!card) {
      return '卡牌不存在';
    }

    if (card.ownerId !== playerId) {
      return '不能操作不属于自己的检视牌';
    }

    return null;
  }

  private validateResolutionCardOwnership(
    state: GameState,
    playerId: string,
    cardId: string
  ): string | null {
    if (!state.resolutionZone.cardIds.includes(cardId)) {
      return '卡牌当前不在解决区';
    }

    const card = state.cardRegistry.get(cardId);
    if (!card) {
      return '卡牌不存在';
    }

    if (card.ownerId !== playerId) {
      return '不能操作不属于自己的解决区卡牌';
    }

    return null;
  }

  private applyCommand(state: GameState, command: GameCommand): CommandExecutionResult {
    switch (command.type) {
      case GameCommandType.SET_SOLITAIRE_MEMBER_BONUS:
        return {
          success: true,
          gameState: setSolitaireBonus(state, command),
          declarationType: command.type,
        };
      case GameCommandType.ACTIVATE_HEXTECH:
      case GameCommandType.RESOLVE_HEXTECH_SEARCH: {
        let next = applyHextechAbilityCommand(
          state,
          command,
          this.options.randomInt ?? secureRandomInt
        );
        if (!hasPendingHextechInput(next)) {
          next =
            command.type === GameCommandType.RESOLVE_HEXTECH_SEARCH &&
            state.currentPhase === GamePhase.ACTIVE_PHASE
              ? this.gameService.resumeHextechTurnStart(next)
              : this.gameService.executeCheckTiming(next).gameState;
        }
        return { success: true, gameState: next, declarationType: command.type };
      }
      case GameCommandType.REROLL_HEXTECH:
      case GameCommandType.SELECT_HEXTECH: {
        let next = applyHextechCommand(state, command, this.options.randomInt ?? secureRandomInt);
        const selection = next.hextech!.draft!.pending;
        if (!hasPendingHextechInput(next)) next = this.gameService.resumeHextechTurnStart(next);
        return {
          success: true,
          gameState: next,
          declarationType: command.type,
          sealedAuditRecords: [
            {
              type:
                command.type === GameCommandType.SELECT_HEXTECH
                  ? 'HEXTECH_SELECTION_LOCKED'
                  : 'HEXTECH_RANDOM_RESULT',
              actorSeat: getSeatForPlayer(state, command.playerId)!,
              payload: { command, selection: selection ?? null },
            },
          ],
        };
      }
      case GameCommandType.ACK_CARD_ENTRANCE: {
        const runtime = state.entranceRuntime!;
        const pending = runtime.pending!;
        const waitingPlayerIds = runtime.singleViewer
          ? []
          : pending.waitingPlayerIds.filter((id) => id !== command.playerId);
        const next = {
          ...state,
          entranceRuntime: {
            ...runtime,
            pending: waitingPlayerIds.length ? { ...pending, waitingPlayerIds } : null,
          },
        };
        return {
          success: true,
          gameState: waitingPlayerIds.length
            ? next
            : this.gameService.executeCheckTiming(next).gameState,
        };
      }
      case GameCommandType.MULLIGAN:
        return this.applyMulliganCommand(state, command);
      case GameCommandType.SET_LIVE_CARD:
        return this.applySetLiveCardCommand(state, command);
      case GameCommandType.UNSET_LIVE_CARD:
        return this.applyUnsetLiveCardCommand(state, command);
      case GameCommandType.TAP_MEMBER:
        return this.applyTapMemberCommand(state, command);
      case GameCommandType.TAP_ENERGY:
        return this.applyTapEnergyCommand(state, command);
      case GameCommandType.END_PHASE:
        return this.applyEndPhaseCommand(state, command);
      case GameCommandType.OPEN_INSPECTION:
        return this.applyOpenInspectionCommand(state, command);
      case GameCommandType.REVEAL_CHEER_CARD:
        return this.applyRevealCheerCardCommand(state, command);
      case GameCommandType.REVEAL_INSPECTED_CARD:
        return this.applyRevealInspectedCardCommand(state, command);
      case GameCommandType.MOVE_INSPECTED_CARD_TO_TOP:
        return this.applyMoveInspectedCardToTopCommand(state, command);
      case GameCommandType.MOVE_INSPECTED_CARD_TO_BOTTOM:
        return this.applyMoveInspectedCardToBottomCommand(state, command);
      case GameCommandType.MOVE_INSPECTED_CARD_TO_ZONE:
        return this.applyMoveInspectedCardToZoneCommand(state, command);
      case GameCommandType.MOVE_CARD_TO_INSPECTION:
        return this.applyMoveCardToInspectionCommand(state, command);
      case GameCommandType.REORDER_INSPECTED_CARD:
        return this.applyReorderInspectedCardCommand(state, command);
      case GameCommandType.FINISH_INSPECTION_WITH_ARRANGEMENT:
        return this.applyFinishInspectionWithArrangementCommand(state, command);
      case GameCommandType.MOVE_RESOLUTION_CARD_TO_ZONE:
        return this.applyMoveResolutionCardToZoneCommand(state, command);
      case GameCommandType.MOVE_TABLE_CARD:
        return this.applyMoveTableCardCommand(state, command);
      case GameCommandType.MOVE_MEMBER_TO_SLOT:
        return this.applyMoveMemberToSlotCommand(state, command);
      case GameCommandType.ATTACH_ENERGY_TO_MEMBER:
        return this.applyAttachEnergyToMemberCommand(state, command);
      case GameCommandType.PLAY_MEMBER_TO_SLOT:
        return this.applyPlayMemberToSlotCommand(state, command);
      case GameCommandType.BEGIN_SPECIAL_MEMBER_PLAY:
        return this.applyBeginSpecialMemberPlayCommand(state, command);
      case GameCommandType.CONFIRM_SPECIAL_MEMBER_PLAY:
        return this.applyConfirmSpecialMemberPlayCommand(state, command);
      case GameCommandType.CANCEL_SPECIAL_MEMBER_PLAY:
        return this.applyCancelSpecialMemberPlayCommand(state, command);
      case GameCommandType.ACTIVATE_ABILITY:
        return this.applyActivateAbilityCommand(state, command);
      case GameCommandType.MOVE_PUBLIC_CARD_TO_WAITING_ROOM:
        return this.applyMovePublicCardToWaitingRoomCommand(state, command);
      case GameCommandType.MOVE_PUBLIC_CARD_TO_HAND:
        return this.applyMovePublicCardToHandCommand(state, command);
      case GameCommandType.MOVE_PUBLIC_CARD_TO_ENERGY_DECK:
        return this.applyMovePublicCardToEnergyDeckCommand(state, command);
      case GameCommandType.MOVE_OWNED_CARD_TO_ZONE:
        return this.applyMoveOwnedCardToZoneCommand(state, command);
      case GameCommandType.FINISH_INSPECTION:
        return this.applyFinishInspectionCommand(state, command);
      case GameCommandType.CONFIRM_COST_PAYMENT:
        return this.applyConfirmCostPaymentCommand(state, command);
      case GameCommandType.CONFIRM_EFFECT_STEP:
        return this.applyConfirmEffectStepCommand(state, command);
      case GameCommandType.CONFIRM_STEP:
        return this.applyConfirmStepCommand(state, command);
      case GameCommandType.CONFIRM_PERFORMANCE_OUTCOME:
        return this.applyConfirmPerformanceOutcomeCommand(state, command);
      case GameCommandType.SUBMIT_JUDGMENT:
        return this.applySubmitJudgmentCommand(state, command);
      case GameCommandType.SUBMIT_SCORE:
        return this.applySubmitScoreCommand(state, command);
      case GameCommandType.SELECT_SUCCESS_LIVE:
        return this.applySelectSuccessLiveCommand(state, command);
      case GameCommandType.DRAW_CARD_TO_HAND:
        return this.applyDrawCardToHandCommand(state, command);
      case GameCommandType.DRAW_ENERGY_TO_ZONE:
        return this.applyDrawEnergyToZoneCommand(state, command);
      case GameCommandType.RETURN_HAND_CARD_TO_TOP:
        return this.applyReturnHandCardToTopCommand(state, command);
      case GameCommandType.SURRENDER:
        return this.applySurrenderCommand(state, command);
      default:
        return {
          success: false,
          gameState: state,
          error: `未支持的命令: ${(command as GameCommand).type}`,
        };
    }
  }

  private applySurrenderCommand(
    state: GameState,
    command: SurrenderCommand
  ): CommandExecutionResult {
    const winnerId = state.players.find((player) => player.id !== command.playerId)?.id ?? null;
    if (!winnerId) {
      return { success: false, gameState: state, error: '无法确定对手玩家' };
    }

    const ended = markGameEnded(state, GameEndReason.OPPONENT_SURRENDER, winnerId);
    return {
      success: true,
      gameState: {
        ...ended,
        waitingForInput: false,
        waitingPlayerId: null,
        availableAbilityIds: [],
        pendingAbilities: [],
        checkTimingContext: null,
        pendingChoice: null,
        activeEffect: null,
        pendingCostPayment: null,
        pendingSpecialMemberPlay: null,
        delegatedAbilitySequence: null,
        // 终局停止效果，但保留检视区卡牌及其归属，不擅自结算未完成的卡牌移动。
        // 非空检视区仍需上下文，供终局投影与历史 checkpoint 复水使用。
        inspectionContext: state.inspectionZone.cardIds.length > 0 ? state.inspectionContext : null,
      },
      declarationType: 'SURRENDER',
    };
  }

  private applyMulliganCommand(state: GameState, command: MulliganCommand): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const result = this.gameService.processAction(
      state,
      createMulliganAction(command.playerId, command.cardIdsToMulligan)
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'MULLIGAN',
      declarationPublicValue: command.cardIdsToMulligan.length,
      privateEventsBySeat: {
        [actorSeat]: [
          {
            type: 'MULLIGAN_RESOLVED',
            payload: {
              returnedCardIds: [...command.cardIdsToMulligan],
              handCardIds: [...getPlayerHandCardIds(result.gameState, command.playerId)],
            },
          },
        ],
      },
      sealedAuditRecords: [
        {
          type: 'MULLIGAN_RESOLVED',
          actorSeat,
          payload: {
            returnedCardIds: [...command.cardIdsToMulligan],
            handCardIds: [...getPlayerHandCardIds(result.gameState, command.playerId)],
          },
        },
      ],
    };
  }

  private applySetLiveCardCommand(
    state: GameState,
    command: SetLiveCardCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const result = this.gameService.processAction(
      state,
      createSetLiveCardAction(command.playerId, command.cardId, command.faceDown)
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'SET_LIVE_CARD',
      declarationPublicValue: command.faceDown ? 'FACE_DOWN' : 'FACE_UP',
      extraPublicEvents: [
        command.faceDown
          ? buildCardMovedPublicEvent(state, result.gameState, actorSeat, command.cardId, {
              from: createOwnedZoneRef(ZoneType.HAND, actorSeat),
              to: buildZoneRefForMove(
                result.gameState,
                command.playerId,
                command.cardId,
                ZoneType.LIVE_ZONE
              ),
            })
          : buildCardRevealedAndMovedPublicEvent(result.gameState, actorSeat, command.cardId, {
              from: createOwnedZoneRef(ZoneType.HAND, actorSeat),
              to: buildZoneRefForMove(
                result.gameState,
                command.playerId,
                command.cardId,
                ZoneType.LIVE_ZONE
              ),
              reason: 'SET_LIVE_CARD',
            }),
      ],
    };
  }

  private applyUnsetLiveCardCommand(
    state: GameState,
    command: UnsetLiveCardCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const entryEventId = getCurrentTurnSetLiveEntryEventId(state, command.playerId, command.cardId);
    if (entryEventId === null) {
      return {
        success: false,
        gameState: state,
        error: '无法确认此卡本次 Live 设置阶段的盖牌记录',
      };
    }

    const result = this.gameService.processAction(
      state,
      createManualMoveCardAction(
        command.playerId,
        command.cardId,
        ZoneType.LIVE_ZONE,
        ZoneType.HAND,
        { liveDeskMoveExempt: true }
      )
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    const remainingLiveSetCardIds = getLiveSetCardIdsForPlayer(state, command.playerId).filter(
      (cardId) => cardId !== command.cardId
    );
    const gameState = addAction(
      setLiveSetCardIdsForPlayer(result.gameState, command.playerId, remainingLiveSetCardIds),
      'UNSET_LIVE_CARD',
      command.playerId,
      { cardId: command.cardId, entryEventId }
    );

    return {
      success: true,
      gameState,
      declarationType: 'UNSET_LIVE_CARD',
      declarationPublicValue: 'FACE_DOWN',
      extraPublicEvents: [
        buildCardMovedPublicEvent(state, gameState, actorSeat, command.cardId, {
          from: buildZoneRefForMove(state, command.playerId, command.cardId, ZoneType.LIVE_ZONE),
          to: buildZoneRefForMove(gameState, command.playerId, command.cardId, ZoneType.HAND),
        }),
      ],
    };
  }

  private applyTapMemberCommand(
    state: GameState,
    command: TapMemberCommand
  ): CommandExecutionResult {
    const result = this.gameService.processAction(
      state,
      createTapMemberAction(command.playerId, command.cardId, command.slot)
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }
    const stateWithMemberStateTriggers = enqueueTriggeredCardEffects(result.gameState, [
      TriggerCondition.ON_MEMBER_STATE_CHANGED,
    ]);
    const abilityResult = resolvePendingCardEffects(stateWithMemberStateTriggers);

    return {
      success: true,
      gameState: abilityResult.gameState,
      declarationType: 'TAP_MEMBER',
      declarationPublicValue: command.slot,
    };
  }

  private applyTapEnergyCommand(
    state: GameState,
    command: TapEnergyCommand
  ): CommandExecutionResult {
    const result = this.gameService.processAction(
      state,
      createTapEnergyAction(command.playerId, command.cardId)
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'ENERGY_STATE_TOGGLED',
      declarationPublicValue: command.cardId,
    };
  }

  private applyEndPhaseCommand(state: GameState, command: EndPhaseCommand): CommandExecutionResult {
    const result = this.gameService.processAction(state, createEndPhaseAction(command.playerId));
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'END_PHASE',
    };
  }

  private applyPreCommandRefreshIfNeeded(
    state: GameState,
    playerId: string,
    options?: {
      checkTopCount?: number;
    }
  ): { gameState: GameState; extraPublicEvents: PublicEventDraft[] } {
    const refreshActions = ruleActionProcessor.collectPendingRefreshActions(state, {
      checkTopPlayerId: playerId,
      checkTopCount: options?.checkTopCount,
    });

    if (refreshActions.length === 0) {
      return {
        gameState: state,
        extraPublicEvents: [],
      };
    }

    let workingState = state;
    const extraPublicEvents: PublicEventDraft[] = [];

    for (const action of refreshActions) {
      if (action.type !== RuleActionType.REFRESH || !action.affectedPlayerId) {
        continue;
      }

      const beforePlayer = getPlayerById(workingState, action.affectedPlayerId);
      const nextState = applyRuleActionResult(workingState, action, (cardId) => {
        const card = workingState.cardRegistry.get(cardId);
        return card?.data.cardType ?? null;
      });
      const afterPlayer = getPlayerById(nextState, action.affectedPlayerId);
      const ownerSeat = getSeatForPlayer(nextState, action.affectedPlayerId);
      const movedCount = beforePlayer?.waitingRoom.cardIds.length ?? 0;
      const mainDeckCountAfter = afterPlayer?.mainDeck.cardIds.length ?? 0;

      workingState = addAction(nextState, 'RULE_ACTION', null, {
        type: action.type,
        description: action.description,
        affectedPlayerId: action.affectedPlayerId,
        movedCount,
        mainDeckCountAfter,
        publicEventHandled: true,
      });

      if (ownerSeat) {
        extraPublicEvents.push({
          type: 'DeckRefreshed',
          source: 'SYSTEM',
          ownerSeat,
          movedCount,
          mainDeckCountAfter,
        });
      }
    }

    return {
      gameState: workingState,
      extraPublicEvents,
    };
  }

  private applyOpenInspectionCommand(
    initialState: GameState,
    command: OpenInspectionCommand
  ): CommandExecutionResult {
    const preRefreshResult =
      command.sourceZone === ZoneType.MAIN_DECK
        ? this.applyPreCommandRefreshIfNeeded(initialState, command.playerId, {
            checkTopCount: command.count,
          })
        : { gameState: initialState, extraPublicEvents: [] };
    let workingState = preRefreshResult.gameState;

    const player = workingState.players.find((candidate) => candidate.id === command.playerId);
    if (!player) {
      return { success: false, gameState: initialState, error: '玩家不存在' };
    }

    const actorSeat = getSeatForPlayer(workingState, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: initialState, error: '玩家不存在' };
    }

    const sourceZone =
      command.sourceZone === ZoneType.ENERGY_DECK ? player.energyDeck : player.mainDeck;
    const cardIds = sourceZone.cardIds.slice(0, command.count);
    const extraPublicEvents: PublicEventDraft[] = [
      ...preRefreshResult.extraPublicEvents,
      {
        type: 'CardsInspectedSummary',
        source: 'PLAYER',
        actorSeat,
        sourceZone: command.sourceZone,
        ownerSeat: actorSeat,
        count: cardIds.length,
      },
    ];

    for (const cardId of cardIds) {
      // Remove from source deck
      workingState = removeCardFromPlayerZone(
        workingState,
        command.playerId,
        cardId,
        command.sourceZone
      );
      // Add to inspection zone
      workingState = addCardToInspectionZone(workingState, cardId);

      extraPublicEvents.push(
        buildCardMovedPublicEvent(workingState, workingState, actorSeat, cardId, {
          from: createOwnedZoneRef(command.sourceZone, actorSeat),
          to: createInspectionZoneRef(actorSeat, workingState.inspectionZone.cardIds.length - 1),
        })
      );
    }

    if (command.sourceZone === ZoneType.MAIN_DECK) {
      const postRefreshResult = this.applyPreCommandRefreshIfNeeded(workingState, command.playerId);
      workingState = postRefreshResult.gameState;
      extraPublicEvents.push(...postRefreshResult.extraPublicEvents);
    }

    // Set or keep inspection context (append semantics)
    if (!workingState.inspectionContext) {
      workingState = withInspectionContext(workingState, {
        ownerPlayerId: command.playerId,
        sourceZone: command.sourceZone,
      });
    }

    return {
      success: true,
      gameState: workingState,
      extraPublicEvents,
      privateEventsBySeat: {
        [actorSeat]: [
          {
            type: 'INSPECTION_CANDIDATES',
            payload: {
              sourceZone: command.sourceZone,
              cardIds: [...cardIds],
              count: cardIds.length,
            },
          },
        ],
      },
      sealedAuditRecords: [
        {
          type: 'INSPECTION_OPENED',
          actorSeat,
          payload: {
            sourceZone: command.sourceZone,
            cardIds: [...cardIds],
            count: cardIds.length,
          },
        },
      ],
    };
  }

  private applyRevealCheerCardCommand(
    state: GameState,
    command: RevealCheerCardCommand
  ): CommandExecutionResult {
    const preRefreshResult = this.applyPreCommandRefreshIfNeeded(state, command.playerId);
    const actorSeat = getSeatForPlayer(preRefreshResult.gameState, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }
    const cheerDeckEdge = getCheerDeckEdgeForPlayer(preRefreshResult.gameState, command.playerId);

    const beforeOwnedResolution = new Set(
      getOwnedResolutionCardIds(preRefreshResult.gameState, command.playerId)
    );
    const result = this.gameService.processAction(
      preRefreshResult.gameState,
      createPerformCheerAction(command.playerId, 1)
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    const afterOwnedResolution = getOwnedResolutionCardIds(result.gameState, command.playerId);
    const revealedCardId = afterOwnedResolution.find(
      (cardId) => !beforeOwnedResolution.has(cardId)
    );
    if (!revealedCardId) {
      return {
        success: true,
        gameState: result.gameState,
        declarationType: 'CHEER_REVEALED',
        declarationPublicValue: 0,
        extraPublicEvents: [...preRefreshResult.extraPublicEvents],
      };
    }

    const revealedState = revealResolutionCard(result.gameState, revealedCardId);
    const adjustedState = syncHsBp6027ManualCheerAdjustment(
      revealedState,
      command.playerId,
      {
        allowCreate: true,
      },
      {
        resolvePendingCardEffects,
        continuePendingCardEffects: (nextState) => resolvePendingCardEffects(nextState).gameState,
      }
    );

    return {
      success: true,
      gameState: adjustedState,
      declarationType: 'CHEER_REVEALED',
      declarationPublicValue: 1,
      extraPublicEvents: [
        ...preRefreshResult.extraPublicEvents,
        {
          type: 'CardMovedPublic',
          source: 'PLAYER',
          actorSeat,
          count: 1,
          from: createOwnedZoneRef(ZoneType.MAIN_DECK, actorSeat, {
            position: cheerDeckEdge,
          }),
          to: createResolutionZoneRef(getResolutionIndex(result.gameState, revealedCardId)),
        },
        buildCardRevealedPublicEvent(revealedState, actorSeat, revealedCardId, {
          from: createResolutionZoneRef(getResolutionIndex(revealedState, revealedCardId)),
          reason: 'CHEER_REVEAL',
        }),
      ],
      sealedAuditRecords: [
        {
          type: 'CHEER_REVEALED',
          actorSeat,
          payload: {
            cardId: revealedCardId,
            resolutionIndex: getResolutionIndex(result.gameState, revealedCardId) ?? null,
          },
        },
      ],
    };
  }

  private applyMoveInspectedCardToTopCommand(
    state: GameState,
    command: MoveInspectedCardToTopCommand
  ): CommandExecutionResult {
    const sourceZone = getInspectionSourceZone(state, command.playerId);
    if (!sourceZone) {
      return { success: false, gameState: state, error: '当前没有进行中的检视流程' };
    }

    return this.applyInspectionMoveCommand(state, command.playerId, command.cardId, sourceZone, {
      position: 'TOP',
    });
  }

  private applyMoveInspectedCardToBottomCommand(
    state: GameState,
    command: MoveInspectedCardToBottomCommand
  ): CommandExecutionResult {
    const sourceZone = getInspectionSourceZone(state, command.playerId);
    if (!sourceZone) {
      return { success: false, gameState: state, error: '当前没有进行中的检视流程' };
    }

    return this.applyInspectionMoveCommand(state, command.playerId, command.cardId, sourceZone, {
      position: 'BOTTOM',
    });
  }

  private applyMoveInspectedCardToZoneCommand(
    state: GameState,
    command: MoveInspectedCardToZoneCommand
  ): CommandExecutionResult {
    return this.applyInspectionMoveCommand(state, command.playerId, command.cardId, command.toZone);
  }

  private applyMoveCardToInspectionCommand(
    state: GameState,
    command: MoveCardToInspectionCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    let workingState = removeCardFromPlayerZone(
      state,
      command.playerId,
      command.cardId,
      command.fromZone
    );
    workingState = addCardToInspectionZone(workingState, command.cardId);

    if (command.fromZone === ZoneType.WAITING_ROOM) {
      workingState = revealInspectionZoneCard(workingState, command.cardId);
    }

    const inspectionIndex = workingState.inspectionZone.cardIds.indexOf(command.cardId);

    return {
      success: true,
      gameState: workingState,
      extraPublicEvents: [
        buildCardMovedPublicEvent(state, workingState, actorSeat, command.cardId, {
          from: buildZoneRefForMove(state, command.playerId, command.cardId, command.fromZone),
          to: createInspectionZoneRef(
            actorSeat,
            inspectionIndex >= 0 ? inspectionIndex : undefined
          ),
        }),
      ],
    };
  }

  private applyRevealInspectedCardCommand(
    state: GameState,
    command: RevealInspectedCardCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    if (state.inspectionZone.revealedCardIds.includes(command.cardId)) {
      return { success: true, gameState: state, extraPublicEvents: [] };
    }

    const inspectionIndex = state.inspectionZone.cardIds.indexOf(command.cardId);
    const nextState = revealInspectionZoneCard(state, command.cardId);

    return {
      success: true,
      gameState: nextState,
      declarationType: 'INSPECTED_CARD_REVEALED',
      declarationPublicValue: 1,
      extraPublicEvents: [
        buildCardRevealedPublicEvent(nextState, actorSeat, command.cardId, {
          from: createInspectionZoneRef(
            actorSeat,
            inspectionIndex >= 0 ? inspectionIndex : undefined
          ),
          reason: 'INSPECTION_REVEAL',
        }),
      ],
    };
  }

  private applyReorderInspectedCardCommand(
    state: GameState,
    command: ReorderInspectedCardCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const fromIndex = state.inspectionZone.cardIds.indexOf(command.cardId);
    if (fromIndex < 0) {
      return { success: false, gameState: state, error: '卡牌当前不在检视区' };
    }
    if (fromIndex === command.toIndex) {
      return { success: true, gameState: state, extraPublicEvents: [] };
    }

    const nextState = reorderInspectionZoneCard(state, command.cardId, command.toIndex);

    return {
      success: true,
      gameState: nextState,
      extraPublicEvents: [
        buildCardMovedPublicEvent(state, nextState, actorSeat, command.cardId, {
          from: createInspectionZoneRef(actorSeat, fromIndex),
          to: createInspectionZoneRef(actorSeat, command.toIndex),
        }),
      ],
    };
  }

  private validateFinishInspectionWithArrangementCommand(
    state: GameState,
    command: FinishInspectionWithArrangementCommand
  ): string | null {
    const inspectionContext = state.inspectionContext;
    if (!inspectionContext || inspectionContext.ownerPlayerId !== command.playerId) {
      return '当前没有进行中的检视流程';
    }

    const isTargetDeck =
      command.toZone === ZoneType.MAIN_DECK || command.toZone === ZoneType.ENERGY_DECK;
    if (isTargetDeck) {
      if (command.toZone !== inspectionContext.sourceZone) {
        return '检视区卡牌只能放回本次检视的来源卡组';
      }
      if (command.position !== 'TOP' && command.position !== 'BOTTOM') {
        return '放回卡组时必须声明顶部或底部';
      }
    } else if (command.position !== undefined) {
      return '非卡组目标不能声明顶部或底部';
    }

    const ownedCardIds = getOwnedInspectionCardIds(state, command.playerId);
    if (command.cardIds.length === 0) {
      return '检视区整理列表不能为空';
    }
    if (command.cardIds.length !== ownedCardIds.length) {
      return '检视区整理列表必须包含所有剩余卡牌';
    }

    const ownedSet = new Set(ownedCardIds);
    const commandSet = new Set(command.cardIds);
    if (commandSet.size !== command.cardIds.length) {
      return '检视区整理列表包含重复卡牌';
    }
    for (const cardId of command.cardIds) {
      if (!ownedSet.has(cardId)) {
        return '检视区整理列表包含不属于当前检视流程的卡牌';
      }
    }

    return null;
  }

  private applyFinishInspectionWithArrangementCommand(
    state: GameState,
    command: FinishInspectionWithArrangementCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const isTargetTopDeck =
      (command.toZone === ZoneType.MAIN_DECK || command.toZone === ZoneType.ENERGY_DECK) &&
      command.position === 'TOP';
    const moveOrder = isTargetTopDeck ? [...command.cardIds].reverse() : [...command.cardIds];

    let workingState = state;
    const extraPublicEvents: PublicEventDraft[] = [];

    for (const cardId of moveOrder) {
      const previousState = workingState;
      const inspectionIndex = previousState.inspectionZone.cardIds.indexOf(cardId);
      workingState = removeCardFromInspectionZone(workingState, cardId);
      workingState = addCardToPlayerZone(workingState, command.playerId, cardId, command.toZone, {
        position: command.position,
      });
      extraPublicEvents.push(
        buildCardMovedPublicEvent(previousState, workingState, actorSeat, cardId, {
          from: createInspectionZoneRef(
            actorSeat,
            inspectionIndex >= 0 ? inspectionIndex : undefined
          ),
          to: buildZoneRefForMove(workingState, command.playerId, cardId, command.toZone, {
            position: command.position,
          }),
        })
      );
    }

    if (workingState.inspectionZone.cardIds.length === 0) {
      workingState = withInspectionContext(workingState, null);
    }

    return {
      success: true,
      gameState: workingState,
      declarationType: 'INSPECTION_FINISHED',
      declarationPublicValue: 0,
      extraPublicEvents,
      sealedAuditRecords: [
        {
          type: 'INSPECTION_FINISHED',
          actorSeat,
          payload: {
            arrangedCardIds: [...command.cardIds],
            toZone: command.toZone,
            position: command.position ?? null,
          },
        },
      ],
    };
  }

  private applyInspectionMoveCommand(
    state: GameState,
    playerId: string,
    cardId: string,
    toZone: ZoneType,
    options?: { position?: 'TOP' | 'BOTTOM' }
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const inspectionIndex = state.inspectionZone.cardIds.indexOf(cardId);
    // Remove from inspection zone and add to target zone directly
    let workingState = removeCardFromInspectionZone(state, cardId);
    workingState = addCardToPlayerZone(workingState, playerId, cardId, toZone, options);

    return {
      success: true,
      gameState: workingState,
      extraPublicEvents: [
        buildCardMovedPublicEvent(state, workingState, actorSeat, cardId, {
          from: createInspectionZoneRef(
            actorSeat,
            inspectionIndex >= 0 ? inspectionIndex : undefined
          ),
          to: buildZoneRefForMove(workingState, playerId, cardId, toZone, options),
        }),
      ],
    };
  }

  private applyMoveResolutionCardToZoneCommand(
    state: GameState,
    command: MoveResolutionCardToZoneCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const resolutionIndex = getResolutionIndex(state, command.cardId);
    const result = this.gameService.processAction(
      state,
      createManualMoveCardAction(
        command.playerId,
        command.cardId,
        ZoneType.RESOLUTION_ZONE,
        command.toZone,
        {
          position: command.position,
        }
      )
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    const adjustedState = syncHsBp6027ManualCheerAdjustment(
      result.gameState,
      command.playerId,
      {},
      {
        resolvePendingCardEffects,
        continuePendingCardEffects: (nextState) => resolvePendingCardEffects(nextState).gameState,
      }
    );

    return {
      success: true,
      gameState: adjustedState,
      extraPublicEvents: [
        buildCardMovedPublicEvent(state, result.gameState, actorSeat, command.cardId, {
          from: createResolutionZoneRef(resolutionIndex),
          to: buildZoneRefForMove(
            result.gameState,
            command.playerId,
            command.cardId,
            command.toZone,
            {
              position: command.position,
            }
          ),
        }),
      ],
    };
  }

  private applyMoveTableCardCommand(
    state: GameState,
    command: MoveTableCardCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const card = state.cardRegistry.get(command.cardId);
    if (!card) {
      return { success: false, gameState: state, error: '卡牌不存在' };
    }

    const directMemberBelowIds =
      command.fromZone === ZoneType.MEMBER_SLOT && command.sourceSlot
        ? getMainMemberBelowIds(state, command.playerId, command.cardId, command.sourceSlot)
        : [];
    const playerBeforeMove = state.players.find((player) => player.id === command.playerId);
    const displacedMemberBelowIds =
      command.toZone === ZoneType.MEMBER_SLOT && command.targetSlot
        ? [...(playerBeforeMove?.memberSlots.memberBelow?.[command.targetSlot] ?? [])]
        : [];

    const fromRef = buildZoneRefForMove(state, command.playerId, command.cardId, command.fromZone, {
      slot: command.sourceSlot,
    });
    const result = this.gameService.processAction(
      state,
      createManualMoveCardAction(
        command.playerId,
        command.cardId,
        command.fromZone,
        command.toZone,
        {
          targetSlot: command.targetSlot,
          sourceSlot: command.sourceSlot,
          position: command.position,
          liveDeskMoveExempt: this.isLiveDeskMoveStageExempt(state, command),
        }
      )
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }
    const gameState =
      command.fromZone === ZoneType.LIVE_ZONE && command.toZone === ZoneType.WAITING_ROOM
        ? resolveLiveZoneToWaitingRoomTriggers(result.gameState, [command.cardId])
        : result.gameState;

    const extraPublicEvents: PublicEventDraft[] = [];
    if (isZonePubliclyObservable(command.fromZone) || isZonePubliclyObservable(command.toZone)) {
      const actualDestination = locateCardForSystemEvent(gameState, card.instanceId);
      extraPublicEvents.push(
        buildCardMovedPublicEvent(state, gameState, actorSeat, card.instanceId, {
          from: fromRef,
          to: actualDestination
            ? sanitizeSystemZoneRef(actualDestination)
            : buildZoneRefForMove(gameState, command.playerId, command.cardId, command.toZone, {
                slot: command.targetSlot,
                position: command.position,
              }),
        })
      );

      for (const memberCardId of [
        ...new Set([...directMemberBelowIds, ...displacedMemberBelowIds]),
      ]) {
        if (!playerOwnsCardInWaitingRoom(gameState, command.playerId, memberCardId)) {
          continue;
        }
        const previousMemberBelowSlot = Object.values(SlotPosition).find((slot) =>
          (playerBeforeMove?.memberSlots.memberBelow?.[slot] ?? []).includes(memberCardId)
        );
        if (!previousMemberBelowSlot) {
          continue;
        }
        extraPublicEvents.push(
          buildCardMovedPublicEvent(state, gameState, actorSeat, memberCardId, {
            from: buildZoneRefForMove(state, command.playerId, memberCardId, ZoneType.MEMBER_SLOT, {
              slot: previousMemberBelowSlot,
            }),
            to: buildZoneRefForMove(
              gameState,
              command.playerId,
              memberCardId,
              ZoneType.WAITING_ROOM
            ),
          })
        );
      }
    }

    return {
      success: true,
      gameState,
      declarationType: 'TABLE_CARD_MOVED',
      declarationPublicValue: `${command.fromZone}->${command.toZone}`,
      extraPublicEvents,
    };
  }

  private applyMoveMemberToSlotCommand(
    state: GameState,
    command: MoveMemberToSlotCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const playerBefore = state.players.find((p) => p.id === command.playerId);
    const displacedCardId = playerBefore?.memberSlots.slots[command.targetSlot] ?? null;
    const sourceEnergyBelowBefore = playerBefore?.memberSlots.energyBelow[command.sourceSlot] ?? [];
    const targetEnergyBelowBefore = playerBefore?.memberSlots.energyBelow[command.targetSlot] ?? [];
    const sourceMemberBelowBefore =
      playerBefore?.memberSlots.memberBelow?.[command.sourceSlot] ?? [];
    const targetMemberBelowBefore =
      playerBefore?.memberSlots.memberBelow?.[command.targetSlot] ?? [];

    const result = this.gameService.processAction(
      state,
      createManualMoveCardAction(
        command.playerId,
        command.cardId,
        ZoneType.MEMBER_SLOT,
        ZoneType.MEMBER_SLOT,
        {
          sourceSlot: command.sourceSlot,
          targetSlot: command.targetSlot,
        }
      )
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }
    const stateWithMemberMoveTriggers = enqueueTriggeredCardEffects(result.gameState, [
      TriggerCondition.ON_MEMBER_SLOT_MOVED,
    ]);
    const abilityResult = resolvePendingCardEffects(stateWithMemberMoveTriggers);

    const extraPublicEvents = [
      // 主成员：sourceSlot -> targetSlot
      buildCardMovedPublicEvent(state, result.gameState, actorSeat, command.cardId, {
        from: buildZoneRefForMove(state, command.playerId, command.cardId, ZoneType.MEMBER_SLOT, {
          slot: command.sourceSlot,
        }),
        to: buildZoneRefForMove(
          result.gameState,
          command.playerId,
          command.cardId,
          ZoneType.MEMBER_SLOT,
          {
            slot: command.targetSlot,
          }
        ),
      }),
    ];

    // 被置换的成员：targetSlot -> sourceSlot（仅当 swap 场景，target 原本有成员）
    if (displacedCardId && displacedCardId !== command.cardId) {
      extraPublicEvents.push(
        buildCardMovedPublicEvent(state, result.gameState, actorSeat, displacedCardId, {
          from: buildZoneRefForMove(
            state,
            command.playerId,
            displacedCardId,
            ZoneType.MEMBER_SLOT,
            { slot: command.targetSlot }
          ),
          to: buildZoneRefForMove(
            result.gameState,
            command.playerId,
            displacedCardId,
            ZoneType.MEMBER_SLOT,
            { slot: command.sourceSlot }
          ),
        })
      );
    }

    // 随主成员迁移的 energyBelow：sourceSlot -> targetSlot
    sourceEnergyBelowBefore.forEach((energyCardId) => {
      extraPublicEvents.push(
        buildCardMovedPublicEvent(state, result.gameState, actorSeat, energyCardId, {
          from: buildZoneRefForMove(state, command.playerId, energyCardId, ZoneType.MEMBER_SLOT, {
            slot: command.sourceSlot,
          }),
          to: buildZoneRefForMove(
            result.gameState,
            command.playerId,
            energyCardId,
            ZoneType.MEMBER_SLOT,
            { slot: command.targetSlot }
          ),
        })
      );
    });

    // 随被置换成员迁移的 energyBelow：targetSlot -> sourceSlot（仅 swap 场景）
    if (displacedCardId && displacedCardId !== command.cardId) {
      targetEnergyBelowBefore.forEach((energyCardId) => {
        extraPublicEvents.push(
          buildCardMovedPublicEvent(state, result.gameState, actorSeat, energyCardId, {
            from: buildZoneRefForMove(state, command.playerId, energyCardId, ZoneType.MEMBER_SLOT, {
              slot: command.targetSlot,
            }),
            to: buildZoneRefForMove(
              result.gameState,
              command.playerId,
              energyCardId,
              ZoneType.MEMBER_SLOT,
              { slot: command.sourceSlot }
            ),
          })
        );
      });
    }

    // 随主成员迁移的 memberBelow：sourceSlot -> targetSlot
    sourceMemberBelowBefore.forEach((memberCardId) => {
      extraPublicEvents.push(
        buildCardMovedPublicEvent(state, result.gameState, actorSeat, memberCardId, {
          from: buildZoneRefForMove(state, command.playerId, memberCardId, ZoneType.MEMBER_SLOT, {
            slot: command.sourceSlot,
          }),
          to: buildZoneRefForMove(
            result.gameState,
            command.playerId,
            memberCardId,
            ZoneType.MEMBER_SLOT,
            { slot: command.targetSlot }
          ),
        })
      );
    });

    // 随被置换成员迁移的 memberBelow：targetSlot -> sourceSlot（仅 swap 场景）
    if (displacedCardId && displacedCardId !== command.cardId) {
      targetMemberBelowBefore.forEach((memberCardId) => {
        extraPublicEvents.push(
          buildCardMovedPublicEvent(state, result.gameState, actorSeat, memberCardId, {
            from: buildZoneRefForMove(state, command.playerId, memberCardId, ZoneType.MEMBER_SLOT, {
              slot: command.targetSlot,
            }),
            to: buildZoneRefForMove(
              result.gameState,
              command.playerId,
              memberCardId,
              ZoneType.MEMBER_SLOT,
              { slot: command.sourceSlot }
            ),
          })
        );
      });
    }

    return {
      success: true,
      gameState: abilityResult.gameState,
      declarationType: 'MEMBER_MOVED_TO_SLOT',
      declarationPublicValue: `${command.sourceSlot}->${command.targetSlot}`,
      extraPublicEvents,
    };
  }

  private applyAttachEnergyToMemberCommand(
    state: GameState,
    command: AttachEnergyToMemberCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const fromRef = buildZoneRefForMove(
      state,
      command.playerId,
      command.cardId,
      command.fromZone,
      command.fromZone === ZoneType.MEMBER_SLOT && command.sourceSlot
        ? { slot: command.sourceSlot }
        : undefined
    );
    const result = this.gameService.processAction(
      state,
      createManualMoveCardAction(
        command.playerId,
        command.cardId,
        command.fromZone,
        ZoneType.MEMBER_SLOT,
        {
          targetSlot: command.targetSlot,
          sourceSlot: command.sourceSlot,
        }
      )
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'ENERGY_ATTACHED_TO_MEMBER',
      declarationPublicValue: command.targetSlot,
      extraPublicEvents: [
        buildCardMovedPublicEvent(state, result.gameState, actorSeat, command.cardId, {
          from: fromRef,
          to: buildZoneRefForMove(
            result.gameState,
            command.playerId,
            command.cardId,
            ZoneType.MEMBER_SLOT,
            {
              slot: command.targetSlot,
            }
          ),
        }),
      ],
    };
  }

  private applyPlayMemberToSlotCommand(
    state: GameState,
    command: PlayMemberToSlotCommand
  ): CommandExecutionResult {
    if (getManualOperationMode(state) === 'FREE') {
      const player = getPlayerById(state, command.playerId);
      const incomingCard = state.cardRegistry.get(command.cardId);
      const existingCardId = player?.memberSlots.slots[command.targetSlot] ?? null;
      const existingCard = existingCardId ? state.cardRegistry.get(existingCardId) : null;
      const useRelay =
        command.relayMode === 'DOUBLE' ||
        (command.relayMode !== 'NONE' &&
          incomingCard !== undefined &&
          existingCard !== null &&
          existingCard !== undefined &&
          isMemberCardData(incomingCard.data) &&
          isMemberCardData(existingCard.data) &&
          canMemberBeRelayedAway(existingCard.data, incomingCard.data));
      return this.applyPlayMemberToSlotWithoutCostPrompt(state, command, useRelay);
    }

    const costResult = this.preparePlayMemberCostPayment(state, command);
    if (!costResult.success) {
      return { success: false, gameState: state, error: costResult.error };
    }

    const payment = costResult.pendingCostPayment;
    if (payment) {
      const energyCardIds = payment.payableEnergyCardIds.slice(0, payment.finalEnergyCost);
      const paidState = this.applyCostPaymentToState(state, payment, energyCardIds);
      return this.applyPlayMemberToSlotWithoutCostPrompt(paidState, command, costResult.isRelay);
    }

    return this.applyPlayMemberToSlotWithoutCostPrompt(state, command, costResult.isRelay);
  }

  private applyBeginSpecialMemberPlayCommand(
    state: GameState,
    command: BeginSpecialMemberPlayCommand
  ): CommandExecutionResult {
    const pendingId = `${state.gameId}-special-member-play-${state.actionSequence + 1}`;
    const pendingSpecialMemberPlay = createPendingSpecialMemberPlay(state, command, pendingId);
    if (!pendingSpecialMemberPlay) {
      return { success: false, gameState: state, error: '不支持的特殊登场方式' };
    }
    return {
      success: true,
      gameState: addAction(
        {
          ...state,
          pendingSpecialMemberPlay,
        },
        'SPECIAL_MEMBER_PLAY',
        command.playerId,
        { step: 'BEGIN', targetSlot: command.targetSlot }
      ),
    };
  }

  private applyCancelSpecialMemberPlayCommand(
    state: GameState,
    command: CancelSpecialMemberPlayCommand
  ): CommandExecutionResult {
    return {
      success: true,
      gameState: addAction(
        { ...state, pendingSpecialMemberPlay: null },
        'SPECIAL_MEMBER_PLAY',
        command.playerId,
        { step: 'CANCEL', pendingId: command.pendingId }
      ),
    };
  }

  private applyConfirmSpecialMemberPlayCommand(
    state: GameState,
    command: ConfirmSpecialMemberPlayCommand
  ): CommandExecutionResult {
    const pending = state.pendingSpecialMemberPlay ?? null;
    if (!pending) {
      return { success: false, gameState: state, error: '特殊登场选择窗口已失效' };
    }
    const result = resolveSpecialMemberPlay(state, command, pending, {
      applyCostPaymentToState: (game, payment, energyCardIds) =>
        this.applyCostPaymentToState(game, payment, energyCardIds),
      applyPlayMemberToSlotWithoutCostPrompt: (game, playCommand, isRelayOverride) =>
        this.applyPlayMemberToSlotWithoutCostPrompt(game, playCommand, isRelayOverride),
      formatPlayMemberCostExplanation: (plan) => this.formatPlayMemberCostExplanation(plan),
      enqueueTriggeredCardEffectsForEnterWaitingRoom: enqueueTriggeredCardEffects,
      enqueueTriggeredCardEffectsForMemberStateChanged: enqueueTriggeredCardEffects,
      continuePendingCardEffects: (game) => resolvePendingCardEffects(game).gameState,
    });
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }
    if (result.gameState.pendingSpecialMemberPlay) {
      return { success: true, gameState: result.gameState };
    }
    const actorSeat = getSeatForPlayer(result.gameState, command.playerId);
    const discardPublicEvents = actorSeat
      ? (result.revealedHandCardIds ?? []).map((cardId) =>
          buildCardRevealedAndMovedPublicEvent(result.gameState, actorSeat, cardId, {
            from: createOwnedZoneRef(ZoneType.HAND, actorSeat),
            to: createOwnedZoneRef(ZoneType.WAITING_ROOM, actorSeat),
            reason: 'SPECIAL_MEMBER_PLAY_COST',
          })
        )
      : [];

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'SPECIAL_MEMBER_PLAY_CONFIRMED',
      declarationPublicValue: pending.targetSlot,
      extraPublicEvents: [...discardPublicEvents, ...(result.extraPublicEvents ?? [])],
      sealedAuditRecords:
        actorSeat && result.sealedAuditPayload
          ? [
              {
                type: 'SPECIAL_MEMBER_PLAY_CONFIRMED',
                actorSeat,
                payload: result.sealedAuditPayload,
              },
            ]
          : [],
    };
  }

  private applyPlayMemberToSlotWithoutCostPrompt(
    state: GameState,
    command: PlayMemberToSlotCommand,
    isRelayOverride?: boolean
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const player = state.players.find((candidate) => candidate.id === command.playerId);
    if (!player) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const replacedCardId = player.memberSlots.slots[command.targetSlot] ?? null;
    const isRelay = isRelayOverride ?? replacedCardId !== null;
    const result = this.gameService.processAction(
      state,
      createPlayMemberAction(command.playerId, command.cardId, command.targetSlot, {
        isRelay,
        relayMode: command.relayMode,
        relayReplacementSlots: command.relayReplacementSlots,
      })
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    const extraPublicEvents: PublicEventDraft[] = [
      buildCardRevealedAndMovedPublicEvent(result.gameState, actorSeat, command.cardId, {
        from: createOwnedZoneRef(ZoneType.HAND, actorSeat),
        to: buildZoneRefForMove(
          result.gameState,
          command.playerId,
          command.cardId,
          ZoneType.MEMBER_SLOT,
          {
            slot: command.targetSlot,
          }
        ),
        reason: 'PLAY_MEMBER',
      }),
    ];

    const replacementSlots =
      command.relayMode === 'DOUBLE'
        ? (command.relayReplacementSlots ?? [])
        : replacedCardId
          ? [command.targetSlot]
          : [];

    // 仅当被置换成员实际离开了槽位时才创建置换事件。
    const resultPlayer = result.gameState.players.find((p) => p.id === command.playerId);
    const replacementMoveEvents: PublicEventDraft[] = [];
    for (const replacementSlot of replacementSlots) {
      const replacementCardId = player.memberSlots.slots[replacementSlot];
      const actuallyDisplaced =
        replacementCardId &&
        resultPlayer &&
        resultPlayer.memberSlots.slots[replacementSlot] !== replacementCardId &&
        resultPlayer.waitingRoom.cardIds.includes(replacementCardId);
      if (!actuallyDisplaced) {
        continue;
      }
      replacementMoveEvents.push(
        buildCardMovedPublicEvent(state, result.gameState, actorSeat, replacementCardId, {
          from: buildZoneRefForMove(
            state,
            command.playerId,
            replacementCardId,
            ZoneType.MEMBER_SLOT,
            {
              slot: replacementSlot,
            }
          ),
          to: buildZoneRefForMove(
            result.gameState,
            command.playerId,
            replacementCardId,
            ZoneType.WAITING_ROOM
          ),
        })
      );

      for (const memberCardId of player.memberSlots.memberBelow?.[replacementSlot] ?? []) {
        if (!playerOwnsCardInWaitingRoom(result.gameState, command.playerId, memberCardId)) {
          continue;
        }
        replacementMoveEvents.push(
          buildCardMovedPublicEvent(state, result.gameState, actorSeat, memberCardId, {
            from: buildZoneRefForMove(state, command.playerId, memberCardId, ZoneType.MEMBER_SLOT, {
              slot: replacementSlot,
            }),
            to: buildZoneRefForMove(
              result.gameState,
              command.playerId,
              memberCardId,
              ZoneType.WAITING_ROOM
            ),
          })
        );
      }
    }
    extraPublicEvents.unshift(...replacementMoveEvents);

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'PLAY_MEMBER_TO_SLOT',
      declarationPublicValue: command.targetSlot,
      extraPublicEvents,
    };
  }

  private preparePlayMemberCostPayment(
    state: GameState,
    command: PlayMemberToSlotCommand
  ):
    | {
        readonly success: true;
        readonly pendingCostPayment: GameState['pendingCostPayment'];
        readonly isRelay: boolean;
      }
    | { readonly success: false; readonly error: string } {
    const query = queryNormalMemberPlay(state, command);
    if (!query.ok) {
      return { success: false, error: query.reason };
    }
    const { plan, payableEnergyCardIds } = query;

    if (plan.actualEnergyCost === 0) {
      return { success: true, pendingCostPayment: null, isRelay: plan.isRelay };
    }

    return {
      success: true,
      isRelay: plan.isRelay,
      pendingCostPayment: {
        id: `${state.gameId}-cost-${state.actionSequence + 1}`,
        playerId: command.playerId,
        source: 'PLAY_MEMBER',
        sourceCardId: command.cardId,
        targetSlot: command.targetSlot,
        baseCost: plan.totalCost,
        finalEnergyCost: plan.actualEnergyCost,
        relayDiscount: plan.relayDiscount,
        replacedMemberCardId: plan.memberToRelay,
        relayReplacements: plan.relayReplacements,
        payableEnergyCardIds,
        explanation: this.formatPlayMemberCostExplanation(plan),
      },
    };
  }

  private formatPlayMemberCostExplanation(plan: CostPaymentPlan): string {
    const parts = [`基础费用 ${plan.totalCost}`];

    if (plan.costModifierAmount > 0) {
      parts.push(`费用减少 ${plan.costModifierAmount}`);
    } else if (plan.costModifierAmount < 0) {
      parts.push(`费用增加 ${-plan.costModifierAmount}`);
    }

    if (plan.relayDiscount > 0) {
      parts.push(`换手减免 ${plan.relayDiscount}`);
    } else if (plan.relayDiscount < 0) {
      parts.push(`换手成员费用 ${plan.relayDiscount}，应付增加 ${-plan.relayDiscount}`);
    }

    parts.push(`支付 ${plan.actualEnergyCost}`);
    return parts.join('，');
  }

  private applyConfirmCostPaymentCommand(
    state: GameState,
    command: ConfirmCostPaymentCommand
  ): CommandExecutionResult {
    const payment = state.pendingCostPayment;
    if (!payment) {
      return { success: false, gameState: state, error: '当前没有待支付费用' };
    }
    if (payment.source !== 'PLAY_MEMBER' || !payment.targetSlot) {
      return { success: false, gameState: state, error: '暂不支持该费用来源' };
    }

    const paidState = this.applyCostPaymentToState(state, payment, command.energyCardIds);

    return this.applyPlayMemberToSlotWithoutCostPrompt(
      paidState,
      {
        type: GameCommandType.PLAY_MEMBER_TO_SLOT,
        playerId: payment.playerId,
        cardId: payment.sourceCardId,
        targetSlot: payment.targetSlot,
        relayMode:
          payment.relayReplacements && payment.relayReplacements.length > 1 ? 'DOUBLE' : undefined,
        relayReplacementSlots: payment.relayReplacements?.map((replacement) => replacement.slot),
        timestamp: command.timestamp,
      },
      (payment.relayReplacements?.length ?? 0) > 0
    );
  }

  private applyCostPaymentToState(
    state: GameState,
    payment: NonNullable<GameState['pendingCostPayment']>,
    energyCardIds: readonly string[]
  ): GameState {
    let paidState = updatePlayer(state, payment.playerId, (player) => {
      let energyZone = player.energyZone;
      for (const energyCardId of energyCardIds) {
        energyZone = tapEnergy(energyZone, energyCardId);
      }
      return {
        ...player,
        energyZone,
      };
    });

    paidState = addAction(
      {
        ...paidState,
        pendingCostPayment: null,
      },
      'PAY_COST',
      payment.playerId,
      {
        paymentId: payment.id,
        source: payment.source,
        sourceCardId: payment.sourceCardId,
        energyCardIds: [...energyCardIds],
        amount: payment.finalEnergyCost,
        relayDiscount: payment.relayDiscount,
        replacedMemberCardId: payment.replacedMemberCardId,
        relayReplacements: payment.relayReplacements ?? [],
      }
    );
    return paidState;
  }

  private applyMovePublicCardToWaitingRoomCommand(
    state: GameState,
    command: MovePublicCardToWaitingRoomCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }
    const sourceSlot =
      command.fromZone === ZoneType.MEMBER_SLOT
        ? (command.sourceSlot ?? getMainMemberSlotForCard(state, command.playerId, command.cardId))
        : command.sourceSlot;

    const result = this.gameService.processAction(
      state,
      createManualMoveCardAction(
        command.playerId,
        command.cardId,
        command.fromZone,
        ZoneType.WAITING_ROOM,
        {
          sourceSlot,
          liveDeskMoveExempt: this.isLiveDeskMoveStageExempt(state, command),
        }
      )
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }
    const gameState =
      command.fromZone === ZoneType.LIVE_ZONE
        ? resolveLiveZoneToWaitingRoomTriggers(result.gameState, [command.cardId])
        : result.gameState;

    const extraPublicEvents: PublicEventDraft[] = [
      buildCardMovedPublicEvent(state, result.gameState, actorSeat, command.cardId, {
        from: buildZoneRefForMove(state, command.playerId, command.cardId, command.fromZone, {
          slot: sourceSlot,
        }),
        to: buildZoneRefForMove(
          result.gameState,
          command.playerId,
          command.cardId,
          ZoneType.WAITING_ROOM
        ),
      }),
    ];

    if (command.fromZone === ZoneType.MEMBER_SLOT && sourceSlot) {
      const memberBelowIds = getMainMemberBelowIds(
        state,
        command.playerId,
        command.cardId,
        sourceSlot
      );
      for (const memberCardId of memberBelowIds) {
        if (!playerOwnsCardInWaitingRoom(result.gameState, command.playerId, memberCardId)) {
          continue;
        }
        extraPublicEvents.push(
          buildCardMovedPublicEvent(state, result.gameState, actorSeat, memberCardId, {
            from: buildZoneRefForMove(state, command.playerId, memberCardId, ZoneType.MEMBER_SLOT, {
              slot: sourceSlot,
            }),
            to: buildZoneRefForMove(
              result.gameState,
              command.playerId,
              memberCardId,
              ZoneType.WAITING_ROOM
            ),
          })
        );
      }
    }

    return {
      success: true,
      gameState,
      declarationType: 'MOVE_PUBLIC_CARD_TO_WAITING_ROOM',
      declarationPublicValue: command.fromZone,
      extraPublicEvents,
    };
  }

  private applyMovePublicCardToHandCommand(
    state: GameState,
    command: MovePublicCardToHandCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }
    const sourceSlot =
      command.fromZone === ZoneType.MEMBER_SLOT
        ? (command.sourceSlot ?? getMainMemberSlotForCard(state, command.playerId, command.cardId))
        : command.sourceSlot;

    const result = this.gameService.processAction(
      state,
      createManualMoveCardAction(
        command.playerId,
        command.cardId,
        command.fromZone,
        ZoneType.HAND,
        {
          sourceSlot,
          liveDeskMoveExempt: this.isLiveDeskMoveStageExempt(state, command),
        }
      )
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    const extraPublicEvents: PublicEventDraft[] = [
      buildCardMovedPublicEvent(state, result.gameState, actorSeat, command.cardId, {
        from: buildZoneRefForMove(state, command.playerId, command.cardId, command.fromZone, {
          slot: sourceSlot,
        }),
        to: buildZoneRefForMove(result.gameState, command.playerId, command.cardId, ZoneType.HAND),
      }),
    ];

    if (command.fromZone === ZoneType.MEMBER_SLOT && sourceSlot) {
      const memberBelowIds = getMainMemberBelowIds(
        state,
        command.playerId,
        command.cardId,
        sourceSlot
      );
      for (const memberCardId of memberBelowIds) {
        if (!playerOwnsCardInWaitingRoom(result.gameState, command.playerId, memberCardId)) {
          continue;
        }
        extraPublicEvents.push(
          buildCardMovedPublicEvent(state, result.gameState, actorSeat, memberCardId, {
            from: buildZoneRefForMove(state, command.playerId, memberCardId, ZoneType.MEMBER_SLOT, {
              slot: sourceSlot,
            }),
            to: buildZoneRefForMove(
              result.gameState,
              command.playerId,
              memberCardId,
              ZoneType.WAITING_ROOM
            ),
          })
        );
      }
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'MOVE_PUBLIC_CARD_TO_HAND',
      declarationPublicValue: command.fromZone,
      extraPublicEvents,
    };
  }

  private applyMovePublicCardToEnergyDeckCommand(
    state: GameState,
    command: MovePublicCardToEnergyDeckCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const result = this.gameService.processAction(
      state,
      createManualMoveCardAction(
        command.playerId,
        command.cardId,
        command.fromZone,
        ZoneType.ENERGY_DECK,
        {
          position: 'TOP',
          liveDeskMoveExempt: this.isLiveDeskMoveStageExempt(state, command),
        }
      )
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'MOVE_PUBLIC_CARD_TO_ENERGY_DECK',
      declarationPublicValue: command.fromZone,
      extraPublicEvents: [
        buildCardMovedPublicEvent(state, result.gameState, actorSeat, command.cardId, {
          from: buildZoneRefForMove(state, command.playerId, command.cardId, command.fromZone),
          to: buildZoneRefForMove(
            result.gameState,
            command.playerId,
            command.cardId,
            ZoneType.ENERGY_DECK,
            {
              position: 'TOP',
            }
          ),
        }),
      ],
    };
  }

  private applyMoveOwnedCardToZoneCommand(
    state: GameState,
    command: MoveOwnedCardToZoneCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const result = this.gameService.processAction(
      state,
      createManualMoveCardAction(
        command.playerId,
        command.cardId,
        command.fromZone,
        command.toZone,
        {
          targetSlot: command.targetSlot,
          position: command.position,
          liveDeskMoveExempt: this.isLiveDeskMoveStageExempt(state, command),
        }
      )
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'MOVE_OWNED_CARD_TO_ZONE',
      declarationPublicValue: `${command.fromZone}->${command.toZone}`,
      extraPublicEvents: [
        buildCardMovedPublicEvent(state, result.gameState, actorSeat, command.cardId, {
          from: buildZoneRefForMove(state, command.playerId, command.cardId, command.fromZone),
          to: buildZoneRefForMove(
            result.gameState,
            command.playerId,
            command.cardId,
            command.toZone,
            {
              slot: command.targetSlot,
              position: command.position,
            }
          ),
        }),
      ],
    };
  }

  private applyFinishInspectionCommand(
    state: GameState,
    command: FinishInspectionCommand
  ): CommandExecutionResult {
    const remainingCardIds = getOwnedInspectionCardIds(state, command.playerId);
    if (remainingCardIds.length > 0) {
      return {
        success: false,
        gameState: state,
        error: '检视区仍有未处理的卡牌',
      };
    }

    return {
      success: true,
      gameState: withInspectionContext(state, null),
      declarationType: 'INSPECTION_FINISHED',
      declarationPublicValue: remainingCardIds.length,
      sealedAuditRecords: [
        {
          type: 'INSPECTION_FINISHED',
          actorSeat: getSeatForPlayer(state, command.playerId) ?? undefined,
          payload: {
            remainingCardIds: [...remainingCardIds],
          },
        },
      ],
    };
  }

  private applyConfirmEffectStepCommand(
    state: GameState,
    command: ConfirmEffectStepCommand
  ): CommandExecutionResult {
    const resolveAsPlayerId =
      isPublicCardSelectionAutoAdvanceEffect(state.activeEffect) ||
      isPublicEffectChoiceAutoAdvanceEffect(state.activeEffect) ||
      isPublicRevealDwellEffect(state.activeEffect)
        ? (state.activeEffect.awaitingPlayerId ?? command.playerId)
        : command.playerId;
    let resolvedState = confirmActiveEffectStep(
      state,
      resolveAsPlayerId,
      command.effectId,
      command.selectedCardId,
      command.selectedSlot,
      command.resolveInOrder,
      command.selectedOptionId,
      command.selectedCardIds,
      command.selectedNumber,
      command.stageFormationMoveHistory,
      command.stageFormationPlacements,
      command.selectedEffectOptionIds
    );
    if (resolvedState === state) {
      return {
        success: false,
        gameState: state,
        error: '卡牌效果步骤确认失败',
      };
    }

    if (state.hextech?.pendingAcquisition && !resolvedState.hextech?.pendingAcquisition) {
      resolvedState = continueHextechAcquisitions(
        resolvedState,
        this.options.randomInt ?? secureRandomInt
      );
      if (!hasPendingHextechInput(resolvedState))
        resolvedState = this.gameService.resumeHextechTurnStart(resolvedState);
    }
    const now = this.now();
    const nextState = attachPublicEffectChoiceAutoAdvanceDeadline(
      attachPublicCardSelectionAutoAdvanceDeadline(resolvedState, now),
      now
    );

    return {
      success: true,
      gameState: nextState,
      declarationType: 'EFFECT_STEP_CONFIRMED',
      // effectId 可能拼接能力 ID、来源实例和触发事件。只在封存审计中保留。
      sealedAuditRecords: [
        {
          type: 'EFFECT_STEP_CONFIRMED',
          actorSeat: getSeatForPlayer(state, command.playerId) ?? undefined,
          payload: {
            effectId: command.effectId,
            selectedCardId: command.selectedCardId ?? null,
            selectedOptionId: command.selectedOptionId ?? null,
            selectedEffectOptionIds: command.selectedEffectOptionIds,
            selectedNumber: command.selectedNumber ?? null,
            stageFormationMoveHistory: command.stageFormationMoveHistory,
            stageFormationPlacements: command.stageFormationPlacements,
          },
        },
      ],
    };
  }

  private now(): number {
    return this.options.now?.() ?? Date.now();
  }

  private applyConfirmStepCommand(
    state: GameState,
    command: ConfirmStepCommand
  ): CommandExecutionResult {
    const result = this.gameService.processAction(
      state,
      createConfirmSubPhaseAction(command.playerId, command.subPhase, {
        skipSuccessLiveSelection: command.skipSuccessLiveSelection,
      })
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'STEP_CONFIRMED',
      declarationPublicValue: command.subPhase,
    };
  }

  private applyConfirmPerformanceOutcomeCommand(
    initialState: GameState,
    command: ConfirmPerformanceOutcomeCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(initialState, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: initialState, error: '玩家不存在' };
    }

    const player = initialState.players.find((candidate) => candidate.id === command.playerId);
    if (!player) {
      return { success: false, gameState: initialState, error: '玩家不存在' };
    }

    let workingState = initialState;
    const extraPublicEvents: PublicEventDraft[] = [];
    const failedLiveCardIds: string[] = [];

    if (!command.success) {
      workingState = clearFailedPerformanceDraftForPlayer(workingState, command.playerId);

      const ownedResolutionCardIds = getOwnedResolutionCardIds(workingState, command.playerId);
      for (const cardId of ownedResolutionCardIds) {
        const resolutionIndex = getResolutionIndex(workingState, cardId);
        const moveResult = this.gameService.processAction(
          workingState,
          createManualMoveCardAction(
            command.playerId,
            cardId,
            ZoneType.RESOLUTION_ZONE,
            ZoneType.WAITING_ROOM
          )
        );
        if (!moveResult.success) {
          return { success: false, gameState: workingState, error: moveResult.error };
        }
        workingState = moveResult.gameState;
        extraPublicEvents.push(
          buildCardMovedPublicEvent(workingState, moveResult.gameState, actorSeat, cardId, {
            from: createResolutionZoneRef(resolutionIndex),
            to: buildZoneRefForMove(
              moveResult.gameState,
              command.playerId,
              cardId,
              ZoneType.WAITING_ROOM
            ),
          })
        );
      }

      const liveCardIds = [...player.liveZone.cardIds];
      for (const cardId of liveCardIds) {
        const liveIndex = getOwnedLiveIndex(workingState, command.playerId, cardId);
        const moveResult = this.gameService.processAction(
          workingState,
          createManualMoveCardAction(
            command.playerId,
            cardId,
            ZoneType.LIVE_ZONE,
            ZoneType.WAITING_ROOM
          )
        );
        if (!moveResult.success) {
          return { success: false, gameState: workingState, error: moveResult.error };
        }
        workingState = moveResult.gameState;
        failedLiveCardIds.push(cardId);
        extraPublicEvents.push(
          buildCardMovedPublicEvent(workingState, moveResult.gameState, actorSeat, cardId, {
            from: createOwnedZoneRef(
              ZoneType.LIVE_ZONE,
              actorSeat,
              liveIndex !== null ? { index: liveIndex } : undefined
            ),
            to: buildZoneRefForMove(
              moveResult.gameState,
              command.playerId,
              cardId,
              ZoneType.WAITING_ROOM
            ),
          })
        );
      }
    }

    const judgmentResults = new Map<string, boolean>();
    player.liveZone.cardIds.forEach((cardId) => {
      judgmentResults.set(cardId, command.success);
    });

    const judgmentResult = this.gameService.processAction(
      workingState,
      createConfirmJudgmentAction(command.playerId, judgmentResults)
    );
    if (!judgmentResult.success) {
      return { success: false, gameState: workingState, error: judgmentResult.error };
    }
    workingState = judgmentResult.gameState;

    const confirmResult = this.gameService.processAction(
      workingState,
      createConfirmSubPhaseAction(command.playerId, SubPhase.PERFORMANCE_JUDGMENT)
    );
    if (!confirmResult.success) {
      return { success: false, gameState: workingState, error: confirmResult.error };
    }
    workingState = confirmResult.gameState;
    if (!command.success && failedLiveCardIds.length > 0) {
      workingState = resolveLiveZoneToWaitingRoomTriggers(workingState, failedLiveCardIds);
    }

    return {
      success: true,
      gameState: workingState,
      declarationType: command.success ? 'PERFORMANCE_SUCCEEDED' : 'PERFORMANCE_FAILED',
      declarationPublicValue: judgmentResults.size,
      extraPublicEvents,
    };
  }

  private applyDrawCardToHandCommand(
    state: GameState,
    command: DrawCardToHandCommand
  ): CommandExecutionResult {
    const preRefreshResult = this.applyPreCommandRefreshIfNeeded(state, command.playerId);
    const player = preRefreshResult.gameState.players.find(
      (candidate) => candidate.id === command.playerId
    );
    if (!player) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const topCardId = player.mainDeck.cardIds[0];
    if (!topCardId) {
      return { success: false, gameState: state, error: '主卡组没有可抽取的卡牌' };
    }

    const result = this.gameService.processAction(
      preRefreshResult.gameState,
      createManualMoveCardAction(command.playerId, topCardId, ZoneType.MAIN_DECK, ZoneType.HAND)
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'DRAW_TO_HAND',
      declarationPublicValue: 1,
      extraPublicEvents: [...preRefreshResult.extraPublicEvents],
      privateEventsBySeat: {
        [getSeatForPlayer(preRefreshResult.gameState, command.playerId) ?? 'FIRST']: [
          {
            type: 'DRAW_RESOLVED',
            payload: {
              cardIds: [topCardId],
              count: 1,
            },
          },
        ],
      },
      sealedAuditRecords: [
        {
          type: 'DRAW_RESOLVED',
          actorSeat: getSeatForPlayer(preRefreshResult.gameState, command.playerId) ?? undefined,
          payload: {
            cardIds: [topCardId],
            count: 1,
          },
        },
      ],
    };
  }

  private applyDrawEnergyToZoneCommand(
    state: GameState,
    command: DrawEnergyToZoneCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const result = this.gameService.processAction(
      state,
      createManualMoveCardAction(
        command.playerId,
        command.cardId,
        ZoneType.ENERGY_DECK,
        ZoneType.ENERGY_ZONE
      )
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'DRAW_ENERGY_TO_ZONE',
      declarationPublicValue: 1,
      extraPublicEvents: [
        buildCardMovedPublicEvent(state, result.gameState, actorSeat, command.cardId, {
          from: createOwnedZoneRef(ZoneType.ENERGY_DECK, actorSeat),
          to: buildZoneRefForMove(
            result.gameState,
            command.playerId,
            command.cardId,
            ZoneType.ENERGY_ZONE
          ),
        }),
      ],
    };
  }

  private applyActivateAbilityCommand(
    state: GameState,
    command: ActivateAbilityCommand
  ): CommandExecutionResult {
    const nextState = activateCardAbility(
      state,
      command.playerId,
      command.cardId,
      command.abilityId,
      command.abilityInstanceId
    );
    if (nextState === state) {
      return {
        success: false,
        gameState: state,
        error: '起动效果发动失败',
      };
    }

    const abilityResult = resolvePendingCardEffects(nextState);

    return {
      success: true,
      gameState: abilityResult.gameState,
      declarationType: 'ACTIVATE_ABILITY',
      declarationPublicValue: command.abilityId,
      sealedAuditRecords: [
        {
          type: 'ABILITY_ACTIVATED',
          actorSeat: getSeatForPlayer(state, command.playerId) ?? undefined,
          payload: {
            cardId: command.cardId,
            abilityId: command.abilityId,
            ...(command.abilityInstanceId ? { abilityInstanceId: command.abilityInstanceId } : {}),
          },
        },
      ],
    };
  }

  private applyReturnHandCardToTopCommand(
    state: GameState,
    command: ReturnHandCardToTopCommand
  ): CommandExecutionResult {
    const result = this.gameService.processAction(
      state,
      createManualMoveCardAction(
        command.playerId,
        command.cardId,
        ZoneType.HAND,
        ZoneType.MAIN_DECK,
        {
          position: 'TOP',
        }
      )
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'RETURN_HAND_CARD_TO_TOP',
      declarationPublicValue: 1,
    };
  }

  private applySubmitJudgmentCommand(
    state: GameState,
    command: SubmitJudgmentCommand
  ): CommandExecutionResult {
    const result = this.gameService.processAction(
      state,
      createConfirmJudgmentAction(command.playerId, command.judgmentResults)
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'JUDGMENT_CONFIRMED',
      declarationPublicValue: command.judgmentResults.size,
    };
  }

  private applySubmitScoreCommand(
    state: GameState,
    command: SubmitScoreCommand
  ): CommandExecutionResult {
    const result = this.gameService.processAction(
      state,
      createConfirmScoreAction(command.playerId, command.adjustedScore)
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    return {
      success: true,
      gameState: result.gameState,
      declarationType: 'SCORE_SUBMITTED',
    };
  }

  private applySelectSuccessLiveCommand(
    state: GameState,
    command: SelectSuccessLiveCommand
  ): CommandExecutionResult {
    const actorSeat = getSeatForPlayer(state, command.playerId);
    if (!actorSeat) {
      return { success: false, gameState: state, error: '玩家不存在' };
    }

    const liveIndex = getOwnedLiveIndex(state, command.playerId, command.cardId);
    const result = this.gameService.processAction(
      state,
      createSelectSuccessCardAction(command.playerId, command.cardId)
    );
    if (!result.success) {
      return { success: false, gameState: state, error: result.error };
    }

    // A replacement can open a choice before any card has moved.
    if (!result.gameState.liveResolution.successCardMovedBy.includes(command.playerId)) {
      return { success: true, gameState: result.gameState };
    }

    return {
      success: true,
      gameState: result.gameState,
      extraPublicEvents: [
        buildCardMovedPublicEvent(state, result.gameState, actorSeat, command.cardId, {
          from: createOwnedZoneRef(
            ZoneType.LIVE_ZONE,
            actorSeat,
            liveIndex !== null ? { index: liveIndex } : undefined
          ),
          to: buildZoneRefForMove(
            result.gameState,
            command.playerId,
            command.cardId,
            ZoneType.SUCCESS_ZONE
          ),
        }),
      ],
    };
  }

  /**
   * 跳过对手的演出阶段
   *
   * 对手没有放置 Live 卡，演出阶段的翻卡/效果/判定均无实际操作。
   * 连续推进子阶段直到演出阶段结束。
   */
  private skipOpponentPerformance(opponentId: string): GameState {
    if (!this.authorityState) throw new Error('Solitaire performance skip: authorityState is null');

    let state = this.authorityState;
    const maxIterations = 10;

    for (let i = 0; i < maxIterations; i++) {
      // 不再在演出阶段或已离开演出阶段，停止
      if (state.currentPhase !== GamePhase.PERFORMANCE_PHASE) break;
      // 活跃玩家已不是对手，停止
      if (!this.isActivePlayer(opponentId)) break;

      // 根据当前子阶段决定跳过方式
      const subPhase = state.currentSubPhase;

      if (subPhase === SubPhase.PERFORMANCE_REVEAL) {
        // 翻卡子阶段：通过 advancePhase 推进
        const result = this.gameService.advancePhase(state);
        if (!result.success || !result.gameState) break;
        this.setAuthorityState(result.gameState, { source: 'SYSTEM' });
        state = this.authorityState!;
        this.emitEvent({
          type: 'PHASE_CHANGED',
          phase: state.currentPhase,
          activePlayerId: getActivePlayer(state).id,
        });
      } else if (
        subPhase === SubPhase.PERFORMANCE_LIVE_START_EFFECTS ||
        subPhase === SubPhase.PERFORMANCE_JUDGMENT
      ) {
        // 效果窗口/判定子阶段：dispatch CONFIRM_SUB_PHASE 跳过
        const confirmAction = createConfirmSubPhaseAction(opponentId, subPhase);
        const result = this.gameService.processAction(state, confirmAction);
        if (!result.success) break;
        this.setAuthorityState(result.gameState, {
          source: 'SYSTEM',
          actorPlayerId: opponentId,
          declarationActionType: confirmAction.type,
        });
        state = this.authorityState!;
        this.emitEvent({
          type: 'ACTION_EXECUTED',
          action: confirmAction,
          playerId: opponentId,
        });
      } else {
        // 未知子阶段，尝试 advancePhase
        const result = this.gameService.advancePhase(state);
        if (!result.success || !result.gameState) break;
        this.setAuthorityState(result.gameState, { source: 'SYSTEM' });
        state = this.authorityState!;
        this.emitEvent({
          type: 'PHASE_CHANGED',
          phase: state.currentPhase,
          activePlayerId: getActivePlayer(state).id,
        });
      }

      // 继续自动推进（处理自动子阶段）
      state = this.autoAdvance(state);
    }

    this.setAuthorityState(state, { source: 'SYSTEM' });
    return state;
  }

  /**
   * 自动推进阶段
   *
   * 循环执行自动阶段（活跃、能量、抽卡），直到进入需要玩家操作的阶段。
   * 对墙打模式下，对手的自动阶段也会被跳过。
   */
  private autoAdvance(state: GameState): GameState {
    let currentState = state;
    let iterations = 0;

    while (
      AUTO_ADVANCE_PHASES.includes(currentState.currentPhase) &&
      iterations < MAX_AUTO_ADVANCE_ITERATIONS &&
      currentState.currentPhase !== GamePhase.GAME_END &&
      !currentState.waitingForInput &&
      !hasPendingHextechInput(currentState) &&
      !hasPendingAbilityOrChoice(currentState)
    ) {
      // 对墙打模式：如果活跃玩家是对手，仍然自动推进（活跃/能量/抽卡阶段无实际操作意义）
      // 这些阶段本身已经是 AUTO_ADVANCE 的，直接推进即可
      const prevPhase = currentState.currentPhase;
      const result = this.gameService.advancePhase(currentState);

      if (!result.success) {
        console.warn('[GameSession] 自动推进阶段失败:', result.error);
        break;
      }

      this.setAuthorityState(result.gameState, { source: 'SYSTEM' });
      currentState = this.authorityState!;
      iterations++;

      // 发送阶段变更事件
      this.emitEvent({
        type: 'PHASE_CHANGED',
        phase: currentState.currentPhase,
        activePlayerId: getActivePlayer(currentState).id,
      });

      // 检测是否发生回合切换
      if (prevPhase === GamePhase.ACTIVE_PHASE && iterations === 1) {
        this.emitEvent({
          type: 'TURN_CHANGED',
          turnNumber: currentState.turnCount,
          activePlayerId: getActivePlayer(currentState).id,
        });
      }
    }

    if (iterations > 0) {
      this.undoHistory = [];
    }

    if (iterations >= MAX_AUTO_ADVANCE_ITERATIONS) {
      console.error('[GameSession] 自动推进阶段达到最大迭代次数，可能存在无限循环');
    }

    return currentState;
  }

  /** Authority timeout, independent of any client timer or completion message. */
  expireCardEntrance(): boolean {
    const state = this.authorityState;
    const runtime = state?.entranceRuntime;
    if (!state || !runtime?.pending || this.now() < runtime.pending.deadlineAt) return false;
    const resumed = { ...state, entranceRuntime: { ...runtime, pending: null } };
    this.setAuthorityState(this.gameService.executeCheckTiming(resumed).gameState, {
      source: 'SYSTEM',
    });
    this.runPostCommitAutomation(state.players[state.activePlayerIndex]!.id);
    this.extendLatestUndoEntryThroughAutomaticContinuation();
    return true;
  }

  private setAuthorityState(nextState: GameState, options: StateTransitionOptions = {}): void {
    nextState = captureCardEntrance(finishPendingSolitaireBonuses(nextState));
    const runtime = nextState.entranceRuntime;
    if (runtime?.pending) {
      nextState = {
        ...nextState,
        entranceRuntime: {
          ...runtime,
          pending: nextState.isEnded
            ? null
            : {
                ...runtime.pending,
                deadlineAt:
                  runtime.pending.deadlineAt ||
                  this.now() +
                    ENTRANCE_WAIT_LIMIT_MS *
                      (runtime.pending.snowHalationSuccess ? 1 : runtime.pending.cardIds.length) +
                    DOUBLE_RELAY_ENTRANCE_EXTRA_MS * (runtime.pending.doubleRelays?.length ?? 0) +
                    KAHO_RELAY_ENTRANCE_EXTRA_MS * (runtime.pending.kahoRelays?.length ?? 0) +
                    WAITING_RETURN_ENTRANCE_EXTRA_MS *
                      (runtime.pending.waitingRoomReturns?.length ?? 0) +
                    (runtime.pending.izumiReplay ? IZUMI_REPLAY_ENTRANCE_EXTRA_MS : 0),
              },
        },
      };
    }
    const previousState = this.authorityState;
    const authoritativeNextState = this.attachPublicRevealAuthorityForCommit(nextState);
    getManualOperationMode(authoritativeNextState);
    assertInspectionStateInvariant(authoritativeNextState);
    this.authorityState = authoritativeNextState;
    this.recordPublicStateTransition(previousState, authoritativeNextState, options);
    this.recordPrivateStateTransition(authoritativeNextState, options);
    this.recordSealedAuditTransition(previousState, authoritativeNextState, options);
    this.recordAuthoritySnapshot(authoritativeNextState);
  }

  private attachPublicRevealAuthorityForCommit(nextState: GameState): GameState {
    // A subsequent public result window gets its full reading time after the cinematic.
    if (nextState.entranceRuntime?.pending) {
      if (!nextState.activeEffect) return nextState;
      const {
        publicRevealAutoAdvanceAt: _reveal,
        publicRevealGeneration: _generation,
        publicCardSelectionAutoAdvanceAt: _selection,
        publicEffectChoiceAutoAdvanceAt: _choice,
        ...effect
      } = nextState.activeEffect;
      return { ...nextState, activeEffect: effect };
    }
    nextState = attachPublicEffectChoiceAutoAdvanceDeadline(
      attachPublicCardSelectionAutoAdvanceDeadline(nextState, this.now()),
      this.now()
    );
    const existingAuthority = getPublicRevealAutoAdvanceMetadata(nextState.activeEffect);
    const attachedState = attachPublicRevealAutoAdvanceAuthority(nextState, this.now(), () =>
      this.createPublicRevealGeneration(nextState)
    );
    if (existingAuthority || !getPublicRevealAutoAdvanceMetadata(attachedState.activeEffect)) {
      return attachedState;
    }
    return {
      ...attachedState,
      publicRevealGenerationEpoch: this.publicRevealGenerationEpoch,
      publicRevealGenerationSequence: this.publicRevealGenerationSeq,
    };
  }

  private createPublicRevealGeneration(state: GameState): string {
    this.publicRevealGenerationSeq =
      Math.max(this.publicRevealGenerationSeq, state.publicRevealGenerationSequence ?? 0) + 1;
    return [
      state.gameId,
      state.activeEffect?.id ?? 'no-effect',
      'public-reveal',
      this.publicRevealGenerationEpoch,
      this.publicRevealGenerationSeq,
    ].join(':');
  }

  private recordPublicStateTransition(
    previousState: GameState | null,
    nextState: GameState,
    options: StateTransitionOptions
  ): void {
    const source = options.source ?? 'SYSTEM';
    const transitionStartPublicSeq = this.publicEventSeq + 1;
    const actorSeat =
      options.actorPlayerId !== undefined
        ? getSeatForPlayer(nextState, options.actorPlayerId)
        : null;
    const { summaries, inspections } = previousState
      ? buildCardEffectSummaryPublicEvents(previousState, nextState, {
          source,
          actorSeat: actorSeat ?? undefined,
          transitionStartPublicSeq,
        })
      : { summaries: [], inspections: [] };
    if (options.declarationActionType && actorSeat) {
      const confirmsScore =
        options.declarationActionType === 'SCORE_SUBMITTED' ||
        options.declarationActionType === GameActionType.CONFIRM_SCORE;
      this.appendPublicEvent(nextState, {
        type: 'PlayerDeclared',
        source,
        actorSeat,
        declarationType: options.declarationActionType,
        ...(confirmsScore && previousState
          ? projectScoreConfirmation(previousState, nextState, actorSeat)
          : { publicValue: options.declarationPublicValue }),
        ...(previousState && options.actorPlayerId
          ? projectAbilityDeclaration(
              previousState,
              nextState,
              options.actorPlayerId,
              options.declarationActionType
            )
          : {}),
      });
    }

    const { cheerDiscards, events } = previousState
      ? buildDerivedPublicEvents(previousState, nextState, {
          source,
          actorSeat: actorSeat ?? undefined,
          inspections,
        })
      : { cheerDiscards: [], events: [] };
    // The selected cards reach the waiting room before a possible refresh and additional cheer.
    const explicitPublicEvents = [...(options.extraPublicEvents ?? []), ...cheerDiscards];
    const explicitPublicMoveKeys = new Set(
      explicitPublicEvents.map(getPublicMoveEventKey).filter((key): key is string => Boolean(key))
    );
    const derivedEvents = events.filter((event) => {
      const key = getPublicMoveEventKey(event);
      return !key || !explicitPublicMoveKeys.has(key);
    });
    const projectedMoves = new Map<PublicEventDraft, PublicEventDraft>();
    if (previousState) {
      const moves = [...explicitPublicEvents, ...derivedEvents];
      const visibleCard = (id: string) => buildVisiblePublicCardInfo(previousState, nextState, id);
      for (const project of [projectEnergyPlacementMoves, projectDeckReturns]) {
        const annotations = project(
          previousState,
          nextState,
          moves,
          transitionStartPublicSeq,
          visibleCard
        );
        for (const [event, projected] of annotations) projectedMoves.set(event, projected);
      }
    }
    const attachMovementBatchId = (event: PublicEventDraft) =>
      projectedMoves.get(event) ??
      attachPublicMovementBatch(event, summaries, nextState.gameId, transitionStartPublicSeq);

    for (const event of explicitPublicEvents) {
      this.appendPublicEvent(nextState, attachMovementBatchId(event));
    }

    const selection = nextState.hextech?.draft?.pending;
    if (selection && selection.turn !== previousState?.hextech?.draft?.pending?.turn) {
      this.appendPublicEvent(nextState, {
        type: 'HextechSelectionStarted',
        source: 'SYSTEM',
        turn: selection.turn,
        rarity: selection.rarity,
      });
    }

    if (previousState) {
      for (const event of buildDeckRefreshPublicEvents(previousState, nextState)) {
        this.appendPublicEvent(nextState, attachMovementBatchId(event));
      }
      const previousHextechIds = new Set(
        previousState.hextech?.owned.map((owned) => owned.instanceId)
      );
      for (const owned of nextState.hextech?.owned ?? []) {
        if (previousHextechIds.has(owned.instanceId)) continue;
        const definition = getHextechDefinition(owned.definitionId)!;
        this.appendPublicEvent(nextState, {
          type: 'HextechAcquired',
          source: 'SYSTEM',
          ownerSeat: getSeatForPlayer(nextState, owned.playerId)!,
          instanceId: owned.instanceId,
          definitionId: owned.definitionId,
          name: definition.name,
          rulesText: definition.rulesText,
        });
      }
    }

    const phaseChanged = previousState?.currentPhase !== nextState.currentPhase;
    const milestones = phaseChanged ? projectPhaseMilestones(previousState, nextState) : {};
    const appendDerivedEvents = () => {
      for (const summary of summaries) this.appendPublicEvent(nextState, summary);
      for (const event of derivedEvents) {
        this.appendPublicEvent(nextState, attachMovementBatchId(event));
      }
    };
    // 一次提交可能同时清理本轮应援和开启下一回合。先记结算经过，再标出回合或终局。
    const closingLive =
      previousState?.currentPhase === GamePhase.LIVE_RESULT_PHASE &&
      (milestones.turnStart !== undefined || milestones.matchResult !== undefined);
    if (closingLive) appendDerivedEvents();

    if (phaseChanged) {
      this.appendPublicEvent(nextState, {
        type: 'PhaseStarted',
        source,
        actorSeat: actorSeat ?? undefined,
        phase: nextState.currentPhase,
        activeSeat: getSeatByPlayerIndex(nextState.activePlayerIndex),
        ...milestones,
      });
    }

    if (!previousState || previousState.currentSubPhase !== nextState.currentSubPhase) {
      this.appendPublicEvent(nextState, {
        type: 'SubPhaseStarted',
        source,
        actorSeat: actorSeat ?? undefined,
        subPhase: nextState.currentSubPhase,
        activeSeat: getSeatByPlayerIndex(nextState.activePlayerIndex),
      });
    }

    const previousWindowSignature = previousState
      ? getWindowSignature(buildViewWindowState(previousState))
      : 'NONE';
    const previousWindow = previousState ? buildViewWindowState(previousState) : null;
    const nextWindow = buildViewWindowState(nextState);
    const nextWindowSignature = getWindowSignature(nextWindow);

    if (!previousState || previousWindowSignature !== nextWindowSignature) {
      const status = deriveWindowStatus(previousWindow, nextWindow);
      this.appendPublicEvent(nextState, {
        type: 'WindowStatusChanged',
        source,
        actorSeat: actorSeat ?? undefined,
        windowType: nextWindow?.windowType ?? null,
        status,
        actingSeat: nextWindow?.actingSeat ?? null,
        waitingSeats: nextWindow?.waitingSeats ?? [],
        window: nextWindow ? { ...nextWindow, status } : null,
      });
    }

    if (!closingLive) appendDerivedEvents();
  }

  private appendPublicEvent(state: GameState, event: PublicEventDraft): void {
    const seq = this.publicEventSeq + 1;
    const fullEvent: PublicEvent = {
      ...event,
      eventId: `${state.gameId}:${seq}`,
      matchId: state.gameId,
      seq,
      timestamp: Date.now(),
    };

    this.publicEvents.push(fullEvent);
    this.publicEventSeq = seq;
  }

  private appendPrivateEvent(
    state: GameState,
    relatedPublicSeq: number,
    event: PrivateEventDraft & { seat: Seat }
  ): void {
    const seq = this.privateEventSeq + 1;
    const fullEvent: PrivateEvent = {
      ...event,
      eventId: `${state.gameId}:private:${event.seat}:${seq}`,
      matchId: state.gameId,
      seq,
      timestamp: Date.now(),
      relatedPublicSeq,
    };

    this.privateEventsBySeat[event.seat].push(fullEvent);
    this.privateEventSeq = seq;
  }

  private appendSealedAuditRecord(state: GameState, record: SealedAuditRecordDraft): void {
    const seq = this.sealedAuditSeq + 1;
    const fullRecord: SealedAuditRecord = {
      ...record,
      recordId: `${state.gameId}:audit:${seq}`,
      matchId: state.gameId,
      seq,
      timestamp: Date.now(),
      relatedPublicSeq: this.publicEventSeq,
    };

    this.sealedAuditRecords.push(fullRecord);
    this.sealedAuditSeq = seq;
  }

  private recordPrivateStateTransition(state: GameState, options: StateTransitionOptions): void {
    const relatedPublicSeq = this.publicEventSeq;
    for (const [seat, events] of Object.entries(options.privateEventsBySeat ?? {}) as [
      Seat,
      readonly PrivateEventDraft[],
    ][]) {
      for (const event of events) {
        this.appendPrivateEvent(state, relatedPublicSeq, {
          ...event,
          seat,
        });
      }
    }
  }

  private recordSealedAuditTransition(
    previousState: GameState | null,
    state: GameState,
    options: StateTransitionOptions
  ): void {
    const selection = state.hextech?.draft?.pending;
    if (selection && selection.turn !== previousState?.hextech?.draft?.pending?.turn) {
      this.appendSealedAuditRecord(state, {
        type: 'HEXTECH_RANDOM_RESULT',
        payload: { reason: 'ROUND_START', selection },
      });
    }
    for (const record of options.sealedAuditRecords ?? []) {
      this.appendSealedAuditRecord(state, record);
    }
  }

  private recordCommand(
    command: GameCommand,
    status: MatchCommandRecord['status'],
    error?: string
  ): void {
    if (!this.authorityState) {
      return;
    }

    const seq = this.commandSeq + 1;
    this.commandLog.push({
      recordId: `${this.authorityState.gameId}:command:${seq}`,
      matchId: this.authorityState.gameId,
      seq,
      timestamp: Date.now(),
      playerId: command.playerId,
      actorSeat: getSeatForPlayer(this.authorityState, command.playerId) ?? undefined,
      commandType: command.type,
      payload: cloneTransportableValue(command),
      idempotencyKey: command.idempotencyKey,
      status,
      resultingPublicSeq: this.publicEventSeq,
      error,
    });
    this.commandSeq = seq;
  }

  private recordAuthoritySnapshot(state: GameState): void {
    const publicSeq = this.publicEventSeq;
    this.authoritySnapshots.set(publicSeq, cloneGameState(state));
    this.snapshotHistory = this.snapshotHistory.filter(
      (snapshot) => snapshot.publicSeq !== publicSeq
    );
    this.snapshotHistory.push({
      matchId: state.gameId,
      publicSeq,
      createdAt: Date.now(),
    });
    this.pruneAuthoritySnapshots();
  }

  private discardAuthoritySnapshotsAfter(publicSeq: number): void {
    for (const seq of this.authoritySnapshots.keys()) {
      if (seq > publicSeq) {
        this.authoritySnapshots.delete(seq);
      }
    }
    this.snapshotHistory = this.snapshotHistory.filter(
      (snapshot) => snapshot.publicSeq <= publicSeq
    );
  }

  private pruneAuthoritySnapshots(): void {
    const orderedSeqs = [...this.authoritySnapshots.keys()].sort((left, right) => left - right);
    if (
      orderedSeqs.length <= MAX_AUTHORITY_SNAPSHOT_HISTORY &&
      this.snapshotHistory.length <= MAX_AUTHORITY_SNAPSHOT_HISTORY
    ) {
      return;
    }

    const retainedSeqs = new Set(orderedSeqs.slice(-MAX_AUTHORITY_SNAPSHOT_HISTORY));
    for (const seq of orderedSeqs) {
      if (!retainedSeqs.has(seq)) {
        this.authoritySnapshots.delete(seq);
      }
    }
    this.snapshotHistory = this.snapshotHistory.filter((snapshot) =>
      retainedSeqs.has(snapshot.publicSeq)
    );
  }

  /**
   * 发送事件
   */
  private emitEvent(event: GameSessionEvent): void {
    if (this.options.onEvent) {
      this.options.onEvent(event);
    }
  }
}

function buildCardMovedPublicEvent(
  previousState: GameState,
  nextState: GameState,
  actorSeat: Seat | undefined,
  cardId: string,
  refs: {
    from?: PublicZoneRef;
    to?: PublicZoneRef;
    source?: PublicEventSource;
    reason?: string;
    movementBatchId?: string;
  }
): PublicEventDraft {
  const card = buildMovedPublicCardInfo(previousState, nextState, cardId, refs);
  const successLiveCount = getSuccessLiveCount(previousState, nextState, cardId, refs);
  return {
    type: 'CardMovedPublic',
    source: refs.source ?? 'PLAYER',
    actorSeat,
    ...(card ? { card } : { count: 1 }),
    from: refs.from,
    to: refs.to,
    ...(successLiveCount !== undefined ? { successLiveCount } : {}),
    ...(refs.movementBatchId ? { movementBatchId: refs.movementBatchId } : {}),
    ...(refs.reason ? { reason: refs.reason } : {}),
  };
}

function createUndoAvailability(
  policy: UndoPolicy,
  canUndoNow: boolean,
  entry: UndoEntrySummary | null,
  disabledReason: string | null
): OnlineUndoView {
  return {
    policy,
    canUndoNow,
    disabledReason,
    entry,
    pendingRequest: null,
    grant: null,
  };
}

function latestSeq<T>(items: readonly T[], getSeq: (item: T) => number): number | null {
  return items.reduce<number | null>((latest, item) => {
    const seq = getSeq(item);
    return latest === null || seq > latest ? seq : latest;
  }, null);
}

function buildMovedPublicCardInfo(
  previousState: GameState,
  nextState: GameState,
  cardId: string,
  refs: {
    from?: PublicZoneRef;
    to?: PublicZoneRef;
  }
): PublicCardInfo | undefined {
  if (isPublicFrontCardAtRef(nextState, cardId, refs.to)) {
    return buildDetailedPublicCardInfo(nextState, cardId);
  }

  if (isPublicFrontCardAtRef(previousState, cardId, refs.from)) {
    return buildDetailedPublicCardInfo(previousState, cardId);
  }

  return undefined;
}

function buildCardRevealedPublicEvent(
  state: GameState,
  actorSeat: Seat | undefined,
  cardId: string,
  options: {
    from?: PublicZoneRef;
    reason?: string;
    source?: PublicEventSource;
  }
): PublicEventDraft {
  return {
    type: 'CardRevealed',
    source: options.source ?? 'PLAYER',
    actorSeat,
    card: buildDetailedPublicCardInfo(state, cardId),
    from: options.from,
    reason: options.reason,
  };
}

function buildCardRevealedAndMovedPublicEvent(
  state: GameState,
  actorSeat: Seat | undefined,
  cardId: string,
  options: {
    from?: PublicZoneRef;
    to?: PublicZoneRef;
    reason?: string;
    source?: PublicEventSource;
    movementBatchId?: string;
  }
): PublicEventDraft {
  return {
    type: 'CardRevealedAndMoved',
    source: options.source ?? 'PLAYER',
    actorSeat,
    card: buildDetailedPublicCardInfo(state, cardId),
    from: options.from,
    to: options.to,
    ...(options.movementBatchId ? { movementBatchId: options.movementBatchId } : {}),
    reason: options.reason,
  };
}

function buildDeckRefreshPublicEvents(
  previousState: GameState,
  nextState: GameState
): PublicEventDraft[] {
  const newActions = nextState.actionHistory.slice(previousState.actionHistory.length);
  const events: PublicEventDraft[] = [];

  for (const action of newActions) {
    if (action.type !== 'RULE_ACTION') {
      continue;
    }
    if (action.payload.type !== RuleActionType.REFRESH) {
      continue;
    }
    if (action.payload.publicEventHandled === true) {
      continue;
    }

    const affectedPlayerId =
      typeof action.payload.affectedPlayerId === 'string' ? action.payload.affectedPlayerId : null;
    if (!affectedPlayerId) {
      continue;
    }

    const ownerSeat = getSeatForPlayer(nextState, affectedPlayerId);
    if (!ownerSeat) {
      continue;
    }

    events.push({
      type: 'DeckRefreshed',
      source: 'SYSTEM',
      ownerSeat,
      movedCount: typeof action.payload.movedCount === 'number' ? action.payload.movedCount : 0,
      mainDeckCountAfter:
        typeof action.payload.mainDeckCountAfter === 'number'
          ? action.payload.mainDeckCountAfter
          : 0,
    });
  }

  return events;
}

function buildDerivedPublicEvents(
  previousState: GameState,
  nextState: GameState,
  options: {
    readonly source: PublicEventSource;
    readonly actorSeat?: Seat;
    readonly inspections: readonly InspectionProjection[];
  }
): { cheerDiscards: PublicEventDraft[]; events: PublicEventDraft[] } {
  const cheerDiscards: PublicEventDraft[] = [];
  const events: PublicEventDraft[] = [];
  events.push(
    ...buildEffectFeedbackEvents(previousState, nextState, {
      source: options.source,
      actorSeat: options.actorSeat,
      isPublicCard: (state, cardId) => {
        const location = locateCardForSystemEvent(state, cardId);
        return !!location && isPublicFrontCardAtRef(state, cardId, location.ref);
      },
    })
  );

  const candidateCardIds = new Set<string>([
    ...previousState.cardRegistry.keys(),
    ...nextState.cardRegistry.keys(),
  ]);
  const moveEventCardIds = new Set<string>();
  for (const inspection of options.inspections) {
    events.push(...inspection.moves);
    for (const id of inspection.coveredCardIds) moveEventCardIds.add(id);
  }
  const privateDeckOrderCardIds = new Set<string>();
  const stackedFromMainDeck = new Set<string>();
  // 刷新可能由对方效果引发，也可能发生在没有摘要的普通操作中。
  const untrackableCardIds = new Set<string>();
  // 正面成员在同一命令内经 LIVE 区进入休息室。仅比较前后区域会误报为弃手或漏报往返。
  const faceUpEntries = new Map<string, ZoneType.HAND | ZoneType.WAITING_ROOM>();
  for (const { event } of nextState.eventLog.slice(previousState.eventLog.length)) {
    if (
      event.eventType === TriggerCondition.ON_ENTER_LIVE_ZONE &&
      'face' in event &&
      event.face === FaceState.FACE_UP &&
      (event.fromZone === ZoneType.HAND || event.fromZone === ZoneType.WAITING_ROOM)
    ) {
      faceUpEntries.set(event.cardInstanceId, event.fromZone);
    }
    if (
      faceUpEntries.size > 0 &&
      event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM &&
      event.fromZone === ZoneType.LIVE_ZONE
    ) {
      const actor = getSeatForPlayer(nextState, event.controllerId);
      if (!actor) continue;
      const ids =
        'cardInstanceIds' in event && event.cardInstanceIds
          ? event.cardInstanceIds
          : [event.cardInstanceId];
      for (const id of ids) {
        const from = faceUpEntries.get(id);
        if (!from || !playerOwnsCardInWaitingRoom(nextState, event.controllerId, id)) continue;
        const live = createOwnedZoneRef(ZoneType.LIVE_ZONE, actor);
        events.push(
          buildCardRevealedAndMovedPublicEvent(nextState, actor, id, {
            from: createOwnedZoneRef(from, actor),
            to: live,
            source: options.source,
          }),
          buildCardMovedPublicEvent(previousState, nextState, actor, id, {
            from: live,
            to: createOwnedZoneRef(ZoneType.WAITING_ROOM, actor),
            source: 'SYSTEM',
          })
        );
        faceUpEntries.delete(id);
        moveEventCardIds.add(id);
      }
    }
    // 声援展示可由另一方推进。刷新后同一张牌可能再次公开，仅比较前后区域会丢掉两次移动。
    if (
      event.eventType === TriggerCondition.ON_REVEALED_CHEER_CARDS_MOVED &&
      'movedCardIds' in event &&
      event.toZone === ZoneType.WAITING_ROOM
    ) {
      const actor = getSeatForPlayer(nextState, event.controllerId);
      if (!actor) continue;
      for (const id of event.movedCardIds) {
        if (!previousState.resolutionZone.revealedCardIds.includes(id)) continue;
        cheerDiscards.push(
          buildCardMovedPublicEvent(previousState, nextState, actor, id, {
            from: createResolutionZoneRef(getResolutionIndex(previousState, id)),
            to: buildZoneRefForMove(nextState, event.playerId, id, event.toZone),
            source: options.source,
          })
        );
        moveEventCardIds.add(id);
      }
      continue;
    }
    if (
      event.eventType === TriggerCondition.ON_CHEER &&
      'revealedCardIds' in event &&
      event.additional
    ) {
      const actor = getSeatForPlayer(nextState, event.playerId);
      if (!actor) continue;
      for (const id of event.revealedCardIds) {
        if (!nextState.resolutionZone.revealedCardIds.includes(id)) continue;
        events.push(
          buildCardMovedPublicEvent(previousState, nextState, actor, id, {
            from: createOwnedZoneRef(ZoneType.MAIN_DECK, actor),
            to: createResolutionZoneRef(getResolutionIndex(nextState, id)),
            source: options.source,
          })
        );
        moveEventCardIds.add(id);
      }
      continue;
    }
    if (
      event.eventType !== TriggerCondition.ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK ||
      !('movedCardIds' in event)
    )
      continue;
    if (event.cause.kind === 'RULE_ACTION' && event.cause.ruleAction === 'REFRESH') {
      for (const id of event.movedCardIds) untrackableCardIds.add(id);
    } else if (event.destination.kind === 'SHUFFLED_BOTTOM') {
      // 空库洗切置底时也不公开哪一张变成牌顶。若同一步已抽走部分牌，不列剩余清单。
      const deck = getPlayerById(nextState, event.playerId)?.mainDeck.cardIds;
      const complete = event.movedCardIds.every((id) => deck?.includes(id));
      for (const id of event.movedCardIds) {
        privateDeckOrderCardIds.add(id);
        if (!complete) untrackableCardIds.add(id);
      }
    }
  }
  for (const action of nextState.actionHistory.slice(previousState.actionHistory.length)) {
    if (action.type !== 'RESOLVE_ABILITY' && action.type !== 'PAY_COST') continue;
    if (
      action.type === 'RESOLVE_ABILITY' &&
      action.payload.fromZone === ZoneType.MAIN_DECK &&
      typeof action.payload.stackedCardId === 'string'
    ) {
      stackedFromMainDeck.add(action.payload.stackedCardId);
    }
    const cardIds = action.payload.privateMainDeckOrderCardIds;
    if (Array.isArray(cardIds)) {
      for (const cardId of cardIds) {
        if (typeof cardId === 'string') privateDeckOrderCardIds.add(cardId);
      }
    }
  }

  // Either participant may advance a timed display. Credit the effect's controller.
  const display = previousState.activeEffect;
  const timedControllerSeat =
    display &&
    (display.publicRevealAutoAdvanceAt !== undefined ||
      display.publicCardSelectionAutoAdvanceAt !== undefined ||
      display.publicEffectChoiceAutoAdvanceAt !== undefined)
      ? getSeatForPlayer(nextState, display.controllerId)
      : null;
  for (const cardId of candidateCardIds) {
    if (moveEventCardIds.has(cardId)) continue;
    const previousLocation = locateCardForSystemEvent(previousState, cardId);
    const nextLocation = locateCardForSystemEvent(nextState, cardId);
    if (!previousLocation || !nextLocation) {
      continue;
    }

    if (!shouldEmitSystemMoveEvent(previousLocation, nextLocation)) {
      continue;
    }

    // 推进窗口的玩家和牌组主人都可能不是检视者。出区时沿用上一帧的检视上下文。
    const inspection =
      nextLocation.ref.zone === ZoneType.INSPECTION_ZONE
        ? nextState.inspectionContext
        : previousLocation.ref.zone === ZoneType.INSPECTION_ZONE
          ? previousState.inspectionContext
          : null;
    const actorSeat =
      (inspection &&
        getSeatForPlayer(nextState, inspection.viewerPlayerId ?? inspection.ownerPlayerId)) ??
      timedControllerSeat ??
      options.actorSeat;

    // 洗切打断实例追踪。规则刷新仍报数量，不能由留堆清单反推抽牌或检视结果。
    if (
      untrackableCardIds.has(cardId) &&
      !isPublicFrontCardAtRef(nextState, cardId, nextLocation.ref)
    ) {
      // 普通卡效检视仍需计数。洗回前的来源和检视位置都可能暴露身份。
      if (
        nextLocation.ref.zone === ZoneType.INSPECTION_ZONE &&
        nextState.inspectionContext?.sourceZone === ZoneType.MAIN_DECK
      ) {
        const { ownerSeat } = nextLocation.ref;
        events.push({
          type: 'CardMovedPublic',
          source: options.source,
          actorSeat,
          from: { zone: ZoneType.MAIN_DECK, ownerSeat },
          to: { zone: ZoneType.INSPECTION_ZONE, ownerSeat },
          count: 1,
        });
      }
      continue;
    }

    events.push(
      buildCardMovedPublicEvent(previousState, nextState, actorSeat, cardId, {
        // 同一命令先刷新再从牌顶叠放时，只按实际下置记录纠正来源，不推断洗回顺序。
        from:
          untrackableCardIds.has(cardId) &&
          stackedFromMainDeck.has(cardId) &&
          previousLocation.ref.zone === ZoneType.WAITING_ROOM &&
          nextLocation.ref.zone === ZoneType.MEMBER_SLOT &&
          nextLocation.ref.overlayIndex !== undefined
            ? { zone: ZoneType.MAIN_DECK, ownerSeat: nextLocation.ref.ownerSeat }
            : sanitizeSystemZoneRef(previousLocation),
        to:
          nextLocation.ref.zone === ZoneType.MAIN_DECK && privateDeckOrderCardIds.has(cardId)
            ? { zone: ZoneType.MAIN_DECK, ownerSeat: nextLocation.ref.ownerSeat }
            : sanitizeSystemZoneRef(nextLocation),
        source: options.source,
      })
    );
    moveEventCardIds.add(cardId);
  }

  for (const player of nextState.players) {
    const previousPlayer = previousState.players.find((candidate) => candidate.id === player.id);
    if (!previousPlayer) {
      continue;
    }

    const ownerSeat = getSeatForPlayer(nextState, player.id);
    if (!ownerSeat) {
      continue;
    }

    for (const cardId of player.liveZone.cardIds) {
      if (!previousPlayer.liveZone.cardIds.includes(cardId)) {
        continue;
      }

      const previousFace = previousPlayer.liveZone.cardStates.get(cardId)?.face;
      const nextFace = player.liveZone.cardStates.get(cardId)?.face;
      if (previousFace !== FaceState.FACE_DOWN || nextFace !== FaceState.FACE_UP) {
        continue;
      }

      if (moveEventCardIds.has(cardId)) {
        continue;
      }

      events.push(
        buildCardRevealedPublicEvent(nextState, options.actorSeat, cardId, {
          from: createOwnedZoneRef(ZoneType.LIVE_ZONE, ownerSeat, {
            index: getOwnedLiveIndex(nextState, player.id, cardId) ?? undefined,
          }),
          reason: 'PERFORMANCE_REVEAL',
          source: options.source,
        })
      );
    }
  }

  return { cheerDiscards, events };
}

interface PublicEffectSummaryPayload {
  readonly effectKind: CardEffectSummaryKind;
  readonly summaryStatus: CardEffectSummaryStatus;
  readonly sourceActionLabel?: CardEffectSummarySourceActionLabel;
  readonly sourceOrientationCost?: 'WAITING';
  readonly recoveredCardIds: readonly string[];
  readonly hiddenRecoveredCardCount?: number;
  readonly noRecoveredCards?: boolean;
  readonly discardedCostCardIds: readonly string[];
  readonly hiddenDiscardedCostCardCount?: number;
  readonly inspectSourceZone?: string;
  readonly requestedInspectCount?: number;
  readonly actualInspectedCount?: number;
  readonly selectedCardIds: readonly string[];
  readonly hiddenSelectedCardCount?: number;
  readonly noSelectedCards?: boolean;
  readonly waitingRoomCardIds: readonly string[];
  readonly waitingRoomCardCount?: number;
}

function buildCardEffectSummaryPublicEvents(
  previousState: GameState,
  nextState: GameState,
  options: {
    readonly source: PublicEventSource;
    readonly actorSeat?: Seat;
    readonly transitionStartPublicSeq: number;
  }
): { summaries: CardEffectSummaryDraft[]; inspections: InspectionProjection[] } {
  const events: CardEffectSummaryDraft[] = [];
  const inspections: InspectionProjection[] = [];
  const newActions = nextState.actionHistory.slice(previousState.actionHistory.length);

  for (const action of newActions) {
    if (action.type !== 'RESOLVE_ABILITY') {
      continue;
    }

    if (!action.payload.publicEffectSummary) continue;
    const projection: MovementProjection = {
      state: nextState,
      source: options.source,
      firstSeq: options.transitionStartPublicSeq,
      summaryIndex: events.length,
      visibleCard: (id) => buildVisiblePublicCardInfo(previousState, nextState, id),
      revealedCard: (id) => buildDetailedPublicCardInfo(nextState, id),
    };
    const inspection = projectInspection(action, previousState, projection);
    if (inspection) {
      inspections.push(inspection);
      events.push(inspection.summary);
      continue;
    }
    const movement = projectMovementSummary(action, projection);
    if (movement) {
      events.push(movement);
      continue;
    }

    const summary = parsePublicEffectSummaryPayload(action.payload.publicEffectSummary);
    if (!summary) {
      continue;
    }

    const abilityId =
      typeof action.payload.abilityId === 'string' ? action.payload.abilityId : null;
    const sourceCardId =
      typeof action.payload.sourceCardId === 'string' ? action.payload.sourceCardId : null;
    if (!abilityId || !sourceCardId) {
      continue;
    }

    const sourceCard = buildVisiblePublicCardInfo(previousState, nextState, sourceCardId);
    const recoveredCardIds = summary.recoveredCardIds ?? [];
    const recoveredCards = recoveredCardIds
      .map((cardId) => buildVisiblePublicCardInfo(previousState, nextState, cardId))
      .filter((card): card is PublicCardInfo => Boolean(card));
    const explicitHiddenCount =
      typeof summary.hiddenRecoveredCardCount === 'number' ? summary.hiddenRecoveredCardCount : 0;
    const hiddenRecoveredCardCount = Math.max(
      0,
      recoveredCardIds.length - recoveredCards.length + explicitHiddenCount
    );
    const noRecoveredCards =
      summary.noRecoveredCards === true &&
      recoveredCards.length === 0 &&
      hiddenRecoveredCardCount === 0;
    const discardedCostCardIds = summary.discardedCostCardIds ?? [];
    const discardedCostCards = discardedCostCardIds
      .map((cardId) => buildVisiblePublicCardInfo(previousState, nextState, cardId))
      .filter((card): card is PublicCardInfo => Boolean(card));
    const explicitHiddenDiscardedCostCount =
      typeof summary.hiddenDiscardedCostCardCount === 'number'
        ? summary.hiddenDiscardedCostCardCount
        : 0;
    const hiddenDiscardedCostCardCount = Math.max(
      0,
      discardedCostCardIds.length - discardedCostCards.length + explicitHiddenDiscardedCostCount
    );
    const selectedCardIds = summary.selectedCardIds ?? [];
    const selectedCards = selectedCardIds
      .map((cardId) => buildVisiblePublicCardInfo(previousState, nextState, cardId))
      .filter((card): card is PublicCardInfo => Boolean(card));
    const explicitHiddenSelectedCount =
      typeof summary.hiddenSelectedCardCount === 'number' ? summary.hiddenSelectedCardCount : 0;
    const hiddenSelectedCardCount = Math.max(
      0,
      selectedCardIds.length - selectedCards.length + explicitHiddenSelectedCount
    );
    const noSelectedCards =
      summary.noSelectedCards === true &&
      selectedCards.length === 0 &&
      hiddenSelectedCardCount === 0;

    // 同一检视的开始和完成可能由不同玩家推进，摘要按实际结算动作归属。
    const actorSeat = action.playerId ? getSeatForPlayer(nextState, action.playerId) : null;
    events.push({
      type: 'CardEffectSummary',
      source: options.source,
      actorSeat: actorSeat ?? options.actorSeat,
      abilityId,
      effectKind: summary.effectKind,
      summaryStatus: summary.summaryStatus,
      ...(sourceCard ? { sourceCard } : { sourceHidden: true }),
      ...(summary.sourceActionLabel ? { sourceActionLabel: summary.sourceActionLabel } : {}),
      ...(summary.sourceOrientationCost
        ? { sourceOrientationCost: summary.sourceOrientationCost }
        : {}),
      recoveredCards,
      hiddenRecoveredCardCount,
      noRecoveredCards,
      discardedCostCards,
      hiddenDiscardedCostCardCount,
      ...(summary.inspectSourceZone ? { inspectSourceZone: summary.inspectSourceZone } : {}),
      ...(typeof summary.requestedInspectCount === 'number'
        ? { requestedInspectCount: summary.requestedInspectCount }
        : {}),
      ...(typeof summary.actualInspectedCount === 'number'
        ? { actualInspectedCount: summary.actualInspectedCount }
        : {}),
      selectedCards,
      hiddenSelectedCardCount,
      noSelectedCards,
      waitingRoomCardCount:
        typeof summary.waitingRoomCardCount === 'number'
          ? summary.waitingRoomCardCount
          : summary.waitingRoomCardIds.length,
    });
  }

  return { summaries: events, inspections };
}

function parsePublicEffectSummaryPayload(value: unknown): PublicEffectSummaryPayload | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const payload = value as Record<string, unknown>;
  // 有批次的检视由 projectInspection 单独处理，不能回退到按区域推断身份。
  if (payload.effectKind === 'DISCARD_LOOK_TOP_SELECT_TO_HAND' && 'summaryId' in payload)
    return null;
  if (
    payload.effectKind !== 'DISCARD_LOOK_TOP_SELECT_TO_HAND' &&
    payload.effectKind !== 'ARRANGE_INSPECTED_DECK_TOP'
  ) {
    return null;
  }

  const recoveredCardIds = Array.isArray(payload.recoveredCardIds)
    ? payload.recoveredCardIds.filter((cardId): cardId is string => typeof cardId === 'string')
    : [];
  const discardedCostCardIds = Array.isArray(payload.discardedCostCardIds)
    ? payload.discardedCostCardIds.filter((cardId): cardId is string => typeof cardId === 'string')
    : [];
  const selectedCardIds = Array.isArray(payload.selectedCardIds)
    ? payload.selectedCardIds.filter((cardId): cardId is string => typeof cardId === 'string')
    : [];
  const waitingRoomCardIds = Array.isArray(payload.waitingRoomCardIds)
    ? payload.waitingRoomCardIds.filter((cardId): cardId is string => typeof cardId === 'string')
    : [];

  const parsed: PublicEffectSummaryPayload = {
    effectKind: payload.effectKind,
    summaryStatus: parseCardEffectSummaryStatus(payload.summaryStatus),
    recoveredCardIds,
    discardedCostCardIds,
    selectedCardIds,
    waitingRoomCardIds,
  };
  return {
    ...parsed,
    ...(typeof payload.hiddenRecoveredCardCount === 'number'
      ? { hiddenRecoveredCardCount: payload.hiddenRecoveredCardCount }
      : {}),
    ...(typeof payload.noRecoveredCards === 'boolean'
      ? { noRecoveredCards: payload.noRecoveredCards }
      : {}),
    ...(parseCardEffectSummarySourceActionLabel(payload.sourceActionLabel)
      ? { sourceActionLabel: parseCardEffectSummarySourceActionLabel(payload.sourceActionLabel) }
      : {}),
    ...(payload.sourceOrientationCost === 'WAITING'
      ? { sourceOrientationCost: payload.sourceOrientationCost }
      : {}),
    ...(typeof payload.hiddenDiscardedCostCardCount === 'number'
      ? { hiddenDiscardedCostCardCount: payload.hiddenDiscardedCostCardCount }
      : {}),
    ...(typeof payload.inspectSourceZone === 'string'
      ? { inspectSourceZone: payload.inspectSourceZone }
      : {}),
    ...(typeof payload.requestedInspectCount === 'number'
      ? { requestedInspectCount: payload.requestedInspectCount }
      : {}),
    ...(typeof payload.actualInspectedCount === 'number'
      ? { actualInspectedCount: payload.actualInspectedCount }
      : {}),
    ...(typeof payload.hiddenSelectedCardCount === 'number'
      ? { hiddenSelectedCardCount: payload.hiddenSelectedCardCount }
      : {}),
    ...(typeof payload.noSelectedCards === 'boolean'
      ? { noSelectedCards: payload.noSelectedCards }
      : {}),
    ...(typeof payload.waitingRoomCardCount === 'number'
      ? { waitingRoomCardCount: payload.waitingRoomCardCount }
      : {}),
  };
}

function parseCardEffectSummaryStatus(value: unknown): CardEffectSummaryStatus {
  return value === 'STARTED' || value === 'COMPLETED' ? value : 'COMPLETED';
}

function parseCardEffectSummarySourceActionLabel(
  value: unknown
): CardEffectSummarySourceActionLabel | undefined {
  return value === '登场' ||
    value === '离场' ||
    value === '起动' ||
    value === 'LIVE开始' ||
    value === 'LIVE成功'
    ? value
    : undefined;
}

function buildVisiblePublicCardInfo(
  previousState: GameState,
  nextState: GameState,
  cardId: string
): PublicCardInfo | undefined {
  const previousLocation = locateCardForSystemEvent(previousState, cardId);
  if (previousLocation && isPublicFrontCardAtRef(previousState, cardId, previousLocation.ref)) {
    return buildDetailedPublicCardInfo(previousState, cardId);
  }

  const nextLocation = locateCardForSystemEvent(nextState, cardId);
  if (nextLocation && isPublicFrontCardAtRef(nextState, cardId, nextLocation.ref)) {
    return buildDetailedPublicCardInfo(nextState, cardId);
  }

  return undefined;
}

function getPublicMoveEventKey(event: PublicEventDraft): string | null {
  if (event.type !== 'CardMovedPublic' && event.type !== 'CardRevealedAndMoved') {
    return null;
  }

  if (event.type === 'CardMovedPublic' && !event.card) {
    return [
      `count:${event.count ?? 1}`,
      formatPublicZoneRefKey(event.from, { includeIndex: false }),
      formatPublicZoneRefKey(event.to, { includeIndex: false }),
    ].join('|');
  }

  const card = event.card;
  if (!card) {
    return null;
  }

  return [
    card.publicObjectId,
    formatPublicZoneRefKey(event.from, { includeIndex: false }),
    formatPublicZoneRefKey(event.to, { includeIndex: false }),
  ].join('|');
}

function formatPublicZoneRefKey(
  ref?: PublicZoneRef,
  options: { readonly includeIndex?: boolean } = {}
): string {
  if (!ref) {
    return 'NONE';
  }

  const includeIndex = options.includeIndex ?? true;
  return [
    ref.zone,
    ref.ownerSeat ?? '',
    ref.slot ?? '',
    includeIndex ? (ref.index ?? '') : '',
    includeIndex ? (ref.overlayIndex ?? '') : '',
  ].join(':');
}

interface EventCardLocation {
  readonly ref: PublicZoneRef & { readonly zone: ZoneType };
  readonly isPublicObservable: boolean;
}

function createEventCardLocation(
  ref: PublicZoneRef & { readonly zone: ZoneType }
): EventCardLocation {
  return {
    ref,
    isPublicObservable: isZonePubliclyObservable(ref.zone),
  };
}

function locateCardForSystemEvent(state: GameState, cardId: string): EventCardLocation | null {
  for (const player of state.players) {
    const seat = getSeatForPlayer(state, player.id);
    if (!seat) {
      continue;
    }

    if (player.hand.cardIds.includes(cardId)) {
      return createEventCardLocation(createOwnedZoneRef(ZoneType.HAND, seat));
    }

    const mainDeckIndex = player.mainDeck.cardIds.indexOf(cardId);
    if (mainDeckIndex >= 0) {
      return createEventCardLocation(
        createOwnedZoneRef(ZoneType.MAIN_DECK, seat, mainDeckIndex === 0 ? { index: 0 } : undefined)
      );
    }

    const energyDeckIndex = player.energyDeck.cardIds.indexOf(cardId);
    if (energyDeckIndex >= 0) {
      return createEventCardLocation(
        createOwnedZoneRef(
          ZoneType.ENERGY_DECK,
          seat,
          energyDeckIndex === 0 ? { index: 0 } : undefined
        )
      );
    }

    const energyZoneIndex = player.energyZone.cardIds.indexOf(cardId);
    if (energyZoneIndex >= 0) {
      return createEventCardLocation(
        createOwnedZoneRef(ZoneType.ENERGY_ZONE, seat, { index: energyZoneIndex })
      );
    }

    const liveZoneIndex = player.liveZone.cardIds.indexOf(cardId);
    if (liveZoneIndex >= 0) {
      return createEventCardLocation(
        createOwnedZoneRef(ZoneType.LIVE_ZONE, seat, { index: liveZoneIndex })
      );
    }

    const successZoneIndex = player.successZone.cardIds.indexOf(cardId);
    if (successZoneIndex >= 0) {
      return createEventCardLocation(
        createOwnedZoneRef(ZoneType.SUCCESS_ZONE, seat, { index: successZoneIndex })
      );
    }

    const waitingRoomIndex = player.waitingRoom.cardIds.indexOf(cardId);
    if (waitingRoomIndex >= 0) {
      return createEventCardLocation(
        createOwnedZoneRef(ZoneType.WAITING_ROOM, seat, { index: waitingRoomIndex })
      );
    }

    const exileZoneIndex = player.exileZone.cardIds.indexOf(cardId);
    if (exileZoneIndex >= 0) {
      return createEventCardLocation(
        createOwnedZoneRef(ZoneType.EXILE_ZONE, seat, { index: exileZoneIndex })
      );
    }

    for (const slot of Object.values(SlotPosition)) {
      if (player.memberSlots.slots[slot] === cardId) {
        return createEventCardLocation(createOwnedZoneRef(ZoneType.MEMBER_SLOT, seat, { slot }));
      }

      const overlayIndex = player.memberSlots.energyBelow[slot].indexOf(cardId);
      if (overlayIndex >= 0) {
        return createEventCardLocation({
          zone: ZoneType.MEMBER_SLOT,
          ownerSeat: seat,
          slot,
          overlayIndex,
        });
      }

      const stackedIndex = player.memberSlots.memberBelow?.[slot]?.indexOf(cardId) ?? -1;
      if (stackedIndex >= 0) {
        return createEventCardLocation(
          createOwnedZoneRef(ZoneType.MEMBER_SLOT, seat, {
            slot,
            overlayIndex: player.memberSlots.energyBelow[slot].length + stackedIndex,
          })
        );
      }
    }
  }

  const resolutionIndex = state.resolutionZone.cardIds.indexOf(cardId);
  if (resolutionIndex >= 0) {
    return createEventCardLocation(createResolutionZoneRef(resolutionIndex));
  }

  const inspectionIndex = state.inspectionZone.cardIds.indexOf(cardId);
  if (inspectionIndex >= 0) {
    const card = state.cardRegistry.get(cardId);
    const ownerSeat = card ? getSeatForPlayer(state, card.ownerId) : null;
    if (ownerSeat) {
      return createEventCardLocation(createInspectionZoneRef(ownerSeat, inspectionIndex));
    }
  }

  return null;
}

function shouldEmitSystemMoveEvent(
  previousLocation: EventCardLocation,
  nextLocation: EventCardLocation
): boolean {
  if (areZoneRefsSameLogicalLocation(previousLocation.ref, nextLocation.ref)) {
    return false;
  }

  return previousLocation.isPublicObservable || nextLocation.isPublicObservable;
}

function sanitizeSystemZoneRef(location: EventCardLocation): PublicZoneRef {
  if (location.isPublicObservable) {
    return location.ref;
  }

  return {
    zone: location.ref.zone,
    ownerSeat: location.ref.ownerSeat,
    index: location.ref.index === 0 ? 0 : undefined,
  };
}

function areZoneRefsSameLogicalLocation(left: PublicZoneRef, right: PublicZoneRef): boolean {
  if (left.zone !== right.zone || left.ownerSeat !== right.ownerSeat || left.slot !== right.slot) {
    return false;
  }

  if (left.zone === ZoneType.MEMBER_SLOT) {
    return (left.overlayIndex === undefined) === (right.overlayIndex === undefined);
  }

  return true;
}

function deriveWindowStatus(
  previousWindow: ReturnType<typeof buildViewWindowState>,
  nextWindow: ReturnType<typeof buildViewWindowState>
): WindowStatus {
  if (!previousWindow && nextWindow) {
    return 'OPENED';
  }

  if (previousWindow && !nextWindow) {
    return 'CLOSED';
  }

  if (!previousWindow && !nextWindow) {
    return 'CLOSED';
  }

  return 'UPDATED';
}

function buildDetailedPublicCardInfo(state: GameState, cardId: string): PublicCardInfo {
  const card = state.cardRegistry.get(cardId);
  if (!card) {
    console.warn(
      `[GameSession] 生成公开卡牌信息时找不到 registry 记录: matchId=${state.gameId} cardId=${cardId} publicObjectId=${createPublicObjectId(cardId)}`
    );
  }
  return {
    publicObjectId: createPublicObjectId(cardId),
    cardCode: card?.data.cardCode ?? 'UNKNOWN_CARD',
  };
}

function createInspectionZoneRef(
  ownerSeat: Seat,
  index?: number
): PublicZoneRef & { readonly zone: ZoneType.INSPECTION_ZONE } {
  return {
    zone: ZoneType.INSPECTION_ZONE,
    ownerSeat,
    index,
  };
}

function createResolutionZoneRef(
  index?: number
): PublicZoneRef & { readonly zone: ZoneType.RESOLUTION_ZONE } {
  return {
    zone: ZoneType.RESOLUTION_ZONE,
    index,
  };
}

function createOwnedZoneRef(
  zone: ZoneType,
  ownerSeat: Seat,
  options?: {
    index?: number;
    slot?: string;
    overlayIndex?: number;
    position?: 'TOP' | 'BOTTOM';
  }
): PublicZoneRef & { readonly zone: ZoneType } {
  if (options?.position === 'TOP') {
    return { zone, ownerSeat, index: 0, slot: options.slot, overlayIndex: options.overlayIndex };
  }

  if (options?.position === 'BOTTOM') {
    return { zone, ownerSeat, slot: options.slot, overlayIndex: options.overlayIndex };
  }

  return {
    zone,
    ownerSeat,
    index: options?.index,
    slot: options?.slot,
    overlayIndex: options?.overlayIndex,
  };
}

function isInspectionCommandType(commandType: GameCommandType): boolean {
  return (
    commandType === GameCommandType.REVEAL_INSPECTED_CARD ||
    commandType === GameCommandType.MOVE_INSPECTED_CARD_TO_TOP ||
    commandType === GameCommandType.MOVE_INSPECTED_CARD_TO_BOTTOM ||
    commandType === GameCommandType.MOVE_INSPECTED_CARD_TO_ZONE ||
    commandType === GameCommandType.MOVE_CARD_TO_INSPECTION ||
    commandType === GameCommandType.REORDER_INSPECTED_CARD ||
    commandType === GameCommandType.FINISH_INSPECTION_WITH_ARRANGEMENT ||
    commandType === GameCommandType.FINISH_INSPECTION
  );
}

function isActiveEffectBlockedInspectionCommandType(commandType: GameCommandType): boolean {
  return (
    commandType === GameCommandType.OPEN_INSPECTION ||
    commandType === GameCommandType.REVEAL_INSPECTED_CARD ||
    commandType === GameCommandType.MOVE_INSPECTED_CARD_TO_TOP ||
    commandType === GameCommandType.MOVE_INSPECTED_CARD_TO_BOTTOM ||
    commandType === GameCommandType.MOVE_INSPECTED_CARD_TO_ZONE ||
    commandType === GameCommandType.MOVE_CARD_TO_INSPECTION ||
    commandType === GameCommandType.REORDER_INSPECTED_CARD ||
    commandType === GameCommandType.FINISH_INSPECTION_WITH_ARRANGEMENT ||
    commandType === GameCommandType.FINISH_INSPECTION
  );
}

function isBlockedDuringInspection(commandType: GameCommandType): boolean {
  return (
    commandType === GameCommandType.END_PHASE ||
    commandType === GameCommandType.CONFIRM_STEP ||
    commandType === GameCommandType.CONFIRM_PERFORMANCE_OUTCOME ||
    commandType === GameCommandType.SUBMIT_JUDGMENT ||
    commandType === GameCommandType.SUBMIT_SCORE ||
    commandType === GameCommandType.SELECT_SUCCESS_LIVE
  );
}

function withInspectionContext(
  state: GameState,
  inspectionContext: InspectionContextState | null
): GameState {
  return {
    ...state,
    inspectionContext,
  };
}

function assertInspectionStateInvariant(state: GameState): void {
  if (!state.inspectionContext && state.inspectionZone.cardIds.length > 0) {
    throw new Error(
      'Inspection state invariant violated: inspection zone contains cards without context'
    );
  }
}

function getInspectionSourceZone(
  state: GameState,
  playerId: string
): ZoneType.MAIN_DECK | ZoneType.ENERGY_DECK | null {
  if (!state.inspectionContext || state.inspectionContext.ownerPlayerId !== playerId) {
    return null;
  }

  return state.inspectionContext.sourceZone;
}

function getOwnedResolutionCardIds(state: GameState, playerId: string): readonly string[] {
  return state.resolutionZone.cardIds.filter(
    (cardId) => state.cardRegistry.get(cardId)?.ownerId === playerId
  );
}

function getOwnedLiveIndex(state: GameState, playerId: string, cardId: string): number | null {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return null;
  }

  const index = player.liveZone.cardIds.indexOf(cardId);
  return index >= 0 ? index : null;
}

function getResolutionIndex(state: GameState, cardId: string): number | undefined {
  const index = state.resolutionZone.cardIds.indexOf(cardId);
  return index >= 0 ? index : undefined;
}

function revealResolutionCard(state: GameState, cardId: string): GameState {
  if (!state.resolutionZone.cardIds.includes(cardId)) {
    return state;
  }

  if (state.resolutionZone.revealedCardIds.includes(cardId)) {
    return state;
  }

  return {
    ...state,
    resolutionZone: {
      ...state.resolutionZone,
      revealedCardIds: [...state.resolutionZone.revealedCardIds, cardId],
    },
  };
}

function isCardInOwnedZone(
  state: GameState,
  playerId: string,
  zone: ZoneType,
  cardId: string,
  slot?: SlotPosition
): boolean {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return false;
  }

  switch (zone) {
    case ZoneType.HAND:
      return player.hand.cardIds.includes(cardId);
    case ZoneType.MAIN_DECK:
      return player.mainDeck.cardIds.includes(cardId);
    case ZoneType.ENERGY_DECK:
      return player.energyDeck.cardIds.includes(cardId);
    case ZoneType.ENERGY_ZONE:
      return player.energyZone.cardIds.includes(cardId);
    case ZoneType.LIVE_ZONE:
      return player.liveZone.cardIds.includes(cardId);
    case ZoneType.SUCCESS_ZONE:
      return player.successZone.cardIds.includes(cardId);
    case ZoneType.WAITING_ROOM:
      return player.waitingRoom.cardIds.includes(cardId);
    case ZoneType.EXILE_ZONE:
      return player.exileZone.cardIds.includes(cardId);
    case ZoneType.RESOLUTION_ZONE:
      return (
        state.resolutionZone.cardIds.includes(cardId) &&
        state.cardRegistry.get(cardId)?.ownerId === playerId
      );
    case ZoneType.MEMBER_SLOT: {
      if (slot) {
        return (
          player.memberSlots.slots[slot] === cardId ||
          player.memberSlots.energyBelow[slot].includes(cardId) ||
          (player.memberSlots.memberBelow?.[slot] ?? []).includes(cardId)
        );
      }

      return Object.values(SlotPosition).some(
        (currentSlot) =>
          player.memberSlots.slots[currentSlot] === cardId ||
          player.memberSlots.energyBelow[currentSlot].includes(cardId) ||
          (player.memberSlots.memberBelow?.[currentSlot] ?? []).includes(cardId)
      );
    }
    default:
      return false;
  }
}

function getMainMemberBelowIds(
  state: GameState,
  playerId: string,
  cardId: string,
  slot: SlotPosition
): readonly string[] {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player || player.memberSlots.slots[slot] !== cardId) {
    return [];
  }
  return player.memberSlots.memberBelow?.[slot] ?? [];
}

function getMainMemberSlotForCard(
  state: GameState,
  playerId: string,
  cardId: string
): SlotPosition | undefined {
  const player = state.players.find((candidate) => candidate.id === playerId);
  return player
    ? Object.values(SlotPosition).find((slot) => player.memberSlots.slots[slot] === cardId)
    : undefined;
}

function playerOwnsCardInWaitingRoom(state: GameState, playerId: string, cardId: string): boolean {
  return isCardInOwnedZone(state, playerId, ZoneType.WAITING_ROOM, cardId);
}

function validateCardMoveTarget(
  state: GameState,
  cardId: string,
  toZone: ZoneType,
  options?: {
    fromZone?: ZoneType;
  }
): string | null {
  const card = state.cardRegistry.get(cardId);
  if (!card) {
    return '卡牌不存在';
  }

  if (
    state.currentSubPhase === SubPhase.RESULT_ANIMATION &&
    options?.fromZone === ZoneType.LIVE_ZONE &&
    toZone !== ZoneType.LIVE_ZONE
  ) {
    return '胜者演出阶段不能移动 Live 区卡牌';
  }

  switch (card.data.cardType) {
    case CardType.ENERGY:
      if (toZone === ZoneType.HAND) {
        return '能量牌不能移动到手牌';
      }
      if (toZone === ZoneType.LIVE_ZONE) {
        return '能量牌不能移动到LIVE区';
      }
      if (toZone === ZoneType.SUCCESS_ZONE) {
        return '能量牌不能移动到成功LIVE卡区';
      }
      if (toZone === ZoneType.WAITING_ROOM) {
        return '能量牌不能移动到休息室（请移动到能量卡组）';
      }
      return null;
    case CardType.LIVE:
      if (
        toZone === ZoneType.SUCCESS_ZONE &&
        !canLiveCardEnterSuccessZone(state, card.ownerId, cardId)
      ) {
        return '该 Live 不能放置入成功LIVE卡区';
      }
      if (toZone === ZoneType.MEMBER_SLOT) {
        return 'LIVE卡不能放入成员区';
      }
      if (toZone === ZoneType.ENERGY_ZONE) {
        return 'LIVE卡不能放入能量区';
      }
      if (toZone === ZoneType.ENERGY_DECK) {
        return 'LIVE卡不能放入能量卡组';
      }
      return null;
    case CardType.MEMBER:
      if (
        options?.fromZone === ZoneType.HAND &&
        toZone === ZoneType.LIVE_ZONE &&
        state.currentPhase === GamePhase.MAIN_PHASE
      ) {
        return '主要阶段不能把成员卡从手牌移动到LIVE区';
      }
      if (toZone === ZoneType.ENERGY_ZONE) {
        return '成员卡不能放入能量区';
      }
      if (toZone === ZoneType.ENERGY_DECK) {
        return '成员卡不能放入能量卡组';
      }
      return null;
    default:
      return null;
  }
}

function isPublicFrontCardAtRef(state: GameState, cardId: string, ref?: PublicZoneRef): boolean {
  if (!ref) {
    return false;
  }

  const currentLocation = locateCardForSystemEvent(state, cardId);
  if (!currentLocation || !matchesZoneRef(currentLocation.ref, ref)) {
    return false;
  }

  return isZoneCardPublicFront({
    zone: currentLocation.ref.zone,
    liveFaceState:
      currentLocation.ref.zone === ZoneType.LIVE_ZONE
        ? getLiveCardFaceState(state, cardId)
        : undefined,
    isResolutionCardRevealed:
      currentLocation.ref.zone === ZoneType.RESOLUTION_ZONE &&
      state.resolutionZone.revealedCardIds.includes(cardId),
    isInspectionCardRevealed:
      currentLocation.ref.zone === ZoneType.INSPECTION_ZONE &&
      state.inspectionZone.revealedCardIds.includes(cardId),
  });
}

function matchesZoneRef(actual: PublicZoneRef, expected: PublicZoneRef): boolean {
  return (
    actual.zone === expected.zone &&
    (expected.ownerSeat === undefined || actual.ownerSeat === expected.ownerSeat) &&
    (expected.slot === undefined || actual.slot === expected.slot) &&
    (expected.index === undefined || actual.index === expected.index) &&
    (expected.overlayIndex === undefined || actual.overlayIndex === expected.overlayIndex)
  );
}

function getLiveCardFaceState(state: GameState, cardId: string): FaceState | undefined {
  for (const player of state.players) {
    if (!player.liveZone.cardIds.includes(cardId)) {
      continue;
    }

    return player.liveZone.cardStates.get(cardId)?.face;
  }

  return undefined;
}

function buildZoneRefForMove(
  state: GameState,
  playerId: string,
  cardId: string,
  zone: ZoneType,
  options?: {
    slot?: SlotPosition;
    position?: 'TOP' | 'BOTTOM';
  }
): PublicZoneRef {
  const ownerSeat = getSeatForPlayer(state, playerId) ?? 'FIRST';

  if (zone === ZoneType.RESOLUTION_ZONE) {
    return createResolutionZoneRef(getResolutionIndex(state, cardId));
  }

  if (zone === ZoneType.MEMBER_SLOT) {
    return findOwnedMemberZoneRef(state, playerId, cardId, ownerSeat, options?.slot);
  }

  if (
    zone === ZoneType.HAND ||
    zone === ZoneType.MAIN_DECK ||
    zone === ZoneType.ENERGY_DECK ||
    zone === ZoneType.ENERGY_ZONE ||
    zone === ZoneType.LIVE_ZONE ||
    zone === ZoneType.SUCCESS_ZONE ||
    zone === ZoneType.WAITING_ROOM ||
    zone === ZoneType.EXILE_ZONE
  ) {
    const zoneIndex = getOwnedZoneIndex(state, playerId, zone, cardId);
    return createOwnedZoneRef(zone, ownerSeat, {
      index: isZonePubliclyObservable(zone) ? zoneIndex : undefined,
      position: options?.position,
    });
  }

  return createOwnedZoneRef(zone, ownerSeat);
}

function findOwnedMemberZoneRef(
  state: GameState,
  playerId: string,
  cardId: string,
  ownerSeat: Seat,
  preferredSlot?: SlotPosition
): PublicZoneRef {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return createOwnedZoneRef(
      ZoneType.MEMBER_SLOT,
      ownerSeat,
      preferredSlot ? { slot: preferredSlot } : undefined
    );
  }

  const orderedSlots = preferredSlot
    ? [preferredSlot, ...Object.values(SlotPosition).filter((slot) => slot !== preferredSlot)]
    : Object.values(SlotPosition);

  for (const slot of orderedSlots) {
    if (player.memberSlots.slots[slot] === cardId) {
      return createOwnedZoneRef(ZoneType.MEMBER_SLOT, ownerSeat, { slot });
    }

    const overlayIndex = player.memberSlots.energyBelow[slot].indexOf(cardId);
    if (overlayIndex >= 0) {
      return createOwnedZoneRef(ZoneType.MEMBER_SLOT, ownerSeat, { slot, overlayIndex });
    }
  }

  return createOwnedZoneRef(
    ZoneType.MEMBER_SLOT,
    ownerSeat,
    preferredSlot ? { slot: preferredSlot } : undefined
  );
}

function getOwnedZoneIndex(
  state: GameState,
  playerId: string,
  zone: ZoneType,
  cardId: string
): number | undefined {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return undefined;
  }

  let index = -1;
  switch (zone) {
    case ZoneType.ENERGY_ZONE:
      index = player.energyZone.cardIds.indexOf(cardId);
      break;
    case ZoneType.LIVE_ZONE:
      index = player.liveZone.cardIds.indexOf(cardId);
      break;
    case ZoneType.SUCCESS_ZONE:
      index = player.successZone.cardIds.indexOf(cardId);
      break;
    case ZoneType.WAITING_ROOM:
      index = player.waitingRoom.cardIds.indexOf(cardId);
      break;
    case ZoneType.EXILE_ZONE:
      index = player.exileZone.cardIds.indexOf(cardId);
      break;
    default:
      return undefined;
  }

  return index >= 0 ? index : undefined;
}

function reorderOwnedResolutionCard(
  state: GameState,
  _playerId: string,
  cardId: string,
  toIndex: number
): GameState {
  return reorderInspectionZoneCard(state, cardId, toIndex);
}

function buildLegacyActionPrivateEvents(
  state: GameState,
  action: GameAction
): Partial<Record<Seat, readonly PrivateEventDraft[]>> | undefined {
  const actorSeat = getSeatForPlayer(state, action.playerId);
  if (!actorSeat) {
    return undefined;
  }

  if (action.type === GameActionType.MULLIGAN) {
    return {
      [actorSeat]: [
        {
          type: 'MULLIGAN_RESOLVED',
          payload: {
            returnedCardIds: [...action.cardIdsToMulligan],
            handCardIds: [...getPlayerHandCardIds(state, action.playerId)],
          },
        },
      ],
    };
  }

  return undefined;
}

function buildLegacyActionAuditRecords(
  state: GameState,
  action: GameAction
): readonly SealedAuditRecordDraft[] {
  const actorSeat = getSeatForPlayer(state, action.playerId) ?? undefined;
  if (action.type === GameActionType.MULLIGAN) {
    return [
      {
        type: 'MULLIGAN_RESOLVED',
        actorSeat,
        payload: {
          returnedCardIds: [...action.cardIdsToMulligan],
          handCardIds: [...getPlayerHandCardIds(state, action.playerId)],
        },
      },
    ];
  }

  return [
    {
      type: 'LEGACY_ACTION_APPLIED',
      actorSeat,
      payload: {
        actionType: action.type,
        playerId: action.playerId,
      },
    },
  ];
}

function getPlayerHandCardIds(state: GameState, playerId: string): readonly string[] {
  const player = state.players.find((candidate) => candidate.id === playerId);
  return player?.hand.cardIds ?? [];
}

function clearFailedPerformanceDraftForPlayer(state: GameState, playerId: string): GameState {
  const playerScores = new Map(state.liveResolution.playerScores);
  playerScores.set(playerId, 0);
  const playerRemainingHearts = new Map(state.liveResolution.playerRemainingHearts);
  playerRemainingHearts.set(playerId, []);
  const playerLiveJudgmentHearts = new Map(state.liveResolution.playerLiveJudgmentHearts);
  playerLiveJudgmentHearts.set(playerId, []);

  return {
    ...state,
    liveResolution: {
      ...state.liveResolution,
      playerScores,
      playerRemainingHearts,
      playerLiveJudgmentHearts,
    },
  };
}

function cloneGameState(state: GameState): GameState {
  return fromTransport<GameState>(toTransport(state));
}

function cloneTransportableValue<T>(value: T): T {
  return fromTransport<T>(toTransport(value));
}

function createComparableCommandPayload(value: unknown): unknown {
  const clonedValue = cloneTransportableValue(value);
  if (!clonedValue || typeof clonedValue !== 'object' || Array.isArray(clonedValue)) {
    return clonedValue;
  }

  const commandPayload = clonedValue as Record<string, unknown>;
  const {
    timestamp: _timestamp,
    idempotencyKey: _idempotencyKey,
    ...comparablePayload
  } = commandPayload;
  return comparablePayload;
}

function areTransportValuesEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(toTransport(left)) === JSON.stringify(toTransport(right));
}

function readPublicRevealGenerationSequence(generation: string | undefined): number {
  if (!generation) return 0;
  const separatorIndex = generation.lastIndexOf(':');
  if (separatorIndex < 0) return 0;
  const sequence = Number(generation.slice(separatorIndex + 1));
  return Number.isSafeInteger(sequence) && sequence >= 0 ? sequence : 0;
}

function readPublicRevealGenerationEpoch(generation: string | undefined): number {
  if (!generation) return 0;
  const parts = generation.split(':');
  if (parts.length < 2) return 0;
  const epoch = Number(parts[parts.length - 2]);
  return Number.isSafeInteger(epoch) && epoch >= 0 ? epoch : 0;
}

/**
 * 创建游戏会话
 */
export function createGameSession(options?: GameSessionOptions): GameSession {
  return new GameSession(options);
}
