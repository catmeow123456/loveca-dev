import {
  getMemberBonusPlayer,
  projectSolitaireBonus,
} from '../application/solitaire-member-bonus.js';
import { isDarkColumnLockActive } from '../domain/hextech/suppression.js';
import {
  getDarkLockedColumns,
  getDarkLiveSlotGrayRequirementIncreases,
  isFirstLiveSlotMuted,
  isCardAbilitySuppressedByDarkHextech,
} from '../domain/hextech/suppression.js';
import { getDarkHextechUsage } from '../application/hextech/dark-abilities.js';
import { GameCommandType } from '../application/game-commands.js';
import { getHextechDefinition } from '../domain/hextech/catalog.js';
import { getHextechActivation, getHextechSearch } from '../application/hextech/abilities.js';
import { getPlayerById, getCardById } from '../domain/entities/game.js';
import { isShizukuSec } from '../shared/card-entrance.js';
import {
  N_BP7_003_ACTIVATED_MILL_FIVE_STACK_MEMBER_COPY_PRINTED_HEARTS_ABILITY_ID,
  HS_BP9_009_CONTINUOUS_BELOW_HASUNOSORA_HOST_BLADE_ABILITY_ID as HIME_SUPPORT,
  HS_BP9_011_CONTINUOUS_THREE_MEMBERS_BELOW_ABILITY_ID as IZUMI_TRIO,
} from '../application/card-effects/ability-ids.js';
import {
  MAIN_PHASE_ACTIVE_PLAYER_COMMAND_TYPES,
  OWN_DESK_FREE_DRAG_COMMAND_TYPES,
  isOwnDeskFreeDragCommand,
  isOwnDeskFreeDragWindow,
  PERFORMANCE_LIVE_START_COMMAND_TYPES,
  RESULT_SUCCESS_EFFECT_COMMAND_TYPES,
  PERFORMANCE_SUCCESS_INTERACTION_COMMAND_TYPES,
  isResultSuccessEffectSubPhase,
} from '../application/command-availability.js';
import {
  getManualOperationMode,
  getManualOperationModeSwitchBlockedReason,
} from '../application/manual-operation-mode.js';
import { isPlayerCommandAllowedByPolicy } from '../application/player-command-policy.js';
import { getActivatedAbilityUiConfigs } from '../application/card-effects/runtime/activated-ability-ui.js';
import { hasRemainingLimitedActivatedAbilityForStageMember } from '../application/card-effects/runtime/limited-activated-ability-status.js';
import { getCurrentTemporaryOnEnterAbilityGrants } from '../application/card-effects/runtime/temporary-on-enter-ability-grants.js';
import { getMemberPlayOptionsByHandCardId } from '../application/member-play-options.js';
import { queryNormalMemberPlay } from '../application/normal-member-play.js';
import { selectRevealedCheerCardIds } from '../application/effects/cheer-selection.js';
import { getSpecialMemberPlayPendingUiConfig } from '../application/special-member-play-procedures.js';
import { CardAbilitySourceZone } from '../application/card-effects/ability-definition-types.js';
import {
  getLiveSetCardIdsForPlayer,
  hasPendingAbilityOrChoice,
  type GameState,
  type LiveModifierState,
} from '../domain/entities/game.js';
import type { PlayerState } from '../domain/entities/player.js';
import type {
  BaseZoneState,
  MemberSlotZoneState,
  StatefulZoneState,
} from '../domain/entities/zone.js';
import type { CardInstance, HeartRequirement } from '../domain/entities/card.js';
import { isLiveCardData, isMemberCardData } from '../domain/entities/card.js';
import {
  EffectWindowType,
  OrientationState,
  FaceState,
  GameMode,
  GamePhase,
  HeartColor,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../shared/types/enums.js';
import { isPlayerActive } from '../shared/phase-config/index.js';
import {
  collectLiveModifiers,
  getCheerCardBladeHeartResolution,
  getLatestMemberOriginalHeartReplacementModifier,
  getMemberEffectiveBladeCount,
  getMemberEffectiveHeartIcons,
  getMemberHeartContributionLifecycleId,
  getPlayerLiveScoreModifier,
  projectLiveModifierCompatibility,
} from '../domain/rules/live-modifiers.js';
import {
  countDistinctMemberEffectiveCostsBelowSourceMember,
  getMemberEffectiveCost,
} from '../domain/rules/member-effective-cost.js';
import { cardCodeMatchesBase } from '../shared/utils/card-code.js';
import { hasIzumiOpponentWaitProtection } from '../domain/rules/member-wait-protections.js';
import { hasKotoriWaitingMuseRelayBonus } from '../domain/rules/cost-calculator.js';
import { getStageMemberActivatedAbilityProhibitionForView } from '../application/card-effects/runtime/activated-ability-prohibition-status.js';
import {
  canLiveCardEnterSuccessZone,
  getCurrentSuccessLiveSettlementPlayerId,
  getSuccessLiveSelectionCandidateIds,
  hasPendingSuccessLiveSelection,
  haveAllSuccessLiveSettlementsCompleted,
} from '../domain/rules/success-live-placement.js';
import { isActiveEffectControlledInspection } from '../domain/rules/inspection-control.js';
import type {
  LiveResultViewState,
  MatchViewState,
  PermissionViewState,
  PlayerViewState,
  Seat,
  UiHintViewState,
  ViewCardObject,
  ViewCommandHint,
  ViewCommandScope,
  ViewFrontCardInfo,
  ViewHeartRequirement,
  ViewMemberModifierDelta,
  ViewWindowState,
  ViewZoneKey,
  ViewZoneState,
} from './types.js';
import {
  getProjectedFaceState,
  getViewerSurfaceForCard,
  getZoneOrderedForViewer,
  isZoneOccupancyVisibleToViewer,
} from './visibility.js';
import { createBlindCardSelectionToken } from '../shared/utils/blind-card-selection.js';
import { collectEntranceAssetIds } from '../shared/card-entrance.js';

interface ProjectPlayerViewStateOptions {
  readonly spectator?: boolean;
  readonly seq?: number;
  readonly gameMode?: GameMode;
  readonly now?: number;
  readonly allowRulesModeSuccessLiveSkip?: boolean;
  readonly allowLocalDebugMemberBonuses?: boolean;
}

type VisibleSurface = Extract<ViewCardObject['surface'], 'BACK' | 'FRONT'>;
type WindowDescriptor = Omit<ViewWindowState, 'status'>;

interface ActiveEffectCardSelectionProjection {
  readonly selectableObjectIds?: readonly string[];
  readonly selectableObjectsFaceDown?: boolean;
  readonly selectableObjectMode?: 'SINGLE' | 'ORDERED_MULTI';
  readonly minSelectableObjects?: number;
  readonly maxSelectableObjects?: number;
  readonly autoSubmitSingleSelection?: boolean;
  readonly selectionLabel?: string;
  readonly confirmSelectionLabel?: string;
  readonly canSkipSelection?: boolean;
  readonly skipSelectionLabel?: string;
}

interface BaseZoneProjectionSpec {
  readonly key: string;
  readonly getZone: (player: PlayerState) => BaseZoneState;
}

interface StatefulZoneProjectionSpec {
  readonly key: string;
  readonly getZone: (player: PlayerState) => StatefulZoneState;
}

const PRIVATE_ZONE_SPECS: readonly BaseZoneProjectionSpec[] = [
  { key: 'HAND', getZone: (player) => player.hand },
  { key: 'MAIN_DECK', getZone: (player) => player.mainDeck },
  { key: 'ENERGY_DECK', getZone: (player) => player.energyDeck },
];

const PUBLIC_BASE_ZONE_SPECS: readonly BaseZoneProjectionSpec[] = [
  { key: 'SUCCESS_ZONE', getZone: (player) => player.successZone },
  { key: 'WAITING_ROOM', getZone: (player) => player.waitingRoom },
];

const PUBLIC_STATEFUL_ZONE_SPECS: readonly StatefulZoneProjectionSpec[] = [
  { key: 'ENERGY_ZONE', getZone: (player) => player.energyZone },
  { key: 'LIVE_ZONE', getZone: (player) => player.liveZone },
  { key: 'EXILE_ZONE', getZone: (player) => player.exileZone },
];

export function getSeatByPlayerIndex(playerIndex: number): Seat {
  return playerIndex === 0 ? 'FIRST' : 'SECOND';
}

export function getSeatForPlayer(game: GameState, playerId: string): Seat | null {
  const playerIndex = game.players.findIndex((player) => player.id === playerId);
  if (playerIndex === -1) {
    return null;
  }
  return getSeatByPlayerIndex(playerIndex);
}

export function getPlayerIdForSeat(game: GameState, seat: Seat): string {
  return seat === 'FIRST' ? game.players[0].id : game.players[1].id;
}

export function createPublicObjectId(instanceId: string): string {
  return `obj_${instanceId}`;
}

function createOwnedViewZoneKey(seat: Seat, suffix: string): ViewZoneKey {
  return `${seat}_${suffix}` as ViewZoneKey;
}

const BLOCKED_DURING_INSPECTION_COMMAND_TYPES: readonly GameCommandType[] = [
  GameCommandType.END_PHASE,
  GameCommandType.CONFIRM_STEP,
  GameCommandType.CONFIRM_EFFECT_STEP,
  GameCommandType.CONFIRM_PERFORMANCE_OUTCOME,
  GameCommandType.SUBMIT_JUDGMENT,
  GameCommandType.SUBMIT_SCORE,
  GameCommandType.SELECT_SUCCESS_LIVE,
];

const ACTIVE_EFFECT_INSPECTION_COMMAND_TYPES = new Set<GameCommandType>([
  GameCommandType.OPEN_INSPECTION,
  GameCommandType.REVEAL_INSPECTED_CARD,
  GameCommandType.MOVE_INSPECTED_CARD_TO_TOP,
  GameCommandType.MOVE_INSPECTED_CARD_TO_BOTTOM,
  GameCommandType.MOVE_INSPECTED_CARD_TO_ZONE,
  GameCommandType.MOVE_CARD_TO_INSPECTION,
  GameCommandType.REORDER_INSPECTED_CARD,
  GameCommandType.FINISH_INSPECTION_WITH_ARRANGEMENT,
  GameCommandType.FINISH_INSPECTION,
]);

function buildWindowDescriptor(game: GameState): WindowDescriptor | null {
  const waitingSeat =
    game.waitingPlayerId !== null ? getSeatForPlayer(game, game.waitingPlayerId) : null;
  const activeSeat = getSeatByPlayerIndex(game.activePlayerIndex);
  const winnerSeats = game.liveResolution.liveWinnerIds
    .map((playerId) => getSeatForPlayer(game, playerId))
    .filter((seat): seat is Seat => seat !== null);

  if (game.inspectionContext) {
    const inspectionSeat = getSeatForPlayer(
      game,
      game.inspectionContext.viewerPlayerId ?? game.inspectionContext.ownerPlayerId
    );
    return {
      windowType: 'INSPECTION',
      actingSeat: inspectionSeat,
      waitingSeats: inspectionSeat ? [inspectionSeat] : [],
      context: {
        sourceZone: game.inspectionContext.sourceZone,
        activeEffectId: game.activeEffect?.id,
      },
    };
  }

  if (game.waitingForInput) {
    return {
      windowType: 'SHARED_CONFIRM',
      actingSeat: activeSeat,
      waitingSeats: waitingSeat ? [waitingSeat] : [],
    };
  }

  if (
    game.currentPhase === GamePhase.MULLIGAN_PHASE ||
    game.currentPhase === GamePhase.LIVE_SET_PHASE ||
    game.currentSubPhase === SubPhase.RESULT_SCORE_CONFIRM
  ) {
    return {
      windowType: 'SIMULTANEOUS_COMMIT',
      actingSeat: activeSeat,
      waitingSeats: waitingSeat ? [waitingSeat] : [],
    };
  }

  if (game.currentSubPhase === SubPhase.RESULT_ANIMATION) {
    return {
      windowType: 'RESULT_ANIMATION',
      actingSeat: activeSeat,
      waitingSeats: waitingSeat ? [waitingSeat] : [],
      context: {
        winnerSeats,
      },
    };
  }

  if (game.currentSubPhase === SubPhase.RESULT_SETTLEMENT) {
    const currentSettlementPlayerId = getCurrentSuccessLiveSettlementPlayerId(game);
    const currentSettlementSeat =
      currentSettlementPlayerId !== null ? getSeatForPlayer(game, currentSettlementPlayerId) : null;
    return {
      windowType: currentSettlementSeat ? 'SERIAL_PRIORITY' : 'SIMULTANEOUS_COMMIT',
      actingSeat: currentSettlementSeat ?? activeSeat,
      waitingSeats: currentSettlementSeat ? [currentSettlementSeat] : winnerSeats,
      context: {
        winnerSeats,
        successLiveSelection:
          currentSettlementPlayerId !== null
            ? {
                waitingSeat: currentSettlementSeat,
                candidateObjectIds: getSuccessLiveSelectionCandidateIds(
                  game,
                  currentSettlementPlayerId
                ).map(createPublicObjectId),
              }
            : null,
      },
    };
  }

  if (game.currentSubPhase === SubPhase.PERFORMANCE_JUDGMENT) {
    return {
      windowType: 'SERIAL_PRIORITY',
      actingSeat: activeSeat,
      waitingSeats: waitingSeat ? [waitingSeat] : [],
    };
  }

  if (isResultSuccessEffectSubPhase(game.currentSubPhase)) {
    return {
      windowType: 'SERIAL_PRIORITY',
      actingSeat: activeSeat,
      waitingSeats: waitingSeat ? [waitingSeat] : [],
    };
  }

  if (game.effectWindowType !== EffectWindowType.NONE) {
    return {
      windowType: 'SERIAL_PRIORITY',
      actingSeat: activeSeat,
      waitingSeats: waitingSeat ? [waitingSeat] : [],
      context: {
        effectWindowType: game.effectWindowType,
      },
    };
  }

  return null;
}

export function buildViewWindowState(game: GameState): ViewWindowState | null {
  const descriptor = buildWindowDescriptor(game);
  return descriptor ? { ...descriptor, status: 'OPENED' } : null;
}

export function getWindowSignature(window: ViewWindowState | null): string {
  if (!window) {
    return 'NONE';
  }

  return JSON.stringify({
    windowType: window.windowType,
    actingSeat: window.actingSeat ?? null,
    waitingSeats: [...window.waitingSeats],
    context: window.context ?? null,
  });
}

export function projectPlayerViewState(
  game: GameState,
  viewerPlayerId: string,
  options: ProjectPlayerViewStateOptions = {}
): PlayerViewState {
  const viewerSeat = getSeatForPlayer(game, viewerPlayerId);
  if (!viewerSeat) {
    throw new Error(`Unknown player for projection: ${viewerPlayerId}`);
  }

  const activeSeat = getSeatByPlayerIndex(game.activePlayerIndex);
  const firstSeat = getSeatByPlayerIndex(game.firstPlayerIndex);
  const manualOperationSwitchBlockedReason = getManualOperationModeSwitchBlockedReason(game);
  const bonusPlayer = getMemberBonusPlayer(
    game,
    viewerPlayerId,
    options.gameMode,
    options.allowLocalDebugMemberBonuses
  );
  const match: MatchViewState = {
    ...(bonusPlayer ? { solitaireBonus: projectSolitaireBonus(game, bonusPlayer) } : {}),
    matchId: game.gameId,
    rulesetId: game.rulesetId,
    ...(game.hextech
      ? {
          hextech: {
            rulesVersion: game.hextech.rulesVersion,
            restrictions: game.players.map((player) => ({
              seat: getSeatForPlayer(game, player.id)!,
              lockedColumns: getDarkLockedColumns(game, player.id),
              firstLiveSlotMuted: isFirstLiveSlotMuted(game, player.id),
              liveSlotGrayRequirementIncreases: getDarkLiveSlotGrayRequirementIncreases(
                game,
                player.id
              ),
            })),
            ...buildHextechAbilityView(game, viewerPlayerId),
            ...(!game.isEnded && game.hextech.draft?.pending
              ? {
                  selection: buildHextechSelectionView(game, viewerPlayerId),
                }
              : {}),
            owned: game.hextech.owned.map((owned) => {
              const definition = getHextechDefinition(owned.definitionId)!;
              return {
                instanceId: owned.instanceId,
                definitionId: owned.definitionId,
                ownerSeat: getSeatForPlayer(game, owned.playerId)!,
                name: definition.name,
                rarity: definition.rarity,
                rulesText: definition.rulesText,
                acquiredTurn: owned.acquiredTurn,
                ...(definition.effect.kind === 'DARK'
                  ? {
                      statusText: darkHextechStatus(
                        game,
                        owned.playerId,
                        owned.instanceId,
                        definition.effect.effect
                      ),
                    }
                  : {}),
                ...(definition.activation
                  ? {
                      usage: {
                        limit: definition.activation.limit,
                        sharedTimings: definition.activation.timings.length > 1,
                        used: getDarkHextechUsage(game, owned.instanceId)?.used ?? false,
                      },
                    }
                  : {}),
              };
            }),
          },
        }
      : {}),
    viewerSeat,
    participants: {
      FIRST: { id: game.players[0].id, name: game.players[0].name },
      SECOND: { id: game.players[1].id, name: game.players[1].name },
    },
    turnCount: game.turnCount,
    phase: game.currentPhase,
    subPhase: game.currentSubPhase,
    firstSeat,
    activeSeat,
    prioritySeat:
      game.waitingPlayerId !== null ? getSeatForPlayer(game, game.waitingPlayerId) : activeSeat,
    window: buildViewWindowState(game),
    liveResult: buildLiveResultView(
      game,
      viewerSeat,
      options.allowRulesModeSuccessLiveSkip === true
    ),
    endInfo: game.endInfo
      ? {
          reason: game.endInfo.reason,
          winnerSeat: game.endInfo.winnerId ? getSeatForPlayer(game, game.endInfo.winnerId) : null,
          loserSeat: game.endInfo.loserId ? getSeatForPlayer(game, game.endInfo.loserId) : null,
        }
      : null,
    manualOperation: {
      mode: getManualOperationMode(game),
      canSwitchNow: manualOperationSwitchBlockedReason === null,
      disabledReason: manualOperationSwitchBlockedReason,
      pendingRequest: null,
    },
    // Approved cosmetic disclosure: only animation identities from both registered decks.
    // Derive it from the registry so reconnects and restored games need no new persisted state.
    ...(game.entranceRuntime && !game.isEnded
      ? {
          entranceAssetIds: collectEntranceAssetIds(
            [...game.cardRegistry.values()].map((card) => card.data.cardCode)
          ),
        }
      : {}),
    ...(game.entranceRuntime?.pending && !game.isEnded
      ? {
          entrance: {
            id: game.entranceRuntime.pending.id,
            objectIds: game.entranceRuntime.pending.cardIds.map(createPublicObjectId),
            waitingSeats: game.entranceRuntime.pending.waitingPlayerIds.flatMap((id) => {
              const seat = getSeatForPlayer(game, id);
              return seat ? [seat] : [];
            }),
            deadlineAt: game.entranceRuntime.pending.deadlineAt,
            ...(game.entranceRuntime.pending.liveSong && !options.spectator
              ? {
                  liveSong: {
                    result: game.entranceRuntime.pending.liveSong.result,
                    reprise: game.entranceRuntime.pending.liveSong.reprise,
                    subjectObjectIds: game.entranceRuntime.pending.liveSong.subjectCardIds.map(
                      (id) => (id ? createPublicObjectId(id) : null)
                    ),
                  },
                }
              : {}),
            ...(game.entranceRuntime.pending.setsushizuCannon && !options.spectator
              ? {
                  setsushizuCannon: {
                    sourceObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.setsushizuCannon.sourceCardId
                    ),
                    shizukuCode: game.entranceRuntime.pending.setsushizuCannon.shizukuCode,
                    energyCount: game.entranceRuntime.pending.setsushizuCannon.energyCount,
                  },
                }
              : {}),
            ...(game.entranceRuntime.pending.snowHalationSuccess
              ? {
                  snowHalationSuccess: {
                    scoreBonus: game.entranceRuntime.pending.snowHalationSuccess.scoreBonus,
                    ...(game.entranceRuntime.pending.snowHalationSuccess.afterglow
                      ? { afterglow: true as const }
                      : {}),
                  },
                }
              : {}),
            ...(game.entranceRuntime.pending.solitudeRain
              ? {
                  solitudeRain: {
                    sourceObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.solitudeRain.sourceCardId
                    ),
                    targetObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.solitudeRain.targetCardId
                    ),
                    convertedHeartCount:
                      game.entranceRuntime.pending.solitudeRain.convertedHeartCount,
                    scoreBonus: game.entranceRuntime.pending.solitudeRain.scoreBonus,
                  },
                }
              : {}),
            ...(game.entranceRuntime.pending.miraiReturn
              ? {
                  miraiReturn: {
                    sourceObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.miraiReturn.sourceCardId
                    ),
                    ownerSeat: getSeatForPlayer(
                      game,
                      game.entranceRuntime.pending.miraiReturn.playerId
                    )!,
                    members: game.entranceRuntime.pending.miraiReturn.members.map((member) => ({
                      objectId: createPublicObjectId(member.cardId),
                      cardCode: member.cardCode,
                    })),
                    targetMemberObjectIds:
                      game.entranceRuntime.pending.miraiReturn.targetMemberCardIds.map(
                        createPublicObjectId
                      ),
                  },
                }
              : {}),
            ...(game.entranceRuntime.pending.izumiReplay
              ? {
                  izumiReplay: {
                    sourceObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.izumiReplay.sourceCardId
                    ),
                    targetObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.izumiReplay.targetCardId
                    ),
                    ownerSeat: getSeatForPlayer(
                      game,
                      game.entranceRuntime.pending.izumiReplay.playerId
                    )!,
                    slot: game.entranceRuntime.pending.izumiReplay.slot,
                    previousOrientation:
                      game.entranceRuntime.pending.izumiReplay.previousOrientation,
                  },
                }
              : {}),
            ...(game.entranceRuntime.pending.bokuhikaSuccess
              ? {
                  bokuhikaSuccess: {
                    sourceObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.bokuhikaSuccess.sourceCardId
                    ),
                    normalizedNames: [
                      ...game.entranceRuntime.pending.bokuhikaSuccess.normalizedNames,
                    ],
                    scoreBonus: game.entranceRuntime.pending.bokuhikaSuccess.scoreBonus,
                  },
                }
              : {}),
            ...(game.entranceRuntime.pending.shizukuRole
              ? {
                  shizukuRole: {
                    hostObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.shizukuRole.hostCardId
                    ),
                    sourceObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.shizukuRole.sourceCardId
                    ),
                    hearts: game.entranceRuntime.pending.shizukuRole.hearts.map((heart) => ({
                      ...heart,
                    })),
                  },
                }
              : {}),
            ...(game.entranceRuntime.pending.rinaLiveSwap
              ? {
                  rinaLiveSwap: {
                    hostObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.rinaLiveSwap.hostCardId
                    ),
                    liveObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.rinaLiveSwap.liveCardId
                    ),
                    liveCardCode: game.entranceRuntime.pending.rinaLiveSwap.liveCardCode,
                    ownerSeat: getSeatForPlayer(
                      game,
                      game.entranceRuntime.pending.rinaLiveSwap.playerId
                    )!,
                    phase: game.entranceRuntime.pending.rinaLiveSwap.phase,
                    liveIndex: game.entranceRuntime.pending.rinaLiveSwap.liveIndex,
                  },
                }
              : {}),
            ...(game.entranceRuntime.pending.honokaMemory
              ? {
                  honokaMemory: {
                    sourceObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.honokaMemory.sourceCardId
                    ),
                    memoryObjectIds:
                      game.entranceRuntime.pending.honokaMemory.memoryCardIds.map(
                        createPublicObjectId
                      ),
                    part: game.entranceRuntime.pending.honokaMemory.part,
                    scoreGranted: game.entranceRuntime.pending.honokaMemory.scoreGranted,
                    heartGranted: game.entranceRuntime.pending.honokaMemory.heartGranted,
                    recoveryReady: game.entranceRuntime.pending.honokaMemory.recoveryReady,
                  },
                }
              : {}),
            ...(game.entranceRuntime.pending.abilityTransfer
              ? {
                  abilityTransfer: {
                    hostObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.abilityTransfer.hostCardId
                    ),
                    sourceObjectId: createPublicObjectId(
                      game.entranceRuntime.pending.abilityTransfer.sourceCardId
                    ),
                    abilityId: game.entranceRuntime.pending.abilityTransfer.abilityId,
                    afterDiscard: game.entranceRuntime.pending.abilityTransfer.afterDiscard,
                  },
                }
              : {}),
            ...(game.entranceRuntime.pending.kahoRelays?.length
              ? {
                  kahoRelays: game.entranceRuntime.pending.kahoRelays.map((relay) => ({
                    objectId: createPublicObjectId(relay.cardId),
                    source: {
                      objectId: createPublicObjectId(relay.source.cardId),
                      slot: relay.source.slot,
                      orientation: relay.source.orientation,
                    },
                  })),
                }
              : {}),
            ...(game.entranceRuntime.pending.waitingRoomReturns?.length
              ? {
                  waitingRoomReturns: game.entranceRuntime.pending.waitingRoomReturns.map(
                    (entry) => ({
                      objectId: createPublicObjectId(entry.cardId),
                      ownerSeat: getSeatForPlayer(game, entry.playerId)!,
                      members: entry.members.map((member) => ({
                        objectId: createPublicObjectId(member.cardId),
                        cardCode: member.cardCode,
                      })),
                    })
                  ),
                }
              : {}),
            ...(game.entranceRuntime.pending.doubleRelays?.length
              ? {
                  doubleRelays: game.entranceRuntime.pending.doubleRelays.map((relay) => ({
                    objectId: createPublicObjectId(relay.cardId),
                    sources: relay.sources.map((source) => ({
                      objectId: createPublicObjectId(source.cardId),
                      slot: source.slot,
                      orientation: source.orientation,
                    })),
                  })),
                }
              : {}),
          },
        }
      : {}),
    seq: options.seq ?? 0,
  };

  const objects: Record<string, ViewCardObject> = {};
  const zones: Partial<Record<ViewZoneKey, ViewZoneState>> = {};

  for (const [playerIndex, player] of game.players.entries()) {
    const ownerSeat = getSeatByPlayerIndex(playerIndex);
    projectPlayerZones(game, player, ownerSeat, viewerSeat, objects, zones);
  }
  projectResolutionAndInspectionZones(game, viewerSeat, objects, zones);
  maskCardBacksAfterShuffle(game, objects, zones);
  const revealedObjectIds = projectActiveEffectRevealedCards(
    game,
    objects,
    viewerPlayerId,
    options.spectator
  );

  const permissions = buildPermissionViewState(game, viewerPlayerId, viewerSeat, {
    allowRulesModeSuccessLiveSkip: options.allowRulesModeSuccessLiveSkip === true,
  });
  const activeEffectCardSelection = projectActiveEffectCardSelection(game, viewerSeat, objects);
  if (game.rulesetId === 'SEALED_HALF_GRAY_V1') {
    for (const [id, object] of Object.entries(objects)) {
      const requirement = object.frontInfo?.requiredHearts;
      if (requirement)
        objects[id] = {
          ...object,
          frontInfo: {
            ...object.frontInfo!,
            requiredHearts: {
              ...requirement,
              colorRequirements: { [HeartColor.GRAY]: requirement.totalRequired },
            },
          },
        };
    }
  }

  const publicCardSelectionAutoAdvanceAt = game.activeEffect?.publicCardSelectionAutoAdvanceAt;
  const publicEffectChoiceAutoAdvanceAt = game.activeEffect?.publicEffectChoiceAutoAdvanceAt;
  const publicRevealAutoAdvanceAt = game.activeEffect?.publicRevealAutoAdvanceAt;
  for (const skip of game.energyActivePhaseSkips ?? []) {
    const publicObjectId = createPublicObjectId(skip.energyCardId);
    const object = objects[publicObjectId];
    if (object) objects[publicObjectId] = { ...object, skipsNextActivePhase: true };
  }
  for (const player of game.players) {
    for (const id of [...Object.values(player.memberSlots.slots), ...player.liveZone.cardIds]) {
      if (!id) continue;
      const objectId = createPublicObjectId(id);
      const object = objects[objectId];
      if (object?.surface === 'FRONT' && isCardAbilitySuppressedByDarkHextech(game, id))
        objects[objectId] = { ...object, abilitiesSuppressed: true };
    }
  }
  const activeEffect = game.activeEffect
    ? {
        id: game.activeEffect.id,
        abilityId: game.activeEffect.abilityId,
        sourceObjectId:
          game.activeEffect.sourceCardId !== undefined
            ? createPublicObjectId(game.activeEffect.sourceCardId)
            : undefined,
        sourceHextechInstanceId:
          game.activeEffect.sourceCardId === undefined
            ? game.activeEffect.sourceHextechInstanceId
            : undefined,
        sourceCardDisplayCode: game.activeEffect.sourceCardDisplayCode,
        controllerSeat: getSeatForPlayer(game, game.activeEffect.controllerId),
        effectText: game.activeEffect.effectText,
        stepId: game.activeEffect.stepId,
        // 无目标提示本身也会泄露检视结果，只有实际检视方能看到。
        stepText:
          game.inspectionContext?.selectionSummaryId &&
          (game.inspectionContext.viewerPlayerId ?? game.inspectionContext.ownerPlayerId) !==
            viewerPlayerId &&
          game.activeEffect.selectableCardVisibility === 'AWAITING_PLAYER_ONLY'
            ? '对方正在检视卡组顶。'
            : game.activeEffect.stepText,
        waitingSeat: game.activeEffect.awaitingPlayerId
          ? getSeatForPlayer(game, game.activeEffect.awaitingPlayerId)
          : null,
        revealedObjectIds,
        publicCardSelectionAutoAdvanceAt,
        publicCardSelectionAutoAdvanceAfterMs: publicCardSelectionAutoAdvanceAt
          ? Math.max(0, publicCardSelectionAutoAdvanceAt - (options.now ?? Date.now()))
          : undefined,
        publicCardSelectionOrdered: game.activeEffect.publicCardSelectionOrdered,
        publicEffectChoiceAutoAdvanceAt,
        publicEffectChoiceAutoAdvanceAfterMs: publicEffectChoiceAutoAdvanceAt
          ? Math.max(0, publicEffectChoiceAutoAdvanceAt - (options.now ?? Date.now()))
          : undefined,
        publicRevealAutoAdvanceAt,
        publicRevealGeneration: game.activeEffect.publicRevealGeneration,
        publicRevealAutoAdvanceAfterMs:
          publicRevealAutoAdvanceAt !== undefined
            ? Math.max(0, publicRevealAutoAdvanceAt - (options.now ?? Date.now()))
            : undefined,
        inspectionObjectIds: isActiveEffectControlledInspection(game, viewerPlayerId)
          ? game.activeEffect.inspectionCardIds?.map(createPublicObjectId)
          : undefined,
        ...activeEffectCardSelection,
        selectableSlots: game.activeEffect.selectableSlots,
        selectableOptions: game.activeEffect.effectChoice
          ? undefined
          : game.activeEffect.selectableOptions,
        defaultSelectedOptionId:
          !game.activeEffect.effectChoice && game.activeEffect.awaitingPlayerId === viewerPlayerId
            ? game.activeEffect.defaultSelectedOptionId
            : undefined,
        effectChoice: game.activeEffect.effectChoice
          ? {
              mode: game.activeEffect.effectChoice.mode,
              options: game.activeEffect.effectChoice.options.map((option) => ({
                id: option.id,
                text: option.text,
                ...(game.activeEffect?.awaitingPlayerId === viewerPlayerId &&
                option.selectable !== undefined
                  ? { selectable: option.selectable }
                  : {}),
              })),
              minSelections: game.activeEffect.effectChoice.minSelections,
              maxSelections: game.activeEffect.effectChoice.maxSelections,
              publicConfirmation: true as const,
              ...(game.activeEffect.effectChoice.selectedOptionIds
                ? {
                    selectedOptionIds: game.activeEffect.effectChoice.selectedOptionIds,
                  }
                : {}),
            }
          : undefined,
        stageFormation: projectActiveEffectStageFormation(game),
        numericInput: game.activeEffect.numericInput,
        canResolveInOrder: game.activeEffect.canResolveInOrder,
      }
    : null;
  const pendingCostPayment = game.pendingCostPayment
    ? {
        id: game.pendingCostPayment.id,
        source: game.pendingCostPayment.source,
        sourceObjectId: createPublicObjectId(game.pendingCostPayment.sourceCardId),
        playerSeat: getSeatForPlayer(game, game.pendingCostPayment.playerId),
        targetSlot: game.pendingCostPayment.targetSlot,
        baseCost: game.pendingCostPayment.baseCost,
        finalEnergyCost: game.pendingCostPayment.finalEnergyCost,
        relayDiscount: game.pendingCostPayment.relayDiscount,
        replacedMemberObjectId: game.pendingCostPayment.replacedMemberCardId
          ? createPublicObjectId(game.pendingCostPayment.replacedMemberCardId)
          : null,
        payableEnergyObjectIds:
          game.pendingCostPayment.payableEnergyCardIds.map(createPublicObjectId),
        explanation: game.pendingCostPayment.explanation,
      }
    : null;
  const pendingSpecialMemberPlayState = game.pendingSpecialMemberPlay ?? null;
  const pendingSpecialMemberPlayUi = pendingSpecialMemberPlayState
    ? getSpecialMemberPlayPendingUiConfig(pendingSpecialMemberPlayState)
    : null;
  const pendingSpecialMemberPlay = pendingSpecialMemberPlayState
    ? pendingSpecialMemberPlayState.playerId === viewerPlayerId && pendingSpecialMemberPlayUi
      ? {
          id: pendingSpecialMemberPlayState.id,
          playerSeat: getSeatForPlayer(game, pendingSpecialMemberPlayState.playerId),
          waiting: true as const,
          mode: pendingSpecialMemberPlayState.mode,
          sourceObjectId: createPublicObjectId(pendingSpecialMemberPlayState.sourceCardId),
          targetSlot: pendingSpecialMemberPlayState.targetSlot,
          candidateObjectIds:
            pendingSpecialMemberPlayState.candidateCardIds.map(createPublicObjectId),
          ...pendingSpecialMemberPlayUi,
        }
      : {
          id: pendingSpecialMemberPlayState.id,
          playerSeat: getSeatForPlayer(game, pendingSpecialMemberPlayState.playerId),
          waiting: true as const,
        }
    : null;
  const uiHints: UiHintViewState = {
    gameMode: options.gameMode ?? GameMode.DEBUG,
  };

  return {
    match,
    table: { zones: zones as Record<ViewZoneKey, ViewZoneState> },
    objects,
    permissions,
    activeEffect,
    pendingCostPayment,
    pendingSpecialMemberPlay,
    uiHints,
  };
}

/** 休息室的实例之前已经公开。刷新或洗切置底后同一区域的牌背统一按位置编号，
 * 否则能还原洗牌顺序，或从哪些牌背换了编号反推本次抽牌。 */
function maskCardBacksAfterShuffle(
  game: GameState,
  objects: Record<string, ViewCardObject>,
  zones: Partial<Record<ViewZoneKey, ViewZoneState>>
): void {
  const shuffled = new Set(
    game.players.filter((p) => p.lastDeckRefreshTurnCount !== undefined).map((p) => p.id)
  );
  for (const { event } of game.eventLog) {
    if (shuffled.size === game.players.length) break;
    if (
      event.eventType === TriggerCondition.ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK &&
      'movedCardIds' in event &&
      event.destination.kind === 'SHUFFLED_BOTTOM'
    ) {
      shuffled.add(event.playerId);
    }
  }
  if (!shuffled.size) return;
  const keys: ViewZoneKey[] = ['SHARED_RESOLUTION_ZONE'];
  for (const [index, player] of game.players.entries()) {
    if (!shuffled.has(player.id)) continue;
    const seat = getSeatByPlayerIndex(index);
    keys.push(`${seat}_MAIN_DECK`, `${seat}_LIVE_ZONE`);
    if (
      game.inspectionContext?.sourceZone === ZoneType.MAIN_DECK &&
      !game.inspectionContext.selectionSummaryId
    )
      keys.push(`${seat}_INSPECTION_ZONE`);
  }
  for (const key of keys) {
    const zone = zones[key];
    if (!zone?.objectIds?.length) continue;
    const objectIds = zone.objectIds.map((id, index) => {
      const card = objects[id];
      if (card?.surface !== 'BACK') return id;
      const owner = game.players[card.ownerSeat === 'FIRST' ? 0 : 1];
      if (!shuffled.has(owner.id)) return id;
      const publicObjectId = createPublicObjectId(`back:${key}:${index}`);
      objects[publicObjectId] = {
        publicObjectId,
        ownerSeat: card.ownerSeat,
        controllerSeat: card.controllerSeat,
        surface: 'BACK',
        orientation: card.orientation,
        faceState: card.faceState,
      };
      delete objects[id];
      return publicObjectId;
    });
    zones[key] = { ...zone, objectIds };
  }
}

function projectActiveEffectRevealedCards(
  game: GameState,
  objects: Record<string, ViewCardObject>,
  viewerPlayerId: string,
  spectator = false
): readonly string[] | undefined {
  const effect = game.activeEffect;
  if (!effect?.revealedCardIds) return undefined;
  const revealedCardIds = effect.revealedCardIds;
  if (effect.sourceCardId !== undefined && effect.revealToOpponentOnly) {
    const ownerSeat = getSeatForPlayer(game, effect.controllerId);
    const wait = game.entranceRuntime?.pending;
    // The opponent may see anonymous faces during the shot. The later reading window
    // gets a fresh generation only after both ACKs, never a deck position or a stable ID.
    const generation =
      effect.publicRevealGeneration ??
      (wait?.setsushizuCannon?.sourceCardId === effect.sourceCardId &&
      wait.waitingPlayerIds.includes(viewerPlayerId)
        ? wait.id
        : undefined);
    if (!ownerSeat || spectator || viewerPlayerId === effect.controllerId || !generation)
      return undefined;
    // Render stand-alone faces. Never upgrade a zone's BACK object or expose its position.
    const faces = revealedCardIds.flatMap((id) => {
      const card = game.cardRegistry.get(id);
      return card?.ownerId === effect.controllerId ? [buildFrontInfo(card)] : [];
    });
    return faces
      .sort((a, b) => a.cardCode.localeCompare(b.cardCode))
      .map((frontInfo, index) => {
        const publicObjectId = createPublicObjectId('show:' + generation + ':' + index);
        objects[publicObjectId] = {
          publicObjectId,
          ownerSeat,
          controllerSeat: ownerSeat,
          surface: 'FRONT',
          cardType: frontInfo.cardType,
          frontInfo,
        };
        return publicObjectId;
      });
  }
  for (const cardId of revealedCardIds) {
    const card = game.cardRegistry.get(cardId);
    if (!card) {
      continue;
    }
    const ownerSeat = getSeatForPlayer(game, card.ownerId);
    if (!ownerSeat) {
      continue;
    }
    upsertViewObject(objects, card, ownerSeat, 'FRONT', undefined, undefined, {
      publiclyRevealed: true,
    });
  }
  return revealedCardIds.map(createPublicObjectId);
}

function projectActiveEffectStageFormation(game: GameState) {
  const formation = game.activeEffect?.stageFormation;
  if (!formation) {
    return undefined;
  }
  return {
    playerSeat: getSeatForPlayer(game, formation.playerId),
    slots: formation.slots.map((slot) => ({
      slot: slot.slot,
      cardId: slot.cardId,
      objectId: slot.cardId ? createPublicObjectId(slot.cardId) : null,
      originalSlot: slot.originalSlot,
      energyBelowCount: slot.energyBelowCount,
      memberBelowCount: slot.memberBelowCount,
    })),
  };
}

function projectActiveEffectCardSelection(
  game: GameState,
  viewerSeat: Seat,
  objects: Record<string, ViewCardObject>
): ActiveEffectCardSelectionProjection {
  const effect = game.activeEffect;
  if (!effect) {
    return {};
  }

  const selectableCardIds = effect.selectableCardIds;
  const waitingSeat = effect.awaitingPlayerId
    ? getSeatForPlayer(game, effect.awaitingPlayerId)
    : null;
  const isWaitingPlayerView = waitingSeat === viewerSeat;
  const blindForWaitingPlayer =
    effect.selectableCardVisibility === 'AWAITING_PLAYER_BLIND' && isWaitingPlayerView;
  const explicitlyPrivate =
    (effect.selectableCardVisibility === 'AWAITING_PLAYER_ONLY' ||
      effect.selectableCardVisibility === 'AWAITING_PLAYER_BLIND') &&
    !isWaitingPlayerView;

  if (blindForWaitingPlayer) {
    const blindSelectionVersion =
      typeof effect.metadata?.blindSelectionVersion === 'number'
        ? effect.metadata.blindSelectionVersion
        : undefined;
    const selectableObjectIds = (selectableCardIds ?? []).map((_, index) => {
      const token = createBlindCardSelectionToken(index, blindSelectionVersion);
      const publicObjectId = createPublicObjectId(token);
      objects[publicObjectId] = {
        publicObjectId,
        ownerSeat: getSeatForPlayer(game, effect.controllerId) ?? viewerSeat,
        controllerSeat: getSeatForPlayer(game, effect.controllerId) ?? viewerSeat,
        surface: 'BACK',
      };
      return publicObjectId;
    });

    return {
      selectableObjectIds,
      selectableObjectsFaceDown: true,
      selectableObjectMode: effect.selectableCardMode,
      minSelectableObjects: effect.minSelectableCards,
      maxSelectableObjects: effect.maxSelectableCards,
      autoSubmitSingleSelection: effect.autoSubmitSingleSelection,
      selectionLabel: effect.selectionLabel,
      confirmSelectionLabel: effect.confirmSelectionLabel,
      canSkipSelection: effect.canSkipSelection,
      skipSelectionLabel: effect.skipSelectionLabel,
    };
  }
  const allSelectableCardsVisible =
    selectableCardIds === undefined ||
    selectableCardIds.every((cardId) => {
      const object = objects[createPublicObjectId(cardId)];
      return object?.surface === 'FRONT';
    });

  if (explicitlyPrivate || !allSelectableCardsVisible) {
    return {};
  }

  return {
    selectableObjectIds: selectableCardIds?.map(createPublicObjectId),
    selectableObjectMode: effect.selectableCardMode,
    minSelectableObjects: effect.minSelectableCards,
    maxSelectableObjects: effect.maxSelectableCards,
    autoSubmitSingleSelection: effect.autoSubmitSingleSelection,
    selectionLabel: effect.selectionLabel,
    confirmSelectionLabel: effect.confirmSelectionLabel,
    canSkipSelection: effect.canSkipSelection,
    skipSelectionLabel: effect.skipSelectionLabel,
  };
}

function projectPlayerZones(
  game: GameState,
  player: PlayerState,
  ownerSeat: Seat,
  viewerSeat: Seat,
  objects: Record<string, ViewCardObject>,
  zones: Partial<Record<ViewZoneKey, ViewZoneState>>
): void {
  for (const spec of PRIVATE_ZONE_SPECS) {
    projectBaseZone(game, spec.getZone(player), ownerSeat, viewerSeat, spec.key, objects, zones);
  }

  addMemberSlotZones(
    game,
    player.id,
    player.memberSlots,
    player.movedToStageThisTurn,
    ownerSeat,
    viewerSeat,
    objects,
    zones
  );
  for (const spec of PUBLIC_STATEFUL_ZONE_SPECS) {
    projectStatefulZone(
      game,
      spec.getZone(player),
      ownerSeat,
      viewerSeat,
      spec.key,
      objects,
      zones
    );
  }
  for (const spec of PUBLIC_BASE_ZONE_SPECS) {
    projectBaseZone(game, spec.getZone(player), ownerSeat, viewerSeat, spec.key, objects, zones);
  }
}

function collectLiveModifiersForViewer(
  game: GameState,
  viewerSeat: Seat
): readonly LiveModifierState[] {
  return collectLiveModifiers(game).filter((modifier) =>
    isLiveModifierVisibleToViewer(game, viewerSeat, modifier)
  );
}

export function isLiveModifierVisibleToViewer(
  game: GameState,
  viewerSeat: Seat,
  modifier: LiveModifierState
): boolean {
  if (
    modifier.kind === 'ON_ENTER_ABILITY_GRANT' ||
    modifier.kind === 'OPPONENT_PERFORMANCE_END_ABILITY_GRANT'
  ) {
    return false;
  }
  const dependency = modifier.visibilityDependency;
  if (!dependency) {
    return true;
  }

  switch (dependency.kind) {
    case 'PLAYER_LIVE_ZONE_CONTENTS':
      return arePlayerLiveZoneContentsVisibleToViewer(game, dependency.playerId, viewerSeat);
  }
}

function arePlayerLiveZoneContentsVisibleToViewer(
  game: GameState,
  playerId: string,
  viewerSeat: Seat
): boolean {
  const ownerSeat = getSeatForPlayer(game, playerId);
  if (ownerSeat === null || ownerSeat === viewerSeat) {
    return true;
  }

  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return true;
  }

  return player.liveZone.cardIds.every(
    (cardId) => player.liveZone.cardStates.get(cardId)?.face !== FaceState.FACE_DOWN
  );
}

function projectBaseZone(
  game: GameState,
  zone: BaseZoneState,
  ownerSeat: Seat,
  viewerSeat: Seat,
  zoneName: string,
  objects: Record<string, ViewCardObject>,
  zones: Partial<Record<ViewZoneKey, ViewZoneState>>
): void {
  const zoneKey = `${ownerSeat}_${zoneName}` as ViewZoneKey;
  const canSeeObjects = isZoneOccupancyVisibleToViewer(zone.zoneType, ownerSeat, viewerSeat);
  const objectIds = canSeeObjects
    ? zone.cardIds.map((cardId) => createPublicObjectId(cardId))
    : undefined;

  zones[zoneKey] = {
    zone: zone.zoneType,
    ownerSeat,
    count: zone.cardIds.length,
    ordered: getZoneOrderedForViewer(zone.zoneType, ownerSeat, viewerSeat),
    objectIds,
  };

  if (!canSeeObjects) {
    return;
  }

  for (const cardId of zone.cardIds) {
    const card = game.cardRegistry.get(cardId);
    if (!card) {
      continue;
    }

    const surface = getViewerSurfaceForCard({
      zone: zone.zoneType,
      ownerSeat,
      viewerSeat,
    });
    if (surface === 'NONE') {
      continue;
    }

    upsertViewObject(objects, card, ownerSeat, surface, undefined, undefined, {
      knownCardType: card.data.cardType,
    });
  }
}

function addMemberSlotZones(
  game: GameState,
  playerId: string,
  zone: MemberSlotZoneState,
  movedToStageThisTurn: readonly string[],
  ownerSeat: Seat,
  viewerSeat: Seat,
  objects: Record<string, ViewCardObject>,
  zones: Partial<Record<ViewZoneKey, ViewZoneState>>
): void {
  const liveModifiers = collectLiveModifiersForViewer(game, viewerSeat);
  const stageMembers = Object.values(zone.slots).flatMap((id) => {
    const card = id ? game.cardRegistry.get(id) : undefined;
    return card && isMemberCardData(card.data) ? [{ data: card.data }] : [];
  });

  for (const slot of [SlotPosition.LEFT, SlotPosition.CENTER, SlotPosition.RIGHT]) {
    const occupantId = zone.slots[slot];
    const overlayIds = zone.energyBelow[slot];
    const memberBelowIds = zone.memberBelow[slot];
    const zoneKey = `${ownerSeat}_MEMBER_${slot}` as ViewZoneKey;

    zones[zoneKey] = {
      zone: ZoneType.MEMBER_SLOT,
      ownerSeat,
      count: (occupantId ? 1 : 0) + overlayIds.length + memberBelowIds.length,
      ordered: false,
      slotMap: {
        [slot]: occupantId ? createPublicObjectId(occupantId) : null,
      },
      overlays: {
        [slot]: overlayIds.map((cardId) => createPublicObjectId(cardId)),
      },
      memberBelow: {
        [slot]: memberBelowIds.map((cardId) => createPublicObjectId(cardId)),
      },
    };

    if (occupantId) {
      const occupant = game.cardRegistry.get(occupantId);
      const state = zone.cardStates.get(occupantId);
      if (occupant) {
        const effectiveHearts = isMemberCardData(occupant.data)
          ? getMemberEffectiveHeartIcons(game, playerId, occupantId, liveModifiers)
          : [];
        const effectiveBlade = isMemberCardData(occupant.data)
          ? getMemberEffectiveBladeCount(game, playerId, occupantId, liveModifiers)
          : 0;
        const effectiveCost = isMemberCardData(occupant.data)
          ? getMemberEffectiveCost(game, playerId, occupantId)
          : 0;
        const activatedAbilityUiConfigs = isMemberCardData(occupant.data)
          ? getActivatedAbilityUiConfigs(
              occupant.data.cardCode,
              CardAbilitySourceZone.STAGE_MEMBER,
              {
                game,
                playerId,
                sourceCardId: occupantId,
              }
            )
          : [];
        const hasRemainingLimitedActivatedAbility =
          ownerSeat === viewerSeat &&
          isMemberCardData(occupant.data) &&
          hasRemainingLimitedActivatedAbilityForStageMember(game, playerId, occupantId);
        upsertViewObject(objects, occupant, ownerSeat, 'FRONT', state?.orientation, state?.face, {
          enteredStageThisTurn: movedToStageThisTurn.includes(occupantId),
          frontInfo: isMemberCardData(occupant.data)
            ? buildStageMemberFrontInfo(occupant, effectiveHearts, effectiveBlade, effectiveCost)
            : undefined,
          activatedAbilityUiConfig: activatedAbilityUiConfigs[0],
          activatedAbilityUiConfigs,
          activatedAbilityProhibition: !game.isEnded
            ? getStageMemberActivatedAbilityProhibitionForView(game, playerId, occupantId)
            : undefined,
          opponentWaitProtection:
            !game.isEnded && hasIzumiOpponentWaitProtection(game, playerId, occupantId)
              ? 'IZUMI_EDELNOTE'
              : undefined,
          kotoriMuseRelayBonus:
            (!game.isEnded &&
              isMemberCardData(occupant.data) &&
              hasKotoriWaitingMuseRelayBonus(occupant.data, state?.orientation, stageMembers)) ||
            undefined,
          aiHeartLinks: game.isEnded
            ? undefined
            : liveModifiers.flatMap((modifier) =>
                modifier.kind === 'HEART' &&
                modifier.target === 'TARGET_MEMBER' &&
                modifier.targetMemberCardId === occupantId &&
                modifier.abilityId === 'PL!N-bp8-005:continuous-stage-red-hearts' &&
                modifier.sourceCardId !== undefined
                  ? [
                      {
                        sourceObjectId: createPublicObjectId(modifier.sourceCardId),
                        incarnation: `${getMemberHeartContributionLifecycleId(game, modifier.sourceCardId)}:${getMemberHeartContributionLifecycleId(game, occupantId)}`,
                      },
                    ]
                  : []
              ),
          hasRemainingLimitedActivatedAbility: hasRemainingLimitedActivatedAbility || undefined,
          hasIzumiTrio:
            (!game.isEnded &&
              memberBelowIds.length >= 3 &&
              liveModifiers.some(
                (m) =>
                  m.kind === 'BLADE' && m.abilityId === IZUMI_TRIO && m.sourceCardId === occupantId
              )) ||
            undefined,
          nicoEvidence:
            !game.isEnded && cardCodeMatchesBase(occupant.data.cardCode, 'PL!-bp8-009')
              ? {
                  costKinds: countDistinctMemberEffectiveCostsBelowSourceMember(
                    game,
                    playerId,
                    occupantId
                  ),
                  incarnation: String(getMemberHeartContributionLifecycleId(game, occupantId)),
                }
              : undefined,
          hasTemporaryHeartRole:
            (!game.isEnded &&
              isShizukuSec(occupant.data.cardCode) &&
              getLatestMemberOriginalHeartReplacementModifier(playerId, occupantId, liveModifiers)
                ?.abilityId ===
                N_BP7_003_ACTIVATED_MILL_FIVE_STACK_MEMBER_COPY_PRINTED_HEARTS_ABILITY_ID) ||
            undefined,
          // Derive only a public status bit; do not expose grant identities or source metadata.
          hasTemporaryOnEnterAbility:
            (!game.isEnded &&
              getCurrentTemporaryOnEnterAbilityGrants(game, playerId, occupantId).length > 0) ||
            undefined,
        });
      }
    }

    for (const energyId of overlayIds) {
      const energy = game.cardRegistry.get(energyId);
      if (energy) {
        upsertViewObject(objects, energy, ownerSeat, 'FRONT');
      }
    }

    for (const memberId of memberBelowIds) {
      const member = game.cardRegistry.get(memberId);
      if (member) {
        upsertViewObject(objects, member, ownerSeat, 'FRONT', undefined, undefined, {
          enteredStageThisTurn: movedToStageThisTurn.includes(memberId),
          grantsHimeBlade:
            (!game.isEnded &&
              liveModifiers.some(
                (m) =>
                  m.kind === 'BLADE' &&
                  m.target === 'TARGET_MEMBER' &&
                  m.targetMemberCardId === occupantId &&
                  m.sourceCardId === memberId &&
                  m.abilityId === HIME_SUPPORT
              )) ||
            undefined,
        });
      }
    }
  }
}

function projectStatefulZone(
  game: GameState,
  zone: StatefulZoneState,
  ownerSeat: Seat,
  viewerSeat: Seat,
  zoneName: string,
  objects: Record<string, ViewCardObject>,
  zones: Partial<Record<ViewZoneKey, ViewZoneState>>
): void {
  const zoneKey = `${ownerSeat}_${zoneName}` as ViewZoneKey;
  zones[zoneKey] = {
    zone: zone.zoneType,
    ownerSeat,
    count: zone.cardIds.length,
    ordered: getZoneOrderedForViewer(zone.zoneType, ownerSeat, viewerSeat),
    objectIds: zone.cardIds.map((cardId) => createPublicObjectId(cardId)),
  };

  for (const cardId of zone.cardIds) {
    const card = game.cardRegistry.get(cardId);
    if (!card) {
      continue;
    }

    const cardState = zone.cardStates.get(cardId);
    const surface = getViewerSurfaceForCard({
      zone: zone.zoneType,
      ownerSeat,
      viewerSeat,
      liveFaceState: cardState?.face,
    });
    if (surface === 'NONE') {
      continue;
    }
    const faceState = getProjectedFaceState({
      zone: zone.zoneType,
      viewerSurface: surface,
      actualFaceState: cardState?.face,
    });

    upsertViewObject(objects, card, ownerSeat, surface, cardState?.orientation, faceState, {
      judgmentResult:
        zone.zoneType === ZoneType.LIVE_ZONE
          ? game.liveResolution.liveResults.get(cardId)
          : undefined,
    });
  }
}

function projectResolutionAndInspectionZones(
  game: GameState,
  viewerSeat: Seat,
  objects: Record<string, ViewCardObject>,
  zones: Partial<Record<ViewZoneKey, ViewZoneState>>
): void {
  // Always project resolution zone independently
  projectResolutionZone(game, viewerSeat, objects, zones);
  // Always project inspection zone independently
  projectInspectionZones(game, viewerSeat, objects, zones);
}

function projectInspectionZones(
  game: GameState,
  viewerSeat: Seat,
  objects: Record<string, ViewCardObject>,
  zones: Partial<Record<ViewZoneKey, ViewZoneState>>
): void {
  const inspectionOwnerId = game.inspectionContext?.ownerPlayerId ?? null;
  const inspectionViewerId =
    game.inspectionContext?.viewerPlayerId ?? game.inspectionContext?.ownerPlayerId ?? null;
  const inspectionViewerSeat = inspectionViewerId
    ? getSeatForPlayer(game, inspectionViewerId)
    : null;
  const selectionId = game.inspectionContext?.selectionSummaryId;
  for (const seat of ['FIRST', 'SECOND'] as const) {
    const ownerPlayerId = getPlayerIdForSeat(game, seat);
    const ownedCardIds =
      inspectionOwnerId === ownerPlayerId
        ? game.inspectionZone.cardIds.filter(
            (cardId) => game.cardRegistry.get(cardId)?.ownerId === ownerPlayerId
          )
        : [];
    const zoneKey = `${seat}_INSPECTION_ZONE` as ViewZoneKey;

    if (selectionId && inspectionViewerSeat !== viewerSeat && ownedCardIds.length) {
      // 真实实例标识可与洗回前的休息室记录关联。仅投影已公开的正面，其余用本次检视的匿名牌背。
      const revealed = game.inspectionZone.revealedCardIds.filter((id) =>
        ownedCardIds.includes(id)
      );
      const objectIds = revealed.map(createPublicObjectId);
      for (const id of revealed) {
        const card = game.cardRegistry.get(id);
        if (card)
          upsertViewObject(objects, card, seat, 'FRONT', undefined, undefined, {
            publiclyRevealed: true,
          });
      }
      for (let i = 0; i < ownedCardIds.length - revealed.length; i++) {
        const publicObjectId = `inspection-back:${selectionId}:${i}`;
        objectIds.push(publicObjectId);
        objects[publicObjectId] = {
          publicObjectId,
          ownerSeat: seat,
          controllerSeat: seat,
          surface: 'BACK',
        };
      }
      zones[zoneKey] = {
        zone: ZoneType.INSPECTION_ZONE,
        ownerSeat: seat,
        count: ownedCardIds.length,
        ordered: false,
        objectIds,
      };
      continue;
    }

    zones[zoneKey] = {
      zone: ZoneType.INSPECTION_ZONE,
      ownerSeat: seat,
      count: ownedCardIds.length,
      ordered: getZoneOrderedForViewer(ZoneType.INSPECTION_ZONE, seat, viewerSeat),
      objectIds: ownedCardIds.map((cardId) => createPublicObjectId(cardId)),
    };

    for (const cardId of ownedCardIds) {
      const card = game.cardRegistry.get(cardId);
      if (!card) {
        continue;
      }

      const surface = getViewerSurfaceForCard({
        zone: ZoneType.INSPECTION_ZONE,
        ownerSeat: inspectionViewerSeat ?? seat,
        viewerSeat,
        isInspectionCardRevealed: game.inspectionZone.revealedCardIds.includes(cardId),
      });
      if (surface === 'NONE') {
        continue;
      }
      upsertViewObject(objects, card, seat, surface, undefined, undefined, {
        publiclyRevealed: game.inspectionZone.revealedCardIds.includes(cardId),
      });
    }
  }
}

function projectResolutionZone(
  game: GameState,
  viewerSeat: Seat,
  objects: Record<string, ViewCardObject>,
  zones: Partial<Record<ViewZoneKey, ViewZoneState>>
): void {
  const zone = game.resolutionZone;
  zones.SHARED_RESOLUTION_ZONE = {
    zone: zone.zoneType,
    count: zone.cardIds.length,
    ordered: getZoneOrderedForViewer(zone.zoneType, viewerSeat, viewerSeat),
    objectIds: zone.cardIds.map((cardId) => createPublicObjectId(cardId)),
  };

  for (const cardId of zone.cardIds) {
    const card = game.cardRegistry.get(cardId);
    if (!card) {
      continue;
    }
    const ownerSeat = getSeatForPlayer(game, card.ownerId) ?? viewerSeat;
    const surface = getViewerSurfaceForCard({
      zone: zone.zoneType,
      ownerSeat,
      viewerSeat,
      isResolutionCardRevealed: zone.revealedCardIds.includes(cardId),
    });
    if (surface === 'NONE') {
      continue;
    }
    upsertViewObject(objects, card, ownerSeat, surface, undefined, undefined, {
      publiclyRevealed: zone.revealedCardIds.includes(cardId),
    });
  }
}

function upsertViewObject(
  objects: Record<string, ViewCardObject>,
  card: CardInstance,
  ownerSeat: Seat,
  surface: VisibleSurface,
  orientation?: ViewCardObject['orientation'],
  faceState?: ViewCardObject['faceState'],
  metadata?: Pick<
    ViewCardObject,
    | 'publiclyRevealed'
    | 'judgmentResult'
    | 'enteredStageThisTurn'
    | 'frontInfo'
    | 'activatedAbilityUiConfig'
    | 'activatedAbilityUiConfigs'
    | 'hasRemainingLimitedActivatedAbility'
    | 'hasTemporaryOnEnterAbility'
    | 'hasTemporaryHeartRole'
    | 'activatedAbilityProhibition'
    | 'opponentWaitProtection'
    | 'kotoriMuseRelayBonus'
    | 'grantsHimeBlade'
    | 'hasIzumiTrio'
    | 'aiHeartLinks'
    | 'nicoEvidence'
  > & {
    readonly knownCardType?: ViewCardObject['cardType'];
  }
): void {
  const publicObjectId = createPublicObjectId(card.instanceId);
  objects[publicObjectId] = {
    publicObjectId,
    ownerSeat,
    controllerSeat: ownerSeat,
    cardType: metadata?.knownCardType ?? (surface === 'FRONT' ? card.data.cardType : undefined),
    surface,
    orientation,
    faceState,
    publiclyRevealed: metadata?.publiclyRevealed,
    judgmentResult: metadata?.judgmentResult,
    enteredStageThisTurn: metadata?.enteredStageThisTurn,
    frontInfo: surface === 'FRONT' ? (metadata?.frontInfo ?? buildFrontInfo(card)) : undefined,
    activatedAbilityUiConfig: surface === 'FRONT' ? metadata?.activatedAbilityUiConfig : undefined,
    activatedAbilityUiConfigs:
      surface === 'FRONT' ? metadata?.activatedAbilityUiConfigs : undefined,
    hasRemainingLimitedActivatedAbility:
      surface === 'FRONT' ? metadata?.hasRemainingLimitedActivatedAbility : undefined,
    hasTemporaryOnEnterAbility:
      surface === 'FRONT' ? metadata?.hasTemporaryOnEnterAbility : undefined,
    hasTemporaryHeartRole: surface === 'FRONT' ? metadata?.hasTemporaryHeartRole : undefined,
    activatedAbilityProhibition:
      surface === 'FRONT' ? metadata?.activatedAbilityProhibition : undefined,
    opponentWaitProtection: surface === 'FRONT' ? metadata?.opponentWaitProtection : undefined,
    kotoriMuseRelayBonus: surface === 'FRONT' ? metadata?.kotoriMuseRelayBonus : undefined,
    grantsHimeBlade: surface === 'FRONT' ? metadata?.grantsHimeBlade : undefined,
    hasIzumiTrio: surface === 'FRONT' ? metadata?.hasIzumiTrio : undefined,
    aiHeartLinks: surface === 'FRONT' ? metadata?.aiHeartLinks : undefined,
    nicoEvidence: surface === 'FRONT' ? metadata?.nicoEvidence : undefined,
  };
}

function buildLiveResultView(
  game: GameState,
  viewerSeat: Seat,
  allowRulesModeSuccessLiveSkip: boolean
): LiveResultViewState {
  const firstPlayerId = game.players[0]?.id;
  const secondPlayerId = game.players[1]?.id;
  const currentSuccessLiveSettlementPlayerId =
    game.currentSubPhase === SubPhase.RESULT_SETTLEMENT
      ? getCurrentSuccessLiveSettlementPlayerId(game)
      : null;
  const currentSuccessLiveSettlementSeat =
    currentSuccessLiveSettlementPlayerId !== null
      ? getSeatForPlayer(game, currentSuccessLiveSettlementPlayerId)
      : null;
  const successLiveSelectionCandidateIds =
    currentSuccessLiveSettlementPlayerId !== null
      ? getSuccessLiveSelectionCandidateIds(game, currentSuccessLiveSettlementPlayerId)
      : [];
  const liveModifiers = collectLiveModifiersForViewer(game, viewerSeat);
  const liveModifierProjection = projectLiveModifierCompatibility(liveModifiers);
  const liveRequirementReductions = new Map(game.liveResolution.liveRequirementReductions);
  for (const [cardId, reduction] of liveModifierProjection.liveRequirementReductions.entries()) {
    liveRequirementReductions.set(cardId, reduction);
  }
  const liveRequirementModifiers = new Map(game.liveResolution.liveRequirementModifiers);
  for (const [cardId, modifiers] of liveModifierProjection.liveRequirementModifiers.entries()) {
    liveRequirementModifiers.set(cardId, modifiers);
  }
  const playerHeartBonuses = new Map(game.liveResolution.playerHeartBonuses);
  for (const [playerId, hearts] of liveModifierProjection.playerHeartBonuses.entries()) {
    playerHeartBonuses.set(playerId, hearts);
  }

  const cheerResolutions = game.players.flatMap((player) =>
    selectRevealedCheerCardIds(game, player.id).map((cardId) => ({
      objectId: createPublicObjectId(cardId),
      ...getCheerCardBladeHeartResolution(game, player.id, cardId, liveModifiers),
    }))
  );

  return {
    scores: {
      FIRST: firstPlayerId ? (game.liveResolution.playerScores.get(firstPlayerId) ?? 0) : 0,
      SECOND: secondPlayerId ? (game.liveResolution.playerScores.get(secondPlayerId) ?? 0) : 0,
    },
    scoreModifiers: {
      FIRST: firstPlayerId
        ? getPlayerLiveScoreModifier(game.liveResolution, firstPlayerId, liveModifiers)
        : 0,
      SECOND: secondPlayerId
        ? getPlayerLiveScoreModifier(game.liveResolution, secondPlayerId, liveModifiers)
        : 0,
    },
    heartBonuses: {
      FIRST: firstPlayerId ? (playerHeartBonuses.get(firstPlayerId) ?? []) : [],
      SECOND: secondPlayerId ? (playerHeartBonuses.get(secondPlayerId) ?? []) : [],
    },
    cheerHeartColorReplacements: buildCheerHeartColorReplacementView(game, liveModifiers),
    effectiveCheerBladeHearts: Object.fromEntries(
      cheerResolutions.map(({ objectId, bladeHearts }) => [objectId, bladeHearts])
    ),
    cheerBladeHeartGrantAbilityIds: Object.fromEntries(
      cheerResolutions.flatMap(({ objectId, grantedByAbilityId }) =>
        grantedByAbilityId ? [[objectId, grantedByAbilityId]] : []
      )
    ),
    requirementReductions: Object.fromEntries(
      [...liveRequirementReductions.entries()].map(([cardId, reduction]) => [
        createPublicObjectId(cardId),
        reduction,
      ])
    ),
    requirementModifiers: Object.fromEntries(
      [...liveRequirementModifiers.entries()].map(([cardId, modifiers]) => [
        createPublicObjectId(cardId),
        modifiers,
      ])
    ),
    liveCardScoreModifiers: buildLiveCardScoreModifierView(liveModifiers),
    winnerSeats: game.liveResolution.liveWinnerIds
      .map((playerId) => getSeatForPlayer(game, playerId))
      .filter((seat): seat is Seat => seat !== null),
    confirmedSeats: game.liveResolution.scoreConfirmedBy
      .map((playerId) => getSeatForPlayer(game, playerId))
      .filter((seat): seat is Seat => seat !== null),
    successLiveSelection:
      currentSuccessLiveSettlementPlayerId !== null
        ? {
            waitingSeat: currentSuccessLiveSettlementSeat,
            candidateObjectIds: successLiveSelectionCandidateIds.map(createPublicObjectId),
            canSkipToWaitingRoom:
              getManualOperationMode(game) === 'FREE' || allowRulesModeSuccessLiveSkip,
          }
        : null,
  };
}

function buildCheerHeartColorReplacementView(
  game: GameState,
  liveModifiers: readonly LiveModifierState[]
): LiveResultViewState['cheerHeartColorReplacements'] {
  const replacements: Record<Seat, LiveResultViewState['cheerHeartColorReplacements'][Seat]> = {
    FIRST: null,
    SECOND: null,
  };
  for (const modifier of liveModifiers) {
    if (modifier.kind !== 'CHEER_CARD_HEART_COLOR_REPLACEMENT') {
      continue;
    }
    const seat = getSeatForPlayer(game, modifier.playerId);
    if (!seat) {
      continue;
    }
    replacements[seat] = {
      fromColors: [...modifier.fromColors],
      toColor: modifier.toColor,
    };
  }
  return replacements;
}

function buildLiveCardScoreModifierView(
  liveModifiers: readonly LiveModifierState[]
): Record<string, number> {
  const modifiers: Record<string, number> = {};
  for (const modifier of liveModifiers) {
    if (modifier.kind !== 'SCORE' || !modifier.liveCardId) {
      continue;
    }
    const objectId = createPublicObjectId(modifier.liveCardId);
    modifiers[objectId] = (modifiers[objectId] ?? 0) + modifier.countDelta;
  }
  return modifiers;
}

function buildFrontInfo(card: CardInstance): ViewFrontCardInfo {
  if (isMemberCardData(card.data)) {
    return {
      cardCode: card.data.cardCode,
      nameJp: card.data.nameJp,
      nameCn: card.data.nameCn,
      cardType: card.data.cardType,
      cost: card.data.cost,
      blade: card.data.blade,
      hearts: card.data.hearts.map((heart) => ({ color: heart.color, count: heart.count })),
      bladeHearts: card.data.bladeHearts?.map((item) => ({ ...item })),
      cardTextJp: card.data.cardTextJp,
      cardTextCn: card.data.cardTextCn,
    };
  }

  if (isLiveCardData(card.data)) {
    return {
      cardCode: card.data.cardCode,
      nameJp: card.data.nameJp,
      nameCn: card.data.nameCn,
      cardType: card.data.cardType,
      score: card.data.score,
      requiredHearts: buildViewHeartRequirement(card.data.requirements),
      bladeHearts: card.data.bladeHearts?.map((item) => ({ ...item })),
      cardTextJp: card.data.cardTextJp,
      cardTextCn: card.data.cardTextCn,
    };
  }

  return {
    cardCode: card.data.cardCode,
    nameJp: card.data.nameJp,
    nameCn: card.data.nameCn,
    cardType: card.data.cardType,
    cardTextJp: card.data.cardTextJp,
    cardTextCn: card.data.cardTextCn,
  };
}

function buildStageMemberFrontInfo(
  card: CardInstance,
  hearts: readonly { readonly color: HeartColor; readonly count: number }[],
  blade: number,
  cost: number
): ViewFrontCardInfo {
  const frontInfo = buildFrontInfo(card);
  if (!isMemberCardData(card.data)) {
    return frontInfo;
  }

  const modifierDelta = buildMemberModifierDelta(
    card.data.hearts,
    hearts,
    card.data.blade,
    blade,
    card.data.cost,
    cost
  );

  return {
    ...frontInfo,
    blade,
    hearts: hearts.map((heart) => ({ color: heart.color, count: heart.count })),
    ...(modifierDelta ? { modifierDelta } : {}),
  };
}

function buildMemberModifierDelta(
  printedHearts: readonly { readonly color: HeartColor; readonly count: number }[],
  effectiveHearts: readonly { readonly color: HeartColor; readonly count: number }[],
  printedBlade: number,
  effectiveBlade: number,
  printedCost: number,
  effectiveCost: number
): ViewMemberModifierDelta | undefined {
  const heartDeltas = buildHeartDeltas(printedHearts, effectiveHearts);
  const bladeDelta = effectiveBlade - printedBlade;
  const costDelta = effectiveCost - printedCost;
  if (costDelta === 0 && bladeDelta === 0 && heartDeltas.length === 0) {
    return undefined;
  }

  return {
    ...(costDelta !== 0 ? { costDelta } : {}),
    ...(bladeDelta !== 0 ? { bladeDelta } : {}),
    ...(heartDeltas.length > 0 ? { heartDeltas } : {}),
  };
}

function buildHeartDeltas(
  printedHearts: readonly { readonly color: HeartColor; readonly count: number }[],
  effectiveHearts: readonly { readonly color: HeartColor; readonly count: number }[]
): readonly { readonly color: HeartColor; readonly count: number }[] {
  const printedCounts = countHeartsByColor(printedHearts);
  const effectiveCounts = countHeartsByColor(effectiveHearts);
  const colors = new Set<HeartColor>([...printedCounts.keys(), ...effectiveCounts.keys()]);
  return [...colors]
    .map((color) => ({
      color,
      count: (effectiveCounts.get(color) ?? 0) - (printedCounts.get(color) ?? 0),
    }))
    .filter((heart) => heart.count !== 0);
}

function countHeartsByColor(
  hearts: readonly { readonly color: HeartColor; readonly count: number }[]
): ReadonlyMap<HeartColor, number> {
  const counts = new Map<HeartColor, number>();
  for (const heart of hearts) {
    counts.set(heart.color, (counts.get(heart.color) ?? 0) + heart.count);
  }
  return counts;
}

function buildViewHeartRequirement(requirement: HeartRequirement): ViewHeartRequirement {
  const colorRequirements: Partial<Record<HeartColor, number>> = {};
  for (const [color, count] of requirement.colorRequirements) {
    if (count > 0) {
      colorRequirements[color] = count;
    }
  }

  return {
    colorRequirements,
    totalRequired: requirement.totalRequired,
  };
}

function buildPermissionViewState(
  game: GameState,
  viewerPlayerId: string,
  viewerSeat: Seat,
  options: { readonly allowRulesModeSuccessLiveSkip: boolean }
): PermissionViewState {
  const search = getHextechSearch(game);
  if (search && !game.isEnded)
    return {
      availableCommands:
        search.source.playerId === viewerPlayerId
          ? [
              buildCommandHint(GameCommandType.RESOLVE_HEXTECH_SEARCH, {
                params: { instanceId: search.source.instanceId },
              }),
            ]
          : [],
    };
  const selection = game.hextech?.draft?.pending;
  if (selection) {
    const ownOffer =
      selection.offers[game.players.findIndex((player) => player.id === viewerPlayerId)];
    const commands = [
      GameCommandType.SELECT_HEXTECH,
      ...(ownOffer?.candidates.some((candidate) => !candidate.rerolled)
        ? [GameCommandType.REROLL_HEXTECH]
        : []),
    ];
    return {
      availableCommands: filterCommandHintsByPolicy(
        game,
        viewerPlayerId,
        commands.map((command) =>
          buildCommandHint(command, { params: { selectionTurn: selection.turn } })
        )
      ),
    };
  }
  const pendingSpecialPlay = game.pendingSpecialMemberPlay ?? null;
  if (pendingSpecialPlay) {
    const pendingUi = getSpecialMemberPlayPendingUiConfig(pendingSpecialPlay);
    const hints =
      pendingSpecialPlay.playerId === viewerPlayerId
        ? [
            buildCommandHint(GameCommandType.CONFIRM_SPECIAL_MEMBER_PLAY, {
              params: {
                pendingId: pendingSpecialPlay.id,
                requiredCount: pendingUi?.minSelectableObjects ?? 0,
              },
            }),
            buildCommandHint(GameCommandType.CANCEL_SPECIAL_MEMBER_PLAY, {
              params: { pendingId: pendingSpecialPlay.id },
            }),
          ]
        : [];
    return {
      availableCommands: filterCommandHintsByPolicy(game, viewerPlayerId, hints),
    };
  }

  const availableActionTypes = inferAvailableActionTypes(game);
  const canUsePhaseCommands = canViewerUsePhaseCommands(game, viewerPlayerId, viewerSeat);
  const allowSharedOwnDeskCommands =
    getManualOperationMode(game) === 'FREE' &&
    game.currentSubPhase !== SubPhase.RESULT_ANIMATION &&
    game.currentSubPhase !== SubPhase.RESULT_SETTLEMENT;
  const phaseHints = availableActionTypes
    .filter(
      (command) =>
        canUsePhaseCommands ||
        (allowSharedOwnDeskCommands &&
          isOwnDeskFreeDragWindow(game.currentPhase, game.currentSubPhase) &&
          isOwnDeskFreeDragCommand(command))
    )
    .map((command) => buildPhaseCommandHint(command, game, viewerPlayerId, viewerSeat, options))
    .filter((hint): hint is ViewCommandHint => hint !== null);
  const activeEffectPhaseHints = game.activeEffect
    ? phaseHints.filter((hint) => hint.command !== GameCommandType.OPEN_INSPECTION)
    : phaseHints;

  if (!game.inspectionContext) {
    return {
      availableCommands: filterCommandHintsByPolicy(
        game,
        viewerPlayerId,
        mergeCommandHints(
          activeEffectPhaseHints,
          buildActiveEffectCommandHints(game, viewerPlayerId),
          buildPendingCostCommandHints(game, viewerPlayerId, viewerSeat)
        )
      ),
    };
  }

  const inspectionSeat = getSeatForPlayer(
    game,
    game.inspectionContext.viewerPlayerId ?? game.inspectionContext.ownerPlayerId
  );
  if (inspectionSeat !== viewerSeat) {
    // 检视期间不支持并发检视，非检视所有者不应看到 OPEN_INSPECTION 为可用命令
    return {
      availableCommands: filterCommandHintsByPolicy(
        game,
        viewerPlayerId,
        mergeCommandHints(
          phaseHints.filter((hint) => hint.command !== GameCommandType.OPEN_INSPECTION),
          buildActiveEffectCommandHints(game, viewerPlayerId),
          buildPendingCostCommandHints(game, viewerPlayerId, viewerSeat)
        )
      ),
    };
  }

  const activeEffectControlsInspection = isActiveEffectControlledInspection(game, viewerPlayerId);
  const inspectionPhaseHints = activeEffectControlsInspection
    ? phaseHints.filter(
        (hint) => !ACTIVE_EFFECT_INSPECTION_COMMAND_TYPES.has(hint.command as GameCommandType)
      )
    : activeEffectPhaseHints;

  return {
    availableCommands: filterCommandHintsByPolicy(
      game,
      viewerPlayerId,
      mergeCommandHints(
        inspectionPhaseHints,
        activeEffectControlsInspection
          ? []
          : buildInspectionCommandHints(game, viewerPlayerId, viewerSeat, {
              skipOpenInspection: !!game.activeEffect,
            }),
        buildActiveEffectCommandHints(game, viewerPlayerId),
        buildPendingCostCommandHints(game, viewerPlayerId, viewerSeat)
      )
    ),
  };
}

function filterCommandHintsByPolicy(
  game: GameState,
  viewerPlayerId: string,
  hints: readonly ViewCommandHint[]
): readonly ViewCommandHint[] {
  return hints.filter((hint) =>
    isPlayerCommandAllowedByPolicy(game, viewerPlayerId, hint.command as GameCommandType)
  );
}

function buildActiveEffectCommandHints(
  game: GameState,
  viewerPlayerId: string
): readonly ViewCommandHint[] {
  if (!game.activeEffect) {
    return [];
  }
  if (
    game.activeEffect.publicCardSelectionAutoAdvanceAt === undefined &&
    game.activeEffect.publicEffectChoiceAutoAdvanceAt === undefined &&
    game.activeEffect.publicRevealAutoAdvanceAt === undefined &&
    game.activeEffect.awaitingPlayerId !== viewerPlayerId
  ) {
    return [];
  }

  return [
    buildCommandHint(GameCommandType.CONFIRM_EFFECT_STEP, {
      params: {
        effectId: game.activeEffect.id,
        ...(game.activeEffect.publicCardSelectionAutoAdvanceAt !== undefined
          ? {
              publicCardSelectionAutoAdvanceAt: game.activeEffect.publicCardSelectionAutoAdvanceAt,
            }
          : {}),
        ...(game.activeEffect.publicEffectChoiceAutoAdvanceAt !== undefined
          ? {
              publicEffectChoiceAutoAdvanceAt: game.activeEffect.publicEffectChoiceAutoAdvanceAt,
            }
          : {}),
        ...(game.activeEffect.publicRevealAutoAdvanceAt !== undefined &&
        game.activeEffect.publicRevealGeneration !== undefined
          ? {
              publicRevealAutoAdvanceAt: game.activeEffect.publicRevealAutoAdvanceAt,
              publicRevealGeneration: game.activeEffect.publicRevealGeneration,
            }
          : {}),
      },
    }),
  ];
}

function buildPendingCostCommandHints(
  game: GameState,
  viewerPlayerId: string,
  viewerSeat: Seat
): readonly ViewCommandHint[] {
  if (!game.pendingCostPayment || game.pendingCostPayment.playerId !== viewerPlayerId) {
    return [];
  }

  return [
    buildCommandHint(GameCommandType.CONFIRM_COST_PAYMENT, {
      scope: createCommandScope({
        zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'ENERGY_ZONE')],
        cardIds: game.pendingCostPayment.payableEnergyCardIds,
      }),
      params: {
        paymentId: game.pendingCostPayment.id,
        requiredCount: game.pendingCostPayment.finalEnergyCost,
      },
    }),
  ];
}

function canViewerUsePhaseCommands(
  game: GameState,
  viewerPlayerId: string,
  viewerSeat: Seat
): boolean {
  if (game.currentSubPhase === SubPhase.RESULT_SCORE_CONFIRM) {
    return true;
  }

  if (game.currentSubPhase === SubPhase.RESULT_ANIMATION) {
    return game.liveResolution.liveWinnerIds.includes(viewerPlayerId);
  }

  if (game.currentSubPhase === SubPhase.RESULT_SETTLEMENT) {
    const currentSettlementPlayerId = getCurrentSuccessLiveSettlementPlayerId(game);
    return currentSettlementPlayerId !== null
      ? currentSettlementPlayerId === viewerPlayerId
      : game.liveResolution.liveWinnerIds.includes(viewerPlayerId);
  }

  const waitingForSeat =
    game.waitingPlayerId !== null ? getSeatForPlayer(game, game.waitingPlayerId) : null;
  return waitingForSeat !== null
    ? waitingForSeat === viewerSeat
    : isPlayerActive(game, viewerPlayerId);
}

function mergeCommandHints(
  ...hintGroups: readonly (readonly ViewCommandHint[])[]
): readonly ViewCommandHint[] {
  const merged = new Map<string, ViewCommandHint>();
  for (const hints of hintGroups) {
    for (const hint of hints) {
      merged.set(hint.command, hint);
    }
  }
  return [...merged.values()];
}

function inferAvailableActionTypes(game: GameState): readonly GameCommandType[] {
  const hasUnresolvedAbilityOrCost = hasPendingAbilityOrChoice(game);
  switch (game.currentPhase) {
    case GamePhase.MULLIGAN_PHASE:
      return [GameCommandType.MULLIGAN];
    case GamePhase.MAIN_PHASE:
      return [...MAIN_PHASE_ACTIVE_PLAYER_COMMAND_TYPES, GameCommandType.END_PHASE];
    case GamePhase.LIVE_SET_PHASE: {
      const isLiveSetPlayerWindow =
        game.currentSubPhase === SubPhase.LIVE_SET_FIRST_PLAYER ||
        game.currentSubPhase === SubPhase.LIVE_SET_SECOND_PLAYER;
      return [
        GameCommandType.SET_LIVE_CARD,
        ...(isLiveSetPlayerWindow ? [GameCommandType.UNSET_LIVE_CARD] : []),
        ...(isOwnDeskFreeDragWindow(game.currentPhase, game.currentSubPhase)
          ? OWN_DESK_FREE_DRAG_COMMAND_TYPES
          : []),
        GameCommandType.CONFIRM_STEP,
      ];
    }
    case GamePhase.PERFORMANCE_PHASE:
      if (game.currentSubPhase === SubPhase.PERFORMANCE_JUDGMENT) {
        return getManualOperationMode(game) === 'RULES'
          ? [...PERFORMANCE_SUCCESS_INTERACTION_COMMAND_TYPES, GameCommandType.CONFIRM_STEP]
          : PERFORMANCE_SUCCESS_INTERACTION_COMMAND_TYPES;
      }
      if (game.currentSubPhase === SubPhase.PERFORMANCE_LIVE_START_EFFECTS) {
        return PERFORMANCE_LIVE_START_COMMAND_TYPES;
      }
      if (game.currentSubPhase === SubPhase.PERFORMANCE_REVEAL) {
        // PERFORMANCE_REVEAL 是自动化子阶段（requiresUserAction: false），
        // 由 REVEAL_LIVE_CARDS 事件驱动推进，不属于玩家交互窗口
        return [];
      }
      return [...OWN_DESK_FREE_DRAG_COMMAND_TYPES, GameCommandType.CONFIRM_STEP];
    case GamePhase.LIVE_RESULT_PHASE:
      if (isResultSuccessEffectSubPhase(game.currentSubPhase)) {
        return RESULT_SUCCESS_EFFECT_COMMAND_TYPES;
      }
      if (game.currentSubPhase === SubPhase.RESULT_SCORE_CONFIRM) {
        return [
          ...OWN_DESK_FREE_DRAG_COMMAND_TYPES,
          ...(hasUnresolvedAbilityOrCost ? [] : [GameCommandType.SUBMIT_SCORE]),
        ];
      }
      if (game.currentSubPhase === SubPhase.RESULT_ANIMATION) {
        return [...OWN_DESK_FREE_DRAG_COMMAND_TYPES, GameCommandType.CONFIRM_STEP];
      }
      if (game.currentSubPhase === SubPhase.RESULT_SETTLEMENT) {
        return [
          ...OWN_DESK_FREE_DRAG_COMMAND_TYPES,
          GameCommandType.SELECT_SUCCESS_LIVE,
          GameCommandType.CONFIRM_STEP,
        ];
      }
      if (game.currentSubPhase === SubPhase.RESULT_TURN_END) {
        // RESULT_TURN_END 是自动化子阶段（requiresUserAction: false），
        // 由 FINALIZE_LIVE_RESULT 事件驱动推进，不允许手动命令
        return [];
      }
      return [...OWN_DESK_FREE_DRAG_COMMAND_TYPES, GameCommandType.CONFIRM_STEP];
    default:
      return [];
  }
}

function buildInspectionCommandHints(
  game: GameState,
  viewerPlayerId: string,
  viewerSeat: Seat,
  options: { readonly skipOpenInspection?: boolean } = {}
): readonly ViewCommandHint[] {
  const inspectionOwnerId = game.inspectionContext?.ownerPlayerId ?? viewerPlayerId;
  const ownedCardCount = game.inspectionZone.cardIds.filter(
    (cardId) => game.cardRegistry.get(cardId)?.ownerId === inspectionOwnerId
  ).length;
  const ownedCardIds = getOwnedCardIds(game.inspectionZone.cardIds, game, inspectionOwnerId);
  const unrevealedOwnedCardIds = ownedCardIds.filter(
    (cardId) => !game.inspectionZone.revealedCardIds.includes(cardId)
  );
  const sourceSuffix =
    game.inspectionContext?.sourceZone === ZoneType.ENERGY_DECK ? 'ENERGY_DECK' : 'MAIN_DECK';
  const inspectionZoneKey = createOwnedViewZoneKey(viewerSeat, 'INSPECTION_ZONE');
  const hints: ViewCommandHint[] = [];

  if (options.skipOpenInspection !== true) {
    hints.push(
      buildCommandHint(GameCommandType.OPEN_INSPECTION, {
        scope: createCommandScope({
          zoneKeys: [createOwnedViewZoneKey(viewerSeat, sourceSuffix)],
        }),
        params: {
          sourceZone: game.inspectionContext?.sourceZone,
        },
      })
    );
  }

  if (unrevealedOwnedCardIds.length > 0) {
    hints.push(
      buildCommandHint(GameCommandType.REVEAL_INSPECTED_CARD, {
        scope: createCommandScope({
          zoneKeys: [inspectionZoneKey],
          cardIds: unrevealedOwnedCardIds,
        }),
      })
    );
  }

  if (ownedCardIds.length > 0) {
    const inspectionScope = createCommandScope({
      zoneKeys: [inspectionZoneKey],
      cardIds: ownedCardIds,
    });
    hints.push(
      buildCommandHint(GameCommandType.MOVE_INSPECTED_CARD_TO_TOP, {
        scope: inspectionScope,
      }),
      buildCommandHint(GameCommandType.MOVE_INSPECTED_CARD_TO_BOTTOM, {
        scope: inspectionScope,
      }),
      buildCommandHint(GameCommandType.MOVE_INSPECTED_CARD_TO_ZONE, {
        scope: inspectionScope,
      }),
      buildCommandHint(GameCommandType.FINISH_INSPECTION_WITH_ARRANGEMENT, {
        scope: inspectionScope,
        params: {
          sourceZone: game.inspectionContext?.sourceZone,
          requiresAllRemainingInspectionCards: true,
        },
      })
    );
  }

  if (ownedCardCount > 1) {
    hints.push(
      buildCommandHint(GameCommandType.REORDER_INSPECTED_CARD, {
        scope: createCommandScope({
          zoneKeys: [inspectionZoneKey],
          cardIds: ownedCardIds,
        }),
      })
    );
  }

  hints.push(
    buildCommandHint(GameCommandType.FINISH_INSPECTION, {
      enabled: ownedCardCount === 0,
      reason: ownedCardCount === 0 ? undefined : '仍有未处理的检视区卡牌',
      scope: createCommandScope({
        zoneKeys: [inspectionZoneKey],
      }),
      params: {
        requiresEmptyInspectionZone: true,
      },
    })
  );

  for (const command of BLOCKED_DURING_INSPECTION_COMMAND_TYPES) {
    hints.push(
      buildCommandHint(command, {
        enabled: false,
        reason: '当前处于检视流程，请先完成检视',
      })
    );
  }

  return hints;
}

function buildPhaseCommandHint(
  command: GameCommandType,
  game: GameState,
  viewerPlayerId: string,
  viewerSeat: Seat,
  options: { readonly allowRulesModeSuccessLiveSkip: boolean }
): ViewCommandHint | null {
  switch (command) {
    case GameCommandType.MULLIGAN:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'HAND')],
        }),
      });
    case GameCommandType.SET_LIVE_CARD:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'HAND')],
        }),
      });
    case GameCommandType.UNSET_LIVE_CARD: {
      const viewer = game.players.find((player) => player.id === viewerPlayerId);
      const cardIds = getLiveSetCardIdsForPlayer(game, viewerPlayerId).filter(
        (cardId) => viewer?.liveZone.cardStates.get(cardId)?.face === FaceState.FACE_DOWN
      );
      return buildCommandHint(command, {
        enabled: cardIds.length > 0,
        reason: cardIds.length > 0 ? undefined : '当前没有可撤回的盖牌',
        scope: createCommandScope({
          zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'LIVE_ZONE')],
          cardIds,
        }),
      });
    }
    case GameCommandType.OPEN_INSPECTION:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [
            createOwnedViewZoneKey(viewerSeat, 'MAIN_DECK'),
            createOwnedViewZoneKey(viewerSeat, 'ENERGY_DECK'),
          ],
        }),
      });
    case GameCommandType.REVEAL_CHEER_CARD:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'MAIN_DECK'), 'SHARED_RESOLUTION_ZONE'],
        }),
      });
    case GameCommandType.MOVE_RESOLUTION_CARD_TO_ZONE: {
      const ownedResolutionCardIds = getOwnedCardIds(
        game.resolutionZone.cardIds,
        game,
        viewerPlayerId
      );
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: ['SHARED_RESOLUTION_ZONE'],
          cardIds: ownedResolutionCardIds,
        }),
      });
    }
    case GameCommandType.MOVE_TABLE_CARD:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_LEFT'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_CENTER'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_RIGHT'),
            createOwnedViewZoneKey(viewerSeat, 'ENERGY_ZONE'),
            createOwnedViewZoneKey(viewerSeat, 'LIVE_ZONE'),
            createOwnedViewZoneKey(viewerSeat, 'SUCCESS_ZONE'),
            createOwnedViewZoneKey(viewerSeat, 'WAITING_ROOM'),
            createOwnedViewZoneKey(viewerSeat, 'EXILE_ZONE'),
          ],
        }),
      });
    case GameCommandType.PLAY_MEMBER_TO_SLOT: {
      // Quote only the viewer's own hand. The authority owns discounts, relay and affordability.
      const memberQueries =
        getManualOperationMode(game) === 'RULES'
          ? (game.players.find((player) => player.id === viewerPlayerId)?.hand.cardIds ?? [])
              .filter((cardId) => {
                const card = game.cardRegistry.get(cardId);
                return card && isMemberCardData(card.data);
              })
              .flatMap((cardId) =>
                [SlotPosition.LEFT, SlotPosition.CENTER, SlotPosition.RIGHT].map((targetSlot) => ({
                  cardId,
                  targetSlot,
                  result: queryNormalMemberPlay(game, {
                    playerId: viewerPlayerId,
                    cardId,
                    targetSlot,
                  }),
                }))
              )
          : [];
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [
            createOwnedViewZoneKey(viewerSeat, 'HAND'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_LEFT'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_CENTER'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_RIGHT'),
          ],
        }),
        params: {
          memberPlayQuotes: memberQueries.map(({ cardId, targetSlot, result }) => ({
            sourceObjectId: createPublicObjectId(cardId),
            targetSlot,
            ...(result.ok
              ? {
                  enabled: true,
                  energyCost: result.plan.actualEnergyCost,
                  relay: result.plan.isRelay,
                }
              : { enabled: false, reason: result.reason }),
          })),
          // Equal costs remain separate: relay and duplicate removal have different timing.
          memberOverwriteOptions: memberQueries.flatMap(({ cardId, targetSlot, result }) => {
            if (!result.ok) return [];
            const relay = result.availablePlans.find((plan) => plan.isRelay);
            const direct = result.availablePlans.find((plan) => !plan.isRelay);
            return relay?.memberToRelay && direct
              ? [
                  {
                    sourceObjectId: createPublicObjectId(cardId),
                    targetSlot,
                    targetObjectId: createPublicObjectId(relay.memberToRelay),
                    choices: [
                      { relayMode: 'SINGLE', energyCost: relay.actualEnergyCost },
                      { relayMode: 'NONE', energyCost: direct.actualEnergyCost },
                    ],
                  },
                ]
              : [];
          }),
        },
      });
    }
    case GameCommandType.MOVE_MEMBER_TO_SLOT:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [
            createOwnedViewZoneKey(viewerSeat, 'HAND'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_LEFT'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_CENTER'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_RIGHT'),
          ],
        }),
      });
    case GameCommandType.BEGIN_SPECIAL_MEMBER_PLAY: {
      const optionsByCardId = getMemberPlayOptionsByHandCardId(game, viewerPlayerId);
      const sourceCardIds = [...optionsByCardId.keys()];
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'HAND')],
          cardIds: sourceCardIds,
        }),
        params: {
          memberPlayOptionsByObjectId: Object.fromEntries(
            [...optionsByCardId.entries()].map(([cardId, options]) => [
              createPublicObjectId(cardId),
              options,
            ])
          ),
        },
      });
    }
    case GameCommandType.TAP_MEMBER:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_LEFT'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_CENTER'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_RIGHT'),
          ],
        }),
      });
    case GameCommandType.ACTIVATE_ABILITY:
    case GameCommandType.ACTIVATE_HEXTECH:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [
            createOwnedViewZoneKey(viewerSeat, 'HAND'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_LEFT'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_CENTER'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_RIGHT'),
            createOwnedViewZoneKey(viewerSeat, 'WAITING_ROOM'),
          ],
        }),
      });
    case GameCommandType.TAP_ENERGY:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'ENERGY_ZONE')],
        }),
      });
    case GameCommandType.ATTACH_ENERGY_TO_MEMBER:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [
            createOwnedViewZoneKey(viewerSeat, 'ENERGY_ZONE'),
            createOwnedViewZoneKey(viewerSeat, 'ENERGY_DECK'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_LEFT'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_CENTER'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_RIGHT'),
          ],
        }),
      });
    case GameCommandType.MOVE_PUBLIC_CARD_TO_WAITING_ROOM:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_LEFT'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_CENTER'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_RIGHT'),
            createOwnedViewZoneKey(viewerSeat, 'LIVE_ZONE'),
            createOwnedViewZoneKey(viewerSeat, 'SUCCESS_ZONE'),
          ],
        }),
      });
    case GameCommandType.MOVE_PUBLIC_CARD_TO_HAND:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_LEFT'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_CENTER'),
            createOwnedViewZoneKey(viewerSeat, 'MEMBER_RIGHT'),
            createOwnedViewZoneKey(viewerSeat, 'LIVE_ZONE'),
            createOwnedViewZoneKey(viewerSeat, 'SUCCESS_ZONE'),
            createOwnedViewZoneKey(viewerSeat, 'WAITING_ROOM'),
          ],
        }),
      });
    case GameCommandType.MOVE_PUBLIC_CARD_TO_ENERGY_DECK:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'ENERGY_ZONE')],
        }),
      });
    case GameCommandType.MOVE_OWNED_CARD_TO_ZONE:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [
            createOwnedViewZoneKey(viewerSeat, 'HAND'),
            createOwnedViewZoneKey(viewerSeat, 'MAIN_DECK'),
            createOwnedViewZoneKey(viewerSeat, 'ENERGY_DECK'),
          ],
        }),
      });
    case GameCommandType.END_PHASE:
      return buildCommandHint(command);
    case GameCommandType.CONFIRM_STEP:
      return buildResultConfirmStepHint(game, viewerPlayerId, viewerSeat, options);
    case GameCommandType.CONFIRM_PERFORMANCE_OUTCOME:
    case GameCommandType.SUBMIT_JUDGMENT:
    case GameCommandType.SUBMIT_SCORE:
      return buildCommandHint(command);
    case GameCommandType.SELECT_SUCCESS_LIVE:
      return buildSettlementSelectionHint(game, viewerPlayerId, viewerSeat, options);
    case GameCommandType.DRAW_CARD_TO_HAND:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'MAIN_DECK')],
        }),
      });
    case GameCommandType.DRAW_ENERGY_TO_ZONE:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'ENERGY_DECK')],
        }),
      });
    case GameCommandType.RETURN_HAND_CARD_TO_TOP:
      return buildCommandHint(command, {
        scope: createCommandScope({
          zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'HAND')],
        }),
      });
    default:
      return null;
  }
}

function buildResultConfirmStepHint(
  game: GameState,
  viewerPlayerId: string,
  viewerSeat: Seat,
  options: { readonly allowRulesModeSuccessLiveSkip: boolean }
): ViewCommandHint {
  if (game.currentSubPhase === SubPhase.RESULT_ANIMATION) {
    const isWinner = game.liveResolution.liveWinnerIds.includes(viewerPlayerId);
    const hasConfirmed = game.liveResolution.animationConfirmedBy.includes(viewerPlayerId);
    return buildCommandHint(GameCommandType.CONFIRM_STEP, {
      enabled: isWinner && !hasConfirmed,
      reason: !isWinner
        ? '当前玩家不需要播放胜者动画'
        : hasConfirmed
          ? '已完成胜者动画'
          : undefined,
      params: {
        subPhase: game.currentSubPhase,
      },
    });
  }

  if (game.currentSubPhase === SubPhase.RESULT_SETTLEMENT) {
    const isWinner = game.liveResolution.liveWinnerIds.includes(viewerPlayerId);
    const currentSettlementPlayerId = getCurrentSuccessLiveSettlementPlayerId(game);
    const allSettlementsCompleted = haveAllSuccessLiveSettlementsCompleted(game);
    const hasCandidates = hasPendingSuccessLiveSelection(game, viewerPlayerId);
    const isCurrentSettlementPlayer = currentSettlementPlayerId === viewerPlayerId;
    const hasConfirmedSettlement =
      game.liveResolution.settlementConfirmedBy.includes(viewerPlayerId);
    const enabled =
      isWinner &&
      (allSettlementsCompleted ||
        (isCurrentSettlementPlayer && !hasConfirmedSettlement && !hasCandidates));
    const reason = !isWinner
      ? '当前玩家不是本轮胜者'
      : allSettlementsCompleted
        ? undefined
        : !isCurrentSettlementPlayer
          ? '等待当前胜者完成成功 Live 选择'
          : hasCandidates
            ? getManualOperationMode(game) === 'RULES' && !options.allowRulesModeSuccessLiveSkip
              ? '请先选择1张成功 Live'
              : '请先选择成功 Live，或使用全部放置入休息室'
            : hasConfirmedSettlement
              ? '已确认结算'
              : undefined;
    return buildCommandHint(GameCommandType.CONFIRM_STEP, {
      enabled,
      reason,
      params: {
        subPhase: game.currentSubPhase,
      },
    });
  }

  return buildCommandHint(GameCommandType.CONFIRM_STEP, {
    params: {
      subPhase: game.currentSubPhase,
    },
  });
}

function buildSettlementSelectionHint(
  game: GameState,
  viewerPlayerId: string,
  viewerSeat: Seat,
  options: { readonly allowRulesModeSuccessLiveSkip: boolean }
): ViewCommandHint {
  const isWinner = game.liveResolution.liveWinnerIds.includes(viewerPlayerId);
  const hasMoved = game.liveResolution.successCardMovedBy.includes(viewerPlayerId);
  const currentSettlementPlayerId = getCurrentSuccessLiveSettlementPlayerId(game);
  const isActivePerformer = game.players[game.activePlayerIndex]?.id === viewerPlayerId;
  const canSelectDuringPerformance =
    (game.currentPhase === GamePhase.PERFORMANCE_PHASE &&
      game.currentSubPhase === SubPhase.PERFORMANCE_JUDGMENT) ||
    (game.currentPhase === GamePhase.LIVE_RESULT_PHASE &&
      isResultSuccessEffectSubPhase(game.currentSubPhase));
  const ownedLiveCardIds =
    game.currentSubPhase === SubPhase.RESULT_SETTLEMENT
      ? getSuccessLiveSelectionCandidateIds(game, viewerPlayerId)
      : getOwnedCardIds(
          game.players.find((player) => player.id === viewerPlayerId)?.liveZone.cardIds ?? [],
          game,
          viewerPlayerId
        ).filter((cardId) => canLiveCardEnterSuccessZone(game, viewerPlayerId, cardId));
  const enabled = hasMoved
    ? false
    : canSelectDuringPerformance
      ? isActivePerformer
      : isWinner && currentSettlementPlayerId === viewerPlayerId && ownedLiveCardIds.length > 0;
  let reason: string | undefined;
  if (hasMoved) {
    reason = '已选择成功 Live 卡';
  } else if (canSelectDuringPerformance) {
    reason = isActivePerformer ? undefined : '当前不是你的表演阶段';
  } else if (!isWinner) {
    reason = '当前玩家不是本轮胜者';
  } else if (currentSettlementPlayerId !== viewerPlayerId) {
    reason = '当前不是你的成功 Live 结算顺序';
  } else if (ownedLiveCardIds.length === 0) {
    reason = '没有可进入成功区的成功 Live';
  }

  return buildCommandHint(GameCommandType.SELECT_SUCCESS_LIVE, {
    enabled,
    reason,
    scope: createCommandScope({
      zoneKeys: [createOwnedViewZoneKey(viewerSeat, 'LIVE_ZONE')],
      cardIds: ownedLiveCardIds,
    }),
    params: {
      canSkipSuccessLiveSelection:
        game.currentSubPhase === SubPhase.RESULT_SETTLEMENT &&
        currentSettlementPlayerId === viewerPlayerId &&
        (getManualOperationMode(game) === 'FREE' || options.allowRulesModeSuccessLiveSkip),
    },
  });
}

function buildHextechAbilityView(
  game: GameState,
  viewerPlayerId: string
): Pick<import('./types.js').HextechViewState, 'abilities' | 'pendingSearch'> {
  if (game.isEnded) return {};
  const cards = (playerId: string, ids: readonly string[]) => {
    const player = getPlayerById(game, playerId)!;
    return ids
      .map((id) => {
        const card = getCardById(game, id)!;
        return {
          objectId: createPublicObjectId(id),
          frontInfo: buildFrontInfo(card),
          zone: player.hand.cardIds.includes(id)
            ? '手牌'
            : player.mainDeck.cardIds.includes(id)
              ? '主卡组'
              : player.waitingRoom.cardIds.includes(id)
                ? '休息室'
                : '成员区',
        };
      })
      .sort(
        (a, b) =>
          a.frontInfo.cardCode.localeCompare(b.frontInfo.cardCode) ||
          a.objectId.localeCompare(b.objectId)
      );
  };
  const search = getHextechSearch(game);
  return {
    ...(search
      ? {
          pendingSearch: {
            instanceId: search.source.instanceId,
            ownerSeat: getSeatForPlayer(game, search.source.playerId)!,
            ...(search.source.playerId === viewerPlayerId
              ? {
                  requiredCount: search.count,
                  candidates: cards(viewerPlayerId, search.candidates),
                }
              : {}),
          },
        }
      : {}),
    abilities: (game.hextech?.owned ?? []).flatMap((owned) => {
      const action = getHextechActivation(game, viewerPlayerId, owned.instanceId);
      return action
        ? [
            {
              instanceId: owned.instanceId,
              min: action.min,
              max: action.max,
              selectionLabel:
                action.kind === 'DARK'
                  ? '继续后依次选择合法目标和支付代价；完成前可以放弃。'
                  : action.kind === 'ACTIVATED_DISCARD_DRAW'
                    ? '请选择要放置入休息室的手牌'
                    : '请选择要待机的己方成员',
              candidates: cards(viewerPlayerId, action.candidates),
            },
          ]
        : [];
    }),
  };
}

function buildHextechSelectionView(
  game: GameState,
  viewerPlayerId: string
): NonNullable<import('./types.js').HextechViewState['selection']> {
  const pending = game.hextech!.draft!.pending!;
  const offer = pending.offers[game.players.findIndex((player) => player.id === viewerPlayerId)];
  return {
    turn: pending.turn,
    rarity: pending.rarity,
    lockedSeats: pending.offers.flatMap((entry, index) =>
      entry.selectedIndex === undefined ? [] : [getSeatByPlayerIndex(index)]
    ),
    ownOffer: {
      selectedIndex: offer.selectedIndex,
      candidates: offer.candidates.map((candidate) => {
        const definition = getHextechDefinition(candidate.definitionId)!;
        return { ...candidate, name: definition.name, rulesText: definition.rulesText };
      }),
    },
  };
}

function buildCommandHint(
  command: GameCommandType,
  options: {
    enabled?: boolean;
    reason?: string;
    scope?: ViewCommandScope;
    params?: Readonly<Record<string, unknown>>;
  } = {}
): ViewCommandHint {
  return {
    command,
    enabled: options.enabled ?? true,
    reason: options.reason,
    scope: options.scope,
    params: options.params,
  };
}

function createCommandScope(options: {
  zoneKeys?: readonly ViewZoneKey[];
  cardIds?: readonly string[];
}): ViewCommandScope | undefined {
  const zoneKeys = options.zoneKeys?.filter((zoneKey): zoneKey is ViewZoneKey => !!zoneKey) ?? [];
  const objectIds =
    options.cardIds?.map((cardId) => createPublicObjectId(cardId)).filter(Boolean) ?? [];

  if (zoneKeys.length === 0 && objectIds.length === 0) {
    return undefined;
  }

  return {
    zoneKeys: zoneKeys.length > 0 ? zoneKeys : undefined,
    objectIds: objectIds.length > 0 ? objectIds : undefined,
  };
}

function getOwnedCardIds(
  cardIds: readonly string[],
  game: GameState,
  viewerPlayerId: string
): readonly string[] {
  return cardIds.filter((cardId) => game.cardRegistry.get(cardId)?.ownerId === viewerPlayerId);
}

/** Conditional status uses the same visibility boundary as LIVE modifier inspection. */
function darkHextechStatus(
  game: GameState,
  ownerId: string,
  instanceId: string,
  effect: string
): string | undefined {
  const target = game.players.find((player) =>
    ['solo-exam', 'multi-song-tax', 'double-exam', 'reserve-inspection'].includes(effect)
      ? player.id !== ownerId
      : player.id === ownerId
  )!;
  if (['solo-exam', 'multi-song-tax', 'double-exam', 'all-in-song'].includes(effect)) {
    if (
      target.liveZone.cardIds.some(
        (id) => target.liveZone.cardStates.get(id)?.face === FaceState.FACE_DOWN
      )
    )
      return '等待翻牌后判定';
    const count = target.liveZone.cardIds.filter((id) => {
      const card = getCardById(game, id);
      return card && isLiveCardData(card.data);
    }).length;
    return (['solo-exam', 'all-in-song'].includes(effect) ? count === 1 : count >= 2)
      ? '当前条件成立'
      : '当前条件未成立';
  }
  if (effect === 'reserve-inspection')
    return target.energyZone.cardIds.filter(
      (id) => target.energyZone.cardStates.get(id)?.orientation !== OrientationState.WAITING
    ).length >= 2
      ? '当前条件成立：对方至少2张活跃能量'
      : '当前条件未成立：对方活跃能量不足2张';
  if (effect === 'silent-column') {
    const lock = game.hextech?.columnLocks?.find((entry) => entry.sourceInstanceId === instanceId);
    return lock
      ? isDarkColumnLockActive(game, lock)
        ? '纵列封锁生效中'
        : '封锁暂时无效'
      : '未绑定成员或来源已离场';
  }
  if (effect === 'position-mishap') {
    if (game.hextech?.pendingAcquisition?.sourceInstanceId === instanceId)
      return '正在处理获得时换位';
    if (game.hextech?.acquisitionQueue?.includes(instanceId)) return '等待处理获得时效果';
    return game.liveResolution.liveModifiers.some(
      (modifier) =>
        modifier.kind === 'BLADE' &&
        'sourceHextechInstanceId' in modifier &&
        modifier.sourceHextechInstanceId === instanceId
    )
      ? '所选成员棒−2，直到本回合LIVE结束'
      : '获得时效果已处理';
  }
  if (['borrow-now', 'burning-stage', 'farewell-gift'].includes(effect))
    return game.hextech?.uses?.some(
      (use) => use.instanceId === instanceId && use.turn === game.turnCount
    )
      ? '本回合临时效果生效中'
      : '本回合尚未发动';
  return undefined;
}
