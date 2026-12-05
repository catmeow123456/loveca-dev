import type { SolitaireBonusEdit } from '../shared/types/solitaire-member-bonus.js';
import { SlotPosition, SubPhase, ZoneType } from '../shared/types/enums.js';
import type { CardDefinedSpecialMemberPlayMode } from '../shared/rules/member-play-options.js';

export enum GameCommandType {
  SET_SOLITAIRE_MEMBER_BONUS = 'SET_SOLITAIRE_MEMBER_BONUS',
  REROLL_HEXTECH = 'REROLL_HEXTECH',
  SELECT_HEXTECH = 'SELECT_HEXTECH',
  ACTIVATE_HEXTECH = 'ACTIVATE_HEXTECH',
  RESOLVE_HEXTECH_SEARCH = 'RESOLVE_HEXTECH_SEARCH',
  ACK_CARD_ENTRANCE = 'ACK_CARD_ENTRANCE',
  MULLIGAN = 'MULLIGAN',
  SET_LIVE_CARD = 'SET_LIVE_CARD',
  UNSET_LIVE_CARD = 'UNSET_LIVE_CARD',
  TAP_MEMBER = 'TAP_MEMBER',
  TAP_ENERGY = 'TAP_ENERGY',
  END_PHASE = 'END_PHASE',
  OPEN_INSPECTION = 'OPEN_INSPECTION',
  REVEAL_CHEER_CARD = 'REVEAL_CHEER_CARD',
  REVEAL_INSPECTED_CARD = 'REVEAL_INSPECTED_CARD',
  MOVE_INSPECTED_CARD_TO_TOP = 'MOVE_INSPECTED_CARD_TO_TOP',
  MOVE_INSPECTED_CARD_TO_BOTTOM = 'MOVE_INSPECTED_CARD_TO_BOTTOM',
  MOVE_INSPECTED_CARD_TO_ZONE = 'MOVE_INSPECTED_CARD_TO_ZONE',
  MOVE_CARD_TO_INSPECTION = 'MOVE_CARD_TO_INSPECTION',
  REORDER_INSPECTED_CARD = 'REORDER_INSPECTED_CARD',
  FINISH_INSPECTION_WITH_ARRANGEMENT = 'FINISH_INSPECTION_WITH_ARRANGEMENT',
  MOVE_RESOLUTION_CARD_TO_ZONE = 'MOVE_RESOLUTION_CARD_TO_ZONE',
  MOVE_TABLE_CARD = 'MOVE_TABLE_CARD',
  MOVE_MEMBER_TO_SLOT = 'MOVE_MEMBER_TO_SLOT',
  ATTACH_ENERGY_TO_MEMBER = 'ATTACH_ENERGY_TO_MEMBER',
  PLAY_MEMBER_TO_SLOT = 'PLAY_MEMBER_TO_SLOT',
  BEGIN_SPECIAL_MEMBER_PLAY = 'BEGIN_SPECIAL_MEMBER_PLAY',
  CONFIRM_SPECIAL_MEMBER_PLAY = 'CONFIRM_SPECIAL_MEMBER_PLAY',
  CANCEL_SPECIAL_MEMBER_PLAY = 'CANCEL_SPECIAL_MEMBER_PLAY',
  ACTIVATE_ABILITY = 'ACTIVATE_ABILITY',
  MOVE_PUBLIC_CARD_TO_WAITING_ROOM = 'MOVE_PUBLIC_CARD_TO_WAITING_ROOM',
  MOVE_PUBLIC_CARD_TO_HAND = 'MOVE_PUBLIC_CARD_TO_HAND',
  MOVE_PUBLIC_CARD_TO_ENERGY_DECK = 'MOVE_PUBLIC_CARD_TO_ENERGY_DECK',
  MOVE_OWNED_CARD_TO_ZONE = 'MOVE_OWNED_CARD_TO_ZONE',
  FINISH_INSPECTION = 'FINISH_INSPECTION',
  CONFIRM_COST_PAYMENT = 'CONFIRM_COST_PAYMENT',
  CONFIRM_EFFECT_STEP = 'CONFIRM_EFFECT_STEP',
  CONFIRM_STEP = 'CONFIRM_STEP',
  CONFIRM_PERFORMANCE_OUTCOME = 'CONFIRM_PERFORMANCE_OUTCOME',
  SUBMIT_JUDGMENT = 'SUBMIT_JUDGMENT',
  SUBMIT_SCORE = 'SUBMIT_SCORE',
  SELECT_SUCCESS_LIVE = 'SELECT_SUCCESS_LIVE',
  DRAW_CARD_TO_HAND = 'DRAW_CARD_TO_HAND',
  DRAW_ENERGY_TO_ZONE = 'DRAW_ENERGY_TO_ZONE',
  RETURN_HAND_CARD_TO_TOP = 'RETURN_HAND_CARD_TO_TOP',
  /** 主动认输；仅权威会话可决定胜者。 */
  SURRENDER = 'SURRENDER',
}

export interface BaseGameCommand {
  readonly type: GameCommandType;
  readonly playerId: string;
  readonly timestamp: number;
  readonly idempotencyKey?: string;
}

export interface SetSolitaireMemberBonusCommand extends BaseGameCommand, SolitaireBonusEdit {
  readonly type: GameCommandType.SET_SOLITAIRE_MEMBER_BONUS;
}

export interface MulliganCommand extends BaseGameCommand {
  readonly type: GameCommandType.MULLIGAN;
  readonly cardIdsToMulligan: readonly string[];
}

export interface SetLiveCardCommand extends BaseGameCommand {
  readonly type: GameCommandType.SET_LIVE_CARD;
  readonly cardId: string;
  readonly faceDown: boolean;
}

export interface UnsetLiveCardCommand extends BaseGameCommand {
  readonly type: GameCommandType.UNSET_LIVE_CARD;
  readonly cardId: string;
}

export interface TapMemberCommand extends BaseGameCommand {
  readonly type: GameCommandType.TAP_MEMBER;
  readonly cardId: string;
  readonly slot: SlotPosition;
}

export interface TapEnergyCommand extends BaseGameCommand {
  readonly type: GameCommandType.TAP_ENERGY;
  readonly cardId: string;
}

export interface EndPhaseCommand extends BaseGameCommand {
  readonly type: GameCommandType.END_PHASE;
}

export interface OpenInspectionCommand extends BaseGameCommand {
  readonly type: GameCommandType.OPEN_INSPECTION;
  readonly sourceZone: ZoneType.MAIN_DECK | ZoneType.ENERGY_DECK;
  readonly count: number;
}

export interface RevealCheerCardCommand extends BaseGameCommand {
  readonly type: GameCommandType.REVEAL_CHEER_CARD;
}

export interface RevealInspectedCardCommand extends BaseGameCommand {
  readonly type: GameCommandType.REVEAL_INSPECTED_CARD;
  readonly cardId: string;
}

export interface MoveInspectedCardToTopCommand extends BaseGameCommand {
  readonly type: GameCommandType.MOVE_INSPECTED_CARD_TO_TOP;
  readonly cardId: string;
}

export interface MoveInspectedCardToBottomCommand extends BaseGameCommand {
  readonly type: GameCommandType.MOVE_INSPECTED_CARD_TO_BOTTOM;
  readonly cardId: string;
}

export interface MoveInspectedCardToZoneCommand extends BaseGameCommand {
  readonly type: GameCommandType.MOVE_INSPECTED_CARD_TO_ZONE;
  readonly cardId: string;
  readonly toZone: ZoneType.HAND | ZoneType.WAITING_ROOM | ZoneType.EXILE_ZONE;
}

export interface MoveCardToInspectionCommand extends BaseGameCommand {
  readonly type: GameCommandType.MOVE_CARD_TO_INSPECTION;
  readonly cardId: string;
  readonly fromZone: ZoneType.HAND | ZoneType.WAITING_ROOM;
}

export interface ReorderInspectedCardCommand extends BaseGameCommand {
  readonly type: GameCommandType.REORDER_INSPECTED_CARD;
  readonly cardId: string;
  readonly toIndex: number;
}

export interface FinishInspectionWithArrangementCommand extends BaseGameCommand {
  readonly type: GameCommandType.FINISH_INSPECTION_WITH_ARRANGEMENT;
  readonly cardIds: readonly string[];
  readonly toZone:
    | ZoneType.HAND
    | ZoneType.WAITING_ROOM
    | ZoneType.EXILE_ZONE
    | ZoneType.MAIN_DECK
    | ZoneType.ENERGY_DECK;
  readonly position?: 'TOP' | 'BOTTOM';
}

export interface MoveResolutionCardToZoneCommand extends BaseGameCommand {
  readonly type: GameCommandType.MOVE_RESOLUTION_CARD_TO_ZONE;
  readonly cardId: string;
  readonly toZone: ZoneType.HAND | ZoneType.WAITING_ROOM | ZoneType.MAIN_DECK | ZoneType.EXILE_ZONE;
  readonly position?: 'TOP' | 'BOTTOM';
}

export interface MoveTableCardCommand extends BaseGameCommand {
  readonly type: GameCommandType.MOVE_TABLE_CARD;
  readonly cardId: string;
  readonly fromZone: ZoneType;
  readonly toZone: ZoneType;
  readonly targetSlot?: SlotPosition;
  readonly sourceSlot?: SlotPosition;
  readonly position?: 'TOP' | 'BOTTOM';
}

export interface MoveMemberToSlotCommand extends BaseGameCommand {
  readonly type: GameCommandType.MOVE_MEMBER_TO_SLOT;
  readonly cardId: string;
  readonly sourceSlot: SlotPosition;
  readonly targetSlot: SlotPosition;
}

export interface AttachEnergyToMemberCommand extends BaseGameCommand {
  readonly type: GameCommandType.ATTACH_ENERGY_TO_MEMBER;
  readonly cardId: string;
  readonly fromZone: ZoneType.MEMBER_SLOT | ZoneType.ENERGY_ZONE | ZoneType.ENERGY_DECK;
  readonly targetSlot: SlotPosition;
  readonly sourceSlot?: SlotPosition;
}

export interface PlayMemberToSlotCommand extends BaseGameCommand {
  readonly type: GameCommandType.PLAY_MEMBER_TO_SLOT;
  readonly cardId: string;
  readonly targetSlot: SlotPosition;
  /** 自由拖拽兜底：跳过登场费用检查与支付。 */
  readonly freePlay?: boolean;
  /** NONE 为不换手；未传时自动选择费用最少的合法方式，同费用优先换手。 */
  readonly relayMode?: 'NONE' | 'SINGLE' | 'DOUBLE';
  /** 显式选择的被换手成员槽位。双换手时必须正好 2 个。 */
  readonly relayReplacementSlots?: readonly SlotPosition[];
}

export interface BeginSpecialMemberPlayCommand extends BaseGameCommand {
  readonly type: GameCommandType.BEGIN_SPECIAL_MEMBER_PLAY;
  readonly cardId: string;
  readonly targetSlot: SlotPosition;
  readonly mode: CardDefinedSpecialMemberPlayMode;
}

export interface ConfirmSpecialMemberPlayCommand extends BaseGameCommand {
  readonly type: GameCommandType.CONFIRM_SPECIAL_MEMBER_PLAY;
  readonly pendingId: string;
  readonly selectedCardIds: readonly string[];
}

export interface CancelSpecialMemberPlayCommand extends BaseGameCommand {
  readonly type: GameCommandType.CANCEL_SPECIAL_MEMBER_PLAY;
  readonly pendingId: string;
}

export interface ActivateAbilityCommand extends BaseGameCommand {
  readonly type: GameCommandType.ACTIVATE_ABILITY;
  readonly cardId: string;
  readonly abilityId: string;
  /** Concrete granted ability copy selected by the player, when applicable. */
  readonly abilityInstanceId?: string;
}

export interface MovePublicCardToWaitingRoomCommand extends BaseGameCommand {
  readonly type: GameCommandType.MOVE_PUBLIC_CARD_TO_WAITING_ROOM;
  readonly cardId: string;
  readonly fromZone: ZoneType.MEMBER_SLOT | ZoneType.LIVE_ZONE | ZoneType.SUCCESS_ZONE;
  readonly sourceSlot?: SlotPosition;
}

export interface MovePublicCardToHandCommand extends BaseGameCommand {
  readonly type: GameCommandType.MOVE_PUBLIC_CARD_TO_HAND;
  readonly cardId: string;
  readonly fromZone:
    ZoneType.MEMBER_SLOT | ZoneType.LIVE_ZONE | ZoneType.SUCCESS_ZONE | ZoneType.WAITING_ROOM;
  readonly sourceSlot?: SlotPosition;
}

export interface MovePublicCardToEnergyDeckCommand extends BaseGameCommand {
  readonly type: GameCommandType.MOVE_PUBLIC_CARD_TO_ENERGY_DECK;
  readonly cardId: string;
  readonly fromZone: ZoneType.ENERGY_ZONE;
}

export interface MoveOwnedCardToZoneCommand extends BaseGameCommand {
  readonly type: GameCommandType.MOVE_OWNED_CARD_TO_ZONE;
  readonly cardId: string;
  readonly fromZone: ZoneType.HAND | ZoneType.MAIN_DECK | ZoneType.ENERGY_DECK;
  readonly toZone:
    | ZoneType.HAND
    | ZoneType.MAIN_DECK
    | ZoneType.ENERGY_DECK
    | ZoneType.MEMBER_SLOT
    | ZoneType.ENERGY_ZONE
    | ZoneType.LIVE_ZONE
    | ZoneType.SUCCESS_ZONE
    | ZoneType.WAITING_ROOM
    | ZoneType.EXILE_ZONE;
  readonly targetSlot?: SlotPosition;
  readonly position?: 'TOP' | 'BOTTOM';
}

export interface FinishInspectionCommand extends BaseGameCommand {
  readonly type: GameCommandType.FINISH_INSPECTION;
}

export interface ConfirmCostPaymentCommand extends BaseGameCommand {
  readonly type: GameCommandType.CONFIRM_COST_PAYMENT;
  readonly paymentId: string;
  readonly energyCardIds: readonly string[];
}

export interface ConfirmEffectStepCommand extends BaseGameCommand {
  readonly type: GameCommandType.CONFIRM_EFFECT_STEP;
  readonly effectId: string;
  /** 公共选卡展示自动推进的预期 deadline；普通确认不携带。 */
  readonly publicCardSelectionAutoAdvanceAt?: number;
  /** 效果选项公开展示自动推进的预期 deadline；普通确认不携带。 */
  readonly publicEffectChoiceAutoAdvanceAt?: number;
  /** 通用公开卡牌展示自动推进的预期 deadline；普通确认不携带。 */
  readonly publicRevealAutoAdvanceAt?: number;
  /** 通用公开卡牌展示自动推进的预期唯一代数。 */
  readonly publicRevealGeneration?: string;
  readonly selectedCardId?: string | null;
  readonly selectedCardIds?: readonly string[];
  readonly selectedSlot?: SlotPosition | null;
  readonly resolveInOrder?: boolean;
  readonly selectedOptionId?: string | null;
  readonly selectedEffectOptionIds?: readonly string[];
  readonly selectedNumber?: number | null;
  readonly stageFormationMoveHistory?: readonly {
    readonly cardId: string;
    readonly toSlot: SlotPosition;
  }[];
  readonly stageFormationPlacements?: readonly {
    readonly cardId: string;
    readonly toSlot: SlotPosition;
  }[];
}

export interface ConfirmStepCommand extends BaseGameCommand {
  readonly type: GameCommandType.CONFIRM_STEP;
  readonly subPhase: SubPhase;
  readonly skipSuccessLiveSelection?: boolean;
}

export interface ConfirmPerformanceOutcomeCommand extends BaseGameCommand {
  readonly type: GameCommandType.CONFIRM_PERFORMANCE_OUTCOME;
  readonly success: boolean;
}

export interface SubmitJudgmentCommand extends BaseGameCommand {
  readonly type: GameCommandType.SUBMIT_JUDGMENT;
  readonly judgmentResults: ReadonlyMap<string, boolean>;
}

export interface SubmitScoreCommand extends BaseGameCommand {
  readonly type: GameCommandType.SUBMIT_SCORE;
  readonly adjustedScore?: number;
}

export interface SelectSuccessLiveCommand extends BaseGameCommand {
  readonly type: GameCommandType.SELECT_SUCCESS_LIVE;
  readonly cardId: string;
}

export interface DrawCardToHandCommand extends BaseGameCommand {
  readonly type: GameCommandType.DRAW_CARD_TO_HAND;
}

export interface DrawEnergyToZoneCommand extends BaseGameCommand {
  readonly type: GameCommandType.DRAW_ENERGY_TO_ZONE;
  readonly cardId: string;
}

export interface ReturnHandCardToTopCommand extends BaseGameCommand {
  readonly type: GameCommandType.RETURN_HAND_CARD_TO_TOP;
  readonly cardId: string;
}

export interface SurrenderCommand extends BaseGameCommand {
  readonly type: GameCommandType.SURRENDER;
}

export interface AckCardEntranceCommand extends BaseGameCommand {
  readonly type: GameCommandType.ACK_CARD_ENTRANCE;
  readonly entranceId: string;
}

export interface HextechAbilityCommand extends BaseGameCommand {
  readonly type: GameCommandType.ACTIVATE_HEXTECH | GameCommandType.RESOLVE_HEXTECH_SEARCH;
  readonly instanceId: string;
  readonly selectedCardIds: readonly string[];
}

export interface HextechCommand extends BaseGameCommand {
  readonly type: GameCommandType.REROLL_HEXTECH | GameCommandType.SELECT_HEXTECH;
  readonly selectionTurn: number;
  readonly slot: number;
  readonly expectedDefinitionId: string;
}

export type GameCommand =
  | SetSolitaireMemberBonusCommand
  | HextechAbilityCommand
  | HextechCommand
  | AckCardEntranceCommand
  | MulliganCommand
  | SetLiveCardCommand
  | UnsetLiveCardCommand
  | TapMemberCommand
  | TapEnergyCommand
  | EndPhaseCommand
  | OpenInspectionCommand
  | RevealCheerCardCommand
  | RevealInspectedCardCommand
  | MoveInspectedCardToTopCommand
  | MoveInspectedCardToBottomCommand
  | MoveInspectedCardToZoneCommand
  | MoveCardToInspectionCommand
  | ReorderInspectedCardCommand
  | FinishInspectionWithArrangementCommand
  | MoveResolutionCardToZoneCommand
  | MoveTableCardCommand
  | MoveMemberToSlotCommand
  | AttachEnergyToMemberCommand
  | PlayMemberToSlotCommand
  | BeginSpecialMemberPlayCommand
  | ConfirmSpecialMemberPlayCommand
  | CancelSpecialMemberPlayCommand
  | ActivateAbilityCommand
  | MovePublicCardToWaitingRoomCommand
  | MovePublicCardToHandCommand
  | MovePublicCardToEnergyDeckCommand
  | MoveOwnedCardToZoneCommand
  | FinishInspectionCommand
  | ConfirmCostPaymentCommand
  | ConfirmEffectStepCommand
  | ConfirmStepCommand
  | ConfirmPerformanceOutcomeCommand
  | SubmitJudgmentCommand
  | SubmitScoreCommand
  | SelectSuccessLiveCommand
  | DrawCardToHandCommand
  | DrawEnergyToZoneCommand
  | ReturnHandCardToTopCommand
  | SurrenderCommand;

export function createMulliganCommand(
  playerId: string,
  cardIdsToMulligan: readonly string[]
): MulliganCommand {
  return {
    type: GameCommandType.MULLIGAN,
    playerId,
    cardIdsToMulligan,
    timestamp: Date.now(),
  };
}

export function createSetLiveCardCommand(
  playerId: string,
  cardId: string,
  faceDown = true
): SetLiveCardCommand {
  return {
    type: GameCommandType.SET_LIVE_CARD,
    playerId,
    cardId,
    faceDown,
    timestamp: Date.now(),
  };
}

export function createUnsetLiveCardCommand(playerId: string, cardId: string): UnsetLiveCardCommand {
  return {
    type: GameCommandType.UNSET_LIVE_CARD,
    playerId,
    cardId,
    timestamp: Date.now(),
  };
}

export function createTapMemberCommand(
  playerId: string,
  cardId: string,
  slot: SlotPosition
): TapMemberCommand {
  return {
    type: GameCommandType.TAP_MEMBER,
    playerId,
    cardId,
    slot,
    timestamp: Date.now(),
  };
}

export function createTapEnergyCommand(playerId: string, cardId: string): TapEnergyCommand {
  return {
    type: GameCommandType.TAP_ENERGY,
    playerId,
    cardId,
    timestamp: Date.now(),
  };
}

export function createEndPhaseCommand(playerId: string): EndPhaseCommand {
  return {
    type: GameCommandType.END_PHASE,
    playerId,
    timestamp: Date.now(),
  };
}

export function createOpenInspectionCommand(
  playerId: string,
  sourceZone: OpenInspectionCommand['sourceZone'],
  count: number
): OpenInspectionCommand {
  return {
    type: GameCommandType.OPEN_INSPECTION,
    playerId,
    sourceZone,
    count,
    timestamp: Date.now(),
  };
}

export function createRevealCheerCardCommand(playerId: string): RevealCheerCardCommand {
  return {
    type: GameCommandType.REVEAL_CHEER_CARD,
    playerId,
    timestamp: Date.now(),
  };
}

export function createRevealInspectedCardCommand(
  playerId: string,
  cardId: string
): RevealInspectedCardCommand {
  return {
    type: GameCommandType.REVEAL_INSPECTED_CARD,
    playerId,
    cardId,
    timestamp: Date.now(),
  };
}

export function createMoveInspectedCardToTopCommand(
  playerId: string,
  cardId: string
): MoveInspectedCardToTopCommand {
  return {
    type: GameCommandType.MOVE_INSPECTED_CARD_TO_TOP,
    playerId,
    cardId,
    timestamp: Date.now(),
  };
}

export function createMoveInspectedCardToBottomCommand(
  playerId: string,
  cardId: string
): MoveInspectedCardToBottomCommand {
  return {
    type: GameCommandType.MOVE_INSPECTED_CARD_TO_BOTTOM,
    playerId,
    cardId,
    timestamp: Date.now(),
  };
}

export function createMoveInspectedCardToZoneCommand(
  playerId: string,
  cardId: string,
  toZone: MoveInspectedCardToZoneCommand['toZone']
): MoveInspectedCardToZoneCommand {
  return {
    type: GameCommandType.MOVE_INSPECTED_CARD_TO_ZONE,
    playerId,
    cardId,
    toZone,
    timestamp: Date.now(),
  };
}

export function createMoveCardToInspectionCommand(
  playerId: string,
  cardId: string,
  fromZone: MoveCardToInspectionCommand['fromZone']
): MoveCardToInspectionCommand {
  return {
    type: GameCommandType.MOVE_CARD_TO_INSPECTION,
    playerId,
    cardId,
    fromZone,
    timestamp: Date.now(),
  };
}

export function createReorderInspectedCardCommand(
  playerId: string,
  cardId: string,
  toIndex: number
): ReorderInspectedCardCommand {
  return {
    type: GameCommandType.REORDER_INSPECTED_CARD,
    playerId,
    cardId,
    toIndex,
    timestamp: Date.now(),
  };
}

export function createFinishInspectionWithArrangementCommand(
  playerId: string,
  cardIds: readonly string[],
  toZone: FinishInspectionWithArrangementCommand['toZone'],
  position?: 'TOP' | 'BOTTOM'
): FinishInspectionWithArrangementCommand {
  return {
    type: GameCommandType.FINISH_INSPECTION_WITH_ARRANGEMENT,
    playerId,
    cardIds,
    toZone,
    position,
    timestamp: Date.now(),
  };
}

export function createMoveResolutionCardToZoneCommand(
  playerId: string,
  cardId: string,
  toZone: MoveResolutionCardToZoneCommand['toZone'],
  position?: 'TOP' | 'BOTTOM'
): MoveResolutionCardToZoneCommand {
  return {
    type: GameCommandType.MOVE_RESOLUTION_CARD_TO_ZONE,
    playerId,
    cardId,
    toZone,
    position,
    timestamp: Date.now(),
  };
}

export function createMoveTableCardCommand(
  playerId: string,
  cardId: string,
  fromZone: ZoneType,
  toZone: ZoneType,
  options?: {
    targetSlot?: SlotPosition;
    sourceSlot?: SlotPosition;
    position?: 'TOP' | 'BOTTOM';
  }
): MoveTableCardCommand {
  return {
    type: GameCommandType.MOVE_TABLE_CARD,
    playerId,
    cardId,
    fromZone,
    toZone,
    targetSlot: options?.targetSlot,
    sourceSlot: options?.sourceSlot,
    position: options?.position,
    timestamp: Date.now(),
  };
}

export function createMoveMemberToSlotCommand(
  playerId: string,
  cardId: string,
  sourceSlot: SlotPosition,
  targetSlot: SlotPosition
): MoveMemberToSlotCommand {
  return {
    type: GameCommandType.MOVE_MEMBER_TO_SLOT,
    playerId,
    cardId,
    sourceSlot,
    targetSlot,
    timestamp: Date.now(),
  };
}

export function createAttachEnergyToMemberCommand(
  playerId: string,
  cardId: string,
  fromZone: AttachEnergyToMemberCommand['fromZone'],
  targetSlot: SlotPosition,
  sourceSlot?: SlotPosition
): AttachEnergyToMemberCommand {
  return {
    type: GameCommandType.ATTACH_ENERGY_TO_MEMBER,
    playerId,
    cardId,
    fromZone,
    targetSlot,
    sourceSlot,
    timestamp: Date.now(),
  };
}

export function createPlayMemberToSlotCommand(
  playerId: string,
  cardId: string,
  targetSlot: SlotPosition,
  options: {
    readonly freePlay?: boolean;
    readonly relayMode?: 'NONE' | 'SINGLE' | 'DOUBLE';
    readonly relayReplacementSlots?: readonly SlotPosition[];
  } = {}
): PlayMemberToSlotCommand {
  return {
    type: GameCommandType.PLAY_MEMBER_TO_SLOT,
    playerId,
    cardId,
    targetSlot,
    ...(options.freePlay ? { freePlay: true } : {}),
    ...(options.relayMode ? { relayMode: options.relayMode } : {}),
    ...(options.relayReplacementSlots
      ? { relayReplacementSlots: [...options.relayReplacementSlots] }
      : {}),
    timestamp: Date.now(),
  };
}

export function createBeginSpecialMemberPlayCommand(
  playerId: string,
  cardId: string,
  targetSlot: SlotPosition,
  mode: BeginSpecialMemberPlayCommand['mode'] = 'LL_BP7_001_SPECIAL_PLAY'
): BeginSpecialMemberPlayCommand {
  return {
    type: GameCommandType.BEGIN_SPECIAL_MEMBER_PLAY,
    playerId,
    cardId,
    targetSlot,
    mode,
    timestamp: Date.now(),
  };
}

export function createConfirmSpecialMemberPlayCommand(
  playerId: string,
  pendingId: string,
  selectedCardIds: readonly string[]
): ConfirmSpecialMemberPlayCommand {
  return {
    type: GameCommandType.CONFIRM_SPECIAL_MEMBER_PLAY,
    playerId,
    pendingId,
    selectedCardIds: [...selectedCardIds],
    timestamp: Date.now(),
  };
}

export function createCancelSpecialMemberPlayCommand(
  playerId: string,
  pendingId: string
): CancelSpecialMemberPlayCommand {
  return {
    type: GameCommandType.CANCEL_SPECIAL_MEMBER_PLAY,
    playerId,
    pendingId,
    timestamp: Date.now(),
  };
}

export function createActivateAbilityCommand(
  playerId: string,
  cardId: string,
  abilityId: string,
  abilityInstanceId?: string
): ActivateAbilityCommand {
  return {
    type: GameCommandType.ACTIVATE_ABILITY,
    playerId,
    cardId,
    abilityId,
    ...(abilityInstanceId ? { abilityInstanceId } : {}),
    timestamp: Date.now(),
  };
}

export function createMovePublicCardToWaitingRoomCommand(
  playerId: string,
  cardId: string,
  fromZone: MovePublicCardToWaitingRoomCommand['fromZone'],
  sourceSlot?: SlotPosition
): MovePublicCardToWaitingRoomCommand {
  return {
    type: GameCommandType.MOVE_PUBLIC_CARD_TO_WAITING_ROOM,
    playerId,
    cardId,
    fromZone,
    sourceSlot,
    timestamp: Date.now(),
  };
}

export function createMovePublicCardToHandCommand(
  playerId: string,
  cardId: string,
  fromZone: MovePublicCardToHandCommand['fromZone'],
  sourceSlot?: SlotPosition
): MovePublicCardToHandCommand {
  return {
    type: GameCommandType.MOVE_PUBLIC_CARD_TO_HAND,
    playerId,
    cardId,
    fromZone,
    sourceSlot,
    timestamp: Date.now(),
  };
}

export function createMovePublicCardToEnergyDeckCommand(
  playerId: string,
  cardId: string,
  fromZone: MovePublicCardToEnergyDeckCommand['fromZone']
): MovePublicCardToEnergyDeckCommand {
  return {
    type: GameCommandType.MOVE_PUBLIC_CARD_TO_ENERGY_DECK,
    playerId,
    cardId,
    fromZone,
    timestamp: Date.now(),
  };
}

export function createMoveOwnedCardToZoneCommand(
  playerId: string,
  cardId: string,
  fromZone: MoveOwnedCardToZoneCommand['fromZone'],
  toZone: MoveOwnedCardToZoneCommand['toZone'],
  options?: {
    targetSlot?: SlotPosition;
    position?: 'TOP' | 'BOTTOM';
  }
): MoveOwnedCardToZoneCommand {
  return {
    type: GameCommandType.MOVE_OWNED_CARD_TO_ZONE,
    playerId,
    cardId,
    fromZone,
    toZone,
    targetSlot: options?.targetSlot,
    position: options?.position,
    timestamp: Date.now(),
  };
}

export function createFinishInspectionCommand(playerId: string): FinishInspectionCommand {
  return {
    type: GameCommandType.FINISH_INSPECTION,
    playerId,
    timestamp: Date.now(),
  };
}

export function createConfirmCostPaymentCommand(
  playerId: string,
  paymentId: string,
  energyCardIds: readonly string[]
): ConfirmCostPaymentCommand {
  return {
    type: GameCommandType.CONFIRM_COST_PAYMENT,
    playerId,
    paymentId,
    energyCardIds,
    timestamp: Date.now(),
  };
}

export function createConfirmEffectStepCommand(
  playerId: string,
  effectId: string,
  selectedCardId?: string | null,
  selectedSlot?: SlotPosition | null,
  resolveInOrder?: boolean,
  selectedOptionId?: string | null,
  selectedCardIds?: readonly string[],
  selectedNumber?: number | null,
  stageFormationMoveHistory?: readonly {
    readonly cardId: string;
    readonly toSlot: SlotPosition;
  }[],
  stageFormationPlacements?: readonly {
    readonly cardId: string;
    readonly toSlot: SlotPosition;
  }[],
  selectedEffectOptionIds?: readonly string[]
): ConfirmEffectStepCommand {
  return {
    type: GameCommandType.CONFIRM_EFFECT_STEP,
    playerId,
    effectId,
    selectedCardId,
    selectedCardIds,
    selectedSlot,
    resolveInOrder,
    selectedOptionId,
    selectedNumber,
    stageFormationMoveHistory,
    stageFormationPlacements,
    selectedEffectOptionIds,
    timestamp: Date.now(),
  };
}

export function createConfirmEffectChoiceCommand(
  playerId: string,
  effectId: string,
  options: {
    readonly selectedEffectOptionIds: readonly string[];
    readonly selectedCardId?: string | null;
  }
): ConfirmEffectStepCommand {
  return {
    type: GameCommandType.CONFIRM_EFFECT_STEP,
    playerId,
    effectId,
    selectedCardId: options.selectedCardId,
    selectedEffectOptionIds: options.selectedEffectOptionIds,
    timestamp: Date.now(),
  };
}

export function createAutoAdvancePublicEffectChoiceCommand(
  playerId: string,
  effectId: string,
  expectedDeadline: number
): ConfirmEffectStepCommand {
  return {
    type: GameCommandType.CONFIRM_EFFECT_STEP,
    playerId,
    effectId,
    publicEffectChoiceAutoAdvanceAt: expectedDeadline,
    timestamp: Date.now(),
  };
}

export function createAutoAdvancePublicCardSelectionCommand(
  playerId: string,
  effectId: string,
  expectedDeadline: number
): ConfirmEffectStepCommand {
  return {
    type: GameCommandType.CONFIRM_EFFECT_STEP,
    playerId,
    effectId,
    publicCardSelectionAutoAdvanceAt: expectedDeadline,
    timestamp: Date.now(),
  };
}

export function createAutoAdvancePublicRevealCommand(
  playerId: string,
  effectId: string,
  expectedDeadline: number,
  expectedGeneration: string
): ConfirmEffectStepCommand {
  return {
    type: GameCommandType.CONFIRM_EFFECT_STEP,
    playerId,
    effectId,
    publicRevealAutoAdvanceAt: expectedDeadline,
    publicRevealGeneration: expectedGeneration,
    timestamp: Date.now(),
  };
}

export function createConfirmStepCommand(
  playerId: string,
  subPhase: SubPhase,
  options?: { readonly skipSuccessLiveSelection?: boolean }
): ConfirmStepCommand {
  return {
    type: GameCommandType.CONFIRM_STEP,
    playerId,
    subPhase,
    skipSuccessLiveSelection: options?.skipSuccessLiveSelection,
    timestamp: Date.now(),
  };
}

export function createConfirmPerformanceOutcomeCommand(
  playerId: string,
  success: boolean
): ConfirmPerformanceOutcomeCommand {
  return {
    type: GameCommandType.CONFIRM_PERFORMANCE_OUTCOME,
    playerId,
    success,
    timestamp: Date.now(),
  };
}

export function createSubmitJudgmentCommand(
  playerId: string,
  judgmentResults: ReadonlyMap<string, boolean>
): SubmitJudgmentCommand {
  return {
    type: GameCommandType.SUBMIT_JUDGMENT,
    playerId,
    judgmentResults,
    timestamp: Date.now(),
  };
}

export function createSubmitScoreCommand(
  playerId: string,
  adjustedScore?: number
): SubmitScoreCommand {
  return {
    type: GameCommandType.SUBMIT_SCORE,
    playerId,
    adjustedScore,
    timestamp: Date.now(),
  };
}

export function createSelectSuccessLiveCommand(
  playerId: string,
  cardId: string
): SelectSuccessLiveCommand {
  return {
    type: GameCommandType.SELECT_SUCCESS_LIVE,
    playerId,
    cardId,
    timestamp: Date.now(),
  };
}

export function createDrawCardToHandCommand(playerId: string): DrawCardToHandCommand {
  return {
    type: GameCommandType.DRAW_CARD_TO_HAND,
    playerId,
    timestamp: Date.now(),
  };
}

export function createDrawEnergyToZoneCommand(
  playerId: string,
  cardId: string
): DrawEnergyToZoneCommand {
  return {
    type: GameCommandType.DRAW_ENERGY_TO_ZONE,
    playerId,
    cardId,
    timestamp: Date.now(),
  };
}

export function createReturnHandCardToTopCommand(
  playerId: string,
  cardId: string
): ReturnHandCardToTopCommand {
  return {
    type: GameCommandType.RETURN_HAND_CARD_TO_TOP,
    playerId,
    cardId,
    timestamp: Date.now(),
  };
}

export function createSurrenderCommand(playerId: string): SurrenderCommand {
  return {
    type: GameCommandType.SURRENDER,
    playerId,
    timestamp: Date.now(),
  };
}
