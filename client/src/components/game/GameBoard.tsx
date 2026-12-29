import { isSetsushizuEffect } from '@/lib/setsushizuCannon';
import { SolitaireBonusAssistant } from './SolitaireBonusAssistant';
import { HextechAbilityPanel } from './HextechAbilityPanel';
import { KotoriRelayHeart } from './kotori-ayumu-effects/KotoriRelayHeart';
import { IzumiProtection } from './izumi-protection/IzumiProtection';
import { PresentationImage } from '@/components/excel/PresentationRoot';
import { useSelectionDraft } from '@/hooks/useSelectionDraft';
import { createPortal } from 'react-dom';
import { useTextPresentation } from '@/lib/appPresentation';
import { useResultWindowCompletion, useWindowVisualEligibility } from './BattleRuntime';
import { ExcelBattleBoard } from '@/components/excel/ExcelBattleBoard';
import { ExcelCandidateTable } from '@/components/excel/ExcelCandidateTable';
import { ExcelPublicCardTable } from '@/components/excel/ExcelPublicCardTable';
import { selectExcelCard } from '@/lib/excelCardView';
/**
 * 游戏主界面布局
 */

import {
  memo,
  lazy,
  Suspense,
  useState,
  useMemo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  DndContext,
  DragOverlay,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragStartEvent,
  type DragOverEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import type { BattleStageSetting } from './cloud-stage/useStagePreferences';
import { StageLayer } from './cloud-stage/StageLayer';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { fieldChoicePanelKey, publicFieldReveal } from '@/lib/bp67Sec';
import { EffectFeedbackLayer } from './EffectFeedbackLayer';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore, type VisibleCardPresentation } from '@/store/gameStore';
import { PlayerArea, type SelectedHandCardAction } from './PlayerArea';
import { BattlePointerSensor } from './interaction/BattlePointerSensor';
import { notifyBattleAnimationDragRelease } from '@/lib/battleAnimationEvents';
import { GameLog, GameLogContent } from './GameLog';
import {
  PublicBattleLogButton,
  PublicBattleLogContent,
  PublicBattleLogPanel,
} from './PublicBattleLog';
import { PhaseIndicator } from './PhaseIndicator';
import { HextechSummary } from './HextechSummary';
import { HextechSelectionPanel } from './HextechSelectionPanel';
import { PhaseBanner } from './PhaseBanner';
import { LiveResultAnimation, type LiveScoreInfo } from './LiveResultAnimation';
import { DebugControl } from './DebugControl';
import { BattleSettingsMenu, BattleToolbarMenu } from './BattleToolbarMenu';
import { MemberOverwriteDialog } from './MemberOverwriteDialog';
import { MemberPlayOptionDialog } from './MemberPlayOptionDialog';
import { BattleCardCandidateGrid } from './BattleCardCandidateGrid';
import { SerasInspectionCards, SerasTheatreDecor } from './seras-inspection/SerasInspection';
import { SerasLockSeal } from './seras-inspection/SerasLockSeal';
import { getSerasInspectionPhase, getSerasRevealElapsed } from '@/lib/serasInspection';
import { BattleEffectOptionList } from './BattleEffectOptionList';
import { readAskMemberOverwrite, saveAskMemberOverwrite } from '@/lib/memberOverwriteChoice';
import { useMemberOverwriteChoice } from '@/hooks/useMemberOverwriteChoice';
import { CardDetailOverlay } from './CardDetailOverlay';
import { CardDetailPressTarget } from './CardDetailPressTarget';
import { isRinYoshikoChoice } from '@/lib/bp8Sec';
import { useBp8FieldEffects } from './bp8-sec/useBp8FieldEffects';
import { EffectLoadingProvider } from './EffectLoadingProvider';
import { JudgmentPanel } from './JudgmentPanel';
import { ScoreConfirmModal } from './ScoreConfirmModal';
import { BattleAnimationLayer } from './BattleAnimationLayer';
import { isAiRecoveryEffect } from '@/lib/aiEffects';
import { AiEffectsLayer } from './ai-effects/AiEffectsLayer';
import { NicoEffectsLayer } from './nico-effects/NicoEffectsLayer';
import { getCareWindowGate } from '@/lib/careMovementPresentation';
import { AiRecoveryTrim } from './ai-effects/AiRecoveryTrim';
import { AbilityActivationProvider } from './AbilityActivationMotion';
import { BattleActionFeedbackLayer } from './BattleActionFeedbackLayer';
import { BoardBackground } from './BoardBackground';
import { RankedStallNotice } from './RankedStallNotice';
import { EffectChoiceActions, EffectChoicePanel } from './EffectChoicePanel';
import { Card } from '@/components/card/Card';
import { CardEffectText } from '@/components/card/CardEffectText';
import { MulliganPanel } from './MulliganPanel';
import { canPresentCardEntrance, tracksOpponentCards } from '@/lib/cardEntrancePolicy';
import {
  BattleEffectsContext,
  readBattleEffectsEnabled,
  saveBattleEffectsEnabled,
} from '@/lib/battleEffects';
import { getCardLocalizedInfo } from '@/lib/cardLocalization';
import { parseZoneId } from '@/lib/zoneUtils';
import { getDragActionDescriptor, type SpecialDragTarget } from '@/lib/battleDragAction';
import { ENTER_EFFECT_SURFACE_SUSPEND_MS } from '@/lib/battleAnimationSequencing';
import { formatActiveEffectCardLabelWithLocation } from '@/lib/activeEffectCardLocation';
import {
  hasBattleViewportSignatureChanged,
  isBattleViewportInteractionInvalidated,
  readBattleViewportSignature,
  subscribeToBattleViewportChanges,
  type BattleViewportSignature,
} from '@/lib/battleViewport';
import {
  buildBattleActionIntents,
  canUseLegacyManualDropFallback,
  findEnabledBattleActionTargetByTargetId,
  findEnabledBattleActionTargetForZoneDrop,
  type BattleActionIntent,
} from '@/lib/battleActionIntent';
import { executeBattleActionPayload as executeBattleActionPayloadWithHandlers } from '@/lib/battleActionExecutor';
import { findBattleObjectLocation } from '@/lib/battleAnimationEvents';
import { useKeyedState } from '@/hooks/useKeyedState';
import {
  buildPublicCardSelectionDisplayEntries,
  isPublicCardSelectionAutoAdvanceView,
  PUBLIC_CARD_SELECTION_FALLBACK_DELAY_MS,
  schedulePublicCardSelectionAutoAdvance,
} from '@/lib/publicCardSelectionAutoAdvance';
import {
  buildPublicRevealDisplayEntries,
  buildPublicRevealDisplayKey,
  getPublicRevealAutoAdvanceDelayMs,
  getPublicRevealEntranceTiming,
  getPublicRevealFallbackDelayMs,
  isPublicRevealAutoAdvanceView,
  schedulePublicRevealAutoAdvance,
} from '@/lib/publicRevealAutoAdvance';
import {
  canConfirmEffectChoiceSelection,
  isPublicEffectChoiceAutoAdvanceView,
  normalizeEffectChoiceSelection,
  PUBLIC_EFFECT_CHOICE_FALLBACK_DELAY_MS,
  schedulePublicEffectChoiceAutoAdvance,
  shouldMountEffectChoicePanel,
  toggleEffectChoiceSelection,
} from '@/lib/effectChoiceUi';
import { cn } from '@/lib/utils';
import { BATTLE_UI_ANCHORS } from '@/lib/battleUiAnchors';
import { getMemberPlayOptions, type MemberPlayOptionView } from '@/lib/memberPlayOptions';
import { isJudgmentPanelAvailable } from '@/lib/judgmentPanelAvailability';
import { buildInspectionZoneInteractionKey } from '@/lib/inspectionZoneUi';
import { getActiveEffectVisibilityLabel } from '@/lib/activeEffectVisibilityUi';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { usePlayerTableWallpaper } from '@/hooks/usePlayerTableWallpaper';
import { isOwnDeskFreeDragWindow } from '@game/application/command-availability';
import { GameCommandType } from '@game/application/game-commands';
import {
  ArrowRightLeft,
  ChevronRight,
  Check,
  DoorOpen,
  EyeOff,
  Maximize2,
  PanelLeftOpen,
  Repeat2,
  RotateCcw,
  ScrollText,
  Swords,
  Undo2,
  UserRound,
  X,
  Zap,
} from 'lucide-react';
import {
  SlotPosition,
  GamePhase,
  SubPhase,
  ZoneType,
  CardType,
  OrientationState,
} from '@game/shared/types/enums';
import { getPhaseConfig, getSubPhaseConfig } from '@game/shared/phase-config';
import type { AnyCardData } from '@game/domain/entities/card';
import type { PlayerViewState, Seat } from '@game/online';

const INSPECTION_TARGET_PREFIX = 'inspection-target-';
const NO_SELECTED_HAND_CARD_ACTIONS = [] as const satisfies readonly SelectedHandCardAction[];
const INSPECTION_TARGET_IDS = [
  `${INSPECTION_TARGET_PREFIX}hand`,
  `${INSPECTION_TARGET_PREFIX}waiting-room`,
  `${INSPECTION_TARGET_PREFIX}main-deck-top`,
  `${INSPECTION_TARGET_PREFIX}main-deck-bottom`,
] as const;
const INSPECTION_TARGET_ID_SET = new Set<string>(INSPECTION_TARGET_IDS);
const RESOLUTION_TARGET_PREFIX = 'resolution-target-';
// Mirrors src/application/card-effect-runner.ts order-selection ability id for UI-only labeling.
const ABILITY_ORDER_SELECTION_ID = 'system:select-pending-card-effect';
const MEMBER_SLOT_ORDER = [SlotPosition.LEFT, SlotPosition.CENTER, SlotPosition.RIGHT] as const;
const MEMBER_SLOT_LABELS: Record<SlotPosition, string> = {
  [SlotPosition.LEFT]: '左侧',
  [SlotPosition.CENTER]: '中心',
  [SlotPosition.RIGHT]: '右侧',
};

function formatCardCompactLabel(cardData: AnyCardData): string {
  const localizedName = getCardLocalizedInfo(cardData);
  if (cardData.cardType === CardType.MEMBER && 'cost' in cardData) {
    return `${cardData.cost} ${localizedName.title}`;
  }
  if (cardData.cardType === CardType.LIVE && 'score' in cardData) {
    return `${cardData.score}分 ${localizedName.title}`;
  }
  return localizedName.title;
}

type MobileBattlePanel = 'opponent' | 'log' | 'publicLog';

const CardEntranceLayer = lazy(() =>
  import('./card-entrance/CardEntranceLayer').then((m) => ({ default: m.CardEntranceLayer }))
);

export interface MobileBattlefieldFocusRequest {
  readonly key: string;
  readonly target: 'SELF' | 'OPPONENT';
}

function getMobilePlayerStatusStateClass(isViewed: boolean, isActive: boolean): string {
  if (isActive) {
    return 'border-[color:color-mix(in_srgb,var(--accent-primary)_58%,var(--border-subtle))] bg-[color:color-mix(in_srgb,var(--accent-primary)_20%,transparent)] text-[var(--text-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_16%,transparent)]';
  }

  return isViewed
    ? 'border-[var(--border-default)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_34%,transparent)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
    : 'border-transparent bg-[color:color-mix(in_srgb,var(--bg-overlay)_16%,transparent)] text-[var(--text-secondary)]';
}

interface DragBattleActionIntentCache {
  readonly key: string;
  readonly cardId: string;
  readonly fromZone: ZoneType;
  readonly intents: readonly BattleActionIntent[];
}

type StageFormationDraftSlot = {
  readonly slot: SlotPosition;
  readonly cardId: string | null;
  readonly objectId: string | null;
  readonly originalSlot: SlotPosition;
  readonly energyBelowCount: number;
  readonly memberBelowCount: number;
};

interface MemberPlayOptionSelection {
  readonly cardId: string;
  readonly optionId: MemberPlayOptionView['id'];
  readonly selectedSlots: readonly SlotPosition[];
}

type StageFormationMoveHistoryEntry = {
  readonly cardId: string;
  readonly toSlot: SlotPosition;
};

const EMPTY_STAGE_FORMATION_HISTORY: StageFormationMoveHistoryEntry[] = [];

function buildActiveEffectInteractionKey(
  activeEffect: PlayerViewState['activeEffect']
): string | null {
  if (!activeEffect) {
    return null;
  }

  return JSON.stringify({
    id: activeEffect.id,
    stepId: activeEffect.stepId,
    selectableObjectMode: activeEffect.selectableObjectMode ?? null,
    selectableObjectIds: activeEffect.selectableObjectIds ?? [],
    selectableSlots: activeEffect.selectableSlots ?? [],
    selectableOptions: activeEffect.selectableOptions?.map((option) => option.id) ?? [],
    effectChoice: activeEffect.effectChoice
      ? {
          mode: activeEffect.effectChoice.mode,
          minSelections: activeEffect.effectChoice.minSelections,
          maxSelections: activeEffect.effectChoice.maxSelections,
          options: activeEffect.effectChoice.options.map((option) => ({
            id: option.id,
            selectable: option.selectable !== false,
          })),
        }
      : null,
    numericInput: activeEffect.numericInput ?? null,
    stageFormation: activeEffect.stageFormation ?? null,
    publicRevealGeneration: isPublicRevealAutoAdvanceView(activeEffect)
      ? activeEffect.publicRevealGeneration
      : null,
  });
}

function buildInitialStageFormationDraft(
  activeEffect: PlayerViewState['activeEffect']
): StageFormationDraftSlot[] {
  return (
    activeEffect?.stageFormation?.slots.map((slot) => ({
      slot: slot.slot as SlotPosition,
      cardId: slot.cardId,
      objectId: slot.objectId,
      originalSlot: slot.originalSlot as SlotPosition,
      energyBelowCount: slot.energyBelowCount,
      memberBelowCount: slot.memberBelowCount,
    })) ?? []
  );
}

const battleCollisionDetection: CollisionDetection = (args) => {
  const dragData = args.active.data.current as { fromZone?: ZoneType } | undefined;
  if (dragData?.fromZone === ZoneType.RESOLUTION_ZONE) {
    // 解决区卡牌只能通过判定区提供的三个专用回收目标离开，
    // 不参与牌桌上的 Live 区、成员区等通用落点碰撞。
    return rectIntersection({
      ...args,
      droppableContainers: args.droppableContainers.filter((container) =>
        String(container.id).startsWith(RESOLUTION_TARGET_PREFIX)
      ),
    });
  }

  if (dragData?.fromZone === ZoneType.INSPECTION_ZONE) {
    const pointerCollisions = pointerWithin(args);
    const inspectionTargetCollision = pointerCollisions.find((collision) =>
      INSPECTION_TARGET_ID_SET.has(String(collision.id))
    );

    if (inspectionTargetCollision) {
      return [inspectionTargetCollision];
    }
  }

  const shouldPrioritizeInspection =
    dragData?.fromZone === ZoneType.HAND || dragData?.fromZone === ZoneType.WAITING_ROOM;

  if (shouldPrioritizeInspection) {
    const pointerCollisions = pointerWithin(args);
    const inspectionCollision = pointerCollisions.find((collision) => {
      const targetId = String(collision.id);
      return parseZoneId(targetId)?.zoneType === ZoneType.INSPECTION_ZONE;
    });

    if (inspectionCollision) {
      return [inspectionCollision];
    }

    // A hand-sized drag preview can overlap adjacent resource zones. When the
    // pointer is directly inside a legal zone, prefer that zone over the
    // larger-area rectangle match so the visible hover target and command agree.
    const pointerZoneCollision = pointerCollisions.find((collision) => {
      const targetId = String(collision.id);
      const parsedTarget = parseZoneId(targetId);
      return parsedTarget !== null && parsedTarget.zoneType !== ZoneType.INSPECTION_ZONE;
    });
    if (pointerZoneCollision) {
      return [pointerZoneCollision];
    }
  }

  return rectIntersection(args);
};

function didObjectMoveIntoMemberSlot(
  previousViewState: PlayerViewState | null,
  nextViewState: PlayerViewState,
  objectId: string
): boolean {
  const previousLocation = findBattleObjectLocation(previousViewState, objectId);
  const nextLocation = findBattleObjectLocation(nextViewState, objectId);
  return (
    previousLocation !== null &&
    nextLocation !== null &&
    previousLocation.key !== nextLocation.key &&
    nextLocation.zoneType === ZoneType.MEMBER_SLOT
  );
}

export interface GameBoardProps {
  battleStage?: BattleStageSetting;
  onLeaveLocalGame?: () => void;
  onRestartGame?: () => void;
  showDesktopPublicBattleLogButton?: boolean;
  desktopHeaderActions?: ReactNode;
  headerOverlay?: ReactNode;
  onShowHelp?: () => void;
  mobileHeaderActions?: ReactNode;
  /** 移动端位于阶段浮层上方的入口，仍随桌面背景一起受模态隔离。 */
  mobileFloatingHeaderActions?: ReactNode;
  /** 默认保持现有自动继续；教程可关闭，让玩家亲自确认正式结果窗口。 */
  resultAnimationAutoComplete?: boolean;
  /** 默认按规则阶段显示；教程说明区位时可暂时隐藏换牌弹窗。 */
  mulliganPanelVisible?: boolean;
  /** 外层入场提示尚未关闭时，延后展示自动打开的判定区。 */
  judgmentPanelVisible?: boolean;
  /** 教学等受控流程可限制换牌候选；普通牌桌仍允许选择任意起手牌。 */
  mulliganSelectableCardIds?: readonly string[] | null;
  /** 教程可据此移动聚焦框；不会改变正式换牌规则。 */
  onMulliganSelectionChange?: (selectedCardIds: readonly string[]) => void;
  /** 教程等受控展示可在步骤切换时聚焦己方或对手战场；玩家仍可随后手动关闭。 */
  mobileBattlefieldFocusRequest?: MobileBattlefieldFocusRequest;
  /** 教程等受控展示可在移动端步骤切换时收起判定面板；普通牌桌不传时保持原行为。 */
  mobileJudgmentPanelCloseRequestKey?: string;
}

/** Shared selection drafts, legal actions and synchronization lifecycles for both renderers. */
export function useBattleInteractionController({
  onLeaveLocalGame,
  onRestartGame,
  showDesktopPublicBattleLogButton = true,
  desktopHeaderActions,
  headerOverlay,
  onShowHelp,
  mobileHeaderActions,
  mobileFloatingHeaderActions,
  resultAnimationAutoComplete = true,
  mulliganPanelVisible = true,
  judgmentPanelVisible = true,
  mulliganSelectableCardIds = null,
  onMulliganSelectionChange,
  mobileBattlefieldFocusRequest,
  mobileJudgmentPanelCloseRequestKey,
}: GameBoardProps) {
  const textOnly = useTextPresentation();
  const [interactionContainer] = useState(() => document.createElement('div'));
  const attachInteractionSurface = useCallback(
    (host: HTMLDivElement | null) => {
      if (host) host.appendChild(interactionContainer);
    },
    [interactionContainer]
  );
  const [entranceContainer] = useState(() => document.createElement('div'));
  const attachEntranceSurface = useCallback(
    (host: HTMLDivElement | null) => {
      if (host) host.appendChild(entranceContainer);
    },
    [entranceContainer]
  );
  const mobileBattlefieldFocusKey = mobileBattlefieldFocusRequest?.key;
  const mobileBattlefieldFocusTarget = mobileBattlefieldFocusRequest?.target;

  // 配置拖拽传感器：需要移动 5px 才开始拖拽，避免与双击冲突
  const sensors = useSensors(
    useSensor(BattlePointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  // 状态选择器
  const matchView = useGameStore((s) => s.getMatchView());
  const playerViewState = useGameStore((s) => s.playerViewState);
  const currentTurnCount = useGameStore((s) => s.getTurnCountView());
  const currentPhase = useGameStore((s) => s.getCurrentPhaseView());
  const currentSubPhase = useGameStore((s) => s.getCurrentSubPhaseView()) ?? SubPhase.NONE;
  const activeSeat = useGameStore((s) => s.getActiveSeatView());
  const viewerSeat = useGameStore((s) => s.getViewerSeat());
  const rankedStall = useGameStore((s) => s.playerViewState?.match.rankedStall ?? null);
  const activeEffect = useGameStore((s) => s.playerViewState?.activeEffect ?? null);
  const pendingCostPayment = useGameStore((s) => s.playerViewState?.pendingCostPayment ?? null);
  const pendingSpecialMemberPlay = useGameStore(
    (s) => s.playerViewState?.pendingSpecialMemberPlay ?? null
  );
  const battleAnimationOcclusions = useGameStore((s) => s.ui.battleAnimationOcclusions);
  const viewerLiveScore = useGameStore((s) => s.getViewerLiveScore());
  const opponentLiveScore = useGameStore((s) => s.getOpponentLiveScore());
  const viewerLiveWinner = useGameStore((s) => s.isViewerLiveWinner());
  const opponentLiveWinner = useGameStore((s) => s.isOpponentLiveWinner());
  const isLiveDraw = useGameStore((s) => s.isLiveDraw);
  const freePlayEnabled = useGameStore((s) => s.freePlayEnabled);
  const capabilities = useGameStore(useShallow((s) => s.getBattleSurfaceCapabilities()));
  const memberPlayHint = useGameStore((s) => s.getCommandHint(GameCommandType.PLAY_MEMBER_TO_SLOT));
  const canConfirmEffectCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.CONFIRM_EFFECT_STEP)
  );
  const canConfirmCostPaymentCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.CONFIRM_COST_PAYMENT)
  );
  const canPlayMemberToSlotCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.PLAY_MEMBER_TO_SLOT)
  );
  const specialMemberPlayHint = useGameStore((s) =>
    s.getCommandHint(GameCommandType.BEGIN_SPECIAL_MEMBER_PLAY)
  );
  const canSetLiveCardCommand = useGameStore((s) => s.canUseAction(GameCommandType.SET_LIVE_CARD));
  const canUnsetLiveCardCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.UNSET_LIVE_CARD)
  );
  const canMoveMemberToSlotCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.MOVE_MEMBER_TO_SLOT)
  );
  const canAttachEnergyToMemberCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.ATTACH_ENERGY_TO_MEMBER)
  );
  const canMovePublicCardToHandCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.MOVE_PUBLIC_CARD_TO_HAND)
  );
  const canMovePublicCardToWaitingRoomCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.MOVE_PUBLIC_CARD_TO_WAITING_ROOM)
  );
  const canMovePublicCardToEnergyDeckCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.MOVE_PUBLIC_CARD_TO_ENERGY_DECK)
  );
  const canMoveInspectedCardToZoneCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.MOVE_INSPECTED_CARD_TO_ZONE)
  );
  const canMoveInspectedCardToTopCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.MOVE_INSPECTED_CARD_TO_TOP)
  );
  const canMoveInspectedCardToBottomCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.MOVE_INSPECTED_CARD_TO_BOTTOM)
  );
  const canMoveResolutionCardToZoneCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.MOVE_RESOLUTION_CARD_TO_ZONE)
  );
  const canConfirmResultAnimationCommand = useGameStore((s) =>
    s.canUseAction(GameCommandType.CONFIRM_STEP)
  );
  const getPlayerIdentityForSeat = useGameStore((s) => s.getPlayerIdentityForSeat);
  const selectedCardId = useGameStore((s) => s.ui.selectedCardId);
  const logCount = useGameStore((s) => s.ui.logs.length);
  const publicLogCount = useGameStore((s) => s.publicBattleLog.events.length);
  const publicLogUnreadCount = useGameStore((s) => s.publicBattleLog.unreadCount);
  const publicLogOpen = useGameStore((s) => s.publicBattleLog.isPanelOpen);
  const setPublicBattleLogPanelOpen = useGameStore((s) => s.setPublicBattleLogPanelOpen);
  const isMobileBattlefield = useMediaQuery('(max-width: 767px)');
  const desktopWorkspaceRef = useRef<HTMLDivElement>(null);
  const [boardRoot, setBoardRoot] = useState<HTMLDivElement | null>(null);
  const [canDockBattlePanel, setCanDockBattlePanel] = useState(false);
  const [desktopDebugLogOpen, setDesktopDebugLogOpen] = useState(false);
  const hasMatchView = matchView !== null;
  useLayoutEffect(() => {
    const workspace = desktopWorkspaceRef.current;
    if (isMobileBattlefield || !hasMatchView || !workspace) return;
    // 420px 辅助面板之外，给三成员槽、两侧资源区及间距保留至少 1020px。
    const measure = () => setCanDockBattlePanel(workspace.clientWidth >= 1440);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(workspace);
    return () => observer.disconnect();
  }, [isMobileBattlefield, hasMatchView]);
  const tableWallpaper = usePlayerTableWallpaper(isMobileBattlefield);
  const prefersReducedMotion = useReducedMotion() === true;
  const canShowDebugLog = capabilities.canShowDebugLog;
  const canShowPublicBattleLog =
    capabilities.authority === 'REMOTE' && capabilities.surface !== 'TUTORIAL';
  const canShowDesktopPublicBattleLogButton =
    canShowPublicBattleLog && showDesktopPublicBattleLogButton;
  const isReadOnly = capabilities.isReadOnly;
  const [askMemberOverwrite, setAskMemberOverwrite] = useState(readAskMemberOverwrite);
  const overwriteChoice = useMemberOverwriteChoice(askMemberOverwrite && !isReadOnly);
  const requestPlayMember = overwriteChoice.requestPlayMember;
  const changeAskMemberOverwrite = (enabled: boolean) => {
    saveAskMemberOverwrite(enabled);
    setAskMemberOverwrite(enabled);
  };
  const [battleEffectsEnabled, setBattleEffectsEnabled] = useState(readBattleEffectsEnabled);
  const canShowCardEntrance = canPresentCardEntrance(capabilities);
  const entranceWaiting = !!playerViewState?.match.entrance && canShowCardEntrance;
  const changeBattleEffectsEnabled = (enabled: boolean) => {
    saveBattleEffectsEnabled(enabled);
    setBattleEffectsEnabled(enabled);
  };
  const canShowUndo = capabilities.undoPolicy !== 'NONE';
  const undoGrant = matchView?.undo?.grant ?? null;
  const hasViewerUndoGrant =
    !!undoGrant &&
    !!matchView?.viewerSeat &&
    undoGrant.requesterSeat === matchView.viewerSeat &&
    undoGrant.boundaryKey === matchView.undo?.entry?.boundaryKey;
  const undoButtonLabel =
    capabilities.undoPolicy === 'REMOTE_REQUEST'
      ? hasViewerUndoGrant
        ? '继续撤销'
        : '请求撤销'
      : '撤销';
  const mobileUndoButtonLabel =
    capabilities.undoPolicy === 'REMOTE_REQUEST' ? (hasViewerUndoGrant ? '撤销' : '请求') : '撤销';
  const canUndoLastStep = useGameStore((s) => s.canUndoLastStep());
  const undoLastStep = useGameStore((s) => s.undoLastStep);
  const prevPhaseRef = useRef<GamePhase | null>(null);
  const previousViewStateRef = useRef<PlayerViewState | null>(null);
  const lastNonActiveEffectViewStateRef = useRef<PlayerViewState | null>(null);
  const entryEffectSuspendedIdsRef = useRef(new Set<string>());
  const dragBattleActionIntentCacheRef = useRef<DragBattleActionIntentCache | null>(null);
  const dragStartViewportSignatureRef = useRef<BattleViewportSignature | null>(null);
  const dragViewportInvalidatedRef = useRef(false);

  // 方法选择器（使用 useShallow 保持引用稳定）
  const {
    setLiveCard,
    unsetLiveCard,
    addLog,
    playMemberToSlot,
    beginSpecialMemberPlay,
    confirmSpecialMemberPlay,
    cancelSpecialMemberPlay,
    moveTableCard,
    moveMemberToSlot,
    attachEnergyToMember,
    confirmSubPhase,
    confirmEffectStep,
    confirmEffectChoice,
    autoAdvancePublicCardSelection,
    autoAdvancePublicEffectChoice,
    autoAdvancePublicReveal,
    confirmCostPayment,
    selectSuccessCard,
    skipSuccessLiveSelection,
    movePublicCardToWaitingRoom,
    movePublicCardToHand,
    movePublicCardToEnergyDeck,
    moveOwnedCardToZone,
    moveInspectedCardToTop,
    moveInspectedCardToBottom,
    moveInspectedCardToZone,
    moveCardToInspection,
    reorderInspectedCard,
    moveResolutionCardToZone,
    deselectCard,
    drawEnergyToZone,
    setDragHints,
    setBattleDragActionHint,
    pushBattleFeedback,
    setHoveredCard,
    setFreePlayEnabled,
    setViewingPlayer,
    respondRemoteUndoRequest,
    respondManualOperationModeRequest,
    getZoneCardIds,
    findViewerCardZone,
    resolveCardDropTarget,
    getCardSlotPosition,
    getSeatMemberSlotCardId,
    getCardViewObject,
    isCardInCommandScope,
  } = useGameStore(
    useShallow((s) => ({
      setLiveCard: s.setLiveCard,
      unsetLiveCard: s.unsetLiveCard,
      addLog: s.addLog,
      playMemberToSlot: s.playMemberToSlot,
      beginSpecialMemberPlay: s.beginSpecialMemberPlay,
      confirmSpecialMemberPlay: s.confirmSpecialMemberPlay,
      cancelSpecialMemberPlay: s.cancelSpecialMemberPlay,
      moveTableCard: s.moveTableCard,
      moveMemberToSlot: s.moveMemberToSlot,
      attachEnergyToMember: s.attachEnergyToMember,
      confirmSubPhase: s.confirmSubPhase,
      confirmEffectStep: s.confirmEffectStep,
      confirmEffectChoice: s.confirmEffectChoice,
      autoAdvancePublicCardSelection: s.autoAdvancePublicCardSelection,
      autoAdvancePublicEffectChoice: s.autoAdvancePublicEffectChoice,
      autoAdvancePublicReveal: s.autoAdvancePublicReveal,
      confirmCostPayment: s.confirmCostPayment,
      selectSuccessCard: s.selectSuccessCard,
      skipSuccessLiveSelection: s.skipSuccessLiveSelection,
      movePublicCardToWaitingRoom: s.movePublicCardToWaitingRoom,
      movePublicCardToHand: s.movePublicCardToHand,
      movePublicCardToEnergyDeck: s.movePublicCardToEnergyDeck,
      moveOwnedCardToZone: s.moveOwnedCardToZone,
      moveInspectedCardToTop: s.moveInspectedCardToTop,
      moveInspectedCardToBottom: s.moveInspectedCardToBottom,
      moveInspectedCardToZone: s.moveInspectedCardToZone,
      moveCardToInspection: s.moveCardToInspection,
      reorderInspectedCard: s.reorderInspectedCard,
      moveResolutionCardToZone: s.moveResolutionCardToZone,
      deselectCard: s.deselectCard,
      drawEnergyToZone: s.drawEnergyToZone,
      setDragHints: s.setDragHints,
      setBattleDragActionHint: s.setBattleDragActionHint,
      pushBattleFeedback: s.pushBattleFeedback,
      setHoveredCard: s.setHoveredCard,
      setFreePlayEnabled: s.setFreePlayEnabled,
      setViewingPlayer: s.setViewingPlayer,
      respondRemoteUndoRequest: s.respondRemoteUndoRequest,
      respondManualOperationModeRequest: s.respondManualOperationModeRequest,
      getZoneCardIds: s.getZoneCardIds,
      findViewerCardZone: s.findViewerCardZone,
      resolveCardDropTarget: s.resolveCardDropTarget,
      getCardSlotPosition: s.getCardSlotPosition,
      getSeatMemberSlotCardId: s.getSeatMemberSlotCardId,
      getCardViewObject: s.getCardViewObject,
      isCardInCommandScope: s.isCardInCommandScope,
    }))
  );

  // 卡牌辅助方法（使用 useShallow 保持引用稳定）
  const { getVisibleCardPresentation, getPublicEventCardPresentation, getKnownCardType } =
    useGameStore(
      useShallow((s) => ({
        getVisibleCardPresentation: s.getVisibleCardPresentation,
        getPublicEventCardPresentation: s.getPublicEventCardPresentation,
        getKnownCardType: s.getKnownCardType,
      }))
    );

  // 拖拽状态
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [activeDragFromZone, setActiveDragFromZone] = useState<ZoneType | null>(null);
  const [mobilePanel, setMobilePanel] = useState<MobileBattlePanel | null>(null);
  const activeEffectInteractionKey = activeEffect
    ? `${matchView?.matchId}:${viewerSeat}:${buildActiveEffectInteractionKey(activeEffect)}`
    : null;
  const [activeEffectOptionSelection, setActiveEffectOptionSelection] = useKeyedState<
    string | null
  >(
    JSON.stringify([
      activeEffectInteractionKey,
      activeEffect?.selectableOptions,
      activeEffect?.defaultSelectedOptionId,
    ]),
    activeEffect?.selectableOptions?.some(
      (option) => option.id === activeEffect.defaultSelectedOptionId
    )
      ? (activeEffect.defaultSelectedOptionId ?? null)
      : null
  );
  const selectionContext = activeEffect
    ? JSON.stringify([
        matchView?.matchId,
        viewerSeat,
        activeEffect.id,
        activeEffect.stepId,
        activeEffect.selectableObjectMode,
      ])
    : null;
  const selectionCandidates =
    activeEffect?.selectableObjectIds?.map((id) => id.replace(/^obj_/, '')) ?? [];
  const [singleSelectionDraft, setSingleSelectionDraft, singleDraftInvalidated] = useSelectionDraft(
    selectionContext,
    selectionCandidates,
    1
  );
  const activeEffectSingleSelection = singleSelectionDraft[0] ?? null;
  const setActiveEffectSingleSelection = (
    next: string | null | ((previous: string | null) => string | null)
  ) => {
    setSingleSelectionDraft((previous) => {
      const value = typeof next === 'function' ? next(previous[0] ?? null) : next;
      return value ? [value] : [];
    });
  };
  const [activeEffectOrderedSelection, setActiveEffectOrderedSelection, orderedDraftInvalidated] =
    useSelectionDraft(selectionContext, selectionCandidates, activeEffect?.maxSelectableObjects);
  const [activeEffectChoiceSelection, setActiveEffectChoiceSelection, choiceDraftInvalidated] =
    useSelectionDraft(
      selectionContext,
      activeEffect?.effectChoice?.options
        .filter((option) => option.selectable !== false)
        .map((option) => option.id) ?? [],
      activeEffect?.effectChoice?.maxSelections
    );
  const selectionDraftInvalidated =
    singleDraftInvalidated || orderedDraftInvalidated || choiceDraftInvalidated;
  const [activeEffectNumberInput, setActiveEffectNumberInput] = useKeyedState(
    activeEffectInteractionKey,
    ''
  );
  const [activeEffectCollapsed, setActiveEffectCollapsed] = useKeyedState(
    activeEffectInteractionKey,
    false
  );
  const inspectionZoneInteractionKey = buildInspectionZoneInteractionKey(matchView, activeEffect);
  const [isInspectionZoneCollapsed, setInspectionZoneCollapsed] = useKeyedState(
    inspectionZoneInteractionKey,
    false
  );
  const [activeEffectOriginalTextExpanded, setActiveEffectOriginalTextExpanded] = useKeyedState(
    activeEffectInteractionKey,
    false
  );
  const [stageFormationDraftSlots, setStageFormationDraftSlots] = useKeyedState(
    activeEffectInteractionKey,
    buildInitialStageFormationDraft(activeEffect)
  );
  const [stageFormationMoveHistory, setStageFormationMoveHistory] = useKeyedState(
    activeEffectInteractionKey,
    EMPTY_STAGE_FORMATION_HISTORY
  );
  const [selectedStageFormationCardId, setSelectedStageFormationCardId] = useKeyedState<
    string | null
  >(activeEffectInteractionKey, null);
  const [publicSelectionFallbackKey, setPublicSelectionFallbackKey] = useState<string | null>(null);
  const [publicEffectChoiceFallbackKey, setPublicEffectChoiceFallbackKey] = useState<string | null>(
    null
  );
  const [publicRevealFallbackKey, setPublicRevealFallbackKey] = useState<string | null>(null);
  const [activeEffectSuspension, setActiveEffectSuspension] = useState<{
    readonly effectId: string;
    readonly until: number;
  } | null>(null);
  const [memberPlayOptionSelection, setMemberPlayOptionSelection] =
    useState<MemberPlayOptionSelection | null>(null);
  const [specialPlayPaymentDraft, setSpecialPlayPaymentDraft] = useState<{
    readonly pendingId: string;
    readonly cardIds: readonly string[];
  } | null>(null);

  useEffect(() => {
    const pendingId = pendingSpecialMemberPlay?.id;
    const timer = window.setTimeout(
      () =>
        setSpecialPlayPaymentDraft((current) =>
          current && current.pendingId !== pendingId ? null : current
        ),
      0
    );
    return () => window.clearTimeout(timer);
  }, [pendingSpecialMemberPlay?.id]);

  const clearDragInteractionState = useCallback(() => {
    setActiveCardId(null);
    setActiveDragFromZone(null);
    setDragHints(false);
    setBattleDragActionHint(null);
    dragBattleActionIntentCacheRef.current = null;
    dragStartViewportSignatureRef.current = null;
    dragViewportInvalidatedRef.current = false;
  }, [setBattleDragActionHint, setDragHints]);

  const invalidateDragForViewportChange = useCallback(() => {
    const startSignature = dragStartViewportSignatureRef.current;
    if (!startSignature || dragViewportInvalidatedRef.current) {
      return;
    }

    if (hasBattleViewportSignatureChanged(startSignature, readBattleViewportSignature())) {
      dragViewportInvalidatedRef.current = true;
      setDragHints(false);
      setBattleDragActionHint(null);
    }
  }, [setBattleDragActionHint, setDragHints]);

  useEffect(
    () => subscribeToBattleViewportChanges(invalidateDragForViewportChange),
    [invalidateDragForViewportChange]
  );

  const formatActiveEffectCardCompactLabel = useCallback(
    (cardId: string, cardData: AnyCardData): string => {
      const zone = findViewerCardZone(cardId);
      const slot = getCardSlotPosition(cardId);
      const isStageSlotOccupant =
        slot !== null &&
        (getSeatMemberSlotCardId('FIRST', slot) === cardId ||
          getSeatMemberSlotCardId('SECOND', slot) === cardId);
      const cardLabel = formatCardCompactLabel(cardData);

      return formatActiveEffectCardLabelWithLocation(cardLabel, {
        cardType: cardData.cardType,
        zone,
        slot,
        isStageSlotOccupant,
      });
    },
    [findViewerCardZone, getCardSlotPosition, getSeatMemberSlotCardId]
  );

  const mulliganPanelOpen = currentPhase === GamePhase.MULLIGAN_PHASE;
  const activeEffectSourceCardId = activeEffect?.sourceObjectId?.replace(/^obj_/, '') ?? null;
  const activeEffectSource = activeEffectSourceCardId
    ? (getVisibleCardPresentation(activeEffectSourceCardId) ??
      (activeEffect?.sourceCardDisplayCode
        ? getPublicEventCardPresentation(
            activeEffect.sourceCardDisplayCode,
            activeEffect.sourceObjectId
          )
        : null))
    : null;
  const activeEffectSourceLabel = activeEffectSource
    ? formatActiveEffectCardCompactLabel(
        activeEffectSource.instanceId,
        activeEffectSource.cardData as AnyCardData
      )
    : activeEffect?.sourceHextechInstanceId ? (matchView?.hextech?.owned.find((item) => item.instanceId === activeEffect.sourceHextechInstanceId)?.name ?? '海克斯效果') : '卡牌效果';
  const activeEffectLocalizedInfo = activeEffectSource
    ? getCardLocalizedInfo(activeEffectSource.cardData as AnyCardData)
    : null;
  const activeEffectOriginalTextCn =
    activeEffectLocalizedInfo?.hasEffect &&
    activeEffectLocalizedInfo.effectCn &&
    activeEffectLocalizedInfo.effectCn !== activeEffect?.effectText
      ? activeEffectLocalizedInfo.effectCn
      : null;
  const activeEffectOriginalTextJp =
    activeEffectLocalizedInfo?.hasEffect &&
    activeEffectLocalizedInfo.effectJp &&
    activeEffectLocalizedInfo.effectJp !== activeEffect?.effectText
      ? activeEffectLocalizedInfo.effectJp
      : null;
  const hasActiveEffectOriginalText = !!activeEffectOriginalTextCn || !!activeEffectOriginalTextJp;
  const activeEffectSelectableCardIds =
    activeEffect?.selectableObjectIds?.map((objectId) => objectId.replace(/^obj_/, '')) ?? [];
  const activeEffectSelectableObjectsFaceDown = activeEffect?.selectableObjectsFaceDown === true;
  const isActiveEffectOrderSelectionWindow = activeEffect?.abilityId === ABILITY_ORDER_SELECTION_ID;
  const activeEffectOrderCandidateCount =
    activeEffect?.selectableOptions?.length ?? activeEffectSelectableCardIds.length;
  const activeEffectTitle = isActiveEffectOrderSelectionWindow
    ? '选择效果发动顺序'
    : activeEffectSourceLabel;
  const activeEffectDescription = isActiveEffectOrderSelectionWindow
    ? '选择下一个要处理的效果，或按当前队列顺序依次处理。'
    : (activeEffect?.effectText ?? '');
  const activeEffectInspectionCount = activeEffect?.inspectionObjectIds?.length ?? 0;
  const activeEffectBadgeLabel = isActiveEffectOrderSelectionWindow
    ? `队列 ${activeEffectOrderCandidateCount} 个`
    : getActiveEffectVisibilityLabel(activeEffect, playerViewState?.objects ?? {});
  const activeEffectSelectionLabel = isActiveEffectOrderSelectionWindow
    ? '请选择下一个要处理的效果'
    : (activeEffect?.selectionLabel ?? '请选择要处理的卡牌');
  const isActiveEffectInspectionWindow =
    matchView?.window?.windowType === 'INSPECTION' &&
    typeof matchView.window.context?.activeEffectId === 'string';
  const successLiveSelection = matchView?.liveResult?.successLiveSelection ?? null;
  const successLiveSelectionCardIds =
    successLiveSelection?.candidateObjectIds.map((objectId) => objectId.replace(/^obj_/, '')) ?? [];
  const showSuccessLiveSelectionModal =
    !isReadOnly &&
    currentSubPhase === SubPhase.RESULT_SETTLEMENT &&
    !activeEffect &&
    successLiveSelection?.waitingSeat === viewerSeat &&
    successLiveSelectionCardIds.length > 0;
  const successLiveSelectionKey = showSuccessLiveSelectionModal
    ? `${successLiveSelection?.waitingSeat ?? 'none'}:${successLiveSelectionCardIds.join('|')}`
    : null;
  const [successLiveSelectionCollapsed, setSuccessLiveSelectionCollapsed] = useKeyedState(
    successLiveSelectionKey,
    false
  );
  const isPublicRevealAutoAdvance = isPublicRevealAutoAdvanceView(activeEffect);
  const publicRevealDisplayKey = isPublicRevealAutoAdvance
    ? buildPublicRevealDisplayKey(activeEffect)
    : null;
  const publicRevealEffectId = isPublicRevealAutoAdvance ? activeEffect.id : null;
  const publicRevealAutoAdvanceAt = isPublicRevealAutoAdvance
    ? activeEffect.publicRevealAutoAdvanceAt
    : null;
  const publicRevealAutoAdvanceDelayMs = isPublicRevealAutoAdvance
    ? getPublicRevealAutoAdvanceDelayMs(activeEffect)
    : null;
  const publicRevealFallbackDelayMs = isPublicRevealAutoAdvance
    ? getPublicRevealFallbackDelayMs(activeEffect)
    : null;
  const publicRevealGeneration = isPublicRevealAutoAdvance
    ? activeEffect.publicRevealGeneration
    : null;
  const publicRevealDisplayEntries = isPublicRevealAutoAdvance
    ? buildPublicRevealDisplayEntries(activeEffect)
    : [];
  const activeEffectRevealedCardIds = isPublicRevealAutoAdvance
    ? publicRevealDisplayEntries.map((entry) => entry.cardId)
    : (activeEffect?.revealedObjectIds?.map((objectId) => objectId.replace(/^obj_/, '')) ?? []);
  const publicRevealFallbackReady =
    publicRevealDisplayKey !== null && publicRevealFallbackKey === publicRevealDisplayKey;
  const isPublicCardSelectionAutoAdvance = isPublicCardSelectionAutoAdvanceView(activeEffect);
  const publicCardSelectionKey = isPublicCardSelectionAutoAdvance
    ? `${activeEffect.id}:${activeEffect.publicCardSelectionAutoAdvanceAt}`
    : null;
  const publicSelectionFallbackReady =
    publicCardSelectionKey !== null && publicSelectionFallbackKey === publicCardSelectionKey;
  const isPublicEffectChoiceAutoAdvance = isPublicEffectChoiceAutoAdvanceView(activeEffect);
  const publicEffectChoiceKey = isPublicEffectChoiceAutoAdvance
    ? `${activeEffect.id}:${activeEffect.publicEffectChoiceAutoAdvanceAt}`
    : null;
  const publicEffectChoiceFallbackReady =
    publicEffectChoiceKey !== null && publicEffectChoiceFallbackKey === publicEffectChoiceKey;
  const showOrdinaryActiveEffectControls =
    !isPublicCardSelectionAutoAdvance &&
    !isPublicEffectChoiceAutoAdvance &&
    !isPublicRevealAutoAdvance;
  const publicCardSelectionDisplayEntries = activeEffect
    ? buildPublicCardSelectionDisplayEntries(activeEffect)
    : [];
  const canConfirmActiveEffect =
    showOrdinaryActiveEffectControls &&
    !isReadOnly &&
    canConfirmEffectCommand &&
    !!activeEffect &&
    !!viewerSeat &&
    activeEffect.waitingSeat === viewerSeat;
  const activeEffectUsesOrderedMultiSelect = activeEffect?.selectableObjectMode === 'ORDERED_MULTI';
  const activeEffectMinSelectableCards = activeEffect?.minSelectableObjects ?? 0;
  const activeEffectMaxSelectableCards =
    activeEffect?.maxSelectableObjects ?? activeEffectSelectableCardIds.length;
  const activeEffectUsesImmediateOrderedSingleSelect =
    activeEffect?.autoSubmitSingleSelection === true &&
    activeEffectUsesOrderedMultiSelect &&
    activeEffectMinSelectableCards === 1 &&
    activeEffectMaxSelectableCards === 1;
  const canConfirmOrderedEffectSelection =
    canConfirmActiveEffect &&
    activeEffectUsesOrderedMultiSelect &&
    activeEffectOrderedSelection.length >= activeEffectMinSelectableCards &&
    activeEffectOrderedSelection.length <= activeEffectMaxSelectableCards &&
    activeEffectOrderedSelection.every((cardId) => activeEffectSelectableCardIds.includes(cardId));
  const activeEffectSelectableSlots = activeEffect?.selectableSlots ?? [];
  const activeEffectSelectableOptions = activeEffect?.selectableOptions ?? [];
  const activeEffectUsesOptionDraft = activeEffect?.defaultSelectedOptionId !== undefined;
  const activeEffectSelectedOptionId = activeEffectSelectableOptions.some(
    (option) => option.id === activeEffectOptionSelection
  )
    ? activeEffectOptionSelection
    : null;
  const activeEffectChoice = activeEffect?.effectChoice ?? null;
  const showActiveEffectChoicePanel = shouldMountEffectChoicePanel(
    activeEffect,
    isActiveEffectOrderSelectionWindow,
    showOrdinaryActiveEffectControls
  );
  const showLegacyActiveEffectControls = showOrdinaryActiveEffectControls && !activeEffectChoice;
  const normalizedActiveEffectChoiceSelection = activeEffectChoice
    ? normalizeEffectChoiceSelection(activeEffectChoice, activeEffectChoiceSelection)
    : [];
  const activeEffectNumericInput = activeEffect?.numericInput ?? null;
  const activeEffectStageFormation = activeEffect?.stageFormation ?? null;
  const activeEffectSelectedNumber =
    activeEffectNumberInput.trim().length > 0 ? Number(activeEffectNumberInput) : null;
  const canConfirmActiveEffectNumber =
    canConfirmActiveEffect &&
    !!activeEffectNumericInput &&
    activeEffectSelectedNumber !== null &&
    Number.isFinite(activeEffectSelectedNumber) &&
    (activeEffectNumericInput.integerOnly !== true ||
      Number.isInteger(activeEffectSelectedNumber)) &&
    (typeof activeEffectNumericInput.min !== 'number' ||
      activeEffectSelectedNumber >= activeEffectNumericInput.min) &&
    (typeof activeEffectNumericInput.max !== 'number' ||
      activeEffectSelectedNumber <= activeEffectNumericInput.max);
  const activeEffectUsesCardOptionSelection =
    !activeEffectUsesOrderedMultiSelect &&
    activeEffectSelectableCardIds.length > 0 &&
    (activeEffectSelectableOptions.length > 0 ||
      (!!activeEffectChoice && !isPublicEffectChoiceAutoAdvance));
  const activeEffectSelectedCardId =
    activeEffectSingleSelection &&
    activeEffectSelectableCardIds.includes(activeEffectSingleSelection)
      ? activeEffectSingleSelection
      : null;
  const canConfirmActiveEffectChoice =
    canConfirmActiveEffect &&
    !!activeEffectChoice &&
    activeEffectChoice.mode === 'MULTI' &&
    (!activeEffectUsesCardOptionSelection || !!activeEffectSelectedCardId) &&
    canConfirmEffectChoiceSelection(activeEffectChoice, normalizedActiveEffectChoiceSelection);
  const activeEffectSelectableBadgeLabel = isActiveEffectOrderSelectionWindow
    ? `队列 ${activeEffectOrderCandidateCount} 个`
    : `${
        activeEffectUsesImmediateOrderedSingleSelect
          ? '点击卡牌即结算'
          : activeEffectUsesOrderedMultiSelect
            ? `已选 ${activeEffectOrderedSelection.length} / ${activeEffectMaxSelectableCards}`
            : activeEffectUsesCardOptionSelection
              ? `已选 ${activeEffectSelectedCardId ? 1 : 0} / 1`
              : `候选 ${activeEffectSelectableCardIds.length} 张`
      }${
        activeEffectUsesOrderedMultiSelect &&
        !activeEffectUsesImmediateOrderedSingleSelect &&
        activeEffectMinSelectableCards > 0 &&
        activeEffectMinSelectableCards !== activeEffectMaxSelectableCards
          ? `｜至少 ${activeEffectMinSelectableCards}`
          : ''
      }`;
  const pendingCostSourceCardId = pendingCostPayment?.sourceObjectId.replace(/^obj_/, '') ?? null;
  const pendingCostSource = pendingCostSourceCardId
    ? getVisibleCardPresentation(pendingCostSourceCardId)
    : null;
  const pendingCostEnergyIds =
    pendingCostPayment?.payableEnergyObjectIds.map((objectId) => objectId.replace(/^obj_/, '')) ??
    [];
  const canConfirmCostPayment =
    !isReadOnly &&
    canConfirmCostPaymentCommand &&
    !!pendingCostPayment &&
    !!viewerSeat &&
    pendingCostPayment.playerSeat === viewerSeat &&
    pendingCostEnergyIds.length >= pendingCostPayment.finalEnergyCost;
  const autoCostEnergyIds = pendingCostPayment
    ? pendingCostEnergyIds.slice(0, pendingCostPayment.finalEnergyCost)
    : [];
  const pendingUndoRequest = matchView?.undo?.pendingRequest ?? null;
  const pendingUndoRequesterName = pendingUndoRequest
    ? (getPlayerIdentityForSeat(pendingUndoRequest.requesterSeat)?.name ??
      (pendingUndoRequest.requesterSeat === 'FIRST' ? '先攻玩家' : '后攻玩家'))
    : '';
  const pendingUndoIsRequester =
    !!pendingUndoRequest && !!viewerSeat && pendingUndoRequest.requesterSeat === viewerSeat;
  const pendingUndoCanRespond =
    !!pendingUndoRequest && !!viewerSeat && pendingUndoRequest.requesterSeat !== viewerSeat;
  const manualOperation = matchView?.manualOperation ?? null;
  const pendingManualOperationRequest = manualOperation?.pendingRequest ?? null;
  const pendingManualOperationRequesterName = pendingManualOperationRequest
    ? (getPlayerIdentityForSeat(pendingManualOperationRequest.requesterSeat)?.name ??
      (pendingManualOperationRequest.requesterSeat === 'FIRST' ? '先攻玩家' : '后攻玩家'))
    : '';
  const pendingManualOperationIsRequester =
    !!pendingManualOperationRequest &&
    !!viewerSeat &&
    pendingManualOperationRequest.requesterSeat === viewerSeat;
  const pendingManualOperationCanRespond =
    !!pendingManualOperationRequest &&
    !!viewerSeat &&
    pendingManualOperationRequest.requesterSeat !== viewerSeat;
  const selectedCardPresentation = selectedCardId
    ? getVisibleCardPresentation(selectedCardId)
    : null;
  const selectedCardZone = selectedCardId ? findViewerCardZone(selectedCardId) : null;
  const selectedMemberPlayObjectId = selectedCardId ? `obj_${selectedCardId}` : null;
  const projectedMemberPlayOptions = getMemberPlayOptions(
    specialMemberPlayHint,
    selectedMemberPlayObjectId
  );
  const canShowMemberPlayOptions =
    !isReadOnly &&
    !activeEffect &&
    !pendingCostPayment &&
    !pendingSpecialMemberPlay &&
    selectedCardZone === ZoneType.HAND;
  const selectedMemberPlayOptions = canShowMemberPlayOptions ? projectedMemberPlayOptions : [];
  const selectedHandCardActions =
    selectedMemberPlayOptions.length > 0
      ? selectedMemberPlayOptions.map((option): SelectedHandCardAction => ({
          id: option.id,
          text: option.label,
          title: option.title,
          align: 'center',
        }))
      : NO_SELECTED_HAND_CARD_ACTIONS;
  const selectedHandCardActionCardId = selectedHandCardActions.length > 0 ? selectedCardId : null;
  const activeMemberPlayOption =
    memberPlayOptionSelection?.cardId === selectedCardId
      ? (selectedMemberPlayOptions.find(
          (option) => option.id === memberPlayOptionSelection.optionId
        ) ?? null)
      : null;
  const activeMemberPlayOptionSelection =
    memberPlayOptionSelection && activeMemberPlayOption
      ? {
          ...memberPlayOptionSelection,
          selectedSlots: memberPlayOptionSelection.selectedSlots.filter((slot) =>
            activeMemberPlayOption.targetSlots.includes(slot)
          ),
        }
      : null;
  const memberPlaySelectedSlots = activeMemberPlayOptionSelection?.selectedSlots ?? [];
  const activeMemberPlaySelectionDescriptor =
    activeMemberPlayOption?.kind === 'DOUBLE_RELAY' ? activeMemberPlayOption.selection : null;
  const canConfirmMemberPlayOption =
    !!activeMemberPlaySelectionDescriptor &&
    memberPlaySelectedSlots.length >= activeMemberPlaySelectionDescriptor.minTargets &&
    memberPlaySelectedSlots.length <= activeMemberPlaySelectionDescriptor.maxTargets;
  const pendingSpecialPlayCandidateIds =
    pendingSpecialMemberPlay?.candidateObjectIds?.map((objectId) =>
      objectId.replace(/^obj_/, '')
    ) ?? [];
  const controlsPendingSpecialPlay =
    !isReadOnly &&
    !!pendingSpecialMemberPlay?.sourceObjectId &&
    !!viewerSeat &&
    pendingSpecialMemberPlay.playerSeat === viewerSeat;
  const specialPlayPaymentSelection =
    specialPlayPaymentDraft && specialPlayPaymentDraft.pendingId === pendingSpecialMemberPlay?.id
      ? specialPlayPaymentDraft.cardIds.filter((id) => pendingSpecialPlayCandidateIds.includes(id))
      : [];
  const pendingSpecialPlayRequiredCount = pendingSpecialMemberPlay?.minSelectableObjects ?? 0;
  const pendingSpecialPlayMaxCount = pendingSpecialMemberPlay?.maxSelectableObjects ?? 0;
  const isActiveEffectLocallySuspended =
    !isPublicRevealAutoAdvance &&
    !!activeEffect &&
    activeEffectSuspension?.effectId === activeEffect.id;
  const isActiveEffectUiSuspended =
    entranceWaiting ||
    (!textOnly &&
      battleEffectsEnabled &&
      canShowCardEntrance &&
      (!!getCareWindowGate(previousViewStateRef.current, playerViewState) ||
        battleAnimationOcclusions.some(
          (o) =>
            !!activeEffect &&
            !!o.effectSurface &&
            o.effectSurface.effectId === activeEffect.id &&
            o.effectSurface.stepId === activeEffect.stepId
        ))) ||
    (!textOnly &&
      !isPublicRevealAutoAdvance &&
      !!activeEffect &&
      (isActiveEffectLocallySuspended ||
        battleAnimationOcclusions.some(
          (occlusion) => occlusion.objectId === activeEffect.sourceObjectId
        )));

  useLayoutEffect(() => {
    if (!playerViewState) {
      previousViewStateRef.current = null;
      return;
    }

    const shouldSuspendActiveEffectForEntry =
      !textOnly &&
      !!activeEffect?.sourceObjectId &&
      !isPublicRevealAutoAdvance &&
      !entryEffectSuspendedIdsRef.current.has(activeEffect.id) &&
      didObjectMoveIntoMemberSlot(
        lastNonActiveEffectViewStateRef.current ?? previousViewStateRef.current,
        playerViewState,
        activeEffect.sourceObjectId
      );
    if (activeEffect && shouldSuspendActiveEffectForEntry) {
      entryEffectSuspendedIdsRef.current.add(activeEffect.id);
      // The panel must remain hidden until the entry animation has claimed the source card.
      setActiveEffectSuspension({
        effectId: activeEffect.id,
        until: Date.now() + ENTER_EFFECT_SURFACE_SUSPEND_MS,
      });
    } else if (!activeEffect) {
      entryEffectSuspendedIdsRef.current.clear();
    }

    if (!activeEffect) {
      lastNonActiveEffectViewStateRef.current = playerViewState;
    }
    previousViewStateRef.current = playerViewState;
  }, [activeEffect, isPublicRevealAutoAdvance, playerViewState, textOnly]);

  useEffect(() => {
    if (!activeEffectSuspension) {
      return;
    }

    const timeout = window.setTimeout(
      () =>
        setActiveEffectSuspension((current) =>
          current?.effectId === activeEffectSuspension.effectId &&
          current.until === activeEffectSuspension.until
            ? null
            : current
        ),
      Math.max(0, activeEffectSuspension.until - Date.now())
    );

    return () => window.clearTimeout(timeout);
  }, [activeEffectSuspension]);

  useEffect(() => {
    if (
      entranceWaiting ||
      !isPublicCardSelectionAutoAdvance ||
      isReadOnly ||
      !canConfirmEffectCommand
    ) {
      return;
    }

    const effectId = activeEffect.id;
    const cancelAutoAdvance = schedulePublicCardSelectionAutoAdvance(
      activeEffect.publicCardSelectionAutoAdvanceAfterMs,
      () => autoAdvancePublicCardSelection(effectId, activeEffect.publicCardSelectionAutoAdvanceAt)
    );
    const fallbackTimer = window.setTimeout(
      () => setPublicSelectionFallbackKey(publicCardSelectionKey),
      activeEffect.publicCardSelectionAutoAdvanceAfterMs + PUBLIC_CARD_SELECTION_FALLBACK_DELAY_MS
    );

    return () => {
      cancelAutoAdvance();
      window.clearTimeout(fallbackTimer);
    };
  }, [
    activeEffect?.id,
    activeEffect?.stepId,
    activeEffect?.publicCardSelectionAutoAdvanceAt,
    activeEffect?.publicCardSelectionAutoAdvanceAfterMs,
    canConfirmEffectCommand,
    entranceWaiting,
    autoAdvancePublicCardSelection,
    isPublicCardSelectionAutoAdvance,
    isReadOnly,
    publicCardSelectionKey,
  ]);

  useEffect(() => {
    if (
      entranceWaiting ||
      !isPublicEffectChoiceAutoAdvance ||
      isReadOnly ||
      !canConfirmEffectCommand
    ) {
      return;
    }

    const effectId = activeEffect.id;
    const fallbackKey = `${effectId}:${activeEffect.publicEffectChoiceAutoAdvanceAt}`;
    const cancelAutoAdvance = schedulePublicEffectChoiceAutoAdvance(
      activeEffect.publicEffectChoiceAutoAdvanceAfterMs,
      () => autoAdvancePublicEffectChoice(effectId, activeEffect.publicEffectChoiceAutoAdvanceAt)
    );
    const fallbackTimer = window.setTimeout(
      () => setPublicEffectChoiceFallbackKey(fallbackKey),
      activeEffect.publicEffectChoiceAutoAdvanceAfterMs + PUBLIC_EFFECT_CHOICE_FALLBACK_DELAY_MS
    );

    return () => {
      cancelAutoAdvance();
      window.clearTimeout(fallbackTimer);
    };
  }, [
    activeEffect?.id,
    activeEffect?.stepId,
    activeEffect?.publicEffectChoiceAutoAdvanceAt,
    activeEffect?.publicEffectChoiceAutoAdvanceAfterMs,
    autoAdvancePublicEffectChoice,
    canConfirmEffectCommand,
    entranceWaiting,
    isPublicEffectChoiceAutoAdvance,
    isReadOnly,
  ]);

  useEffect(() => {
    if (
      entranceWaiting ||
      publicRevealEffectId === null ||
      publicRevealAutoAdvanceAt === null ||
      publicRevealAutoAdvanceDelayMs === null ||
      publicRevealFallbackDelayMs === null ||
      publicRevealGeneration === null ||
      publicRevealDisplayKey === null ||
      isReadOnly ||
      !canConfirmEffectCommand
    ) {
      return;
    }

    const remainingMs = publicRevealAutoAdvanceDelayMs;
    const cancelAutoAdvance = schedulePublicRevealAutoAdvance(remainingMs, () =>
      autoAdvancePublicReveal(
        publicRevealEffectId,
        publicRevealAutoAdvanceAt,
        publicRevealGeneration
      )
    );
    const fallbackTimer = window.setTimeout(
      () => setPublicRevealFallbackKey(publicRevealDisplayKey),
      publicRevealFallbackDelayMs
    );

    return () => {
      cancelAutoAdvance();
      window.clearTimeout(fallbackTimer);
    };
  }, [
    autoAdvancePublicReveal,
    canConfirmEffectCommand,
    entranceWaiting,
    isReadOnly,
    publicRevealAutoAdvanceAt,
    publicRevealAutoAdvanceDelayMs,
    publicRevealDisplayKey,
    publicRevealEffectId,
    publicRevealFallbackDelayMs,
    publicRevealGeneration,
  ]);

  const handleStageFormationSlotClick = useCallback(
    (targetSlot: SlotPosition) => {
      if (!canConfirmActiveEffect || !activeEffectStageFormation) {
        return;
      }

      const targetEntry = stageFormationDraftSlots.find((entry) => entry.slot === targetSlot);
      if (!targetEntry) {
        return;
      }

      if (!selectedStageFormationCardId) {
        if (targetEntry.cardId) {
          setSelectedStageFormationCardId(targetEntry.cardId);
        }
        return;
      }

      const sourceEntry = stageFormationDraftSlots.find(
        (entry) => entry.cardId === selectedStageFormationCardId
      );
      if (!sourceEntry) {
        setSelectedStageFormationCardId(null);
        return;
      }
      if (sourceEntry.slot === targetSlot) {
        setSelectedStageFormationCardId(null);
        return;
      }

      setStageFormationDraftSlots((current) =>
        current.map((entry) => {
          if (entry.slot === targetSlot) {
            return {
              ...entry,
              cardId: sourceEntry.cardId,
              objectId: sourceEntry.objectId,
              originalSlot: sourceEntry.originalSlot,
              energyBelowCount: sourceEntry.energyBelowCount,
              memberBelowCount: sourceEntry.memberBelowCount,
            };
          }
          if (entry.slot === sourceEntry.slot) {
            return {
              ...entry,
              cardId: targetEntry.cardId,
              objectId: targetEntry.objectId,
              originalSlot: targetEntry.cardId ? targetEntry.originalSlot : entry.slot,
              energyBelowCount: targetEntry.cardId ? targetEntry.energyBelowCount : 0,
              memberBelowCount: targetEntry.cardId ? targetEntry.memberBelowCount : 0,
            };
          }
          return entry;
        })
      );
      setStageFormationMoveHistory((current) => [
        ...current,
        { cardId: selectedStageFormationCardId, toSlot: targetSlot },
      ]);
      setSelectedStageFormationCardId(null);
    },
    [
      activeEffectStageFormation,
      canConfirmActiveEffect,
      selectedStageFormationCardId,
      setSelectedStageFormationCardId,
      setStageFormationDraftSlots,
      setStageFormationMoveHistory,
      stageFormationDraftSlots,
    ]
  );

  const handleConfirmStageFormation = useCallback(() => {
    if (!activeEffect || !activeEffectStageFormation) {
      return;
    }

    const placements = stageFormationDraftSlots
      .filter(
        (entry): entry is StageFormationDraftSlot & { readonly cardId: string } =>
          entry.cardId !== null
      )
      .map((entry) => ({ cardId: entry.cardId, toSlot: entry.slot }));

    confirmEffectStep(
      activeEffect.id,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      stageFormationMoveHistory,
      placements
    );
  }, [
    activeEffect,
    activeEffectStageFormation,
    confirmEffectStep,
    stageFormationDraftSlots,
    stageFormationMoveHistory,
  ]);

  const handleSelectMemberPlayOptionSlot = (slot: SlotPosition) => {
    if (
      !activeMemberPlayOptionSelection ||
      !activeMemberPlayOption ||
      !activeMemberPlayOption.targetSlots.includes(slot)
    ) {
      return;
    }

    if (activeMemberPlayOption.kind === 'CARD_DEFINED') {
      const result = beginSpecialMemberPlay(
        activeMemberPlayOptionSelection.cardId,
        slot,
        activeMemberPlayOption.mode
      );
      if (result.success || result.pending) {
        setMemberPlayOptionSelection(null);
      }
      return;
    }

    const maxTargets = activeMemberPlayOption.selection.maxTargets;
    setMemberPlayOptionSelection((current) => {
      if (
        !current ||
        current.cardId !== activeMemberPlayOptionSelection.cardId ||
        current.optionId !== activeMemberPlayOption.id
      ) {
        return current;
      }
      if (current.selectedSlots.includes(slot)) {
        return {
          ...current,
          selectedSlots: current.selectedSlots.filter((selectedSlot) => selectedSlot !== slot),
        };
      }
      if (current.selectedSlots.length >= maxTargets) {
        return current;
      }
      return { ...current, selectedSlots: [...current.selectedSlots, slot] };
    });
  };

  const handleConfirmMemberPlayOption = () => {
    if (
      !activeMemberPlayOptionSelection ||
      activeMemberPlayOption?.kind !== 'DOUBLE_RELAY' ||
      !canConfirmMemberPlayOption
    ) {
      return;
    }

    const [targetSlot] = activeMemberPlayOptionSelection.selectedSlots;
    if (!targetSlot) {
      return;
    }
    const result = playMemberToSlot(activeMemberPlayOptionSelection.cardId, targetSlot, {
      relayMode: 'DOUBLE',
      relayReplacementSlots: activeMemberPlayOptionSelection.selectedSlots,
    });
    if (result.success) {
      addLog(
        `${activeMemberPlayOption.label}登场: ${activeMemberPlayOptionSelection.selectedSlots
          .map((slot) => MEMBER_SLOT_LABELS[slot])
          .join(' + ')}`,
        'action'
      );
    }
    if (result.success || result.pending) {
      setMemberPlayOptionSelection(null);
    }
  };

  const handleSelectedHandCardAction = (cardId: string, actionId: string) => {
    if (cardId !== selectedCardId) {
      return;
    }
    const option = selectedMemberPlayOptions.find((candidate) => candidate.id === actionId);
    if (!option) {
      return;
    }
    setMemberPlayOptionSelection({
      cardId,
      optionId: option.id,
      selectedSlots: [],
    });
  };

  const handleToggleSpecialPlayPayment = useCallback(
    (cardId: string) => {
      setSpecialPlayPaymentDraft((current) => {
        const pendingId = pendingSpecialMemberPlay?.id;
        if (!pendingId) return current;
        const cardIds = current?.pendingId === pendingId ? current.cardIds : [];
        return {
          pendingId,
          cardIds: cardIds.includes(cardId)
            ? cardIds.filter((candidate) => candidate !== cardId)
            : cardIds.length < pendingSpecialPlayMaxCount
              ? [...cardIds, cardId]
              : cardIds,
        };
      });
    },
    [pendingSpecialMemberPlay?.id, pendingSpecialPlayMaxCount]
  );

  const isJudgmentPanelRelevant = isJudgmentPanelAvailable(currentPhase, currentSubPhase);

  // 左侧应援/判定区抽屉开关（表演判定至成功 Live 结算期间可唤出）
  const [judgmentPanelOpen, setJudgmentPanelOpen] = useState(false);

  // 弹窗回调
  const handleJudgmentPanelClose = useCallback(() => {
    setJudgmentPanelOpen(false);
  }, []);

  // 打开判定面板（由 PhaseIndicator 的判定按钮调用）
  const handleOpenJudgmentPanel = useCallback(() => {
    setPublicBattleLogPanelOpen(false);
    setDesktopDebugLogOpen(false);
    setJudgmentPanelOpen(true);
  }, [setPublicBattleLogPanelOpen]);

  useEffect(() => {
    if (currentSubPhase === SubPhase.PERFORMANCE_JUDGMENT) {
      const timer = window.setTimeout(handleOpenJudgmentPanel, 0);
      return () => window.clearTimeout(timer);
    }
  }, [currentSubPhase, handleOpenJudgmentPanel]);

  useEffect(() => {
    if (!isJudgmentPanelRelevant && judgmentPanelOpen) {
      const timer = window.setTimeout(() => setJudgmentPanelOpen(false), 0);
      return () => window.clearTimeout(timer);
    }
  }, [isJudgmentPanelRelevant, judgmentPanelOpen]);

  const fieldChoiceKey =
    !isReadOnly && currentSubPhase === SubPhase.PERFORMANCE_JUDGMENT
      ? fieldChoicePanelKey(
          activeEffect,
          activeEffectSource?.cardCode ?? activeEffect?.sourceCardDisplayCode
        )
      : undefined;
  useEffect(() => {
    if (!fieldChoiceKey) return;
    const timer = window.setTimeout(handleJudgmentPanelClose, 0);
    return () => window.clearTimeout(timer);
  }, [fieldChoiceKey, handleJudgmentPanelClose]);

  useEffect(() => {
    if (!isMobileBattlefield || !mobileJudgmentPanelCloseRequestKey) return;
    const timer = window.setTimeout(() => setJudgmentPanelOpen(false), 0);
    return () => window.clearTimeout(timer);
  }, [isMobileBattlefield, mobileJudgmentPanelCloseRequestKey]);

  useEffect(() => {
    if (!isMobileBattlefield && mobilePanel) {
      const timer = window.setTimeout(() => setMobilePanel(null), 0);
      return () => window.clearTimeout(timer);
    }
  }, [isMobileBattlefield, mobilePanel]);

  useEffect(() => {
    if (!isMobileBattlefield || !mobileBattlefieldFocusTarget) return;
    const timer = window.setTimeout(
      () => setMobilePanel(mobileBattlefieldFocusTarget === 'OPPONENT' ? 'opponent' : null),
      0
    );
    return () => window.clearTimeout(timer);
  }, [isMobileBattlefield, mobileBattlefieldFocusKey, mobileBattlefieldFocusTarget]);

  useEffect(() => {
    if (!canShowDebugLog && mobilePanel === 'log') {
      const timer = window.setTimeout(() => setMobilePanel(null), 0);
      return () => window.clearTimeout(timer);
    }
  }, [canShowDebugLog, mobilePanel]);

  useEffect(() => {
    if (!canShowPublicBattleLog && mobilePanel === 'publicLog') {
      const timer = window.setTimeout(() => setMobilePanel(null), 0);
      return () => window.clearTimeout(timer);
    }
  }, [canShowPublicBattleLog, mobilePanel]);

  useEffect(() => {
    if (!isMobileBattlefield) {
      return;
    }
    setPublicBattleLogPanelOpen(mobilePanel === 'publicLog');
  }, [isMobileBattlefield, mobilePanel, setPublicBattleLogPanelOpen]);

  useEffect(() => {
    if (!isMobileBattlefield || !mobilePanel) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isMobileBattlefield, mobilePanel]);

  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    if (currentPhase === GamePhase.PERFORMANCE_PHASE && prevPhase !== GamePhase.PERFORMANCE_PHASE) {
      addLog('🎤 Live 表演开始!', 'phase');
    }
    prevPhaseRef.current = currentPhase;
  }, [currentPhase, addLog]);

  const isViewerWinnerInCurrentLive = viewerLiveWinner;
  const isResultAnimationWindow = matchView?.window?.windowType === 'RESULT_ANIMATION';
  const shouldShowWinnerAnimation =
    isResultAnimationWindow && isViewerWinnerInCurrentLive && canConfirmResultAnimationCommand;
  const liveResultAnimationKey =
    shouldShowWinnerAnimation && viewerSeat
      ? `${matchView?.matchId}:${viewerSeat}:${matchView?.turnCount}:${matchView?.activeSeat}`
      : null;
  const showResultVisuals = useWindowVisualEligibility(liveResultAnimationKey, !textOnly);

  const handleLiveAnimationComplete = useCallback(() => {
    if (isReadOnly) {
      return;
    }
    if (currentSubPhase !== SubPhase.RESULT_ANIMATION) {
      return;
    }
    confirmSubPhase(SubPhase.RESULT_ANIMATION);
  }, [confirmSubPhase, currentSubPhase, isReadOnly]);

  useResultWindowCompletion({
    visible: !entranceWaiting && !isReadOnly && shouldShowWinnerAnimation,
    autoComplete: resultAnimationAutoComplete,
    windowKey: liveResultAnimationKey,
    onComplete: handleLiveAnimationComplete,
  });

  const handleBattlefieldBackgroundClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (!selectedCardId) {
        return;
      }

      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        target?.closest(
          '[data-card-id], [data-zone-id], button, input, textarea, select, a, [role="button"]'
        )
      ) {
        return;
      }

      deselectCard();
    },
    [deselectCard, selectedCardId]
  );

  useEffect(() => {
    if (!selectedCardId) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        deselectCard();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deselectCard, selectedCardId]);

  const getBattleActionCommandTypes = useCallback((): readonly GameCommandType[] => {
    const commandTypes: GameCommandType[] = [];
    if (canPlayMemberToSlotCommand) commandTypes.push(GameCommandType.PLAY_MEMBER_TO_SLOT);
    if (canMoveMemberToSlotCommand) commandTypes.push(GameCommandType.MOVE_MEMBER_TO_SLOT);
    if (canAttachEnergyToMemberCommand) commandTypes.push(GameCommandType.ATTACH_ENERGY_TO_MEMBER);
    if (canSetLiveCardCommand) commandTypes.push(GameCommandType.SET_LIVE_CARD);
    if (canMovePublicCardToHandCommand) commandTypes.push(GameCommandType.MOVE_PUBLIC_CARD_TO_HAND);
    if (canMovePublicCardToWaitingRoomCommand) {
      commandTypes.push(GameCommandType.MOVE_PUBLIC_CARD_TO_WAITING_ROOM);
    }
    if (canMovePublicCardToEnergyDeckCommand) {
      commandTypes.push(GameCommandType.MOVE_PUBLIC_CARD_TO_ENERGY_DECK);
    }
    if (canMoveInspectedCardToZoneCommand && !isActiveEffectInspectionWindow) {
      commandTypes.push(GameCommandType.MOVE_INSPECTED_CARD_TO_ZONE);
    }
    if (canMoveInspectedCardToTopCommand && !isActiveEffectInspectionWindow) {
      commandTypes.push(GameCommandType.MOVE_INSPECTED_CARD_TO_TOP);
    }
    if (canMoveInspectedCardToBottomCommand && !isActiveEffectInspectionWindow) {
      commandTypes.push(GameCommandType.MOVE_INSPECTED_CARD_TO_BOTTOM);
    }
    if (canMoveResolutionCardToZoneCommand) {
      commandTypes.push(GameCommandType.MOVE_RESOLUTION_CARD_TO_ZONE);
    }
    if (canConfirmEffectCommand) commandTypes.push(GameCommandType.CONFIRM_EFFECT_STEP);
    return commandTypes;
  }, [
    canAttachEnergyToMemberCommand,
    canConfirmEffectCommand,
    canMoveInspectedCardToBottomCommand,
    canMoveInspectedCardToTopCommand,
    canMoveInspectedCardToZoneCommand,
    canMoveMemberToSlotCommand,
    canMovePublicCardToEnergyDeckCommand,
    canMovePublicCardToHandCommand,
    canMovePublicCardToWaitingRoomCommand,
    canMoveResolutionCardToZoneCommand,
    canPlayMemberToSlotCommand,
    canSetLiveCardCommand,
    isActiveEffectInspectionWindow,
  ]);

  const buildDragBattleActionIntents = useCallback(
    (cardId: string, fromZone: ZoneType) => {
      const memberSlots = viewerSeat
        ? MEMBER_SLOT_ORDER.map((slot) => ({
            seat: viewerSeat,
            slot,
            cardId: getSeatMemberSlotCardId(viewerSeat, slot),
            enteredStageThisTurn:
              getCardViewObject(getSeatMemberSlotCardId(viewerSeat, slot) ?? '')
                ?.enteredStageThisTurn === true,
          }))
        : [];

      const liveZoneCount = viewerSeat ? getZoneCardIds(`${viewerSeat}_LIVE_ZONE`).length : 0;

      return buildBattleActionIntents({
        sourceCardId: cardId,
        sourceZone: fromZone,
        sourceCardType: getKnownCardType(cardId),
        sourceSlot: getCardSlotPosition(cardId),
        currentPhase,
        currentSubPhase,
        actorSeat: viewerSeat,
        viewerSeat,
        sourceSeat: viewerSeat,
        surface: capabilities.surface,
        isReadOnly,
        availableCommandTypes: [
          ...getBattleActionCommandTypes(),
          ...(canUnsetLiveCardCommand &&
          isCardInCommandScope(GameCommandType.UNSET_LIVE_CARD, cardId)
            ? [GameCommandType.UNSET_LIVE_CARD]
            : []),
        ],
        manualOperationMode: matchView?.manualOperation?.mode,
        memberPlayHint: textOnly ? memberPlayHint : undefined,
        memberSlots,
        liveZoneCount,
        activeEffect,
        activeEffectCanConfirm: canConfirmActiveEffect,
      });
    },
    [
      activeEffect,
      canConfirmActiveEffect,
      canUnsetLiveCardCommand,
      capabilities.surface,
      currentPhase,
      currentSubPhase,
      getBattleActionCommandTypes,
      getCardViewObject,
      getCardSlotPosition,
      getKnownCardType,
      getSeatMemberSlotCardId,
      getZoneCardIds,
      isReadOnly,
      isCardInCommandScope,
      matchView?.manualOperation?.mode,
      memberPlayHint,
      textOnly,
      viewerSeat,
    ]
  );

  const buildDragBattleActionIntentCacheKey = useCallback(
    (cardId: string, fromZone: ZoneType): string =>
      [
        cardId,
        fromZone,
        playerViewState?.match.matchId ?? 'no-match',
        playerViewState?.match.seq ?? -1,
        activeEffect?.id ?? 'no-effect',
        currentPhase ?? 'no-phase',
        currentSubPhase,
        viewerSeat ?? 'no-viewer',
        capabilities.surface,
        isReadOnly ? 'readonly' : 'interactive',
      ].join('|'),
    [
      activeEffect?.id,
      capabilities.surface,
      currentPhase,
      currentSubPhase,
      isReadOnly,
      playerViewState?.match.matchId,
      playerViewState?.match.seq,
      viewerSeat,
    ]
  );

  const getDragBattleActionIntents = useCallback(
    (cardId: string, fromZone: ZoneType) => {
      const key = buildDragBattleActionIntentCacheKey(cardId, fromZone);
      const cached = dragBattleActionIntentCacheRef.current;
      if (cached?.key === key && cached.cardId === cardId && cached.fromZone === fromZone) {
        return cached.intents;
      }

      const intents = buildDragBattleActionIntents(cardId, fromZone);
      dragBattleActionIntentCacheRef.current = {
        key,
        cardId,
        fromZone,
        intents,
      };
      return intents;
    },
    [buildDragBattleActionIntentCacheKey, buildDragBattleActionIntents]
  );

  const executeBattleActionPayload = useCallback(
    (payload: Parameters<typeof executeBattleActionPayloadWithHandlers>[0]): boolean =>
      executeBattleActionPayloadWithHandlers(payload, {
        playMemberToSlot: requestPlayMember,
        moveMemberToSlot,
        attachEnergyToMember,
        setLiveCard,
        unsetLiveCard,
        movePublicCardToHand,
        movePublicCardToWaitingRoom,
        movePublicCardToEnergyDeck,
        moveInspectedCardToZone,
        moveInspectedCardToTop,
        moveInspectedCardToBottom,
        moveResolutionCardToZone,
        confirmEffectStep,
      }),
    [
      attachEnergyToMember,
      confirmEffectStep,
      moveInspectedCardToBottom,
      moveInspectedCardToTop,
      moveInspectedCardToZone,
      moveMemberToSlot,
      movePublicCardToEnergyDeck,
      movePublicCardToHand,
      movePublicCardToWaitingRoom,
      moveResolutionCardToZone,
      requestPlayMember,
      setLiveCard,
      unsetLiveCard,
    ]
  );

  // 拖拽开始处理
  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      if (isReadOnly) {
        clearDragInteractionState();
        return;
      }

      dragStartViewportSignatureRef.current = readBattleViewportSignature();
      dragViewportInvalidatedRef.current = false;
      const cardId = event.active.id as string;
      setActiveCardId(cardId);

      // 计算"推荐目标"高亮（只提示，不限制放置）
      const dragData = event.active.data.current as { fromZone?: ZoneType } | undefined;
      const fromZone = dragData?.fromZone;
      const resolvedFromZone = fromZone || findViewerCardZone(cardId);
      setActiveDragFromZone(resolvedFromZone ?? null);
      if (resolvedFromZone) {
        getDragBattleActionIntents(cardId, resolvedFromZone);
      } else {
        dragBattleActionIntentCacheRef.current = null;
      }

      const suggested: string[] = [];
      // Live 设置：推荐手牌 -> Live 区
      if (
        currentPhase === GamePhase.LIVE_SET_PHASE &&
        (currentSubPhase === SubPhase.LIVE_SET_FIRST_PLAYER ||
          currentSubPhase === SubPhase.LIVE_SET_SECOND_PLAYER) &&
        fromZone === ZoneType.HAND
      ) {
        suggested.push('live-zone');
      }
      if (
        currentPhase !== GamePhase.LIVE_SET_PHASE &&
        currentPhase !== null &&
        isOwnDeskFreeDragWindow(currentPhase, currentSubPhase) &&
        fromZone === ZoneType.HAND &&
        getKnownCardType(cardId) === CardType.LIVE
      ) {
        suggested.push('live-zone');
      }
      if (
        matchView?.window?.windowType === 'INSPECTION' &&
        !isActiveEffectInspectionWindow &&
        (fromZone === ZoneType.HAND || fromZone === ZoneType.WAITING_ROOM)
      ) {
        suggested.push('inspection-zone');
      }
      if (fromZone === ZoneType.INSPECTION_ZONE && !isActiveEffectInspectionWindow) {
        suggested.push(...INSPECTION_TARGET_IDS);
      }

      setDragHints(true, suggested);
      setBattleDragActionHint(null);
    },
    [
      currentPhase,
      currentSubPhase,
      clearDragInteractionState,
      isActiveEffectInspectionWindow,
      isReadOnly,
      matchView?.window?.windowType,
      setDragHints,
      setBattleDragActionHint,
      getKnownCardType,
      findViewerCardZone,
      getDragBattleActionIntents,
    ]
  );

  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      if (isReadOnly || dragViewportInvalidatedRef.current || !event.over) {
        setBattleDragActionHint(null);
        return;
      }

      const cardId = event.active.id as string;
      const targetId = event.over.id as string;
      const dragData = event.active.data.current as
        | {
            cardId: string;
            cardCode?: string;
            fromZone?: ZoneType;
          }
        | undefined;
      const specialTarget = resolveSpecialDragTarget(targetId);
      const parsedTarget =
        (!specialTarget ? parseZoneId(targetId) : null) ?? resolveCardDropTarget(targetId);
      const fromZone = dragData?.fromZone || findViewerCardZone(cardId);

      if (!fromZone) {
        setBattleDragActionHint(null);
        return;
      }

      if (fromZone === ZoneType.RESOLUTION_ZONE && specialTarget?.kind !== 'resolution') {
        setBattleDragActionHint(null);
        return;
      }

      const targetSlot = parsedTarget?.slotPosition;
      const targetOccupied =
        !!viewerSeat &&
        parsedTarget?.zoneType === ZoneType.MEMBER_SLOT &&
        !!targetSlot &&
        getSeatMemberSlotCardId(viewerSeat, targetSlot) !== null;
      const dragIntents = getDragBattleActionIntents(cardId, fromZone);
      const intentTarget = parsedTarget
        ? findEnabledBattleActionTargetForZoneDrop(dragIntents, parsedTarget.zoneType, targetSlot)
        : findEnabledBattleActionTargetByTargetId(dragIntents, targetId);
      if (intentTarget) {
        setBattleDragActionHint({
          label: intentTarget.target.label,
          detail: intentTarget.target.detail,
          tone: 'attempt',
          anchor: { targetId },
        });
        return;
      }
      const descriptor = getDragActionDescriptor({
        fromZone,
        toZone: parsedTarget?.zoneType,
        targetSlot,
        targetOccupied,
        cardType: getKnownCardType(cardId),
        currentPhase,
        specialTarget,
      });

      if (!descriptor) {
        setBattleDragActionHint(null);
        return;
      }

      setBattleDragActionHint({
        label: descriptor.label,
        detail: descriptor.detail,
        tone: descriptor.blocked ? 'blocked' : 'attempt',
        anchor: { targetId },
      });
    },
    [
      currentPhase,
      findViewerCardZone,
      getDragBattleActionIntents,
      getKnownCardType,
      getSeatMemberSlotCardId,
      isReadOnly,
      resolveCardDropTarget,
      setBattleDragActionHint,
      viewerSeat,
    ]
  );

  // 拖拽结束处理 - 统一处理所有区域间的拖拽
  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      const cardId = active.id as string;
      const dropTargetId = over ? String(over.id) : undefined;
      const dropInvalidatedByViewport = isBattleViewportInteractionInvalidated(
        dragStartViewportSignatureRef.current,
        readBattleViewportSignature(),
        dragViewportInvalidatedRef.current
      );
      if (!dropInvalidatedByViewport && over && active.data.current?.fromZone === ZoneType.HAND) {
        const preview = document.querySelector<HTMLElement>(
          '[data-battle-drag-card] [data-card-surface]'
        );
        if (preview)
          notifyBattleAnimationDragRelease(`obj_${cardId}`, preview.getBoundingClientRect());
      }
      clearDragInteractionState();

      if (isReadOnly) return;
      if (dropInvalidatedByViewport) {
        addLog('视口已变化，请重新拖拽', 'error');
        pushBattleFeedback({
          tone: 'error',
          label: '视口已变化',
          detail: '请重新拖拽',
          anchor: { targetId: dropTargetId, cardId },
        });
        return;
      }
      if (!over) return;

      const resolvedTargetId = String(over.id);
      const targetId = resolvedTargetId;
      const pushDropError = (label: string, detail?: string) => {
        addLog(detail ? `${label}: ${detail}` : label, 'error');
        pushBattleFeedback({
          tone: 'error',
          label,
          detail,
          anchor: { targetId: resolvedTargetId, cardId },
        });
      };

      // 获取拖拽数据中的来源区域信息
      const dragData = active.data.current as
        | {
            cardId: string;
            cardCode?: string;
            fromZone?: ZoneType;
          }
        | undefined;

      const specialTarget = resolveSpecialDragTarget(resolvedTargetId);

      // 解析目标区域
      const parsedTarget =
        (!specialTarget ? parseZoneId(resolvedTargetId) : null) ??
        resolveCardDropTarget(resolvedTargetId);
      if (!parsedTarget && !specialTarget) {
        // 无法识别的目标区域
        return;
      }

      // 获取来源区域（优先从拖拽数据获取，否则查找）
      const fromZone = dragData?.fromZone || findViewerCardZone(cardId);
      if (!fromZone) {
        pushDropError('无法确定卡牌来源区域');
        return;
      }

      if (fromZone === ZoneType.RESOLUTION_ZONE && specialTarget?.kind !== 'resolution') {
        pushDropError('判定区卡牌只能回手、弃置或回卡组顶');
        return;
      }

      const dragIntents = getDragBattleActionIntents(cardId, fromZone);
      const intentTarget = parsedTarget
        ? findEnabledBattleActionTargetForZoneDrop(
            dragIntents,
            parsedTarget.zoneType,
            parsedTarget.slotPosition
          )
        : findEnabledBattleActionTargetByTargetId(dragIntents, targetId);
      const payload = intentTarget?.target.commandPayload;
      if (payload && executeBattleActionPayload(payload)) {
        return;
      }

      // RULES 只执行上方已命中的语义 intent。后续 inspection、
      // Live Set 与各类区域移动都是 FREE 为兼容旧拖拽保留的 fallback。
      if (!canUseLegacyManualDropFallback(matchView?.manualOperation?.mode)) {
        return;
      }

      if (
        parsedTarget?.zoneType === ZoneType.INSPECTION_ZONE &&
        !isActiveEffectInspectionWindow &&
        (fromZone === ZoneType.HAND || fromZone === ZoneType.WAITING_ROOM)
      ) {
        const result = moveCardToInspection(cardId, fromZone);
        if (result.success) {
          addLog('卡牌移入检视区', 'action');
        }
        return;
      }

      if (fromZone === ZoneType.INSPECTION_ZONE) {
        if (isActiveEffectInspectionWindow) {
          pushDropError('当前检视由卡牌效果处理，请通过效果窗口确认');
          return;
        }
        if (parsedTarget?.zoneType === ZoneType.INSPECTION_ZONE) {
          const inspectionCardIds = viewerSeat
            ? getZoneCardIds(`${viewerSeat}_INSPECTION_ZONE`)
            : [];
          const targetIndex = inspectionCardIds.indexOf(targetId);
          if (targetIndex >= 0) {
            const result = reorderInspectedCard(cardId, targetIndex);
            if (result.success) {
              addLog(`调整检视顺序到位置 ${targetIndex + 1}`, 'action');
            }
          }
          return;
        }

        pushDropError('当前检视区拖拽未匹配可执行目标');
        return;
      }

      if (fromZone === ZoneType.RESOLUTION_ZONE) {
        pushDropError('当前解决区拖拽未匹配可执行目标');
        return;
      }

      if (!parsedTarget) {
        return;
      }

      const { zoneType: toZone, slotPosition: targetSlot } = parsedTarget;

      const cardType = getKnownCardType(cardId);
      const isLiveSetHandPlacement =
        currentPhase === GamePhase.LIVE_SET_PHASE &&
        fromZone === ZoneType.HAND &&
        toZone === ZoneType.LIVE_ZONE;

      // 能量牌移动限制（规则 4.5.5、10.5.4）
      if (cardType === CardType.ENERGY) {
        if (toZone === ZoneType.HAND) {
          pushDropError('能量牌不能移动到手牌');
          return;
        }
        if (toZone === ZoneType.LIVE_ZONE) {
          pushDropError('能量牌不能移动到 LIVE 区');
          return;
        }
        if (toZone === ZoneType.SUCCESS_ZONE) {
          pushDropError('能量牌不能移动到成功 LIVE 卡区');
          return;
        }
        if (toZone === ZoneType.WAITING_ROOM) {
          pushDropError('能量牌不能移动到休息室', '请移动到能量卡组');
          return;
        }
      }

      // LIVE卡移动限制：不能放入成员区和能量区和能量卡组
      if (cardType === CardType.LIVE) {
        if (toZone === ZoneType.MEMBER_SLOT) {
          pushDropError('LIVE 卡不能放入成员区');
          return;
        }
        if (toZone === ZoneType.ENERGY_ZONE) {
          pushDropError('LIVE 卡不能放入能量区');
          return;
        }
        if (toZone === ZoneType.ENERGY_DECK) {
          pushDropError('LIVE 卡不能放入能量卡组');
          return;
        }
      }

      if (toZone === ZoneType.SUCCESS_ZONE && cardType !== CardType.LIVE) {
        pushDropError('只有 LIVE 卡可以放入成功 Live 卡区');
        return;
      }

      if (toZone === ZoneType.LIVE_ZONE && cardType !== CardType.LIVE && !isLiveSetHandPlacement) {
        pushDropError('只有 LIVE 卡可以自由拖入 Live 区');
        return;
      }

      // 成员卡移动限制：不能放入能量区和能量卡组
      if (cardType === CardType.MEMBER) {
        if (
          currentPhase === GamePhase.MAIN_PHASE &&
          fromZone === ZoneType.HAND &&
          toZone === ZoneType.LIVE_ZONE
        ) {
          pushDropError('主要阶段不能把成员卡从手牌拖到 Live 区');
          return;
        }
        if (toZone === ZoneType.ENERGY_ZONE) {
          pushDropError('成员卡不能放入能量区');
          return;
        }
        if (toZone === ZoneType.ENERGY_DECK) {
          pushDropError('成员卡不能放入能量卡组');
          return;
        }
      }

      // Live 设置阶段：拖到 Live 区的一律视为"里侧放置"（规则 8.2），且可作为 Live 卡放置（不限制卡牌类型）
      // 这里必须走专门命令，确保 liveZone.cardStates 的 face 被正确设置为 FACE_DOWN。
      if (isLiveSetHandPlacement) {
        const result = setLiveCard(cardId, true);
        if (result.success) {
          addLog('放置 Live 卡: 手牌 → Live 区（里侧）', 'action');
        }
        return;
      }

      if (
        cardType === CardType.MEMBER &&
        fromZone === ZoneType.HAND &&
        toZone === ZoneType.MEMBER_SLOT &&
        targetSlot
      ) {
        const result = requestPlayMember(cardId, targetSlot);
        if (result.success) {
          addLog(`成员登场: 手牌 → ${targetSlot}`, 'action');
        }
        return;
      }

      if (fromZone === ZoneType.LIVE_ZONE && toZone === ZoneType.SUCCESS_ZONE) {
        const result =
          currentSubPhase === SubPhase.RESULT_SETTLEMENT
            ? selectSuccessCard(cardId)
            : moveTableCard(cardId, fromZone, toZone);
        if (result.success) {
          addLog('选择成功 Live 卡进入成功区', 'action');
        }
        return;
      }

      // 如果来源和目标相同，不执行移动
      if (fromZone === toZone) {
        // 特殊情况：成员槽位之间的移动需要检查具体槽位
        if (toZone === ZoneType.MEMBER_SLOT) {
          if (getCardSlotPosition(cardId) === targetSlot) {
            return;
          }
        } else {
          return; // 同一区域，不移动
        }
      }

      // 生成日志消息
      const zoneNames: Record<ZoneType, string> = {
        [ZoneType.HAND]: '手牌',
        [ZoneType.MAIN_DECK]: '主卡组',
        [ZoneType.ENERGY_DECK]: '能量卡组',
        [ZoneType.MEMBER_SLOT]: '成员区',
        [ZoneType.ENERGY_ZONE]: '能量区',
        [ZoneType.LIVE_ZONE]: 'Live 区',
        [ZoneType.SUCCESS_ZONE]: '成功区',
        [ZoneType.WAITING_ROOM]: '休息室',
        [ZoneType.EXILE_ZONE]: '除外区',
        [ZoneType.RESOLUTION_ZONE]: '解决区',
        [ZoneType.INSPECTION_ZONE]: '检视区',
      };

      // 找出来源槽位（当从成员区移动时，用于携带 energyBelow，规则 4.5.5.3）
      let sourceSlot: SlotPosition | undefined;
      if (fromZone === ZoneType.MEMBER_SLOT) {
        sourceSlot = getCardSlotPosition(cardId) ?? undefined;
      }

      if (cardType === CardType.ENERGY && toZone === ZoneType.MEMBER_SLOT && targetSlot) {
        const result = attachEnergyToMember(
          cardId,
          fromZone as ZoneType.MEMBER_SLOT | ZoneType.ENERGY_ZONE | ZoneType.ENERGY_DECK,
          targetSlot,
          sourceSlot
        );
        if (result.success) {
          addLog(`附着能量到成员槽位: ${targetSlot}`, 'action');
        }
        return;
      }

      if (
        fromZone === ZoneType.MEMBER_SLOT &&
        toZone === ZoneType.MEMBER_SLOT &&
        sourceSlot &&
        targetSlot
      ) {
        const result = moveMemberToSlot(cardId, sourceSlot, targetSlot);
        if (result.success) {
          addLog(`成员换位: ${sourceSlot} → ${targetSlot}`, 'action');
        }
        return;
      }

      if (
        fromZone === ZoneType.ENERGY_DECK &&
        toZone === ZoneType.ENERGY_ZONE &&
        viewerSeat &&
        getZoneCardIds(`${viewerSeat}_ENERGY_DECK`)[0] === cardId
      ) {
        const result = drawEnergyToZone(cardId);
        if (result.success) {
          addLog('放置能量: 能量卡组顶 → 能量区', 'action');
        }
        return;
      }

      if (
        fromZone === ZoneType.HAND ||
        fromZone === ZoneType.MAIN_DECK ||
        fromZone === ZoneType.ENERGY_DECK
      ) {
        if (
          toZone !== ZoneType.HAND &&
          toZone !== ZoneType.MAIN_DECK &&
          toZone !== ZoneType.ENERGY_DECK &&
          toZone !== ZoneType.MEMBER_SLOT &&
          toZone !== ZoneType.ENERGY_ZONE &&
          toZone !== ZoneType.LIVE_ZONE &&
          toZone !== ZoneType.SUCCESS_ZONE &&
          toZone !== ZoneType.WAITING_ROOM &&
          toZone !== ZoneType.EXILE_ZONE
        ) {
          pushDropError('当前落点不支持己方私有区拖拽');
          return;
        }

        const result = moveOwnedCardToZone(cardId, fromZone, toZone, {
          targetSlot,
          position:
            toZone === ZoneType.MAIN_DECK || toZone === ZoneType.ENERGY_DECK ? 'TOP' : undefined,
        });
        if (result.success) {
          addLog(
            fromZone === ZoneType.HAND && toZone === ZoneType.LIVE_ZONE
              ? '自由放置 Live 卡: 手牌 → Live 区（正面）'
              : `己方卡牌移动: ${fromZone} → ${toZone}`,
            'action'
          );
        }
        return;
      }

      if (
        toZone === ZoneType.HAND &&
        (fromZone === ZoneType.MEMBER_SLOT ||
          fromZone === ZoneType.LIVE_ZONE ||
          fromZone === ZoneType.SUCCESS_ZONE ||
          fromZone === ZoneType.WAITING_ROOM)
      ) {
        const result = movePublicCardToHand(
          cardId,
          fromZone,
          fromZone === ZoneType.MEMBER_SLOT ? sourceSlot : undefined
        );
        if (result.success) {
          addLog(`公开区卡牌回手: ${fromZone}`, 'action');
        }
        return;
      }

      if (fromZone === ZoneType.ENERGY_ZONE && toZone === ZoneType.ENERGY_DECK) {
        const result = movePublicCardToEnergyDeck(cardId, ZoneType.ENERGY_ZONE);
        if (result.success) {
          addLog('公开能量回到能量卡组: ENERGY_ZONE → ENERGY_DECK', 'action');
        }
        return;
      }

      if (
        toZone === ZoneType.WAITING_ROOM &&
        (fromZone === ZoneType.MEMBER_SLOT ||
          fromZone === ZoneType.LIVE_ZONE ||
          fromZone === ZoneType.SUCCESS_ZONE)
      ) {
        const result = movePublicCardToWaitingRoom(
          cardId,
          fromZone,
          fromZone === ZoneType.MEMBER_SLOT ? sourceSlot : undefined
        );
        if (result.success) {
          addLog(`公开区卡牌进入休息室: ${fromZone}`, 'action');
        }
        return;
      }

      // 休息室成员卡拖到成员槽位仍走普通成员区移动规则；memberBelow 只由卡效创建。
      if (
        fromZone === ZoneType.WAITING_ROOM &&
        toZone === ZoneType.MEMBER_SLOT &&
        targetSlot &&
        cardType === CardType.MEMBER
      ) {
        const result = moveTableCard(cardId, fromZone, toZone, {
          targetSlot,
          sourceSlot,
        });
        if (result.success) {
          addLog(`休息室成员卡移动: ${fromZone} → ${toZone}`, 'action');
        }
        return;
      }

      // 执行移动
      const result = moveTableCard(cardId, fromZone, toZone, {
        targetSlot,
        sourceSlot,
        position: 'TOP', // 默认放到顶部（卡组时）
      });

      if (result.success) {
        const fromName = zoneNames[fromZone] || fromZone;
        const toName = zoneNames[toZone] || toZone;
        addLog(`移动卡牌: ${fromName} → ${toName}`, 'action');
      }
    },
    [
      requestPlayMember,
      moveTableCard,
      moveMemberToSlot,
      attachEnergyToMember,
      selectSuccessCard,
      movePublicCardToWaitingRoom,
      movePublicCardToHand,
      movePublicCardToEnergyDeck,
      moveOwnedCardToZone,
      moveCardToInspection,
      reorderInspectedCard,
      drawEnergyToZone,
      setLiveCard,
      addLog,
      clearDragInteractionState,
      pushBattleFeedback,
      viewerSeat,
      getZoneCardIds,
      currentPhase,
      currentSubPhase,
      executeBattleActionPayload,
      findViewerCardZone,
      getDragBattleActionIntents,
      getKnownCardType,
      resolveCardDropTarget,
      getCardSlotPosition,
      isActiveEffectInspectionWindow,
      isReadOnly,
      matchView?.manualOperation?.mode,
    ]
  );

  // 获取当前拖拽中的卡牌实例
  const activeCard = activeCardId ? getVisibleCardPresentation(activeCardId) : null;
  return {
    matchView,
    viewerSeat,
    currentPhase,
    playerViewState,
    entranceWaiting,
    canShowPublicBattleLog,
    publicLogOpen,
    canShowDebugLog,
    desktopDebugLogOpen,
    judgmentPanelVisible,
    isJudgmentPanelRelevant,
    judgmentPanelOpen,
    activeSeat,
    capabilities,
    onLeaveLocalGame,
    onRestartGame,
    getPlayerIdentityForSeat,
    currentSubPhase,
    currentTurnCount,
    publicLogUnreadCount,
    publicLogCount,
    logCount,
    canShowUndo,
    pendingManualOperationRequest,
    manualOperation,
    freePlayEnabled,
    setMobilePanel,
    setViewingPlayer,
    handleOpenJudgmentPanel,
    overwriteChoice,
    getVisibleCardPresentation,
    getSeatMemberSlotCardId,
    activeMemberPlayOptionSelection,
    activeMemberPlayOption,
    setMemberPlayOptionSelection,
    selectedCardPresentation,
    memberPlaySelectedSlots,
    handleSelectMemberPlayOptionSlot,
    canConfirmMemberPlayOption,
    handleConfirmMemberPlayOption,
    showSuccessLiveSelectionModal,
    successLiveSelectionCollapsed,
    successLiveSelectionCardIds,
    setSuccessLiveSelectionCollapsed,
    setHoveredCard,
    selectSuccessCard,
    successLiveSelection,
    skipSuccessLiveSelection,
    isActiveEffectUiSuspended,
    activeEffect,
    activeEffectCollapsed,
    activeEffectTitle,
    isActiveEffectOrderSelectionWindow,
    activeEffectDescription,
    activeEffectInspectionCount,
    setActiveEffectCollapsed,
    activeEffectBadgeLabel,
    showActiveEffectChoicePanel,
    activeEffectChoice,
    normalizedActiveEffectChoiceSelection,
    canConfirmActiveEffect,
    isPublicEffectChoiceAutoAdvance,
    activeEffectUsesCardOptionSelection,
    activeEffectSelectedCardId,
    activeEffectUsesOptionDraft,
    activeEffectSelectedOptionId,
    setActiveEffectOptionSelection,
    canConfirmActiveEffectChoice,
    confirmEffectChoice,
    setActiveEffectChoiceSelection,
    confirmEffectStep,
    hasActiveEffectOriginalText,
    setActiveEffectOriginalTextExpanded,
    activeEffectOriginalTextExpanded,
    activeEffectOriginalTextCn,
    activeEffectOriginalTextJp,
    showOrdinaryActiveEffectControls,
    activeEffectStageFormation,
    stageFormationDraftSlots,
    selectedStageFormationCardId,
    handleStageFormationSlotClick,
    isPublicCardSelectionAutoAdvance,
    activeEffectSource,
    activeEffectSourceLabel,
    publicCardSelectionDisplayEntries,
    activeEffectRevealedCardIds,
    isPublicRevealAutoAdvance,
    publicRevealDisplayEntries,
    prefersReducedMotion,
    publicRevealDisplayKey,
    activeEffectSelectableCardIds,
    activeEffectSelectionLabel,
    activeEffectSelectableBadgeLabel,
    activeEffectSelectableObjectsFaceDown,
    activeEffectOrderedSelection,
    formatActiveEffectCardCompactLabel,
    isReadOnly,
    activeEffectUsesOrderedMultiSelect,
    activeEffectUsesImmediateOrderedSingleSelect,
    setActiveEffectOrderedSelection,
    activeEffectMaxSelectableCards,
    setActiveEffectSingleSelection,
    publicSelectionFallbackReady,
    canConfirmEffectCommand,
    autoAdvancePublicCardSelection,
    publicEffectChoiceFallbackReady,
    autoAdvancePublicEffectChoice,
    publicRevealFallbackReady,
    publicRevealEffectId,
    publicRevealAutoAdvanceAt,
    publicRevealGeneration,
    autoAdvancePublicReveal,
    showLegacyActiveEffectControls,
    handleConfirmStageFormation,
    activeEffectSelectableSlots,
    activeEffectSelectableOptions,
    activeEffectNumericInput,
    activeEffectNumberInput,
    setActiveEffectNumberInput,
    canConfirmActiveEffectNumber,
    activeEffectSelectedNumber,
    activeEffectMinSelectableCards,
    canConfirmOrderedEffectSelection,
    pendingSpecialMemberPlay,
    controlsPendingSpecialPlay,
    pendingSpecialPlayCandidateIds,
    specialPlayPaymentSelection,
    pendingSpecialPlayRequiredCount,
    handleToggleSpecialPlayPayment,
    cancelSpecialMemberPlay,
    confirmSpecialMemberPlay,
    pendingCostPayment,
    pendingCostSource,
    pendingCostEnergyIds,
    canConfirmCostPayment,
    confirmCostPayment,
    autoCostEnergyIds,
    mulliganPanelOpen,
    mulliganPanelVisible,
    mulliganSelectableCardIds,
    onMulliganSelectionChange,
    pendingUndoRequest,
    pendingUndoRequesterName,
    pendingUndoCanRespond,
    pendingUndoIsRequester,
    respondRemoteUndoRequest,
    pendingManualOperationRequesterName,
    pendingManualOperationIsRequester,
    respondManualOperationModeRequest,
    pendingManualOperationCanRespond,
    sensors,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    clearDragInteractionState,
    setBoardRoot,
    handleBattlefieldBackgroundClick,
    tableWallpaper,
    isMobileBattlefield,
    rankedStall,
    desktopHeaderActions,
    canShowDesktopPublicBattleLogButton,
    setDesktopDebugLogOpen,
    askMemberOverwrite,
    changeAskMemberOverwrite,
    canShowCardEntrance,
    battleEffectsEnabled,
    changeBattleEffectsEnabled,
    desktopWorkspaceRef,
    handleJudgmentPanelClose,
    canDockBattlePanel,
    boardRoot,
    mobileHeaderActions,
    mobilePanel,
    isInspectionZoneCollapsed,
    setInspectionZoneCollapsed,
    selectedHandCardActionCardId,
    selectedHandCardActions,
    handleSelectedHandCardAction,
    requestPlayMember,
    setFreePlayEnabled,
    undoLastStep,
    canUndoLastStep,
    undoButtonLabel,
    mobileUndoButtonLabel,
    headerOverlay,
    onShowHelp,
    mobileFloatingHeaderActions,
    shouldShowWinnerAnimation,
    showResultVisuals,
    isViewerWinnerInCurrentLive,
    viewerLiveScore,
    opponentLiveScore,
    viewerLiveWinner,
    opponentLiveWinner,
    isLiveDraw,
    liveResultAnimationKey,
    handleLiveAnimationComplete,
    activeCard,
    activeDragFromZone,
    activeCardId,
    textOnly,
    selectionDraftInvalidated,
    interactionContainer,
    attachInteractionSurface,
    entranceContainer,
    attachEntranceSurface,
    buildDragBattleActionIntents,
    executeBattleActionPayload,
  };
}

export const GameBoard = memo(function GameBoard(props: GameBoardProps) {
  return (
    <EffectLoadingProvider>
      <GameBoardContent {...props} />
    </EffectLoadingProvider>
  );
});

function GameBoardContent(props: GameBoardProps) {
  const [hextechAbilityInstanceId, setHextechAbilityInstanceId] = useState<string | null>(null);
  const {
    matchView,
    viewerSeat,
    currentPhase,
    playerViewState,
    entranceWaiting,
    canShowPublicBattleLog,
    publicLogOpen,
    canShowDebugLog,
    desktopDebugLogOpen,
    judgmentPanelVisible,
    isJudgmentPanelRelevant,
    judgmentPanelOpen,
    activeSeat,
    capabilities,
    onLeaveLocalGame,
    onRestartGame,
    getPlayerIdentityForSeat,
    currentSubPhase,
    currentTurnCount,
    publicLogUnreadCount,
    publicLogCount,
    logCount,
    canShowUndo,
    pendingManualOperationRequest,
    manualOperation,
    freePlayEnabled,
    setMobilePanel,
    setViewingPlayer,
    handleOpenJudgmentPanel,
    overwriteChoice,
    getVisibleCardPresentation,
    getSeatMemberSlotCardId,
    activeMemberPlayOptionSelection,
    activeMemberPlayOption,
    setMemberPlayOptionSelection,
    selectedCardPresentation,
    memberPlaySelectedSlots,
    handleSelectMemberPlayOptionSlot,
    canConfirmMemberPlayOption,
    handleConfirmMemberPlayOption,
    showSuccessLiveSelectionModal,
    successLiveSelectionCollapsed,
    successLiveSelectionCardIds,
    setSuccessLiveSelectionCollapsed,
    setHoveredCard,
    selectSuccessCard,
    successLiveSelection,
    skipSuccessLiveSelection,
    isActiveEffectUiSuspended,
    activeEffect,
    activeEffectCollapsed,
    activeEffectTitle,
    isActiveEffectOrderSelectionWindow,
    activeEffectDescription,
    activeEffectInspectionCount,
    setActiveEffectCollapsed,
    activeEffectBadgeLabel,
    showActiveEffectChoicePanel,
    activeEffectChoice,
    normalizedActiveEffectChoiceSelection,
    canConfirmActiveEffect,
    isPublicEffectChoiceAutoAdvance,
    activeEffectUsesCardOptionSelection,
    activeEffectSelectedCardId,
    activeEffectUsesOptionDraft,
    activeEffectSelectedOptionId,
    setActiveEffectOptionSelection,
    canConfirmActiveEffectChoice,
    confirmEffectChoice,
    setActiveEffectChoiceSelection,
    confirmEffectStep,
    hasActiveEffectOriginalText,
    setActiveEffectOriginalTextExpanded,
    activeEffectOriginalTextExpanded,
    activeEffectOriginalTextCn,
    activeEffectOriginalTextJp,
    showOrdinaryActiveEffectControls,
    activeEffectStageFormation,
    stageFormationDraftSlots,
    selectedStageFormationCardId,
    handleStageFormationSlotClick,
    isPublicCardSelectionAutoAdvance,
    activeEffectSource,
    activeEffectSourceLabel,
    publicCardSelectionDisplayEntries,
    activeEffectRevealedCardIds,
    isPublicRevealAutoAdvance,
    publicRevealDisplayEntries,
    prefersReducedMotion,
    publicRevealDisplayKey,
    activeEffectSelectableCardIds,
    activeEffectSelectionLabel,
    activeEffectSelectableBadgeLabel,
    activeEffectSelectableObjectsFaceDown,
    activeEffectOrderedSelection,
    formatActiveEffectCardCompactLabel,
    isReadOnly,
    activeEffectUsesOrderedMultiSelect,
    activeEffectUsesImmediateOrderedSingleSelect,
    setActiveEffectOrderedSelection,
    activeEffectMaxSelectableCards,
    setActiveEffectSingleSelection,
    publicSelectionFallbackReady,
    canConfirmEffectCommand,
    autoAdvancePublicCardSelection,
    publicEffectChoiceFallbackReady,
    autoAdvancePublicEffectChoice,
    publicRevealFallbackReady,
    publicRevealEffectId,
    publicRevealAutoAdvanceAt,
    publicRevealGeneration,
    autoAdvancePublicReveal,
    showLegacyActiveEffectControls,
    handleConfirmStageFormation,
    activeEffectSelectableSlots,
    activeEffectSelectableOptions,
    activeEffectNumericInput,
    activeEffectNumberInput,
    setActiveEffectNumberInput,
    canConfirmActiveEffectNumber,
    activeEffectSelectedNumber,
    activeEffectMinSelectableCards,
    canConfirmOrderedEffectSelection,
    pendingSpecialMemberPlay,
    controlsPendingSpecialPlay,
    pendingSpecialPlayCandidateIds,
    specialPlayPaymentSelection,
    pendingSpecialPlayRequiredCount,
    handleToggleSpecialPlayPayment,
    cancelSpecialMemberPlay,
    confirmSpecialMemberPlay,
    pendingCostPayment,
    pendingCostSource,
    pendingCostEnergyIds,
    canConfirmCostPayment,
    confirmCostPayment,
    autoCostEnergyIds,
    mulliganPanelOpen,
    mulliganPanelVisible,
    mulliganSelectableCardIds,
    onMulliganSelectionChange,
    pendingUndoRequest,
    pendingUndoRequesterName,
    pendingUndoCanRespond,
    pendingUndoIsRequester,
    respondRemoteUndoRequest,
    pendingManualOperationRequesterName,
    pendingManualOperationIsRequester,
    respondManualOperationModeRequest,
    pendingManualOperationCanRespond,
    sensors,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    clearDragInteractionState,
    setBoardRoot,
    handleBattlefieldBackgroundClick,
    tableWallpaper,
    isMobileBattlefield,
    rankedStall,
    desktopHeaderActions,
    canShowDesktopPublicBattleLogButton,
    setDesktopDebugLogOpen,
    askMemberOverwrite,
    changeAskMemberOverwrite,
    canShowCardEntrance,
    battleEffectsEnabled,
    changeBattleEffectsEnabled,
    desktopWorkspaceRef,
    handleJudgmentPanelClose,
    canDockBattlePanel,
    boardRoot,
    mobileHeaderActions,
    mobilePanel,
    isInspectionZoneCollapsed,
    setInspectionZoneCollapsed,
    selectedHandCardActionCardId,
    selectedHandCardActions,
    handleSelectedHandCardAction,
    requestPlayMember,
    setFreePlayEnabled,
    undoLastStep,
    canUndoLastStep,
    undoButtonLabel,
    mobileUndoButtonLabel,
    headerOverlay,
    onShowHelp,
    mobileFloatingHeaderActions,
    shouldShowWinnerAnimation,
    showResultVisuals,
    isViewerWinnerInCurrentLive,
    viewerLiveScore,
    opponentLiveScore,
    viewerLiveWinner,
    opponentLiveWinner,
    isLiveDraw,
    liveResultAnimationKey,
    handleLiveAnimationComplete,
    activeCard,
    activeDragFromZone,
    activeCardId,
    textOnly,
    selectionDraftInvalidated,
    interactionContainer,
    attachInteractionSurface,
    entranceContainer,
    attachEntranceSurface,
    buildDragBattleActionIntents,
    executeBattleActionPayload,
  } = useBattleInteractionController(props);
  const bp8Enabled =
    !textOnly && battleEffectsEnabled && canShowCardEntrance && !prefersReducedMotion;
  const rinCheer = useBp8FieldEffects(boardRoot, bp8Enabled);

  if (!matchView) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-slate-400">游戏未开始</div>
      </div>
    );
  }

  if (!viewerSeat || !currentPhase || !playerViewState) {
    return null;
  }

  const showAiRecoveryDecor =
    !textOnly && battleEffectsEnabled && canShowCardEntrance && isAiRecoveryEffect(playerViewState);
  // Keep the existing chooser clear of the drawer after the flip. On mobile
  // the drawer makes the table inert, so reopen it after the selection.
  const choosingGrant =
    bp8Enabled &&
    !isActiveEffectUiSuspended &&
    !activeEffectCollapsed &&
    isRinYoshikoChoice(playerViewState);
  const selfSeat: Seat = viewerSeat;
  const showDesktopPublicLog = !entranceWaiting && canShowPublicBattleLog && publicLogOpen;
  const showDesktopDebugLog = canShowDebugLog && desktopDebugLogOpen;
  const showDesktopJudgment =
    !entranceWaiting &&
    judgmentPanelVisible &&
    isJudgmentPanelRelevant &&
    judgmentPanelOpen &&
    !showDesktopPublicLog &&
    !showDesktopDebugLog;
  const opponentSeat: Seat = selfSeat === 'FIRST' ? 'SECOND' : 'FIRST';
  const resolvedActiveSeat = activeSeat ?? selfSeat;
  const isSolitaire = capabilities.isSolitairePresentation;
  const canShowBattleLeaveButton =
    capabilities.surface === 'LOCAL_DEBUG' ||
    capabilities.surface === 'SOLITAIRE' ||
    capabilities.surface === 'REMOTE_DEBUG' ||
    capabilities.surface === 'TUTORIAL';
  const showLeaveLocalGameButton = canShowBattleLeaveButton && Boolean(onLeaveLocalGame);
  const showRestartGameButton = capabilities.canRestart && Boolean(onRestartGame);
  const leaveLocalGameButtonTitle =
    capabilities.surface === 'TUTORIAL'
      ? '退出新手教程'
      : capabilities.surface === 'REMOTE_DEBUG'
        ? '退出联机调试房间'
        : isSolitaire
          ? '退出对墙打房间'
          : '退出调试房间';
  const selfIdentity = getPlayerIdentityForSeat(selfSeat);
  const opponentIdentity = getPlayerIdentityForSeat(opponentSeat);
  const selfHandCount = playerViewState.table.zones[`${selfSeat}_HAND`]?.count ?? 0;
  const opponentHandCount = playerViewState.table.zones[`${opponentSeat}_HAND`]?.count ?? 0;
  const phaseInfo = getPhaseConfig(currentPhase)?.display;
  const subPhaseInfo =
    currentSubPhase !== SubPhase.NONE ? getSubPhaseConfig(currentSubPhase)?.display : null;
  const showMobileFreePlay = capabilities.showFreePlayControl;
  const primaryMobileLogPanel: MobileBattlePanel | null = canShowPublicBattleLog
    ? 'publicLog'
    : canShowDebugLog
      ? 'log'
      : null;
  const primaryMobileLogCount = canShowPublicBattleLog ? publicLogUnreadCount : logCount;
  const primaryMobileLogBadge =
    primaryMobileLogCount > 99 ? '99+' : primaryMobileLogCount.toString();
  const showMobilePanel =
    mobilePanel &&
    (!entranceWaiting || (mobilePanel === 'opponent' && tracksOpponentCards(playerViewState)));
  const mobilePanelTitle =
    mobilePanel === 'opponent' ? '对手战场' : mobilePanel === 'publicLog' ? '对局日志' : '调试日志';
  const mobileActionCount =
    2 + (primaryMobileLogPanel ? 1 : 0) + (showMobileFreePlay ? 1 : 0) + (canShowUndo ? 1 : 0);
  const mobileActionGridClass =
    mobileActionCount >= 5
      ? 'grid-cols-5'
      : mobileActionCount === 4
        ? 'grid-cols-4'
        : mobileActionCount === 3
          ? 'grid-cols-3'
          : 'grid-cols-2';
  const freePlayControlTitle = pendingManualOperationRequest
    ? '正在等待自由模式请求回应'
    : manualOperation && !manualOperation.canSwitchNow
      ? (manualOperation.disabledReason ?? '当前不能切换操作模式')
      : freePlayEnabled
        ? '点击恢复规则模式'
        : capabilities.surface === 'ONLINE'
          ? '开启自由模式需要对方同意'
          : '点击开启自由模式';
  const manualOperationSwitchDisabled =
    !!pendingManualOperationRequest || manualOperation?.canSwitchNow === false;
  const handleMobileOpponentAction = () => {
    if (capabilities.canSwitchPerspective && opponentIdentity) {
      setMobilePanel(null);
      setViewingPlayer(opponentIdentity.id);
      return;
    }
    setMobilePanel('opponent');
  };
  const handleMobilePerspectiveSelect = (seat: Seat) => {
    const identity = getPlayerIdentityForSeat(seat);
    if (!capabilities.canSwitchPerspective || !identity) {
      return;
    }
    setMobilePanel(null);
    setViewingPlayer(identity.id);
  };

  const handleActiveEffectCardSelect = (cardId: string) => {
    if (!activeEffect || !canConfirmActiveEffect || isReadOnly) return;
    setHoveredCard(null);
    if (activeEffectUsesOrderedMultiSelect) {
      if (activeEffectUsesImmediateOrderedSingleSelect) {
        confirmEffectStep(activeEffect.id, undefined, undefined, undefined, undefined, [cardId]);
        return;
      }
      setActiveEffectOrderedSelection((current) => {
        const currentSelectable = current.filter((selectedId) =>
          activeEffectSelectableCardIds.includes(selectedId)
        );
        if (currentSelectable.includes(cardId)) {
          return currentSelectable.filter((selectedId) => selectedId !== cardId);
        }
        if (currentSelectable.length >= activeEffectMaxSelectableCards) {
          return currentSelectable;
        }
        return [...currentSelectable, cardId];
      });
      return;
    }
    if (activeEffectUsesCardOptionSelection) {
      setActiveEffectSingleSelection((current) => (current === cardId ? null : cardId));
      return;
    }
    confirmEffectStep(activeEffect.id, cardId);
  };

  const showActiveEffectCardSelection =
    showOrdinaryActiveEffectControls && activeEffectSelectableCardIds.length > 0;
  const showEnergyFirst =
    !textOnly &&
    isPublicRevealAutoAdvance &&
    isSetsushizuEffect(activeEffect) &&
    activeEffectRevealedCardIds.length > 0;
  const fieldReveal =
    !textOnly && battleEffectsEnabled && canShowCardEntrance && !prefersReducedMotion
      ? publicFieldReveal(activeEffect, activeEffectSource?.cardCode ?? activeEffect?.sourceCardDisplayCode)
      : undefined;
  const serasPhase = getSerasInspectionPhase(
    activeEffect,
    activeEffectSource?.cardCode ?? activeEffect?.sourceCardDisplayCode,
    !textOnly && battleEffectsEnabled && canShowCardEntrance
  );
  const serasCardIds =
    serasPhase === 'reveal'
      ? activeEffectRevealedCardIds
      : (activeEffect?.inspectionObjectIds ?? []).map((id) => id.replace(/^obj_/, ''));
  const serasRevealReceipt = useMemo(
    () => ({
      time: performance.now(),
      remaining: activeEffect?.publicRevealAutoAdvanceAfterMs,
    }),
    [publicRevealDisplayKey, activeEffect?.publicRevealAutoAdvanceAfterMs]
  );
  const activeEffectStepLabel =
    serasPhase === 'inspection' && !canConfirmActiveEffect
      ? '对方正在检视卡组顶的卡牌'
      : showActiveEffectCardSelection
        ? activeEffectSelectionLabel
        : showOrdinaryActiveEffectControls
          ? (activeEffect?.selectionLabel ?? activeEffect?.stepText)
          : activeEffect?.stepText;
  const activeEffectChoiceProgress =
    activeEffectChoice?.mode === 'MULTI' && showOrdinaryActiveEffectControls
      ? `${showActiveEffectCardSelection ? '效果' : '已选'} ${normalizedActiveEffectChoiceSelection.length} / ${activeEffectChoice.maxSelections}${
          activeEffectChoice.minSelections > 0 &&
          activeEffectChoice.minSelections !== activeEffectChoice.maxSelections
            ? `｜至少 ${activeEffectChoice.minSelections}`
            : ''
        }`
      : null;
  const activeEffectStepProgress = isActiveEffectOrderSelectionWindow
    ? null
    : [
        showActiveEffectCardSelection ? activeEffectSelectableBadgeLabel : null,
        activeEffectChoiceProgress,
      ]
        .filter(Boolean)
        .join(' · ');
  const activeEffectCardClickSubmits =
    showActiveEffectCardSelection &&
    canConfirmActiveEffect &&
    (activeEffectUsesImmediateOrderedSingleSelect ||
      (!activeEffectUsesOrderedMultiSelect && !activeEffectUsesCardOptionSelection));

  const interactionPanels = (
    <>
      {textOnly && selectionDraftInvalidated && (
        <p role="status">候选已更新，失效选择已移除，请核对后重新确认。</p>
      )}
      {/* 阶段指示器 */}
      <PhaseIndicator
        phase={currentPhase}
        turnNumber={currentTurnCount ?? matchView.turnCount}
        onOpenJudgment={handleOpenJudgmentPanel}
      />

      {overwriteChoice.selection && (
        <MemberOverwriteDialog
          cardLabel={(() => {
            const card = getVisibleCardPresentation(overwriteChoice.selection.cardId);
            return card ? formatCardCompactLabel(card.cardData as AnyCardData) : '成员登场';
          })()}
          choices={overwriteChoice.selection.choices}
          onChoose={overwriteChoice.choose}
          onCancel={overwriteChoice.cancel}
        />
      )}

      {activeMemberPlayOptionSelection && activeMemberPlayOption && (
        <MemberPlayOptionDialog
          option={activeMemberPlayOption}
          cardLabel={
            selectedCardPresentation
              ? formatCardCompactLabel(selectedCardPresentation.cardData as AnyCardData)
              : '成员登场'
          }
          slots={MEMBER_SLOT_ORDER.map((slot) => {
            const cardId = getSeatMemberSlotCardId(viewerSeat, slot);
            const card = cardId ? getVisibleCardPresentation(cardId) : null;
            return {
              slot,
              label: MEMBER_SLOT_LABELS[slot],
              card,
              cardLabel: card ? formatCardCompactLabel(card.cardData as AnyCardData) : '空位',
            };
          })}
          selectedSlots={memberPlaySelectedSlots}
          canConfirm={canConfirmMemberPlayOption}
          onSelectSlot={handleSelectMemberPlayOptionSlot}
          onConfirm={handleConfirmMemberPlayOption}
          onCancel={() => setMemberPlayOptionSelection(null)}
        />
      )}

      {!entranceWaiting && showSuccessLiveSelectionModal && successLiveSelectionCollapsed && (
        <div
          data-battle-animation-ignore="true"
          data-battle-ui-anchor={BATTLE_UI_ANCHORS.SUCCESS_LIVE_SELECTION}
          className="pointer-events-auto fixed bottom-[var(--battle-mobile-overlay-bottom)] left-4 right-4 z-[94] rounded-lg border border-[var(--border-active)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_96%,transparent)] p-3 text-[var(--text-primary)] shadow-[var(--shadow-lg)] backdrop-blur-xl sm:left-auto sm:w-[min(420px,calc(100vw-2rem))] md:bottom-20"
        >
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-[var(--accent-primary)]">
                成功 LIVE
              </div>
              <div className="mt-0.5 truncate text-sm font-semibold">
                选择要放置入成功 LIVE 区的卡牌
              </div>
              <div className="mt-1 line-clamp-1 text-xs text-[var(--text-secondary)]">
                {successLiveSelectionCardIds.length} 张候选
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSuccessLiveSelectionCollapsed(false)}
              className="button-primary inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 px-3 text-xs font-semibold"
            >
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
              展开
            </button>
          </div>
        </div>
      )}

      {!entranceWaiting && showSuccessLiveSelectionModal && !successLiveSelectionCollapsed && (
        <div
          data-battle-animation-ignore="true"
          className="pointer-events-none fixed inset-x-2 bottom-[var(--battle-mobile-overlay-bottom)] top-[max(0.75rem,env(safe-area-inset-top))] z-[94] flex items-end justify-center md:left-1/2 md:right-auto md:top-1/2 md:bottom-auto md:w-[min(94vw,760px)] md:-translate-x-1/2 md:-translate-y-1/2"
        >
          <div
            data-battle-ui-anchor={BATTLE_UI_ANCHORS.SUCCESS_LIVE_SELECTION}
            className="battle-overlay-surface pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-lg border border-[var(--border-active)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-lg)] md:max-h-[88vh]"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-subtle)] p-3">
              <div>
                <div className="text-[11px] font-semibold text-[var(--accent-primary)]">
                  成功 LIVE
                </div>
                <div className="mt-1 text-sm font-semibold">选择要放置入成功 LIVE 区的卡牌</div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  点击卡牌即放置入成功 LIVE 卡区
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSuccessLiveSelectionCollapsed(true)}
                className="button-secondary inline-flex min-h-8 shrink-0 items-center justify-center gap-1.5 px-2 text-xs font-semibold"
              >
                <EyeOff className="h-4 w-4" aria-hidden="true" />
                隐藏
              </button>
            </div>
            <div
              data-battle-ui-anchor={BATTLE_UI_ANCHORS.SUCCESS_LIVE_CANDIDATES}
              className={
                textOnly
                  ? 'excel-candidate-surface'
                  : 'touch-scroll cute-scrollbar min-h-0 overflow-y-auto p-3'
              }
            >
              {textOnly ? (
                <ExcelCandidateTable
                  label="成功 LIVE 候选卡牌"
                  candidates={successLiveSelectionCardIds.map((cardId) => {
                    const card = selectExcelCard(playerViewState, `obj_${cardId}`);
                    return { id: cardId, card, disabled: !card || isReadOnly };
                  })}
                  onSelect={(cardId) => {
                    setHoveredCard(null);
                    selectSuccessCard(cardId);
                  }}
                />
              ) : (
                <BattleCardCandidateGrid
                  label="成功 LIVE 候选卡牌"
                  candidates={successLiveSelectionCardIds.map((cardId) => {
                    const presentation = getVisibleCardPresentation(cardId);
                    return {
                      id: cardId,
                      presentation,
                      label: presentation
                        ? formatCardCompactLabel(presentation.cardData as AnyCardData)
                        : '不可见',
                      disabled: isReadOnly,
                    };
                  })}
                  onSelect={(cardId) => {
                    setHoveredCard(null);
                    selectSuccessCard(cardId);
                  }}
                />
              )}
            </div>
            {successLiveSelection?.canSkipToWaitingRoom === true && (
              <div className="flex shrink-0 justify-end border-t border-[var(--border-subtle)] p-3">
                <button
                  type="button"
                  onClick={() => skipSuccessLiveSelection()}
                  className="button-secondary inline-flex min-h-9 items-center justify-center gap-1.5 px-3 text-xs font-semibold"
                >
                  <DoorOpen className="h-4 w-4" aria-hidden="true" />
                  全部放置入休息室
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {!isActiveEffectUiSuspended && activeEffect && activeEffectCollapsed && (
        <div
          data-battle-animation-ignore="true"
          className="pointer-events-auto fixed bottom-[var(--battle-mobile-overlay-bottom)] left-4 right-4 z-[95] rounded-lg border border-[var(--border-active)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_96%,transparent)] p-3 text-[var(--text-primary)] shadow-[var(--shadow-lg)] backdrop-blur-xl sm:left-auto sm:w-[min(420px,calc(100vw-2rem))] md:bottom-20"
        >
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-[var(--accent-primary)]">处理中</div>
              <div className="mt-0.5 truncate text-sm font-semibold">{activeEffectTitle}</div>
              <div className="mt-1 line-clamp-1 text-xs text-[var(--text-secondary)]">
                {isActiveEffectOrderSelectionWindow
                  ? activeEffectDescription
                  : activeEffectInspectionCount > 0
                    ? `检视区 ${activeEffectInspectionCount} 张 / ${activeEffect.stepText}`
                    : activeEffect.stepText}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveEffectCollapsed(false)}
              className="button-primary inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 px-3 text-xs font-semibold"
            >
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
              展开效果
            </button>
          </div>
        </div>
      )}

      {!isActiveEffectUiSuspended && activeEffect && !activeEffectCollapsed && (
        <div
          data-battle-animation-ignore="true"
          data-rin-grant-choice={
            (!isMobileBattlefield && choosingGrant && showDesktopJudgment) || undefined
          }
          className="pointer-events-none fixed inset-x-2 bottom-[var(--battle-mobile-overlay-bottom)] top-[max(0.75rem,env(safe-area-inset-top))] z-[95] flex items-end justify-center sm:inset-x-4 md:left-1/2 md:right-auto md:top-1/2 md:bottom-auto md:w-[min(94vw,900px)] md:-translate-x-1/2 md:-translate-y-1/2"
        >
          <motion.div
            key={serasPhase ? `${matchView.matchId}:${activeEffect.id}` : undefined}
            data-battle-ui-anchor={BATTLE_UI_ANCHORS.ACTIVE_EFFECT_PANEL}
            data-seras-phase={serasPhase ?? undefined}
            data-ai-recovery-panel={showAiRecoveryDecor || undefined}
            data-reduced={prefersReducedMotion}
            style={
              serasPhase
                ? ({
                    '--seras-reveal-offset': `-${getSerasRevealElapsed((serasRevealReceipt.remaining ?? 0) - (performance.now() - serasRevealReceipt.time))}ms`,
                  } as React.CSSProperties)
                : undefined
            }
            className={cn(
              'battle-overlay-surface pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-lg border border-[var(--border-active)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_96%,transparent)] text-[var(--text-primary)] shadow-[var(--shadow-lg)] backdrop-blur-xl md:max-h-[88vh] md:p-4',
              serasPhase && 'seras-theatre'
            )}
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.99 }}
            transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
          >
            {showAiRecoveryDecor && <AiRecoveryTrim />}
            {serasPhase && (
              <SerasTheatreDecor
                selected={activeEffectOrderedSelection.length > 0 || serasPhase === 'reveal'}
              />
            )}
            <div
              className={cn(
                'flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-subtle)] p-3 md:mb-3 md:border-b-0 md:p-0',
                serasPhase && 'seras-panel-header'
              )}
            >
              <div className="min-w-0 flex-1">
                {!serasPhase && (
                  <div className="text-[11px] font-semibold text-[var(--accent-primary)]">
                    处理中的效果
                  </div>
                )}
                <div
                  className={cn('mt-1 text-sm font-semibold', serasPhase && 'seras-panel-title')}
                  title={activeEffectTitle}
                >
                  {activeEffectTitle}
                </div>
                {activeEffectBadgeLabel && (
                  <div
                    role="status"
                    aria-label="卡牌可见状态"
                    className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]"
                  >
                    {activeEffectBadgeLabel}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveEffectCollapsed(true)}
                  className="button-secondary inline-flex min-h-8 items-center justify-center gap-1.5 px-2 text-xs font-semibold"
                >
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                  隐藏
                </button>
              </div>
            </div>
            {activeEffectStepLabel && (
              <div
                role="group"
                aria-label="当前效果步骤"
                className="shrink-0 border-b border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-surface)_72%,transparent)] px-3 py-2.5 md:mb-3 md:rounded md:border md:px-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <CardEffectText
                    text={activeEffectStepLabel}
                    className="min-w-0 flex-1 basis-40 text-[13px] font-semibold leading-relaxed"
                  />
                  {activeEffectStepProgress && (
                    <span
                      role="status"
                      className="shrink-0 text-xs font-semibold leading-relaxed text-[var(--text-secondary)]"
                    >
                      {activeEffectStepProgress}
                    </span>
                  )}
                </div>
                {activeEffectCardClickSubmits && (
                  <CardEffectText
                    text={
                      activeEffect.stepText ||
                      `点击卡牌即${activeEffect.confirmSelectionLabel ?? '提交选择'}`
                    }
                    className="mt-1 text-xs text-[var(--text-secondary)]"
                  />
                )}
              </div>
            )}
            <div
              className={cn(
                'touch-scroll cute-scrollbar min-h-0 flex-1 overflow-y-auto px-3 py-3 md:px-0 md:py-0',
                showEnergyFirst && 'battle-setsushizu-reveal',
                fieldReveal && 'bp67-reveal-scroll',
                serasPhase && 'seras-panel-scroll'
              )}
            >
              {serasPhase && (
                <>
                  <div className="seras-effect-description" aria-label="当前登场效果">
                    <CardEffectText text={activeEffectDescription} />
                  </div>
                  {serasPhase === 'inspection' && !canConfirmActiveEffect && (
                    <div className="seras-private-wait" role="status">
                      <span>等待对方选曲</span>
                      <p>
                        检视牌仅由效果发动方查看。
                        <br />
                        选中的 LIVE 公开后会在这里展示。
                      </p>
                    </div>
                  )}
                  <SerasInspectionCards
                    key={`${activeEffect.id}:${serasPhase}`}
                    phase={serasPhase}
                    canSelect={canConfirmActiveEffect && !isReadOnly && serasPhase === 'inspection'}
                    onSelect={handleActiveEffectCardSelect}
                    cards={serasCardIds.map((id) => ({
                      id,
                      presentation: getVisibleCardPresentation(id),
                      eligible:
                        canConfirmActiveEffect &&
                        serasPhase === 'inspection' &&
                        activeEffectSelectableCardIds.includes(id),
                      selected: activeEffectUsesOrderedMultiSelect
                        ? activeEffectOrderedSelection.includes(id)
                        : activeEffectSelectedCardId === id,
                    }))}
                  />
                  <details className="seras-rules">
                    <summary>查看原卡文</summary>
                    {activeEffectOriginalTextCn && (
                      <CardEffectText
                        text={activeEffectOriginalTextCn}
                        className="mt-3 text-xs leading-relaxed"
                      />
                    )}
                    {activeEffectOriginalTextJp && (
                      <CardEffectText
                        text={activeEffectOriginalTextJp}
                        className="mt-3 text-xs leading-relaxed"
                      />
                    )}
                  </details>
                </>
              )}
              {isPublicCardSelectionAutoAdvance && (
                <div className="mb-3 md:mb-4">
                  <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                    本次公开的选择
                  </div>
                  {textOnly ? (
                    <>
                      <ExcelPublicCardTable
                        label="本次公开的选择"
                        cardIds={publicCardSelectionDisplayEntries.map((entry) => entry.cardId)}
                        view={playerViewState}
                      />
                      <p className="mt-2 text-xs">即将自动继续处理</p>
                    </>
                  ) : (
                    <div className="rounded-lg border border-[var(--border-active)] bg-[color:color-mix(in_srgb,var(--accent-primary)_8%,var(--bg-surface))] p-3">
                      <div className="flex items-center gap-3 overflow-x-auto pb-1">
                        <div className="shrink-0">
                          <div className="mb-1.5 text-center text-[10px] font-semibold text-[var(--text-muted)]">
                            发动效果的卡牌
                          </div>
                          <BattleCardCandidateGrid
                            label="发动效果的卡牌"
                            readOnly
                            layout="row"
                            candidates={activeEffect.sourceObjectId ? [
                              {
                                id: activeEffect.sourceObjectId,
                                label: activeEffectSourceLabel,
                                presentation: activeEffectSource,
                              },
                            ] : []}
                          />
                        </div>
                        <ChevronRight
                          className="h-8 w-8 shrink-0 text-[var(--accent-primary)]"
                          aria-label="选择"
                        />
                        <BattleCardCandidateGrid
                          label="本次公开的选择"
                          readOnly
                          layout="row"
                          candidates={publicCardSelectionDisplayEntries.map((entry) => {
                            const presentation = getVisibleCardPresentation(entry.cardId);
                            return {
                              id: entry.cardId,
                              presentation,
                              label: presentation
                                ? formatCardCompactLabel(presentation.cardData as AnyCardData)
                                : '已选择的卡牌',
                              selectionOrder: entry.order ?? undefined,
                            };
                          })}
                        />
                      </div>
                      <div className="mt-3 h-1 overflow-hidden rounded-full bg-[var(--border-subtle)]">
                        <div className="h-full w-full animate-pulse rounded-full bg-[var(--accent-primary)]" />
                      </div>
                      <div className="mt-1.5 text-center text-[11px] font-semibold text-[var(--text-secondary)]">
                        即将自动继续处理
                      </div>
                    </div>
                  )}
                </div>
              )}
              {!serasPhase && (
                <div className="rounded border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-surface)_72%,transparent)] p-2.5 md:p-3">
                  <CardEffectText
                    text={activeEffectDescription}
                    className="text-[13px] leading-relaxed md:text-sm"
                  />
                  {showActiveEffectChoicePanel && activeEffectChoice && (
                    <EffectChoicePanel
                      activeEffect={activeEffect}
                      showSelectionSummary={false}
                      showActions={false}
                      readOnly={isReadOnly}
                      selectedOptionIds={normalizedActiveEffectChoiceSelection}
                      canChoose={
                        canConfirmActiveEffect &&
                        !isPublicEffectChoiceAutoAdvance &&
                        (!activeEffectUsesCardOptionSelection || !!activeEffectSelectedCardId)
                      }
                      canConfirmMulti={canConfirmActiveEffectChoice}
                      onSelectSingle={(optionId) =>
                        confirmEffectChoice(activeEffect.id, {
                          selectedCardId: activeEffectUsesCardOptionSelection
                            ? activeEffectSelectedCardId
                            : undefined,
                          selectedEffectOptionIds: [optionId],
                        })
                      }
                      onToggleMulti={(optionId) =>
                        setActiveEffectChoiceSelection((current) => [
                          ...toggleEffectChoiceSelection(activeEffectChoice, current, optionId),
                        ])
                      }
                      onConfirmMulti={() =>
                        confirmEffectChoice(activeEffect.id, {
                          selectedCardId: activeEffectUsesCardOptionSelection
                            ? activeEffectSelectedCardId
                            : undefined,
                          selectedEffectOptionIds: normalizedActiveEffectChoiceSelection,
                        })
                      }
                      onSkip={() => confirmEffectStep(activeEffect.id, null)}
                    />
                  )}
                  {!isActiveEffectOrderSelectionWindow && hasActiveEffectOriginalText && (
                    <div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5 md:pt-3">
                      <button
                        type="button"
                        onClick={() => setActiveEffectOriginalTextExpanded((expanded) => !expanded)}
                        className="button-secondary inline-flex min-h-8 items-center justify-center px-2.5 text-xs font-semibold"
                      >
                        {activeEffectOriginalTextExpanded ? '收起原卡文' : '查看原卡文'}
                      </button>
                      {activeEffectOriginalTextExpanded && (
                        <div className="mt-3 space-y-3">
                          <div className="text-[10px] font-semibold text-[var(--text-muted)]">
                            原卡文
                          </div>
                          {activeEffectOriginalTextCn && (
                            <div>
                              <div className="mb-1 text-[10px] font-semibold text-[var(--text-muted)]">
                                中文
                              </div>
                              <CardEffectText
                                text={activeEffectOriginalTextCn}
                                className="text-xs leading-relaxed text-[var(--text-secondary)]"
                              />
                            </div>
                          )}
                          {activeEffectOriginalTextJp && (
                            <div>
                              <div className="mb-1 text-[10px] font-semibold text-[var(--text-muted)]">
                                日文
                              </div>
                              <CardEffectText
                                text={activeEffectOriginalTextJp}
                                className="text-xs leading-relaxed text-[var(--text-secondary)]"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {showOrdinaryActiveEffectControls && activeEffectStageFormation && (
                <div className="mt-3 md:mt-4">
                  <div className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                    站位变换
                  </div>
                  <div className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-surface)_54%,transparent)] p-2 md:grid-cols-3 md:gap-3 md:p-3">
                    {MEMBER_SLOT_ORDER.map((slot) => {
                      const entry = stageFormationDraftSlots.find(
                        (candidate) => candidate.slot === slot
                      );
                      const cardId = entry?.cardId ?? null;
                      const presentation = cardId ? getVisibleCardPresentation(cardId) : null;
                      const cardData = presentation?.cardData;
                      const isSelected = cardId !== null && cardId === selectedStageFormationCardId;
                      const label = cardData
                        ? formatCardCompactLabel(cardData as AnyCardData)
                        : '空位';
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={!canConfirmActiveEffect}
                          aria-pressed={isSelected}
                          onClick={() => handleStageFormationSlotClick(slot)}
                          className={cn(
                            'grid min-h-[76px] min-w-0 grid-cols-[52px_minmax(0,1fr)] items-center gap-x-2 rounded-lg border p-2 text-left transition-colors md:flex md:min-h-[188px] md:flex-col md:items-center md:justify-between md:gap-2',
                            isSelected
                              ? 'border-[var(--border-active)] bg-[color:color-mix(in_srgb,var(--accent-primary)_18%,transparent)]'
                              : 'border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-surface)_70%,transparent)]',
                            canConfirmActiveEffect
                              ? 'hover:border-[var(--border-active)] hover:bg-[color:color-mix(in_srgb,var(--accent-primary)_10%,transparent)]'
                              : 'cursor-not-allowed opacity-50'
                          )}
                          title={`${MEMBER_SLOT_LABELS[slot]}: ${label}`}
                        >
                          <div className="order-2 flex w-full min-w-0 items-center justify-between gap-2 md:order-none">
                            <span className="text-xs font-bold text-[var(--text-primary)]">
                              {MEMBER_SLOT_LABELS[slot]}
                            </span>
                            {entry?.originalSlot && cardId && (
                              <span className="rounded border border-[var(--border-default)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                                原{MEMBER_SLOT_LABELS[entry.originalSlot].replace('侧', '')}
                              </span>
                            )}
                          </div>
                          {presentation ? (
                            <CardDetailPressTarget
                              cardId={presentation.instanceId}
                              title={label}
                              className="order-1 row-span-2 flex justify-center md:order-none md:row-span-1"
                            >
                              <Card
                                cardData={presentation.cardData as AnyCardData}
                                instanceId={presentation.instanceId}
                                imagePath={presentation.imagePath}
                                size="sm"
                                faceUp={true}
                                showHover={false}
                                className="h-[73px] w-[52px] shadow-sm md:h-[105px] md:w-[75px]"
                              />
                            </CardDetailPressTarget>
                          ) : (
                            <div className="order-1 row-span-2 battle-card-face flex h-[73px] w-[52px] items-center justify-center border border-dashed border-[var(--border-default)] text-xs font-semibold text-[var(--text-muted)] md:order-none md:row-span-1 md:h-[112px] md:w-[80px]">
                              空
                            </div>
                          )}
                          <div className="order-3 w-full min-w-0 md:order-none">
                            <div className="line-clamp-1 text-left text-[11px] font-semibold leading-4 text-[var(--text-primary)] md:line-clamp-2 md:min-h-8 md:text-center">
                              {label}
                            </div>
                            <div className="mt-1 flex justify-start gap-1 text-[10px] text-[var(--text-secondary)] md:justify-center">
                              <span>能量 {entry?.energyBelowCount ?? 0}</span>
                              <span>下方 {entry?.memberBelowCount ?? 0}</span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {!serasPhase &&
                !isPublicCardSelectionAutoAdvance &&
                activeEffectRevealedCardIds.length > 0 && (
                  <div
                    data-bp67-reveal={fieldReveal}
                    className={
                      showEnergyFirst ? 'max-md:order-first max-md:mb-3 md:mt-4' : 'mt-3 md:mt-4'
                    }
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                      <span>{isPublicRevealAutoAdvance ? '本次公开的卡牌' : '已公开的卡牌'}</span>
                      {isPublicRevealAutoAdvance && (
                        <span
                          role="status"
                          aria-live="polite"
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-active)] bg-[color:color-mix(in_srgb,var(--accent-primary)_10%,transparent)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)] motion-safe:animate-pulse"
                            aria-hidden="true"
                          />
                          公开展示中，即将自动继续
                        </span>
                      )}
                    </div>
                    {textOnly ? (
                      <ExcelPublicCardTable
                        label={isPublicRevealAutoAdvance ? '本次公开的卡牌' : '已公开的卡牌'}
                        cardIds={activeEffectRevealedCardIds}
                        view={playerViewState}
                      />
                    ) : (
                      <BattleCardCandidateGrid
                        label={isPublicRevealAutoAdvance ? '本次公开的卡牌' : '已公开的卡牌'}
                        readOnly
                        candidates={activeEffectRevealedCardIds.map((cardId) => {
                          const presentation = getVisibleCardPresentation(cardId);
                          const entrance = isPublicRevealAutoAdvance
                            ? publicRevealDisplayEntries.find((entry) => entry.cardId === cardId)
                            : undefined;
                          return {
                            id: cardId,
                            presentation,
                            label: presentation
                              ? formatCardCompactLabel(presentation.cardData as AnyCardData)
                              : '已公开卡牌',
                            entrance: entrance
                              ? {
                                  key: `${publicRevealDisplayKey}:${cardId}`,
                                  timing: getPublicRevealEntranceTiming(
                                    entrance,
                                    prefersReducedMotion
                                  ),
                                }
                              : undefined,
                          };
                        })}
                      />
                    )}
                  </div>
                )}
              {!serasPhase && showActiveEffectCardSelection && (
                <div className="mt-3 md:mt-4">
                  <div
                    data-battle-ui-anchor={BATTLE_UI_ANCHORS.ACTIVE_EFFECT_SELECTION}
                    className={
                      textOnly
                        ? 'excel-candidate-surface'
                        : 'cute-scrollbar py-1 md:max-h-[46vh] md:overflow-y-auto'
                    }
                  >
                    {textOnly ? (
                      <ExcelCandidateTable
                        key={activeEffect.id + ':' + activeEffect.stepId}
                        label="效果候选卡牌"
                        candidates={activeEffectSelectableCardIds.map((cardId, index) => {
                          const card = activeEffectSelectableObjectsFaceDown
                            ? null
                            : selectExcelCard(
                                playerViewState,
                                activeEffect.selectableObjectIds![index]
                              );
                          return {
                            id: cardId,
                            card,
                            concealed: activeEffectSelectableObjectsFaceDown,
                            disabled:
                              !canConfirmActiveEffect ||
                              isReadOnly ||
                              (!activeEffectSelectableObjectsFaceDown && !card),
                            selected: activeEffectUsesOrderedMultiSelect
                              ? activeEffectOrderedSelection.includes(cardId)
                              : activeEffectSelectedCardId === cardId,
                            order: activeEffectUsesOrderedMultiSelect
                              ? activeEffectOrderedSelection.indexOf(cardId) + 1
                              : undefined,
                          };
                        })}
                        onSelect={handleActiveEffectCardSelect}
                      />
                    ) : (
                      <BattleCardCandidateGrid
                        label="效果候选卡牌"
                        readOnly={isReadOnly}
                        candidates={activeEffectSelectableCardIds.map((cardId, candidateIndex) => {
                          const presentation = activeEffectSelectableObjectsFaceDown
                            ? null
                            : getVisibleCardPresentation(cardId);
                          const candidateObjectId =
                            activeEffect.selectableObjectIds?.[candidateIndex];
                          const candidateObject = candidateObjectId
                            ? playerViewState?.objects[candidateObjectId]
                            : undefined;
                          const selectedIndex = activeEffectOrderedSelection.indexOf(cardId);
                          const hasSelection =
                            activeEffectUsesOrderedMultiSelect ||
                            activeEffectUsesCardOptionSelection;
                          return {
                            id: cardId,
                            label: presentation
                              ? formatActiveEffectCardCompactLabel(
                                  cardId,
                                  presentation.cardData as AnyCardData
                                )
                              : '选择此卡',
                            presentation,
                            concealed: activeEffectSelectableObjectsFaceDown,
                            disabled: !canConfirmActiveEffect,
                            selected:
                              !isReadOnly && hasSelection
                                ? activeEffectUsesOrderedMultiSelect
                                  ? selectedIndex >= 0
                                  : activeEffectSelectedCardId === cardId
                                : undefined,
                            selectionOrder:
                              !isReadOnly &&
                              activeEffectUsesOrderedMultiSelect &&
                              selectedIndex >= 0
                                ? selectedIndex + 1
                                : undefined,
                            orientation: candidateObject?.orientation,
                            skipsNextActivePhase: candidateObject?.skipsNextActivePhase,
                          };
                        })}
                        onSelect={handleActiveEffectCardSelect}
                      />
                    )}
                  </div>
                </div>
              )}
              {showLegacyActiveEffectControls && activeEffectSelectableOptions.length > 0 && (
                <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
                  <BattleEffectOptionList
                    label={isActiveEffectOrderSelectionWindow ? '效果发动顺序' : '效果选项'}
                    readOnly={isReadOnly}
                    options={activeEffectSelectableOptions.map((option) => ({
                      id: option.id,
                      text: option.label,
                      selected:
                        activeEffectUsesOptionDraft && canConfirmActiveEffect
                          ? option.id === activeEffectSelectedOptionId
                          : undefined,
                      disabled:
                        !canConfirmActiveEffect ||
                        (activeEffectUsesCardOptionSelection && !activeEffectSelectedCardId),
                    }))}
                    onSelect={(optionId) => {
                      if (activeEffectUsesOptionDraft) {
                        setActiveEffectOptionSelection(optionId);
                        return;
                      }
                      confirmEffectStep(
                        activeEffect.id,
                        activeEffectUsesCardOptionSelection
                          ? activeEffectSelectedCardId
                          : undefined,
                        undefined,
                        undefined,
                        optionId
                      );
                    }}
                  />
                </div>
              )}
            </div>
            <div
              data-battle-ui-anchor={BATTLE_UI_ANCHORS.ACTIVE_EFFECT_CONFIRM}
              className={cn(
                'flex shrink-0 gap-2 border-t border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_96%,transparent)] p-3 empty:hidden md:mt-4 md:border-t-0 md:bg-transparent md:p-0',
                serasPhase && 'seras-panel-footer',
                serasPhase && !canConfirmActiveEffect && 'hidden',
                isActiveEffectOrderSelectionWindow
                  ? 'flex-col items-stretch justify-start'
                  : 'flex-wrap justify-end',
                isReadOnly && 'hidden'
              )}
            >
              {showActiveEffectChoicePanel && (
                <EffectChoiceActions
                  activeEffect={activeEffect}
                  selectedOptionIds={normalizedActiveEffectChoiceSelection}
                  canChoose={
                    canConfirmActiveEffect &&
                    !isPublicEffectChoiceAutoAdvance &&
                    (!activeEffectUsesCardOptionSelection || !!activeEffectSelectedCardId)
                  }
                  canConfirmMulti={canConfirmActiveEffectChoice}
                  onConfirmMulti={() =>
                    confirmEffectChoice(activeEffect.id, {
                      selectedCardId: activeEffectUsesCardOptionSelection
                        ? activeEffectSelectedCardId
                        : undefined,
                      selectedEffectOptionIds: normalizedActiveEffectChoiceSelection,
                    })
                  }
                  onSkip={() => confirmEffectStep(activeEffect.id, null)}
                />
              )}
              {showLegacyActiveEffectControls && activeEffectUsesOptionDraft && (
                <button
                  type="button"
                  disabled={
                    !canConfirmActiveEffect ||
                    !activeEffectSelectedOptionId ||
                    (activeEffectUsesCardOptionSelection && !activeEffectSelectedCardId)
                  }
                  onClick={() => {
                    if (!activeEffectSelectedOptionId) return;
                    confirmEffectStep(
                      activeEffect.id,
                      activeEffectUsesCardOptionSelection ? activeEffectSelectedCardId : undefined,
                      undefined,
                      undefined,
                      activeEffectSelectedOptionId
                    );
                  }}
                  className="button-primary inline-flex min-h-10 items-center justify-center px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CardEffectText as="span" text={activeEffect.confirmSelectionLabel ?? '确认'} />
                </button>
              )}
              {showLegacyActiveEffectControls &&
                activeEffect.canSkipSelection &&
                (activeEffectSelectableCardIds.length > 0 ||
                  activeEffectSelectableSlots.length > 0 ||
                  activeEffectSelectableOptions.length > 0 ||
                  !!activeEffectStageFormation ||
                  !!activeEffectNumericInput ||
                  activeEffect.canResolveInOrder) && (
                  <button
                    type="button"
                    disabled={!canConfirmActiveEffect}
                    onClick={() => confirmEffectStep(activeEffect.id, null)}
                    className={`button-secondary inline-flex min-h-10 items-center justify-center px-3 text-sm font-semibold ${
                      canConfirmActiveEffect ? '' : 'cursor-not-allowed opacity-50'
                    }`}
                  >
                    {activeEffect.skipSelectionLabel ?? '不加入'}
                  </button>
                )}
              {showLegacyActiveEffectControls &&
                activeEffectSelectableCardIds.length === 0 &&
                activeEffectSelectableSlots.length === 0 &&
                activeEffectSelectableOptions.length === 0 &&
                !activeEffectStageFormation &&
                !activeEffectNumericInput &&
                activeEffect.canSkipSelection && (
                  <button
                    type="button"
                    disabled={!canConfirmActiveEffect}
                    onClick={() => confirmEffectStep(activeEffect.id, null)}
                    className={`button-secondary inline-flex min-h-10 items-center justify-center px-3 text-sm font-semibold ${
                      canConfirmActiveEffect ? '' : 'cursor-not-allowed opacity-50'
                    }`}
                  >
                    {activeEffect.skipSelectionLabel ?? '继续处理'}
                  </button>
                )}
              {isPublicCardSelectionAutoAdvance && publicSelectionFallbackReady && (
                <button
                  type="button"
                  disabled={isReadOnly || !canConfirmEffectCommand}
                  onClick={() =>
                    autoAdvancePublicCardSelection(
                      activeEffect.id,
                      activeEffect.publicCardSelectionAutoAdvanceAt!
                    )
                  }
                  className="button-secondary inline-flex min-h-10 items-center justify-center px-3 text-sm font-semibold"
                >
                  继续处理
                </button>
              )}
              {isPublicEffectChoiceAutoAdvance && publicEffectChoiceFallbackReady && (
                <button
                  type="button"
                  disabled={isReadOnly || !canConfirmEffectCommand}
                  onClick={() =>
                    autoAdvancePublicEffectChoice(
                      activeEffect.id,
                      activeEffect.publicEffectChoiceAutoAdvanceAt!
                    )
                  }
                  className="button-secondary inline-flex min-h-10 items-center justify-center px-3 text-sm font-semibold"
                >
                  继续处理
                </button>
              )}
              {isPublicRevealAutoAdvance &&
                publicRevealFallbackReady &&
                publicRevealEffectId !== null &&
                publicRevealAutoAdvanceAt !== null &&
                publicRevealGeneration !== null && (
                  <button
                    type="button"
                    disabled={isReadOnly || !canConfirmEffectCommand}
                    onClick={() =>
                      autoAdvancePublicReveal(
                        publicRevealEffectId,
                        publicRevealAutoAdvanceAt,
                        publicRevealGeneration
                      )
                    }
                    className="button-secondary inline-flex min-h-10 items-center justify-center px-3 text-sm font-semibold"
                  >
                    继续处理
                  </button>
                )}
              {showLegacyActiveEffectControls && activeEffectStageFormation && (
                <button
                  type="button"
                  disabled={!canConfirmActiveEffect}
                  onClick={handleConfirmStageFormation}
                  className={`button-primary inline-flex min-h-10 items-center justify-center gap-1.5 px-4 text-sm font-semibold ${
                    canConfirmActiveEffect ? '' : 'cursor-not-allowed opacity-50'
                  }`}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  确认站位
                </button>
              )}
              {showLegacyActiveEffectControls &&
                activeEffectSelectableSlots.map((slot) => {
                  const slotLabel =
                    slot === SlotPosition.LEFT
                      ? '左侧'
                      : slot === SlotPosition.CENTER
                        ? '中央'
                        : '右侧';
                  const slotActionLabel =
                    activeEffect.confirmSelectionLabel === '登场' ? '登场至' : '移动到';
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={!canConfirmActiveEffect}
                      onClick={() =>
                        confirmEffectStep(activeEffect.id, undefined, slot as SlotPosition)
                      }
                      className={`button-secondary inline-flex min-h-10 items-center justify-center px-3 text-sm font-semibold ${
                        canConfirmActiveEffect ? '' : 'cursor-not-allowed opacity-50'
                      }`}
                    >
                      {slotActionLabel}
                      {slotLabel}
                    </button>
                  );
                })}
              {showLegacyActiveEffectControls && activeEffectNumericInput && (
                <div className="flex min-w-[180px] flex-col gap-1">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    {activeEffectNumericInput.label ?? '数字'}
                    {textOnly && (
                      <>
                        （{activeEffectNumericInput.min ?? '不限'}–
                        {activeEffectNumericInput.max ?? '不限'}
                        {activeEffectNumericInput.integerOnly ? '，整数' : ''}）
                      </>
                    )}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      aria-label={textOnly ? (activeEffectNumericInput.label ?? '数字') : undefined}
                      min={activeEffectNumericInput.min ?? undefined}
                      max={activeEffectNumericInput.max ?? undefined}
                      step={activeEffectNumericInput.integerOnly === true ? 1 : undefined}
                      value={activeEffectNumberInput}
                      placeholder={activeEffectNumericInput.placeholder}
                      onChange={(event) => setActiveEffectNumberInput(event.currentTarget.value)}
                      className="min-h-10 w-28 rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--border-active)]"
                    />
                    <button
                      type="button"
                      disabled={!canConfirmActiveEffectNumber}
                      onClick={() =>
                        confirmEffectStep(
                          activeEffect.id,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          undefined,
                          activeEffectSelectedNumber
                        )
                      }
                      className={`button-primary inline-flex min-h-10 items-center justify-center px-4 text-sm font-semibold ${
                        canConfirmActiveEffectNumber ? '' : 'cursor-not-allowed opacity-50'
                      }`}
                    >
                      {activeEffectNumericInput.confirmLabel ?? '确认'}
                    </button>
                  </div>
                </div>
              )}
              {textOnly &&
                showLegacyActiveEffectControls &&
                activeEffectUsesOrderedMultiSelect &&
                activeEffectOrderedSelection.length > 0 && (
                  <ol className="w-full" aria-label="已选顺序">
                    {activeEffectOrderedSelection.map((cardId, index) => (
                      <li key={cardId}>
                        <span>
                          {index + 1}.{' '}
                          {activeEffectSelectableObjectsFaceDown
                            ? `匿名候选 ${activeEffectSelectableCardIds.indexOf(cardId) + 1}`
                            : (() => {
                                const card = getVisibleCardPresentation(cardId);
                                return card
                                  ? formatCardCompactLabel(card.cardData as AnyCardData)
                                  : `候选 ${index + 1}`;
                              })()}
                        </span>
                        <button
                          type="button"
                          disabled={!canConfirmActiveEffect || index === 0}
                          aria-label={`第 ${index + 1} 项上移`}
                          onClick={() =>
                            setActiveEffectOrderedSelection((current) => {
                              const next = [...current];
                              [next[index - 1], next[index]] = [next[index], next[index - 1]];
                              return next;
                            })
                          }
                        >
                          上移
                        </button>
                        <button
                          type="button"
                          disabled={
                            !canConfirmActiveEffect ||
                            index === activeEffectOrderedSelection.length - 1
                          }
                          aria-label={`第 ${index + 1} 项下移`}
                          onClick={() =>
                            setActiveEffectOrderedSelection((current) => {
                              const next = [...current];
                              [next[index], next[index + 1]] = [next[index + 1], next[index]];
                              return next;
                            })
                          }
                        >
                          下移
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              {showLegacyActiveEffectControls &&
                activeEffectUsesOrderedMultiSelect &&
                !activeEffectUsesImmediateOrderedSingleSelect &&
                (activeEffectSelectableCardIds.length > 0 ||
                  activeEffectMinSelectableCards === 0) && (
                  <button
                    type="button"
                    disabled={!canConfirmOrderedEffectSelection}
                    onClick={() =>
                      confirmEffectStep(
                        activeEffect.id,
                        undefined,
                        undefined,
                        undefined,
                        undefined,
                        activeEffectOrderedSelection
                      )
                    }
                    className={`button-primary inline-flex min-h-10 items-center justify-center px-4 text-sm font-semibold ${
                      canConfirmOrderedEffectSelection ? '' : 'cursor-not-allowed opacity-50'
                    }`}
                  >
                    <CardEffectText
                      as="span"
                      text={activeEffect.confirmSelectionLabel ?? '确认选择'}
                      className="inline-flex items-center justify-center gap-1"
                    />
                  </button>
                )}
              {showLegacyActiveEffectControls && activeEffect.canResolveInOrder && (
                <button
                  type="button"
                  disabled={!canConfirmActiveEffect}
                  onClick={() => confirmEffectStep(activeEffect.id, undefined, null, true)}
                  className={cn(
                    'button-primary inline-flex min-h-10 items-center justify-center px-4 text-sm font-semibold',
                    isActiveEffectOrderSelectionWindow && 'self-end',
                    canConfirmActiveEffect ? '' : 'cursor-not-allowed opacity-50'
                  )}
                >
                  顺序发动
                </button>
              )}
              {showLegacyActiveEffectControls &&
                activeEffectSelectableCardIds.length === 0 &&
                activeEffectSelectableSlots.length === 0 &&
                activeEffectSelectableOptions.length === 0 &&
                !activeEffectStageFormation &&
                !activeEffectNumericInput &&
                !activeEffect.canSkipSelection &&
                !activeEffect.canResolveInOrder && (
                  <button
                    type="button"
                    disabled={!canConfirmActiveEffect}
                    onClick={() => confirmEffectStep(activeEffect.id)}
                    className={`button-primary inline-flex min-h-10 items-center justify-center px-4 text-sm font-semibold ${
                      canConfirmActiveEffect ? '' : 'cursor-not-allowed opacity-50'
                    }`}
                  >
                    {activeEffect.confirmSelectionLabel ?? '继续处理'}
                  </button>
                )}
            </div>
          </motion.div>
        </div>
      )}

      {!entranceWaiting && pendingSpecialMemberPlay && (
        <div className="pointer-events-none fixed inset-x-2 bottom-[var(--battle-mobile-overlay-bottom)] top-[max(0.75rem,env(safe-area-inset-top))] z-[97] flex items-end justify-center md:left-1/2 md:right-auto md:top-1/2 md:bottom-auto md:w-[min(94vw,720px)] md:-translate-x-1/2 md:-translate-y-1/2">
          <div
            role="region"
            aria-label="特殊登场支付"
            className="battle-overlay-surface pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-lg border border-[var(--border-active)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-lg)] md:max-h-[88vh]"
          >
            {controlsPendingSpecialPlay ? (
              <>
                <div className="shrink-0 border-b border-[var(--border-subtle)] p-3">
                  <div className="text-sm font-semibold">
                    {pendingSpecialMemberPlay.selectionLabel}
                  </div>
                  <div role="status" className="mt-1 text-xs text-[var(--text-secondary)]">
                    {pendingSpecialPlayRequiredCount > 0
                      ? `已选 ${specialPlayPaymentSelection.length} / ${pendingSpecialPlayRequiredCount}`
                      : `共 ${pendingSpecialPlayCandidateIds.length} 张`}
                  </div>
                </div>
                <div className="touch-scroll cute-scrollbar min-h-0 overflow-y-auto p-3">
                  <p className="mb-3 text-[13px] leading-relaxed">
                    {pendingSpecialMemberPlay.stepText}
                  </p>
                  <div className={textOnly ? 'excel-candidate-surface mt-3' : undefined}>
                    {textOnly ? (
                      <ExcelCandidateTable
                        label="特殊登场支付候选卡牌"
                        candidates={pendingSpecialPlayCandidateIds.map((cardId) => {
                          const card = selectExcelCard(playerViewState, `obj_${cardId}`);
                          return {
                            id: cardId,
                            card,
                            disabled: !card || isReadOnly || pendingSpecialPlayRequiredCount === 0,
                            selected: specialPlayPaymentSelection.includes(cardId),
                            order: specialPlayPaymentSelection.indexOf(cardId) + 1,
                          };
                        })}
                        onSelect={handleToggleSpecialPlayPayment}
                      />
                    ) : (
                      <BattleCardCandidateGrid
                        label="特殊登场支付候选卡牌"
                        candidates={pendingSpecialPlayCandidateIds.flatMap((cardId) => {
                          const presentation = getVisibleCardPresentation(cardId);
                          if (!presentation) return [];
                          const selected = specialPlayPaymentSelection.includes(cardId);
                          return [
                            {
                              id: cardId,
                              presentation,
                              label: formatCardCompactLabel(presentation.cardData as AnyCardData),
                              disabled: pendingSpecialPlayRequiredCount === 0 || isReadOnly,
                              selected,
                              selectionOrder:
                                selected && pendingSpecialPlayRequiredCount > 0
                                  ? specialPlayPaymentSelection.indexOf(cardId) + 1
                                  : undefined,
                            },
                          ];
                        })}
                        onSelect={handleToggleSpecialPlayPayment}
                      />
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--border-subtle)] p-3">
                  <button
                    type="button"
                    onClick={() => cancelSpecialMemberPlay(pendingSpecialMemberPlay.id)}
                    className="button-secondary inline-flex min-h-10 items-center justify-center px-4 text-sm font-semibold"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={
                      specialPlayPaymentSelection.length !== pendingSpecialPlayRequiredCount
                    }
                    onClick={() =>
                      confirmSpecialMemberPlay(
                        pendingSpecialMemberPlay.id,
                        specialPlayPaymentSelection
                      )
                    }
                    className={cn(
                      'button-primary inline-flex min-h-10 items-center justify-center px-4 text-sm font-semibold',
                      specialPlayPaymentSelection.length !== pendingSpecialPlayRequiredCount &&
                        'cursor-not-allowed opacity-50'
                    )}
                  >
                    {pendingSpecialMemberPlay.confirmSelectionLabel}
                  </button>
                </div>
              </>
            ) : (
              <p className="p-4 text-center text-sm font-semibold">等待对方完成特殊登场</p>
            )}
          </div>
        </div>
      )}

      {!entranceWaiting && pendingCostPayment && (
        <div className="battle-overlay-surface pointer-events-auto fixed left-1/2 top-1/2 z-[96] w-[min(92vw,540px)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-[var(--border-active)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_96%,transparent)] p-4 text-[var(--text-primary)] shadow-[var(--shadow-lg)] backdrop-blur-xl">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold text-[var(--accent-primary)]">
                支付登场费用
              </div>
              <div className="mt-1 text-sm font-semibold">
                {pendingCostSource
                  ? formatCardCompactLabel(pendingCostSource.cardData as AnyCardData)
                  : '成员登场'}
              </div>
            </div>
            <div className="rounded border border-[var(--border-default)] px-2 py-1 text-[11px] text-[var(--text-secondary)]">
              {pendingCostPayment.finalEnergyCost}费
            </div>
          </div>
          <div className="rounded border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-surface)_72%,transparent)] p-3">
            <p className="text-sm leading-relaxed">
              确认支付 {pendingCostPayment.finalEnergyCost} 费让这张成员登场。
            </p>
            {pendingCostPayment.explanation && (
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {pendingCostPayment.explanation}
              </p>
            )}
            {pendingCostEnergyIds.length < pendingCostPayment.finalEnergyCost && (
              <p className="mt-1 text-xs text-[var(--semantic-error)]">可用能量不足，无法支付。</p>
            )}
          </div>
          {!isReadOnly && (
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={!canConfirmCostPayment}
                onClick={() => confirmCostPayment(pendingCostPayment.id, autoCostEnergyIds)}
                className={`button-primary inline-flex min-h-10 items-center justify-center px-4 text-sm font-semibold ${
                  canConfirmCostPayment ? '' : 'cursor-not-allowed opacity-50'
                }`}
              >
                确认支付
              </button>
            </div>
          )}
        </div>
      )}

      {/* Live 分数最终确认弹窗（居中） */}
      {!isReadOnly && !entranceWaiting && <ScoreConfirmModal />}

      {/* 换牌面板 */}
      {matchView?.hextech?.selection && (
        <HextechSelectionPanel match={matchView} readOnly={isReadOnly} />
      )}
      {matchView?.hextech && (
        <HextechAbilityPanel
          match={matchView}
          readOnly={isReadOnly}
          activeInstanceId={hextechAbilityInstanceId}
          onClose={() => setHextechAbilityInstanceId(null)}
        />
      )}
      <MulliganPanel
        isOpen={!isReadOnly && mulliganPanelOpen && mulliganPanelVisible}
        selectableCardIds={mulliganSelectableCardIds}
        onSelectionChange={onMulliganSelectionChange}
      />

      {!isReadOnly && pendingUndoRequest && (
        <div className="pointer-events-auto fixed inset-0 z-[110] flex items-center justify-center px-4">
          <div className="modal-backdrop absolute inset-0" />
          <div className="modal-surface modal-accent-indigo relative w-[min(92vw,460px)] p-5 text-[var(--text-primary)]">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[var(--border-active)] bg-[color:color-mix(in_srgb,var(--accent-primary)_16%,transparent)] text-[var(--accent-primary)]">
                <Undo2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-[var(--accent-primary)]">
                  撤销请求
                </div>
                <div className="mt-1 text-sm font-semibold">
                  {pendingUndoRequesterName} 请求撤销上一步
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {pendingUndoRequest.summary}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  如果这一步公开了隐藏信息，撤销只回滚局面，不能消除已经看到的信息。
                </p>
                {pendingUndoCanRespond && (
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                    也可以允许对手连续撤销这一串操作；换阶段或有新动作后会失效。
                  </p>
                )}
              </div>
            </div>

            {pendingUndoIsRequester ? (
              <div className="mt-4 rounded border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-surface)_72%,transparent)] px-3 py-2 text-sm text-[var(--text-secondary)]">
                等待对手回应
              </div>
            ) : (
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={!pendingUndoCanRespond}
                  onClick={() => respondRemoteUndoRequest(pendingUndoRequest.requestId, false)}
                  className="button-secondary inline-flex min-h-10 items-center justify-center gap-1.5 px-3 text-sm font-semibold"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  拒绝
                </button>
                <button
                  type="button"
                  disabled={!pendingUndoCanRespond}
                  onClick={() => respondRemoteUndoRequest(pendingUndoRequest.requestId, true)}
                  className="button-primary inline-flex min-h-10 items-center justify-center gap-1.5 px-4 text-sm font-semibold"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  接受
                </button>
                <button
                  type="button"
                  disabled={!pendingUndoCanRespond}
                  onClick={() =>
                    respondRemoteUndoRequest(pendingUndoRequest.requestId, true, {
                      grantContinuous: true,
                    })
                  }
                  className="button-secondary inline-flex min-h-10 items-center justify-center gap-1.5 px-3 text-sm font-semibold"
                >
                  <Repeat2 className="h-4 w-4" aria-hidden="true" />
                  允许连续
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {!isReadOnly && pendingManualOperationRequest && (
        <div className="pointer-events-auto fixed inset-0 z-[111] flex items-center justify-center px-4">
          <div className="modal-backdrop absolute inset-0" />
          <div className="modal-surface modal-accent-indigo relative w-[min(92vw,460px)] p-5 text-[var(--text-primary)]">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[var(--semantic-warning)]/40 bg-[var(--semantic-warning)]/10 text-[var(--semantic-warning)]">
                <Zap className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-[var(--accent-primary)]">
                  自由模式请求
                </div>
                <div className="mt-1 text-sm font-semibold">
                  {pendingManualOperationRequesterName} 请求开启自由模式
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                  开启后，双方可免费登场及手动调整己方区域，用于人工处理尚未自动化的规则。
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  不会获得操作对手或读取对手隐藏信息的权限。任意一方都可在安全时点单方恢复规则模式。
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {pendingManualOperationIsRequester ? (
                <button
                  type="button"
                  onClick={() =>
                    respondManualOperationModeRequest(
                      pendingManualOperationRequest.requestId,
                      'cancel'
                    )
                  }
                  className="button-secondary inline-flex min-h-10 items-center justify-center gap-1.5 px-3 text-sm font-semibold"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  取消请求
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!pendingManualOperationCanRespond}
                    onClick={() =>
                      respondManualOperationModeRequest(
                        pendingManualOperationRequest.requestId,
                        'reject'
                      )
                    }
                    className="button-secondary inline-flex min-h-10 items-center justify-center gap-1.5 px-3 text-sm font-semibold"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    拒绝
                  </button>
                  <button
                    type="button"
                    disabled={!pendingManualOperationCanRespond}
                    onClick={() =>
                      respondManualOperationModeRequest(
                        pendingManualOperationRequest.requestId,
                        'accept'
                      )
                    }
                    className="button-primary inline-flex min-h-10 items-center justify-center gap-1.5 px-4 text-sm font-semibold"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    同意开启
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );

  const ordinaryBoard = (
    <div
      ref={setBoardRoot}
      data-battle-ui-anchor={BATTLE_UI_ANCHORS.BOARD}
      className="battle-table isolate h-full flex flex-col relative overflow-hidden bg-[var(--board-wallpaper-base)]"
      onClick={handleBattlefieldBackgroundClick}
    >
      <BoardBackground {...tableWallpaper} className="-z-10" />
      <EffectFeedbackLayer />
      <div ref={attachEntranceSurface} className="contents" />
      <div
        className="contents"
        inert={
          entranceWaiting ||
          (isMobileBattlefield &&
            !entranceWaiting &&
            !choosingGrant &&
            judgmentPanelVisible &&
            isJudgmentPanelRelevant &&
            judgmentPanelOpen)
        }
      >
        {!entranceWaiting && <BattleActionFeedbackLayer />}
        {!isReadOnly && <RankedStallNotice stall={rankedStall} viewerSeat={viewerSeat} />}

        {!isMobileBattlefield && (
          <header
            data-battle-phase-access
            className="battle-desktop-toolbar"
            aria-label="对战工具栏"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {desktopHeaderActions}
              {matchView && (
                <HextechSummary
                  match={matchView}
                  onActivate={isReadOnly ? undefined : setHextechAbilityInstanceId}
                />
              )}
              {(showLeaveLocalGameButton || showRestartGameButton) && (
                <BattleToolbarMenu label="房间" icon={<DoorOpen size={16} />}>
                  {(close) => (
                    <>
                      {showRestartGameButton && (
                        <button
                          type="button"
                          className="button-ghost flex min-h-11 w-full items-center gap-2 px-3"
                          onClick={() => {
                            close();
                            onRestartGame?.();
                          }}
                        >
                          <RotateCcw size={16} />
                          重开对局
                        </button>
                      )}
                      {showLeaveLocalGameButton && (
                        <button
                          type="button"
                          className="button-ghost flex min-h-11 w-full items-center gap-2 px-3"
                          title={leaveLocalGameButtonTitle}
                          onClick={() => {
                            close();
                            onLeaveLocalGame?.();
                          }}
                        >
                          <DoorOpen size={16} />
                          离开房间
                        </button>
                      )}
                    </>
                  )}
                </BattleToolbarMenu>
              )}
              {canShowDesktopPublicBattleLogButton && <PublicBattleLogButton />}
              {canShowDebugLog && (
                <button
                  type="button"
                  className="battle-toolbar-control button-ghost inline-flex min-h-11 items-center gap-2 px-3 text-sm"
                  aria-label="调试日志"
                  title={props.battleStage?.enabled ? '调试日志' : undefined}
                  aria-expanded={desktopDebugLogOpen}
                  aria-controls="debug-battle-log-panel"
                  onClick={() => setDesktopDebugLogOpen((open) => !open)}
                >
                  <ScrollText size={16} />
                  日志
                </button>
              )}
            </div>
            {!isReadOnly && <DebugControl />}
            <BattleSettingsMenu
              battleStage={props.battleStage}
              onShowHelp={onShowHelp}
              showMemberOverwrite={!isReadOnly}
              askMemberOverwrite={askMemberOverwrite}
              onAskMemberOverwriteChange={changeAskMemberOverwrite}
              showBattleEffects={!isReadOnly}
              battleEffectsEnabled={battleEffectsEnabled}
              onBattleEffectsChange={changeBattleEffectsEnabled}
            />
          </header>
        )}
        <div
          ref={desktopWorkspaceRef}
          data-battle-workspace
          className="relative flex min-h-0 flex-1"
        >
          <div
            data-battle-auxiliary-rail
            data-open={
              !isMobileBattlefield &&
              (showDesktopJudgment || showDesktopPublicLog || showDesktopDebugLog)
            }
            className={
              !isMobileBattlefield && canDockBattlePanel ? 'battle-auxiliary-rail' : 'contents'
            }
          >
            <JudgmentPanel
              rinCheer={rinCheer}
              isOpen={
                isMobileBattlefield
                  ? !entranceWaiting &&
                    !choosingGrant &&
                    judgmentPanelVisible &&
                    isJudgmentPanelRelevant &&
                    judgmentPanelOpen
                  : showDesktopJudgment
              }
              onClose={handleJudgmentPanelClose}
              docked={!isMobileBattlefield && canDockBattlePanel}
              mobilePortalTarget={boardRoot}
            />
            {!isMobileBattlefield && (
              <>
                {!entranceWaiting && canShowPublicBattleLog && (
                  <PublicBattleLogPanel docked={canDockBattlePanel} />
                )}
                {canShowDebugLog && (
                  <GameLog
                    isOpen={showDesktopDebugLog}
                    onClose={() => setDesktopDebugLogOpen(false)}
                    docked={canDockBattlePanel}
                  />
                )}
              </>
            )}
          </div>
          {isMobileBattlefield ? (
            <div
              className={cn(
                'relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:hidden',
                !(mulliganPanelOpen && mulliganPanelVisible) && 'z-10'
              )}
            >
              <div className="battle-mobile-header safe-top shrink-0 px-2.5 pt-2.5">
                <div
                  data-battle-phase-access
                  className="battle-mobile-phase-header relative z-[var(--z-battle-chrome)] rounded-xl border border-[var(--border-default)] bg-[color:color-mix(in_srgb,var(--bg-surface)_94%,transparent)] px-2.5 py-0.5 shadow-none backdrop-blur-[2px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    {showLeaveLocalGameButton || showRestartGameButton ? (
                      <div className="flex shrink-0 items-center gap-1">
                        {showLeaveLocalGameButton && (
                          <button
                            type="button"
                            onClick={onLeaveLocalGame}
                            className="button-ghost inline-flex h-9 shrink-0 items-center justify-center gap-1 px-2 text-xs"
                            title={leaveLocalGameButtonTitle}
                          >
                            <DoorOpen size={15} />
                            离开
                          </button>
                        )}
                        {showRestartGameButton && (
                          <button
                            type="button"
                            onClick={onRestartGame}
                            className="button-ghost inline-flex h-9 shrink-0 items-center justify-center gap-1 px-2 text-xs"
                            title="重开对局"
                            aria-label="重开对局"
                          >
                            <RotateCcw size={15} />
                            重开
                          </button>
                        )}
                      </div>
                    ) : mobileHeaderActions ? (
                      <div data-mobile-header-actions className="flex shrink-0 items-center gap-1">
                        {mobileHeaderActions}
                      </div>
                    ) : null}

                    <div className="ml-auto flex shrink-0 items-center gap-2">
                      {matchView && (
                        <HextechSummary
                          match={matchView}
                          onActivate={isReadOnly ? undefined : setHextechAbilityInstanceId}
                        />
                      )}
                      <BattleSettingsMenu
                        battleStage={props.battleStage}
                        onShowHelp={onShowHelp}
                        compact
                        showMemberOverwrite={!isReadOnly}
                        askMemberOverwrite={askMemberOverwrite}
                        onAskMemberOverwriteChange={changeAskMemberOverwrite}
                        showBattleEffects={!isReadOnly}
                        battleEffectsEnabled={battleEffectsEnabled}
                        onBattleEffectsChange={changeBattleEffectsEnabled}
                      />
                    </div>
                  </div>
                </div>

                <div
                  data-battle-phase-access
                  className="battle-mobile-seat-summary relative mt-1.5 grid grid-cols-2 items-center gap-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--border-default)_42%,transparent)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_18%,transparent)] px-1.5 py-1.5 shadow-none backdrop-blur-[2px]"
                >
                  {capabilities.canSwitchPerspective ? (
                    (['FIRST', 'SECOND'] as const).map((seat) => {
                      const identity = getPlayerIdentityForSeat(seat);
                      const isCurrentPerspective = seat === selfSeat;
                      const handCount = playerViewState.table.zones[`${seat}_HAND`]?.count ?? 0;
                      const seatLabel = seat === 'FIRST' ? 'P1' : 'P2';
                      return (
                        <button
                          key={seat}
                          type="button"
                          data-player-identity-seat={seat}
                          onClick={() => handleMobilePerspectiveSelect(seat)}
                          aria-pressed={isCurrentPerspective}
                          aria-label={`${seatLabel} ${identity?.name ?? '玩家'}，手牌 ${handCount} 张${
                            isCurrentPerspective ? '，当前视角' : '，切换至此视角'
                          }`}
                          className={cn(
                            'flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition',
                            isCurrentPerspective
                              ? 'border-[color:color-mix(in_srgb,var(--accent-primary)_58%,var(--border-subtle))] bg-[color:color-mix(in_srgb,var(--accent-primary)_18%,transparent)] text-[var(--text-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_16%,transparent)]'
                              : 'border-transparent bg-[color:color-mix(in_srgb,var(--bg-overlay)_16%,transparent)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:bg-[color:color-mix(in_srgb,var(--bg-overlay)_42%,transparent)]'
                          )}
                        >
                          <span
                            className={cn(
                              'shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold',
                              isCurrentPerspective
                                ? 'bg-[var(--accent-primary)] text-white'
                                : 'bg-[var(--bg-overlay)] text-[var(--text-secondary)]'
                            )}
                          >
                            {seatLabel}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">
                            {identity?.name ?? '玩家'}
                          </span>
                          <span
                            data-mobile-player-hand-count={seat}
                            className="battle-zone-label battle-zone-count"
                          >
                            手牌 {handCount}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <>
                      <button
                        type="button"
                        data-player-identity-seat={opponentSeat}
                        data-mobile-player-status-seat={opponentSeat}
                        data-mobile-active-player={
                          resolvedActiveSeat === opponentSeat ? 'true' : undefined
                        }
                        onClick={handleMobileOpponentAction}
                        aria-pressed={mobilePanel === 'opponent'}
                        aria-label={`${opponentIdentity?.name ?? '对手'}，手牌 ${opponentHandCount} 张，${isSolitaire ? '查看对墙打对手战场' : '查看对手战场'}${resolvedActiveSeat === opponentSeat ? '，当前行动玩家' : ''}`}
                        className={cn(
                          'flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition hover:border-[var(--border-default)] hover:bg-[color:color-mix(in_srgb,var(--bg-overlay)_42%,transparent)]',
                          getMobilePlayerStatusStateClass(
                            mobilePanel === 'opponent',
                            resolvedActiveSeat === opponentSeat
                          )
                        )}
                        title={isSolitaire ? '查看对墙打对手战场' : '查看对手战场'}
                      >
                        <UserRound size={14} className="shrink-0" />
                        <span className="min-w-0 truncate text-[11px] font-semibold text-[var(--text-primary)]">
                          {opponentIdentity?.name ?? '对手'}
                        </span>
                        <span
                          data-mobile-player-hand-count={opponentSeat}
                          className="battle-zone-label battle-zone-count"
                        >
                          手牌 {opponentHandCount}
                        </span>
                      </button>
                      <button
                        type="button"
                        data-mobile-player-status-seat={selfSeat}
                        data-mobile-active-player={
                          resolvedActiveSeat === selfSeat ? 'true' : undefined
                        }
                        onClick={() => setMobilePanel(null)}
                        aria-pressed={mobilePanel !== 'opponent'}
                        aria-label={`${selfIdentity?.name ?? '己方'}，手牌 ${selfHandCount} 张，返回己方战场${resolvedActiveSeat === selfSeat ? '，当前行动玩家' : ''}`}
                        className={cn(
                          'flex min-w-0 items-center justify-end gap-1.5 rounded-lg border px-2 py-1.5 text-left transition hover:border-[var(--border-default)] hover:bg-[color:color-mix(in_srgb,var(--bg-overlay)_42%,transparent)]',
                          getMobilePlayerStatusStateClass(
                            mobilePanel !== 'opponent',
                            resolvedActiveSeat === selfSeat
                          )
                        )}
                        title="返回己方战场"
                      >
                        <span className="min-w-0 truncate text-right text-[11px] font-semibold text-[var(--text-primary)]">
                          {selfIdentity?.name ?? '己方'}
                        </span>
                        <span
                          data-mobile-player-hand-count={selfSeat}
                          className="battle-zone-label battle-zone-count"
                        >
                          手牌 {selfHandCount}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="battle-mobile-workspace min-h-0 flex-1 px-2 pb-[calc(env(safe-area-inset-bottom)+4.5rem+32px)] pt-1.5">
                <motion.div
                  key={`mobile-perspective-${selfSeat}`}
                  data-perspective-surface="mobile-self"
                  initial={{
                    opacity: 0,
                    y: prefersReducedMotion ? 0 : 10,
                    scale: prefersReducedMotion ? 1 : 0.995,
                  }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.08 : 0.18,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="battle-mobile-surface flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-[color:color-mix(in_srgb,var(--border-default)_34%,transparent)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_10%,transparent)] shadow-none"
                >
                  <div className="min-h-0 flex-1 overflow-hidden">
                    <PlayerArea
                      interactionSuspended={entranceWaiting}
                      playerSeat={selfSeat}
                      isOpponent={false}
                      isActive={resolvedActiveSeat === selfSeat}
                      suppressActiveEffectVisuals={isActiveEffectUiSuspended}
                      isInspectionZoneCollapsed={isInspectionZoneCollapsed}
                      onInspectionZoneCollapsedChange={setInspectionZoneCollapsed}
                      selectedHandCardActionCardId={selectedHandCardActionCardId}
                      selectedHandCardActions={selectedHandCardActions}
                      suppressSelectedHandCardActionMenu={!!activeMemberPlayOptionSelection}
                      onSelectedHandCardAction={handleSelectedHandCardAction}
                      onPlayMemberToSlot={requestPlayMember}
                    />
                  </div>
                </motion.div>
              </div>

              <div
                className={cn(
                  'battle-mobile-actions safe-bottom fixed inset-x-2 bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-[65] grid gap-1 md:hidden',
                  mobileActionGridClass
                )}
              >
                <button
                  type="button"
                  onClick={handleMobileOpponentAction}
                  className="relative inline-flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-[color:color-mix(in_srgb,var(--border-default)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_28%,transparent)] px-1.5 py-1.5 text-[10px] font-semibold text-[var(--text-secondary)] shadow-none backdrop-blur-[2px] transition hover:border-[var(--border-default)] hover:bg-[color:color-mix(in_srgb,var(--bg-frosted)_42%,transparent)] hover:text-[var(--text-primary)]"
                  aria-label={
                    capabilities.canSwitchPerspective
                      ? `切换至 ${opponentIdentity?.name ?? '对手'} 视角`
                      : undefined
                  }
                  title={
                    capabilities.canSwitchPerspective
                      ? `切换至 ${opponentIdentity?.name ?? '对手'} 视角`
                      : isSolitaire
                        ? '查看对墙打对手战场'
                        : '查看对手战场'
                  }
                >
                  {capabilities.canSwitchPerspective ? (
                    <ArrowRightLeft size={16} />
                  ) : (
                    <Swords size={16} />
                  )}
                  <span className="truncate">
                    {capabilities.canSwitchPerspective ? '视角' : '对手'}
                  </span>
                </button>

                {primaryMobileLogPanel && (
                  <button
                    type="button"
                    onClick={() => setMobilePanel(primaryMobileLogPanel)}
                    className="relative inline-flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-[color:color-mix(in_srgb,var(--border-default)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_28%,transparent)] px-1.5 py-1.5 text-[10px] font-semibold text-[var(--text-secondary)] shadow-none backdrop-blur-[2px] transition hover:border-[var(--border-default)] hover:bg-[color:color-mix(in_srgb,var(--bg-frosted)_42%,transparent)] hover:text-[var(--text-primary)]"
                    title={canShowPublicBattleLog ? '查看公开对局日志' : '查看调试日志'}
                  >
                    <ScrollText size={16} />
                    <span className="truncate">{canShowPublicBattleLog ? '对局' : '日志'}</span>
                    {primaryMobileLogCount > 0 && (
                      <span className="absolute right-1 top-1 min-w-4 rounded-full bg-[var(--accent-primary)] px-1 text-[10px] leading-4 text-white shadow-[var(--shadow-sm)]">
                        {primaryMobileLogBadge}
                      </span>
                    )}
                  </button>
                )}

                {showMobileFreePlay && (
                  <button
                    type="button"
                    onClick={() => setFreePlayEnabled(!freePlayEnabled)}
                    disabled={manualOperationSwitchDisabled}
                    aria-pressed={freePlayEnabled}
                    className={cn(
                      'relative inline-flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1.5 text-[10px] font-semibold shadow-none backdrop-blur-[2px] transition',
                      freePlayEnabled
                        ? 'border-[color:color-mix(in_srgb,var(--semantic-warning)_68%,transparent)] bg-[color:color-mix(in_srgb,var(--semantic-warning)_20%,var(--bg-frosted))] text-[var(--semantic-warning)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--semantic-warning)_22%,transparent),0_0_18px_color-mix(in_srgb,var(--semantic-warning)_20%,transparent)]'
                        : 'border-[color:color-mix(in_srgb,var(--border-default)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_28%,transparent)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:bg-[color:color-mix(in_srgb,var(--bg-frosted)_42%,transparent)] hover:text-[var(--text-primary)]'
                    )}
                    title={freePlayControlTitle}
                  >
                    <Zap size={16} className={cn(freePlayEnabled && 'fill-current')} />
                    <span className="truncate">{freePlayEnabled ? '自由' : '规则'}</span>
                  </button>
                )}

                {canShowUndo && (
                  <button
                    type="button"
                    onClick={undoLastStep}
                    disabled={!canUndoLastStep}
                    className={cn(
                      'relative inline-flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-[color:color-mix(in_srgb,var(--border-default)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_28%,transparent)] px-1.5 py-1.5 text-[10px] font-semibold text-[var(--text-secondary)] shadow-none backdrop-blur-[2px] transition hover:border-[var(--border-default)] hover:bg-[color:color-mix(in_srgb,var(--bg-frosted)_42%,transparent)] hover:text-[var(--text-primary)]',
                      !canUndoLastStep &&
                        'cursor-not-allowed opacity-50 hover:border-[color:color-mix(in_srgb,var(--border-default)_50%,transparent)] hover:bg-[color:color-mix(in_srgb,var(--bg-frosted)_28%,transparent)] hover:text-[var(--text-secondary)]'
                    )}
                    title={undoButtonLabel}
                  >
                    <Undo2 size={16} />
                    <span className="truncate">{mobileUndoButtonLabel}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleOpenJudgmentPanel}
                  disabled={!isJudgmentPanelRelevant}
                  aria-expanded={judgmentPanelOpen}
                  aria-controls="judgment-panel"
                  aria-label={
                    isJudgmentPanelRelevant ? '打开应援/判定区' : '当前没有可打开的应援/判定区'
                  }
                  className={cn(
                    'relative inline-flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border border-[color:color-mix(in_srgb,var(--border-default)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_28%,transparent)] px-1.5 py-1.5 text-[10px] font-semibold text-[var(--text-secondary)] shadow-none backdrop-blur-[2px] transition hover:border-[var(--border-default)] hover:bg-[color:color-mix(in_srgb,var(--bg-frosted)_42%,transparent)] hover:text-[var(--text-primary)]',
                    isJudgmentPanelRelevant &&
                      'border-[color:color-mix(in_srgb,var(--accent-primary)_45%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--accent-primary)_16%,var(--bg-frosted))] text-[var(--accent-primary)]',
                    !isJudgmentPanelRelevant &&
                      'cursor-not-allowed opacity-50 hover:border-[color:color-mix(in_srgb,var(--border-default)_50%,transparent)] hover:bg-[color:color-mix(in_srgb,var(--bg-frosted)_28%,transparent)] hover:text-[var(--text-secondary)]'
                  )}
                  title={
                    isJudgmentPanelRelevant ? '打开应援/判定区' : '当前没有可打开的应援/判定区'
                  }
                >
                  <PanelLeftOpen size={16} />
                  <span className="truncate">判定</span>
                </button>
              </div>

              <AnimatePresence>
                {showMobilePanel && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="modal-backdrop fixed inset-0 z-[85] md:hidden"
                      onClick={() => setMobilePanel(null)}
                    />
                    <motion.div
                      initial={{ y: '100%' }}
                      animate={{ y: 0 }}
                      exit={{ y: '100%' }}
                      transition={{ type: 'tween', duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
                      className="battle-mobile-drawer safe-bottom fixed inset-x-0 bottom-0 z-[90] flex max-h-[var(--battle-viewport-height-82)] min-h-[var(--battle-viewport-height-52)] flex-col overflow-hidden rounded-t-[24px] border border-b-0 border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] md:hidden"
                      style={
                        mobilePanel === 'opponent'
                          ? {
                              height: 'var(--battle-viewport-height-88)',
                              maxHeight: 'var(--battle-viewport-height-88)',
                            }
                          : undefined
                      }
                    >
                      <div className="shrink-0 px-4 pb-2 pt-3">
                        <div className="mb-3 flex justify-center">
                          <div className="h-1.5 w-12 rounded-full bg-[var(--border-default)]" />
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-[var(--text-primary)]">
                              {mobilePanelTitle}
                            </div>
                            <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {mobilePanel === 'opponent'
                                ? (opponentIdentity?.name ?? opponentSeat)
                                : mobilePanel === 'publicLog'
                                  ? `${publicLogCount} 条公开事件`
                                  : `${logCount} 条记录`}
                            </div>
                          </div>
                          <button
                            type="button"
                            aria-label={`关闭${mobilePanelTitle}`}
                            onClick={() => setMobilePanel(null)}
                            className="button-icon h-9 w-9 shrink-0"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </div>

                      {mobilePanel === 'opponent' ? (
                        <div className="min-h-0 flex-1 overflow-hidden px-2 pb-20">
                          <div className="h-full overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
                            <PlayerArea
                              interactionSuspended={entranceWaiting}
                              playerSeat={opponentSeat}
                              isOpponent={true}
                              isActive={resolvedActiveSeat === opponentSeat}
                              suppressActiveEffectVisuals={isActiveEffectUiSuspended}
                              isInspectionZoneCollapsed={isInspectionZoneCollapsed}
                              onInspectionZoneCollapsedChange={setInspectionZoneCollapsed}
                            />
                          </div>
                        </div>
                      ) : mobilePanel === 'publicLog' ? (
                        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-2 pb-3">
                          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
                            <PublicBattleLogContent active={mobilePanel === 'publicLog'} />
                          </div>
                        </div>
                      ) : (
                        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-2 pb-3">
                          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
                            <GameLogContent active={mobilePanel === 'log'} />
                          </div>
                        </div>
                      )}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <>
              <div data-battle-tabletop className="relative flex min-h-0 min-w-0 flex-1 flex-col">
                {/* 对手区域 (顶部) - 包含成员槽位和对手 Live 区 */}
                <motion.div
                  key={`desktop-opponent-${opponentSeat}`}
                  data-perspective-surface="desktop-opponent"
                  initial={{ opacity: 0, y: prefersReducedMotion ? 0 : -10 }}
                  animate={{ opacity: isSolitaire ? 0.12 : 1, y: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.08 : 0.18,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className={`relative flex-[5] min-h-0 overflow-hidden ${
                    isSolitaire ? 'opacity-[0.12] pointer-events-none' : ''
                  }`}
                >
                  <PlayerArea
                    interactionSuspended={entranceWaiting}
                    playerSeat={opponentSeat}
                    isOpponent={true}
                    isActive={resolvedActiveSeat === opponentSeat}
                    suppressActiveEffectVisuals={isActiveEffectUiSuspended}
                    isInspectionZoneCollapsed={isInspectionZoneCollapsed}
                    onInspectionZoneCollapsedChange={setInspectionZoneCollapsed}
                  />
                </motion.div>

                {/* VS 分隔线 (中央) - 对墙打模式下弱化 */}
                <div
                  className="relative flex h-[24px] flex-shrink-0 items-center justify-center border-y"
                  style={{
                    borderColor: isSolitaire
                      ? 'color-mix(in srgb, var(--border-default) 30%, transparent)'
                      : 'var(--border-default)',
                    background: isSolitaire
                      ? 'color-mix(in srgb, var(--bg-overlay) 16%, transparent)'
                      : 'linear-gradient(90deg, transparent, color-mix(in srgb, var(--accent-primary) 12%, transparent), color-mix(in srgb, var(--accent-secondary) 12%, transparent), transparent)',
                  }}
                >
                  <span
                    className="px-4 text-lg font-bold tracking-[0.08em]"
                    style={{
                      color: isSolitaire ? 'var(--text-muted)' : 'var(--accent-primary)',
                      textShadow: isSolitaire
                        ? 'none'
                        : '0 0 12px color-mix(in srgb, var(--accent-primary) 35%, transparent)',
                    }}
                  >
                    VS
                  </span>
                </div>

                {/* 己方区域 (底部) - 包含己方 Live 区和成员槽位 */}
                <motion.div
                  key={`desktop-self-${selfSeat}`}
                  data-perspective-surface="desktop-self"
                  initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.08 : 0.18,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="flex-[5] min-h-0 overflow-hidden"
                >
                  <PlayerArea
                    interactionSuspended={entranceWaiting}
                    playerSeat={selfSeat}
                    isOpponent={false}
                    isActive={resolvedActiveSeat === selfSeat}
                    suppressActiveEffectVisuals={isActiveEffectUiSuspended}
                    isInspectionZoneCollapsed={isInspectionZoneCollapsed}
                    onInspectionZoneCollapsedChange={setInspectionZoneCollapsed}
                    selectedHandCardActionCardId={selectedHandCardActionCardId}
                    selectedHandCardActions={selectedHandCardActions}
                    suppressSelectedHandCardActionMenu={!!activeMemberPlayOptionSelection}
                    onSelectedHandCardAction={handleSelectedHandCardAction}
                    onPlayMemberToSlot={requestPlayMember}
                  />
                </motion.div>
              </div>
              {isJudgmentPanelRelevant &&
                !judgmentPanelOpen &&
                !showDesktopPublicLog &&
                !showDesktopDebugLog && (
                  <button
                    type="button"
                    onClick={handleOpenJudgmentPanel}
                    aria-expanded={false}
                    aria-controls="judgment-panel"
                    className="group absolute left-0 top-1/2 z-[var(--z-battle-chrome)] flex h-16 w-11 -translate-y-1/2 items-center justify-center rounded-r-lg border border-l-0 border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-[var(--shadow-md)] hover:text-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                    aria-label="打开应援/判定区"
                    title="打开应援/判定区"
                  >
                    <PanelLeftOpen size={18} strokeWidth={1.9} />
                  </button>
                )}
              {headerOverlay && (
                <div className="absolute left-4 top-2 z-[var(--z-battle-action-menu)] flex max-h-[calc(100%-1rem)] max-w-[calc(100%-2rem)] flex-col items-start gap-2 overflow-y-auto">
                  {headerOverlay}
                </div>
              )}
            </>
          )}
        </div>

        {isMobileBattlefield && mobileFloatingHeaderActions && (
          <div
            data-battle-phase-access
            className="absolute left-5 top-[calc(env(safe-area-inset-top)+1rem)] z-[var(--z-battle-chrome)]"
          >
            {mobileFloatingHeaderActions}
          </div>
        )}
        {isMobileBattlefield && headerOverlay && (
          <div
            data-battle-phase-access
            className="absolute left-2 top-[calc(env(safe-area-inset-top)+4rem)] z-[var(--z-battle-action-menu)] flex max-h-[calc(100%-5rem)] max-w-[calc(100%-1rem)] flex-col items-start gap-2 overflow-y-auto"
          >
            {headerOverlay}
          </div>
        )}

        <div ref={attachInteractionSurface} />

        {/* 阶段提示横幅 */}
        <PhaseBanner />

        {/* 卡牌详情浮窗 */}
        {!entranceWaiting && <CardDetailOverlay />}

        {/* Live 结果动画 */}
        <LiveResultAnimation
          visible={
            !entranceWaiting && !isReadOnly && shouldShowWinnerAnimation && showResultVisuals
          }
          isViewerWinner={isViewerWinnerInCurrentLive}
          scoreInfo={
            shouldShowWinnerAnimation
              ? ({
                  selfScore: viewerLiveScore,
                  opponentScore: opponentLiveScore,
                  selfWon: viewerLiveWinner,
                  opponentWon: opponentLiveWinner,
                  isDraw: isLiveDraw(),
                } as LiveScoreInfo)
              : null
          }
          animationKey={liveResultAnimationKey}
          autoComplete={false}
          onComplete={handleLiveAnimationComplete}
        />

        {/* 拖拽覆盖层 - 显示正在拖拽的卡牌 */}
        <DragOverlay
          dropAnimation={entranceWaiting || activeDragFromZone === ZoneType.HAND ? null : undefined}
        >
          {activeCard ? (
            <DragOverlayCard
              card={activeCard}
              fromZone={activeDragFromZone}
              faceOverlay={
                activeDragFromZone === ZoneType.MEMBER_SLOT ? (
                  <>
                    <SerasLockSeal
                      objectId={`obj_${activeCard.instanceId}`}
                      prohibition={
                        playerViewState?.objects[`obj_${activeCard.instanceId}`]
                          ?.activatedAbilityProhibition
                      }
                      viewIdentity={`${playerViewState?.match.matchId}:${playerViewState?.match.viewerSeat}`}
                      enabled={!textOnly && battleEffectsEnabled && canShowCardEntrance}
                    />
                    <IzumiProtection
                      objectId={`obj_${activeCard.instanceId}`}
                      protection={
                        playerViewState?.objects[`obj_${activeCard.instanceId}`]
                          ?.opponentWaitProtection
                      }
                      viewIdentity={`${playerViewState?.match.matchId}:${playerViewState?.match.viewerSeat}`}
                      enabled={!textOnly && battleEffectsEnabled && canShowCardEntrance}
                    />
                    <KotoriRelayHeart
                      objectId={`obj_${activeCard.instanceId}`}
                      active={
                        playerViewState?.objects[`obj_${activeCard.instanceId}`]
                          ?.kotoriMuseRelayBonus
                      }
                      enabled={!textOnly && battleEffectsEnabled && canShowCardEntrance}
                    />
                  </>
                ) : undefined
              }
            />
          ) : activeCardId ? (
            <div className="battle-card-face h-[112px] w-[80px] overflow-hidden shadow-lg">
              <PresentationImage
                src="/back.jpg"
                alt="Card Back"
                className="h-full w-full object-cover"
              />
            </div>
          ) : null}
        </DragOverlay>
      </div>
      {/* Measure after the hand has followed incoming cards in its layout effect. */}
      <BattleAnimationLayer />
      <AiEffectsLayer />
      <NicoEffectsLayer />
    </div>
  );
  return (
    <BattleEffectsContext.Provider value={!textOnly && battleEffectsEnabled}>
      <AbilityActivationProvider>
        <DndContext
          sensors={sensors}
          collisionDetection={battleCollisionDetection}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={clearDragInteractionState}
        >
          {(capabilities.surface === 'SOLITAIRE' || capabilities.surface === 'LOCAL_DEBUG') &&
            !isReadOnly &&
            playerViewState.match.solitaireBonus && (
              <SolitaireBonusAssistant
                key={playerViewState.match.matchId}
                state={playerViewState}
                localDebug={capabilities.surface === 'LOCAL_DEBUG'}
                view={playerViewState.match.solitaireBonus}
              />
            )}
          {createPortal(interactionPanels, interactionContainer)}
          {canShowCardEntrance &&
            createPortal(
              <Suspense fallback={null}>
                <CardEntranceLayer
                  enabled={!textOnly && battleEffectsEnabled}
                  opponentTableVisible={!isMobileBattlefield}
                />
              </Suspense>,
              entranceContainer
            )}
          {props.battleStage?.enabled && !textOnly && (
            <StageLayer onUnavailable={props.battleStage.onUnavailable} />
          )}
          {textOnly ? (
            <ExcelBattleBoard
              view={playerViewState}
              phaseLabel={`${phaseInfo?.name ?? currentPhase}${subPhaseInfo ? ` / ${subPhaseInfo.name}` : ''}`}
              actions={
                <>
                  <div ref={attachEntranceSurface} className="contents" />
                  <div ref={attachInteractionSurface} />
                  <CardDetailOverlay />
                </>
              }
              judgment={
                isJudgmentPanelRelevant ? (
                  <JudgmentPanel
                    isOpen={judgmentPanelOpen}
                    onClose={handleJudgmentPanelClose}
                    docked
                  />
                ) : null
              }
              header={desktopHeaderActions}
              headerOverlay={headerOverlay}
              buildActions={buildDragBattleActionIntents}
              execute={executeBattleActionPayload}
              handActions={selectedHandCardActions}
              handActionCardId={selectedHandCardActionCardId}
              onHandAction={handleSelectedHandCardAction}
              onLeave={showLeaveLocalGameButton ? onLeaveLocalGame : undefined}
              onRestart={showRestartGameButton ? onRestartGame : undefined}
            />
          ) : (
            ordinaryBoard
          )}
        </DndContext>
      </AbilityActivationProvider>
    </BattleEffectsContext.Provider>
  );
}

function resolveSpecialDragTarget(targetId: string): SpecialDragTarget | null {
  if (targetId.startsWith(INSPECTION_TARGET_PREFIX)) {
    const suffix = targetId.slice(INSPECTION_TARGET_PREFIX.length);
    switch (suffix) {
      case 'hand':
        return { kind: 'inspection', action: 'HAND' };
      case 'waiting-room':
        return { kind: 'inspection', action: 'WAITING_ROOM' };
      case 'main-deck-top':
        return { kind: 'inspection', action: 'MAIN_DECK_TOP' };
      case 'main-deck-bottom':
        return { kind: 'inspection', action: 'MAIN_DECK_BOTTOM' };
      default:
        return null;
    }
  }

  if (targetId.startsWith(RESOLUTION_TARGET_PREFIX)) {
    const suffix = targetId.slice(RESOLUTION_TARGET_PREFIX.length);
    switch (suffix) {
      case 'hand':
        return { kind: 'resolution', action: 'HAND' };
      case 'waiting-room':
        return { kind: 'resolution', action: 'WAITING_ROOM' };
      case 'main-deck-top':
        return { kind: 'resolution', action: 'MAIN_DECK_TOP' };
      default:
        return null;
    }
  }

  return null;
}

function DragOverlayCard({
  card,
  fromZone,
  faceOverlay,
}: {
  readonly card: VisibleCardPresentation;
  readonly fromZone: ZoneType | null;
  readonly faceOverlay?: ReactNode;
}) {
  // dnd-kit can retain a return copy after release. Hand off only once the
  // view confirms this card entered LIVE, so cancelled drops still return.
  const placedInLive = useGameStore(
    (state) =>
      fromZone === ZoneType.HAND && state.findViewerCardZone(card.instanceId) === ZoneType.LIVE_ZONE
  );
  if (placedInLive) return null;

  const cardContent = (
    <Card
      cardData={card.cardData as AnyCardData}
      instanceId={card.instanceId}
      imagePath={card.imagePath}
      size="sm"
      faceUp={true}
      showHover={false}
      faceOverlay={faceOverlay}
      className={fromZone === ZoneType.HAND ? 'battle-drag-hand-card' : undefined}
    />
  );

  if (!isHorizontalDragPreviewZone(fromZone)) {
    return (
      <div data-battle-drag-card={card.instanceId} data-battle-animation-ignore="true">
        {cardContent}
      </div>
    );
  }

  return (
    <div className="flex h-[80px] w-[112px] items-center justify-center">
      <div className="-rotate-90 origin-center">{cardContent}</div>
    </div>
  );
}

function isHorizontalDragPreviewZone(zone: ZoneType | null): boolean {
  return zone === ZoneType.LIVE_ZONE || zone === ZoneType.SUCCESS_ZONE;
}

export default GameBoard;
