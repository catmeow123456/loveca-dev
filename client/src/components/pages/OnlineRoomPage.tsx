import type { CasualRuleMode } from '@game/online/casual-table-types';
import { CasualRuleBadge } from '@/components/common/CasualRuleSelector';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  CircleDot,
  Copy,
  Crown,
  DoorOpen,
  Eye,
  Flag,
  Hand,
  HandFist,
  Loader2,
  RefreshCw,
  RotateCcw,
  Scissors,
  Shield,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog, DeckSelector, type DeckDisplayItem, PageHeader } from '@/components/common';
import { BattleViewportShell, GameBoard, MatchChat } from '@/components/game';
import type { BattleStageSetting } from '@/components/game/cloud-stage/useStagePreferences';
import { PreMatchBriefingModal } from '@/components/game/PreMatchBriefingModal';
import { readHideAutomaticBattleHelp } from '@/lib/battleHelpPreference';
import { PublicBattleLogButton } from '@/components/game/PublicBattleLog';
import { RankedSeasonNoticeDialog } from '@/components/ranked/RankedSeasonNoticeDialog';
import { ThemeDeckAssignmentIntro } from '@/components/theme-table/ThemeDeckAssignmentIntro';
import { useDeckStore } from '@/store/deckStore';
import { useGameStore } from '@/store/gameStore';
import { useCasualTableStore } from '@/store/casualTableStore';
import { openCasualDestination } from '@/lib/casualNavigation';
import { useRankedStore } from '@/store/rankedStore';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useThemeTableStore } from '@/store/themeTableStore';
import {
  acceptOnlineRoomRestart,
  cancelOnlineRoomRestart,
  endOnlineThemeRoom,
  fetchOnlineMatchSnapshot,
  fetchOnlineRoom,
  leaveOnlineRoom,
  lockOnlineRoomDeck,
  chooseOnlineOpeningTurnOrder,
  readyOnlineRoomStart,
  replayOnlineOpeningRps,
  rejectOnlineRoomRestart,
  requestOnlineRoomRestart,
  submitOnlineOpeningRps,
  updateOnlineRoomSpectatorEntry,
} from '@/lib/onlineClient';
import {
  createDeckRecordCardTypeResolver,
  isDeckRecordValidForCurrentCardPool,
} from '@/lib/deckRecordUtils';
import { buildDeckDisplayItems } from '@/lib/deckDisplay';
import { useDeckPointTableRules } from '@/hooks/useDeckPointTable';
import {
  choosePreferredDeck,
  DECK_SELECTION_PREFERENCE_KEYS,
  readLastUsedDeckId,
  writeLastUsedDeckId,
} from '@/lib/deckSelectionPreferences';
import { getOnlineRoomLeaveConfirmCopy } from '@/lib/leaveConfirmCopy';
import { getOpeningEndMessage } from '@/lib/roomLifecycleCopy';
import { getOnlineMatchEndCopy } from '@/lib/onlineMatchEndCopy';
import {
  getOnlineRoomPostMatchActionState,
  type OnlineRoomPostMatchActionState,
} from '@/lib/onlineRoomPostMatch';
import { SerialPollingScheduler } from '@/lib/asyncRequestControl';
import { getOnlineMatchPollInterval } from '@/lib/onlineMatchPolling';
import { ApiClientError } from '@/lib/apiClient';
import { formatBattleTimeoutSeconds, type BattleTimeoutConfig } from '@game/online/ranked-policy';
import type { ThemeTableEventView } from '@game/online/theme-table-types';
import { GameEndReason, GamePhase } from '@game/shared/types/enums';
import type {
  MatchEndView,
  OnlineRoomView,
  OpeningRpsGesture,
  OpeningTurnOrderChoice,
  Seat,
} from '@game/online';

const ROOM_POLL_INTERVAL_MS = 1200;
const ONLINE_ROOM_STORAGE_KEY = 'loveca.online.room';

type OpeningRpsChoiceView = NonNullable<OnlineRoomView['openingRps']>['choices'][number];
type LobbyPrimaryAction = {
  kind: 'LOCK' | 'REPLACE' | 'START';
  label: string;
  disabled: boolean;
  onClick: () => void;
};
type RpsToneClasses = {
  readonly bar: string;
  readonly border: string;
  readonly focus: string;
  readonly glow: string;
  readonly hover: string;
  readonly icon: string;
  readonly selected: string;
  readonly surface: string;
  readonly text: string;
};

interface OnlineRoomPageProps {
  battleStage?: BattleStageSetting;
  onBack: () => void;
  onBackToThemeTable: () => void;
  onImmersiveModeChange?: (immersive: boolean) => void;
  emoteCatalog: import('@game/online').OnlineMatchEmoteCatalog | null;
  battleTimeouts: BattleTimeoutConfig;
  onEmoteCatalogStale?: () => void | Promise<void>;
}

export function OnlineRoomPage({
  battleStage,
  onBack,
  onBackToThemeTable,
  onImmersiveModeChange,
  emoteCatalog,
  battleTimeouts,
  onEmoteCatalogStale,
}: OnlineRoomPageProps) {
  const pointTable = useDeckPointTableRules();
  const cloudDecks = useDeckStore((s) => s.cloudDecks);
  const cloudDeckLoadState = useDeckStore((s) => s.cloudDeckLoadState);
  const cloudError = useDeckStore((s) => s.cloudError);
  const ensureCloudDecks = useDeckStore((s) => s.ensureCloudDecks);
  const refreshCloudDecks = useDeckStore((s) => s.refreshCloudDecks);
  const isLoadingCloud = cloudDeckLoadState === 'LOADING';
  const isRefreshingCloud = cloudDeckLoadState === 'REFRESHING';

  const connectRemoteSession = useGameStore((s) => s.connectRemoteSession);
  const applyRemoteSnapshot = useGameStore((s) => s.applyRemoteSnapshot);
  const disconnectRemoteSession = useGameStore((s) => s.disconnectRemoteSession);
  const syncRemoteState = useGameStore((s) => s.syncRemoteState);
  const surrender = useGameStore((s) => s.surrender);
  const cardDataRegistry = useGameStore((s) => s.cardDataRegistry);
  const remoteSession = useGameStore((s) =>
    s.remoteSession?.source === 'ONLINE' ? s.remoteSession : null
  );
  const matchView = useGameStore((s) => s.getMatchView());
  const rankedOverview = useRankedStore((s) => s.overview);
  const themeQueueState = useThemeTableStore((s) => s.overview?.queue.state ?? 'IDLE');
  const themeEvent = useThemeTableStore((s) => s.overview?.event ?? null);
  const refreshThemeTable = useThemeTableStore((s) => s.refresh);
  const rankedSeasonName = rankedOverview?.season?.name ?? null;
  const rankedSeasonAnnouncement = rankedOverview?.season?.announcement ?? null;
  const rankedLeaderboardMatchCount =
    rankedOverview?.player?.placementRequired ??
    rankedOverview?.season?.placementMatchCount ??
    null;
  const validDecks = useMemo(
    () =>
      cloudDecks.filter((deck) =>
        isDeckRecordValidForCurrentCardPool(deck, cardDataRegistry, pointTable)
      ),
    [cardDataRegistry, cloudDecks, pointTable]
  );
  const [joinedRoomCode, setJoinedRoomCode] = useState<string | null>(null);
  const [room, setRoom] = useState<OnlineRoomView | null>(null);
  const effectiveBattleTimeouts = room?.status === 'IN_GAME' ? room.battleTimeouts : battleTimeouts;
  const rankedReturnToLobbyConfirmMessage = `返回大厅后可在 ${formatBattleTimeoutSeconds(
    effectiveBattleTimeouts.reconnectGracePeriodSeconds
  )}内回到对局；超时未返回将判负。`;
  const [selectedDeck, setSelectedDeck] = useState<DeckDisplayItem | null>(null);
  const [hasManualSelectedDeck, setHasManualSelectedDeck] = useState(false);
  const [lastUsedDeckId, setLastUsedDeckId] = useState(() =>
    readLastUsedDeckId(DECK_SELECTION_PREFERENCE_KEYS.onlineRoom)
  );
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false);
  const [isRankedReturnConfirmOpen, setIsRankedReturnConfirmOpen] = useState(false);
  const [isSurrenderConfirmOpen, setIsSurrenderConfirmOpen] = useState(false);
  const [isThemeEndConfirmOpen, setIsThemeEndConfirmOpen] = useState(false);
  const [shouldLeaveAfterSurrender, setShouldLeaveAfterSurrender] = useState(false);
  const [isOpeningTransitionPending, setIsOpeningTransitionPending] = useState(false);
  const [actionError, setError] = useState<string | null>(null);
  const [roomSyncError, setRoomSyncError] = useState<string | null>(null);
  const [matchSyncError, setMatchSyncError] = useState<string | null>(null);
  const error = actionError ?? roomSyncError ?? matchSyncError;
  const [restartError, setRestartError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBootstrappingMatch, setIsBootstrappingMatch] = useState(false);
  const [matchBootstrapError, setMatchBootstrapError] = useState<string | null>(null);
  const [matchBootstrapRetryToken, setMatchBootstrapRetryToken] = useState(0);
  const [briefingAcknowledged, setBriefingAcknowledged] = useState(readHideAutomaticBattleHelp);
  const [isUpdatingSpectatorEntry, setIsUpdatingSpectatorEntry] = useState(false);
  const [isRoomPanelOpen, setIsRoomPanelOpen] = useState(false);
  const roomTriggerRef = useRef<HTMLButtonElement>(null);
  const roomPanelRef = useRef<HTMLDivElement>(null);
  const [isRankedNoticeOpen, setIsRankedNoticeOpen] = useState(false);
  const [roomCodeCopied, setRoomCodeCopied] = useState(false);
  const [showOpponentReturnedNotice, setShowOpponentReturnedNotice] = useState(false);
  const isMobileBattlefield = useMediaQuery('(max-width: 767px)');
  const roomCodeCopyTimerRef = useRef<number | null>(null);
  const opponentReturnedTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isRoomPanelOpen) return;
    roomPanelRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const dismiss = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (
        roomTriggerRef.current?.contains(event.target) ||
        roomPanelRef.current?.contains(event.target)
      )
        return;
      setIsRoomPanelOpen(false);
    };
    const dismissForEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setIsRoomPanelOpen(false);
      roomTriggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', dismissForEscape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', dismissForEscape);
    };
  }, [isRoomPanelOpen]);
  const previousOpponentPresenceRef = useRef<OnlineRoomView['members'][number]['presence'] | null>(
    null
  );
  const wasThemeTableRoomRef = useRef(false);
  const resolveDeckRecordCardType = useMemo(
    () => createDeckRecordCardTypeResolver(cardDataRegistry),
    [cardDataRegistry]
  );
  const deckDisplayItems = useMemo(
    () =>
      buildDeckDisplayItems({
        cloudDecks: validDecks,
        resolveDeckRecordCardType,
        pointTable,
      }),
    [pointTable, resolveDeckRecordCardType, validDecks]
  );
  const preferredDeck = useMemo(
    () => choosePreferredDeck(deckDisplayItems, lastUsedDeckId),
    [deckDisplayItems, lastUsedDeckId]
  );

  useEffect(() => {
    const timer = window.setTimeout(
      () => setBriefingAcknowledged(readHideAutomaticBattleHelp()),
      0
    );
    return () => window.clearTimeout(timer);
  }, [room?.matchId]);

  useEffect(() => {
    void ensureCloudDecks();
  }, [ensureCloudDecks]);

  useEffect(() => {
    if (!selectedDeck) {
      return;
    }

    const refreshedDeck = deckDisplayItems.find(
      (deck) => deck.id === selectedDeck.id && deck.isValid
    );
    if (!refreshedDeck) {
      const timer = window.setTimeout(() => setSelectedDeck(null), 0);
      return () => window.clearTimeout(timer);
    }

    if (refreshedDeck !== selectedDeck) {
      const timer = window.setTimeout(() => setSelectedDeck(refreshedDeck), 0);
      return () => window.clearTimeout(timer);
    }
  }, [deckDisplayItems, selectedDeck]);

  useEffect(() => {
    if (selectedDeck || hasManualSelectedDeck || !preferredDeck.deck) {
      return;
    }

    const timer = window.setTimeout(() => setSelectedDeck(preferredDeck.deck), 0);
    return () => window.clearTimeout(timer);
  }, [hasManualSelectedDeck, preferredDeck.deck, selectedDeck]);

  useEffect(() => {
    const savedRoomCode = sessionStorage.getItem(ONLINE_ROOM_STORAGE_KEY);
    if (!savedRoomCode) {
      return;
    }

    const timer = window.setTimeout(() => {
      setJoinedRoomCode(savedRoomCode);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!joinedRoomCode) {
      return;
    }

    let cancelled = false;

    const pollRoom = async () => {
      try {
        const nextRoom = await fetchOnlineRoom(joinedRoomCode);
        if (!cancelled) {
          wasThemeTableRoomRef.current = Boolean(nextRoom.themeTableVersionId);
          setRoom(nextRoom);
          setRoomSyncError(null);
        }
      } catch (pollError) {
        if (!cancelled) {
          if (pollError instanceof ApiClientError && pollError.code === 'ONLINE_ROOM_NOT_FOUND') {
            const shouldRefreshThemeQueue = wasThemeTableRoomRef.current;
            clearOnlineRoomRecovery();
            disconnectRemoteSession();
            setRoom(null);
            setJoinedRoomCode(null);

            if (shouldRefreshThemeQueue) {
              onBackToThemeTable();
              void refreshThemeTable().catch(() => undefined);
            } else {
              setError(pollError instanceof Error ? pollError.message : '读取房间状态失败');
            }
            return;
          }
          setRoomSyncError(pollError instanceof Error ? pollError.message : '读取房间状态失败');
        }
      }
    };

    const scheduler = new SerialPollingScheduler({
      intervalMs: ROOM_POLL_INTERVAL_MS,
      poll: pollRoom,
    });
    scheduler.start();

    return () => {
      cancelled = true;
      scheduler.dispose();
    };
  }, [disconnectRemoteSession, joinedRoomCode, onBackToThemeTable, refreshThemeTable]);

  useEffect(() => {
    if (room?.status !== 'ENDED' || !room.themeTableVersionId) return;
    void refreshThemeTable().catch(() => undefined);
  }, [refreshThemeTable, room?.status, room?.themeTableVersionId]);

  useEffect(() => {
    if (!room?.themeTableVersionId || themeEvent?.id === room.themeTableVersionId) return;
    void refreshThemeTable().catch(() => undefined);
  }, [refreshThemeTable, room?.themeTableVersionId, themeEvent?.id]);

  useEffect(() => {
    if (!room?.matchId) {
      const timer = window.setTimeout(() => setMatchBootstrapError(null), 0);
      if (remoteSession) {
        disconnectRemoteSession();
      }
      return () => window.clearTimeout(timer);
    }

    if (remoteSession?.matchId === room.matchId) {
      return;
    }

    let cancelled = false;
    const bootstrapMatch = async () => {
      setIsBootstrappingMatch(true);
      setMatchBootstrapError(null);
      try {
        const snapshot = await fetchOnlineMatchSnapshot(room.matchId!);
        if (cancelled) {
          return;
        }

        connectRemoteSession({
          source: 'ONLINE',
          matchId: room.matchId!,
          seat: snapshot.seat,
          playerId: snapshot.playerId,
        });
        await applyRemoteSnapshot(snapshot);
        if (!cancelled) {
          setError(null);
        }
      } catch (bootstrapError) {
        if (!cancelled) {
          setMatchBootstrapError(
            bootstrapError instanceof Error ? bootstrapError.message : '同步联机对局失败'
          );
        }
      } finally {
        if (!cancelled) {
          setIsBootstrappingMatch(false);
        }
      }
    };

    void bootstrapMatch();

    return () => {
      cancelled = true;
    };
  }, [
    applyRemoteSnapshot,
    connectRemoteSession,
    disconnectRemoteSession,
    matchBootstrapRetryToken,
    remoteSession,
    room?.matchId,
  ]);

  useEffect(() => {
    if (room?.status !== 'IN_GAME' || !room.matchId || remoteSession?.matchId !== room.matchId) {
      return;
    }

    let cancelled = false;
    const entrance = () => {
      const view = useGameStore.getState().playerViewState;
      return view?.match.matchId === room.matchId && !view.match.endInfo
        ? view.match.entrance
        : undefined;
    };
    const scheduler = new SerialPollingScheduler({
      intervalMs: () => getOnlineMatchPollInterval(entrance()),
      poll: async () => {
        try {
          await syncRemoteState();
          if (!cancelled) setMatchSyncError(null);
        } catch (pollError) {
          if (!cancelled) {
            setMatchSyncError(pollError instanceof Error ? pollError.message : '同步联机对局失败');
          }
        }
      },
    });
    // Command responses can open/close a window between polls. ACK-only snapshots must not
    // keep postponing the next poll; each window/deadline change re-times it just once.
    let current = entrance();
    const unsubscribe = useGameStore.subscribe(() => {
      const next = entrance();
      if (next?.id !== current?.id || next?.deadlineAt !== current?.deadlineAt) {
        current = next;
        scheduler.refreshInterval();
      }
    });
    scheduler.start();

    return () => {
      cancelled = true;
      unsubscribe();
      scheduler.dispose();
    };
  }, [remoteSession?.matchId, room?.matchId, room?.status, syncRemoteState]);

  useEffect(() => {
    return () => {
      disconnectRemoteSession();
      if (roomCodeCopyTimerRef.current !== null) {
        window.clearTimeout(roomCodeCopyTimerRef.current);
      }
      if (opponentReturnedTimerRef.current !== null) {
        window.clearTimeout(opponentReturnedTimerRef.current);
      }
    };
  }, [disconnectRemoteSession]);

  const myMember = room?.members.find((member) => member.userId === room.currentUserId) ?? null;
  const opponentMember =
    room?.members.find((member) => member.userId !== room.currentUserId) ?? null;
  useEffect(() => {
    const presence = opponentMember?.presence ?? null;
    const previous = previousOpponentPresenceRef.current;
    previousOpponentPresenceRef.current = presence;
    if (!presence || previous === presence) {
      return;
    }

    if (presence === 'LEFT') {
      // Presence is polled external room state; the transient notice mirrors that transition.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShowOpponentReturnedNotice(false);
      return;
    }
    if (previous !== 'LEFT') {
      return;
    }
    setShowOpponentReturnedNotice(true);
    if (opponentReturnedTimerRef.current !== null) {
      window.clearTimeout(opponentReturnedTimerRef.current);
    }
    opponentReturnedTimerRef.current = window.setTimeout(() => {
      setShowOpponentReturnedNotice(false);
      opponentReturnedTimerRef.current = null;
    }, 6_000);
  }, [opponentMember?.presence]);
  const restartRequest = room?.casualTable ? null : (room?.restartRequest ?? null);
  const isRestartRequester = Boolean(
    restartRequest && restartRequest.requesterUserId === room?.currentUserId
  );
  const isRestartResponder = Boolean(
    restartRequest && restartRequest.responderUserId === room?.currentUserId
  );
  const restartRequesterName = restartRequest
    ? (room?.members.find((member) => member.userId === restartRequest.requesterUserId)
        ?.displayName ?? '对手')
    : null;
  const canRequestRestart = Boolean(
    room?.status === 'IN_GAME' &&
    !room.casualTable &&
    room.originKind !== 'RANKED' &&
    !room.themeTableVersionId &&
    !restartRequest &&
    opponentMember?.presence === 'ACTIVE'
  );
  const isMatchCompleted = matchView?.phase === GamePhase.GAME_END;
  const canSurrender = Boolean(
    room?.status === 'IN_GAME' && remoteSession?.source === 'ONLINE' && !isMatchCompleted
  );
  const canEndThemeRoom = Boolean(room?.themeTableVersionId && room.status === 'OPENING');
  const spectatorPresence = room?.spectatorPresence ?? { total: 0, viewers: [] };
  const mySpectatorRoomEntry =
    room?.spectatorRoomEntry?.seats.find((seat) => seat.seat === room.currentUserSeat) ?? null;
  const canLockDeck = Boolean(
    room && selectedDeck?.cloudDeck && room.status !== 'OPENING' && room.status !== 'IN_GAME'
  );
  const selectedDeckCanReplaceLockedDeck = Boolean(
    room &&
    myMember?.ready &&
    selectedDeck?.cloudDeck &&
    selectedDeck.cloudDeck.id !== myMember.lockedDeckId
  );
  const bothReady = Boolean(
    room && room.members.length === 2 && room.members.every((member) => member.ready)
  );
  const canClearSavedRoom = Boolean(joinedRoomCode && !room);
  const actionState = selectedDeckCanReplaceLockedDeck
    ? {
        title: `改用「${selectedDeck?.name ?? '所选卡组'}」`,
        detail: `当前已锁定「${myMember?.lockedDeckName ?? '原卡组'}」。`,
      }
    : getRoomActionState({
        room,
        myMember,
        bothReady,
        selectedDeckName: selectedDeck?.name,
      });
  const leaveConfirmCopy = useMemo(
    () => getOnlineRoomLeaveConfirmCopy(room?.status, room?.originKind, isMatchCompleted),
    [isMatchCompleted, room?.originKind, room?.status]
  );
  const postMatchActionState = useMemo(
    () =>
      room
        ? getOnlineRoomPostMatchActionState({
            originKind: room.originKind,
            casualTable: Boolean(room.casualTable),
            themeTableVersionId: room.themeTableVersionId,
            restartRole: isRestartRequester
              ? 'REQUESTER'
              : isRestartResponder
                ? 'RESPONDER'
                : 'NONE',
            opponentActive: opponentMember?.presence === 'ACTIVE',
          })
        : null,
    [isRestartRequester, isRestartResponder, opponentMember?.presence, room]
  );
  const roomEndMessage = !room?.endInfo
    ? null
    : getOpeningEndMessage(
        room.endInfo.reason,
        Boolean(room.themeTableVersionId && themeQueueState === 'WAITING')
      );

  const handleClearSavedRoomAndBack = () => {
    clearOnlineRoomRecovery();
    disconnectRemoteSession();
    setRoom(null);
    setJoinedRoomCode(null);
    setSelectedDeck(null);
    setHasManualSelectedDeck(false);

    setError(null);
    onBack();
  };

  const handleSelectDeck = (deck: DeckDisplayItem) => {
    setHasManualSelectedDeck(true);
    setSelectedDeck(deck);
  };

  const handleLockDeck = async () => {
    if (!room || !selectedDeck?.cloudDeck) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const nextRoom = await lockOnlineRoomDeck(room.roomCode, selectedDeck.cloudDeck.id);
      writeLastUsedDeckId(DECK_SELECTION_PREFERENCE_KEYS.onlineRoom, selectedDeck.cloudDeck.id);
      setLastUsedDeckId(selectedDeck.cloudDeck.id);
      setRoom(nextRoom);
    } catch (lockError) {
      setError(lockError instanceof Error ? lockError.message : '锁定卡组失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReadyStart = async () => {
    if (!room) {
      return;
    }

    const entersOpening = opponentMember?.startReady === true;
    if (entersOpening) {
      setIsOpeningTransitionPending(true);
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const nextRoom = await readyOnlineRoomStart(room.roomCode);
      setRoom(nextRoom);
    } catch (readyError) {
      setError(readyError instanceof Error ? readyError.message : '准备开始失败');
    } finally {
      setIsOpeningTransitionPending(false);
      setIsSubmitting(false);
    }
  };

  const handleSubmitOpeningRps = async (gesture: OpeningRpsGesture) => {
    if (!room) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const nextRoom = await submitOnlineOpeningRps(room.roomCode, gesture);
      setRoom(nextRoom);
    } catch (rpsError) {
      setError(rpsError instanceof Error ? rpsError.message : '提交猜拳失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReplayOpeningRps = async () => {
    if (!room) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const nextRoom = await replayOnlineOpeningRps(room.roomCode);
      setRoom(nextRoom);
    } catch (rpsError) {
      setError(rpsError instanceof Error ? rpsError.message : '重新猜拳失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChooseOpeningTurnOrder = async (choice: OpeningTurnOrderChoice) => {
    if (!room) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const nextRoom = await chooseOnlineOpeningTurnOrder(room.roomCode, choice);
      setRoom(nextRoom);
    } catch (choiceError) {
      setError(choiceError instanceof Error ? choiceError.message : '选择先后手失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestLeaveRoom = () => {
    if (!room && !joinedRoomCode) {
      return;
    }

    setIsLeaveConfirmOpen(true);
  };

  const handleConfirmSurrender = () => {
    const result = surrender();
    if (result.success || result.pending) {
      setIsSurrenderConfirmOpen(false);
      setShouldLeaveAfterSurrender(true);
    }
  };

  const handleConfirmThemeEnd = async () => {
    if (!room?.themeTableVersionId) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await endOnlineThemeRoom(room.roomCode);
      setIsThemeEndConfirmOpen(false);
      clearOnlineRoomRecovery();
      disconnectRemoteSession();
      setRoom(null);
      setJoinedRoomCode(null);
      setSelectedDeck(null);
      setHasManualSelectedDeck(false);

      await refreshThemeTable().catch(() => undefined);
      onBackToThemeTable();
    } catch (endError) {
      if (endError instanceof ApiClientError && endError.code === 'ONLINE_ROOM_NOT_FOUND') {
        setIsThemeEndConfirmOpen(false);
        clearOnlineRoomRecovery();
        disconnectRemoteSession();
        setRoom(null);
        setJoinedRoomCode(null);
        setSelectedDeck(null);
        setHasManualSelectedDeck(false);

        await refreshThemeTable().catch(() => undefined);
        onBackToThemeTable();
        return;
      }
      setError(endError instanceof Error ? endError.message : '结束主题牌桌房间失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyRoomCode = async () => {
    if (!room) {
      return;
    }

    try {
      await navigator.clipboard.writeText(room.roomCode);
      setRoomCodeCopied(true);
      if (roomCodeCopyTimerRef.current !== null) {
        window.clearTimeout(roomCodeCopyTimerRef.current);
      }
      roomCodeCopyTimerRef.current = window.setTimeout(() => {
        setRoomCodeCopied(false);
        roomCodeCopyTimerRef.current = null;
      }, 1800);
    } catch {
      setError('复制房间号失败，请手动复制');
    }
  };

  const handleRetryMatchBootstrap = () => {
    disconnectRemoteSession();
    setMatchBootstrapError(null);
    setMatchBootstrapRetryToken((token) => token + 1);
  };

  const handleLeaveRoom = useCallback(async () => {
    if (!room && !joinedRoomCode) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const leftPublicTableRoom = room?.originKind === 'PUBLIC_TABLE';
      const leftRankedRoom = room?.originKind === 'RANKED';
      const leftThemeRoom = Boolean(room?.themeTableVersionId);
      if (room?.casualTable) {
        await useCasualTableStore.getState().refresh();
        const target = useCasualTableStore.getState().status?.table;
        if (
          !target ||
          target.tableId !== room.casualTable.tableId ||
          target.roundId !== room.casualTable.roundId
        )
          throw new Error('房间轮次已变化，请返回大厅查看');
        await useCasualTableStore.getState().mutate('leave', { target });
      } else await leaveOnlineRoom(room?.roomCode ?? joinedRoomCode!);
      if (leftPublicTableRoom) {
        try {
          await Promise.allSettled([
            useCasualTableStore.getState().refresh(),
            useThemeTableStore.getState().refresh(),
          ]);
        } catch {
          // The room has already been left; the next public-table visit will refresh again.
        }
      }
      if (leftRankedRoom) {
        try {
          await useRankedStore.getState().refresh();
        } catch {
          // The next ranked visit will refresh the persisted queue state.
        }
      }
      setIsLeaveConfirmOpen(false);
      clearOnlineRoomRecovery();
      disconnectRemoteSession();
      setRoom(null);
      setJoinedRoomCode(null);
      setSelectedDeck(null);
      setHasManualSelectedDeck(false);

      if (leftThemeRoom) {
        onBackToThemeTable();
      } else if (leftRankedRoom) {
        openCasualDestination('ranked');
      } else {
        onBack();
      }
    } catch (leaveError) {
      setError(leaveError instanceof Error ? leaveError.message : '离开房间失败');
    } finally {
      setIsSubmitting(false);
    }
  }, [disconnectRemoteSession, joinedRoomCode, onBack, onBackToThemeTable, room]);

  const handleRequestBackToLobby = () => {
    if (room?.status === 'IN_GAME' && room.originKind === 'RANKED' && !isMatchCompleted) {
      setIsRankedReturnConfirmOpen(true);
      return;
    }
    if (room?.originKind === 'RANKED') openCasualDestination('ranked');
    else if (room?.themeTableVersionId) onBackToThemeTable();
    else onBack();
  };

  useEffect(() => {
    if (!shouldLeaveAfterSurrender || !isMatchCompleted) {
      return;
    }
    const endInfo = matchView?.endInfo;
    const ownSurrenderCompleted =
      endInfo?.reason === GameEndReason.OPPONENT_SURRENDER &&
      endInfo.loserSeat === matchView?.viewerSeat &&
      !endInfo.rankedForfeitCause;
    const timer = window.setTimeout(() => {
      setShouldLeaveAfterSurrender(false);
      if (ownSurrenderCompleted) void handleLeaveRoom();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    handleLeaveRoom,
    isMatchCompleted,
    matchView?.endInfo,
    matchView?.viewerSeat,
    shouldLeaveAfterSurrender,
  ]);

  const handleRequestRestart = async () => {
    if (!room) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setRestartError(null);
    try {
      const nextRoom = await requestOnlineRoomRestart(room.roomCode);
      setRoom(nextRoom);
    } catch (restartError) {
      const message = restartError instanceof Error ? restartError.message : '请求重开失败';
      setError(message);
      setRestartError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAcceptRestart = async () => {
    if (!room?.restartRequest) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const nextRoom = await acceptOnlineRoomRestart(room.roomCode, room.restartRequest.requestId);
      setRoom(nextRoom);
    } catch (restartError) {
      setError(restartError instanceof Error ? restartError.message : '同意重开失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRejectRestart = async () => {
    if (!room?.restartRequest) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const nextRoom = await rejectOnlineRoomRestart(room.roomCode, room.restartRequest.requestId);
      setRoom(nextRoom);
    } catch (restartError) {
      setError(restartError instanceof Error ? restartError.message : '拒绝重开失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelRestart = async () => {
    if (!room?.restartRequest) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const nextRoom = await cancelOnlineRoomRestart(room.roomCode, room.restartRequest.requestId);
      setRoom(nextRoom);
    } catch (restartError) {
      setError(restartError instanceof Error ? restartError.message : '取消重开失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleSpectatorRoomEntry = async () => {
    if (!room?.matchId || !mySpectatorRoomEntry) {
      return;
    }

    setIsUpdatingSpectatorEntry(true);
    setError(null);
    try {
      if (room.casualTable) {
        await useCasualTableStore.getState().refresh();
        const target = useCasualTableStore.getState().status?.table;
        if (!target || target.roundId !== room.casualTable.roundId)
          throw new Error('本轮房间已更新，请返回大厅');
        await useCasualTableStore
          .getState()
          .mutate('spectator-preference', { target, enabled: !mySpectatorRoomEntry.enabled });
      }
      const nextRoom = room.casualTable
        ? await fetchOnlineRoom(room.roomCode)
        : await updateOnlineRoomSpectatorEntry(room.roomCode, !mySpectatorRoomEntry.enabled);
      setRoom(nextRoom);
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : '更新房间号观战设置失败');
    } finally {
      setIsUpdatingSpectatorEntry(false);
    }
  };

  const lobbyPrimaryAction: LobbyPrimaryAction | null = room
    ? selectedDeckCanReplaceLockedDeck
      ? {
          kind: 'REPLACE',
          label: `改用「${selectedDeck?.name ?? '所选卡组'}」`,
          disabled: !canLockDeck || isSubmitting,
          onClick: handleLockDeck,
        }
      : !myMember?.ready
        ? {
            kind: 'LOCK',
            label: selectedDeck ? `锁定「${selectedDeck.name}」` : '请先选择卡组',
            disabled: !myMember || !canLockDeck || isSubmitting,
            onClick: handleLockDeck,
          }
        : bothReady && !myMember.startReady
          ? {
              kind: 'START',
              label: '准备开始',
              disabled: isSubmitting,
              onClick: handleReadyStart,
            }
          : null
    : null;

  const activeBattleContext =
    room?.status === 'IN_GAME' &&
    room.matchId &&
    remoteSession?.matchId === room.matchId &&
    matchView
      ? { room, matchId: room.matchId, matchView }
      : null;
  const isImmersiveRoomStage =
    activeBattleContext !== null || room?.status === 'OPENING' || isOpeningTransitionPending;

  useLayoutEffect(() => {
    onImmersiveModeChange?.(isImmersiveRoomStage);
    return () => onImmersiveModeChange?.(false);
  }, [isImmersiveRoomStage, onImmersiveModeChange]);

  if (room?.status === 'ENDED') {
    return (
      <div className="app-shell flex min-h-screen items-center justify-center p-4">
        <div className="product-workbench w-full max-w-md px-6 py-7 text-center text-[var(--text-primary)]">
          <DoorOpen className="mx-auto text-[var(--semantic-warning)]" size={28} />
          <h1 className="mt-4 text-xl font-semibold">本次配对未开始</h1>
          <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
            {roomEndMessage ?? '该房间已经结束。'}
          </p>
          <button
            type="button"
            onClick={handleClearSavedRoomAndBack}
            className="button-primary mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2"
          >
            <ArrowLeft size={16} />
            返回大厅
          </button>
        </div>
      </div>
    );
  }

  if (activeBattleContext) {
    const roomHeaderActions = (
      <div data-battle-room-actions className="flex items-center gap-2">
        <button
          ref={roomTriggerRef}
          type="button"
          onClick={() => setIsRoomPanelOpen((open) => !open)}
          aria-expanded={isRoomPanelOpen}
          className="battle-toolbar-control button-ghost inline-flex min-h-11 items-center justify-center gap-2 px-3 text-sm"
          title="打开房间操作"
        >
          <Users size={16} />
          <span className="hidden text-sm font-semibold sm:inline">
            房间 {activeBattleContext.room.roomCode}
            {activeBattleContext.room.casualTable?.ruleMode === 'UNLIMITED' && (
              <span data-room-format className="ml-1">
                ·{' '}
                {activeBattleContext.room.casualTable.format === 'HEXTECH'
                  ? `${activeBattleContext.room.casualTable.hextechPool === 'DARK' ? '黑暗' : '普通'}海克斯`
                  : '娱乐'}{' '}
                · PT 不限
              </span>
            )}
          </span>
          <span className="text-sm font-semibold sm:hidden">
            {activeBattleContext.room.roomCode}
          </span>
          <span className="h-4 w-px bg-[var(--border-default)]" />
          <span className="inline-flex items-center gap-1.5" title="公开观战人数，不包含管理员观战">
            <Eye size={15} />
            <span data-room-spectators className="text-sm">
              {spectatorPresence.total}
            </span>
          </span>
          <ChevronDown
            size={15}
            className={`transition-transform ${isRoomPanelOpen ? 'rotate-180' : ''}`}
          />
        </button>
        <div className="hidden md:block">
          <PublicBattleLogButton />
        </div>
        <MatchChat
          key={activeBattleContext.matchId}
          emoteCatalog={emoteCatalog}
          onEmoteCatalogStale={onEmoteCatalogStale}
          access={{
            kind: 'PARTICIPANT',
            matchId: activeBattleContext.matchId,
            viewerSeat: activeBattleContext.matchView.viewerSeat,
          }}
        />
      </div>
    );
    const roomHeaderOverlay = (
      <>
        {isRoomPanelOpen && (
          <div ref={roomPanelRef}>
            <RoomActionPanel
              ruleMode={activeBattleContext.room.casualTable?.ruleMode}
              roomCode={activeBattleContext.room.roomCode}
              presence={spectatorPresence}
              spectatorRoomEntry={mySpectatorRoomEntry}
              isUpdatingSpectatorEntry={isUpdatingSpectatorEntry}
              isSubmitting={isSubmitting}
              canSurrender={canSurrender}
              canRequestRestart={canRequestRestart}
              restartError={restartError}
              restartRequest={restartRequest}
              isRestartRequester={isRestartRequester}
              isRankedRoom={activeBattleContext.room.originKind === 'RANKED'}
              isThemeRoom={Boolean(activeBattleContext.room.themeTableVersionId)}
              isReplayableRoom={
                activeBattleContext.room.originKind !== 'RANKED' &&
                !activeBattleContext.room.casualTable
              }
              onToggleSpectatorRoomEntry={handleToggleSpectatorRoomEntry}
              onOpenRankedNotice={() => setIsRankedNoticeOpen(true)}
              onRequestRestart={handleRequestRestart}
              onCancelRestart={handleCancelRestart}
              onSurrender={() => setIsSurrenderConfirmOpen(true)}
              onBackHome={
                isMatchCompleted && !postMatchActionState?.preserveRoomOnLobbyReturn
                  ? handleLeaveRoom
                  : handleRequestBackToLobby
              }
            />
          </div>
        )}
        {!isMatchCompleted && opponentMember?.presence === 'LEFT' && (
          <div
            className="w-[min(420px,calc(100vw-2rem))] rounded-lg border border-[color:color-mix(in_srgb,var(--semantic-warning)_38%,transparent)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_94%,transparent)] px-3 py-2.5 text-sm font-medium text-[var(--text-primary)] shadow-[var(--shadow-md)] backdrop-blur-xl"
            role="status"
          >
            <div>对方暂时不在房间</div>
            <div className="mt-0.5 text-xs font-normal text-[var(--text-secondary)]">
              等待对方返回。
            </div>
          </div>
        )}
        {!isMatchCompleted &&
          showOpponentReturnedNotice &&
          opponentMember?.presence === 'ACTIVE' && (
            <div
              className="w-[min(420px,calc(100vw-2rem))] rounded-lg border border-[color:color-mix(in_srgb,var(--semantic-success)_38%,transparent)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_94%,transparent)] px-3 py-2.5 text-sm font-medium text-[var(--text-primary)] shadow-[var(--shadow-md)] backdrop-blur-xl"
              role="status"
            >
              对方已回到房间。
            </div>
          )}
        {restartRequest && (
          <div className="w-[min(420px,calc(100vw-2rem))] rounded-lg border border-[color:color-mix(in_srgb,var(--accent-primary)_38%,transparent)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_94%,transparent)] px-3 py-3 text-sm text-[var(--text-primary)] shadow-[var(--shadow-md)] backdrop-blur-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[var(--accent-primary)]">重开请求</div>
                <div className="mt-1 font-semibold">
                  {isRestartRequester ? '已发送重开请求' : `${restartRequesterName} 请求重开`}
                </div>
                <div className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                  {isRestartRequester
                    ? '等待对手同意；同意后会回到准备页，可换卡组后重新开局。'
                    : '同意后会封存当前对局，并回到准备页重新锁组或直接准备。'}
                </div>
              </div>
              <RotateCcw size={18} className="mt-0.5 shrink-0 text-[var(--accent-primary)]" />
            </div>
            {isRestartRequester && (
              <button
                type="button"
                onClick={handleCancelRestart}
                disabled={isSubmitting}
                className="button-ghost mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 border border-[var(--border-default)] px-3 text-sm"
              >
                {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <X size={16} />}
                取消重开
              </button>
            )}
            {isRestartResponder && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleRejectRestart}
                  disabled={isSubmitting}
                  className="button-ghost inline-flex min-h-10 items-center justify-center gap-2 border border-[var(--border-default)] px-3 text-sm"
                >
                  拒绝
                </button>
                <button
                  type="button"
                  onClick={handleAcceptRestart}
                  disabled={isSubmitting}
                  className="button-primary inline-flex min-h-10 items-center justify-center gap-2 px-3 text-sm"
                >
                  同意重开
                </button>
              </div>
            )}
          </div>
        )}
      </>
    );
    return (
      <BattleViewportShell className={battleStage?.className}>
        <GameBoard
          battleStage={battleStage}
          onShowHelp={() => setBriefingAcknowledged(false)}
          judgmentPanelVisible={briefingAcknowledged || isMatchCompleted}
          desktopHeaderActions={roomHeaderActions}
          headerOverlay={roomHeaderOverlay}
          showDesktopPublicBattleLogButton={false}
          mobileFloatingHeaderActions={
            isMobileBattlefield ? (
              <button
                ref={roomTriggerRef}
                type="button"
                onClick={() => setIsRoomPanelOpen((open) => !open)}
                aria-label={`房间操作，房间 ${activeBattleContext.room.roomCode}，${spectatorPresence.total} 人观战`}
                aria-expanded={isRoomPanelOpen}
                className="button-ghost relative inline-flex h-9 w-9 items-center justify-center border border-[var(--border-default)] bg-[var(--bg-frosted)] p-0 shadow-[var(--shadow-md)] backdrop-blur-xl"
                title="打开房间操作"
              >
                <Users size={16} />
                {spectatorPresence.total > 0 ? (
                  <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 text-[9px] font-bold leading-none text-white">
                    {Math.min(spectatorPresence.total, 99)}
                  </span>
                ) : null}
              </button>
            ) : undefined
          }
          mobileHeaderActions={
            isMobileBattlefield ? (
              <>
                {/* 房间入口在阶段浮层上方渲染，保留其标题栏位置。 */}
                <span className="block h-9 w-9" aria-hidden="true" />
                <MatchChat
                  key={activeBattleContext.matchId}
                  compact
                  emoteCatalog={emoteCatalog}
                  onEmoteCatalogStale={onEmoteCatalogStale}
                  access={{
                    kind: 'PARTICIPANT',
                    matchId: activeBattleContext.matchId,
                    viewerSeat: activeBattleContext.matchView.viewerSeat,
                  }}
                />
              </>
            ) : undefined
          }
        />
        {activeBattleContext.matchView.endInfo && (
          <OnlineMatchEndPanel
            endInfo={activeBattleContext.matchView.endInfo}
            viewerSeat={activeBattleContext.matchView.viewerSeat}
            error={error}
            isSubmitting={isSubmitting}
            actionState={postMatchActionState!}
            onRequestRestart={handleRequestRestart}
            onCancelRestart={handleCancelRestart}
            onAcceptRestart={handleAcceptRestart}
            onRejectRestart={handleRejectRestart}
            onBackLobby={handleRequestBackToLobby}
            onLeaveRoom={handleRequestLeaveRoom}
            onReleaseAndBack={handleLeaveRoom}
          />
        )}
        <PreMatchBriefingModal
          isOpen={!briefingAcknowledged && !isMatchCompleted}
          mode="online"
          onClose={() => setBriefingAcknowledged(true)}
        />
        <RankedSeasonNoticeDialog
          isOpen={isRankedNoticeOpen}
          seasonName={rankedSeasonName}
          announcement={rankedSeasonAnnouncement}
          leaderboardMatchCount={rankedLeaderboardMatchCount}
          battleTimeouts={effectiveBattleTimeouts}
          onClose={() => setIsRankedNoticeOpen(false)}
        />
        <ConfirmDialog
          isOpen={isRankedReturnConfirmOpen}
          title="返回大厅？"
          message={rankedReturnToLobbyConfirmMessage}
          confirmLabel="返回大厅"
          onCancel={() => setIsRankedReturnConfirmOpen(false)}
          onConfirm={() => {
            setIsRankedReturnConfirmOpen(false);
            openCasualDestination('ranked');
          }}
        />
        <ConfirmDialog
          isOpen={isSurrenderConfirmOpen}
          title="确认认输并退出房间？"
          message="本局将立即结束，无法恢复。"
          confirmLabel="认输并退出房间"
          onCancel={() => setIsSurrenderConfirmOpen(false)}
          onConfirm={handleConfirmSurrender}
        />
        {leaveConfirmCopy && (
          <ConfirmDialog
            isOpen={isLeaveConfirmOpen}
            title={leaveConfirmCopy.title}
            message={leaveConfirmCopy.message}
            confirmLabel={leaveConfirmCopy.confirmLabel}
            isConfirming={isSubmitting}
            onCancel={() => setIsLeaveConfirmOpen(false)}
            onConfirm={() => {
              void handleLeaveRoom();
            }}
          />
        )}
      </BattleViewportShell>
    );
  }

  if (room && (room.status === 'OPENING' || isOpeningTransitionPending)) {
    return (
      <>
        <OnlineOpeningStage
          key={`${room.roomCode}:${room.themeDeckAssignment?.presentationId ?? 'opening'}`}
          room={room}
          themeEvent={themeEvent}
          error={error}
          isSubmitting={isSubmitting}
          canEndThemeRoom={canEndThemeRoom}
          onSubmitRps={handleSubmitOpeningRps}
          onReplayRps={handleReplayOpeningRps}
          onChooseTurnOrder={handleChooseOpeningTurnOrder}
          onEndThemeRoom={() => setIsThemeEndConfirmOpen(true)}
        />
        <ConfirmDialog
          isOpen={isThemeEndConfirmOpen}
          title="结束主题牌桌房间？"
          message="本次配对将立即取消，双方不分胜负、不计入统计，也无法再回到这个房间。"
          confirmLabel="结束房间"
          isConfirming={isSubmitting}
          onCancel={() => setIsThemeEndConfirmOpen(false)}
          onConfirm={() => void handleConfirmThemeEnd()}
        />
      </>
    );
  }

  if (room?.status === 'IN_GAME') {
    return (
      <>
        <div className="app-shell flex min-h-screen items-center justify-center">
          <div className="product-workbench mx-4 w-full max-w-md px-6 py-5 text-[var(--text-primary)]">
            <div className="flex items-center gap-3">
              {isBootstrappingMatch ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <RefreshCw size={18} className="text-[var(--semantic-error)]" />
              )}
              <div className="font-semibold">
                {isBootstrappingMatch ? '正在同步联机对局...' : '联机对局同步失败'}
              </div>
            </div>
            {matchBootstrapError && (
              <div className="mt-3 rounded-xl border border-[color:color-mix(in_srgb,var(--semantic-error)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--semantic-error)_12%,transparent)] px-4 py-3 text-sm text-[var(--semantic-error)]">
                {matchBootstrapError}
              </div>
            )}
            {room.originKind === 'RANKED' ? (
              <button
                type="button"
                onClick={() => setIsRankedNoticeOpen(true)}
                className="button-ghost mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 border border-[var(--border-default)] px-3"
              >
                <BookOpen size={16} />
                查看赛季公告
              </button>
            ) : null}
            {!isBootstrappingMatch && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleRequestBackToLobby}
                  className="button-ghost inline-flex min-h-10 items-center justify-center gap-2 border border-[var(--border-default)] px-3"
                >
                  <ArrowLeft size={16} />
                  返回大厅
                </button>
                <button
                  type="button"
                  onClick={handleRetryMatchBootstrap}
                  className="button-primary inline-flex min-h-10 items-center justify-center gap-2 px-3"
                >
                  <RefreshCw size={16} />
                  重新同步
                </button>
              </div>
            )}
          </div>
        </div>
        <RankedSeasonNoticeDialog
          isOpen={isRankedNoticeOpen}
          seasonName={rankedSeasonName}
          announcement={rankedSeasonAnnouncement}
          leaderboardMatchCount={rankedLeaderboardMatchCount}
          battleTimeouts={effectiveBattleTimeouts}
          onClose={() => setIsRankedNoticeOpen(false)}
        />
        <ConfirmDialog
          isOpen={isRankedReturnConfirmOpen}
          title="返回大厅？"
          message={rankedReturnToLobbyConfirmMessage}
          confirmLabel="返回大厅"
          onCancel={() => setIsRankedReturnConfirmOpen(false)}
          onConfirm={() => {
            setIsRankedReturnConfirmOpen(false);
            openCasualDestination('ranked');
          }}
        />
      </>
    );
  }

  return (
    <div className="app-shell flex min-h-screen flex-col">
      <PageHeader
        title="正式联机"
        icon={<Swords size={20} />}
        onBack={onBack}
        backLabel="返回大厅"
      />

      <main
        className={`relative z-10 flex flex-1 justify-center px-4 pt-5 sm:px-6 sm:pt-6 ${
          room && lobbyPrimaryAction
            ? 'pb-[calc(env(safe-area-inset-bottom)+6rem)] lg:pb-6'
            : 'pb-6'
        }`}
      >
        <div className={`flex w-full flex-col gap-4 ${room ? 'max-w-6xl' : 'max-w-4xl'}`}>
          {!room &&
            (joinedRoomCode ? (
              <section className="product-workbench flex items-center gap-3 px-5 py-4">
                {!error && (
                  <Loader2
                    size={18}
                    className="shrink-0 animate-spin text-[var(--accent-primary)]"
                  />
                )}
                <div className="min-w-0">
                  <h2 className="font-semibold text-[var(--text-primary)]">
                    {error ? '无法返回房间' : '正在返回房间'}
                  </h2>
                  <p className="mt-0.5 truncate text-sm text-[var(--text-secondary)]">
                    {joinedRoomCode}
                  </p>
                </div>
              </section>
            ) : (
              <section className="product-workbench p-5">
                <p>从对战大厅查看当前房间或创建约战。</p>
                <button className="button-primary mt-4 min-h-11 px-4" onClick={onBack}>
                  进入对战大厅
                </button>
              </section>
            ))}

          {!room && error && (
            <RoomErrorNotice
              message={error}
              canClearSavedRoom={canClearSavedRoom}
              onClearSavedRoom={handleClearSavedRoomAndBack}
              standalone
            />
          )}

          {room ? (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
              <div
                className={`order-2 overflow-hidden lg:order-1 ${
                  validDecks.length > 6 || isLoadingCloud
                    ? 'h-[54dvh] min-h-[360px] lg:h-[calc(100dvh-10rem)] lg:min-h-[460px]'
                    : ''
                }`}
              >
                <DeckSelector
                  cloudDecks={cloudDecks}
                  selectedId={selectedDeck?.id}
                  onSelect={handleSelectDeck}
                  isLoading={isLoadingCloud}
                  isRefreshing={isRefreshingCloud}
                  error={cloudError}
                  onRefresh={refreshCloudDecks}
                  title="选择卡组"
                  emptyText="还没有可用卡组。"
                  density="compact"
                  lastUsedDeckId={lastUsedDeckId}
                />
              </div>

              <OnlineRoomLobbyPanel
                room={room}
                myMember={myMember}
                opponentMember={opponentMember}
                selectedDeckName={selectedDeck?.name}
                actionState={actionState}
                primaryAction={lobbyPrimaryAction}
                error={error}
                isSubmitting={isSubmitting}
                roomCodeCopied={roomCodeCopied}
                onCopyRoomCode={handleCopyRoomCode}
                onLeaveRoom={handleRequestLeaveRoom}
              />
            </div>
          ) : (
            <div
              className={`overflow-hidden ${
                validDecks.length > 6 || isLoadingCloud
                  ? 'h-[54dvh] min-h-[360px] lg:h-[calc(100dvh-16rem)] lg:min-h-[460px]'
                  : ''
              }`}
            >
              <DeckSelector
                cloudDecks={cloudDecks}
                selectedId={selectedDeck?.id}
                onSelect={handleSelectDeck}
                isLoading={isLoadingCloud}
                isRefreshing={isRefreshingCloud}
                error={cloudError}
                onRefresh={refreshCloudDecks}
                title="选择卡组"
                emptyText="还没有可用卡组。"
                density="compact"
                lastUsedDeckId={lastUsedDeckId}
              />
            </div>
          )}
        </div>
      </main>

      {room && lobbyPrimaryAction && (
        <div className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-40 rounded-2xl border border-[var(--border-default)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_94%,transparent)] p-3 shadow-[var(--shadow-lg)] backdrop-blur-xl lg:hidden">
          <LobbyPrimaryActionButton
            action={lobbyPrimaryAction}
            isSubmitting={isSubmitting}
            className="w-full"
          />
        </div>
      )}

      {leaveConfirmCopy && (
        <ConfirmDialog
          isOpen={isLeaveConfirmOpen}
          title={leaveConfirmCopy.title}
          message={leaveConfirmCopy.message}
          confirmLabel={leaveConfirmCopy.confirmLabel}
          isConfirming={isSubmitting}
          onCancel={() => setIsLeaveConfirmOpen(false)}
          onConfirm={() => {
            void handleLeaveRoom();
          }}
        />
      )}
    </div>
  );
}

function OnlineRoomLobbyPanel({
  room,
  myMember,
  opponentMember,
  selectedDeckName,
  actionState,
  primaryAction,
  error,
  isSubmitting,
  roomCodeCopied,
  onCopyRoomCode,
  onLeaveRoom,
}: {
  room: OnlineRoomView;
  myMember: OnlineRoomView['members'][number] | null;
  opponentMember: OnlineRoomView['members'][number] | null;
  selectedDeckName?: string;
  actionState: { title: string; detail?: string };
  primaryAction: LobbyPrimaryAction | null;
  error: string | null;
  isSubmitting: boolean;
  roomCodeCopied: boolean;
  onCopyRoomCode: () => void;
  onLeaveRoom: () => void;
}) {
  return (
    <aside className="product-workbench order-1 overflow-hidden lg:order-2">
      <header className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
        <div className="min-w-0">
          <div className="text-xs text-[var(--text-muted)]">房间</div>
          <h2 className="mt-0.5 truncate font-mono text-xl font-bold tracking-[0.08em] text-[var(--text-primary)]">
            {room.roomCode}
          </h2>
        </div>
        <button
          type="button"
          onClick={onCopyRoomCode}
          className="button-ghost inline-flex min-h-10 shrink-0 items-center justify-center gap-2 border border-[var(--border-default)] px-3 text-sm"
          aria-label="复制房间号"
        >
          {roomCodeCopied ? <Check size={15} /> : <Copy size={15} />}
          {roomCodeCopied ? '已复制' : '复制'}
        </button>
      </header>

      <div className="p-5">
        {error && <RoomErrorNotice message={error} />}

        <div className={error ? 'mt-4' : ''}>
          <LobbySeatRow
            label="你"
            member={myMember}
            selectedDeckName={selectedDeckName}
            isCurrentUser
          />

          <div className="flex items-center gap-3 py-2.5" aria-hidden="true">
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span className="text-[10px] font-bold tracking-[0.08em] text-[var(--accent-primary)]">
              VS
            </span>
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          <LobbySeatRow label="对手" member={opponentMember} />
        </div>

        <div className="mt-5" aria-live="polite">
          <div className="text-sm font-bold text-[var(--text-primary)]">{actionState.title}</div>
          {actionState.detail && (
            <div className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">
              {actionState.detail}
            </div>
          )}
        </div>
      </div>

      <footer className="border-t border-[var(--border-subtle)] px-5 py-4">
        {primaryAction && (
          <LobbyPrimaryActionButton
            action={primaryAction}
            isSubmitting={isSubmitting}
            className="hidden w-full lg:inline-flex"
          />
        )}
        <button
          type="button"
          onClick={onLeaveRoom}
          disabled={isSubmitting}
          className={`button-ghost inline-flex min-h-10 w-full items-center justify-center gap-2 text-sm text-[var(--text-secondary)] ${
            primaryAction ? 'mt-2' : ''
          }`}
        >
          <DoorOpen size={15} />
          退出房间
        </button>
      </footer>
    </aside>
  );
}

function LobbySeatRow({
  label,
  member,
  selectedDeckName,
  isCurrentUser = false,
}: {
  label: string;
  member: OnlineRoomView['members'][number] | null;
  selectedDeckName?: string;
  isCurrentUser?: boolean;
}) {
  const memberName = member?.displayName ?? (isCurrentUser ? '正在同步' : '等待玩家加入');
  const deckName = member?.ready
    ? (member.lockedDeckName ?? '未命名卡组')
    : isCurrentUser
      ? (selectedDeckName ?? '未选择卡组')
      : member
        ? '尚未锁定卡组'
        : '房间空位';
  const status = getLobbyMemberStatus(member);

  return (
    <div className="flex min-h-[72px] items-center gap-3">
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${
          isCurrentUser
            ? 'border-[color:color-mix(in_srgb,var(--accent-primary)_34%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--accent-primary)_10%,var(--bg-overlay))] text-[var(--accent-primary)]'
            : 'border-[var(--border-default)] bg-[var(--bg-overlay)] text-[var(--text-secondary)]'
        }`}
      >
        {isCurrentUser ? '我' : '对'}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-xs text-[var(--text-muted)]">{label}</span>
          {member?.role === 'HOST' && (
            <Crown
              size={12}
              className="shrink-0 text-[var(--semantic-warning)]"
              aria-label="房主"
            />
          )}
        </div>
        <div className="mt-0.5 truncate font-bold text-[var(--text-primary)]">{memberName}</div>
        <div className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{deckName}</div>
      </div>

      <span
        className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${status.className}`}
      >
        {status.label}
      </span>
    </div>
  );
}

function LobbyPrimaryActionButton({
  action,
  isSubmitting,
  className = '',
}: {
  action: LobbyPrimaryAction;
  isSubmitting: boolean;
  className?: string;
}) {
  const icon = isSubmitting ? (
    <Loader2 size={16} className="animate-spin" />
  ) : action.kind === 'START' ? (
    <Swords size={16} />
  ) : action.kind === 'REPLACE' ? (
    <RefreshCw size={16} />
  ) : (
    <Check size={16} />
  );

  return (
    <button
      type="button"
      onClick={action.onClick}
      disabled={action.disabled}
      className={`button-primary inline-flex min-h-11 items-center justify-center gap-2 px-4 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {icon}
      <span className="truncate">{action.label}</span>
    </button>
  );
}

function RoomErrorNotice({
  message,
  canClearSavedRoom = false,
  onClearSavedRoom,
  standalone = false,
}: {
  message: string;
  canClearSavedRoom?: boolean;
  onClearSavedRoom?: () => void;
  standalone?: boolean;
}) {
  return (
    <div
      className={`border border-[color:color-mix(in_srgb,var(--semantic-error)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--semantic-error)_10%,transparent)] px-4 py-3 text-sm text-[var(--semantic-error)] ${
        standalone ? 'product-workbench' : 'rounded-xl'
      }`}
      role="alert"
    >
      <div>{message}</div>
      {canClearSavedRoom && onClearSavedRoom && (
        <button
          type="button"
          onClick={onClearSavedRoom}
          className="mt-3 inline-flex min-h-10 items-center justify-center rounded-lg border border-[color:color-mix(in_srgb,var(--semantic-error)_35%,transparent)] px-3 py-2 font-semibold transition hover:bg-[color:color-mix(in_srgb,var(--semantic-error)_10%,transparent)]"
        >
          清除保存房间并返回大厅
        </button>
      )}
    </div>
  );
}

function getLobbyMemberStatus(member: OnlineRoomView['members'][number] | null): {
  label: string;
  className: string;
} {
  if (!member) {
    return {
      label: '等待中',
      className: 'border-[var(--border-default)] text-[var(--text-muted)]',
    };
  }
  if (member.presence === 'LEFT') {
    return {
      label: '已离开',
      className:
        'border-[color:color-mix(in_srgb,var(--semantic-warning)_34%,transparent)] text-[var(--semantic-warning)]',
    };
  }
  if (member.startReady) {
    return {
      label: '已准备',
      className:
        'border-[color:color-mix(in_srgb,var(--semantic-success)_34%,transparent)] text-[var(--semantic-success)]',
    };
  }
  if (member.ready) {
    return {
      label: '已锁定',
      className:
        'border-[color:color-mix(in_srgb,var(--semantic-success)_34%,transparent)] text-[var(--semantic-success)]',
    };
  }
  return {
    label: '待锁定',
    className: 'border-[var(--border-default)] text-[var(--text-muted)]',
  };
}

function OnlineOpeningStage({
  room,
  themeEvent,
  error,
  isSubmitting,
  canEndThemeRoom,
  onSubmitRps,
  onReplayRps,
  onChooseTurnOrder,
  onEndThemeRoom,
}: {
  room: OnlineRoomView;
  themeEvent: ThemeTableEventView | null;
  error: string | null;
  isSubmitting: boolean;
  canEndThemeRoom: boolean;
  onSubmitRps: (gesture: OpeningRpsGesture) => void;
  onReplayRps: () => void;
  onChooseTurnOrder: (choice: OpeningTurnOrderChoice) => void;
  onEndThemeRoom: () => void;
}) {
  const opening = room.openingRps;
  const myMember = room.members.find((member) => member.userId === room.currentUserId) ?? null;
  const opponentMember =
    room.members.find((member) => member.userId !== room.currentUserId) ?? null;
  const myChoice = opening?.choices.find((choice) => choice.userId === room.currentUserId) ?? null;
  const opponentChoice =
    opening?.choices.find((choice) => choice.userId !== room.currentUserId) ?? null;
  const winnerName = opening?.winnerUserId
    ? (room.members.find((member) => member.userId === opening.winnerUserId)?.displayName ?? '胜者')
    : null;
  const chooserIsMe = opening?.chooserUserId === room.currentUserId;
  const isDraw = Boolean(opening?.revealed && !opening.winnerUserId);
  const reduceMotion = useReducedMotion();
  const themeAssignment = room.themeDeckAssignment ?? null;
  const themePresentationId = themeAssignment?.presentationId ?? null;
  const themePresentationStorageKey = themeAssignment
    ? `loveca.theme-assignment-intro:${themeAssignment.presentationId}:${room.currentUserId}`
    : null;
  const [completedThemePresentationId, setCompletedThemePresentationId] = useState<string | null>(
    () => {
      if (!themeAssignment || !themePresentationStorageKey) return null;
      try {
        return window.sessionStorage.getItem(themePresentationStorageKey) === 'seen'
          ? themeAssignment.presentationId
          : null;
      } catch {
        return null;
      }
    }
  );
  const isAwaitingOpponentArrival = !opening && room.openingArrivalExpiresAt !== null;
  const shouldRevealAssignedThemeDeck = Boolean(
    themeEvent && themeEvent.id === room.themeTableVersionId && themeEvent.deckChoiceCount === 1
  );
  const showThemeAssignmentIntro = Boolean(
    themeAssignment &&
    shouldRevealAssignedThemeDeck &&
    completedThemePresentationId !== themeAssignment.presentationId
  );
  const themePoolPreviewCardCodes = useMemo(
    () =>
      themeEvent && themeEvent.id === room.themeTableVersionId
        ? themeEvent.prebuiltDecks
            .map((deck) => deck.mainDeck[0]?.cardCode)
            .filter((cardCode): cardCode is string => Boolean(cardCode))
        : [],
    [room.themeTableVersionId, themeEvent]
  );
  const assignedThemeDeck = useMemo(
    () =>
      themeAssignment
        ? {
            displayName: themeAssignment.deckName,
            mainDeck: themeAssignment.mainDeck,
            energyDeck: themeAssignment.energyDeck,
          }
        : null,
    [themeAssignment]
  );
  const completeThemeAssignmentIntro = useCallback(() => {
    if (!themePresentationId) return;
    if (themePresentationStorageKey) {
      try {
        window.sessionStorage.setItem(themePresentationStorageKey, 'seen');
      } catch {
        // Session storage is only a presentation optimization; the opening flow remains usable.
      }
    }
    setCompletedThemePresentationId(themePresentationId);
  }, [themePresentationId, themePresentationStorageKey]);
  const statusText = isAwaitingOpponentArrival
    ? '等待对手进入'
    : getOpeningStatusText({
        opening,
        myChoice,
        opponentChoice,
        winnerName,
        chooserIsMe,
      });

  return (
    <div className="online-opening-stage-scroll">
      <div className="relative z-10 flex min-h-full flex-col px-3 py-3 sm:px-6 sm:py-5">
        <main className="online-opening-stage-main flex flex-1 justify-center lg:py-2">
          <section className="relative w-full max-w-6xl overflow-hidden rounded-2xl border border-[color:color-mix(in_srgb,var(--accent-primary)_28%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--bg-surface)_90%,transparent)] shadow-[var(--shadow-lg)]">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_10%,color-mix(in_srgb,var(--accent-primary)_14%,transparent),transparent_28%),radial-gradient(circle_at_82%_14%,color-mix(in_srgb,var(--semantic-info)_12%,transparent),transparent_30%),linear-gradient(180deg,color-mix(in_srgb,var(--accent-primary)_5%,transparent),transparent_42%)]" />
            <div className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,var(--accent-primary),var(--semantic-info),var(--accent-secondary),var(--semantic-success))]" />
            {showThemeAssignmentIntro && themeAssignment ? (
              <ThemeDeckAssignmentIntro
                key={themeAssignment.presentationId}
                assignment={themeAssignment}
                playerName={myMember?.displayName ?? '你'}
                opponentName={opponentMember?.displayName ?? '对手'}
                eventName={
                  themeEvent && themeEvent.id === room.themeTableVersionId ? themeEvent.name : null
                }
                assignedDeck={assignedThemeDeck}
                openingExpiresAt={room.openingExpiresAt ?? null}
                poolPreviewCardCodes={themePoolPreviewCardCodes}
                reduceMotion={Boolean(reduceMotion)}
                onComplete={completeThemeAssignmentIntro}
              />
            ) : (
              <div className="online-opening-stage-layout relative grid gap-3 p-3 sm:gap-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4">
                  <div>
                    <h1 className="text-xl font-semibold tracking-normal text-[var(--text-primary)] sm:text-3xl lg:text-4xl">
                      开局猜拳
                    </h1>
                    {room.casualTable && <CasualRuleBadge mode={room.casualTable.ruleMode} />}
                    {room.casualTable?.format === 'HEXTECH' && (
                      <p className="mt-2 text-sm text-[var(--text-secondary)]">
                        {room.casualTable.hextechPool === 'DARK' ? '黑暗' : '普通'}海克斯对战 · 第 1／3／5 回合各选一项强化
                      </p>
                    )}
                    <p className="mt-1 max-w-2xl text-xs font-semibold text-[var(--text-secondary)] sm:mt-2 sm:text-sm sm:leading-relaxed">
                      {statusText}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <OpeningDeadlineCountdown expiresAt={room.openingExpiresAt ?? null} />
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_84%,transparent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] sm:gap-2 sm:px-3 sm:py-2 sm:text-sm">
                      <CircleDot size={14} className="text-[var(--accent-primary)]" />第{' '}
                      {opening?.round ?? 1} 轮
                    </div>
                    {opening?.revealed && winnerName && (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-[color:color-mix(in_srgb,var(--semantic-success)_38%,transparent)] bg-[color:color-mix(in_srgb,var(--semantic-success)_12%,transparent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--semantic-success)] sm:gap-2 sm:px-3 sm:py-2 sm:text-sm">
                        <Crown size={14} />
                        {winnerName}
                      </div>
                    )}
                  </div>
                </div>

                <div className="online-opening-stage-player-grid grid grid-cols-[minmax(0,1fr)_42px_minmax(0,1fr)] items-stretch gap-2 sm:grid-cols-[minmax(0,1fr)_52px_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_104px_minmax(0,1fr)] lg:gap-4">
                  <OpeningPlayerPanel
                    title="你"
                    member={myMember}
                    choice={myChoice}
                    revealed={Boolean(opening?.revealed)}
                    winnerUserId={opening?.winnerUserId ?? null}
                    reduceMotion={reduceMotion}
                  />
                  <div className="flex min-h-0 flex-row items-center justify-center gap-1 lg:min-h-[260px] lg:flex-col lg:gap-3">
                    <div className="hidden h-px flex-1 bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--accent-primary)_32%,transparent),transparent)] lg:block lg:h-full lg:w-px lg:flex-none lg:bg-[linear-gradient(180deg,transparent,color-mix(in_srgb,var(--accent-primary)_32%,transparent),transparent)]" />
                    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[color:color-mix(in_srgb,var(--accent-primary)_46%,transparent)] bg-[color:color-mix(in_srgb,var(--bg-surface)_86%,transparent)] text-[var(--accent-primary)] shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent-primary)_6%,transparent),0_0_18px_color-mix(in_srgb,var(--accent-primary)_14%,transparent)] sm:h-12 sm:w-12 lg:h-16 lg:w-16 lg:shadow-[0_0_0_6px_color-mix(in_srgb,var(--accent-primary)_7%,transparent),0_0_28px_color-mix(in_srgb,var(--accent-primary)_18%,transparent)]">
                      <div className="absolute inset-1 rounded-full border border-[color:color-mix(in_srgb,var(--accent-secondary)_24%,transparent)]" />
                      <Swords size={18} className="lg:hidden" />
                      <Swords size={23} className="hidden lg:block" />
                    </div>
                    <div className="hidden h-px flex-1 bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--semantic-info)_32%,transparent),transparent)] lg:block lg:h-full lg:w-px lg:flex-none lg:bg-[linear-gradient(180deg,transparent,color-mix(in_srgb,var(--semantic-info)_32%,transparent),transparent)]" />
                  </div>
                  <OpeningPlayerPanel
                    title="对手"
                    member={opponentMember}
                    choice={opponentChoice}
                    revealed={Boolean(opening?.revealed)}
                    winnerUserId={opening?.winnerUserId ?? null}
                    reduceMotion={reduceMotion}
                  />
                </div>

                {assignedThemeDeck ? (
                  <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_76%,transparent)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                    <span>本局卡组</span>
                    <strong className="truncate text-[var(--text-primary)]">
                      {assignedThemeDeck.displayName}
                    </strong>
                  </div>
                ) : null}

                <div className="online-opening-stage-controls grid gap-3">
                  {isAwaitingOpponentArrival ? (
                    <OpeningArrivalGate expiresAt={room.openingArrivalExpiresAt!} />
                  ) : (
                    <OpeningRpsControls
                      opening={opening}
                      myChoice={myChoice}
                      isSubmitting={isSubmitting}
                      chooserIsMe={chooserIsMe}
                      winnerName={winnerName}
                      isDraw={isDraw}
                      reduceMotion={reduceMotion}
                      onSubmitRps={onSubmitRps}
                      onReplayRps={onReplayRps}
                      onChooseTurnOrder={onChooseTurnOrder}
                    />
                  )}
                  {error && (
                    <div className="rounded-xl border border-[color:color-mix(in_srgb,var(--semantic-error)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--semantic-error)_12%,transparent)] px-4 py-3 text-sm text-[var(--semantic-error)]">
                      {error}
                    </div>
                  )}
                  {canEndThemeRoom && (
                    <button
                      type="button"
                      onClick={onEndThemeRoom}
                      disabled={isSubmitting}
                      className="button-ghost inline-flex min-h-10 w-full items-center justify-center gap-2 border border-[color:color-mix(in_srgb,var(--semantic-warning)_42%,var(--border-default))] px-3 text-sm text-[var(--semantic-warning)]"
                    >
                      <DoorOpen size={16} />
                      结束房间
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}

function OpeningPlayerPanel({
  title,
  member,
  choice,
  revealed,
  winnerUserId,
  reduceMotion,
}: {
  title: string;
  member: OnlineRoomView['members'][number] | null;
  choice: OpeningRpsChoiceView | null;
  revealed: boolean;
  winnerUserId: string | null;
  reduceMotion: boolean | null;
}) {
  const isWinner = Boolean(member && winnerUserId === member.userId);
  const hasWinner = Boolean(winnerUserId);
  const tone = choice?.gesture ? getRpsToneClasses(choice.gesture) : null;
  const label = choice?.gesture ? getRpsLabel(choice.gesture) : choice?.selected ? '锁定' : '未选';
  const status = revealed
    ? isWinner
      ? '胜者'
      : hasWinner
        ? '待开局'
        : '平局'
    : choice?.selected
      ? '等待'
      : '未选';
  const panelClass = isWinner
    ? 'border-[color:color-mix(in_srgb,var(--semantic-success)_58%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--semantic-success)_8%,var(--bg-overlay))] shadow-[0_0_0_1px_color-mix(in_srgb,var(--semantic-success)_28%,transparent),0_18px_44px_color-mix(in_srgb,var(--semantic-success)_12%,transparent)]'
    : choice?.selected
      ? 'border-[color:color-mix(in_srgb,var(--accent-primary)_34%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--accent-primary)_5%,var(--bg-overlay))]'
      : 'border-[var(--border-default)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_88%,transparent)]';
  const iconClass = tone
    ? `border-transparent ${tone.surface} ${tone.text} shadow-[0_16px_34px_color-mix(in_srgb,var(--accent-primary)_10%,transparent)]`
    : choice?.selected
      ? 'border-transparent bg-[color:color-mix(in_srgb,var(--semantic-warning)_12%,var(--bg-surface))] text-[var(--semantic-warning)]'
      : 'border-transparent bg-[color:color-mix(in_srgb,var(--bg-surface)_72%,transparent)] text-[var(--text-muted)]';

  return (
    <motion.div
      layout
      className={`relative flex min-h-[86px] items-center justify-between gap-2 overflow-hidden rounded-xl border p-2 transition-all duration-300 sm:min-h-[96px] sm:p-3 lg:min-h-[260px] lg:flex-col lg:items-stretch lg:justify-between lg:rounded-2xl lg:p-4 ${panelClass}`}
    >
      <div
        className={`absolute inset-x-0 top-0 h-1 ${
          isWinner
            ? 'bg-[linear-gradient(90deg,var(--semantic-success),var(--heart-green))]'
            : (tone?.bar ?? 'bg-[color:color-mix(in_srgb,var(--border-default)_80%,transparent)]')
        }`}
      />
      <div className="min-w-0">
        <div>
          <div className="text-[10px] text-[var(--text-muted)] sm:text-xs">{title}</div>
          <div className="mt-0.5 truncate text-sm font-bold text-[var(--text-primary)] sm:text-base lg:mt-1 lg:text-lg">
            {member?.displayName ?? '等待玩家'}
          </div>
        </div>
        {isWinner && (
          <div className="mt-1 hidden w-fit rounded-full border border-[color:color-mix(in_srgb,var(--semantic-success)_40%,transparent)] px-2 py-1 text-xs font-semibold text-[var(--semantic-success)] lg:block">
            胜者
          </div>
        )}
      </div>

      <motion.div
        key={`${choice?.gesture ?? 'hidden'}:${revealed ? 'shown' : 'locked'}:${choice?.selected ? 'ready' : 'wait'}`}
        initial={reduceMotion ? false : { opacity: 0.72, y: 10, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: isWinner && !reduceMotion ? 1.04 : 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.22 }}
        className="flex shrink-0 items-center justify-end gap-2 py-0 lg:flex-col lg:justify-center lg:gap-3 lg:py-6"
      >
        <div
          className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition-all duration-300 sm:h-12 sm:w-12 lg:h-32 lg:w-32 lg:rounded-2xl ${iconClass}`}
        >
          {isWinner && (
            <div className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--semantic-success)] text-white shadow-[0_8px_20px_color-mix(in_srgb,var(--semantic-success)_28%,transparent)] lg:-right-2 lg:-top-2 lg:h-8 lg:w-8">
              <Crown size={11} className="lg:hidden" />
              <Crown size={16} className="hidden lg:block" />
            </div>
          )}
          <span className="lg:hidden">
            {choice?.gesture ? getRpsIcon(choice.gesture, 26) : <Shield size={22} />}
          </span>
          <span className="hidden lg:block">
            {choice?.gesture ? getRpsIcon(choice.gesture, 60) : <Shield size={44} />}
          </span>
        </div>
        <div className="min-w-0 text-right lg:text-center">
          <div className="truncate text-sm font-bold text-[var(--text-primary)] sm:text-base lg:text-lg">
            {label}
          </div>
          <div className="mt-0.5 text-[10px] font-semibold text-[var(--text-muted)] lg:mt-1 lg:text-xs">
            {status}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function OpeningRpsControls({
  opening,
  myChoice,
  isSubmitting,
  chooserIsMe,
  winnerName,
  isDraw,
  reduceMotion,
  onSubmitRps,
  onReplayRps,
  onChooseTurnOrder,
}: {
  opening: OnlineRoomView['openingRps'];
  myChoice: OpeningRpsChoiceView | null;
  isSubmitting: boolean;
  chooserIsMe: boolean;
  winnerName: string | null;
  isDraw: boolean;
  reduceMotion: boolean | null;
  onSubmitRps: (gesture: OpeningRpsGesture) => void;
  onReplayRps: () => void;
  onChooseTurnOrder: (choice: OpeningTurnOrderChoice) => void;
}) {
  if (!opening) {
    return (
      <div className="flex min-h-24 items-center justify-center gap-3 rounded-2xl border border-[var(--border-default)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_88%,transparent)] text-sm text-[var(--text-secondary)]">
        <Loader2 size={16} className="animate-spin" />
        正在建立开局流程...
      </div>
    );
  }

  if (!opening.revealed) {
    const locked = Boolean(myChoice?.selected);

    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_70%,transparent)] p-2.5 sm:p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 sm:mb-3">
          <div>
            <div className="text-sm font-bold text-[var(--text-primary)]">
              {locked ? '已锁定' : '选择手势'}
            </div>
          </div>
          {isSubmitting && (
            <div className="inline-flex items-center gap-2 rounded-full border border-[color:color-mix(in_srgb,var(--accent-primary)_32%,transparent)] px-3 py-1 text-xs font-semibold text-[var(--accent-primary)]">
              <Loader2 size={13} className="animate-spin" />
              提交中
            </div>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {(['ROCK', 'SCISSORS', 'PAPER'] as const).map((gesture) => (
            <OpeningGestureButton
              key={gesture}
              gesture={gesture}
              selected={myChoice?.gesture === gesture}
              disabled={isSubmitting || locked}
              reduceMotion={reduceMotion}
              onClick={() => onSubmitRps(gesture)}
            />
          ))}
        </div>
      </div>
    );
  }

  if (isDraw) {
    return (
      <div className="rounded-xl border border-[color:color-mix(in_srgb,var(--semantic-warning)_34%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--semantic-warning)_8%,var(--bg-overlay))] p-3 sm:rounded-2xl sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-base font-bold text-[var(--text-primary)]">平局</div>
          </div>
          <motion.button
            whileHover={!isSubmitting && !reduceMotion ? { y: -2, scale: 1.01 } : undefined}
            whileTap={!isSubmitting && !reduceMotion ? { y: 1, scale: 0.985 } : undefined}
            type="button"
            onClick={onReplayRps}
            disabled={isSubmitting}
            className={`button-primary inline-flex min-h-11 items-center justify-center gap-2 px-5 ${
              isSubmitting ? 'cursor-not-allowed opacity-60' : ''
            }`}
          >
            {isSubmitting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <RotateCcw size={16} />
            )}
            再来
          </motion.button>
        </div>
      </div>
    );
  }

  if (!chooserIsMe) {
    return (
      <div className="rounded-xl border border-[color:color-mix(in_srgb,var(--semantic-success)_32%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--semantic-success)_7%,var(--bg-overlay))] p-3 sm:rounded-2xl sm:p-4">
        <div className="flex min-h-14 items-center justify-between gap-4 sm:min-h-20">
          <div>
            <div className="text-base font-bold text-[var(--text-primary)]">胜者：{winnerName}</div>
            <div className="mt-1 text-sm text-[var(--text-secondary)]">等待选择</div>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[color:color-mix(in_srgb,var(--accent-primary)_34%,transparent)] bg-[color:color-mix(in_srgb,var(--accent-primary)_10%,transparent)]">
            <Loader2 size={18} className="animate-spin text-[var(--accent-primary)]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[color:color-mix(in_srgb,var(--semantic-success)_36%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--semantic-success)_7%,var(--bg-overlay))] p-2.5 sm:rounded-2xl sm:p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 sm:mb-3">
        <div>
          <div className="text-base font-bold text-[var(--text-primary)]">选择先后手</div>
        </div>
        {isSubmitting && (
          <div className="inline-flex items-center gap-2 rounded-full border border-[color:color-mix(in_srgb,var(--semantic-success)_36%,transparent)] px-3 py-1 text-xs font-semibold text-[var(--semantic-success)]">
            <Loader2 size={13} className="animate-spin" />
            开局中
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <OpeningTurnOrderButton
          title="我先手"
          icon={
            isSubmitting ? <Loader2 size={18} className="animate-spin" /> : <Swords size={18} />
          }
          disabled={isSubmitting}
          reduceMotion={reduceMotion}
          tone="primary"
          onClick={() => onChooseTurnOrder('SELF_FIRST')}
        />
        <OpeningTurnOrderButton
          title="我后手"
          icon={<Shield size={18} />}
          disabled={isSubmitting}
          reduceMotion={reduceMotion}
          tone="info"
          onClick={() => onChooseTurnOrder('SELF_SECOND')}
        />
      </div>
    </div>
  );
}

function OpeningArrivalGate({ expiresAt }: { expiresAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const remainingSeconds = Math.max(0, Math.ceil((expiresAt - now) / 1_000));
  return (
    <div className="rounded-2xl border border-[color:color-mix(in_srgb,var(--semantic-warning)_34%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--semantic-warning)_7%,var(--bg-overlay))] px-4 py-5 text-center">
      <div className="text-base font-bold text-[var(--text-primary)]">等待对手进入房间</div>
      <p className="mt-1 text-sm leading-6 text-[var(--text-secondary)]">双方到齐后开始猜拳。</p>
      <div className="mt-3 inline-flex rounded-full border border-[color:color-mix(in_srgb,var(--semantic-warning)_36%,transparent)] px-3 py-1 text-xs font-semibold text-[var(--semantic-warning)]">
        最多等待 {remainingSeconds} 秒
      </div>
    </div>
  );
}

function OpeningDeadlineCountdown({ expiresAt }: { expiresAt: number | null }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (expiresAt === null) {
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  if (expiresAt === null) {
    return null;
  }

  const remainingSeconds = Math.max(0, Math.ceil((expiresAt - now) / 1_000));
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const isUrgent = remainingSeconds <= 60;

  return (
    <div
      className={`inline-flex items-center rounded-full border px-2.5 py-1.5 font-mono text-[11px] tabular-nums sm:px-3 sm:py-2 sm:text-xs ${
        isUrgent
          ? 'border-[color:color-mix(in_srgb,var(--semantic-warning)_30%,transparent)] text-[var(--semantic-warning)]'
          : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
      }`}
      aria-label={`开局剩余 ${minutes} 分 ${seconds} 秒`}
    >
      剩余 {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
    </div>
  );
}

function OpeningGestureButton({
  gesture,
  selected,
  disabled,
  reduceMotion,
  onClick,
}: {
  gesture: OpeningRpsGesture;
  selected: boolean;
  disabled: boolean;
  reduceMotion: boolean | null;
  onClick: () => void;
}) {
  const tone = getRpsToneClasses(gesture);

  return (
    <motion.button
      whileHover={!disabled && !reduceMotion ? { y: -4, scale: 1.015 } : undefined}
      whileTap={!disabled && !reduceMotion ? { y: 1, scale: 0.985 } : undefined}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={getRpsLabel(gesture)}
      className={`group relative flex min-h-[72px] flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border px-2 py-2 text-center outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-deep)] sm:min-h-[104px] sm:flex-row sm:gap-4 sm:px-5 sm:py-4 sm:text-left ${
        selected
          ? tone.selected
          : `border-transparent bg-[color:color-mix(in_srgb,var(--bg-surface)_72%,transparent)] text-[var(--text-secondary)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--border-default)_56%,transparent)] ${tone.hover}`
      } ${tone.focus} ${
        disabled && !selected
          ? 'cursor-not-allowed opacity-55'
          : disabled
            ? 'cursor-default'
            : 'cursor-pointer'
      }`}
    >
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all duration-200 sm:h-16 sm:w-16 sm:rounded-2xl ${
          selected ? `${tone.icon} ${tone.glow}` : `${tone.icon} group-hover:scale-105`
        }`}
      >
        <span className="sm:hidden">{getRpsIcon(gesture, 26)}</span>
        <span className="hidden sm:block">{getRpsIcon(gesture, 46)}</span>
      </div>
      <div className="min-w-0">
        <div className="text-sm font-bold leading-tight text-[var(--text-primary)] sm:text-lg">
          {getRpsLabel(gesture)}
        </div>
      </div>
      {selected && (
        <div className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 text-[10px] text-white shadow-[var(--shadow-md)] sm:right-2 sm:top-2 sm:h-6 sm:min-w-6">
          <Check size={11} className="sm:hidden" />
          <Check size={13} className="hidden sm:block" />
        </div>
      )}
    </motion.button>
  );
}

function OpeningTurnOrderButton({
  title,
  detail,
  icon,
  disabled,
  reduceMotion,
  tone,
  onClick,
}: {
  title: string;
  detail?: string;
  icon: ReactNode;
  disabled: boolean;
  reduceMotion: boolean | null;
  tone: 'primary' | 'info';
  onClick: () => void;
}) {
  const toneClass =
    tone === 'primary'
      ? {
          border:
            'border-[color:color-mix(in_srgb,var(--accent-primary)_42%,var(--border-default))]',
          focus: 'focus-visible:ring-[var(--accent-primary)]',
          hover:
            'hover:-translate-y-1 hover:border-[color:color-mix(in_srgb,var(--accent-primary)_64%,var(--border-default))] hover:bg-[color:color-mix(in_srgb,var(--accent-primary)_14%,var(--bg-surface))] hover:shadow-[0_16px_36px_color-mix(in_srgb,var(--accent-primary)_18%,transparent)]',
          icon: 'border-[color:color-mix(in_srgb,var(--accent-primary)_42%,transparent)] bg-[color:color-mix(in_srgb,var(--accent-primary)_14%,var(--bg-surface))] text-[var(--accent-primary)]',
          line: 'bg-[linear-gradient(180deg,var(--accent-primary),var(--accent-secondary))]',
        }
      : {
          border:
            'border-[color:color-mix(in_srgb,var(--semantic-info)_42%,var(--border-default))]',
          focus: 'focus-visible:ring-[var(--semantic-info)]',
          hover:
            'hover:-translate-y-1 hover:border-[color:color-mix(in_srgb,var(--semantic-info)_64%,var(--border-default))] hover:bg-[color:color-mix(in_srgb,var(--semantic-info)_12%,var(--bg-surface))] hover:shadow-[0_16px_36px_color-mix(in_srgb,var(--semantic-info)_18%,transparent)]',
          icon: 'border-[color:color-mix(in_srgb,var(--semantic-info)_42%,transparent)] bg-[color:color-mix(in_srgb,var(--semantic-info)_13%,var(--bg-surface))] text-[var(--semantic-info)]',
          line: 'bg-[linear-gradient(180deg,var(--semantic-info),var(--heart-blue))]',
        };
  const buttonClass = `group relative min-h-14 overflow-hidden rounded-xl border bg-[color:color-mix(in_srgb,var(--bg-surface)_78%,transparent)] p-3 text-left outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-deep)] sm:min-h-16 sm:rounded-2xl sm:p-4 ${toneClass.border} ${toneClass.focus} ${
    disabled ? 'cursor-not-allowed opacity-65' : toneClass.hover
  }`;

  return (
    <motion.button
      whileHover={!disabled && !reduceMotion ? { y: -4, scale: 1.012 } : undefined}
      whileTap={!disabled && !reduceMotion ? { y: 1, scale: 0.985 } : undefined}
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={buttonClass}
    >
      <div
        className={`absolute inset-y-2 left-0 w-1 rounded-r-full sm:inset-y-3 ${toneClass.line}`}
      />
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        <div>
          <div className="text-sm font-bold text-[var(--text-primary)] sm:text-lg">{title}</div>
          {detail && <div className="mt-1 text-sm text-[var(--text-secondary)]">{detail}</div>}
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-transform duration-200 group-hover:scale-105 sm:h-11 sm:w-11 sm:rounded-xl ${toneClass.icon}`}
        >
          {icon}
        </div>
      </div>
    </motion.button>
  );
}

function getOpeningStatusText({
  opening,
  myChoice,
  opponentChoice,
  winnerName,
  chooserIsMe,
}: {
  opening: OnlineRoomView['openingRps'];
  myChoice: OpeningRpsChoiceView | null;
  opponentChoice: OpeningRpsChoiceView | null;
  winnerName: string | null;
  chooserIsMe: boolean;
}): string {
  if (!opening) {
    return '同步中';
  }
  if (!opening.revealed) {
    if (myChoice?.selected && opponentChoice?.selected) {
      return '公开中';
    }
    if (myChoice?.selected) {
      return '等待对手';
    }
    if (opponentChoice?.selected) {
      return '轮到你';
    }
    return '选择手势';
  }
  if (!opening.winnerUserId) {
    return '平局';
  }
  if (chooserIsMe) {
    return '选择先后手';
  }
  return `${winnerName ?? '胜者'}选择中`;
}

function getRpsLabel(gesture: OpeningRpsGesture): string {
  switch (gesture) {
    case 'ROCK':
      return '石头';
    case 'PAPER':
      return '布';
    case 'SCISSORS':
      return '剪刀';
    default:
      return gesture;
  }
}

function getRpsToneClasses(gesture: OpeningRpsGesture): RpsToneClasses {
  switch (gesture) {
    case 'ROCK':
      return {
        bar: 'bg-[linear-gradient(90deg,var(--accent-primary),var(--accent-secondary))]',
        border: 'border-[color:color-mix(in_srgb,var(--accent-primary)_46%,var(--border-default))]',
        focus: 'focus-visible:ring-[var(--accent-primary)]',
        glow: 'shadow-[0_10px_24px_color-mix(in_srgb,var(--accent-primary)_22%,transparent)]',
        hover:
          'hover:-translate-y-0.5 hover:border-[color:color-mix(in_srgb,var(--accent-primary)_40%,var(--border-default))] hover:bg-[color:color-mix(in_srgb,var(--accent-primary)_8%,var(--bg-surface))] hover:shadow-[0_12px_28px_color-mix(in_srgb,var(--accent-primary)_13%,transparent)]',
        icon: 'bg-[color:color-mix(in_srgb,var(--accent-primary)_13%,var(--bg-surface))] text-[var(--accent-primary)]',
        selected:
          'border-[color:color-mix(in_srgb,var(--accent-primary)_48%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--accent-primary)_12%,var(--bg-surface))] text-[var(--text-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_18%,transparent),0_14px_30px_color-mix(in_srgb,var(--accent-primary)_14%,transparent)]',
        surface: 'bg-[color:color-mix(in_srgb,var(--accent-primary)_12%,var(--bg-surface))]',
        text: 'text-[var(--accent-primary)]',
      };
    case 'SCISSORS':
      return {
        bar: 'bg-[linear-gradient(90deg,var(--semantic-info),var(--heart-blue))]',
        border: 'border-[color:color-mix(in_srgb,var(--semantic-info)_46%,var(--border-default))]',
        focus: 'focus-visible:ring-[var(--semantic-info)]',
        glow: 'shadow-[0_10px_24px_color-mix(in_srgb,var(--semantic-info)_22%,transparent)]',
        hover:
          'hover:-translate-y-0.5 hover:border-[color:color-mix(in_srgb,var(--semantic-info)_40%,var(--border-default))] hover:bg-[color:color-mix(in_srgb,var(--semantic-info)_8%,var(--bg-surface))] hover:shadow-[0_12px_28px_color-mix(in_srgb,var(--semantic-info)_13%,transparent)]',
        icon: 'bg-[color:color-mix(in_srgb,var(--semantic-info)_13%,var(--bg-surface))] text-[var(--semantic-info)]',
        selected:
          'border-[color:color-mix(in_srgb,var(--semantic-info)_48%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--semantic-info)_12%,var(--bg-surface))] text-[var(--text-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--semantic-info)_18%,transparent),0_14px_30px_color-mix(in_srgb,var(--semantic-info)_14%,transparent)]',
        surface: 'bg-[color:color-mix(in_srgb,var(--semantic-info)_12%,var(--bg-surface))]',
        text: 'text-[var(--semantic-info)]',
      };
    case 'PAPER':
      return {
        bar: 'bg-[linear-gradient(90deg,var(--semantic-warning),var(--accent-gold))]',
        border:
          'border-[color:color-mix(in_srgb,var(--semantic-warning)_46%,var(--border-default))]',
        focus: 'focus-visible:ring-[var(--semantic-warning)]',
        glow: 'shadow-[0_10px_24px_color-mix(in_srgb,var(--semantic-warning)_22%,transparent)]',
        hover:
          'hover:-translate-y-0.5 hover:border-[color:color-mix(in_srgb,var(--semantic-warning)_42%,var(--border-default))] hover:bg-[color:color-mix(in_srgb,var(--semantic-warning)_9%,var(--bg-surface))] hover:shadow-[0_12px_28px_color-mix(in_srgb,var(--semantic-warning)_13%,transparent)]',
        icon: 'bg-[color:color-mix(in_srgb,var(--semantic-warning)_14%,var(--bg-surface))] text-[var(--semantic-warning)]',
        selected:
          'border-[color:color-mix(in_srgb,var(--semantic-warning)_50%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--semantic-warning)_13%,var(--bg-surface))] text-[var(--text-primary)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--semantic-warning)_18%,transparent),0_14px_30px_color-mix(in_srgb,var(--semantic-warning)_14%,transparent)]',
        surface: 'bg-[color:color-mix(in_srgb,var(--semantic-warning)_12%,var(--bg-surface))]',
        text: 'text-[var(--semantic-warning)]',
      };
    default:
      return {
        bar: 'bg-[var(--border-default)]',
        border: 'border-[var(--border-default)]',
        focus: 'focus-visible:ring-[var(--border-active)]',
        glow: 'shadow-[var(--shadow-sm)]',
        hover: 'hover:border-[var(--border-active)]',
        icon: 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
        selected: 'border-[var(--border-active)] bg-[var(--bg-surface)] text-[var(--text-primary)]',
        surface: 'bg-[var(--bg-surface)]',
        text: 'text-[var(--text-secondary)]',
      };
  }
}

function getRpsIcon(gesture: OpeningRpsGesture, size: number) {
  switch (gesture) {
    case 'ROCK':
      return <HandFist size={size} />;
    case 'PAPER':
      return <Hand size={size} />;
    case 'SCISSORS':
      return <Scissors size={size} />;
    default:
      return <CircleDot size={size} />;
  }
}

function OnlineMatchEndPanel({
  endInfo,
  viewerSeat,
  error,
  isSubmitting,
  actionState,
  onRequestRestart,
  onCancelRestart,
  onAcceptRestart,
  onRejectRestart,
  onBackLobby,
  onLeaveRoom,
  onReleaseAndBack,
}: {
  endInfo: MatchEndView;
  viewerSeat: Seat;
  error: string | null;
  isSubmitting: boolean;
  actionState: OnlineRoomPostMatchActionState;
  onRequestRestart: () => void;
  onCancelRestart: () => void;
  onAcceptRestart: () => void;
  onRejectRestart: () => void;
  onBackLobby: () => void;
  onLeaveRoom: () => void;
  onReleaseAndBack: () => void;
}) {
  const copy = getOnlineMatchEndCopy(endInfo, viewerSeat);
  const isReplayableRoom = actionState.kind === 'REPLAYABLE_ROOM';

  return (
    <div className="pointer-events-none fixed inset-x-4 top-1/2 z-[130] -translate-y-1/2">
      <section
        className={`pointer-events-auto mx-auto w-full rounded-2xl border border-[color:color-mix(in_srgb,var(--accent-gold)_45%,var(--border-default))] bg-[color:color-mix(in_srgb,var(--bg-frosted)_96%,transparent)] px-6 py-6 text-center text-[var(--text-primary)] shadow-[var(--shadow-lg)] backdrop-blur-xl ${
          isReplayableRoom ? 'max-w-md' : 'max-w-sm'
        }`}
        role="status"
        aria-live="assertive"
      >
        <Trophy className="mx-auto text-[var(--accent-gold)]" size={30} />
        <h2 className="mt-3 text-xl font-semibold">{copy.title}</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">{copy.detail}</p>
        {error && (
          <div className="mt-4 rounded-lg border border-[color:color-mix(in_srgb,var(--semantic-error)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--semantic-error)_12%,transparent)] px-3 py-2 text-sm text-[var(--semantic-error)]">
            {error}
          </div>
        )}
        {actionState.kind === 'CASUAL_ROOM' ? (
          <div className="mt-5 grid gap-3">
            <button className="button-primary min-h-11 px-4" onClick={onBackLobby}>
              返回对战大厅，再战或选组
            </button>
            <button
              className="button-secondary min-h-11 px-4"
              disabled={isSubmitting}
              onClick={onLeaveRoom}
            >
              离开房间
            </button>
          </div>
        ) : isReplayableRoom ? (
          <div className="mt-5 space-y-3">
            {actionState.restartAction === 'RESPOND' ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={onRejectRestart}
                  disabled={isSubmitting}
                  className="button-ghost inline-flex min-h-11 items-center justify-center gap-2 border border-[var(--border-default)] px-3 text-sm"
                >
                  <X size={16} />
                  暂不再来一局
                </button>
                <button
                  type="button"
                  onClick={onAcceptRestart}
                  disabled={isSubmitting}
                  className="button-primary inline-flex min-h-11 items-center justify-center gap-2 px-3 text-sm"
                >
                  {isSubmitting ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <RotateCcw size={16} />
                  )}
                  同意再来一局
                </button>
              </div>
            ) : actionState.restartAction === 'WAITING' ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={onCancelRestart}
                  disabled={isSubmitting}
                  className="button-ghost inline-flex min-h-11 items-center justify-center gap-2 border border-[var(--border-default)] px-3 text-sm"
                >
                  <X size={16} />
                  取消请求
                </button>
                <button
                  type="button"
                  disabled
                  className="button-primary inline-flex min-h-11 cursor-wait items-center justify-center gap-2 px-3 text-sm opacity-70"
                >
                  <Loader2 size={16} className="animate-spin" />
                  等待对手同意
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onRequestRestart}
                disabled={isSubmitting || actionState.restartDisabledReason !== null}
                className={`button-primary inline-flex min-h-11 w-full items-center justify-center gap-2 px-3 text-sm ${
                  actionState.restartDisabledReason !== null ? 'cursor-not-allowed opacity-60' : ''
                }`}
              >
                {isSubmitting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <RotateCcw size={16} />
                )}
                再来一局
              </button>
            )}
            {actionState.restartDisabledReason && (
              <p className="text-xs leading-5 text-[var(--text-muted)]" role="status">
                {actionState.restartDisabledReason}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onBackLobby}
                disabled={isSubmitting}
                className="button-ghost inline-flex min-h-11 items-center justify-center gap-2 border border-[var(--border-default)] px-3 text-sm"
              >
                <ArrowLeft size={16} />
                返回大厅
              </button>
              <button
                type="button"
                onClick={onLeaveRoom}
                disabled={isSubmitting}
                className="button-ghost inline-flex min-h-11 items-center justify-center gap-2 border border-[color:color-mix(in_srgb,var(--semantic-error)_42%,var(--border-default))] px-3 text-sm text-[var(--semantic-error)]"
              >
                <DoorOpen size={16} />
                离开房间
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5">
            <button
              type="button"
              onClick={onReleaseAndBack}
              disabled={isSubmitting}
              className="button-primary inline-flex min-h-11 w-full items-center justify-center gap-2 px-3 text-sm"
            >
              {isSubmitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <ArrowLeft size={16} />
              )}
              {actionState.kind === 'THEME_ROOM' ? '返回主题牌桌' : '返回大厅'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function RoomActionPanel({
  ruleMode,
  roomCode,
  presence,
  spectatorRoomEntry,
  isUpdatingSpectatorEntry,
  isSubmitting,
  canSurrender,
  canRequestRestart,
  restartError,
  restartRequest,
  isRestartRequester,
  isRankedRoom,
  isThemeRoom,
  isReplayableRoom,
  onToggleSpectatorRoomEntry,
  onOpenRankedNotice,
  onRequestRestart,
  onCancelRestart,
  onSurrender,
  onBackHome,
}: {
  ruleMode?: CasualRuleMode;
  roomCode: string;
  presence: OnlineRoomView['spectatorPresence'];
  spectatorRoomEntry: NonNullable<OnlineRoomView['spectatorRoomEntry']>['seats'][number] | null;
  isUpdatingSpectatorEntry: boolean;
  isSubmitting: boolean;
  canSurrender: boolean;
  canRequestRestart: boolean;
  restartError: string | null;
  restartRequest: OnlineRoomView['restartRequest'];
  isRestartRequester: boolean;
  isRankedRoom: boolean;
  isThemeRoom: boolean;
  isReplayableRoom: boolean;
  onToggleSpectatorRoomEntry: () => void;
  onOpenRankedNotice: () => void;
  onRequestRestart: () => void;
  onCancelRestart: () => void;
  onSurrender: () => void;
  onBackHome: () => void;
}) {
  return (
    <div
      role="region"
      aria-label="房间操作"
      className="w-[min(380px,calc(100vw-2rem))] rounded-lg border border-[var(--border-default)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_96%,transparent)] p-3 text-sm text-[var(--text-primary)] shadow-[var(--shadow-lg)] backdrop-blur-xl"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <div className="text-[11px] uppercase text-[var(--text-muted)]">
            {isRankedRoom ? '赛季排位房间' : isThemeRoom ? '主题牌桌房间' : '正式联机房间'}
          </div>
          {ruleMode && <CasualRuleBadge mode={ruleMode} />}
          <div className="mt-1 font-semibold">Room {roomCode}</div>
        </div>
      </div>

      <div className="mt-3 grid gap-2">
        {isRankedRoom ? (
          <button
            type="button"
            onClick={onOpenRankedNotice}
            className="button-ghost inline-flex min-h-10 items-center justify-start gap-2 border border-[color:color-mix(in_srgb,var(--accent-primary)_34%,var(--border-default))] px-3 text-sm text-[var(--accent-primary)]"
          >
            <BookOpen size={16} />
            查看赛季公告
          </button>
        ) : null}
        {spectatorRoomEntry ? (
          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-overlay)] px-3 py-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-[var(--text-muted)]">房间号观战</div>
                <div className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                  {spectatorRoomEntry.enabled
                    ? `观战者可在对战大厅输入房间号 ${roomCode} 进入你的视角。`
                    : '你的视角已从房间号入口关闭。'}
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleSpectatorRoomEntry}
                disabled={isUpdatingSpectatorEntry}
                aria-pressed={spectatorRoomEntry.enabled}
                className={`inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg border px-3 text-xs font-semibold transition ${
                  spectatorRoomEntry.enabled
                    ? 'border-[color:color-mix(in_srgb,var(--semantic-success)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--semantic-success)_10%,transparent)] text-[var(--semantic-success)]'
                    : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                } ${isUpdatingSpectatorEntry ? 'cursor-wait opacity-70' : ''}`}
              >
                {isUpdatingSpectatorEntry ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Eye size={14} />
                )}
                {spectatorRoomEntry.enabled ? '开启' : '关闭'}
              </button>
            </div>
          </div>
        ) : null}
        {isReplayableRoom && !restartRequest && (
          <button
            type="button"
            onClick={onRequestRestart}
            disabled={!canRequestRestart || isSubmitting}
            className={`button-ghost inline-flex min-h-10 items-center justify-start gap-2 border border-[var(--border-default)] px-3 text-sm ${
              !canRequestRestart || isSubmitting ? 'cursor-not-allowed opacity-60' : ''
            }`}
            title={canRequestRestart ? '请求双方同意后重新开始' : '对手在线时可以请求重开'}
          >
            {isSubmitting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <RotateCcw size={16} />
            )}
            请求重开
          </button>
        )}
        {restartRequest && isRestartRequester && (
          <button
            type="button"
            onClick={onCancelRestart}
            disabled={isSubmitting}
            className="button-ghost inline-flex min-h-10 items-center justify-start gap-2 border border-[var(--border-default)] px-3 text-sm"
          >
            {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <X size={16} />}
            取消重开
          </button>
        )}
        {restartError ? (
          <div
            className="rounded-lg border border-[color:color-mix(in_srgb,var(--semantic-error)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--semantic-error)_10%,transparent)] px-3 py-2 text-xs leading-5 text-[var(--semantic-error)]"
            role="alert"
          >
            {restartError}
          </div>
        ) : null}
        <button
          type="button"
          onClick={onBackHome}
          disabled={isSubmitting}
          className="button-ghost inline-flex min-h-10 items-center justify-start gap-2 border border-[var(--border-default)] px-3 text-sm"
        >
          {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <ArrowLeft size={16} />}
          返回大厅
        </button>
        {canSurrender && (
          <button
            type="button"
            onClick={onSurrender}
            className="button-ghost inline-flex min-h-10 items-center justify-start gap-2 border border-[color:color-mix(in_srgb,var(--semantic-error)_42%,var(--border-default))] px-3 text-sm text-[var(--semantic-error)]"
          >
            <Flag size={16} />
            认输并退出房间
          </button>
        )}
      </div>

      <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
        <SpectatorPresencePanel presence={presence} embedded />
      </div>
    </div>
  );
}

function SpectatorPresencePanel({
  presence,
  embedded = false,
}: {
  presence: OnlineRoomView['spectatorPresence'];
  embedded?: boolean;
}) {
  const containerClassName = embedded
    ? ''
    : 'w-[min(360px,calc(100vw-2rem))] rounded-lg border border-[var(--border-default)] bg-[color:color-mix(in_srgb,var(--bg-frosted)_94%,transparent)] px-3 py-3 text-sm text-[var(--text-primary)] shadow-[var(--shadow-md)] backdrop-blur-xl';

  return (
    <div className={containerClassName}>
      <div className="flex items-center justify-between gap-3">
        <div className="font-semibold">公开观战列表</div>
        {!embedded ? (
          <div className="rounded-full border border-[var(--border-default)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
            {presence.total}
          </div>
        ) : null}
      </div>
      {presence.viewers.length === 0 ? (
        <div className="mt-2 text-xs text-[var(--text-secondary)]">暂无公开观战</div>
      ) : (
        <div className="mt-3 flex max-h-48 flex-col gap-2 overflow-y-auto pr-1">
          {presence.viewers.map((viewer) => (
            <div
              key={viewer.sessionId}
              className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-overlay)] px-3 py-2"
            >
              <div className="min-w-0 truncate font-medium">{viewer.displayName}</div>
              <div className="shrink-0 text-xs text-[var(--text-secondary)]">
                {viewer.viewerSeat ? getSpectatorViewLabel(viewer.viewerSeat) : '等待下一局'}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function getSpectatorViewLabel(seat: Seat): string {
  return seat === 'FIRST' ? '先攻视角' : '后攻视角';
}

function getRoomActionState({
  room,
  myMember,
  bothReady,
  selectedDeckName,
}: {
  room: OnlineRoomView | null;
  myMember: OnlineRoomView['members'][number] | null;
  bothReady: boolean;
  selectedDeckName?: string;
}): { title: string; detail?: string } {
  if (!room) {
    return { title: '输入房间号并进入房间' };
  }

  if (!myMember?.ready) {
    return {
      title: selectedDeckName ? `锁定「${selectedDeckName}」` : '选择一副卡组',
      detail: selectedDeckName ? '锁定后仍可在开局前更换。' : undefined,
    };
  }

  if (room.members.length < 2) {
    return { title: '等待另一位玩家加入' };
  }

  if (!bothReady) {
    return { title: '等待对手锁定卡组' };
  }

  if (room.status === 'OPENING') {
    return { title: '正在进行开局猜拳' };
  }

  if (!myMember.startReady) {
    return {
      title: '双方卡组已锁定',
      detail: '确认后进入开局猜拳。',
    };
  }

  if (room.members.some((member) => !member.startReady)) {
    return { title: '等待对手准备' };
  }

  return { title: '即将进入开局猜拳' };
}

function clearOnlineRoomRecovery(): void {
  sessionStorage.removeItem(ONLINE_ROOM_STORAGE_KEY);
}
