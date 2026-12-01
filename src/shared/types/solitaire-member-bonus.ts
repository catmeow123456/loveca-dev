import type { HeartIcon } from '../../domain/entities/card.js';
import type { SlotPosition } from './enums.js';

export const MAX_SOLITAIRE_BONUS = 99;

export interface SolitaireMemberBonus {
  readonly blade: number;
  readonly hearts: readonly HeartIcon[];
}

export interface SolitaireBonusEdit extends SolitaireMemberBonus {
  readonly cardId: string;
  readonly lifecycleId: string;
  readonly windowId: string;
}

export interface SolitaireBonusMember {
  readonly cardId: string;
  readonly lifecycleId: string;
  readonly slot: SlotPosition;
  readonly applied: SolitaireMemberBonus;
  readonly pending?: SolitaireMemberBonus;
}

export interface SolitaireBonusView {
  readonly windowId: string;
  readonly blockedReason: string | null;
  readonly bladeLocked: boolean;
  readonly deferred: boolean;
  readonly members: readonly SolitaireBonusMember[];
}
