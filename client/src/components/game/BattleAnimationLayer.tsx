import {
  getCareWindowGate,
  getKotoriRibbonLayout,
  type KotoriChoiceAnchor,
  matchesCareDiscardGate,
  withCareMovementPresentation,
  type CareWindowGate,
} from '@/lib/careMovementPresentation';
import { captureKotoriChoice } from './kotori-ayumu-effects/kotoriChoice';
import { KotoriRibbon } from './kotori-ayumu-effects/KotoriRibbon';
import { CareCardFlight } from './kotori-ayumu-effects/CareCardFlight';
import { CareCardTrim } from './kotori-ayumu-effects/CareDecor';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { frameTransform } from '@/lib/cardFrame';
import { AnimatePresence, MotionConfigContext, motion, useReducedMotion } from 'framer-motion';
import { useShallow } from 'zustand/react/shallow';
import { cn } from '@/lib/utils';
import { getDeckBackUrl } from '@/lib/imageService';
import {
  collectBattleAnimationAnchors,
  BATTLE_ANIMATION_DRAG_RELEASE,
  collectBattleObjectLocations,
  createBattleAnimationEventsFromViewDiff,
  createDiscardPresentationBatchEvent,
  getDiscardPresentationBatchLayout,
  prepareBattleAnimationLayoutForViewDiff,
  type BattleAnimationAnchorMaps,
  type BattleAnimationCardRender,
  type BattleAnimationEvent,
  type BattleAnimationRect,
  type BattleAnimationSeat,
  type DiscardPresentationBatchEvent,
} from '@/lib/battleAnimationEvents';
import {
  BATTLE_CARD_MOVE_DURATION_MS,
  BATTLE_CARD_MOVE_SETTLE_BUFFER_MS,
  BATTLE_PULSE_DURATION_MS,
  createSequencedBattleAnimationEvents,
  DISCARD_PRESENTATION_REDUCED_MOTION_DURATION_MS,
  DISCARD_PRESENTATION_REDUCED_MOTION_FADE_MS,
  getBattleAnimationEventDurationMs,
  isRecoveryCardMove,
  WAITING_ROOM_REVEAL_DURATION_MS,
  WAITING_ROOM_REVEAL_MOVE_DURATION_MS,
  type ScheduledBattleAnimationEvent,
} from '@/lib/battleAnimationSequencing';
import {
  createPublicDiscardRevealQueueState,
  dequeuePublicDiscardRevealBatch,
  pruneExpiredPublicDiscardRevealBatches,
  PUBLIC_DISCARD_REVEAL_MAX_AGE_MS,
  updatePublicDiscardRevealQueue,
  type PublicDiscardRevealBatch,
  type PublicDiscardRevealQueueState,
} from '@/lib/publicDiscardRevealQueue';
import { withAiRecoveryPresentation } from '@/lib/aiEffects';
import { canPresentCardEntrance } from '@/lib/cardEntrancePolicy';
import { AiInvitationMotion } from './ai-effects/AiInvitationMotion';
import { RecoveryCardMotion } from './RecoveryCardMotion';
import {
  getWaitingRoomCardKeyframes,
  sampleWaitingRoomCardPose,
  WAITING_ROOM_CARD_CLASS_NAME,
  WAITING_ROOM_CARD_TIMES,
  WAITING_ROOM_CARD_EASING,
} from '@/lib/waitingRoomCardPresentation';
import {
  DISCARD_EXIT_DURATION_MS,
  RECOVERY_PRESENTATION_MAX_WAIT_MS,
  drainRecoveryPresentations,
  type PendingRecoveryPresentation,
} from '@/lib/recoveryPresentationQueue';
import { createBattleAnimationHistory } from '@/lib/battleAnimationHistory';
import { useGameStore } from '@/store/gameStore';
import { useBattleEffectsEnabled } from '@/lib/battleEffects';
import { ZoneType } from '@game/shared/types/enums';
import type { PlayerViewState } from '@game/online';

const MAX_DISCARD_SOURCE_ANCHORS = 32;

export interface RecentDiscardSourceAnchor {
  readonly matchId: string;
  readonly rect: BattleAnimationRect;
  readonly capturedAt: number;
}

export function BattleAnimationLayer() {
  const effectsEnabled = useBattleEffectsEnabled();
  const prefersReducedMotion = useReducedMotion();
  const motionConfig = useContext(MotionConfigContext);
  const reduceMotion =
    motionConfig.reducedMotion === 'always' ||
    (motionConfig.reducedMotion !== 'never' && !!prefersReducedMotion);
  const canPresentEffects = useGameStore((s) =>
    canPresentCardEntrance(s.getBattleSurfaceCapabilities())
  );
  const { playerViewState, publicBattleLog, remoteSessionSource, isReadOnly, getCardImagePath } =
    useGameStore(
      useShallow((s) => ({
        playerViewState: s.playerViewState,
        publicBattleLog: s.publicBattleLog,
        remoteSessionSource: s.remoteSession?.source ?? null,
        isReadOnly: s.getBattleSurfaceCapabilities().isReadOnly,
        getCardImagePath: s.getCardImagePath,
      }))
    );
  const { addBattleAnimationOcclusions, removeBattleAnimationOcclusion } = useGameStore(
    useShallow((s) => ({
      addBattleAnimationOcclusions: s.addBattleAnimationOcclusions,
      removeBattleAnimationOcclusion: s.removeBattleAnimationOcclusion,
    }))
  );
  const movementOwners = useGameStore(
    useShallow((s) =>
      s.ui.battleAnimationOcclusions
        .filter((entry) => entry.suppressDefaultMovement)
        .map((entry) => entry.objectId)
    )
  );
  const [events, setEvents] = useState<BattleAnimationEvent[]>([]);
  const [discardPumpGeneration, setDiscardPumpGeneration] = useState(0);
  const previousViewRef = useRef<PlayerViewState | null>(null);
  const previousPublicSeqRef = useRef<number | null>(null);
  const previousAnchorsRef = useRef<BattleAnimationAnchorMaps | null>(null);
  const animationHistory = useRef(createBattleAnimationHistory());
  const [timelineGeneration, setTimelineGeneration] = useState(0);
  const scheduledEventTimeoutsRef = useRef(new Set<number>());
  const activeOcclusionEventIdsRef = useRef(new Set<string>());
  const recoveryEffectTimeoutsRef = useRef(new Set<number>());
  const recoveryEffectOcclusionIdsRef = useRef(new Set<string>());
  const recoveryEffectGenerationRef = useRef(0);
  const viewDiffGenerationRef = useRef(0);
  const discardQueueRef = useRef<PublicDiscardRevealQueueState>(
    createPublicDiscardRevealQueueState()
  );
  const careGateRef = useRef<CareWindowGate | null>(null);
  const choiceRef = useRef<{ view: PlayerViewState; anchor: KotoriChoiceAnchor } | null>(null);
  const activeDiscardEventIdRef = useRef<string | null>(null);
  const visibleDiscardSeatsRef = useRef(new Map<string, BattleAnimationSeat>());
  const pendingRecoveriesRef = useRef<PendingRecoveryPresentation[]>([]);
  const recentDiscardSourceAnchorsRef = useRef(new Map<string, RecentDiscardSourceAnchor>());

  useEffect(() => {
    let released: {
      objectId: string;
      rect: BattleAnimationRect;
      view: PlayerViewState | null;
    } | null = null;
    const refresh = () => {
      // Do not replace the old snapshot with newly committed DOM before its diff.
      if (previousViewRef.current !== useGameStore.getState().playerViewState) return;
      if (released?.view !== previousViewRef.current) released = null;
      const anchors = collectBattleAnimationAnchors();
      const anchor = released && anchors.cards.get(released.objectId);
      previousAnchorsRef.current =
        released && anchor
          ? {
              ...anchors,
              cards: new Map(anchors.cards).set(released.objectId, { ...anchor, ...released.rect }),
            }
          : anchors;
    };
    const onPointerDown = () => {
      released = null;
      refresh();
    };
    const onDragRelease = (event: Event) => {
      const { objectId, rect } = (
        event as CustomEvent<{ objectId: string; rect: BattleAnimationRect }>
      ).detail;
      // Retain the release pose while awaiting the command, including a remote ACK.
      released = { objectId, rect, view: previousViewRef.current };
      refresh();
    };
    const unsubscribe = useGameStore.subscribe((state, previous) => {
      const view = state.playerViewState;
      if (view !== previous.playerViewState) {
        const anchor =
          effectsEnabled && canPresentEffects && !reduceMotion
            ? captureKotoriChoice(previous.playerViewState, view)
            : undefined;
        choiceRef.current = view && anchor ? { view, anchor } : null;
      }
      if (
        state.ui.battleFeedbackEvents !== previous.ui.battleFeedbackEvents &&
        state.ui.battleFeedbackEvents.some(
          (event) =>
            event.tone === 'error' &&
            !previous.ui.battleFeedbackEvents.some((old) => old.id === event.id)
        )
      ) {
        released = null;
        refresh();
      }
    });
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('scroll', refresh, true);
    document.addEventListener('transitionend', refresh);
    window.addEventListener('resize', refresh);
    document.addEventListener(BATTLE_ANIMATION_DRAG_RELEASE, onDragRelease);
    return () => {
      unsubscribe();
      choiceRef.current = null;
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('scroll', refresh, true);
      document.removeEventListener('transitionend', refresh);
      window.removeEventListener('resize', refresh);
      document.removeEventListener(BATTLE_ANIMATION_DRAG_RELEASE, onDragRelease);
    };
  }, [effectsEnabled, canPresentEffects, reduceMotion]);

  useEffect(() => {
    const scheduledEventTimeouts = scheduledEventTimeoutsRef.current;
    const activeOcclusionEventIds = activeOcclusionEventIdsRef.current;

    return () => {
      clearPendingBattleAnimations({
        scheduledEventTimeouts,
        activeOcclusionEventIds,
        removeBattleAnimationOcclusion,
      });
    };
  }, [removeBattleAnimationOcclusion]);

  useLayoutEffect(() => {
    if (effectsEnabled) return;
    if (careGateRef.current) {
      activeOcclusionEventIdsRef.current.delete(careGateRef.current.eventId);
      removeBattleAnimationOcclusion(careGateRef.current.eventId);
      careGateRef.current = null;
    }
    recoveryEffectGenerationRef.current++;
    for (const timeout of recoveryEffectTimeoutsRef.current) {
      window.clearTimeout(timeout);
      scheduledEventTimeoutsRef.current.delete(timeout);
    }
    recoveryEffectTimeoutsRef.current.clear();
    for (const id of recoveryEffectOcclusionIdsRef.current) {
      activeOcclusionEventIdsRef.current.delete(id);
      removeBattleAnimationOcclusion(id);
    }
    recoveryEffectOcclusionIdsRef.current.clear();
    pendingRecoveriesRef.current = [];
    // Cancel optional decorated movement. Base moves, flips and public reveals stay alive.
    setEvents((current) =>
      current.filter(
        (event) => !isEnhancedRecovery(event) && !(event.kind === 'CARD_MOVE' && event.careMovement)
      )
    );
  }, [effectsEnabled, removeBattleAnimationOcclusion]);

  useLayoutEffect(() => {
    const recoveryEffectGeneration = recoveryEffectGenerationRef.current;
    for (const id of recoveryEffectOcclusionIdsRef.current) {
      if (!activeOcclusionEventIdsRef.current.has(id))
        recoveryEffectOcclusionIdsRef.current.delete(id);
    }
    const schedule = (callback: () => void, delay: number, recoveryEffect = false) => {
      const timeout = window.setTimeout(() => {
        scheduledEventTimeoutsRef.current.delete(timeout);
        recoveryEffectTimeoutsRef.current.delete(timeout);
        callback();
      }, delay);
      scheduledEventTimeoutsRef.current.add(timeout);
      if (recoveryEffect) recoveryEffectTimeoutsRef.current.add(timeout);
    };
    const previousViewState = previousViewRef.current;
    const playerViewChanged = previousViewState !== playerViewState;
    const viewDiffGeneration = getNextViewDiffGeneration(
      viewDiffGenerationRef.current,
      playerViewChanged
    );
    viewDiffGenerationRef.current = viewDiffGeneration;
    const previousAnchors = previousAnchorsRef.current;
    const choice =
      choiceRef.current?.view === playerViewState ? choiceRef.current.anchor : undefined;
    choiceRef.current = null;
    const timelineReset = animationHistory.current.sync(
      playerViewState
        ? {
            matchId: playerViewState.match.matchId,
            viewerSeat: playerViewState.match.viewerSeat,
            seq: playerViewState.match.seq,
            presentationEpoch:
              publicBattleLog.matchId === playerViewState.match.matchId
                ? publicBattleLog.presentationEpoch
                : undefined,
            isReadOnly,
          }
        : null
    );
    if (timelineReset) {
      setTimelineGeneration((current) => current + 1);
      recentDiscardSourceAnchorsRef.current.clear();
      careGateRef.current = null;
      activeDiscardEventIdRef.current = null;
      visibleDiscardSeatsRef.current.clear();
      pendingRecoveriesRef.current = [];
      recoveryEffectTimeoutsRef.current.clear();
      recoveryEffectOcclusionIdsRef.current.clear();
      discardQueueRef.current = createPublicDiscardRevealQueueState();
      setEvents([]);
      clearPendingBattleAnimations({
        scheduledEventTimeouts: scheduledEventTimeoutsRef.current,
        activeOcclusionEventIds: activeOcclusionEventIdsRef.current,
        removeBattleAnimationOcclusion,
      });
    }

    if (
      !timelineReset &&
      playerViewChanged &&
      playerViewState &&
      previousViewState &&
      !isReadOnly
    ) {
      prepareBattleAnimationLayoutForViewDiff({
        previousViewState,
        nextViewState: playerViewState,
      });
    }

    // A choice already awaits the player in authority. Only its UI is deferred until
    // the physical payment/return has finished; no extra command, ACK or rule timer.
    // A snapshot and its public watermark arrive together. A later log-only
    // render must not move the lower bound of the next payment past its discard.
    const publicSeq =
      publicBattleLog.matchId === playerViewState?.match.matchId
        ? publicBattleLog.currentPublicSeq
        : null;
    const previousPublicSeq = previousPublicSeqRef.current;
    if (playerViewChanged || timelineReset) previousPublicSeqRef.current = publicSeq;
    const careGate =
      effectsEnabled && canPresentEffects && !timelineReset && playerViewChanged
        ? getCareWindowGate(
            previousViewState,
            playerViewState,
            previousPublicSeq !== null && publicSeq !== null
              ? { fromSeq: previousPublicSeq, toSeq: publicSeq }
              : undefined
          )
        : null;
    const oldGate = careGateRef.current;
    if (
      oldGate &&
      (careGate ||
        playerViewState?.activeEffect?.id !== oldGate.effectId ||
        playerViewState.activeEffect.stepId !== oldGate.stepId)
    ) {
      activeOcclusionEventIdsRef.current.delete(oldGate.eventId);
      removeBattleAnimationOcclusion(oldGate.eventId);
      careGateRef.current = null;
    }
    if (careGate) {
      careGateRef.current = careGate;
      addBattleAnimationOcclusions([
        {
          eventId: careGate.eventId,
          objectId: '',
          effectSurface: { effectId: careGate.effectId, stepId: careGate.stepId },
        },
      ]);
      activeOcclusionEventIdsRef.current.add(careGate.eventId);
      // Missing/backfilled public logs cannot leave an invisible selection indefinitely.
      schedule(() => {
        activeOcclusionEventIdsRef.current.delete(careGate.eventId);
        removeBattleAnimationOcclusion(careGate.eventId);
        if (careGateRef.current?.eventId === careGate.eventId) careGateRef.current = null;
      }, 2500);
    }
    const nextAnchors = collectBattleAnimationAnchors();
    const nextEvents: BattleAnimationEvent[] = [];
    const discardClockNow = getDiscardPresentationMonotonicNow();

    if (
      playerViewChanged &&
      !timelineReset &&
      playerViewState &&
      previousViewState &&
      previousAnchors &&
      !isReadOnly
    ) {
      rememberVisibleDiscardSourceAnchors({
        previousViewState,
        nextViewState: playerViewState,
        previousAnchors,
        anchors: recentDiscardSourceAnchorsRef.current,
        now: discardClockNow,
      });
      nextEvents.push(
        ...animationHistory.current.accept(
          withCareMovementPresentation(
            previousViewState,
            playerViewState,
            withAiRecoveryPresentation(
              previousViewState,
              playerViewState,
              createBattleAnimationEventsFromViewDiff({
                previousViewState,
                nextViewState: playerViewState,
                previousAnchors,
                nextAnchors,
                enableWaitingRoomRevealFallback: remoteSessionSource === 'TUTORIAL',
              }),
              nextAnchors,
              canPresentEffects
            ),
            previousAnchors,
            nextAnchors,
            effectsEnabled && canPresentEffects,
            choice
          )
        )
      );
    }

    if (
      playerViewState &&
      publicBattleLog.matchId === playerViewState.match.matchId &&
      remoteSessionSource !== 'TUTORIAL'
    ) {
      const previousQueue = discardQueueRef.current;
      const shouldResetActivePresentation =
        (isReadOnly && activeDiscardEventIdRef.current !== null) ||
        (previousQueue.matchId !== null &&
          (previousQueue.matchId !== publicBattleLog.matchId ||
            previousQueue.presentationEpoch !== publicBattleLog.presentationEpoch ||
            publicBattleLog.currentPublicSeq < previousQueue.latestPublicSeq));
      const queueInput = {
        matchId: publicBattleLog.matchId,
        presentationEpoch: publicBattleLog.presentationEpoch,
        currentPublicSeq: publicBattleLog.currentPublicSeq,
        publicEvents: publicBattleLog.events,
        now: discardClockNow,
      };
      discardQueueRef.current = updatePublicDiscardRevealQueue(
        isReadOnly ? createPublicDiscardRevealQueueState() : previousQueue,
        queueInput
      );

      if (shouldResetActivePresentation) {
        activeDiscardEventIdRef.current = null;
        visibleDiscardSeatsRef.current.clear();
        pendingRecoveriesRef.current = [];
        setEvents((current) =>
          current.filter((event) => event.kind !== 'DISCARD_PRESENTATION_BATCH')
        );
        clearPendingBattleAnimations({
          scheduledEventTimeouts: scheduledEventTimeoutsRef.current,
          activeOcclusionEventIds: activeOcclusionEventIdsRef.current,
          removeBattleAnimationOcclusion,
        });
      }

      const prunedQueue = pruneExpiredPublicDiscardRevealBatches(
        discardQueueRef.current,
        queueInput.now
      );
      discardQueueRef.current = prunedQueue.state;
      removeDiscardPresentationBatchOcclusions({
        batches: prunedQueue.expiredBatches,
        activeOcclusionEventIds: activeOcclusionEventIdsRef.current,
        removeBattleAnimationOcclusion,
      });

      if (!isReadOnly) {
        addDiscardPresentationBatchOcclusions({
          batches: discardQueueRef.current.queue,
          activeOcclusionEventIds: activeOcclusionEventIdsRef.current,
          addBattleAnimationOcclusions,
        });
      }

      if (
        !isReadOnly &&
        !activeDiscardEventIdRef.current &&
        publicBattleLog.cursorSeq >= publicBattleLog.currentPublicSeq
      ) {
        let pendingBatch = discardQueueRef.current.queue[0];
        let discardEvent: DiscardPresentationBatchEvent | null = null;
        while (pendingBatch && !discardEvent) {
          discardEvent = createPublicDiscardPresentationEvent({
            batch: pendingBatch,
            matchId: playerViewState.match.matchId,
            viewerSeat: playerViewState.match.viewerSeat,
            nextAnchors,
            previousAnchors,
            recentSourceAnchors: recentDiscardSourceAnchorsRef.current,
          });
          if (!discardEvent) {
            const skipped = dequeuePublicDiscardRevealBatch(discardQueueRef.current);
            discardQueueRef.current = skipped.state;
            removeDiscardPresentationBatchOcclusions({
              batches: skipped.batch ? [skipped.batch] : [],
              activeOcclusionEventIds: activeOcclusionEventIdsRef.current,
              removeBattleAnimationOcclusion,
            });
            pendingBatch = discardQueueRef.current.queue[0];
          }
        }
        if (discardEvent) {
          const gate = careGateRef.current;
          if (
            effectsEnabled &&
            gate &&
            pendingBatch &&
            matchesCareDiscardGate(gate, pendingBatch)
          ) {
            discardEvent = {
              ...discardEvent,
              kotoriCare: true,
              kotoriSecSourceId: gate.kotoriSecSourceId,
              careWindowGateId: gate.eventId,
            };
          }
          discardQueueRef.current = dequeuePublicDiscardRevealBatch(discardQueueRef.current).state;
          activeDiscardEventIdRef.current = discardEvent.id;
          nextEvents.push(discardEvent);
        }
      }
    }

    for (const event of nextEvents) {
      if (event.kind === 'DISCARD_PRESENTATION_BATCH') {
        visibleDiscardSeatsRef.current.set(event.id, event.toSeat);
      }
      if (effectsEnabled && event.kind === 'CARD_MOVE' && isRecoveryCardMove(event)) {
        pendingRecoveriesRef.current.push({ event, receivedAt: discardClockNow });
        // The final hand already exists. Hide its destination while the public payment
        // presentation (including late log backfill) still owns the waiting-room pile.
        if (!reduceMotion) {
          // The store keeps the first claim for an event. Reserve an anonymous
          // destination here as well, before the recovery queue starts its flight.
          addBattleAnimationOcclusions([
            {
              eventId: event.id,
              objectId: event.render.objectId,
              anonymousHandSeat: event.anonymousHandSeat,
            },
          ]);
          activeOcclusionEventIdsRef.current.add(event.id);
          recoveryEffectOcclusionIdsRef.current.add(event.id);
        }
        schedule(
          () => {
            setDiscardPumpGeneration((current) => current + 1);
          },
          RECOVERY_PRESENTATION_MAX_WAIT_MS,
          true
        );
      }
    }
    const discardSeats = new Set(visibleDiscardSeatsRef.current.values());
    for (const batch of discardQueueRef.current.queue) discardSeats.add(batch.ownerSeat);
    const recoveryDrain = drainRecoveryPresentations(pendingRecoveriesRef.current, {
      now: discardClockNow,
      publicLogCaughtUp:
        remoteSessionSource === 'TUTORIAL' ||
        (publicBattleLog.matchId === playerViewState?.match.matchId &&
          publicBattleLog.cursorSeq >= publicBattleLog.currentPublicSeq),
      discardSeats,
    });
    pendingRecoveriesRef.current = recoveryDrain.waiting;
    removeOcclusionsForAnimationEvents({
      events: recoveryDrain.expired,
      activeOcclusionEventIds: activeOcclusionEventIdsRef.current,
      removeBattleAnimationOcclusion,
    });
    // Release a batch together so recovery can reverse the same per-seat discard fan.
    nextEvents.splice(
      0,
      nextEvents.length,
      ...nextEvents.filter((event) => !effectsEnabled || !isRecoveryCardMove(event)),
      ...recoveryDrain.ready
    );

    if (nextEvents.length > 0) {
      const scheduledEvents = reduceMotion
        ? nextEvents.map((event) => ({ event, delayMs: 0 }))
        : createSequencedBattleAnimationEvents(nextEvents, effectsEnabled);
      const moveOcclusions = scheduledEvents.flatMap((scheduledEvent) => {
        if (scheduledEvent.event.kind === 'CARD_MOVE') {
          if (reduceMotion) {
            return [];
          }
          return [
            {
              eventId: scheduledEvent.event.id,
              objectId: scheduledEvent.event.render.objectId,
              delayMs: scheduledEvent.delayMs,
              durationMs: getBattleAnimationEventDurationMs(
                scheduledEvent.event,
                false,
                isEnhancedRecovery(scheduledEvent.event)
              ),
              anonymousHandSeat: scheduledEvent.event.anonymousHandSeat,
              recoveryEffect:
                isEnhancedRecovery(scheduledEvent.event) || !!scheduledEvent.event.careMovement,
            },
          ];
        }
        if (scheduledEvent.event.kind === 'DISCARD_PRESENTATION_BATCH') {
          return scheduledEvent.event.cards.map((card) => ({
            eventId: `${scheduledEvent.event.id}:${card.render.objectId}`,
            objectId: card.render.objectId,
            delayMs: scheduledEvent.delayMs,
            durationMs: getBattleAnimationEventDurationMs(
              scheduledEvent.event,
              Boolean(reduceMotion)
            ),
            anonymousHandSeat: undefined,
            recoveryEffect: false,
          }));
        }
        return [];
      });
      addBattleAnimationOcclusions(
        moveOcclusions.map((occlusion) => ({
          eventId: occlusion.eventId,
          objectId: occlusion.objectId,
          anonymousHandSeat: occlusion.anonymousHandSeat,
        }))
      );
      for (const occlusion of moveOcclusions) {
        activeOcclusionEventIdsRef.current.add(occlusion.eventId);
        if (occlusion.recoveryEffect) recoveryEffectOcclusionIdsRef.current.add(occlusion.eventId);
      }
      for (const occlusion of moveOcclusions) {
        schedule(
          () => {
            activeOcclusionEventIdsRef.current.delete(occlusion.eventId);
            recoveryEffectOcclusionIdsRef.current.delete(occlusion.eventId);
            removeBattleAnimationOcclusion(occlusion.eventId);
          },
          occlusion.delayMs + occlusion.durationMs + BATTLE_CARD_MOVE_SETTLE_BUFFER_MS,
          occlusion.recoveryEffect
        );
      }

      const immediateEvents = scheduledEvents
        .filter((scheduledEvent) => scheduledEvent.delayMs === 0)
        .map((scheduledEvent) => scheduledEvent.event);
      if (immediateEvents.length > 0) {
        setEvents((current) => [...current.slice(-12), ...immediateEvents]);
      }

      const delayedEventGroups = groupDelayedEventsByDelay(scheduledEvents);
      for (const [delayMs, delayedEvents] of delayedEventGroups) {
        schedule(
          () => {
            // Recovery targets are measured live. An unrelated command must not swallow a
            // scheduled pickup; leaving the hand cancels it in RecoveryCardMotion instead.
            const eligibleEvents = delayedEvents.filter(
              (event) =>
                (!(
                  isEnhancedRecovery(event) ||
                  (event.kind === 'CARD_MOVE' && event.careMovement)
                ) ||
                  recoveryEffectGenerationRef.current === recoveryEffectGeneration) &&
                (viewDiffGenerationRef.current === viewDiffGeneration || isRecoveryCardMove(event))
            );
            const cancelledEvents = delayedEvents.filter(
              (event) => !eligibleEvents.includes(event)
            );
            if (cancelledEvents.length > 0) {
              removeOcclusionsForAnimationEvents({
                events: cancelledEvents,
                activeOcclusionEventIds: activeOcclusionEventIdsRef.current,
                removeBattleAnimationOcclusion,
              });
            }
            setEvents((current) => [...current.slice(-12), ...eligibleEvents]);
          },
          delayMs,
          delayedEvents.every(
            (event) =>
              isEnhancedRecovery(event) || (event.kind === 'CARD_MOVE' && !!event.careMovement)
          )
        );
      }
    }

    previousViewRef.current = playerViewState;
    previousAnchorsRef.current = nextAnchors;
  }, [
    addBattleAnimationOcclusions,
    discardPumpGeneration,
    canPresentEffects,
    effectsEnabled,
    isReadOnly,
    playerViewState,
    publicBattleLog,
    reduceMotion,
    remoteSessionSource,
    removeBattleAnimationOcclusion,
  ]);

  const removeEvent = (event: BattleAnimationEvent) => {
    if (
      (event.kind === 'CARD_MOVE' || event.kind === 'DISCARD_PRESENTATION_BATCH') &&
      event.careWindowGateId
    ) {
      const gateId = event.careWindowGateId;
      const release = () => {
        activeOcclusionEventIdsRef.current.delete(gateId);
        removeBattleAnimationOcclusion(gateId);
        if (careGateRef.current?.eventId === gateId) careGateRef.current = null;
      };
      if (event.kind === 'DISCARD_PRESENTATION_BATCH') {
        const timer = window.setTimeout(() => {
          scheduledEventTimeoutsRef.current.delete(timer);
          release();
        }, DISCARD_EXIT_DURATION_MS);
        scheduledEventTimeoutsRef.current.add(timer);
      } else release();
    }
    removeOcclusionsForAnimationEvents({
      events: [event],
      activeOcclusionEventIds: activeOcclusionEventIdsRef.current,
      removeBattleAnimationOcclusion,
    });
    setEvents((current) => current.filter((candidate) => candidate.id !== event.id));
    if (event.kind === 'DISCARD_PRESENTATION_BATCH') {
      // AnimatePresence still displays the collecting card during its short exit.
      const timeout = window.setTimeout(() => {
        scheduledEventTimeoutsRef.current.delete(timeout);
        visibleDiscardSeatsRef.current.delete(event.id);
        if (activeDiscardEventIdRef.current === event.id) activeDiscardEventIdRef.current = null;
        setDiscardPumpGeneration((current) => current + 1);
      }, DISCARD_EXIT_DURATION_MS);
      scheduledEventTimeoutsRef.current.add(timeout);
    }
  };

  // A quick choice can start Izumi's replay while the payment is still
  // moving. Let the public discard finish behind the replay at its own pace.
  const behindReplay =
    canPresentEffects &&
    effectsEnabled &&
    !!playerViewState?.match.entrance?.izumiReplay &&
    events.every((event) => event.kind === 'DISCARD_PRESENTATION_BATCH');
  return (
    <div
      data-battle-animation-layer={import.meta.env.DEV || undefined}
      className={`pointer-events-none fixed inset-0 ${behindReplay ? 'z-[58]' : 'z-[96]'}`}
    >
      <AnimatePresence key={timelineGeneration}>
        {events.map((event) => {
          if (event.kind === 'DISCARD_PRESENTATION_BATCH') {
            return (
              <DiscardPresentationBatch
                key={event.id}
                event={event}
                getCardImagePath={getCardImagePath}
                reduceMotion={reduceMotion}
                onDone={() => removeEvent(event)}
              />
            );
          }
          if (event.kind === 'CARD_MOVE') {
            const useHandBack =
              event.render.surface === 'BACK' &&
              (event.careMovement?.kotoriSecSourceId || event.careMovement?.kind === 'AYUMU_DRAW');
            const imagePath =
              (event.render.surface === 'FRONT' ? event.render.imageSrc : undefined) ??
              (event.render.surface === 'FRONT' && event.render.cardCode
                ? getCardImagePath(event.render.cardCode)
                : useHandBack
                  ? '/back.jpg'
                  : getDeckBackUrl());
            const imageAlt = event.render.surface === 'FRONT' ? (event.render.name ?? '') : '';
            return (
              <MovingCard
                key={event.id}
                event={event}
                suppressMovement={
                  movementOwners.includes(event.render.objectId) ||
                  !!playerViewState?.match.entrance?.miraiReturn?.members.some(
                    (m) => m.objectId === event.render.objectId
                  ) ||
                  playerViewState?.match.entrance?.rinaLiveSwap?.liveObjectId ===
                    event.render.objectId
                }
                imagePath={imagePath}
                imageAlt={imageAlt}
                reduceMotion={reduceMotion}
                onDone={() => removeEvent(event)}
              />
            );
          }

          return (
            <PulseFrame
              key={event.id}
              event={event}
              reduceMotion={reduceMotion}
              onDone={() => removeEvent(event)}
            />
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/** Public-log and discard-pump rerenders must not invalidate delayed view-diff animations. */
export function getNextViewDiffGeneration(
  currentGeneration: number,
  playerViewChanged: boolean
): number {
  return playerViewChanged ? currentGeneration + 1 : currentGeneration;
}

/** TTLs use one client monotonic clock and never compare browser time with server timestamps. */
export function getDiscardPresentationMonotonicNow(): number {
  return globalThis.performance?.now() ?? Date.now();
}

function rememberVisibleDiscardSourceAnchors({
  previousViewState,
  nextViewState,
  previousAnchors,
  anchors,
  now,
}: {
  readonly previousViewState: PlayerViewState;
  readonly nextViewState: PlayerViewState;
  readonly previousAnchors: BattleAnimationAnchorMaps;
  readonly anchors: Map<string, RecentDiscardSourceAnchor>;
  readonly now: number;
}): void {
  const previousLocations = collectBattleObjectLocations(previousViewState);
  const nextLocations = collectBattleObjectLocations(nextViewState);
  const viewerSeat = previousViewState.match.viewerSeat;

  for (const [objectId, previousLocation] of previousLocations) {
    const nextLocation = nextLocations.get(objectId);
    const previousObject = previousViewState.objects[objectId];
    if (
      previousLocation.zoneType !== ZoneType.HAND ||
      nextLocation?.zoneType !== ZoneType.WAITING_ROOM ||
      previousObject?.ownerSeat !== viewerSeat
    ) {
      continue;
    }

    const rect =
      previousAnchors.cards.get(objectId) ??
      previousAnchors.zones.get(`seat-${previousObject.ownerSeat}::hand`);
    if (!rect) {
      continue;
    }
    anchors.set(objectId, {
      matchId: previousViewState.match.matchId,
      rect,
      capturedAt: now,
    });
  }

  for (const [objectId, anchor] of anchors) {
    if (
      anchor.matchId !== nextViewState.match.matchId ||
      now - anchor.capturedAt > PUBLIC_DISCARD_REVEAL_MAX_AGE_MS
    ) {
      anchors.delete(objectId);
    }
  }
  while (anchors.size > MAX_DISCARD_SOURCE_ANCHORS) {
    const oldestObjectId = anchors.keys().next().value as string | undefined;
    if (!oldestObjectId) {
      break;
    }
    anchors.delete(oldestObjectId);
  }
}

export function createPublicDiscardPresentationEvent({
  batch,
  matchId,
  viewerSeat,
  nextAnchors,
  previousAnchors,
  recentSourceAnchors,
}: {
  readonly batch: PublicDiscardRevealBatch;
  readonly matchId: string;
  readonly viewerSeat: PlayerViewState['match']['viewerSeat'];
  readonly nextAnchors: BattleAnimationAnchorMaps;
  readonly previousAnchors: BattleAnimationAnchorMaps | null;
  readonly recentSourceAnchors: ReadonlyMap<string, RecentDiscardSourceAnchor>;
}): DiscardPresentationBatchEvent | null {
  const handAnchorKey = `seat-${batch.ownerSeat}::hand`;
  const waitingRoomAnchorKey = `seat-${batch.ownerSeat}::waiting-room`;
  const anonymousHandRect =
    nextAnchors.zones.get(handAnchorKey) ?? previousAnchors?.zones.get(handAnchorKey);
  const waitingRoomRect =
    nextAnchors.zones.get(waitingRoomAnchorKey) ?? previousAnchors?.zones.get(waitingRoomAnchorKey);
  if (!anonymousHandRect || !waitingRoomRect) {
    return null;
  }

  return createDiscardPresentationBatchEvent({
    id: getPublicDiscardPresentationEventId(batch),
    toSeat: batch.ownerSeat,
    toZoneKey: `${batch.ownerSeat}_WAITING_ROOM`,
    toRect: waitingRoomRect,
    cards: batch.cards.map((card) => {
      const recentSourceAnchor = recentSourceAnchors.get(card.publicObjectId);
      const canUseIndividualSource =
        batch.ownerSeat === viewerSeat && recentSourceAnchor?.matchId === matchId;
      return {
        render: {
          objectId: card.publicObjectId,
          cardId: card.publicObjectId.startsWith('obj_')
            ? card.publicObjectId.slice(4)
            : card.publicObjectId,
          fromSurface: batch.ownerSeat === viewerSeat ? 'FRONT' : 'BACK',
          toSurface: 'FRONT',
          surface: 'FRONT',
          cardCode: card.cardCode,
        },
        fromRect:
          canUseIndividualSource && recentSourceAnchor
            ? recentSourceAnchor.rect
            : anonymousHandRect,
      };
    }),
  });
}

export function getPublicDiscardPresentationEventId(batch: PublicDiscardRevealBatch): string {
  return `public-discard:${batch.movementBatchId}`;
}

export function getPublicDiscardPresentationOcclusions(
  batch: PublicDiscardRevealBatch
): readonly { readonly eventId: string; readonly objectId: string }[] {
  const eventId = getPublicDiscardPresentationEventId(batch);
  return batch.cards.map((card) => ({
    eventId: `${eventId}:${card.publicObjectId}`,
    objectId: card.publicObjectId,
  }));
}

function addDiscardPresentationBatchOcclusions({
  batches,
  activeOcclusionEventIds,
  addBattleAnimationOcclusions,
}: {
  readonly batches: readonly PublicDiscardRevealBatch[];
  readonly activeOcclusionEventIds: Set<string>;
  readonly addBattleAnimationOcclusions: (
    occlusions: readonly { readonly eventId: string; readonly objectId: string }[]
  ) => void;
}): void {
  const newOcclusions = batches
    .flatMap(getPublicDiscardPresentationOcclusions)
    .filter((occlusion) => !activeOcclusionEventIds.has(occlusion.eventId));
  if (newOcclusions.length === 0) {
    return;
  }
  addBattleAnimationOcclusions(newOcclusions);
  for (const occlusion of newOcclusions) {
    activeOcclusionEventIds.add(occlusion.eventId);
  }
}

function removeDiscardPresentationBatchOcclusions({
  batches,
  activeOcclusionEventIds,
  removeBattleAnimationOcclusion,
}: {
  readonly batches: readonly PublicDiscardRevealBatch[];
  readonly activeOcclusionEventIds: Set<string>;
  readonly removeBattleAnimationOcclusion: (eventId: string) => void;
}): void {
  for (const occlusion of batches.flatMap(getPublicDiscardPresentationOcclusions)) {
    if (!activeOcclusionEventIds.delete(occlusion.eventId)) {
      continue;
    }
    removeBattleAnimationOcclusion(occlusion.eventId);
  }
}

function clearPendingBattleAnimations({
  scheduledEventTimeouts,
  activeOcclusionEventIds,
  removeBattleAnimationOcclusion,
}: {
  readonly scheduledEventTimeouts: Set<number>;
  readonly activeOcclusionEventIds: Set<string>;
  readonly removeBattleAnimationOcclusion: (eventId: string) => void;
}): void {
  for (const timeout of scheduledEventTimeouts) {
    window.clearTimeout(timeout);
  }
  scheduledEventTimeouts.clear();
  for (const eventId of activeOcclusionEventIds) {
    removeBattleAnimationOcclusion(eventId);
  }
  activeOcclusionEventIds.clear();
}

function groupDelayedEventsByDelay(
  scheduledEvents: readonly ScheduledBattleAnimationEvent[]
): Map<number, BattleAnimationEvent[]> {
  const groups = new Map<number, BattleAnimationEvent[]>();
  for (const scheduledEvent of scheduledEvents) {
    if (scheduledEvent.delayMs <= 0) {
      continue;
    }
    const group = groups.get(scheduledEvent.delayMs);
    if (group) {
      group.push(scheduledEvent.event);
    } else {
      groups.set(scheduledEvent.delayMs, [scheduledEvent.event]);
    }
  }
  return groups;
}

function removeOcclusionsForAnimationEvents({
  events,
  activeOcclusionEventIds,
  removeBattleAnimationOcclusion,
}: {
  readonly events: readonly BattleAnimationEvent[];
  readonly activeOcclusionEventIds: Set<string>;
  readonly removeBattleAnimationOcclusion: (eventId: string) => void;
}): void {
  for (const event of events) {
    for (const eventId of getAnimationOcclusionEventIds(event)) {
      if (!activeOcclusionEventIds.has(eventId)) {
        continue;
      }
      activeOcclusionEventIds.delete(eventId);
      removeBattleAnimationOcclusion(eventId);
    }
  }
}

function getAnimationOcclusionEventIds(event: BattleAnimationEvent): readonly string[] {
  if (event.kind === 'CARD_MOVE') {
    return event.careWindowGateId ? [event.id, event.careWindowGateId] : [event.id];
  }
  if (event.kind === 'DISCARD_PRESENTATION_BATCH') {
    return event.cards.map((card) => `${event.id}:${card.render.objectId}`);
  }
  return [];
}

// The group is assigned only when this event opts into the enhanced recovery.
function isEnhancedRecovery(event: BattleAnimationEvent): boolean {
  return event.kind === 'CARD_MOVE' && isRecoveryCardMove(event) && !!event.recoveryGroup;
}

function MovingCard({
  event,
  imagePath,
  imageAlt,
  reduceMotion,
  suppressMovement,
  onDone,
}: {
  readonly event: Extract<BattleAnimationEvent, { kind: 'CARD_MOVE' }>;
  readonly suppressMovement: boolean;
  readonly imagePath: string;
  readonly imageAlt: string;
  readonly reduceMotion: boolean | null;
  readonly onDone: () => void;
}) {
  const effectsEnabled = useBattleEffectsEnabled();
  const cancelled = !effectsEnabled && (isEnhancedRecovery(event) || !!event.careMovement);
  const finish = useRef(onDone);
  useLayoutEffect(() => {
    finish.current = onDone;
  }, [onDone]);
  useLayoutEffect(() => {
    if (suppressMovement || cancelled) finish.current();
  }, [suppressMovement, cancelled]);
  // Remove the motion child before completing its event, so AnimatePresence cannot
  // keep a second flying card alive for an exit fade under the dedicated presentation.
  if (suppressMovement || cancelled) return null;
  const fromCenter = getRectCenter(event.fromRect);
  const toCenter = getRectCenter(event.toRect);
  const fromRect = normalizeCardMoveRect(event, event.fromRect, 'from');
  const toRect = normalizeCardMoveRect(event, event.toRect, 'to');
  const startRotate = event.fromRect.rotation ?? getCardMoveRotation(event.fromZoneType);
  const endRotate = event.toRect.rotation ?? getCardMoveRotation(event.toZoneType);
  const startWidth = clamp(fromRect.width || toRect.width, 12, 140);
  const startHeight = clamp(fromRect.height || toRect.height, 16, 196);
  // A responsive LIVE print can be larger than the generic flying-card cap.
  const placingLive =
    event.fromZoneType === ZoneType.HAND && event.toZoneType === ZoneType.LIVE_ZONE;
  const endWidth = placingLive ? toRect.width : clamp(toRect.width || fromRect.width, 12, 140);
  const endHeight = placingLive ? toRect.height : clamp(toRect.height || fromRect.height, 16, 196);
  const startLeft = fromCenter.x - startWidth / 2;
  const startTop = fromCenter.y - startHeight / 2;
  const endLeft = toCenter.x - endWidth / 2;
  const endTop = toCenter.y - endHeight / 2;
  const deltaX = endLeft - startLeft;
  const deltaY = endTop - startTop;

  if (reduceMotion) {
    return (
      <PulseFrame
        event={{ id: event.id, kind: 'ZONE_PULSE', rect: event.toRect }}
        reduceMotion={reduceMotion}
        onDone={onDone}
      />
    );
  }

  if (event.careMovement && effectsEnabled) {
    return <CareCardFlight event={event} imagePath={imagePath} onDone={onDone} />;
  }
  if (isEnhancedRecovery(event)) {
    return event.aiInvitation ? (
      <AiInvitationMotion event={event} onDone={onDone} />
    ) : (
      <RecoveryCardMotion event={event} imagePath={imagePath} onDone={onDone} />
    );
  }

  return (
    <motion.div
      data-battle-card-move={event.render.objectId}
      data-battle-card-move-target={JSON.stringify(event.toRect)}
      data-battle-member-entry={
        import.meta.env.DEV &&
        event.fromZoneType === ZoneType.HAND &&
        event.toZoneType === ZoneType.MEMBER_SLOT
          ? true
          : undefined
      }
      className="fixed overflow-hidden rounded-lg border border-[color:color-mix(in_srgb,var(--border-default)_82%,white)] bg-[var(--bg-overlay)] shadow-[0_10px_28px_rgba(0,0,0,0.34),0_1px_0_rgba(255,255,255,0.08)_inset]"
      style={{
        width: startWidth,
        height: startHeight,
        left: startLeft,
        top: startTop,
        transformOrigin: 'center center',
        willChange: 'transform, opacity',
      }}
      initial={{ opacity: 0.92, x: 0, y: 0, rotate: startRotate, scale: 0.985 }}
      animate={{
        x: deltaX,
        y: deltaY,
        rotate: endRotate,
        width: endWidth,
        height: endHeight,
        opacity: 1,
        scale: 1,
      }}
      exit={{ opacity: 0, scale: 0.995, transition: { duration: 0.05 } }}
      transition={{
        duration: BATTLE_CARD_MOVE_DURATION_MS / 1000,
        ease: event.toZoneType === ZoneType.HAND ? [0.4, 0, 0.2, 1] : [0.22, 1, 0.36, 1],
      }}
      onAnimationComplete={onDone}
    >
      <img
        src={imagePath}
        alt={imageAlt}
        className="h-full w-full object-cover"
        draggable={false}
      />
    </motion.div>
  );
}

export function DiscardPresentationBatch({
  event,
  getCardImagePath,
  reduceMotion,
  onDone,
  timeScale = 1,
  holdAt,
}: {
  readonly event: DiscardPresentationBatchEvent;
  readonly getCardImagePath: (cardCode: string) => string;
  readonly reduceMotion: boolean | null;
  readonly onDone: () => void;
  readonly timeScale?: number;
  readonly holdAt?: number;
}) {
  const effectsEnabled = useBattleEffectsEnabled();
  const [presentationStartedAt] = useState(getDiscardPresentationMonotonicNow);
  const revealAt =
    presentationStartedAt +
    (reduceMotion
      ? DISCARD_PRESENTATION_REDUCED_MOTION_FADE_MS
      : WAITING_ROOM_REVEAL_MOVE_DURATION_MS);
  const viewportWidth = typeof window === 'undefined' ? 1280 : window.innerWidth;
  const viewportHeight = typeof window === 'undefined' ? 720 : window.innerHeight;
  const batchLayout = getDiscardPresentationBatchLayout({
    count: event.cards.length,
    toRect: event.toRect,
    toSeat: event.toSeat,
    viewportWidth,
    viewportHeight,
  });
  const kotori =
    event.kotoriCare && effectsEnabled && !reduceMotion && batchLayout.mode === 'SINGLE'
      ? event.kotoriSecSourceId
      : undefined;
  const layout = kotori
    ? getKotoriRibbonLayout(batchLayout, viewportWidth, viewportHeight)
    : batchLayout;
  const toRect = normalizePortraitCardRect(event.toRect);
  const labelTop = clamp(
    layout.bounds.top >= 34 ? layout.bounds.top - 26 : layout.bounds.top + 4,
    8,
    Math.max(8, viewportHeight - 28)
  );

  if (reduceMotion) {
    const fadeTime =
      DISCARD_PRESENTATION_REDUCED_MOTION_FADE_MS / DISCARD_PRESENTATION_REDUCED_MOTION_DURATION_MS;
    return (
      <motion.div
        data-discard-presentation={event.id}
        data-discard-reveal-at={revealAt}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: holdAt === undefined ? [0, 1, 1, 0] : 1 }}
        transition={{
          duration: DISCARD_PRESENTATION_REDUCED_MOTION_DURATION_MS / 1000 / timeScale,
          times: [0, fadeTime, 1 - fadeTime, 1],
          ease: 'linear',
        }}
        onAnimationComplete={holdAt === undefined ? onDone : undefined}
      >
        <DiscardPresentationLabel
          count={event.cards.length}
          left={layout.bounds.left + layout.bounds.width / 2}
          top={labelTop}
        />
        {event.cards.map((card, index) => {
          const cardLayout = layout.cards[index];
          if (!cardLayout) return null;
          return (
            <DiscardPresentationCardFace
              key={card.render.objectId}
              render={card.render}
              imagePath={resolveDiscardPresentationImagePath(card.render, getCardImagePath)}
              rect={cardLayout}
              rotation={cardLayout.rotation}
            />
          );
        })}
      </motion.div>
    );
  }

  return (
    <div
      data-discard-presentation={event.id}
      data-discard-reveal-at={revealAt}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0"
    >
      <motion.div
        className="fixed"
        style={{ left: layout.bounds.left + layout.bounds.width / 2, top: labelTop }}
        initial={{ opacity: 0, y: 2 }}
        animate={{ opacity: [0, 1, 1, 0], y: [2, 0, 0, -1] }}
        transition={{
          duration: WAITING_ROOM_REVEAL_DURATION_MS / 1000 / timeScale,
          times: WAITING_ROOM_CARD_TIMES,
          ease: 'linear',
        }}
      >
        <DiscardPresentationLabel count={event.cards.length} />
      </motion.div>
      {event.cards.map((card, index) => {
        const revealRect = layout.cards[index];
        if (!revealRect) return null;
        const fromRect = normalizePortraitCardRect(card.fromRect);
        const fromCenter = getRectCenter(fromRect);
        const toCenter = getRectCenter(toRect);
        const startWidth = clamp(fromRect.width || revealRect.width, 12, 140);
        const startHeight = clamp(fromRect.height || revealRect.height, 16, 196);
        const endWidth = clamp(toRect.width || revealRect.width, 12, 140);
        const endHeight = clamp(toRect.height || revealRect.height, 16, 196);
        const startLeft = fromCenter.x - startWidth / 2;
        const startTop = fromCenter.y - startHeight / 2;
        const endLeft = toCenter.x - endWidth / 2;
        const endTop = toCenter.y - endHeight / 2;

        const fromPose = {
          left: startLeft,
          top: startTop,
          width: startWidth,
          height: startHeight,
          rotation: card.fromRect.rotation ?? 0,
        };
        const toPose = {
          left: endLeft,
          top: endTop,
          width: endWidth,
          height: endHeight,
          rotation: 0,
        };
        const held =
          holdAt === undefined
            ? null
            : sampleWaitingRoomCardPose(fromPose, revealRect, toPose, holdAt);
        return (
          <motion.div
            key={card.render.objectId}
            data-discard-presentation-object-id={card.render.objectId}
            className={cn(
              WAITING_ROOM_CARD_CLASS_NAME,
              event.kotoriCare && effectsEnabled && 'care-kotori-discard'
            )}
            style={{
              width: startWidth,
              height: startHeight,
              left: startLeft,
              top: startTop,
              transformOrigin: 'center center',
              willChange: 'transform, width, height, opacity',
            }}
            initial={
              held ? false : { opacity: 0.94, x: 0, y: 0, rotate: card.fromRect.rotation ?? 0 }
            }
            animate={
              held
                ? { ...held, rotate: held.rotation, opacity: 1, scale: 1 }
                : {
                    ...getWaitingRoomCardKeyframes(
                      {
                        left: startLeft,
                        top: startTop,
                        width: startWidth,
                        height: startHeight,
                        rotation: card.fromRect.rotation ?? 0,
                      },
                      revealRect,
                      {
                        left: endLeft,
                        top: endTop,
                        width: endWidth,
                        height: endHeight,
                        rotation: 0,
                      }
                    ),
                    opacity: [0.94, 1, 1, 1],
                    scale: [0.985, 1, 1, 1],
                  }
            }
            exit={{
              opacity: 0,
              scale: 0.995,
              transition: { duration: DISCARD_EXIT_DURATION_MS / 1000 },
            }}
            transition={{
              duration: WAITING_ROOM_REVEAL_DURATION_MS / 1000 / timeScale,
              times: WAITING_ROOM_CARD_TIMES,
              ease: [...WAITING_ROOM_CARD_EASING],
            }}
            onAnimationComplete={index === 0 && holdAt === undefined ? onDone : undefined}
          >
            <img
              src={resolveDiscardPresentationImagePath(card.render, getCardImagePath)}
              alt=""
              className="h-full w-full object-cover"
              draggable={false}
            />
            {kotori ? (
              <KotoriRibbon
                sourceId={kotori}
                kind="KOTORI_DISCARD"
                duration={WAITING_ROOM_REVEAL_DURATION_MS}
                timeScale={timeScale}
                holdAt={holdAt}
              />
            ) : (
              event.kotoriCare &&
              effectsEnabled && (
                <CareCardTrim
                  kind="KOTORI_DISCARD"
                  discardDuration={WAITING_ROOM_REVEAL_DURATION_MS}
                  timeScale={timeScale}
                  holdAt={holdAt}
                />
              )
            )}
          </motion.div>
        );
      })}
    </div>
  );
}

function DiscardPresentationLabel({
  count,
  left,
  top,
}: {
  readonly count: number;
  readonly left?: number;
  readonly top?: number;
}) {
  return (
    <div
      className={cn(
        '-translate-x-1/2 whitespace-nowrap rounded-full border border-[color:color-mix(in_srgb,var(--border-default)_82%,white)] bg-[color:color-mix(in_srgb,var(--bg-overlay)_90%,transparent)] px-2 py-1 text-[10px] font-semibold leading-none text-[var(--text-primary)] shadow-[0_6px_18px_rgba(0,0,0,0.3)] backdrop-blur-md',
        left !== undefined && top !== undefined && 'fixed'
      )}
      style={{ left, top }}
    >
      放置入休息室 ×{count}
    </div>
  );
}

function DiscardPresentationCardFace({
  render,
  imagePath,
  rect,
  rotation,
}: {
  readonly render: BattleAnimationCardRender;
  readonly imagePath: string;
  readonly rect: BattleAnimationRect;
  readonly rotation: number;
}) {
  return (
    <div
      data-discard-presentation-object-id={render.objectId}
      className={WAITING_ROOM_CARD_CLASS_NAME}
      style={{
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        transform: `rotate(${rotation}deg)`,
      }}
    >
      <img src={imagePath} alt="" className="h-full w-full object-cover" draggable={false} />
    </div>
  );
}

function resolveDiscardPresentationImagePath(
  render: BattleAnimationCardRender,
  getCardImagePath: (cardCode: string) => string
): string {
  return (
    render.imageSrc ?? (render.cardCode ? getCardImagePath(render.cardCode) : getDeckBackUrl())
  );
}

function PulseFrame({
  event,
  reduceMotion,
  onDone,
}: {
  readonly event: Exclude<
    BattleAnimationEvent,
    { kind: 'CARD_MOVE' } | { kind: 'DISCARD_PRESENTATION_BATCH' }
  >;
  readonly reduceMotion: boolean | null;
  readonly onDone: () => void;
}) {
  const rect = event.rect;
  const isOrientation = event.kind === 'ORIENTATION_CHANGE';
  const isFlip = event.kind === 'CARD_FLIP';
  // A turning member changes its angle throughout the pulse. Mount the light
  // on the print so it follows that turn, even during a rapid second tap.
  const id = isOrientation ? event.objectId : isFlip ? event.render.objectId : null;
  const face =
    import.meta.env.DEV && rect.frame && id
      ? document.querySelector<HTMLElement>(
          `.cloud-stage .battle-card-slot [data-card-surface][data-object-id="${CSS.escape(id)}"]`
        )
      : null;
  const pulse = (
    <motion.div
      data-battle-state-feedback={event.kind}
      className={cn(
        face
          ? 'absolute inset-0 z-50 pointer-events-none rounded-[inherit] border'
          : 'fixed rounded-lg border',
        isOrientation &&
          'border-indigo-200/80 bg-indigo-400/10 shadow-[0_0_18px_rgba(129,140,248,0.4)]',
        isFlip && 'border-amber-200/80 bg-amber-400/10 shadow-[0_0_18px_rgba(251,191,36,0.42)]',
        event.kind === 'ZONE_PULSE' &&
          'border-emerald-200/70 bg-emerald-400/10 shadow-[0_0_18px_rgba(52,211,153,0.32)]'
      )}
      style={{
        ...(face
          ? undefined
          : (rect.frame?.style ?? {
              left: rect.left,
              top: rect.top,
              width: Math.max(rect.width, 32),
              height: Math.max(rect.height, 24),
            })),
        willChange: 'transform, opacity',
      }}
      transformTemplate={face ? undefined : frameTransform(rect.frame)}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
      animate={
        reduceMotion ? { opacity: 0.8 } : { opacity: [0.15, 0.9, 0], scale: [0.96, 1.06, 1] }
      }
      exit={{ opacity: 0 }}
      transition={{ duration: (reduceMotion ? 120 : BATTLE_PULSE_DURATION_MS) / 1000 }}
      onAnimationComplete={onDone}
    />
  );
  return face ? createPortal(pulse, face) : pulse;
}

function getRectCenter(rect: BattleAnimationRect): { readonly x: number; readonly y: number } {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeCardMoveRect(
  event: Extract<BattleAnimationEvent, { kind: 'CARD_MOVE' }>,
  rect: BattleAnimationRect,
  side: 'from' | 'to'
): BattleAnimationRect {
  if (rect.width <= 0 || rect.height <= 0) {
    return rect;
  }

  const zoneType = side === 'from' ? event.fromZoneType : event.toZoneType;
  if (isHorizontalCardZone(zoneType)) {
    return normalizeHorizontalCardRect(rect);
  }

  const isDeckHandMove =
    (event.fromZoneType === ZoneType.MAIN_DECK && event.toZoneType === ZoneType.HAND) ||
    (event.fromZoneType === ZoneType.ENERGY_DECK && event.toZoneType === ZoneType.HAND) ||
    (event.fromZoneType === ZoneType.HAND && event.toZoneType === ZoneType.MAIN_DECK) ||
    (event.fromZoneType === ZoneType.HAND && event.toZoneType === ZoneType.ENERGY_DECK);
  if (!isDeckHandMove) {
    return rect;
  }

  return normalizePortraitCardRect(rect);
}

function normalizePortraitCardRect(rect: BattleAnimationRect): BattleAnimationRect {
  const center = getRectCenter(rect);
  const cardAspect = 5 / 7;
  let width = rect.width;
  let height = width / cardAspect;
  if (height > rect.height) {
    height = rect.height;
    width = height * cardAspect;
  }

  return {
    left: center.x - width / 2,
    top: center.y - height / 2,
    width,
    height,
  };
}

function normalizeHorizontalCardRect(rect: BattleAnimationRect): BattleAnimationRect {
  const center = getRectCenter(rect);
  const portraitRect = normalizePortraitCardRect({
    left: center.x - rect.height / 2,
    top: center.y - rect.width / 2,
    width: rect.height,
    height: rect.width,
  });

  return {
    left: center.x - portraitRect.width / 2,
    top: center.y - portraitRect.height / 2,
    width: portraitRect.width,
    height: portraitRect.height,
  };
}

function getCardMoveRotation(zoneType: string): number {
  return isHorizontalCardZone(zoneType) ? -90 : 0;
}

function isHorizontalCardZone(zoneType: string): boolean {
  return zoneType === ZoneType.LIVE_ZONE || zoneType === ZoneType.SUCCESS_ZONE;
}
