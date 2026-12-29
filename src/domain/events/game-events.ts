/**
 * Loveca 游戏事件系统
 * 基于 detail_rules.md 第 9.7 章 - 自动能力触发
 */

import {
  FaceState,
  TriggerCondition,
  ZoneType,
  GamePhase,
  SlotPosition,
  OrientationState,
} from '../../shared/types/enums.js';
import type { CheerDeckEdge } from '../rules/cheer-direction.js';
import type { CardInstance } from '../entities/card.js';

// ============================================
// 事件基础定义
// ============================================

/**
 * 游戏事件基础接口
 */
export interface BaseGameEvent {
  /** 事件唯一 ID */
  readonly eventId: string;
  /** 事件类型（对应 TriggerCondition） */
  readonly eventType: TriggerCondition;
  /** 事件发生时间戳 */
  readonly timestamp: number;
  /** 触发玩家 ID（如果适用） */
  readonly triggerPlayerId?: string;
}

// ============================================
// 阶段相关事件
// ============================================

/**
 * 游戏开始事件
 */
export interface GameStartEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_GAME_START;
  /** 先攻玩家 ID */
  readonly firstPlayerId: string;
  /** 后攻玩家 ID */
  readonly secondPlayerId: string;
}

/**
 * 回合开始事件
 */
export interface TurnStartEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_TURN_START;
  /** 回合数 */
  readonly turnNumber: number;
  /** 当前回合玩家 ID */
  readonly currentPlayerId: string;
}

/**
 * 回合结束事件
 */
export interface TurnEndEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_TURN_END;
  /** 回合数 */
  readonly turnNumber: number;
  /** 当前回合玩家 ID */
  readonly currentPlayerId: string;
}

/**
 * 阶段开始事件
 */
export interface PhaseStartEvent extends BaseGameEvent {
  readonly eventType:
    | TriggerCondition.ON_ACTIVE_PHASE_START
    | TriggerCondition.ON_ENERGY_PHASE_START
    | TriggerCondition.ON_DRAW_PHASE_START
    | TriggerCondition.ON_MAIN_PHASE_START
    | TriggerCondition.ON_LIVE_PHASE_START
    | TriggerCondition.ON_LIVE_SET_PHASE_START
    | TriggerCondition.ON_PERFORMANCE_PHASE_START
    | TriggerCondition.ON_LIVE_RESULT_PHASE_START;
  /** 游戏阶段 */
  readonly phase: GamePhase;
  /** 当前回合玩家 ID */
  readonly currentPlayerId: string;
}

// ============================================
// 区域移动事件
// ============================================

/**
 * 卡牌移动事件（区域移动诱发基础）
 * 参考规则 9.7.4
 */
export interface CardMoveEvent extends BaseGameEvent {
  /** 移动的卡牌实例 ID */
  readonly cardInstanceId: string;
  /** 来源区域 */
  readonly fromZone: ZoneType;
  /** 目标区域 */
  readonly toZone: ZoneType;
  /** 来源槽位（如果从成员区域移动） */
  readonly fromSlot?: SlotPosition;
  /** 目标槽位（如果移动到成员区域） */
  readonly toSlot?: SlotPosition;
  /** 卡牌持有者 ID */
  readonly ownerId: string;
  /** 卡牌掌控者 ID */
  readonly controllerId: string;
  /** 可选的卡效移动来源；普通规则移动保持缺省。 */
  readonly cause?: CardEffectCause;
}

export interface RelayReplacementEventData {
  /** Present only when this outgoing member had cards below, before any relay cleanup. */
  readonly withCardsBelow?: { readonly groupKeys: readonly string[] };
  /** Public resting pose immediately before relay removal, for the entrance presentation. */
  readonly orientation?: OrientationState;
  readonly cardId: string;
  readonly slot: SlotPosition;
  readonly effectiveCost: number;
}

/**
 * 成员登场事件
 */
export interface EnterStageEvent extends CardMoveEvent {
  /** Present only for a card effect placement. The effect may be controlled by the other player. */
  readonly cardEffectControllerId?: string;
  readonly eventType: TriggerCondition.ON_ENTER_STAGE;
  readonly toZone: ZoneType.MEMBER_SLOT;
  /** 登场的槽位 */
  readonly toSlot: SlotPosition;
  /** 换手登场时被替换的成员 ID */
  readonly replacedMemberCardId?: string;
  /** 换手登场时被替换成员的有效费用 */
  readonly replacedMemberEffectiveCost?: number;
  /** 换手登场时被替换成员的完整列表。 */
  readonly relayReplacements?: readonly RelayReplacementEventData[];
}

/**
 * 成员离场事件
 */
export interface MemberLastKnownInformation {
  readonly abilitiesSuppressed?: boolean;
  readonly effectiveBlade: number;
  readonly effectiveCost: number;
}

export interface LeaveStageEvent extends CardMoveEvent {
  readonly eventType: TriggerCondition.ON_LEAVE_STAGE;
  readonly fromZone: ZoneType.MEMBER_SLOT;
  /** 离场的槽位 */
  readonly fromSlot: SlotPosition;
  /** 换手时替换登场的成员 ID */
  readonly replacingCardId?: string;
  /** Rule 9.11 values captured immediately before this stage rules object leaves. */
  readonly memberLastKnownInformation?: MemberLastKnownInformation;
}

/**
 * 卡牌进入手牌事件
 */
export interface EnterHandEvent extends CardMoveEvent {
  readonly eventType: TriggerCondition.ON_ENTER_HAND;
  readonly toZone: ZoneType.HAND;
  readonly cardInstanceIds?: readonly string[];
}

/**
 * 卡牌进入 LIVE 卡置场事件
 */
export interface EnterLiveZoneEvent extends CardMoveEvent {
  readonly eventType: TriggerCondition.ON_ENTER_LIVE_ZONE;
  readonly toZone: ZoneType.LIVE_ZONE;
  readonly face: FaceState;
}

/** 实际入区后的卡片数量包含本次进入的卡；后续移动不改变此触发事实。 */
export interface EnterSuccessZoneEvent extends CardMoveEvent {
  readonly eventType: TriggerCondition.ON_ENTER_SUCCESS_ZONE;
  readonly toZone: ZoneType.SUCCESS_ZONE;
  readonly successZoneCardCountAfter: number;
}

/**
 * 卡牌进入休息室事件
 */
export interface EnterWaitingRoomEvent extends CardMoveEvent {
  readonly eventType: TriggerCondition.ON_ENTER_WAITING_ROOM;
  readonly toZone: ZoneType.WAITING_ROOM;
  /** 同一次规则移动中进入休息室的卡牌。cardInstanceId 保留首张以兼容单卡读取。 */
  readonly cardInstanceIds?: readonly string[];
}

// ============================================
// Live 相关事件
// ============================================

/**
 * Live 开始事件
 */
export interface LiveStartEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_LIVE_START;
  /** 表演者（当前回合玩家） ID */
  readonly performerId: string;
  /** Live 卡实例 ID 列表 */
  readonly liveCardIds: readonly string[];
}

export interface PerformancePhaseEndEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_PERFORMANCE_PHASE_END;
  readonly performerId: string;
}

/**
 * Live 成功事件
 */
export interface LiveSuccessEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_LIVE_SUCCESS;
  /** Live 成功的玩家 ID */
  readonly playerId: string;
  /** 成功的 Live 卡实例 ID 列表 */
  readonly successfulLiveCardIds: readonly string[];
  /** 获得的分数 */
  readonly score: number;
}

/**
 * Live 失败事件
 */
export interface LiveFailEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_LIVE_FAIL;
  /** Live 失败的玩家 ID */
  readonly playerId: string;
  /** 失败的 Live 卡实例 ID 列表 */
  readonly failedLiveCardIds: readonly string[];
}

// ============================================
// 动作事件
// ============================================

/**
 * Cheer 事件
 */
export interface CheerEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_CHEER;
  /** 执行 Cheer 的玩家 ID */
  readonly playerId: string;
  /** Cheer 公开的卡牌实例 ID */
  readonly revealedCardIds: readonly string[];
  /** 总光棒数 */
  readonly totalBlade: number;
  /** 是否由流程自动公开 */
  readonly automated?: boolean;
  /** 是否为卡片效果追加的声援；追加声援不再二次触发 ON_CHEER */
  readonly additional?: boolean;
  /** 本次声援实际使用的卡组边缘；旧回放缺失时视为 TOP。 */
  readonly deckEdge?: CheerDeckEdge;
}

/**
 * 接力传递事件
 */
export interface RelayEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_RELAY;
  /** 执行接力的玩家 ID */
  readonly playerId: string;
  /** 被送入休息室的成员卡实例 ID */
  readonly replacedMemberCardId: string;
  /** 新登场的成员卡实例 ID */
  readonly newMemberCardId: string;
  /** 减免的费用值 */
  readonly costReduction: number;
}

/**
 * 抽卡事件
 */
export interface DrawEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_DRAW;
  /** 抽卡的玩家 ID */
  readonly playerId: string;
  /** 抽到的卡牌实例 ID 列表 */
  readonly drawnCardIds: readonly string[];
  /** 抽卡张数 */
  readonly count: number;
}

/**
 * 支付费用事件
 */
export interface PayCostEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_PAY_COST;
  /** 支付费用的玩家 ID */
  readonly playerId: string;
  /** 支付的门票数量 */
  readonly ticketsPaid: number;
  /** 变为等待状态的能量卡实例 ID 列表 */
  readonly energyCardIds: readonly string[];
}

export interface CardEffectCause {
  readonly kind: 'CARD_EFFECT';
  readonly playerId: string;
  readonly sourceCardId: string;
  readonly abilityId?: string;
  readonly pendingAbilityId?: string;
}

const REVEALED_CHEER_DESTINATION_ZONES = {
  HAND: ZoneType.HAND,
  MAIN_DECK_TOP: ZoneType.MAIN_DECK,
  MAIN_DECK_BOTTOM: ZoneType.MAIN_DECK,
  WAITING_ROOM: ZoneType.WAITING_ROOM,
  MEMBER_SLOT: ZoneType.MEMBER_SLOT,
} as const;

export type RevealedCheerCardDestination = keyof typeof REVEALED_CHEER_DESTINATION_ZONES;

/** One completed card-effect move of cards revealed by cheer. */
export interface RevealedCheerCardsMovedEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_REVEALED_CHEER_CARDS_MOVED;
  /** Owner of the moved cheer cards. */
  readonly playerId: string;
  readonly controllerId: string;
  readonly movedCardIds: readonly string[];
  readonly fromZone: ZoneType.RESOLUTION_ZONE;
  readonly toZone: (typeof REVEALED_CHEER_DESTINATION_ZONES)[RevealedCheerCardDestination];
  readonly destination: RevealedCheerCardDestination;
  readonly cause: CardEffectCause;
}

export interface EnergyPlacedByCardEffectEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_ENERGY_PLACED_BY_CARD_EFFECT;
  readonly targetPlayerId: string;
  readonly placedEnergyCardIds: readonly string[];
  readonly orientation: OrientationState;
  readonly cause: CardEffectCause;
}

export interface MemberPlacedBelowMemberEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_MEMBER_PLACED_BELOW_MEMBER;
  readonly playerId: string;
  readonly movedCardId: string;
  readonly hostCardId: string;
  readonly targetSlot: SlotPosition;
  readonly fromZone:
    ZoneType.HAND | ZoneType.WAITING_ROOM | ZoneType.MAIN_DECK | ZoneType.MEMBER_SLOT;
  readonly toZone: ZoneType.MEMBER_SLOT;
  readonly cause?: CardEffectCause;
}

export interface EnergyPlacedBelowMemberEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_ENERGY_PLACED_BELOW_MEMBER;
  readonly playerId: string;
  readonly energyCardIds: readonly string[];
  readonly targetMemberCardId: string;
  readonly targetSlot: SlotPosition;
  readonly fromZone: ZoneType.ENERGY_ZONE;
  readonly toZone: ZoneType.MEMBER_SLOT;
  readonly cause: CardEffectCause;
}

export interface EnergyMovedToDeckEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_ENERGY_MOVED_TO_DECK;
  readonly playerId: string;
  readonly movedEnergyCardIds: readonly string[];
  readonly fromZone: ZoneType.ENERGY_ZONE;
  readonly toZone: ZoneType.ENERGY_DECK;
  readonly cause: CardEffectCause | { readonly kind: 'RULE_ACTION'; readonly playerId: string };
  readonly turnCount: number;
}

export type MainDeckPlacementDestination =
  | { readonly kind: 'TOP' }
  | { readonly kind: 'BOTTOM' }
  | {
      readonly kind: 'POSITION';
      readonly positionFromTop: number;
      readonly insertIndex: number;
    }
  | { readonly kind: 'SHUFFLED_BOTTOM' };

export type WaitingRoomCardsMovedToMainDeckCause =
  | CardEffectCause
  | {
      readonly kind: 'RULE_ACTION';
      readonly playerId: string;
      readonly ruleAction: 'REFRESH';
    };

/**
 * 同一次处理把休息室卡牌放入主卡组的权威批量事件。
 *
 * movedCardIds 保留实际入库顺序；洗切放底时即为洗切后的顺序。
 */
export interface WaitingRoomCardsMovedToMainDeckEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK;
  /** 卡组与休息室所属玩家。 */
  readonly playerId: string;
  /** 发起本次卡效/规则动作的控制者；监听者归属仍以 playerId 为准。 */
  readonly controllerId: string;
  readonly movedCardIds: readonly string[];
  readonly fromZone: ZoneType.WAITING_ROOM;
  readonly toZone: ZoneType.MAIN_DECK;
  readonly destination: MainDeckPlacementDestination;
  readonly cause: WaitingRoomCardsMovedToMainDeckCause;
  /** Stage sources at the actual rule refresh, before callers can continue moving cards. */
  readonly refreshStageSources?: readonly {
    readonly sourceCardId: string;
    readonly sourceSlot: SlotPosition;
  }[];
}

// ============================================
// 状态触发事件
// ============================================

/**
 * 成员状态改变事件
 */
export interface MemberStateChangedEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_MEMBER_STATE_CHANGED;
  /** 状态改变的成员卡实例 ID */
  readonly cardInstanceId: string;
  /** 成员控制者 ID */
  readonly controllerId: string;
  /** 成员所在槽位 */
  readonly slot: SlotPosition;
  /** 旧方向状态 */
  readonly previousOrientation: OrientationState;
  /** 新方向状态 */
  readonly nextOrientation: OrientationState;
  /** 状态变化来源（玩家操作、规则处理、卡片效果等） */
  readonly cause?: MemberStateChangeCause;
}

export type MemberStateChangeCause =
  | {
      readonly kind: 'HEXTECH_EFFECT';
      readonly playerId: string;
      readonly sourceHextechInstanceId: string;
    }
  | {
      readonly kind: 'PLAYER_ACTION';
      readonly playerId: string;
    }
  | {
      readonly kind: 'RULE_ACTION';
      readonly playerId: string;
    }
  | {
      readonly kind: 'CARD_EFFECT';
      /** Controller of the card effect. */
      readonly playerId: string;
      /** Player who actually chose the affected member, when the effect used a player choice. */
      readonly selectionPlayerId?: string;
      readonly sourceCardId: string;
      readonly abilityId?: string;
      readonly pendingAbilityId?: string;
    };

/**
 * 成员区域移动事件（站位变换/交换）
 */
export interface MemberSlotMovedEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_MEMBER_SLOT_MOVED;
  /** 移动的成员卡实例 ID */
  readonly cardInstanceId: string;
  /** 成员控制者 ID */
  readonly controllerId: string;
  /** 来源成员区域 */
  readonly fromSlot: SlotPosition;
  /** 目标成员区域 */
  readonly toSlot: SlotPosition;
  /** 同一次站位变换中被交换的成员卡实例 ID */
  readonly swappedCardInstanceId?: string;
  /** 移动发生瞬间，该成员的横竖状态快照。 */
  readonly orientationAtMove?: OrientationState;
  /** 区域移动来源（玩家操作、规则处理、卡片效果等） */
  readonly cause?: MemberStateChangeCause;
}

/**
 * 手牌为空事件
 */
export interface HandEmptyEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_HAND_EMPTY;
  /** 手牌为空的玩家 ID */
  readonly playerId: string;
}

/**
 * 卡组为空事件
 */
export interface DeckEmptyEvent extends BaseGameEvent {
  readonly eventType: TriggerCondition.ON_DECK_EMPTY;
  /** 卡组为空的玩家 ID */
  readonly playerId: string;
}

// ============================================
// 事件联合类型
// ============================================

/**
 * 所有游戏事件的联合类型
 */
export type GameEvent =
  | GameStartEvent
  | TurnStartEvent
  | TurnEndEvent
  | PhaseStartEvent
  | CardMoveEvent
  | EnterStageEvent
  | LeaveStageEvent
  | EnterHandEvent
  | EnterLiveZoneEvent
  | EnterSuccessZoneEvent
  | EnterWaitingRoomEvent
  | LiveStartEvent
  | PerformancePhaseEndEvent
  | LiveSuccessEvent
  | LiveFailEvent
  | CheerEvent
  | RevealedCheerCardsMovedEvent
  | RelayEvent
  | DrawEvent
  | PayCostEvent
  | EnergyPlacedByCardEffectEvent
  | MemberPlacedBelowMemberEvent
  | EnergyPlacedBelowMemberEvent
  | EnergyMovedToDeckEvent
  | WaitingRoomCardsMovedToMainDeckEvent
  | MemberStateChangedEvent
  | MemberSlotMovedEvent
  | HandEmptyEvent
  | DeckEmptyEvent;

// ============================================
// 类型守卫
// ============================================

/**
 * 判断是否为区域移动事件
 */
export function isCardMoveEvent(event: GameEvent): event is CardMoveEvent {
  return (
    event.eventType === TriggerCondition.ON_ENTER_STAGE ||
    event.eventType === TriggerCondition.ON_LEAVE_STAGE ||
    event.eventType === TriggerCondition.ON_ENTER_HAND ||
    event.eventType === TriggerCondition.ON_ENTER_LIVE_ZONE ||
    event.eventType === TriggerCondition.ON_ENTER_SUCCESS_ZONE ||
    event.eventType === TriggerCondition.ON_ENTER_WAITING_ROOM
  );
}

/**
 * 判断是否为阶段开始事件
 */
export function isPhaseStartEvent(event: GameEvent): event is PhaseStartEvent {
  return (
    event.eventType === TriggerCondition.ON_ACTIVE_PHASE_START ||
    event.eventType === TriggerCondition.ON_ENERGY_PHASE_START ||
    event.eventType === TriggerCondition.ON_DRAW_PHASE_START ||
    event.eventType === TriggerCondition.ON_MAIN_PHASE_START ||
    event.eventType === TriggerCondition.ON_LIVE_PHASE_START ||
    event.eventType === TriggerCondition.ON_LIVE_SET_PHASE_START ||
    event.eventType === TriggerCondition.ON_PERFORMANCE_PHASE_START ||
    event.eventType === TriggerCondition.ON_LIVE_RESULT_PHASE_START
  );
}

/**
 * 判断是否为 Live 相关事件
 */
export function isLiveEvent(
  event: GameEvent
): event is LiveStartEvent | PerformancePhaseEndEvent | LiveSuccessEvent | LiveFailEvent {
  return (
    event.eventType === TriggerCondition.ON_LIVE_START ||
    event.eventType === TriggerCondition.ON_PERFORMANCE_PHASE_END ||
    event.eventType === TriggerCondition.ON_LIVE_SUCCESS ||
    event.eventType === TriggerCondition.ON_LIVE_FAIL
  );
}

/**
 * 判断是否为成员状态/成员区域事件
 */
export function isMemberStateEvent(
  event: GameEvent
): event is MemberStateChangedEvent | MemberSlotMovedEvent {
  return (
    event.eventType === TriggerCondition.ON_MEMBER_STATE_CHANGED ||
    event.eventType === TriggerCondition.ON_MEMBER_SLOT_MOVED
  );
}

// ============================================
// 事件工厂函数
// ============================================

let eventIdCounter = 0;

/**
 * 生成事件 ID
 */
function generateEventId(): string {
  return `event_${Date.now()}_${++eventIdCounter}`;
}

/**
 * 创建游戏开始事件
 */
export function createGameStartEvent(
  firstPlayerId: string,
  secondPlayerId: string
): GameStartEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_GAME_START,
    timestamp: Date.now(),
    firstPlayerId,
    secondPlayerId,
  };
}

/**
 * 创建回合开始事件
 */
export function createTurnStartEvent(turnNumber: number, currentPlayerId: string): TurnStartEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_TURN_START,
    timestamp: Date.now(),
    turnNumber,
    currentPlayerId,
    triggerPlayerId: currentPlayerId,
  };
}

/**
 * 创建回合结束事件
 */
export function createTurnEndEvent(turnNumber: number, currentPlayerId: string): TurnEndEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_TURN_END,
    timestamp: Date.now(),
    turnNumber,
    currentPlayerId,
    triggerPlayerId: currentPlayerId,
  };
}

/**
 * 创建阶段开始事件
 */
export function createPhaseStartEvent(phase: GamePhase, currentPlayerId: string): PhaseStartEvent {
  const eventTypeMap: Partial<Record<GamePhase, TriggerCondition>> = {
    [GamePhase.ACTIVE_PHASE]: TriggerCondition.ON_ACTIVE_PHASE_START,
    [GamePhase.ENERGY_PHASE]: TriggerCondition.ON_ENERGY_PHASE_START,
    [GamePhase.DRAW_PHASE]: TriggerCondition.ON_DRAW_PHASE_START,
    [GamePhase.MAIN_PHASE]: TriggerCondition.ON_MAIN_PHASE_START,
    [GamePhase.LIVE_SET_PHASE]: TriggerCondition.ON_LIVE_SET_PHASE_START,
    [GamePhase.PERFORMANCE_PHASE]: TriggerCondition.ON_PERFORMANCE_PHASE_START,
    [GamePhase.LIVE_RESULT_PHASE]: TriggerCondition.ON_LIVE_RESULT_PHASE_START,
  };

  const eventType = eventTypeMap[phase] || TriggerCondition.ON_ACTIVE_PHASE_START;

  return {
    eventId: generateEventId(),
    eventType: eventType as PhaseStartEvent['eventType'],
    timestamp: Date.now(),
    phase,
    currentPlayerId,
    triggerPlayerId: currentPlayerId,
  };
}

/**
 * 创建成员登场事件
 */
export function createEnterStageEvent(
  cardInstanceId: string,
  fromZone: ZoneType,
  toSlot: SlotPosition,
  ownerId: string,
  controllerId: string,
  relay?: {
    readonly replacedMemberCardId?: string | null;
    readonly replacedMemberEffectiveCost?: number | null;
    readonly relayReplacements?: readonly RelayReplacementEventData[];
  }
): EnterStageEvent {
  const relayReplacements = relay?.relayReplacements ?? [];
  const firstReplacement = relayReplacements[0];
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_ENTER_STAGE,
    timestamp: Date.now(),
    cardInstanceId,
    fromZone,
    toZone: ZoneType.MEMBER_SLOT,
    toSlot,
    ownerId,
    controllerId,
    triggerPlayerId: controllerId,
    replacedMemberCardId: relay?.replacedMemberCardId ?? firstReplacement?.cardId ?? undefined,
    replacedMemberEffectiveCost:
      relay?.replacedMemberEffectiveCost ?? firstReplacement?.effectiveCost ?? undefined,
    relayReplacements: relayReplacements.length > 0 ? relayReplacements : undefined,
  };
}

/** An effect placement is distinct from playing from hand (including relay) or moving slots. */
export function createCardEffectEnterStageEvent(
  cardInstanceId: string,
  fromZone: ZoneType,
  toSlot: SlotPosition,
  playerId: string,
  cardEffectControllerId: string = playerId
): EnterStageEvent {
  return {
    ...createEnterStageEvent(cardInstanceId, fromZone, toSlot, playerId, playerId),
    cardEffectControllerId,
  };
}

/**
 * 创建成员离场事件
 */
export function createLeaveStageEvent(
  cardInstanceId: string,
  fromSlot: SlotPosition,
  toZone: ZoneType,
  ownerId: string,
  controllerId: string,
  replacingCardId?: string,
  memberLastKnownInformation?: MemberLastKnownInformation
): LeaveStageEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_LEAVE_STAGE,
    timestamp: Date.now(),
    cardInstanceId,
    fromZone: ZoneType.MEMBER_SLOT,
    toZone,
    fromSlot,
    ownerId,
    controllerId,
    triggerPlayerId: controllerId,
    replacingCardId,
    memberLastKnownInformation,
  };
}

/**
 * 创建卡牌进入手牌事件。
 */
export function createEnterHandEvent(
  cardInstanceIds: readonly string[],
  fromZone: ZoneType,
  ownerId: string,
  controllerId: string
): EnterHandEvent {
  const firstCardId = cardInstanceIds[0];
  if (!firstCardId) {
    throw new Error('createEnterHandEvent requires at least one card instance id');
  }

  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_ENTER_HAND,
    timestamp: Date.now(),
    cardInstanceId: firstCardId,
    cardInstanceIds: [...cardInstanceIds],
    fromZone,
    toZone: ZoneType.HAND,
    ownerId,
    controllerId,
    triggerPlayerId: controllerId,
  };
}

/**
 * 创建卡牌进入 LIVE 卡置场事件。
 */
export function createEnterLiveZoneEvent(
  cardInstanceId: string,
  fromZone: ZoneType,
  ownerId: string,
  controllerId: string,
  face: FaceState
): EnterLiveZoneEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_ENTER_LIVE_ZONE,
    timestamp: Date.now(),
    cardInstanceId,
    fromZone,
    toZone: ZoneType.LIVE_ZONE,
    ownerId,
    controllerId,
    triggerPlayerId: controllerId,
    face,
  };
}

export function createEnterSuccessZoneEvent(
  cardInstanceId: string,
  fromZone: ZoneType,
  ownerId: string,
  controllerId: string,
  successZoneCardCountAfter: number,
  cause?: CardEffectCause
): EnterSuccessZoneEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_ENTER_SUCCESS_ZONE,
    timestamp: Date.now(),
    cardInstanceId,
    fromZone,
    toZone: ZoneType.SUCCESS_ZONE,
    ownerId,
    controllerId,
    triggerPlayerId: controllerId,
    successZoneCardCountAfter,
    ...(cause ? { cause } : {}),
  };
}

/**
 * 创建卡牌进入休息室事件。
 *
 * 多张手牌同批放入休息室时使用 cardInstanceIds 表示同一事件组，避免“1张以上”
 * 的自动能力按每张牌重复触发。
 */
export function createEnterWaitingRoomEvent(
  cardInstanceIds: readonly string[],
  fromZone: ZoneType,
  ownerId: string,
  controllerId: string,
  cause?: CardEffectCause
): EnterWaitingRoomEvent {
  const firstCardId = cardInstanceIds[0];
  if (!firstCardId) {
    throw new Error('createEnterWaitingRoomEvent requires at least one card instance id');
  }

  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_ENTER_WAITING_ROOM,
    timestamp: Date.now(),
    cardInstanceId: firstCardId,
    cardInstanceIds: [...cardInstanceIds],
    fromZone,
    toZone: ZoneType.WAITING_ROOM,
    ownerId,
    controllerId,
    triggerPlayerId: controllerId,
    ...(cause ? { cause } : {}),
  };
}

/**
 * 创建抽卡事件
 */
export function createDrawEvent(
  playerId: string,
  drawnCardIds: readonly string[],
  count: number
): DrawEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_DRAW,
    timestamp: Date.now(),
    playerId,
    drawnCardIds,
    count,
    triggerPlayerId: playerId,
  };
}

export function createEnergyPlacedByCardEffectEvent(
  targetPlayerId: string,
  placedEnergyCardIds: readonly string[],
  orientation: OrientationState,
  cause: CardEffectCause
): EnergyPlacedByCardEffectEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_ENERGY_PLACED_BY_CARD_EFFECT,
    timestamp: Date.now(),
    targetPlayerId,
    placedEnergyCardIds: [...placedEnergyCardIds],
    orientation,
    cause,
    triggerPlayerId: targetPlayerId,
  };
}

export function createMemberPlacedBelowMemberEvent(
  placement: Pick<
    MemberPlacedBelowMemberEvent,
    'playerId' | 'movedCardId' | 'hostCardId' | 'targetSlot' | 'fromZone' | 'cause'
  >
): MemberPlacedBelowMemberEvent {
  return {
    ...placement,
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_MEMBER_PLACED_BELOW_MEMBER,
    timestamp: Date.now(),
    toZone: ZoneType.MEMBER_SLOT,
    triggerPlayerId: placement.playerId,
  };
}

export function createEnergyPlacedBelowMemberEvent(
  playerId: string,
  energyCardIds: readonly string[],
  targetMemberCardId: string,
  targetSlot: SlotPosition,
  cause: CardEffectCause
): EnergyPlacedBelowMemberEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_ENERGY_PLACED_BELOW_MEMBER,
    timestamp: Date.now(),
    playerId,
    energyCardIds: [...energyCardIds],
    targetMemberCardId,
    targetSlot,
    fromZone: ZoneType.ENERGY_ZONE,
    toZone: ZoneType.MEMBER_SLOT,
    cause,
    triggerPlayerId: playerId,
  };
}

export function createEnergyMovedToDeckEvent(
  playerId: string,
  movedEnergyCardIds: readonly string[],
  cause: EnergyMovedToDeckEvent['cause'],
  turnCount: number
): EnergyMovedToDeckEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_ENERGY_MOVED_TO_DECK,
    timestamp: Date.now(),
    playerId,
    movedEnergyCardIds: [...movedEnergyCardIds],
    fromZone: ZoneType.ENERGY_ZONE,
    toZone: ZoneType.ENERGY_DECK,
    cause,
    turnCount,
    triggerPlayerId: playerId,
  };
}

export function createRevealedCheerCardsMovedEvent(
  playerId: string,
  movedCardIds: readonly string[],
  destination: RevealedCheerCardDestination,
  cause: CardEffectCause
): RevealedCheerCardsMovedEvent {
  if (movedCardIds.length === 0) {
    throw new Error('A revealed cheer movement event requires at least one moved card');
  }
  return Object.freeze({
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_REVEALED_CHEER_CARDS_MOVED,
    timestamp: Date.now(),
    playerId,
    controllerId: cause.playerId,
    movedCardIds: Object.freeze([...movedCardIds]),
    fromZone: ZoneType.RESOLUTION_ZONE,
    toZone: REVEALED_CHEER_DESTINATION_ZONES[destination],
    destination,
    cause: Object.freeze({ ...cause }),
    triggerPlayerId: playerId,
  });
}

export function createWaitingRoomCardsMovedToMainDeckEvent(
  playerId: string,
  controllerId: string,
  movedCardIds: readonly string[],
  destination: MainDeckPlacementDestination,
  cause: WaitingRoomCardsMovedToMainDeckCause,
  refreshStageSources?: WaitingRoomCardsMovedToMainDeckEvent['refreshStageSources']
): WaitingRoomCardsMovedToMainDeckEvent {
  if (movedCardIds.length === 0) {
    throw new Error(
      'createWaitingRoomCardsMovedToMainDeckEvent requires at least one card instance id'
    );
  }
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK,
    timestamp: Date.now(),
    playerId,
    controllerId,
    movedCardIds: [...movedCardIds],
    fromZone: ZoneType.WAITING_ROOM,
    toZone: ZoneType.MAIN_DECK,
    destination,
    cause,
    ...(refreshStageSources !== undefined
      ? { refreshStageSources: refreshStageSources.map((source) => ({ ...source })) }
      : {}),
    triggerPlayerId: playerId,
  };
}

/**
 * 创建 Live 开始事件
 */
export function createLiveStartEvent(
  performerId: string,
  liveCardIds: readonly string[]
): LiveStartEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_LIVE_START,
    timestamp: Date.now(),
    performerId,
    liveCardIds,
    triggerPlayerId: performerId,
  };
}

export function createPerformancePhaseEndEvent(performerId: string): PerformancePhaseEndEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_PERFORMANCE_PHASE_END,
    timestamp: Date.now(),
    performerId,
    triggerPlayerId: performerId,
  };
}

/**
 * 创建 Live 成功事件
 */
export function createLiveSuccessEvent(
  playerId: string,
  successfulLiveCardIds: readonly string[],
  score: number
): LiveSuccessEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_LIVE_SUCCESS,
    timestamp: Date.now(),
    playerId,
    successfulLiveCardIds,
    score,
    triggerPlayerId: playerId,
  };
}

/**
 * 创建 Live 失败事件
 */
export function createLiveFailEvent(
  playerId: string,
  failedLiveCardIds: readonly string[]
): LiveFailEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_LIVE_FAIL,
    timestamp: Date.now(),
    playerId,
    failedLiveCardIds,
    triggerPlayerId: playerId,
  };
}

/**
 * 创建 Cheer 事件
 */
export function createCheerEvent(
  playerId: string,
  revealedCardIds: readonly string[],
  totalBlade: number,
  options: {
    readonly automated?: boolean;
    readonly additional?: boolean;
    readonly deckEdge?: CheerDeckEdge;
  } = {}
): CheerEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_CHEER,
    timestamp: Date.now(),
    playerId,
    revealedCardIds,
    totalBlade,
    automated: options.automated === true,
    additional: options.additional === true,
    deckEdge: options.deckEdge ?? 'TOP',
    triggerPlayerId: playerId,
  };
}

/**
 * 创建接力传递事件
 */
export function createRelayEvent(
  playerId: string,
  replacedMemberCardId: string,
  newMemberCardId: string,
  costReduction: number
): RelayEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_RELAY,
    timestamp: Date.now(),
    playerId,
    replacedMemberCardId,
    newMemberCardId,
    costReduction,
    triggerPlayerId: playerId,
  };
}

/**
 * 创建成员状态改变事件
 */
export function createMemberStateChangedEvent(
  cardInstanceId: string,
  controllerId: string,
  slot: SlotPosition,
  previousOrientation: OrientationState,
  nextOrientation: OrientationState,
  cause?: MemberStateChangeCause
): MemberStateChangedEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_MEMBER_STATE_CHANGED,
    timestamp: Date.now(),
    cardInstanceId,
    controllerId,
    slot,
    previousOrientation,
    nextOrientation,
    cause,
    triggerPlayerId: controllerId,
  };
}

/**
 * 创建成员区域移动事件
 */
export function createMemberSlotMovedEvent(
  cardInstanceId: string,
  controllerId: string,
  fromSlot: SlotPosition,
  toSlot: SlotPosition,
  swappedCardInstanceId?: string,
  cause?: MemberStateChangeCause,
  orientationAtMove?: OrientationState
): MemberSlotMovedEvent {
  return {
    eventId: generateEventId(),
    eventType: TriggerCondition.ON_MEMBER_SLOT_MOVED,
    timestamp: Date.now(),
    cardInstanceId,
    controllerId,
    fromSlot,
    toSlot,
    swappedCardInstanceId,
    orientationAtMove,
    cause,
    triggerPlayerId: controllerId,
  };
}

// ============================================
// 事件总线
// ============================================

/**
 * 事件监听器类型
 */
export type EventListener = (event: GameEvent) => void;

/**
 * 非权威的运行时事件总线。
 *
 * 用于发布和订阅运行时游戏事件，保留给调试/工具型监听使用，不应作为规则触发、联机同步或回放的权威来源。
 * 规则内的自动能力触发应优先读取 GameState.eventLog 中的不可变事件流。
 */
export class EventBus {
  private listeners: Map<TriggerCondition, Set<EventListener>> = new Map();
  private globalListeners: Set<EventListener> = new Set();
  private eventHistory: GameEvent[] = [];
  private maxHistorySize: number;

  constructor(maxHistorySize: number = 1000) {
    this.maxHistorySize = maxHistorySize;
  }

  /**
   * 订阅特定类型的事件
   */
  subscribe(eventType: TriggerCondition, listener: EventListener): () => void {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType)!.add(listener);

    // 返回取消订阅函数
    return () => {
      this.listeners.get(eventType)?.delete(listener);
    };
  }

  /**
   * 订阅所有事件
   */
  subscribeAll(listener: EventListener): () => void {
    this.globalListeners.add(listener);

    return () => {
      this.globalListeners.delete(listener);
    };
  }

  /**
   * 发布事件
   */
  publish(event: GameEvent): void {
    // 记录到历史
    this.eventHistory.push(event);
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory.shift();
    }

    // 通知全局监听器
    for (const listener of this.globalListeners) {
      try {
        listener(event);
      } catch (error) {
        console.error('Event listener error:', error);
      }
    }

    // 通知特定类型的监听器
    const typeListeners = this.listeners.get(event.eventType);
    if (typeListeners) {
      for (const listener of typeListeners) {
        try {
          listener(event);
        } catch (error) {
          console.error('Event listener error:', error);
        }
      }
    }
  }

  /**
   * 获取事件历史
   */
  getHistory(): readonly GameEvent[] {
    return this.eventHistory;
  }

  /**
   * 清空事件历史
   */
  clearHistory(): void {
    this.eventHistory = [];
  }

  /**
   * 移除所有监听器
   */
  clear(): void {
    this.listeners.clear();
    this.globalListeners.clear();
  }
}

/**
 * 创建事件总线实例
 */
export function createEventBus(maxHistorySize?: number): EventBus {
  return new EventBus(maxHistorySize);
}
