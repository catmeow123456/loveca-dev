import type { GameState } from '../../../domain/entities/game.js';
import type { MemberStateChangeCause } from '../../../domain/events/game-events.js';
import { OrientationState } from '../../../shared/types/enums.js';
import { setMembersOrientation } from '../../effects/member-state.js';
import { getStageMemberCardIdsMatching } from '../../effects/stage-targets.js';
import {
  enqueueMemberStateChangedTriggersFromOrientationResult,
  type EnqueueTriggeredCardEffectsForMemberStateChanged,
} from './member-state-changed-triggers.js';

export interface WaitStageMembersResult {
  readonly gameState: GameState;
  readonly actuallyWaitedMemberCardIds: readonly string[];
  readonly memberStateChangedEventIds: readonly string[];
}

export function waitStageMembersAndEnqueueTriggers(
  game: GameState,
  options: {
    readonly playerId: string;
    readonly memberCardIds: readonly string[];
    readonly cause: MemberStateChangeCause;
    readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffectsForMemberStateChanged;
  }
): WaitStageMembersResult {
  const onStage = getStageMemberCardIdsMatching(game, options.playerId, () => true);
  const targets = [...new Set(options.memberCardIds)].filter((id) => onStage.includes(id));
  const result = setMembersOrientation(
    game,
    options.playerId,
    targets,
    OrientationState.WAITING,
    options.cause
  );
  const triggerResult = enqueueMemberStateChangedTriggersFromOrientationResult(
    game,
    result ?? { gameState: game },
    options.enqueueTriggeredCardEffects
  );
  return {
    gameState: triggerResult.gameState,
    actuallyWaitedMemberCardIds: result?.updatedMemberCardIds ?? [],
    memberStateChangedEventIds: triggerResult.memberStateChangedEvents.map(
      (event) => event.eventId
    ),
  };
}
