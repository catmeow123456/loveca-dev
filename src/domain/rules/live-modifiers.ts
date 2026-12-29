import { isCardAbilitySuppressedByDarkHextech } from '../hextech/suppression.js';
import { baseLiveRequirement } from './battle-ruleset.js';
import { collectHextechLiveModifiers } from '../hextech/modifiers.js';
import { getHextechBladeHearts } from '../hextech/bonuses.js';
import {
  BladeHeartEffect,
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../shared/types/enums.js';
import {
  isLiveCardData,
  isEnergyCardData,
  isMemberCardData,
  type BladeHeartItem,
  type HeartIcon,
  type HeartRequirement,
  type LiveCardData,
} from '../entities/card.js';
import type {
  GameState,
  LiveModifierState,
  LiveModifierVisibilityDependency,
  LiveRequirementModifierState,
  LiveResolutionState,
  MemberHeartColorSnapshotContribution,
} from '../entities/game.js';
import { getCardById, getOpponent, getPlayerById } from '../entities/game.js';
import { findMemberSlot } from '../entities/player.js';
import { getAllMemberCardIds } from '../entities/zone.js';
import { cardCodeMatchesBase, getBaseCardCode } from '../../shared/utils/card-code.js';
import {
  cardBelongsToGroup,
  cardBelongsToUnit,
  cardNameMatchesAnyAlias,
  hasAtLeastDifferentNamedCards,
} from '../../shared/utils/card-identity.js';
import { toPlayerLocalSlotForControllerPerspective } from '../../shared/utils/slot-perspective.js';
import { hasMemberPositionMovedThisTurn } from './member-turn-state.js';
import {
  countMemberCardsBelowSourceMember,
  getCardsBelowSourceMember,
} from './member-below-queries.js';
import {
  countDistinctMemberEffectiveCostsBelowSourceMember,
  getMemberEffectiveCost,
} from './member-effective-cost.js';
import { applyHeartRequirementModifiers } from './live-requirement-modifiers.js';
import { hasLiveWithoutLiveStartOrSuccessAbility } from './live-zone-ability.js';
import {
  sumSuccessfulLiveScoreForCardEffect,
  successLiveScoreForCardEffectAtLeast,
} from './success-live-score.js';
import {
  countSuccessZoneCardsForCardEffect,
  getOwnedSuccessfulGroupScoreCardIds,
} from './success-zone-card-queries.js';

type ScoreModifierState = Extract<LiveModifierState, { readonly kind: 'SCORE' }>;
type HeartModifierState = Extract<LiveModifierState, { readonly kind: 'HEART' }>;
type MemberOriginalHeartReplacementModifierState = Extract<
  LiveModifierState,
  { readonly kind: 'MEMBER_ORIGINAL_HEART_REPLACEMENT' }
>;
type MemberOriginalBladeReplacementModifierState = Extract<
  LiveModifierState,
  { readonly kind: 'MEMBER_ORIGINAL_BLADE_REPLACEMENT' }
>;
type CheerCardHeartColorReplacementModifierState = Extract<
  LiveModifierState,
  { readonly kind: 'CHEER_CARD_HEART_COLOR_REPLACEMENT' }
>;
type BladeModifierState = Extract<LiveModifierState, { readonly kind: 'BLADE' }>;
type CheerCountModifierState = Extract<LiveModifierState, { readonly kind: 'CHEER_COUNT' }>;
type MemberCostModifierState = Extract<LiveModifierState, { readonly kind: 'MEMBER_COST' }>;
type MemberCostSetModifierState = Extract<LiveModifierState, { readonly kind: 'MEMBER_COST_SET' }>;
type RequirementModifierState = Extract<LiveModifierState, { readonly kind: 'REQUIREMENT' }>;

type LiveModifierCompatibilityProjection = Pick<
  LiveResolutionState,
  | 'playerScoreBonuses'
  | 'playerHeartBonuses'
  | 'liveRequirementReductions'
  | 'liveRequirementModifiers'
>;

export interface LiveModifierMatch {
  readonly kind?: LiveModifierState['kind'];
  readonly target?: 'SOURCE_MEMBER' | 'TARGET_MEMBER' | 'PLAYER';
  readonly playerId?: string;
  readonly liveCardId?: string;
  readonly sourceCardId?: string;
  readonly targetMemberCardId?: string;
  readonly abilityId?: string;
  readonly abilityInstanceId?: string;
}

interface ContinuousLiveModifierContext {
  readonly game: GameState;
  readonly playerId: string;
  readonly sourceCardId: string;
  readonly successLiveCount: number;
}

export type ContinuousLiveModifierVisibility =
  | { readonly kind: 'PUBLIC' }
  | {
      readonly kind: 'PLAYER_LIVE_ZONE_CONTENTS';
      readonly player: 'SELF' | 'OPPONENT';
    };

const PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY = { kind: 'PUBLIC' } as const;
const HS_PR_044_KOSUZU_BASE_CARD_CODE = 'PL!HS-PR-044';
const S_PB2_011_RIKO_BASE_CARD_CODE = 'PL!S-pb2-011';
const S_PB2_011_CONTINUOUS_CENTER_GUILTY_KISS_WAITING_AQOURS_BLADE_ABILITY_ID =
  'PL!S-pb2-011:continuous-center-guilty-kiss-waiting-aqours-blade';
const S_PB2_021_KANAN_BASE_CARD_CODE = 'PL!S-pb2-021';
const S_PB2_021_CONTINUOUS_AZALEA_GREEN_TEN_GAIN_BLADE_ABILITY_ID =
  'PL!S-pb2-021:continuous-azalea-green-ten-gain-blade';
const SELF_LIVE_ZONE_CONTENTS_VISIBILITY = {
  kind: 'PLAYER_LIVE_ZONE_CONTENTS',
  player: 'SELF',
} as const;
const OPPONENT_LIVE_ZONE_CONTENTS_VISIBILITY = {
  kind: 'PLAYER_LIVE_ZONE_CONTENTS',
  player: 'OPPONENT',
} as const;

interface ContinuousLiveModifierDefinition {
  readonly baseCardCodes: readonly string[];
  /**
   * Information used to decide whether this definition's modifiers may be projected.
   * This is intentionally required so every new continuous definition is reviewed.
   */
  readonly visibility: ContinuousLiveModifierVisibility;
  /** Read the full requirement snapshot only after both players' adjustments are known. */
  readonly dependsOnLiveRequirements?: true;
  readonly collect: (
    context: ContinuousLiveModifierContext,
    liveModifiers: readonly LiveModifierState[]
  ) => readonly LiveModifierState[];
}

interface SideSlotBladeContinuousDefinition {
  readonly baseCardCode: string;
  readonly requiredSlot: SlotPosition;
  readonly countDelta: number;
  readonly abilityId: string;
}

interface EnergyThresholdHeartContinuousDefinition {
  readonly baseCardCode: string;
  readonly heartColor: HeartColor;
  readonly abilityId: string;
}

interface SuccessScoreThresholdHeartContinuousDefinition {
  readonly baseCardCode: string;
  readonly minScore: number;
  readonly hearts: readonly HeartIcon[];
  readonly abilityId: string;
}

interface EnergyComparisonContinuousDefinition {
  readonly baseCardCode: string;
  readonly comparison: 'SELF_MORE' | 'OPPONENT_MORE';
  readonly abilityId: string;
  readonly reward:
    | {
        readonly kind: 'HEART';
        readonly heartColor: HeartColor;
        readonly count: number;
      }
    | {
        readonly kind: 'BLADE';
        readonly countDelta: number;
      };
}

interface ActiveEnergyHeartContinuousDefinition {
  readonly baseCardCode: string;
  readonly heartColor: HeartColor;
  readonly count: number;
  readonly abilityId: string;
}

interface SuccessZoneUnitHeartContinuousDefinition {
  readonly baseCardCode: string;
  readonly unitName: string;
  readonly heartColor: HeartColor;
  readonly abilityId: string;
}

interface StageHeartOpponentLiveRequirementContinuousDefinition {
  readonly baseCardCode: string;
  readonly heartColor: HeartColor;
  readonly abilityId: string;
}

interface TotalStageSixHeartContinuousDefinition {
  readonly baseCardCodes: readonly string[];
  readonly abilityId: string;
  readonly heartColors: readonly HeartColor[];
}

interface LiveCardZoneContinuousLiveModifierDefinition extends ContinuousLiveModifierDefinition {
  /** Success is the default; LIVE sources opt in and declare their own visibility. */
  readonly sourceZone?: 'LIVE' | 'SUCCESS';
  readonly nonStackingAbilityId?: string;
}

const SP_PB2_023_CONTINUOUS_ENERGY_SIX_EIGHT_GAIN_RED_HEART_ABILITY_ID =
  'PL!SP-pb2-023:continuous-energy-six-eight-gain-red-heart';
const SP_PB2_026_CONTINUOUS_ACTIVE_ENERGY_GAIN_TWO_RED_HEART_ABILITY_ID =
  'PL!SP-pb2-026:continuous-active-energy-gain-two-red-heart';
const SP_PB2_027_CONTINUOUS_ENERGY_SIX_EIGHT_GAIN_YELLOW_HEART_ABILITY_ID =
  'PL!SP-pb2-027:continuous-energy-six-eight-gain-yellow-heart';
const SP_PB2_032_CONTINUOUS_ENERGY_SIX_EIGHT_GAIN_PURPLE_HEART_ABILITY_ID =
  'PL!SP-pb2-032:continuous-energy-six-eight-gain-purple-heart';
const SP_PB2_035_CONTINUOUS_LEFT_SIDE_GAIN_TWO_BLADE_ABILITY_ID =
  'PL!SP-pb2-035:continuous-left-side-gain-two-blade';
const SP_PB2_041_CONTINUOUS_RIGHT_SIDE_GAIN_TWO_BLADE_ABILITY_ID =
  'PL!SP-pb2-041:continuous-right-side-gain-two-blade';
const SP_PR_022_CONTINUOUS_TOTAL_STAGE_SIX_GAIN_RED_YELLOW_HEART_ABILITY_ID =
  'PL!SP-PR-022-PR:continuous-total-stage-six-gain-red-yellow-heart';
const SP_PR_025_CONTINUOUS_ENERGY_EXACT_SEVEN_GAIN_TWO_BLADE_ABILITY_ID =
  'PL!SP-PR-025-PR:continuous-energy-exact-seven-gain-two-blade';
const SP_SD2_004_CONTINUOUS_CENTER_GAIN_FOUR_BLADE_ABILITY_ID =
  'PL!SP-sd2-004:continuous-center-gain-four-blade';
const SP_SD2_008_CONTINUOUS_HIGH_COST_STAGE_MEMBER_GAIN_YELLOW_HEART_ABILITY_ID =
  'PL!SP-sd2-008:continuous-high-cost-stage-member-gain-yellow-heart';
const S_PR_030_031_CONTINUOUS_ANY_STAGE_COST_THIRTEEN_GAIN_TWO_BLADE_ABILITY_ID =
  'PL!S-PR-030-031:continuous-any-stage-cost-thirteen-gain-two-blade';
const N_PR_020_S_PR_037_CONTINUOUS_OWN_STAGE_EXACT_TWO_GAIN_BLUE_HEART_BLADE_ABILITY_ID =
  'PL!N-PR-020-PL!S-PR-037:continuous-own-stage-exact-two-gain-blue-heart-blade';
const N_PR_027_CONTINUOUS_TOTAL_STAGE_SIX_GAIN_RED_BLUE_HEART_ABILITY_ID =
  'PL!N-PR-027:continuous-total-stage-six-gain-red-blue-heart';
const S_PR_042_CONTINUOUS_TOTAL_STAGE_SIX_GAIN_RED_GREEN_HEART_ABILITY_ID =
  'PL!S-PR-042:continuous-total-stage-six-gain-red-green-heart';
const SP_BP2_004_CONTINUOUS_CENTER_HIGHEST_STAGE_COST_GAIN_YELLOW_HEART_ABILITY_ID =
  'PL!SP-bp2-004:continuous-center-highest-stage-cost-gain-yellow-heart';
const BP6_012_CONTINUOUS_SUCCESS_ZONE_PRINTEMPS_CARD_YELLOW_HEART_ABILITY_ID =
  'PL!-bp6-012:continuous-success-zone-printemps-card-yellow-heart';
const BP6_014_CONTINUOUS_SUCCESS_ZONE_LILYWHITE_CARD_PINK_HEART_ABILITY_ID =
  'PL!-bp6-014:continuous-success-zone-lilywhite-card-pink-heart';
const BP6_015_CONTINUOUS_SUCCESS_ZONE_BIBI_CARD_PURPLE_HEART_ABILITY_ID =
  'PL!-bp6-015:continuous-success-zone-bibi-card-purple-heart';
const BP6_009_CONTINUOUS_CENTER_SIDE_PRINTED_BLADE_TWO_SCORE_ABILITY_ID =
  'PL!-bp6-009:continuous-center-side-printed-blade-two-score';
const BP4_005_CONTINUOUS_CENTER_SCORE_ABILITY_ID = 'PL!-bp4-005:continuous-center-score-plus-one';
const BP4_018_CONTINUOUS_SUCCESS_SCORE_LEAD_GAIN_TWO_BLADE_ABILITY_ID =
  'PL!-bp4-018:continuous-success-score-lead-gain-two-blade';
const PL_BP4_020_CONTINUOUS_SUCCESS_ZONE_CENTER_MUSE_GAIN_BLADE_ABILITY_ID =
  'PL!-bp4-020:continuous-success-zone-center-muse-gain-blade';
const PL_PB2_004_CONTINUOUS_SUCCESS_MUSE_SCORE_GAIN_BLADE_ABILITY_ID =
  'PL!-pb2-004:continuous-success-muse-score-gain-blade';
const PL_PB2_025_CONTINUOUS_SUCCESS_LILY_WHITE_GAIN_BLADE_ABILITY_ID =
  'PL!-pb2-025:continuous-success-lily-white-gain-blade';
const PL_BP9_001_CONTINUOUS_SUCCESS_CARD_GAIN_BLADE_ABILITY_ID =
  'PL!-bp9-001:continuous-success-card-gain-blade';
const PL_BP9_001_CONTINUOUS_SUCCESS_ORANGE_GAIN_BLADE_ABILITY_ID =
  'PL!-bp9-001:continuous-success-orange-gain-blade';
const PL_BP9_002_CONTINUOUS_MUSE_ORIGINAL_SCORE_FOUR_LIVE_SCORE_ABILITY_ID =
  'PL!-bp9-002:continuous-muse-original-score-four-live-score';
const PL_PB2_005_ON_ENTER_GAIN_MUSE_STAGE_BLADE_AURA_ABILITY_ID =
  'PL!-pb2-005:on-enter-gain-muse-stage-blade-aura';
const PL_N_BP4_007_CONTINUOUS_TOTAL_ENERGY_FIFTEEN_GAIN_TWO_RED_HEART_ABILITY_ID =
  'PL!N-bp4-007:continuous-total-energy-fifteen-gain-two-red-heart';
const PL_N_BP4_012_CONTINUOUS_OPPONENT_SUCCESS_SCORE_SIX_LIVE_SCORE_ABILITY_ID =
  'PL!N-bp4-012:continuous-opponent-success-score-six-live-score';
const PL_PB1_002_CONTINUOUS_OPPONENT_WAITING_GAIN_PURPLE_HEART_ABILITY_ID =
  'PL!-pb1-002:continuous-opponent-waiting-gain-purple-heart';
const PL_BP3_002_CONTINUOUS_OPPONENT_WAITING_GAIN_BLADE_ABILITY_ID =
  'PL!-bp3-002:continuous-opponent-waiting-gain-blade';
const PL_N_BP1_012_CONTINUOUS_LIVE_ZONE_THREE_NIJIGASAKI_LIVE_GAIN_ALL_HEART_BLADE_ABILITY_ID =
  'PL!N-bp1-012:continuous-live-zone-three-nijigasaki-live-gain-all-heart-blade';
const PL_N_PB1_001_CONTINUOUS_TWO_LIVE_CARDS_GAIN_TWO_BLADE_ABILITY_ID =
  'PL!N-pb1-001:continuous-two-live-cards-gain-two-blade';
const PL_N_PB1_007_CONTINUOUS_LIVE_REQUIREMENT_SIX_COLORS_GAIN_ALL_HEART_ABILITY_ID =
  'PL!N-pb1-007:continuous-live-requirement-six-colors-gain-all-heart';
const PL_N_PB1_011_CONTINUOUS_ENERGY_BELOW_GAIN_BLADE_ABILITY_ID =
  'PL!N-pb1-011:continuous-energy-below-gain-blade';
const PL_N_PB1_002_CONTINUOUS_TWO_ENERGY_BELOW_LIVE_TOTAL_SCORE_ABILITY_ID =
  'PL!N-pb1-002:continuous-two-energy-below-live-total-score';
const PL_S_PB1_005_CONTINUOUS_OPPONENT_ENERGY_MORE_GAIN_THREE_BLADE_ABILITY_ID =
  'PL!S-pb1-005:continuous-opponent-energy-more-gain-three-blade';
const PL_S_PB1_009_CONTINUOUS_TOTAL_SUCCESS_LIVE_THREE_GAIN_THREE_BLADE_ABILITY_ID =
  'PL!S-pb1-009:continuous-total-success-live-three-gain-three-blade';
const HS_PB1_022_CONTINUOUS_RURINO_GAIN_TWO_PINK_HEART_ABILITY_ID =
  'PL!HS-pb1-022:continuous-rurino-stage-gain-two-pink-heart';
const HS_PB1_022_CONTINUOUS_MEGU_GAIN_TWO_BLADE_ABILITY_ID =
  'PL!HS-pb1-022:continuous-megu-stage-gain-two-blade';
const SP_BP4_005_CONTINUOUS_ENERGY_TEN_GAIN_THREE_BLADE_ABILITY_ID =
  'PL!SP-bp4-005:continuous-energy-ten-gain-three-blade';
const SP_BP4_003_CONTINUOUS_CENTER_GAIN_TWO_BLADE_ABILITY_ID =
  'PL!SP-bp4-003:continuous-center-gain-two-blade';
const SP_BP4_009_CONTINUOUS_LOWER_STAGE_COST_GAIN_THREE_BLADE_ABILITY_ID =
  'PL!SP-bp4-009:continuous-lower-stage-cost-gain-three-blade';
const SP_BP4_021_CONTINUOUS_MORE_ENERGY_GAIN_PURPLE_HEART_ABILITY_ID =
  'PL!SP-bp4-021:continuous-more-energy-gain-purple-heart';
const S_BP7_014_CONTINUOUS_OPPONENT_MORE_ENERGY_GAIN_RED_HEART_ABILITY_ID =
  'PL!S-bp7-014:continuous-opponent-more-energy-gain-red-heart';
const SP_BP7_020_CONTINUOUS_MORE_ENERGY_GAIN_TWO_BLADE_ABILITY_ID =
  'PL!SP-bp7-020:continuous-more-energy-gain-two-blade';
const SP_BP7_021_CONTINUOUS_MORE_ENERGY_GAIN_PURPLE_HEART_ABILITY_ID =
  'PL!SP-bp7-021:continuous-more-energy-gain-purple-heart';
const PL_S_BP5_010_CONTINUOUS_RED_HEART_FIVE_OPPONENT_LIVE_REQUIREMENT_PLUS_ONE_ABILITY_ID =
  'PL!S-bp5-010:continuous-red-heart-five-opponent-live-requirement-plus-one';
const SP_BP2_010_CONTINUOUS_OPPONENT_LIVE_REQUIREMENT_PLUS_ONE_ABILITY_ID =
  'PL!SP-bp2-010:continuous-opponent-live-requirement-plus-one';
const SP_BP1_004_CONTINUOUS_CENTER_GAIN_FIVE_BLADE_ABILITY_ID =
  'PL!SP-bp1-004:continuous-center-gain-five-blade';
const S_BP7_016_CONTINUOUS_STAGE_THREE_GAIN_RED_GREEN_BLUE_HEART_ABILITY_ID =
  'PL!S-bp7-016-N:continuous-stage-three-gain-red-green-blue-heart';
const SP_BP7_001_CONTINUOUS_BELOW_LIELLA_HOST_GAIN_BLADE_ABILITY_ID =
  'PL!SP-bp7-001-P:continuous-below-liella-host-gain-blade';
const BELOW_HOST_BLADE_SOURCES = [
  {
    base: 'PL!SP-bp7-001',
    group: 'Liella!',
    abilityId: SP_BP7_001_CONTINUOUS_BELOW_LIELLA_HOST_GAIN_BLADE_ABILITY_ID,
  },
  {
    base: 'PL!HS-bp9-009',
    group: '蓮ノ空',
    abilityId: 'PL!HS-bp9-009:continuous-below-hasunosora-host-blade',
  },
] as const;
const SP_BP7_013_CONTINUOUS_THREE_KALEIDOSCORE_GAIN_PURPLE_HEART_BLADE_ABILITY_ID =
  'PL!SP-bp7-013-N:continuous-three-kaleidoscore-gain-purple-heart-blade';
const S_BP7_005_CONTINUOUS_AQOURS_HOST_WITH_MEMBER_BELOW_GAIN_BLADE_ABILITY_ID =
  'PL!S-bp7-005-SEC:continuous-aqours-host-with-member-below-gain-blade';
const N_BP8_022_CONTINUOUS_OTHER_NIJIGASAKI_GAIN_BLADE_ABILITY_ID =
  'PL!N-bp8-022:continuous-other-nijigasaki-gain-blade';
const N_BP7_007_CONTINUOUS_ENERGY_BELOW_GAIN_RED_HEART_ABILITY_ID =
  'PL!N-bp7-007-SEC:continuous-energy-below-gain-red-heart';
const N_BP7_007_CONTINUOUS_ENERGY_ABOVE_SIX_GAIN_RED_HEART_ABILITY_ID =
  'PL!N-bp7-007-SEC:continuous-energy-above-six-gain-red-heart';
const SP_BP7_003_CONTINUOUS_MEMBER_BELOW_GAIN_BLADE_ABILITY_ID =
  'PL!SP-bp7-003-SEC:continuous-member-below-gain-blade';
const SP_BP7_003_CONTINUOUS_THREE_MEMBER_BELOW_LIVE_SCORE_ABILITY_ID =
  'PL!SP-bp7-003-SEC:continuous-three-member-below-live-score';
const SP_BP7_009_CONTINUOUS_SIDE_RED_HEART_ABILITY_ID = 'PL!SP-bp7-009-P:continuous-side-red-heart';
const S_BP7_009_CONTINUOUS_FRONT_LOW_COST_MEMBER_LOSE_BLADE_ABILITY_ID =
  'PL!S-bp7-009:continuous-front-low-cost-member-lose-blade';

const PL_PB2_011_CONTINUOUS_BIBI_MEMBER_BELOW_GAIN_BLADE_ABILITY_ID =
  'PL!-pb2-011:continuous-bibi-member-below-gain-blade';
const PL_PB2_023_CONTINUOUS_NO_SUCCESS_CARD_GAIN_BLADE_ABILITY_ID =
  'PL!-pb2-023:continuous-no-success-card-gain-blade';

const ENERGY_COMPARISON_CONTINUOUS_DEFINITIONS: readonly EnergyComparisonContinuousDefinition[] = [
  {
    baseCardCode: 'PL!S-pb1-005',
    comparison: 'OPPONENT_MORE',
    abilityId: PL_S_PB1_005_CONTINUOUS_OPPONENT_ENERGY_MORE_GAIN_THREE_BLADE_ABILITY_ID,
    reward: { kind: 'BLADE', countDelta: 3 },
  },
  {
    baseCardCode: 'PL!SP-bp4-021',
    comparison: 'SELF_MORE',
    abilityId: SP_BP4_021_CONTINUOUS_MORE_ENERGY_GAIN_PURPLE_HEART_ABILITY_ID,
    reward: { kind: 'HEART', heartColor: HeartColor.PURPLE, count: 1 },
  },
  {
    baseCardCode: 'PL!S-bp7-014',
    comparison: 'OPPONENT_MORE',
    abilityId: S_BP7_014_CONTINUOUS_OPPONENT_MORE_ENERGY_GAIN_RED_HEART_ABILITY_ID,
    reward: { kind: 'HEART', heartColor: HeartColor.RED, count: 1 },
  },
  {
    baseCardCode: 'PL!SP-bp7-020',
    comparison: 'SELF_MORE',
    abilityId: SP_BP7_020_CONTINUOUS_MORE_ENERGY_GAIN_TWO_BLADE_ABILITY_ID,
    reward: { kind: 'BLADE', countDelta: 2 },
  },
  {
    baseCardCode: 'PL!SP-bp7-021',
    comparison: 'SELF_MORE',
    abilityId: SP_BP7_021_CONTINUOUS_MORE_ENERGY_GAIN_PURPLE_HEART_ABILITY_ID,
    reward: { kind: 'HEART', heartColor: HeartColor.PURPLE, count: 1 },
  },
];

export interface HeartLiveModifierForSourceMemberOptions {
  readonly playerId: string;
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly hearts: readonly HeartIcon[];
}

export interface HeartLiveModifierForTargetMemberOptions {
  readonly playerId: string;
  readonly targetMemberCardId: string;
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly hearts: readonly HeartIcon[];
}

export interface HeartLiveModifierForPlayerOptions {
  readonly playerId: string;
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly hearts: readonly HeartIcon[];
}

export interface AddHeartLiveModifierResult {
  readonly gameState: GameState;
  readonly modifier: HeartModifierState;
  readonly heartBonus: readonly HeartIcon[];
}

export interface BladeLiveModifierForSourceMemberOptions {
  readonly playerId: string;
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly countDelta: number;
}

export interface BladeLiveModifierForTargetMemberOptions {
  readonly playerId: string;
  readonly targetMemberCardId: string;
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly countDelta: number;
}

export interface BladeLiveModifierForPlayerOptions {
  readonly playerId: string;
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly countDelta: number;
}

export interface AddBladeLiveModifierResult {
  readonly gameState: GameState;
  readonly modifier: BladeModifierState;
  readonly bladeBonus: number;
}

export interface MemberCostLiveModifierForMemberOptions {
  readonly playerId: string;
  readonly memberCardId: string;
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly countDelta: number;
}

export interface MemberCostSetLiveModifierForMemberOptions {
  readonly playerId: string;
  readonly memberCardId: string;
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly setTo: number;
}

export interface AddMemberCostLiveModifierForMemberResult {
  readonly gameState: GameState;
  readonly modifier: MemberCostModifierState;
  readonly costDelta: number;
}

export interface AddMemberCostSetLiveModifierForMemberResult {
  readonly gameState: GameState;
  readonly modifier: MemberCostSetModifierState;
  readonly setTo: number;
}

export interface SuppressLiveAbilityOptions {
  readonly sourceCardId: string;
  readonly suppressedAbilityId: string;
  readonly abilityId: string;
}

const CONTINUOUS_LIVE_MODIFIER_DEFINITIONS: readonly ContinuousLiveModifierDefinition[] = [
  {
    baseCardCodes: ['PL!HS-ad2-003'],
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    collect: ({ game, playerId, sourceCardId }) => {
      if (countOwnStageMembersWithEffectiveCostAtLeast(game, playerId, 9) < 2) return [];
      const modifier = createBladeLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: 'PL!HS-ad2-003:continuous-two-high-cost-members-gain-three-blade',
        countDelta: 3,
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    baseCardCodes: ['PL!HS-ad2-001'],
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    collect: ({ game, playerId, sourceCardId }) => {
      if (!hasAtLeastDifferentNamedStageMembers(game, playerId, 3)) return [];
      const modifier = createBladeLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: 'PL!HS-ad2-001:continuous-three-different-names-gain-two-blade',
        countDelta: 2,
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    baseCardCodes: ['PL!N-bp8-005'],
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    collect: ({ game, playerId, sourceCardId }) => {
      if (!isOwnTopLevelStageMember(game, playerId, sourceCardId)) return [];
      return game.players.flatMap((player) =>
        getAllMemberCardIds(player.memberSlots).flatMap((targetMemberCardId) => {
          const target = getCardById(game, targetMemberCardId);
          if (
            !target ||
            target.ownerId !== player.id ||
            !isMemberCardData(target.data) ||
            (player.id === playerId && !cardBelongsToGroup(target.data, '虹ヶ咲'))
          )
            return [];
          const modifier = createHeartLiveModifierForTargetMember(game, {
            playerId: player.id,
            sourceCardId,
            targetMemberCardId,
            abilityId: 'PL!N-bp8-005:continuous-stage-red-hearts',
            hearts: [{ color: HeartColor.RED, count: 1 }],
          });
          return modifier ? [modifier] : [];
        })
      );
    },
  },
  {
    baseCardCodes: ['PL!HS-bp8-003'],
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    collect: ({ game, playerId, sourceCardId }) => {
      const player = getPlayerById(game, playerId);
      const countDelta = Math.max(0, 7 - (player?.hand.cardIds.length ?? 7));
      const modifier = createBladeLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: 'PL!HS-bp8-003:continuous-hand-below-seven-gain-blade',
        countDelta,
      });
      return modifier ? [modifier] : [];
    },
  },
  ...ENERGY_COMPARISON_CONTINUOUS_DEFINITIONS.map(
    createEnergyComparisonContinuousModifierDefinition
  ),
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!S-bp7-009'],
    collect: ({ game, playerId, sourceCardId }) =>
      collectFrontLowCostMemberLoseBladeModifier(game, playerId, sourceCardId),
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp7-009'],
    collect: ({ game, playerId, sourceCardId }) => {
      const sourceSlot = getSourceMainStageSlot(game, playerId, sourceCardId);
      if (sourceSlot !== SlotPosition.LEFT && sourceSlot !== SlotPosition.RIGHT) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: SP_BP7_009_CONTINUOUS_SIDE_RED_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.RED, count: 1 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-pb2-011'],
    collect: ({ game, playerId, sourceCardId }) => {
      const count = countMemberCardsBelowSourceMember(game, playerId, sourceCardId, (card) =>
        cardBelongsToUnit(card.data, 'BiBi')
      );
      const modifier = createBladeLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: PL_PB2_011_CONTINUOUS_BIBI_MEMBER_BELOW_GAIN_BLADE_ABILITY_ID,
        countDelta: count,
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-pb2-023'],
    collect: ({ game, playerId, sourceCardId }) => {
      const player = getPlayerById(game, playerId);
      if (!player || player.successZone.cardIds.length > 0) return [];
      const modifier = createBladeLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: PL_PB2_023_CONTINUOUS_NO_SUCCESS_CARD_GAIN_BLADE_ABILITY_ID,
        countDelta: 1,
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-bp8-009'],
    collect: ({ game, playerId, sourceCardId }) => {
      const count = countDistinctMemberEffectiveCostsBelowSourceMember(
        game,
        playerId,
        sourceCardId
      );
      if (count === 0) return [];
      const abilityId = 'PL!-bp8-009:continuous-distinct-member-below-costs-cost-pink-heart-blade';
      const heart = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId,
        hearts: [{ color: HeartColor.PINK, count }],
      });
      const blade = createBladeLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId,
        countDelta: count,
      });
      return [...(heart ? [heart] : []), ...(blade ? [blade] : [])];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-bp9-011'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (countMemberCardsBelowSourceMember(game, playerId, sourceCardId) < 3) return [];
      const source = {
        playerId,
        sourceCardId,
        abilityId: 'PL!HS-bp9-011:continuous-three-members-below',
      };
      const heart = createHeartLiveModifierForSourceMember(game, {
        ...source,
        hearts: [HeartColor.PINK, HeartColor.GREEN, HeartColor.BLUE].map((color) => ({
          color,
          count: 1,
        })),
      });
      const blade = createBladeLiveModifierForSourceMember(game, { ...source, countDelta: 1 });
      return [...(heart ? [heart] : []), ...(blade ? [blade] : [])];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp9-009'],
    collect: ({ game, playerId, sourceCardId }) => {
      const player = getPlayerById(game, playerId);
      if (
        !player ||
        !isSourceCenterStageMember(game, playerId, sourceCardId) ||
        getCardsBelowSourceMember(game, playerId, sourceCardId).length < 3
      )
        return [];
      return getAllMemberCardIds(player.memberSlots).flatMap((targetMemberCardId) => {
        const target = getCardById(game, targetMemberCardId);
        if (
          !target ||
          !isMemberCardData(target.data) ||
          !cardBelongsToGroup(target.data, 'Liella!')
        )
          return [];
        const modifier = createHeartLiveModifierForTargetMember(game, {
          playerId,
          sourceCardId,
          targetMemberCardId,
          abilityId: 'PL!SP-bp9-009:continuous-center-three-below-liella-yellow-heart',
          hearts: [{ color: HeartColor.YELLOW, count: 1 }],
        });
        return modifier ? [modifier] : [];
      });
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp7-003'],
    collect: ({ game, playerId, sourceCardId }) => {
      const count = countMemberCardsBelowSourceMember(game, playerId, sourceCardId);
      if (count === 0) return [];
      const modifier = createBladeLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: SP_BP7_003_CONTINUOUS_MEMBER_BELOW_GAIN_BLADE_ABILITY_ID,
        countDelta: count,
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp7-003'],
    collect: ({ game, playerId, sourceCardId }) =>
      countMemberCardsBelowSourceMember(game, playerId, sourceCardId) >= 3
        ? [
            {
              kind: 'SCORE',
              playerId,
              countDelta: 1,
              sourceCardId,
              abilityId: SP_BP7_003_CONTINUOUS_THREE_MEMBER_BELOW_LIVE_SCORE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!N-bp7-007'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (!isSourceMainStageMember(game, playerId, sourceCardId)) return [];
      const count = countEnergyBelowSourceMember(game, playerId, sourceCardId);
      if (count === 0) return [];
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: N_BP7_007_CONTINUOUS_ENERGY_BELOW_GAIN_RED_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.RED, count }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!N-bp7-007'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (!isSourceMainStageMember(game, playerId, sourceCardId)) return [];
      const count = Math.max(0, countPlayerEnergyCards(game, playerId) - 6);
      if (count === 0) return [];
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: N_BP7_007_CONTINUOUS_ENERGY_ABOVE_SIX_GAIN_RED_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.RED, count }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!S-bp7-005'],
    collect: ({ game, playerId, sourceCardId }) => {
      const player = getPlayerById(game, playerId);
      if (!player || !isSourceMainStageMember(game, playerId, sourceCardId)) {
        return [];
      }
      return MEMBER_SLOT_ORDER.flatMap((slot) => {
        const hostCardId = player.memberSlots.slots[slot];
        const hostCard = hostCardId ? getCardById(game, hostCardId) : null;
        const containsMemberBelowCard = (player.memberSlots.memberBelow[slot] ?? []).some(
          (cardId) => {
            const card = getCardById(game, cardId);
            return card?.ownerId === playerId && isMemberCardData(card.data);
          }
        );
        if (
          !hostCardId ||
          !hostCard ||
          hostCard.ownerId !== playerId ||
          !isMemberCardData(hostCard.data) ||
          !cardBelongsToGroup(hostCard.data, 'Aqours') ||
          !containsMemberBelowCard
        ) {
          return [];
        }
        const modifier = createBladeLiveModifierForTargetMember(game, {
          playerId,
          targetMemberCardId: hostCardId,
          sourceCardId,
          abilityId: S_BP7_005_CONTINUOUS_AQOURS_HOST_WITH_MEMBER_BELOW_GAIN_BLADE_ABILITY_ID,
          countDelta: 1,
        });
        return modifier ? [modifier] : [];
      });
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!S-bp7-016'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !isSourceMainStageMember(game, playerId, sourceCardId) ||
        countStageMembers(game, playerId) < 3
      ) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: S_BP7_016_CONTINUOUS_STAGE_THREE_GAIN_RED_GREEN_BLUE_HEART_ABILITY_ID,
        hearts: [
          { color: HeartColor.RED, count: 1 },
          { color: HeartColor.GREEN, count: 1 },
          { color: HeartColor.BLUE, count: 1 },
        ],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp7-013'],
    collect: ({ game, playerId, sourceCardId }) => {
      const player = getPlayerById(game, playerId);
      if (!player || !isSourceMainStageMember(game, playerId, sourceCardId)) {
        return [];
      }
      const kaleidoscoreMemberCount = MEMBER_SLOT_ORDER.filter((slot) => {
        const memberCardId = player.memberSlots.slots[slot];
        const memberCard = memberCardId ? getCardById(game, memberCardId) : null;
        return (
          memberCard?.ownerId === playerId &&
          isMemberCardData(memberCard.data) &&
          cardBelongsToUnit(memberCard.data, 'KALEIDOSCORE')
        );
      }).length;
      if (kaleidoscoreMemberCount < 3) {
        return [];
      }
      const heartModifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: SP_BP7_013_CONTINUOUS_THREE_KALEIDOSCORE_GAIN_PURPLE_HEART_BLADE_ABILITY_ID,
        hearts: [{ color: HeartColor.PURPLE, count: 1 }],
      });
      const bladeModifier = createBladeLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: SP_BP7_013_CONTINUOUS_THREE_KALEIDOSCORE_GAIN_PURPLE_HEART_BLADE_ABILITY_ID,
        countDelta: 1,
      });
      return [heartModifier, bladeModifier].filter(
        (modifier): modifier is HeartModifierState | BladeModifierState => modifier !== null
      );
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp2-004'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !isSourceMainStageMember(game, playerId, sourceCardId) ||
        !isCenterStageMemberAtHighestEffectiveCost(game, playerId)
      ) {
        return [];
      }

      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: SP_BP2_004_CONTINUOUS_CENTER_HIGHEST_STAGE_COST_GAIN_YELLOW_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.YELLOW, count: 1 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-sd1-001'],
    collect: ({ playerId, sourceCardId, successLiveCount }) =>
      successLiveCount > 0
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: successLiveCount,
              sourceCardId,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-pb2-004'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (!isSourceMainStageMember(game, playerId, sourceCardId)) {
        return [];
      }
      const scoreMuseCardCount = countSuccessZoneCardsForCardEffect(
        game,
        playerId,
        sourceCardId,
        getOwnedSuccessfulGroupScoreCardIds(game, playerId, "μ's")
      );
      return scoreMuseCardCount > 0
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: scoreMuseCardCount,
              sourceCardId,
              abilityId: PL_PB2_004_CONTINUOUS_SUCCESS_MUSE_SCORE_GAIN_BLADE_ABILITY_ID,
            },
          ]
        : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-pb2-025'],
    collect: ({ game, playerId, sourceCardId }) => {
      const player = getPlayerById(game, playerId);
      if (!player || !isOwnTopLevelStageMember(game, playerId, sourceCardId)) {
        return [];
      }
      const lilyWhiteCardCount = countSuccessZoneCardsForCardEffect(
        game,
        playerId,
        sourceCardId,
        player.successZone.cardIds.filter((cardId) => {
          const card = getCardById(game, cardId);
          return card !== null && cardBelongsToUnit(card.data, 'lily white');
        })
      );
      return lilyWhiteCardCount > 0
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: lilyWhiteCardCount,
              sourceCardId,
              abilityId: PL_PB2_025_CONTINUOUS_SUCCESS_LILY_WHITE_GAIN_BLADE_ABILITY_ID,
            },
          ]
        : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-bp9-001'],
    collect: ({ game, playerId, sourceCardId }) => {
      const player = getPlayerById(game, playerId);
      if (!player || countSuccessZoneCardsForCardEffect(game, playerId, sourceCardId) === 0) {
        return [];
      }
      const hasOrange = player.successZone.cardIds.some((id) => {
        const card = getCardById(game, id);
        return (
          card?.ownerId === playerId &&
          (isLiveCardData(card.data) || isMemberCardData(card.data)) &&
          card.data.bladeHearts?.some(
            (icon) =>
              icon.effect === BladeHeartEffect.HEART && icon.heartColor === HeartColor.ORANGE
          )
        );
      });
      const abilities = [PL_BP9_001_CONTINUOUS_SUCCESS_CARD_GAIN_BLADE_ABILITY_ID];
      if (hasOrange) abilities.push(PL_BP9_001_CONTINUOUS_SUCCESS_ORANGE_GAIN_BLADE_ABILITY_ID);
      return abilities.flatMap(
        (abilityId) =>
          createBladeLiveModifierForSourceMember(game, {
            playerId,
            sourceCardId,
            abilityId,
            countDelta: 1,
          }) ?? []
      );
    },
  },
  {
    visibility: SELF_LIVE_ZONE_CONTENTS_VISIBILITY,
    baseCardCodes: ['PL!-bp9-002'],
    collect: ({ game, playerId, sourceCardId }) => {
      const player = getPlayerById(game, playerId);
      if (!player || !isOwnTopLevelStageMember(game, playerId, sourceCardId)) return [];
      const hasMatchingLive = player.liveZone.cardIds.some((id) => {
        const card = getCardById(game, id);
        return (
          card?.ownerId === playerId &&
          isLiveCardData(card.data) &&
          card.data.score === 4 &&
          cardBelongsToGroup(card.data, "μ's")
        );
      });
      return hasMatchingLive
        ? [
            {
              kind: 'SCORE',
              playerId,
              sourceCardId,
              countDelta: 1,
              abilityId: PL_BP9_002_CONTINUOUS_MUSE_ORIGINAL_SCORE_FOUR_LIVE_SCORE_ABILITY_ID,
            },
          ]
        : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-pb2-005'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (!isSourceMainStageMember(game, playerId, sourceCardId)) {
        return [];
      }
      const auraWasGranted = game.liveResolution.liveModifiers.some(
        (modifier) =>
          modifier.kind === 'BLADE' &&
          modifier.target === 'SOURCE_MEMBER' &&
          modifier.playerId === playerId &&
          modifier.sourceCardId === sourceCardId &&
          modifier.abilityId === PL_PB2_005_ON_ENTER_GAIN_MUSE_STAGE_BLADE_AURA_ABILITY_ID &&
          modifier.countDelta === 1
      );
      if (!auraWasGranted) {
        return [];
      }
      const player = getPlayerById(game, playerId);
      if (!player) {
        return [];
      }

      return getAllMemberCardIds(player.memberSlots).flatMap((targetMemberCardId) => {
        if (targetMemberCardId === sourceCardId) {
          return [];
        }
        const targetMember = getCardById(game, targetMemberCardId);
        if (
          !targetMember ||
          targetMember.ownerId !== playerId ||
          !isMemberCardData(targetMember.data) ||
          !cardBelongsToGroup(targetMember.data, "μ's")
        ) {
          return [];
        }
        const modifier = createBladeLiveModifierForTargetMember(game, {
          playerId,
          targetMemberCardId,
          sourceCardId,
          abilityId: PL_PB2_005_ON_ENTER_GAIN_MUSE_STAGE_BLADE_AURA_ABILITY_ID,
          countDelta: 1,
        });
        return modifier ? [modifier] : [];
      });
    },
  },
  ...createSuccessScoreThresholdHeartContinuousDefinitions([
    {
      baseCardCode: 'PL!-bp5-008',
      minScore: 6,
      hearts: [{ color: HeartColor.YELLOW, count: 2 }],
      abilityId: 'PL!-bp5-008:continuous-success-score-yellow-heart',
    },
    {
      baseCardCode: 'PL!-pb2-020',
      minScore: 9,
      hearts: [
        { color: HeartColor.PINK, count: 1 },
        { color: HeartColor.YELLOW, count: 1 },
      ],
      abilityId: 'PL!-pb2-020:continuous-success-score-nine-pink-yellow-heart',
    },
  ]),
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-pb2-030'],
    collect: ({ game, playerId, sourceCardId }) => {
      const countDelta = Math.floor(
        sumSuccessfulLiveScoreForCardEffect(game, playerId, sourceCardId, [playerId]) / 5
      );
      if (countDelta <= 0) {
        return [];
      }
      const modifier = createBladeLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: PL_PB2_030_CONTINUOUS_SUCCESS_SCORE_PER_FIVE_GAIN_BLADE_ABILITY_ID,
        countDelta,
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!N-bp8-022'],
    collect: ({ game, playerId, sourceCardId }) => {
      const countDelta = countOtherStageMembersBelongingToGroup(
        game,
        playerId,
        sourceCardId,
        '虹ヶ咲'
      );
      if (countDelta <= 0) return [];
      const modifier = createBladeLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: N_BP8_022_CONTINUOUS_OTHER_NIJIGASAKI_GAIN_BLADE_ABILITY_ID,
        countDelta,
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-bp5-111'],
    collect: ({ game, playerId, sourceCardId }) => {
      const otherAriseMemberCount = countOtherStageMembersBelongingToGroup(
        game,
        playerId,
        sourceCardId,
        'A-RISE'
      );
      if (otherAriseMemberCount <= 0) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: PL_BP5_111_CONTINUOUS_OTHER_ARISE_BLUE_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.BLUE, count: otherAriseMemberCount }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-bp5-333'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !sourceStageMemberHasOrientation(game, playerId, sourceCardId, OrientationState.WAITING)
      ) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: PL_BP5_333_CONTINUOUS_WAITING_BLUE_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.BLUE, count: 1 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: SELF_LIVE_ZONE_CONTENTS_VISIBILITY,
    baseCardCodes: ['PL!-bp4-002'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (!hasLiveWithoutLiveStartOrSuccessAbility(game, playerId)) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: BP4_002_CONTINUOUS_LIVE_WITHOUT_TIMING_PURPLE_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.PURPLE, count: 2 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: SELF_LIVE_ZONE_CONTENTS_VISIBILITY,
    baseCardCodes: ['PL!-bp8-001'],
    collect: ({ game, playerId, sourceCardId }) =>
      successLiveScoreForCardEffectAtLeast(game, playerId, sourceCardId, [playerId], 6)
        ? collectOwnLiveRequirementModifiers(game, playerId, sourceCardId, {
            abilityId:
              PL_BP8_001_CONTINUOUS_SUCCESS_SCORE_SIX_LOW_SCORE_MUSE_LIVE_REQUIREMENT_ABILITY_ID,
            matches: (card) => card.score <= 4 && cardBelongsToGroup(card, "μ's"),
            genericCountDelta: -1,
          })
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-bp4-018'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasSuccessfulLiveScoreLead(game, playerId, sourceCardId)
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 2,
              sourceCardId,
              abilityId: BP4_018_CONTINUOUS_SUCCESS_SCORE_LEAD_GAIN_TWO_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!N-bp4-007'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !isSourceMainStageMember(game, playerId, sourceCardId) ||
        getTotalEnergyZoneCount(game, playerId) < 15
      ) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: PL_N_BP4_007_CONTINUOUS_TOTAL_ENERGY_FIFTEEN_GAIN_TWO_RED_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.RED, count: 2 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!N-bp4-012'],
    collect: ({ game, playerId, sourceCardId }) =>
      opponentSuccessLiveScoreAtLeast(game, playerId, sourceCardId, 6)
        ? [
            {
              kind: 'SCORE',
              playerId,
              countDelta: 1,
              sourceCardId,
              abilityId: PL_N_BP4_012_CONTINUOUS_OPPONENT_SUCCESS_SCORE_SIX_LIVE_SCORE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-bp5-003'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (!hasAtLeastDifferentNamedStageMembers(game, playerId, 3)) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: BP5_003_CONTINUOUS_THREE_DIFFERENT_NAMES_YELLOW_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.YELLOW, count: 1 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: SELF_LIVE_ZONE_CONTENTS_VISIBILITY,
    baseCardCodes: ['PL!N-pb1-001'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !isSourceMainStageMember(game, playerId, sourceCardId) ||
        countActualLiveCardsInLiveZone(game, playerId) < 2
      ) {
        return [];
      }
      return [
        {
          kind: 'BLADE',
          target: 'SOURCE_MEMBER',
          playerId,
          countDelta: 2,
          sourceCardId,
          abilityId: PL_N_PB1_001_CONTINUOUS_TWO_LIVE_CARDS_GAIN_TWO_BLADE_ABILITY_ID,
        },
      ];
    },
  },
  {
    visibility: SELF_LIVE_ZONE_CONTENTS_VISIBILITY,
    baseCardCodes: ['PL!N-bp1-012'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (!hasLiveZoneThreeIncludingNijigasakiLive(game, playerId)) {
        return [];
      }
      const heartModifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId:
          PL_N_BP1_012_CONTINUOUS_LIVE_ZONE_THREE_NIJIGASAKI_LIVE_GAIN_ALL_HEART_BLADE_ABILITY_ID,
        hearts: [{ color: HeartColor.RAINBOW, count: 2 }],
      });
      if (!heartModifier) {
        return [];
      }
      return [
        heartModifier,
        {
          kind: 'BLADE',
          target: 'SOURCE_MEMBER',
          playerId,
          countDelta: 2,
          sourceCardId,
          abilityId:
            PL_N_BP1_012_CONTINUOUS_LIVE_ZONE_THREE_NIJIGASAKI_LIVE_GAIN_ALL_HEART_BLADE_ABILITY_ID,
        },
      ];
    },
  },
  {
    visibility: SELF_LIVE_ZONE_CONTENTS_VISIBILITY,
    baseCardCodes: ['PL!N-pb1-007'],
    dependsOnLiveRequirements: true,
    collect: ({ game, playerId, sourceCardId }, liveModifiers) => {
      if (
        !isSourceMainStageMember(game, playerId, sourceCardId) ||
        !hasOwnLiveCardWithEffectiveRequirementAllSixOrdinaryColors(game, playerId, liveModifiers)
      ) {
        return [];
      }

      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: PL_N_PB1_007_CONTINUOUS_LIVE_REQUIREMENT_SIX_COLORS_GAIN_ALL_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.RAINBOW, count: 1 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!N-bp5-002'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceMainStageMember(game, playerId, sourceCardId) &&
      sourceHasStrictlyMostEffectiveHeartsOnStage(game, playerId, sourceCardId)
        ? [
            {
              kind: 'SCORE',
              playerId,
              countDelta: 1,
              sourceCardId,
              abilityId: N_BP5_002_CONTINUOUS_STAGE_MOST_HEARTS_LIVE_SCORE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: SELF_LIVE_ZONE_CONTENTS_VISIBILITY,
    baseCardCodes: ['PL!SP-bp5-012'],
    dependsOnLiveRequirements: true,
    collect: ({ game, playerId, sourceCardId }, liveModifiers) => {
      if (!hasLiellaLiveWithRequirementTotalAtLeast(game, playerId, 8, liveModifiers)) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: SP_BP5_012_CONTINUOUS_LIELLA_LIVE_REQUIREMENT_EIGHT_YELLOW_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.YELLOW, count: 1 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp5-011'],
    collect: ({ game, playerId, sourceCardId }) => {
      const slot = getSourceMainStageSlot(game, playerId, sourceCardId);
      const heartColor =
        slot === SlotPosition.LEFT
          ? HeartColor.RED
          : slot === SlotPosition.CENTER
            ? HeartColor.YELLOW
            : slot === SlotPosition.RIGHT
              ? HeartColor.BLUE
              : null;
      if (!heartColor) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: SP_BP5_011_CONTINUOUS_SLOT_HEARTS_ABILITY_ID,
        hearts: [{ color: heartColor, count: 3 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp5-016'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !isSourceMainStageMember(game, playerId, sourceCardId) ||
        countPlayerEnergyCards(game, playerId) < 10
      ) {
        return [];
      }

      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: SP_BP5_016_CONTINUOUS_ENERGY_TEN_GAIN_TWO_PURPLE_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.PURPLE, count: 2 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp5-111'],
    collect: ({ game, playerId, sourceCardId }) =>
      collectExactEightEnergyScoreModifier(
        game,
        playerId,
        sourceCardId,
        SP_BP5_111_CONTINUOUS_ENERGY_EXACT_EIGHT_LIVE_SCORE_ABILITY_ID
      ),
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp5-222'],
    collect: ({ game, playerId, sourceCardId }) =>
      collectExactEightEnergyScoreModifier(
        game,
        playerId,
        sourceCardId,
        SP_BP5_222_CONTINUOUS_ENERGY_EXACT_EIGHT_LIVE_SCORE_ABILITY_ID
      ),
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-pb1-002'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceMainStageMember(game, playerId, sourceCardId) &&
      countPlayerEnergyCards(game, playerId) >= 12
        ? [
            {
              kind: 'SCORE',
              playerId,
              countDelta: 1,
              sourceCardId,
              abilityId: SP_PB1_002_CONTINUOUS_ENERGY_TWELVE_LIVE_SCORE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-bp1-003'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasThreeDifferentHasunosoraMembersOnStage(game, playerId)
        ? [
            {
              kind: 'SCORE',
              playerId,
              countDelta: 1,
              sourceCardId,
              abilityId: HS_BP1_003_CONTINUOUS_SCORE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-bp5-002'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasAtLeastDifferentEffectiveCostStageMembers(game, playerId, 3)
        ? collectHsBp5002SayakaContinuousModifiers(game, playerId, sourceCardId)
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-bp5-004'],
    collect: ({ game, playerId, sourceCardId }) => {
      const highCostNonCeriseMemberCount = countHighCostNonCeriseBouquetStageMembers(
        game,
        playerId
      );
      return highCostNonCeriseMemberCount > 0
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: highCostNonCeriseMemberCount * 2,
              sourceCardId,
              abilityId:
                HS_BP5_004_CONTINUOUS_NON_CERISE_HIGH_COST_STAGE_MEMBER_GAIN_BLADE_ABILITY_ID,
            },
          ]
        : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-bp2-002'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasOtherHigherEffectiveCostStageMember(game, playerId, sourceCardId)
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 3,
              sourceCardId,
              abilityId: HS_BP2_002_CONTINUOUS_OTHER_HIGHER_COST_GAIN_THREE_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-bp8-002'],
    collect: ({ game, playerId, sourceCardId }) => {
      const countDelta = Math.max(
        0,
        Math.floor(getMemberEffectiveCost(game, playerId, sourceCardId) / 5)
      );
      if (countDelta === 0) return [];
      const modifier = createBladeLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: 'PL!HS-bp8-002:continuous-cost-per-five-gain-blade',
        countDelta,
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-bp5-007'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasOtherEdelNoteStageMember(game, playerId, sourceCardId)
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 2,
              sourceCardId,
              abilityId: HS_BP5_007_CONTINUOUS_OTHER_EDELNOTE_MEMBER_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-bp2-006'],
    collect: ({ game, playerId, sourceCardId }) => {
      const otherMiracraMemberCount = countOtherMiracraParkStageMembers(
        game,
        playerId,
        sourceCardId
      );
      return otherMiracraMemberCount > 0
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: otherMiracraMemberCount,
              sourceCardId,
              abilityId: HS_BP2_006_CONTINUOUS_OTHER_MIRACRA_STAGE_MEMBER_BLADE_ABILITY_ID,
            },
          ]
        : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-bp6-002'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasNoOtherStageMembers(game, playerId, sourceCardId)
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 2,
              sourceCardId,
              abilityId: HS_BP6_002_CONTINUOUS_ALONE_GAIN_TWO_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-pb1-015'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasNoOtherStageMembers(game, playerId, sourceCardId)
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: -3,
              sourceCardId,
              abilityId: HS_PB1_015_CONTINUOUS_ALONE_LOSE_THREE_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!S-bp5-008'],
    collect: ({ game, playerId, sourceCardId }) => {
      const opponent = game.players.find((candidate) => candidate.id !== playerId);
      return opponent && getRemainingHeartTotalCount(game, opponent.id) >= 2
        ? [
            {
              kind: 'SCORE',
              playerId,
              countDelta: 1,
              sourceCardId,
              abilityId: PL_S_BP5_008_CONTINUOUS_OPPONENT_REMAINING_HEART_SCORE_ABILITY_ID,
            },
          ]
        : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-pb1-002'],
    collect: ({ game, playerId, sourceCardId }) =>
      collectPlPb1002OpponentWaitingPurpleHeartModifiers(game, playerId, sourceCardId),
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-bp3-002'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (!isSourceMainStageMember(game, playerId, sourceCardId)) {
        return [];
      }
      const opponent = game.players.find((candidate) => candidate.id !== playerId);
      const opponentWaitingMemberCount = opponent
        ? countStageMembersByOrientation(game, opponent.id, OrientationState.WAITING)
        : 0;
      return opponentWaitingMemberCount > 0
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: opponentWaitingMemberCount,
              sourceCardId,
              abilityId: PL_BP3_002_CONTINUOUS_OPPONENT_WAITING_GAIN_BLADE_ABILITY_ID,
            },
          ]
        : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-bp5-016'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasOpponentWaitingStageMembers(game, playerId, 2)
        ? collectHsBp5016IzumiPurpleHeartModifier(game, playerId, sourceCardId)
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-sd1-004'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasNamedStageMember(game, playerId, [
        '日野下花帆',
        '徒町小鈴',
        '徒町小铃',
        '安養寺姫芽',
        '安养寺姬芽',
      ])
        ? collectHsSd1004GinkoGreenHeartModifier(game, playerId, sourceCardId)
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-sd1-005'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasNamedStageMember(game, playerId, [
        '村野さやか',
        '村野沙耶香',
        '百生吟子',
        '安養寺姫芽',
        '安养寺姬芽',
      ])
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 1,
              sourceCardId,
              abilityId: HS_SD1_005_CONTINUOUS_STAGE_SAYAKA_GINKO_HIME_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-pb1-014'],
    collect: ({ game, playerId, sourceCardId }) =>
      collectPb1014FrontHighCostHeartModifier(game, playerId, sourceCardId),
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!S-bp6-009'],
    collect: ({ game, playerId, sourceCardId }) => {
      const player = game.players.find((candidate) => candidate.id === playerId);
      const opponent = game.players.find((candidate) => candidate.id !== playerId);
      const successLiveDifference =
        (opponent?.successZone.cardIds.length ?? 0) - (player?.successZone.cardIds.length ?? 0);
      return player && opponent && successLiveDifference > 0
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: successLiveDifference,
              sourceCardId,
              abilityId: S_BP6_009_CONTINUOUS_SUCCESS_LIVE_DIFFERENCE_GAIN_BLADE_ABILITY_ID,
            },
          ]
        : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!S-bp2-001'],
    collect: ({ game, playerId, sourceCardId }) => {
      const player = game.players.find((candidate) => candidate.id === playerId);
      const opponent = game.players.find((candidate) => candidate.id !== playerId);
      return player &&
        opponent &&
        isSourceMainStageMember(game, playerId, sourceCardId) &&
        player.successZone.cardIds.length === 0 &&
        opponent.successZone.cardIds.length >= 1
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 3,
              sourceCardId,
              abilityId:
                S_BP2_001_CONTINUOUS_OWN_NO_SUCCESS_OPPONENT_HAS_SUCCESS_GAIN_THREE_BLADE_ABILITY_ID,
            },
          ]
        : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-bp6-009'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasCenterNicoWithSideOriginalBladeTwoMembers(game, playerId, sourceCardId)
        ? [
            {
              kind: 'SCORE',
              playerId,
              countDelta: 1,
              sourceCardId,
              abilityId: BP6_009_CONTINUOUS_CENTER_SIDE_PRINTED_BLADE_TWO_SCORE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-bp4-005'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceCenterStageMember(game, playerId, sourceCardId)
        ? [
            {
              kind: 'SCORE',
              playerId,
              countDelta: 1,
              sourceCardId,
              abilityId: BP4_005_CONTINUOUS_CENTER_SCORE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-pb1-007'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasExactOwnTwoOpponentThreeStageMembers(game, playerId)
        ? collectHsPb1007SerasPurpleHeartModifier(game, playerId, sourceCardId)
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!N-pb1-004'],
    collect: ({ game, playerId, sourceCardId }) =>
      hasMemberPositionMovedThisTurn(game, playerId, sourceCardId)
        ? []
        : [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 2,
              sourceCardId,
              abilityId: KARIN_CONTINUOUS_NOT_MOVED_BLADE_ABILITY_ID,
            },
          ],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!N-pb1-002'],
    collect: ({ game, playerId, sourceCardId }) =>
      countEnergyBelowSourceMember(game, playerId, sourceCardId) >= 2
        ? [
            {
              kind: 'SCORE',
              playerId,
              countDelta: 1,
              sourceCardId,
              abilityId: PL_N_PB1_002_CONTINUOUS_TWO_ENERGY_BELOW_LIVE_TOTAL_SCORE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!N-pb1-011'],
    collect: ({ game, playerId, sourceCardId }) => {
      const energyBelowCount = countEnergyBelowSourceMember(game, playerId, sourceCardId);
      return energyBelowCount > 0
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: energyBelowCount,
              sourceCardId,
              abilityId: PL_N_PB1_011_CONTINUOUS_ENERGY_BELOW_GAIN_BLADE_ABILITY_ID,
            },
          ]
        : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!S-pb1-009'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceMainStageMember(game, playerId, sourceCardId) &&
      countTotalSuccessLiveCards(game, playerId) >= 3
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 3,
              sourceCardId,
              abilityId:
                PL_S_PB1_009_CONTINUOUS_TOTAL_SUCCESS_LIVE_THREE_GAIN_THREE_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-pb1-022'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !isSourceMainStageMember(game, playerId, sourceCardId) ||
        !hasStageMemberNamedAny(game, playerId, ['大沢瑠璃乃', '大泽瑠璃乃', '大泽琉璃乃'])
      ) {
        return [];
      }

      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: HS_PB1_022_CONTINUOUS_RURINO_GAIN_TWO_PINK_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.PINK, count: 2 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!HS-pb1-022'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceMainStageMember(game, playerId, sourceCardId) &&
      hasStageMemberNamedAny(game, playerId, ['藤島慈', '藤岛慈'])
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 2,
              sourceCardId,
              abilityId: HS_PB1_022_CONTINUOUS_MEGU_GAIN_TWO_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp4-003'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceCenterStageMember(game, playerId, sourceCardId)
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 2,
              sourceCardId,
              abilityId: SP_BP4_003_CONTINUOUS_CENTER_GAIN_TWO_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp4-005'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceMainStageMember(game, playerId, sourceCardId) &&
      countPlayerEnergyCards(game, playerId) >= 10
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 3,
              sourceCardId,
              abilityId: SP_BP4_005_CONTINUOUS_ENERGY_TEN_GAIN_THREE_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-bp4-009'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceMainStageMember(game, playerId, sourceCardId) &&
      sumStageMemberEffectiveCost(game, playerId) <
        sumOpponentStageMemberEffectiveCost(game, playerId)
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 3,
              sourceCardId,
              abilityId: SP_BP4_009_CONTINUOUS_LOWER_STAGE_COST_GAIN_THREE_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-PR-025', 'PL!-PR-021'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceMainStageMember(game, playerId, sourceCardId) &&
      countPlayerEnergyCards(game, playerId) === 7
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 2,
              sourceCardId,
              abilityId: SP_PR_025_CONTINUOUS_ENERGY_EXACT_SEVEN_GAIN_TWO_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-sd2-004'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceCenterStageMember(game, playerId, sourceCardId)
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 4,
              sourceCardId,
              abilityId: SP_SD2_004_CONTINUOUS_CENTER_GAIN_FOUR_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!SP-sd2-008'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !isSourceMainStageMember(game, playerId, sourceCardId) ||
        countOwnStageMembersWithEffectiveCostAtLeast(game, playerId, 13) === 0
      ) {
        return [];
      }

      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: SP_SD2_008_CONTINUOUS_HIGH_COST_STAGE_MEMBER_GAIN_YELLOW_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.YELLOW, count: 1 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!S-PR-029', 'PL!S-PR-030', 'PL!S-PR-031'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceMainStageMember(game, playerId, sourceCardId) &&
      hasAnyStageMemberWithEffectiveCostAtLeast(game, 13)
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 2,
              sourceCardId,
              abilityId: S_PR_030_031_CONTINUOUS_ANY_STAGE_COST_THIRTEEN_GAIN_TWO_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!N-PR-020', 'PL!S-PR-037'],
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !isSourceMainStageMember(game, playerId, sourceCardId) ||
        countStageMembers(game, playerId) !== 2
      ) {
        return [];
      }
      const heartModifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId:
          N_PR_020_S_PR_037_CONTINUOUS_OWN_STAGE_EXACT_TWO_GAIN_BLUE_HEART_BLADE_ABILITY_ID,
        hearts: [{ color: HeartColor.BLUE, count: 1 }],
      });
      return heartModifier
        ? [
            heartModifier,
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 1,
              sourceCardId,
              abilityId:
                N_PR_020_S_PR_037_CONTINUOUS_OWN_STAGE_EXACT_TWO_GAIN_BLUE_HEART_BLADE_ABILITY_ID,
            },
          ]
        : [];
    },
  },
  {
    visibility: OPPONENT_LIVE_ZONE_CONTENTS_VISIBILITY,
    baseCardCodes: ['PL!SP-bp2-010'],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceMainStageMember(game, playerId, sourceCardId)
        ? collectOpponentLiveRequirementPlusOneModifiers(game, playerId, sourceCardId)
        : [],
  },
  ...createStageHeartOpponentLiveRequirementContinuousDefinitions([
    {
      baseCardCode: 'PL!S-bp5-010',
      heartColor: HeartColor.RED,
      abilityId:
        PL_S_BP5_010_CONTINUOUS_RED_HEART_FIVE_OPPONENT_LIVE_REQUIREMENT_PLUS_ONE_ABILITY_ID,
    },
  ]),
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!N-PR-024', 'PL!S-PR-039'],
    collect: ({ game, playerId, sourceCardId }) =>
      countTotalSuccessLiveCards(game, playerId) >= 4
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: 2,
              sourceCardId,
              abilityId: N_PR_024_CONTINUOUS_SUCCESS_LIVE_TOTAL_FOUR_GAIN_TWO_BLADE_ABILITY_ID,
            },
          ]
        : [],
  },
  {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: ['PL!-PR-024', 'PL!N-PR-034'],
    collect: ({ game, playerId, sourceCardId }) => {
      const opponent = getOpponent(game, playerId);
      const totalSuccessfulLiveScore = sumSuccessfulLiveScoreForCardEffect(
        game,
        playerId,
        sourceCardId,
        opponent ? [playerId, opponent.id] : [playerId]
      );
      if (totalSuccessfulLiveScore < 10) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: PR_CONTINUOUS_TOTAL_SUCCESS_LIVE_SCORE_TEN_GAIN_PINK_HEART_ABILITY_ID,
        hearts: [{ color: HeartColor.PINK, count: 1 }],
      });
      return modifier ? [modifier] : [];
    },
  },
  ...createSideSlotBladeContinuousDefinitions([
    {
      baseCardCode: 'PL!SP-bp1-004',
      requiredSlot: SlotPosition.CENTER,
      countDelta: 5,
      abilityId: SP_BP1_004_CONTINUOUS_CENTER_GAIN_FIVE_BLADE_ABILITY_ID,
    },
    {
      baseCardCode: 'PL!SP-pb2-035',
      requiredSlot: SlotPosition.LEFT,
      countDelta: 2,
      abilityId: SP_PB2_035_CONTINUOUS_LEFT_SIDE_GAIN_TWO_BLADE_ABILITY_ID,
    },
    {
      baseCardCode: 'PL!SP-pb2-041',
      requiredSlot: SlotPosition.RIGHT,
      countDelta: 2,
      abilityId: SP_PB2_041_CONTINUOUS_RIGHT_SIDE_GAIN_TWO_BLADE_ABILITY_ID,
    },
  ]),
  ...createEnergyThresholdHeartContinuousDefinitions([
    {
      baseCardCode: 'PL!SP-pb2-023',
      heartColor: HeartColor.RED,
      abilityId: SP_PB2_023_CONTINUOUS_ENERGY_SIX_EIGHT_GAIN_RED_HEART_ABILITY_ID,
    },
    {
      baseCardCode: 'PL!SP-pb2-027',
      heartColor: HeartColor.YELLOW,
      abilityId: SP_PB2_027_CONTINUOUS_ENERGY_SIX_EIGHT_GAIN_YELLOW_HEART_ABILITY_ID,
    },
    {
      baseCardCode: 'PL!SP-pb2-032',
      heartColor: HeartColor.PURPLE,
      abilityId: SP_PB2_032_CONTINUOUS_ENERGY_SIX_EIGHT_GAIN_PURPLE_HEART_ABILITY_ID,
    },
  ]),
  ...createTotalStageSixHeartContinuousDefinitions([
    {
      baseCardCodes: ['PL!SP-PR-022'],
      abilityId: SP_PR_022_CONTINUOUS_TOTAL_STAGE_SIX_GAIN_RED_YELLOW_HEART_ABILITY_ID,
      heartColors: [HeartColor.RED, HeartColor.YELLOW],
    },
    {
      baseCardCodes: ['PL!N-PR-027'],
      abilityId: N_PR_027_CONTINUOUS_TOTAL_STAGE_SIX_GAIN_RED_BLUE_HEART_ABILITY_ID,
      heartColors: [HeartColor.RED, HeartColor.BLUE],
    },
    {
      baseCardCodes: ['PL!S-PR-042'],
      abilityId: S_PR_042_CONTINUOUS_TOTAL_STAGE_SIX_GAIN_RED_GREEN_HEART_ABILITY_ID,
      heartColors: [HeartColor.RED, HeartColor.GREEN],
    },
  ]),
  ...createActiveEnergyHeartContinuousDefinitions([
    {
      baseCardCode: 'PL!SP-pb2-026',
      heartColor: HeartColor.RED,
      count: 2,
      abilityId: SP_PB2_026_CONTINUOUS_ACTIVE_ENERGY_GAIN_TWO_RED_HEART_ABILITY_ID,
    },
  ]),
  ...createSuccessZoneUnitHeartContinuousDefinitions([
    {
      baseCardCode: 'PL!-bp6-012',
      unitName: 'Printemps',
      heartColor: HeartColor.YELLOW,
      abilityId: BP6_012_CONTINUOUS_SUCCESS_ZONE_PRINTEMPS_CARD_YELLOW_HEART_ABILITY_ID,
    },
    {
      baseCardCode: 'PL!-bp6-014',
      unitName: 'lilywhite',
      heartColor: HeartColor.PINK,
      abilityId: BP6_014_CONTINUOUS_SUCCESS_ZONE_LILYWHITE_CARD_PINK_HEART_ABILITY_ID,
    },
    {
      baseCardCode: 'PL!-bp6-015',
      unitName: 'BiBi',
      heartColor: HeartColor.PURPLE,
      abilityId: BP6_015_CONTINUOUS_SUCCESS_ZONE_BIBI_CARD_PURPLE_HEART_ABILITY_ID,
    },
  ]),
];

const LIVE_CARD_ZONE_CONTINUOUS_LIVE_MODIFIER_DEFINITIONS: readonly LiveCardZoneContinuousLiveModifierDefinition[] =
  [
    ...(['SUCCESS', 'LIVE'] as const).map((sourceZone) => ({
      sourceZone,
      visibility:
        sourceZone === 'SUCCESS'
          ? PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY
          : SELF_LIVE_ZONE_CONTENTS_VISIBILITY,
      baseCardCodes: ['PL!-pb2-038'],
      nonStackingAbilityId: 'PL!-pb2-038:continuous-two-muse-non-stacking-live-score',
      collect: ({ game, playerId, sourceCardId }: ContinuousLiveModifierContext) =>
        collectTwoMuseStageNonStackingScoreModifier(game, playerId, sourceCardId),
    })),
    {
      visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
      baseCardCodes: ['PL!-bp4-020'],
      collect: ({ game, playerId, sourceCardId }) =>
        collectLoveWingBellCenterMuseBladeModifier(game, playerId, sourceCardId),
    },
    {
      visibility: SELF_LIVE_ZONE_CONTENTS_VISIBILITY,
      baseCardCodes: ['PL!-bp6-022'],
      nonStackingAbilityId: 'PL!-bp6-022:continuous-success-zone-muse-live-requirement',
      collect: ({ game, playerId, sourceCardId }) =>
        collectDreaminGoGoRequirementModifiers(game, playerId, sourceCardId),
    },
  ];

const MEMBER_SLOT_ORDER: readonly SlotPosition[] = [
  SlotPosition.LEFT,
  SlotPosition.CENTER,
  SlotPosition.RIGHT,
];
const HS_BP1_003_CONTINUOUS_SCORE_ABILITY_ID =
  'PL!HS-bp1-003-SEC:continuous-three-different-hasunosora-score';
const PL_PB2_030_CONTINUOUS_SUCCESS_SCORE_PER_FIVE_GAIN_BLADE_ABILITY_ID =
  'PL!-pb2-030:continuous-success-score-per-five-gain-blade';
const PL_BP5_111_CONTINUOUS_OTHER_ARISE_BLUE_HEART_ABILITY_ID =
  'PL!-bp5-111:continuous-other-arise-blue-heart';
const PL_BP5_333_CONTINUOUS_WAITING_BLUE_HEART_ABILITY_ID =
  'PL!-bp5-333:continuous-waiting-blue-heart';
const BP4_002_CONTINUOUS_LIVE_WITHOUT_TIMING_PURPLE_HEART_ABILITY_ID =
  'PL!-bp4-002:continuous-live-without-timing-purple-heart';
const BP5_003_CONTINUOUS_THREE_DIFFERENT_NAMES_YELLOW_HEART_ABILITY_ID =
  'PL!-bp5-003:continuous-three-different-names-yellow-heart';
const N_BP5_002_CONTINUOUS_STAGE_MOST_HEARTS_LIVE_SCORE_ABILITY_ID =
  'PL!N-bp5-002:continuous-stage-most-hearts-live-score';
const SP_BP5_012_CONTINUOUS_LIELLA_LIVE_REQUIREMENT_EIGHT_YELLOW_HEART_ABILITY_ID =
  'PL!SP-bp5-012:continuous-liella-live-requirement-eight-yellow-heart';
const SP_BP5_011_CONTINUOUS_SLOT_HEARTS_ABILITY_ID = 'PL!SP-bp5-011:continuous-slot-hearts';
const SP_BP5_016_CONTINUOUS_ENERGY_TEN_GAIN_TWO_PURPLE_HEART_ABILITY_ID =
  'PL!SP-bp5-016:continuous-energy-ten-gain-two-purple-heart';
const SP_BP5_111_CONTINUOUS_ENERGY_EXACT_EIGHT_LIVE_SCORE_ABILITY_ID =
  'PL!SP-bp5-111:continuous-energy-exact-eight-live-score';
const SP_BP5_222_CONTINUOUS_ENERGY_EXACT_EIGHT_LIVE_SCORE_ABILITY_ID =
  'PL!SP-bp5-222:continuous-energy-exact-eight-live-score';
const SP_PB1_002_CONTINUOUS_ENERGY_TWELVE_LIVE_SCORE_ABILITY_ID =
  'PL!SP-pb1-002:continuous-energy-twelve-live-score';
const BP6_022_CONTINUOUS_SUCCESS_ZONE_MUSE_LIVE_REQUIREMENT_ABILITY_ID =
  'PL!-bp6-022:continuous-success-zone-muse-live-requirement';
const PL_BP8_001_CONTINUOUS_SUCCESS_SCORE_SIX_LOW_SCORE_MUSE_LIVE_REQUIREMENT_ABILITY_ID =
  'PL!-bp8-001:continuous-success-score-six-low-score-muse-live-requirement';
const KARIN_CONTINUOUS_NOT_MOVED_BLADE_ABILITY_ID =
  'PL!N-pb1-004:continuous-not-position-moved-gain-two-blade';
const N_PR_024_CONTINUOUS_SUCCESS_LIVE_TOTAL_FOUR_GAIN_TWO_BLADE_ABILITY_ID =
  'PL!N-PR-024-PR:continuous-success-live-total-four-gain-two-blade';
const PR_CONTINUOUS_TOTAL_SUCCESS_LIVE_SCORE_TEN_GAIN_PINK_HEART_ABILITY_ID =
  'PR:continuous-total-success-live-score-ten-gain-pink-heart';
const HS_PB1_014_CONTINUOUS_FRONT_HIGH_COST_PINK_HEART_ABILITY_ID =
  'PL!HS-pb1-014-R:continuous-front-high-cost-pink-heart';
const S_BP6_009_CONTINUOUS_SUCCESS_LIVE_DIFFERENCE_GAIN_BLADE_ABILITY_ID =
  'PL!S-bp6-009:continuous-success-live-difference-gain-blade';
const S_BP2_001_CONTINUOUS_OWN_NO_SUCCESS_OPPONENT_HAS_SUCCESS_GAIN_THREE_BLADE_ABILITY_ID =
  'PL!S-bp2-001:continuous-own-no-success-opponent-has-success-gain-three-blade';
const PL_S_BP5_008_CONTINUOUS_OPPONENT_REMAINING_HEART_SCORE_ABILITY_ID =
  'PL!S-bp5-008:continuous-opponent-remaining-heart-score';
const HS_PB1_007_CONTINUOUS_EXACT_TWO_OWN_OPPONENT_THREE_PURPLE_HEART_ABILITY_ID =
  'PL!HS-pb1-007:continuous-exact-two-own-opponent-three-purple-heart';
const HS_BP5_002_CONTINUOUS_THREE_DIFFERENT_STAGE_MEMBER_COSTS_BLUE_HEART_BLADE_ABILITY_ID =
  'PL!HS-bp5-002:continuous-three-different-stage-member-costs-blue-heart-blade';
const HS_BP5_004_CONTINUOUS_NON_CERISE_HIGH_COST_STAGE_MEMBER_GAIN_BLADE_ABILITY_ID =
  'PL!HS-bp5-004:continuous-non-cerise-high-cost-stage-members-gain-blade';
const HS_BP2_002_CONTINUOUS_OTHER_HIGHER_COST_GAIN_THREE_BLADE_ABILITY_ID =
  'PL!HS-bp2-002:continuous-other-higher-cost-gain-three-blade';
const HS_BP5_007_CONTINUOUS_OTHER_EDELNOTE_MEMBER_BLADE_ABILITY_ID =
  'PL!HS-bp5-007:continuous-other-edelnote-member-blade';
const HS_BP2_006_CONTINUOUS_OTHER_MIRACRA_STAGE_MEMBER_BLADE_ABILITY_ID =
  'PL!HS-bp2-006:continuous-other-miracra-stage-member-blade';
const HS_BP6_002_CONTINUOUS_ALONE_GAIN_TWO_BLADE_ABILITY_ID =
  'PL!HS-bp6-002:continuous-alone-gain-two-blade';
const HS_PB1_015_CONTINUOUS_ALONE_LOSE_THREE_BLADE_ABILITY_ID =
  'PL!HS-pb1-015-R:continuous-alone-lose-three-blade';
const HS_BP5_016_CONTINUOUS_OPPONENT_TWO_WAITING_PURPLE_HEART_ABILITY_ID =
  'PL!HS-bp5-016-N:continuous-opponent-two-waiting-purple-heart';
const HS_SD1_004_CONTINUOUS_STAGE_KAHO_KOSUZU_HIME_GREEN_HEART_ABILITY_ID =
  'PL!HS-sd1-004-SD:continuous-stage-kaho-kosuzu-hime-green-heart';
const HS_SD1_005_CONTINUOUS_STAGE_SAYAKA_GINKO_HIME_BLADE_ABILITY_ID =
  'PL!HS-sd1-005-SD:continuous-stage-sayaka-ginko-hime-blade';

function getScoreModifiers(
  playerId: string,
  liveModifiers: readonly LiveModifierState[]
): ScoreModifierState[] {
  return liveModifiers.filter(
    (modifier): modifier is ScoreModifierState =>
      modifier.kind === 'SCORE' && modifier.playerId === playerId
  );
}

function getRemainingHeartTotalCount(game: GameState, playerId: string): number {
  return (game.liveResolution.playerRemainingHearts.get(playerId) ?? []).reduce(
    (total, heart) => total + heart.count,
    0
  );
}

function getHeartModifiers(
  playerId: string,
  liveModifiers: readonly LiveModifierState[]
): HeartModifierState[] {
  return liveModifiers.filter(
    (modifier): modifier is HeartModifierState =>
      modifier.kind === 'HEART' && modifier.target === 'PLAYER' && modifier.playerId === playerId
  );
}

function getBladeModifiers(
  playerId: string,
  liveModifiers: readonly LiveModifierState[]
): BladeModifierState[] {
  return liveModifiers.filter(
    (modifier): modifier is BladeModifierState =>
      modifier.kind === 'BLADE' && modifier.playerId === playerId
  );
}

function getCheerCountModifiers(
  playerId: string,
  liveModifiers: readonly LiveModifierState[]
): CheerCountModifierState[] {
  return liveModifiers.filter(
    (modifier): modifier is CheerCountModifierState =>
      modifier.kind === 'CHEER_COUNT' && modifier.playerId === playerId
  );
}

function getRequirementModifiers(
  liveCardId: string,
  liveModifiers: readonly LiveModifierState[]
): RequirementModifierState[] {
  return liveModifiers.filter(
    (modifier): modifier is RequirementModifierState =>
      modifier.kind === 'REQUIREMENT' && modifier.liveCardId === liveCardId
  );
}

export function collectLiveModifiers(game: GameState): readonly LiveModifierState[] {
  const modifiers = [...game.liveResolution.liveModifiers, ...collectContinuousLiveModifiers(game)];
  modifiers.push(...collectAzaleaGreenHeartBladeModifiers(game, modifiers));
  // Riko depends on other members' final BLADE, including Kanan's green-Heart bonus.
  // Only the center can receive this bonus, so neither side contributor can depend on it.
  modifiers.push(...collectRikoWaitingAqoursBladeModifiers(game, modifiers));
  return modifiers;
}

/** Read-only registry projection used by governance tests and architecture audits. */
export function getContinuousLiveModifierVisibilityDeclarations(): readonly {
  readonly baseCardCodes: readonly string[];
  readonly visibility: ContinuousLiveModifierVisibility;
}[] {
  return [
    ...CONTINUOUS_LIVE_MODIFIER_DEFINITIONS,
    ...LIVE_CARD_ZONE_CONTINUOUS_LIVE_MODIFIER_DEFINITIONS,
    {
      baseCardCodes: [
        HS_PR_044_KOSUZU_BASE_CARD_CODE,
        S_PB2_021_KANAN_BASE_CARD_CODE,
        S_PB2_011_RIKO_BASE_CARD_CODE,
      ],
      visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    },
  ].map(({ baseCardCodes, visibility }) => ({
    baseCardCodes,
    visibility,
  }));
}

function collectContinuousLiveModifiers(game: GameState): readonly LiveModifierState[] {
  const modifiers: LiveModifierState[] = [];
  const dependentHearts: {
    definition: ContinuousLiveModifierDefinition;
    context: ContinuousLiveModifierContext;
  }[] = [];

  for (const player of game.players) {
    const successLiveCount = player.successZone.cardIds.length;

    for (const cardId of getAllMemberCardIds(player.memberSlots)) {
      const card = getCardById(game, cardId);
      if (!card || isCardAbilitySuppressedByDarkHextech(game, cardId)) {
        continue;
      }

      for (const definition of CONTINUOUS_LIVE_MODIFIER_DEFINITIONS) {
        if (!doesContinuousDefinitionMatchCardCode(definition, card.data.cardCode)) {
          continue;
        }

        const context = { game, playerId: player.id, sourceCardId: cardId, successLiveCount };
        if (definition.dependsOnLiveRequirements) {
          dependentHearts.push({ definition, context });
          continue;
        }
        modifiers.push(...collectModifiersFromContinuousDefinition(definition, context));
      }
    }

    // Ordinary continuous definitions intentionally remain top-level-only. This
    // exact registry is the narrow opt-in boundary for abilities whose source is memberBelow.
    for (const slot of MEMBER_SLOT_ORDER) {
      const hostCardId = player.memberSlots.slots[slot];
      const hostCard = hostCardId ? getCardById(game, hostCardId) : null;
      if (
        !hostCardId ||
        !hostCard ||
        hostCard.ownerId !== player.id ||
        !isMemberCardData(hostCard.data)
      ) {
        continue;
      }
      for (const sourceCardId of player.memberSlots.memberBelow[slot] ?? []) {
        const sourceCard = getCardById(game, sourceCardId);
        if (sourceCard?.ownerId !== player.id || !isMemberCardData(sourceCard.data)) {
          continue;
        }
        const config = BELOW_HOST_BLADE_SOURCES.find(
          ({ base, group }) =>
            cardCodeMatchesBase(sourceCard.data.cardCode, base) &&
            cardBelongsToGroup(hostCard.data, group)
        );
        if (!config) continue;
        const modifier = createBladeLiveModifierForTargetMember(game, {
          playerId: player.id,
          targetMemberCardId: hostCardId,
          sourceCardId,
          abilityId: config.abilityId,
          countDelta: 1,
        });
        if (modifier) modifiers.push(modifier);
      }
    }

    const appliedNonStackingAbilityIds = new Set<string>();
    // Resolve public success-zone sources first so an equivalent hidden LIVE
    // source cannot hide an already-public non-stacking reward.
    for (const sourceZone of ['SUCCESS', 'LIVE'] as const) {
      const sourceCardIds =
        sourceZone === 'SUCCESS' ? player.successZone.cardIds : player.liveZone.cardIds;
      for (const cardId of sourceCardIds) {
        const card = getCardById(game, cardId);
        if (
          !card ||
          !isLiveCardData(card.data) ||
          isCardAbilitySuppressedByDarkHextech(game, cardId)
        ) {
          continue;
        }

        for (const definition of LIVE_CARD_ZONE_CONTINUOUS_LIVE_MODIFIER_DEFINITIONS) {
          if ((definition.sourceZone ?? 'SUCCESS') !== sourceZone) continue;
          if (!doesContinuousDefinitionMatchCardCode(definition, card.data.cardCode)) {
            continue;
          }
          if (
            definition.nonStackingAbilityId !== undefined &&
            appliedNonStackingAbilityIds.has(definition.nonStackingAbilityId)
          ) {
            continue;
          }

          const collected = collectModifiersFromContinuousDefinition(definition, {
            game,
            playerId: player.id,
            sourceCardId: cardId,
            successLiveCount,
          });
          modifiers.push(...collected);

          if (definition.nonStackingAbilityId !== undefined && collected.length > 0) {
            appliedNonStackingAbilityIds.add(definition.nonStackingAbilityId);
          }
        }
      }
    }
  }

  // Conditional Hextech scores read the ordinary effective cheer rules without
  // recursively collecting their own score modifiers. Preserve modifier order.
  const continuous = [
    ...collectHextechLiveModifiers(game, [...game.liveResolution.liveModifiers, ...modifiers]),
    ...modifiers,
  ];
  // A requirement may be changed by the opponent or the ruleset. Use the same
  // order as judgment without recursively invoking collectLiveModifiers.
  if (dependentHearts.length) {
    const snapshot = [...game.liveResolution.liveModifiers, ...continuous];
    for (const { definition, context } of dependentHearts) {
      continuous.push(...collectModifiersFromContinuousDefinition(definition, context, snapshot));
    }
  }
  return continuous;
}

function collectTwoMuseStageNonStackingScoreModifier(
  game: GameState,
  playerId: string,
  sourceCardId: string
): readonly LiveModifierState[] {
  const player = getPlayerById(game, playerId);
  const source = getCardById(game, sourceCardId);
  if (!player || source?.ownerId !== playerId) return [];
  const memberIds = getAllMemberCardIds(player.memberSlots);
  if (
    memberIds.length !== 2 ||
    !memberIds.every((id) => {
      const card = getCardById(game, id);
      return card !== null && isMemberCardData(card.data) && cardBelongsToGroup(card.data, "μ's");
    })
  ) {
    return [];
  }
  return [
    {
      kind: 'SCORE',
      playerId,
      sourceCardId,
      abilityId: 'PL!-pb2-038:continuous-two-muse-non-stacking-live-score',
      countDelta: 1,
    },
  ];
}

function collectModifiersFromContinuousDefinition(
  definition: ContinuousLiveModifierDefinition,
  context: ContinuousLiveModifierContext,
  liveModifiers: readonly LiveModifierState[] = context.game.liveResolution.liveModifiers
): readonly LiveModifierState[] {
  const collected = definition.collect(context, liveModifiers);
  if (definition.visibility.kind === 'PUBLIC' || collected.length === 0) {
    return collected;
  }

  const dependentPlayer =
    definition.visibility.player === 'SELF'
      ? getPlayerById(context.game, context.playerId)
      : getOpponent(context.game, context.playerId);
  if (!dependentPlayer) {
    return collected;
  }

  const visibilityDependency = playerLiveZoneContentsVisibilityDependency(dependentPlayer.id);
  return collected.map((modifier) => ({ ...modifier, visibilityDependency }));
}

function playerLiveZoneContentsVisibilityDependency(
  playerId: string
): LiveModifierVisibilityDependency {
  return { kind: 'PLAYER_LIVE_ZONE_CONTENTS', playerId };
}

function collectDreaminGoGoRequirementModifiers(
  game: GameState,
  playerId: string,
  sourceCardId: string
): readonly LiveModifierState[] {
  return collectOwnLiveRequirementModifiers(game, playerId, sourceCardId, {
    abilityId: BP6_022_CONTINUOUS_SUCCESS_ZONE_MUSE_LIVE_REQUIREMENT_ABILITY_ID,
    matches: (card) => card.score >= 5 && cardBelongsToGroup(card, "μ's"),
    genericCountDelta: -2,
  });
}

function collectOwnLiveRequirementModifiers(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  config: {
    readonly abilityId: string;
    readonly matches: (card: LiveCardData) => boolean;
    readonly genericCountDelta: number;
  }
): readonly LiveModifierState[] {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return [];
  }

  return player.liveZone.cardIds.flatMap((liveCardId) => {
    const card = getCardById(game, liveCardId);
    if (!card || !isLiveCardData(card.data) || !config.matches(card.data)) {
      return [];
    }

    return [
      {
        kind: 'REQUIREMENT' as const,
        liveCardId,
        modifiers: [{ color: HeartColor.RAINBOW, countDelta: config.genericCountDelta }],
        sourceCardId,
        abilityId: config.abilityId,
      },
    ];
  });
}

function collectOpponentLiveRequirementPlusOneModifiers(
  game: GameState,
  playerId: string,
  sourceCardId: string
): readonly LiveModifierState[] {
  const opponent = game.players.find((candidate) => candidate.id !== playerId);
  if (!opponent) {
    return [];
  }

  return opponent.liveZone.cardIds.flatMap((liveCardId) => {
    const liveCard = getCardById(game, liveCardId);
    return liveCard && isLiveCardData(liveCard.data)
      ? [
          {
            kind: 'REQUIREMENT' as const,
            liveCardId,
            modifiers: [{ color: HeartColor.RAINBOW, countDelta: 1 }],
            sourceCardId,
            abilityId: SP_BP2_010_CONTINUOUS_OPPONENT_LIVE_REQUIREMENT_PLUS_ONE_ABILITY_ID,
          },
        ]
      : [];
  });
}

function collectSingleOpponentLiveRequirementPlusOneModifier(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  abilityId: string
): readonly LiveModifierState[] {
  const opponent = game.players.find((candidate) => candidate.id !== playerId);
  const liveCardId = opponent?.liveZone.cardIds.find((candidateLiveCardId) => {
    const liveCard = getCardById(game, candidateLiveCardId);
    return liveCard !== null && isLiveCardData(liveCard.data);
  });
  return liveCardId
    ? [
        {
          kind: 'REQUIREMENT' as const,
          liveCardId,
          modifiers: [{ color: HeartColor.RAINBOW, countDelta: 1 }],
          sourceCardId,
          abilityId,
        },
      ]
    : [];
}

function collectLoveWingBellCenterMuseBladeModifier(
  game: GameState,
  playerId: string,
  sourceCardId: string
): readonly LiveModifierState[] {
  const player = getPlayerById(game, playerId);
  const source = getCardById(game, sourceCardId);
  const centerCardId = player?.memberSlots.slots[SlotPosition.CENTER] ?? null;
  const centerCard = centerCardId ? getCardById(game, centerCardId) : null;
  if (
    !player ||
    !source ||
    source.ownerId !== playerId ||
    !isLiveCardData(source.data) ||
    getBaseCardCode(source.data.cardCode) !== 'PL!-bp4-020' ||
    !player.successZone.cardIds.includes(sourceCardId) ||
    !centerCardId ||
    !centerCard ||
    centerCard.ownerId !== playerId ||
    !isMemberCardData(centerCard.data) ||
    !cardBelongsToGroup(centerCard.data, "μ's")
  ) {
    return [];
  }

  return [
    {
      kind: 'BLADE',
      target: 'TARGET_MEMBER',
      playerId,
      countDelta: 1,
      sourceCardId,
      targetMemberCardId: centerCardId,
      abilityId: PL_BP4_020_CONTINUOUS_SUCCESS_ZONE_CENTER_MUSE_GAIN_BLADE_ABILITY_ID,
    },
  ];
}

function hasSuccessfulLiveScoreLead(
  game: GameState,
  playerId: string,
  sourceCardId: string
): boolean {
  const opponent = game.players.find((candidate) => candidate.id !== playerId);
  if (!opponent) {
    return false;
  }
  return (
    sumSuccessfulLiveScoreForCardEffect(game, playerId, sourceCardId, [playerId]) >
    sumSuccessfulLiveScoreForCardEffect(game, playerId, sourceCardId, [opponent.id])
  );
}

function opponentSuccessLiveScoreAtLeast(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  threshold: number
): boolean {
  const player = getPlayerById(game, playerId);
  const opponent = player ? getOpponent(game, player.id) : null;
  return opponent
    ? successLiveScoreForCardEffectAtLeast(game, playerId, sourceCardId, [opponent.id], threshold)
    : false;
}

function getTotalEnergyZoneCount(game: GameState, playerId: string): number {
  const player = getPlayerById(game, playerId);
  const opponent = player ? getOpponent(game, player.id) : null;
  return (player?.energyZone.cardIds.length ?? 0) + (opponent?.energyZone.cardIds.length ?? 0);
}

function countTotalSuccessLiveCards(game: GameState, playerId: string): number {
  const player = game.players.find((candidate) => candidate.id === playerId);
  const opponent = game.players.find((candidate) => candidate.id !== playerId);
  return (player?.successZone.cardIds.length ?? 0) + (opponent?.successZone.cardIds.length ?? 0);
}

function hasLiellaLiveWithRequirementTotalAtLeast(
  game: GameState,
  playerId: string,
  minRequirementTotal: number,
  liveModifiers: readonly LiveModifierState[]
): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return false;
  }

  return player.liveZone.cardIds.some((liveCardId) => {
    const card = getCardById(game, liveCardId);
    return (
      card !== null &&
      isLiveCardData(card.data) &&
      cardBelongsToGroup(card.data, 'Liella!') &&
      getEffectiveLiveRequirement(game, liveCardId, card.data.requirements, liveModifiers)
        .totalRequired >= minRequirementTotal
    );
  });
}

function hasLiveZoneThreeIncludingNijigasakiLive(game: GameState, playerId: string): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player || player.liveZone.cardIds.length < 3) {
    return false;
  }

  return player.liveZone.cardIds.some((liveCardId) => {
    const card = getCardById(game, liveCardId);
    return card !== null && isLiveCardData(card.data) && cardBelongsToGroup(card.data, '虹ヶ咲');
  });
}

function countActualLiveCardsInLiveZone(game: GameState, playerId: string): number {
  const player = getPlayerById(game, playerId);
  if (!player) {
    return 0;
  }
  return player.liveZone.cardIds.reduce((count, cardId) => {
    const card = getCardById(game, cardId);
    return count + (card !== null && isLiveCardData(card.data) ? 1 : 0);
  }, 0);
}

function doesContinuousDefinitionMatchCardCode(
  definition: ContinuousLiveModifierDefinition,
  cardCode: string
): boolean {
  return definition.baseCardCodes.some((baseCardCode) =>
    cardCodeMatchesBase(cardCode, baseCardCode)
  );
}

function createSideSlotBladeContinuousDefinitions(
  definitions: readonly SideSlotBladeContinuousDefinition[]
): readonly ContinuousLiveModifierDefinition[] {
  return definitions.map((definition) => ({
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: [definition.baseCardCode],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceStageMemberInSlot(game, playerId, sourceCardId, definition.requiredSlot)
        ? [
            {
              kind: 'BLADE',
              target: 'SOURCE_MEMBER',
              playerId,
              countDelta: definition.countDelta,
              sourceCardId,
              abilityId: definition.abilityId,
            },
          ]
        : [],
  }));
}

function createEnergyThresholdHeartContinuousDefinitions(
  definitions: readonly EnergyThresholdHeartContinuousDefinition[]
): readonly ContinuousLiveModifierDefinition[] {
  return definitions.map((definition) => ({
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: [definition.baseCardCode],
    collect: ({ game, playerId, sourceCardId }) => {
      if (!isSourceMainStageMember(game, playerId, sourceCardId)) {
        return [];
      }

      const energyCount = countPlayerEnergyCards(game, playerId);
      const heartCount = energyCount >= 8 ? 2 : energyCount >= 6 ? 1 : 0;
      if (heartCount === 0) {
        return [];
      }

      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: definition.abilityId,
        hearts: [{ color: definition.heartColor, count: heartCount }],
      });
      return modifier ? [modifier] : [];
    },
  }));
}

function createSuccessScoreThresholdHeartContinuousDefinitions(
  definitions: readonly SuccessScoreThresholdHeartContinuousDefinition[]
): readonly ContinuousLiveModifierDefinition[] {
  return definitions.map((definition) => ({
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: [definition.baseCardCode],
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !successLiveScoreForCardEffectAtLeast(
          game,
          playerId,
          sourceCardId,
          [playerId],
          definition.minScore
        )
      ) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: definition.abilityId,
        hearts: definition.hearts,
      });
      return modifier ? [modifier] : [];
    },
  }));
}

function createActiveEnergyHeartContinuousDefinitions(
  definitions: readonly ActiveEnergyHeartContinuousDefinition[]
): readonly ContinuousLiveModifierDefinition[] {
  return definitions.map((definition) => ({
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: [definition.baseCardCode],
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !isSourceMainStageMember(game, playerId, sourceCardId) ||
        !hasNonWaitingEnergy(game, playerId)
      ) {
        return [];
      }

      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: definition.abilityId,
        hearts: [{ color: definition.heartColor, count: definition.count }],
      });
      return modifier ? [modifier] : [];
    },
  }));
}

function createSuccessZoneUnitHeartContinuousDefinitions(
  definitions: readonly SuccessZoneUnitHeartContinuousDefinition[]
): readonly ContinuousLiveModifierDefinition[] {
  return definitions.map((definition) => ({
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: [definition.baseCardCode],
    collect: ({ game, playerId, sourceCardId }) => {
      if (!successZoneHasUnitCard(game, playerId, definition.unitName)) {
        return [];
      }

      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: definition.abilityId,
        hearts: [{ color: definition.heartColor, count: 1 }],
      });
      return modifier ? [modifier] : [];
    },
  }));
}

function createStageHeartOpponentLiveRequirementContinuousDefinitions(
  definitions: readonly StageHeartOpponentLiveRequirementContinuousDefinition[]
): readonly ContinuousLiveModifierDefinition[] {
  return definitions.map((definition) => ({
    visibility: OPPONENT_LIVE_ZONE_CONTENTS_VISIBILITY,
    baseCardCodes: [definition.baseCardCode],
    collect: ({ game, playerId, sourceCardId }) =>
      isSourceMainStageMember(game, playerId, sourceCardId) &&
      countEffectiveStageHeartColor(
        game,
        playerId,
        definition.heartColor,
        game.liveResolution.liveModifiers
      ) >= 5
        ? collectSingleOpponentLiveRequirementPlusOneModifier(
            game,
            playerId,
            sourceCardId,
            definition.abilityId
          )
        : [],
  }));
}

function createTotalStageSixHeartContinuousDefinitions(
  definitions: readonly TotalStageSixHeartContinuousDefinition[]
): readonly ContinuousLiveModifierDefinition[] {
  return definitions.map(({ baseCardCodes, abilityId, heartColors }) => ({
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes,
    collect: ({ game, playerId, sourceCardId }) => {
      if (
        !isSourceMainStageMember(game, playerId, sourceCardId) ||
        countTotalStageMembers(game) !== 6
      ) {
        return [];
      }
      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId,
        hearts: heartColors.map((color) => ({ color, count: 1 })),
      });
      return modifier ? [modifier] : [];
    },
  }));
}

function isSourceStageMemberInSlot(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  requiredSlot: SlotPosition
): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  return player?.memberSlots.slots[requiredSlot] === sourceCardId;
}

function isSourceMainStageMember(game: GameState, playerId: string, sourceCardId: string): boolean {
  return getSourceMainStageSlot(game, playerId, sourceCardId) !== null;
}

function isCenterStageMemberAtHighestEffectiveCost(game: GameState, playerId: string): boolean {
  const player = getPlayerById(game, playerId);
  const centerCardId = player?.memberSlots.slots[SlotPosition.CENTER] ?? null;
  if (!player || !centerCardId) {
    return false;
  }

  const stageMemberCardIds = MEMBER_SLOT_ORDER.map((slot) => player.memberSlots.slots[slot]).filter(
    (cardId): cardId is string => cardId !== null
  );
  const centerEffectiveCost = getMemberEffectiveCost(game, playerId, centerCardId);
  return stageMemberCardIds.every(
    (cardId) => getMemberEffectiveCost(game, playerId, cardId) <= centerEffectiveCost
  );
}

function getSourceMainStageSlot(
  game: GameState,
  playerId: string,
  sourceCardId: string
): SlotPosition | null {
  const player = game.players.find((candidate) => candidate.id === playerId);
  return MEMBER_SLOT_ORDER.find((slot) => player?.memberSlots.slots[slot] === sourceCardId) ?? null;
}

function sourceHasStrictlyMostEffectiveHeartsOnStage(
  game: GameState,
  playerId: string,
  sourceCardId: string
): boolean {
  // Continuous collection must not recursively call collectLiveModifiers.
  const leader = selectUniqueStageMemberWithMostEffectiveHearts(
    game,
    game.liveResolution.liveModifiers
  );
  return leader?.playerId === playerId && leader.memberCardId === sourceCardId;
}

/** Resolve all members against one caller-supplied snapshot; ties have no recipient. */
export function selectUniqueStageMemberWithMostEffectiveHearts(
  game: GameState,
  liveModifiers: readonly LiveModifierState[]
): {
  readonly playerId: string;
  readonly memberCardId: string;
  readonly heartCount: number;
} | null {
  let leader: { playerId: string; memberCardId: string; heartCount: number } | null = null;
  let tied = false;
  for (const player of game.players) {
    for (const memberCardId of getAllMemberCardIds(player.memberSlots)) {
      const card = getCardById(game, memberCardId);
      if (!card || !isMemberCardData(card.data)) continue;
      const heartCount = countEffectiveMemberHearts(game, player.id, memberCardId, liveModifiers);
      if (leader === null || heartCount > leader.heartCount) {
        leader = { playerId: player.id, memberCardId, heartCount };
        tied = false;
      } else if (heartCount === leader.heartCount) {
        tied = true;
      }
    }
  }
  return tied ? null : leader;
}

function countEffectiveMemberHearts(
  game: GameState,
  playerId: string,
  memberCardId: string,
  liveModifiers: readonly LiveModifierState[]
): number {
  return getMemberEffectiveHeartIcons(game, playerId, memberCardId, liveModifiers).reduce(
    (total, heart) => total + heart.count,
    0
  );
}

export function countEffectiveStageHeartColor(
  game: GameState,
  playerId: string,
  heartColor: HeartColor,
  liveModifiers: readonly LiveModifierState[]
): number {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return 0;
  }

  return getAllMemberCardIds(player.memberSlots).reduce(
    (total, memberCardId) =>
      total +
      getMemberEffectiveHeartIcons(game, playerId, memberCardId, liveModifiers)
        .filter((heart) => heart.color === heartColor)
        .reduce((memberTotal, heart) => memberTotal + heart.count, 0),
    0
  );
}

function countEnergyBelowSourceMember(
  game: GameState,
  playerId: string,
  sourceCardId: string
): number {
  const player = game.players.find((candidate) => candidate.id === playerId);
  const sourceCard = getCardById(game, sourceCardId);
  if (!player || sourceCard?.ownerId !== playerId || !isMemberCardData(sourceCard.data)) {
    return 0;
  }
  const sourceSlot = MEMBER_SLOT_ORDER.find(
    (slot) => player.memberSlots.slots[slot] === sourceCardId
  );
  if (!sourceSlot) {
    return 0;
  }
  return (player.memberSlots.energyBelow[sourceSlot] ?? []).filter((energyCardId) => {
    const energyCard = getCardById(game, energyCardId);
    return energyCard?.ownerId === playerId && isEnergyCardData(energyCard.data);
  }).length;
}

function createEnergyComparisonContinuousModifierDefinition(
  config: EnergyComparisonContinuousDefinition
): ContinuousLiveModifierDefinition {
  return {
    visibility: PUBLIC_CONTINUOUS_LIVE_MODIFIER_VISIBILITY,
    baseCardCodes: [config.baseCardCode],
    collect: ({ game, playerId, sourceCardId }) => {
      if (!isSourceMainStageMember(game, playerId, sourceCardId)) {
        return [];
      }

      const ownEnergyCount = countPlayerEnergyCards(game, playerId);
      const opponentEnergyCount = countOpponentEnergyCards(game, playerId);
      const comparisonMatches =
        config.comparison === 'SELF_MORE'
          ? ownEnergyCount > opponentEnergyCount
          : opponentEnergyCount > ownEnergyCount;
      if (!comparisonMatches) {
        return [];
      }

      if (config.reward.kind === 'BLADE') {
        return [
          {
            kind: 'BLADE',
            target: 'SOURCE_MEMBER',
            playerId,
            countDelta: config.reward.countDelta,
            sourceCardId,
            abilityId: config.abilityId,
          },
        ];
      }

      const modifier = createHeartLiveModifierForSourceMember(game, {
        playerId,
        sourceCardId,
        abilityId: config.abilityId,
        hearts: [{ color: config.reward.heartColor, count: config.reward.count }],
      });
      return modifier ? [modifier] : [];
    },
  };
}

function countPlayerEnergyCards(game: GameState, playerId: string): number {
  const player = game.players.find((candidate) => candidate.id === playerId);
  return player?.energyZone.cardIds.length ?? 0;
}

function countOpponentEnergyCards(game: GameState, playerId: string): number {
  const opponent = game.players.find((candidate) => candidate.id !== playerId);
  return opponent?.energyZone.cardIds.length ?? 0;
}

function sumStageMemberEffectiveCost(game: GameState, playerId: string): number {
  const player = getPlayerById(game, playerId);
  if (!player) {
    return 0;
  }

  return getAllMemberCardIds(player.memberSlots).reduce(
    (total, cardId) => total + getMemberEffectiveCost(game, playerId, cardId),
    0
  );
}

function sumOpponentStageMemberEffectiveCost(game: GameState, playerId: string): number {
  const opponent = game.players.find((candidate) => candidate.id !== playerId);
  return opponent ? sumStageMemberEffectiveCost(game, opponent.id) : 0;
}

const ORDINARY_HEART_COLORS: readonly HeartColor[] = [
  HeartColor.PINK,
  HeartColor.RED,
  HeartColor.YELLOW,
  HeartColor.GREEN,
  HeartColor.BLUE,
  HeartColor.PURPLE,
];

function hasOwnLiveCardWithEffectiveRequirementAllSixOrdinaryColors(
  game: GameState,
  playerId: string,
  liveModifiers: readonly LiveModifierState[]
): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return false;
  }

  return player.liveZone.cardIds.some((liveCardId) => {
    const card = getCardById(game, liveCardId);
    if (!card || !isLiveCardData(card.data)) {
      return false;
    }

    const effectiveRequirement = getEffectiveLiveRequirement(
      game,
      liveCardId,
      card.data.requirements,
      liveModifiers
    );

    return ORDINARY_HEART_COLORS.every(
      (color) => (effectiveRequirement.colorRequirements.get(color) ?? 0) >= 1
    );
  });
}

function countTotalStageMembers(game: GameState): number {
  return game.players.reduce(
    (total, player) => total + getAllMemberCardIds(player.memberSlots).length,
    0
  );
}

function hasNonWaitingEnergy(game: GameState, playerId: string): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  return (
    player?.energyZone.cardIds.some((cardId) => {
      const cardState = player.energyZone.cardStates.get(cardId);
      return cardState !== undefined && cardState.orientation !== OrientationState.WAITING;
    }) === true
  );
}

function successZoneHasUnitCard(game: GameState, playerId: string, unitName: string): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return false;
  }

  const normalizedUnitName = normalizeContinuousUnitName(unitName);
  return player.successZone.cardIds.some((cardId) => {
    const card = getCardById(game, cardId);
    return card !== null && cardMatchesNormalizedUnit(card.data, normalizedUnitName);
  });
}

function cardMatchesNormalizedUnit(
  card: { readonly unitName?: string; readonly cardText?: string },
  normalizedUnitName: string
): boolean {
  return (
    normalizeContinuousUnitName(card.unitName).includes(normalizedUnitName) ||
    normalizeContinuousUnitName(card.cardText).includes(normalizedUnitName)
  );
}

function hasThreeDifferentHasunosoraMembersOnStage(game: GameState, playerId: string): boolean {
  return hasAtLeastDifferentNamedStageMembers(game, playerId, 3, isHasunosoraMemberCard, '蓮ノ空');
}

function collectPb1014FrontHighCostHeartModifier(
  game: GameState,
  playerId: string,
  sourceCardId: string
): readonly LiveModifierState[] {
  const player = game.players.find((candidate) => candidate.id === playerId);
  const opponent = game.players.find((candidate) => candidate.id !== playerId);
  if (!player || !opponent) {
    return [];
  }

  const sourceSlot = MEMBER_SLOT_ORDER.find(
    (slot) => player.memberSlots.slots[slot] === sourceCardId
  );
  if (!sourceSlot) {
    return [];
  }

  const sourceCard = getCardById(game, sourceCardId);
  const opponentSlot = toPlayerLocalSlotForControllerPerspective(sourceSlot, playerId, opponent.id);
  const opponentCardId = opponent.memberSlots.slots[opponentSlot];
  const opponentCard = opponentCardId ? getCardById(game, opponentCardId) : null;
  if (
    !sourceCard ||
    !opponentCard ||
    !isMemberCardData(sourceCard.data) ||
    !isMemberCardData(opponentCard.data) ||
    opponentCard.data.cost <= sourceCard.data.cost
  ) {
    return [];
  }

  const modifier = createHeartLiveModifierForSourceMember(game, {
    playerId,
    sourceCardId,
    abilityId: HS_PB1_014_CONTINUOUS_FRONT_HIGH_COST_PINK_HEART_ABILITY_ID,
    hearts: [{ color: HeartColor.PINK, count: 1 }],
  });
  return modifier ? [modifier] : [];
}

function collectFrontLowCostMemberLoseBladeModifier(
  game: GameState,
  playerId: string,
  sourceCardId: string
): readonly BladeModifierState[] {
  const player = getPlayerById(game, playerId);
  const opponent = getOpponent(game, playerId);
  if (!player || !opponent) {
    return [];
  }

  const sourceSlot = MEMBER_SLOT_ORDER.find(
    (slot) => player.memberSlots.slots[slot] === sourceCardId
  );
  if (!sourceSlot) {
    return [];
  }

  const opponentSlot = toPlayerLocalSlotForControllerPerspective(
    sourceSlot,
    player.id,
    opponent.id
  );
  const targetMemberCardId = opponent.memberSlots.slots[opponentSlot];
  const targetMemberCard = targetMemberCardId ? getCardById(game, targetMemberCardId) : null;
  if (
    !targetMemberCardId ||
    !targetMemberCard ||
    targetMemberCard.ownerId !== opponent.id ||
    !isMemberCardData(targetMemberCard.data) ||
    targetMemberCard.data.cost > 4
  ) {
    return [];
  }

  return [
    {
      kind: 'BLADE',
      target: 'TARGET_MEMBER',
      playerId: opponent.id,
      countDelta: -1,
      sourceCardId,
      targetMemberCardId,
      abilityId: S_BP7_009_CONTINUOUS_FRONT_LOW_COST_MEMBER_LOSE_BLADE_ABILITY_ID,
    },
  ];
}

function collectHsPb1007SerasPurpleHeartModifier(
  game: GameState,
  playerId: string,
  sourceCardId: string
): readonly LiveModifierState[] {
  const modifier = createHeartLiveModifierForSourceMember(game, {
    playerId,
    sourceCardId,
    abilityId: HS_PB1_007_CONTINUOUS_EXACT_TWO_OWN_OPPONENT_THREE_PURPLE_HEART_ABILITY_ID,
    hearts: [{ color: HeartColor.PURPLE, count: 1 }],
  });
  return modifier ? [modifier] : [];
}

function collectHsBp5002SayakaContinuousModifiers(
  game: GameState,
  playerId: string,
  sourceCardId: string
): readonly LiveModifierState[] {
  const heartModifier = createHeartLiveModifierForSourceMember(game, {
    playerId,
    sourceCardId,
    abilityId: HS_BP5_002_CONTINUOUS_THREE_DIFFERENT_STAGE_MEMBER_COSTS_BLUE_HEART_BLADE_ABILITY_ID,
    hearts: [{ color: HeartColor.BLUE, count: 1 }],
  });
  if (!heartModifier) {
    return [];
  }

  return [
    heartModifier,
    {
      kind: 'BLADE',
      target: 'SOURCE_MEMBER',
      playerId,
      countDelta: 1,
      sourceCardId,
      abilityId:
        HS_BP5_002_CONTINUOUS_THREE_DIFFERENT_STAGE_MEMBER_COSTS_BLUE_HEART_BLADE_ABILITY_ID,
    },
  ];
}

function countHighCostNonCeriseBouquetStageMembers(game: GameState, playerId: string): number {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return 0;
  }

  return MEMBER_SLOT_ORDER.filter((slot) => {
    const cardId = player.memberSlots.slots[slot];
    const card = cardId ? getCardById(game, cardId) : null;
    return (
      cardId !== null &&
      card !== null &&
      isMemberCardData(card.data) &&
      getMemberEffectiveCost(game, playerId, cardId) >= 4 &&
      !cardBelongsToUnit(card.data, 'Cerise Bouquet')
    );
  }).length;
}

function collectExactEightEnergyScoreModifier(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  abilityId: string
): readonly LiveModifierState[] {
  return isSourceMainStageMember(game, playerId, sourceCardId) &&
    countPlayerEnergyCards(game, playerId) === 8
    ? [
        {
          kind: 'SCORE',
          playerId,
          countDelta: 1,
          sourceCardId,
          abilityId,
        },
      ]
    : [];
}

function collectHsSd1004GinkoGreenHeartModifier(
  game: GameState,
  playerId: string,
  sourceCardId: string
): readonly LiveModifierState[] {
  const modifier = createHeartLiveModifierForSourceMember(game, {
    playerId,
    sourceCardId,
    abilityId: HS_SD1_004_CONTINUOUS_STAGE_KAHO_KOSUZU_HIME_GREEN_HEART_ABILITY_ID,
    hearts: [{ color: HeartColor.GREEN, count: 1 }],
  });
  return modifier ? [modifier] : [];
}

function hasNamedStageMember(game: GameState, playerId: string, names: readonly string[]): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return false;
  }
  return MEMBER_SLOT_ORDER.some((slot) => {
    const cardId = player.memberSlots.slots[slot];
    const card = cardId ? getCardById(game, cardId) : null;
    return (
      card !== null && isMemberCardData(card.data) && cardNameMatchesAnyAlias(card.data, names)
    );
  });
}

function hasCenterNicoWithSideOriginalBladeTwoMembers(
  game: GameState,
  playerId: string,
  sourceCardId: string
): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player || findMemberSlot(player, sourceCardId) !== SlotPosition.CENTER) {
    return false;
  }

  const sideCardIds = [
    player.memberSlots.slots[SlotPosition.LEFT],
    player.memberSlots.slots[SlotPosition.RIGHT],
  ];
  if (sideCardIds.some((cardId) => cardId === null)) {
    return false;
  }

  return sideCardIds.every(
    (cardId) =>
      cardId !== null &&
      getMemberOriginalBladeCount(game, playerId, cardId, game.liveResolution.liveModifiers) === 2
  );
}

function isSourceCenterStageMember(
  game: GameState,
  playerId: string,
  sourceCardId: string
): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  return player ? findMemberSlot(player, sourceCardId) === SlotPosition.CENTER : false;
}

function sourceStageMemberHasOrientation(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  orientation: OrientationState
): boolean {
  const player = getPlayerById(game, playerId);
  return player?.memberSlots.cardStates.get(sourceCardId)?.orientation === orientation;
}

function hasStageMemberNamedAny(
  game: GameState,
  playerId: string,
  names: readonly string[]
): boolean {
  const player = getPlayerById(game, playerId);
  if (!player) {
    return false;
  }
  return MEMBER_SLOT_ORDER.some((slot) => {
    const cardId = player.memberSlots.slots[slot];
    const card = cardId ? getCardById(game, cardId) : null;
    return (
      card !== null && isMemberCardData(card.data) && cardNameMatchesAnyAlias(card.data, names)
    );
  });
}

function countOtherStageMembersBelongingToGroup(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  groupName: string
): number {
  const player = getPlayerById(game, playerId);
  if (!player) {
    return 0;
  }

  return MEMBER_SLOT_ORDER.reduce((count, slot) => {
    const cardId = player.memberSlots.slots[slot];
    if (!cardId || cardId === sourceCardId) {
      return count;
    }
    const card = getCardById(game, cardId);
    return card && isMemberCard(card) && cardBelongsToGroup(card.data, groupName)
      ? count + 1
      : count;
  }, 0);
}

function hasAtLeastDifferentNamedStageMembers(
  game: GameState,
  playerId: string,
  minCount: number,
  predicate: (card: NonNullable<ReturnType<typeof getCardById>>) => boolean = isMemberCard,
  groupName?: string
): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return false;
  }

  const cards = MEMBER_SLOT_ORDER.map((slot) => player.memberSlots.slots[slot])
    .map((cardId) => (cardId ? getCardById(game, cardId) : null))
    .filter(
      (card): card is NonNullable<ReturnType<typeof getCardById>> =>
        card !== null && isMemberCard(card) && predicate(card)
    );

  return hasAtLeastDifferentNamedCards(cards, minCount, (card) => card.data, {
    nameComparison: 'MEMBER_IDENTITY',
    groupName,
  });
}

function hasAtLeastDifferentEffectiveCostStageMembers(
  game: GameState,
  playerId: string,
  minCount: number
): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return false;
  }

  const costs = MEMBER_SLOT_ORDER.map((slot) => player.memberSlots.slots[slot])
    .map((cardId) => (cardId ? getCardById(game, cardId) : null))
    .filter(
      (card): card is NonNullable<ReturnType<typeof getCardById>> =>
        card !== null && isMemberCard(card)
    )
    .map((card) => getMemberEffectiveCost(game, playerId, card.instanceId));

  return new Set(costs).size >= minCount;
}

function countOwnStageMembersWithEffectiveCostAtLeast(
  game: GameState,
  playerId: string,
  minCost: number,
  liveModifiers: readonly LiveModifierState[] = game.liveResolution.liveModifiers
): number {
  const player = getPlayerById(game, playerId);
  if (!player) return 0;

  return getAllMemberCardIds(player.memberSlots).filter((cardId) => {
    const card = getCardById(game, cardId);
    return (
      card !== null &&
      card.ownerId === playerId &&
      isMemberCardData(card.data) &&
      getMemberEffectiveCost(game, playerId, cardId, liveModifiers) >= minCost
    );
  }).length;
}

function hasAnyStageMemberWithEffectiveCostAtLeast(game: GameState, minCost: number): boolean {
  return game.players.some((player) =>
    MEMBER_SLOT_ORDER.some((slot) => {
      const cardId = player.memberSlots.slots[slot];
      if (!cardId) {
        return false;
      }
      const card = getCardById(game, cardId);
      return (
        card !== null &&
        isMemberCardData(card.data) &&
        getMemberEffectiveCost(game, player.id, cardId) >= minCost
      );
    })
  );
}

function hasOtherHigherEffectiveCostStageMember(
  game: GameState,
  playerId: string,
  sourceCardId: string
): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player || !getAllMemberCardIds(player.memberSlots).includes(sourceCardId)) {
    return false;
  }

  const sourceEffectiveCost = getMemberEffectiveCost(game, playerId, sourceCardId);
  return MEMBER_SLOT_ORDER.some((slot) => {
    const cardId = player.memberSlots.slots[slot];
    if (cardId === null || cardId === sourceCardId) {
      return false;
    }
    const card = getCardById(game, cardId);
    return (
      card !== null &&
      isMemberCardData(card.data) &&
      getMemberEffectiveCost(game, playerId, cardId) > sourceEffectiveCost
    );
  });
}

function hasExactOwnTwoOpponentThreeStageMembers(game: GameState, playerId: string): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  const opponent = game.players.find((candidate) => candidate.id !== playerId);
  if (!player || !opponent) {
    return false;
  }

  return countStageMembers(game, player.id) === 2 && countStageMembers(game, opponent.id) >= 3;
}

function countStageMembers(game: GameState, playerId: string): number {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return 0;
  }

  return MEMBER_SLOT_ORDER.filter((slot) => {
    const cardId = player.memberSlots.slots[slot];
    const card = cardId ? getCardById(game, cardId) : null;
    return card !== null && isMemberCardData(card.data);
  }).length;
}

function hasOpponentWaitingStageMembers(
  game: GameState,
  playerId: string,
  minCount: number
): boolean {
  const opponent = game.players.find((candidate) => candidate.id !== playerId);
  return opponent
    ? countStageMembersByOrientation(game, opponent.id, OrientationState.WAITING) >= minCount
    : false;
}

function countStageMembersByOrientation(
  game: GameState,
  playerId: string,
  orientation: OrientationState
): number {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return 0;
  }

  return MEMBER_SLOT_ORDER.filter((slot) => {
    const cardId = player.memberSlots.slots[slot];
    const card = cardId ? getCardById(game, cardId) : null;
    return (
      cardId !== null &&
      card !== null &&
      isMemberCardData(card.data) &&
      player.memberSlots.cardStates.get(cardId)?.orientation === orientation
    );
  }).length;
}

function collectHsBp5016IzumiPurpleHeartModifier(
  game: GameState,
  playerId: string,
  sourceCardId: string
): readonly LiveModifierState[] {
  const modifier = createHeartLiveModifierForSourceMember(game, {
    playerId,
    sourceCardId,
    abilityId: HS_BP5_016_CONTINUOUS_OPPONENT_TWO_WAITING_PURPLE_HEART_ABILITY_ID,
    hearts: [{ color: HeartColor.PURPLE, count: 1 }],
  });
  return modifier ? [modifier] : [];
}

function collectPlPb1002OpponentWaitingPurpleHeartModifiers(
  game: GameState,
  playerId: string,
  sourceCardId: string
): readonly LiveModifierState[] {
  if (!isSourceMainStageMember(game, playerId, sourceCardId)) {
    return [];
  }
  const opponent = game.players.find((candidate) => candidate.id !== playerId);
  if (!opponent) {
    return [];
  }
  const opponentWaitingMemberCount = countStageMembersByOrientation(
    game,
    opponent.id,
    OrientationState.WAITING
  );
  if (opponentWaitingMemberCount === 0) {
    return [];
  }
  const modifier = createHeartLiveModifierForSourceMember(game, {
    playerId,
    sourceCardId,
    abilityId: PL_PB1_002_CONTINUOUS_OPPONENT_WAITING_GAIN_PURPLE_HEART_ABILITY_ID,
    hearts: [{ color: HeartColor.PURPLE, count: opponentWaitingMemberCount }],
  });
  return modifier ? [modifier] : [];
}

function hasOtherEdelNoteStageMember(
  game: GameState,
  playerId: string,
  sourceCardId: string
): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return false;
  }

  return MEMBER_SLOT_ORDER.some((slot) => {
    const cardId = player.memberSlots.slots[slot];
    const card = cardId ? getCardById(game, cardId) : null;
    return (
      cardId !== null &&
      cardId !== sourceCardId &&
      card !== null &&
      isMemberCardData(card.data) &&
      isEdelNoteUnit(card.data.unitName)
    );
  });
}

function hasNoOtherStageMembers(game: GameState, playerId: string, sourceCardId: string): boolean {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return false;
  }

  const stageMemberIds = MEMBER_SLOT_ORDER.flatMap((slot) => {
    const cardId = player.memberSlots.slots[slot];
    const card = cardId ? getCardById(game, cardId) : null;
    return cardId !== null && card !== null && isMemberCardData(card.data) ? [cardId] : [];
  });
  return stageMemberIds.includes(sourceCardId) && stageMemberIds.length === 1;
}

function countOtherMiracraParkStageMembers(
  game: GameState,
  playerId: string,
  sourceCardId: string
): number {
  const player = game.players.find((candidate) => candidate.id === playerId);
  if (!player) {
    return 0;
  }

  return MEMBER_SLOT_ORDER.filter((slot) => {
    const cardId = player.memberSlots.slots[slot];
    const card = cardId ? getCardById(game, cardId) : null;
    return (
      cardId !== null &&
      cardId !== sourceCardId &&
      card !== null &&
      isMemberCardData(card.data) &&
      isMiracraParkUnit(card.data.unitName)
    );
  }).length;
}

function isEdelNoteUnit(unitName: string | undefined): boolean {
  return normalizeContinuousUnitName(unitName) === 'edelnote';
}

function isMiracraParkUnit(unitName: string | undefined): boolean {
  const normalizedUnitName = normalizeContinuousUnitName(unitName);
  return normalizedUnitName === 'みらくらぱーく!' || normalizedUnitName === 'mira-crapark!';
}

function isMemberCard(card: NonNullable<ReturnType<typeof getCardById>>): boolean {
  return isMemberCardData(card.data);
}

function isHasunosoraMemberCard(card: NonNullable<ReturnType<typeof getCardById>>): boolean {
  return isMemberCardData(card.data) && cardBelongsToGroup(card.data, '蓮ノ空');
}

function normalizeContinuousUnitName(unitName: string | undefined): string {
  return (
    unitName
      ?.replace(/[『』「」'’\s\u3000・･·]/g, '')
      .replace(/！/g, '!')
      .toLowerCase() ?? ''
  );
}

export function addLiveModifier(game: GameState, modifier: LiveModifierState): GameState {
  return setLiveModifiers(game, [...game.liveResolution.liveModifiers, modifier]);
}

/** A new reveal of a recycled card starts a new object. Player-wide grants still apply. */
export function clearPreviousCheerCardGrants(
  game: GameState,
  cardIds: readonly string[]
): GameState {
  const modifiers = game.liveResolution.liveModifiers;
  const kept = modifiers.filter(
    (modifier) =>
      modifier.kind !== 'CHEER_CARD_BLADE_HEART_GRANT' ||
      !('cheerCardId' in modifier) ||
      !cardIds.includes(modifier.cheerCardId)
  );
  return kept.length === modifiers.length ? game : setLiveModifiers(game, kept);
}

/** Clear temporary effects bound to an old LIVE rules object, preserving player rewards. */
export function removeLiveCardBoundLiveModifiers(
  game: GameState,
  liveCardIds: readonly string[]
): GameState {
  const liveCardIdSet = new Set(liveCardIds);
  if (liveCardIdSet.size === 0) return game;
  const liveModifiers = game.liveResolution.liveModifiers.filter((modifier) => {
    if (modifier.kind === 'SCORE' || modifier.kind === 'REQUIREMENT') {
      return modifier.liveCardId === undefined || !liveCardIdSet.has(modifier.liveCardId);
    }
    if (modifier.kind === 'SUPPRESS_ABILITY') {
      // sourceCardId is the suppressed card here, rather than the reward's origin.
      return !liveCardIdSet.has(modifier.sourceCardId);
    }
    return true;
  });
  return liveModifiers.length === game.liveResolution.liveModifiers.length
    ? game
    : setLiveModifiers(game, liveModifiers);
}

export interface PlayerScoreLiveModifierForTargetMemberOptions {
  readonly playerId: string;
  readonly targetMemberCardId: string;
  readonly sourceCardId: string;
  readonly abilityId: string;
  readonly abilityInstanceId?: string;
  readonly countDelta: number;
}

/**
 * Adds a player-total SCORE modifier granted to one concrete stage-member instance.
 * The source and recipient deliberately remain separate: losing the source must not
 * remove an ability that was already granted to another member.
 */
export function addPlayerScoreLiveModifierForTargetMember(
  game: GameState,
  options: PlayerScoreLiveModifierForTargetMemberOptions
): { readonly gameState: GameState; readonly modifier: ScoreModifierState } | null {
  if (!Number.isInteger(options.countDelta) || options.countDelta === 0) {
    return null;
  }
  const player = getPlayerById(game, options.playerId);
  const target = getCardById(game, options.targetMemberCardId);
  if (
    !player ||
    !target ||
    target.ownerId !== player.id ||
    !isMemberCardData(target.data) ||
    !Object.values(player.memberSlots.slots).includes(options.targetMemberCardId)
  ) {
    return null;
  }

  const modifier: ScoreModifierState = {
    kind: 'SCORE',
    playerId: options.playerId,
    countDelta: options.countDelta,
    sourceCardId: options.sourceCardId,
    targetMemberCardId: options.targetMemberCardId,
    abilityId: options.abilityId,
    ...(options.abilityInstanceId ? { abilityInstanceId: options.abilityInstanceId } : {}),
  };
  return { gameState: addLiveModifier(game, modifier), modifier };
}

/** Remove every temporary modifier whose granted target has left the stage. */
export function removeTargetMemberBoundLiveModifiers(
  game: GameState,
  targetMemberCardIds: readonly string[]
): GameState {
  const targetMemberCardIdSet = new Set(targetMemberCardIds);
  if (targetMemberCardIdSet.size === 0) {
    return game;
  }
  const liveModifiers = game.liveResolution.liveModifiers.filter(
    (modifier) =>
      !('targetMemberCardId' in modifier) ||
      modifier.targetMemberCardId === undefined ||
      !targetMemberCardIdSet.has(modifier.targetMemberCardId)
  );
  return liveModifiers.length === game.liveResolution.liveModifiers.length
    ? game
    : setMemberBoundLiveModifiersAfterRemoval(game, liveModifiers);
}

/** Remove temporary modifiers bound to a concrete member instance that left the stage. */
export function removeStageMemberBoundLiveModifiers(
  game: GameState,
  memberCardIds: readonly string[]
): GameState {
  const memberCardIdSet = new Set(memberCardIds);
  if (memberCardIdSet.size === 0) {
    return game;
  }
  const liveModifiers = game.liveResolution.liveModifiers.filter((modifier) => {
    const targetMemberCardId =
      'targetMemberCardId' in modifier ? modifier.targetMemberCardId : undefined;
    const targetBound = targetMemberCardId !== undefined && memberCardIdSet.has(targetMemberCardId);
    const memberBound = 'memberCardId' in modifier && memberCardIdSet.has(modifier.memberCardId);
    const sourceMemberBound =
      (modifier.kind === 'BLADE' || modifier.kind === 'HEART') &&
      modifier.target === 'SOURCE_MEMBER' &&
      memberCardIdSet.has(modifier.sourceCardId);
    return !(targetBound || memberBound || sourceMemberBound);
  });
  return liveModifiers.length === game.liveResolution.liveModifiers.length
    ? game
    : setMemberBoundLiveModifiersAfterRemoval(game, liveModifiers);
}

/** Keep a judged score draft in sync by delta, preserving any manual adjustment. */
function setMemberBoundLiveModifiersAfterRemoval(
  game: GameState,
  liveModifiers: readonly LiveModifierState[]
): GameState {
  const state = setLiveModifiers(game, liveModifiers);
  if (!game.liveResolution.isInLive) return state;
  const retained = new Set(liveModifiers);
  const removedScoreByPlayer = new Map<string, number>();
  for (const modifier of game.liveResolution.liveModifiers) {
    if (modifier.kind !== 'SCORE' || retained.has(modifier)) continue;
    removedScoreByPlayer.set(
      modifier.playerId,
      (removedScoreByPlayer.get(modifier.playerId) ?? 0) + modifier.countDelta
    );
  }
  if (removedScoreByPlayer.size === 0) return state;
  const playerScores = new Map(game.liveResolution.playerScores);
  let changed = false;
  for (const [playerId, removedBonus] of removedScoreByPlayer) {
    const score = playerScores.get(playerId);
    if (score === undefined || !hasJudgedSuccessfulLive(game, playerId) || removedBonus === 0)
      continue;
    playerScores.set(playerId, Math.max(0, score - removedBonus));
    changed = true;
  }
  return changed ? { ...state, liveResolution: { ...state.liveResolution, playerScores } } : state;
}

function hasJudgedSuccessfulLive(game: GameState, playerId: string): boolean {
  // A successful LIVE can return to hand while its result still contributes to the draft.
  for (const [cardId, success] of game.liveResolution.liveResults) {
    if (success !== true) continue;
    const card = getCardById(game, cardId);
    if (card?.ownerId === playerId && isLiveCardData(card.data)) return true;
  }
  return false;
}

function collectContinuousPlayerScoreBonuses(game: GameState): ReadonlyMap<string, number> {
  const bonuses = new Map<string, number>();
  for (const modifier of collectContinuousLiveModifiers(game)) {
    if (modifier.kind === 'SCORE' && modifier.liveCardId === undefined) {
      bonuses.set(modifier.playerId, (bonuses.get(modifier.playerId) ?? 0) + modifier.countDelta);
    }
  }
  return bonuses;
}

/** Apply the continuous player SCORE delta from an atomic state change to open score drafts. */
export function refreshJudgedContinuousLiveScoreDrafts(
  before: GameState,
  after: GameState
): GameState {
  if (
    after.currentPhase !== GamePhase.LIVE_RESULT_PHASE ||
    (after.currentSubPhase !== SubPhase.RESULT_FIRST_SUCCESS_EFFECTS &&
      after.currentSubPhase !== SubPhase.RESULT_SECOND_SUCCESS_EFFECTS &&
      after.currentSubPhase !== SubPhase.RESULT_SCORE_CONFIRM)
  ) {
    return after;
  }

  const { playerScores, scoreConfirmedBy } = after.liveResolution;
  const judgedScores = [...playerScores].filter(
    ([playerId]) => !scoreConfirmedBy.includes(playerId) && hasJudgedSuccessfulLive(after, playerId)
  );
  if (judgedScores.length === 0) return after;

  const beforeBonuses = collectContinuousPlayerScoreBonuses(before);
  const afterBonuses = collectContinuousPlayerScoreBonuses(after);
  let updatedScores: Map<string, number> | undefined;
  for (const [playerId, score] of judgedScores) {
    const delta = (afterBonuses.get(playerId) ?? 0) - (beforeBonuses.get(playerId) ?? 0);
    if (delta === 0) continue;
    updatedScores ??= new Map(playerScores);
    updatedScores.set(playerId, Math.max(0, score + delta));
  }

  return updatedScores
    ? { ...after, liveResolution: { ...after.liveResolution, playerScores: updatedScores } }
    : after;
}

export function suppressLiveAbility(
  game: GameState,
  options: SuppressLiveAbilityOptions
): GameState {
  return addLiveModifier(game, {
    kind: 'SUPPRESS_ABILITY',
    sourceCardId: options.sourceCardId,
    suppressedAbilityId: options.suppressedAbilityId,
    abilityId: options.abilityId,
  });
}

export function isLiveAbilitySuppressed(
  game: GameState,
  sourceCardId: string,
  abilityId: string
): boolean {
  return game.liveResolution.liveModifiers.some(
    (modifier) =>
      modifier.kind === 'SUPPRESS_ABILITY' &&
      modifier.sourceCardId === sourceCardId &&
      modifier.suppressedAbilityId === abilityId
  );
}

function isOwnTopLevelStageMember(
  game: GameState,
  playerId: string,
  memberCardId: string
): boolean {
  const player = getPlayerById(game, playerId);
  const memberCard = getCardById(game, memberCardId);
  return Boolean(
    player &&
    memberCard &&
    memberCard.ownerId === playerId &&
    isMemberCardData(memberCard.data) &&
    Object.values(player.memberSlots.slots).includes(memberCardId)
  );
}

function hasValidHeartIcons(hearts: readonly HeartIcon[]): boolean {
  return (
    hearts.length > 0 &&
    hearts.every(
      (heart) =>
        Object.values(HeartColor).includes(heart.color) &&
        Number.isInteger(heart.count) &&
        heart.count > 0
    )
  );
}

export function createHeartLiveModifierForSourceMember(
  game: GameState,
  options: HeartLiveModifierForSourceMemberOptions
): HeartModifierState | null {
  if (
    !isOwnTopLevelStageMember(game, options.playerId, options.sourceCardId) ||
    !hasValidHeartIcons(options.hearts)
  ) {
    return null;
  }

  return {
    kind: 'HEART',
    target: 'SOURCE_MEMBER',
    playerId: options.playerId,
    hearts: options.hearts,
    sourceCardId: options.sourceCardId,
    abilityId: options.abilityId,
  };
}

export function addHeartLiveModifierForSourceMember(
  game: GameState,
  options: HeartLiveModifierForSourceMemberOptions
): AddHeartLiveModifierResult | null {
  const modifier = createHeartLiveModifierForSourceMember(game, options);
  return modifier
    ? {
        gameState: addLiveModifier(game, modifier),
        modifier,
        heartBonus: options.hearts,
      }
    : null;
}

export function createHeartLiveModifierForTargetMember(
  game: GameState,
  options: HeartLiveModifierForTargetMemberOptions
): HeartModifierState | null {
  if (
    !isOwnTopLevelStageMember(game, options.playerId, options.targetMemberCardId) ||
    !hasValidHeartIcons(options.hearts)
  ) {
    return null;
  }

  return {
    kind: 'HEART',
    target: 'TARGET_MEMBER',
    playerId: options.playerId,
    hearts: options.hearts,
    sourceCardId: options.sourceCardId,
    targetMemberCardId: options.targetMemberCardId,
    abilityId: options.abilityId,
  };
}

export function addHeartLiveModifierForTargetMember(
  game: GameState,
  options: HeartLiveModifierForTargetMemberOptions
): AddHeartLiveModifierResult | null {
  const modifier = createHeartLiveModifierForTargetMember(game, options);
  return modifier
    ? {
        gameState: addLiveModifier(game, modifier),
        modifier,
        heartBonus: options.hearts,
      }
    : null;
}

export function createHeartLiveModifierForPlayer(
  game: GameState,
  options: HeartLiveModifierForPlayerOptions
): HeartModifierState | null {
  if (!getPlayerById(game, options.playerId) || !hasValidHeartIcons(options.hearts)) {
    return null;
  }

  return {
    kind: 'HEART',
    target: 'PLAYER',
    playerId: options.playerId,
    hearts: options.hearts,
    sourceCardId: options.sourceCardId,
    abilityId: options.abilityId,
  };
}

export function addHeartLiveModifierForPlayer(
  game: GameState,
  options: HeartLiveModifierForPlayerOptions
): AddHeartLiveModifierResult | null {
  const modifier = createHeartLiveModifierForPlayer(game, options);
  return modifier
    ? {
        gameState: addLiveModifier(game, modifier),
        modifier,
        heartBonus: options.hearts,
      }
    : null;
}

function isValidPositiveBladeCountDelta(countDelta: number): boolean {
  return Number.isInteger(countDelta) && countDelta > 0;
}

export function createBladeLiveModifierForSourceMember(
  game: GameState,
  options: BladeLiveModifierForSourceMemberOptions
): BladeModifierState | null {
  if (
    !isOwnTopLevelStageMember(game, options.playerId, options.sourceCardId) ||
    !isValidPositiveBladeCountDelta(options.countDelta)
  ) {
    return null;
  }

  return {
    kind: 'BLADE',
    target: 'SOURCE_MEMBER',
    playerId: options.playerId,
    countDelta: options.countDelta,
    sourceCardId: options.sourceCardId,
    abilityId: options.abilityId,
  };
}

export function addBladeLiveModifierForSourceMember(
  game: GameState,
  options: BladeLiveModifierForSourceMemberOptions
): AddBladeLiveModifierResult | null {
  const modifier = createBladeLiveModifierForSourceMember(game, options);
  return modifier
    ? {
        gameState: addLiveModifier(game, modifier),
        modifier,
        bladeBonus: options.countDelta,
      }
    : null;
}

export function createBladeLiveModifierForTargetMember(
  game: GameState,
  options: BladeLiveModifierForTargetMemberOptions
): BladeModifierState | null {
  if (
    !isOwnTopLevelStageMember(game, options.playerId, options.targetMemberCardId) ||
    !isValidPositiveBladeCountDelta(options.countDelta)
  ) {
    return null;
  }

  return {
    kind: 'BLADE',
    target: 'TARGET_MEMBER',
    playerId: options.playerId,
    countDelta: options.countDelta,
    sourceCardId: options.sourceCardId,
    targetMemberCardId: options.targetMemberCardId,
    abilityId: options.abilityId,
  };
}

export function addBladeLiveModifierForTargetMember(
  game: GameState,
  options: BladeLiveModifierForTargetMemberOptions
): AddBladeLiveModifierResult | null {
  const modifier = createBladeLiveModifierForTargetMember(game, options);
  return modifier
    ? {
        gameState: addLiveModifier(game, modifier),
        modifier,
        bladeBonus: options.countDelta,
      }
    : null;
}

export function createBladeLiveModifierForPlayer(
  game: GameState,
  options: BladeLiveModifierForPlayerOptions
): BladeModifierState | null {
  if (
    !getPlayerById(game, options.playerId) ||
    !isValidPositiveBladeCountDelta(options.countDelta)
  ) {
    return null;
  }

  return {
    kind: 'BLADE',
    target: 'PLAYER',
    playerId: options.playerId,
    countDelta: options.countDelta,
    sourceCardId: options.sourceCardId,
    abilityId: options.abilityId,
  };
}

export function addBladeLiveModifierForPlayer(
  game: GameState,
  options: BladeLiveModifierForPlayerOptions
): AddBladeLiveModifierResult | null {
  const modifier = createBladeLiveModifierForPlayer(game, options);
  return modifier
    ? {
        gameState: addLiveModifier(game, modifier),
        modifier,
        bladeBonus: options.countDelta,
      }
    : null;
}

export function addMemberCostLiveModifierForMember(
  game: GameState,
  options: MemberCostLiveModifierForMemberOptions
): AddMemberCostLiveModifierForMemberResult | null {
  if (!Number.isInteger(options.countDelta) || options.countDelta === 0) {
    return null;
  }

  const memberCard = getCardById(game, options.memberCardId);
  if (
    !memberCard ||
    memberCard.ownerId !== options.playerId ||
    !isMemberCardData(memberCard.data)
  ) {
    return null;
  }

  const modifier: MemberCostModifierState = {
    kind: 'MEMBER_COST',
    playerId: options.playerId,
    memberCardId: options.memberCardId,
    countDelta: options.countDelta,
    sourceCardId: options.sourceCardId,
    abilityId: options.abilityId,
  };

  return {
    gameState: addLiveModifier(game, modifier),
    modifier,
    costDelta: options.countDelta,
  };
}

export function addMemberCostSetLiveModifierForMember(
  game: GameState,
  options: MemberCostSetLiveModifierForMemberOptions
): AddMemberCostSetLiveModifierForMemberResult | null {
  if (!Number.isInteger(options.setTo)) {
    return null;
  }

  const memberCard = getCardById(game, options.memberCardId);
  if (
    !memberCard ||
    memberCard.ownerId !== options.playerId ||
    !isMemberCardData(memberCard.data)
  ) {
    return null;
  }

  const modifier: MemberCostSetModifierState = {
    kind: 'MEMBER_COST_SET',
    playerId: options.playerId,
    memberCardId: options.memberCardId,
    setTo: options.setTo,
    sourceCardId: options.sourceCardId,
    abilityId: options.abilityId,
  };

  return {
    gameState: addLiveModifier(game, modifier),
    modifier,
    setTo: options.setTo,
  };
}

export function replaceLiveModifier(
  game: GameState,
  match: LiveModifierMatch,
  replacement: LiveModifierState | null
): GameState {
  const liveModifiers = game.liveResolution.liveModifiers.filter(
    (modifier) => !matchesLiveModifier(modifier, match)
  );
  return setLiveModifiers(
    game,
    replacement === null ? liveModifiers : [...liveModifiers, replacement]
  );
}

function setLiveModifiers(game: GameState, liveModifiers: readonly LiveModifierState[]): GameState {
  return {
    ...game,
    liveResolution: {
      ...game.liveResolution,
      ...projectLiveModifierCompatibility(liveModifiers),
      liveModifiers,
    },
  };
}

export function projectLiveModifierCompatibility(
  liveModifiers: readonly LiveModifierState[]
): LiveModifierCompatibilityProjection {
  const playerScoreBonuses = new Map<string, number>();
  const playerHeartBonuses = new Map<string, HeartIcon[]>();
  const liveRequirementReductions = new Map<string, number>();
  const liveRequirementModifiers = new Map<string, LiveRequirementModifierState[]>();

  for (const modifier of liveModifiers) {
    if (modifier.kind === 'SCORE') {
      playerScoreBonuses.set(
        modifier.playerId,
        (playerScoreBonuses.get(modifier.playerId) ?? 0) + modifier.countDelta
      );
      continue;
    }

    if (modifier.kind === 'HEART' && modifier.target === 'PLAYER') {
      playerHeartBonuses.set(modifier.playerId, [
        ...(playerHeartBonuses.get(modifier.playerId) ?? []),
        ...modifier.hearts,
      ]);
      continue;
    }

    if (modifier.kind === 'REQUIREMENT') {
      liveRequirementModifiers.set(modifier.liveCardId, [
        ...(liveRequirementModifiers.get(modifier.liveCardId) ?? []),
        ...modifier.modifiers,
      ]);

      const genericReduction = modifier.modifiers
        .filter(
          (requirementModifier) =>
            requirementModifier.color === HeartColor.RAINBOW && requirementModifier.countDelta < 0
        )
        .reduce((total, requirementModifier) => total - requirementModifier.countDelta, 0);
      if (genericReduction > 0) {
        liveRequirementReductions.set(
          modifier.liveCardId,
          (liveRequirementReductions.get(modifier.liveCardId) ?? 0) + genericReduction
        );
      }
    }
  }

  return {
    playerScoreBonuses,
    playerHeartBonuses,
    liveRequirementReductions,
    liveRequirementModifiers,
  };
}

function matchesLiveModifier(modifier: LiveModifierState, match: LiveModifierMatch): boolean {
  if (match.kind !== undefined && modifier.kind !== match.kind) {
    return false;
  }

  if (match.playerId !== undefined) {
    if (!('playerId' in modifier) || modifier.playerId !== match.playerId) {
      return false;
    }
  }

  if (match.target !== undefined) {
    if (!('target' in modifier) || modifier.target !== match.target) {
      return false;
    }
  }

  if (match.liveCardId !== undefined) {
    if (!('liveCardId' in modifier) || modifier.liveCardId !== match.liveCardId) {
      return false;
    }
  }

  if (match.sourceCardId !== undefined && modifier.sourceCardId !== match.sourceCardId) {
    return false;
  }

  if (match.targetMemberCardId !== undefined) {
    if (
      !('targetMemberCardId' in modifier) ||
      modifier.targetMemberCardId !== match.targetMemberCardId
    ) {
      return false;
    }
  }

  if (match.abilityId !== undefined && modifier.abilityId !== match.abilityId) {
    return false;
  }
  if (
    match.abilityInstanceId !== undefined &&
    (!('abilityInstanceId' in modifier) || modifier.abilityInstanceId !== match.abilityInstanceId)
  ) {
    return false;
  }

  return true;
}

export function getPlayerLiveScoreModifier(
  liveResolution: LiveResolutionState,
  playerId: string,
  liveModifiers: readonly LiveModifierState[] = liveResolution.liveModifiers
): number {
  const modifiers = getScoreModifiers(playerId, liveModifiers);
  if (modifiers.length > 0) {
    return modifiers
      .filter((modifier) => modifier.liveCardId === undefined)
      .reduce((total, modifier) => total + modifier.countDelta, 0);
  }
  return liveResolution.playerScoreBonuses.get(playerId) ?? 0;
}

export function getLiveCardScoreModifier(
  liveResolution: LiveResolutionState,
  liveCardId: string,
  liveModifiers: readonly LiveModifierState[] = liveResolution.liveModifiers
): number {
  return liveModifiers
    .filter(
      (modifier): modifier is ScoreModifierState =>
        modifier.kind === 'SCORE' && modifier.liveCardId === liveCardId
    )
    .reduce((total, modifier) => total + modifier.countDelta, 0);
}

export function getPlayerLiveHeartModifiers(
  liveResolution: LiveResolutionState,
  playerId: string,
  liveModifiers: readonly LiveModifierState[] = liveResolution.liveModifiers
): readonly HeartIcon[] {
  const modifiers = getHeartModifiers(playerId, liveModifiers);
  if (modifiers.length > 0) {
    return modifiers.flatMap((modifier) => modifier.hearts);
  }
  return liveResolution.playerHeartBonuses.get(playerId) ?? [];
}

export function getPlayerLiveBladeModifier(
  liveResolution: LiveResolutionState,
  playerId: string,
  liveModifiers: readonly LiveModifierState[] = liveResolution.liveModifiers
): number {
  return getBladeModifiers(playerId, liveModifiers)
    .filter((modifier) => modifier.target === 'PLAYER')
    .reduce((total, modifier) => total + modifier.countDelta, 0);
}

export function getEffectivePerformanceCheerCount(
  game: GameState,
  playerId: string,
  baseCheerCount: number,
  liveModifiers: readonly LiveModifierState[] = collectLiveModifiers(game)
): number {
  const cheerCountDelta = getCheerCountModifiers(playerId, liveModifiers).reduce(
    (total, modifier) => total + modifier.countDelta,
    0
  );
  return Math.max(0, baseCheerCount + cheerCountDelta);
}

export function getMemberEffectiveBladeCount(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  liveModifiers: readonly LiveModifierState[] = collectLiveModifiers(game)
): number {
  const sourceCard = getCardById(game, sourceCardId);
  if (!sourceCard || !isMemberCardData(sourceCard.data)) {
    return 0;
  }

  const modifierBladeCount = getBladeModifiers(playerId, liveModifiers)
    .filter((modifier) =>
      modifier.target === 'SOURCE_MEMBER'
        ? modifier.sourceCardId === sourceCardId
        : modifier.target === 'TARGET_MEMBER' && modifier.targetMemberCardId === sourceCardId
    )
    .reduce((total, modifier) => total + modifier.countDelta, 0);

  const originalBladeCount = getMemberOriginalBladeCount(game, playerId, sourceCardId, liveModifiers);

  return Math.max(0, originalBladeCount + modifierBladeCount);
}

export function getMemberOriginalBladeCount(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  liveModifiers: readonly LiveModifierState[] = game.liveResolution.liveModifiers
): number {
  const sourceCard = getCardById(game, sourceCardId);
  if (!sourceCard || !isMemberCardData(sourceCard.data)) {
    return 0;
  }

  const replacement = getLatestMemberOriginalBladeReplacementModifier(
    playerId,
    sourceCardId,
    liveModifiers
  );
  // A later fixed replacement on this stage object takes precedence over its
  // continuous replacement. Ordinary BLADE deltas are applied by the caller.
  if (replacement) return Math.max(0, replacement.count);
  if (
    cardCodeMatchesBase(sourceCard.data.cardCode, HS_PR_044_KOSUZU_BASE_CARD_CODE) &&
    isOwnTopLevelStageMember(game, playerId, sourceCardId) &&
    !isCardAbilitySuppressedByDarkHextech(game, sourceCardId) &&
    countOwnStageMembersWithEffectiveCostAtLeast(game, playerId, 13, liveModifiers) > 0
  ) {
    return 3;
  }
  return Math.max(0, sourceCard.data.blade);
}

export function getMemberEffectiveHeartIcons(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  liveModifiers: readonly LiveModifierState[] = collectLiveModifiers(game)
): readonly HeartIcon[] {
  const sourceCard = getCardById(game, sourceCardId);
  if (!sourceCard || !isMemberCardData(sourceCard.data)) {
    return [];
  }

  return collectMemberHeartContributions(game, playerId, sourceCardId, liveModifiers).flatMap(
    (contribution) => contribution.amounts
  );
}

export function getAzaleaGreenHeartTotal(
  game: GameState,
  playerId: string,
  liveModifiers: readonly LiveModifierState[]
): number {
  const player = getPlayerById(game, playerId);
  if (!player) return 0;

  return getAllMemberCardIds(player.memberSlots)
    .filter((cardId) => {
      const card = getCardById(game, cardId);
      return (
        card !== null &&
        card.ownerId === playerId &&
        isMemberCardData(card.data) &&
        cardBelongsToUnit(card.data, 'AZALEA')
      );
    })
    .flatMap((cardId) => getMemberEffectiveHeartIcons(game, playerId, cardId, liveModifiers))
    .filter((heart) => heart.color === HeartColor.GREEN)
    .reduce((total, heart) => total + heart.count, 0);
}

function collectAzaleaGreenHeartBladeModifiers(
  game: GameState,
  liveModifiers: readonly LiveModifierState[]
): readonly LiveModifierState[] {
  return game.players.flatMap((player) => {
    const sources = getAllMemberCardIds(player.memberSlots).filter((cardId) => {
      const card = getCardById(game, cardId);
      return (
        card !== null &&
        card.ownerId === player.id &&
        isMemberCardData(card.data) &&
        cardCodeMatchesBase(card.data.cardCode, S_PB2_021_KANAN_BASE_CARD_CODE) &&
        !isCardAbilitySuppressedByDarkHextech(game, cardId)
      );
    });
    // This dependency reads every Heart contribution after ordinary collection.
    // Its BLADE-only result cannot change the Heart threshold.
    if (sources.length === 0 || getAzaleaGreenHeartTotal(game, player.id, liveModifiers) < 10) {
      return [];
    }

    return sources.flatMap((sourceCardId) => {
      const modifier = createBladeLiveModifierForSourceMember(game, {
        playerId: player.id,
        sourceCardId,
        abilityId: S_PB2_021_CONTINUOUS_AZALEA_GREEN_TEN_GAIN_BLADE_ABILITY_ID,
        countDelta: 2,
      });
      return modifier ? [modifier] : [];
    });
  });
}

function collectRikoWaitingAqoursBladeModifiers(
  game: GameState,
  liveModifiers: readonly LiveModifierState[]
): readonly BladeModifierState[] {
  return game.players.flatMap((player) => {
    const sourceCardId = player.memberSlots.slots[SlotPosition.CENTER];
    const source = sourceCardId ? getCardById(game, sourceCardId) : null;
    if (
      !sourceCardId ||
      !source ||
      !isMemberCardData(source.data) ||
      !cardCodeMatchesBase(source.data.cardCode, S_PB2_011_RIKO_BASE_CARD_CODE) ||
      isCardAbilitySuppressedByDarkHextech(game, sourceCardId)
    ) {
      return [];
    }
    const allGuiltyKiss = player.liveZone.cardIds.every((cardId) => {
      // Only face-up cards have a public unit to check.
      if (player.liveZone.cardStates.get(cardId)?.face !== FaceState.FACE_UP) return false;
      const card = getCardById(game, cardId);
      return card !== null && cardBelongsToUnit(card.data, 'Guilty Kiss');
    });
    if (!allGuiltyKiss) {
      return [];
    }

    let countDelta = 0;
    for (const slot of [SlotPosition.LEFT, SlotPosition.RIGHT]) {
      const cardId = player.memberSlots.slots[slot];
      if (
        !cardId ||
        player.memberSlots.cardStates.get(cardId)?.orientation !== OrientationState.WAITING
      ) {
        continue;
      }
      const card = getCardById(game, cardId);
      if (card && isMemberCardData(card.data) && cardBelongsToGroup(card.data, 'Aqours')) {
        countDelta += getMemberEffectiveBladeCount(game, player.id, cardId, liveModifiers);
      }
    }
    const modifier = createBladeLiveModifierForSourceMember(game, {
      playerId: player.id,
      sourceCardId,
      abilityId: S_PB2_011_CONTINUOUS_CENTER_GUILTY_KISS_WAITING_AQOURS_BLADE_ABILITY_ID,
      countDelta,
    });
    return modifier ? [modifier] : [];
  });
}

/** Stable stage rules-object identity used only to bind fixed Heart contributions. */
export function getMemberHeartContributionLifecycleId(
  game: GameState,
  memberCardId: string
): string {
  const entry = [...game.eventLog]
    .reverse()
    .find(
      ({ event }) =>
        event.eventType === TriggerCondition.ON_ENTER_STAGE &&
        event.cardInstanceId === memberCardId &&
        event.fromZone !== ZoneType.MEMBER_SLOT
    );
  return entry ? `entry:${entry.event.eventId}` : `initial:${memberCardId}`;
}

type MemberHeartSnapshotModifier = Extract<
  LiveModifierState,
  { readonly kind: 'MEMBER_HEART_COLOR_SNAPSHOT' }
>;

function isMemberHeartRecipient(
  modifier: LiveModifierState,
  playerId: string,
  memberCardId: string
): modifier is HeartModifierState {
  return (
    modifier.kind === 'HEART' &&
    modifier.playerId === playerId &&
    ((modifier.target === 'SOURCE_MEMBER' && modifier.sourceCardId === memberCardId) ||
      (modifier.target === 'TARGET_MEMBER' && modifier.targetMemberCardId === memberCardId))
  );
}

function collectMemberHeartContributions(
  game: GameState,
  playerId: string,
  memberCardId: string,
  liveModifiers: readonly LiveModifierState[]
): readonly MemberHeartColorSnapshotContribution[] {
  const replacement = getLatestMemberOriginalHeartReplacementModifier(
    playerId,
    memberCardId,
    liveModifiers
  );
  const contributions: MemberHeartColorSnapshotContribution[] = [
    {
      contributionKey: replacement
        ? `original:${replacement.heartContributionId ?? 'uncaptured-replacement'}`
        : 'original:printed',
      amounts: getMemberOriginalHeartIcons(game, playerId, memberCardId, liveModifiers),
    },
  ];
  const continuousOrdinals = new Map<string, number>();
  for (const modifier of liveModifiers) {
    if (!isMemberHeartRecipient(modifier, playerId, memberCardId)) continue;
    // Persistent Hearts captured at resolution carry an opaque contribution identity.
    // New persistent Hearts deliberately lack that identity and cannot match an old snapshot.
    let contributionKey: string;
    if (game.liveResolution.liveModifiers.includes(modifier)) {
      contributionKey = `persistent:${'heartContributionId' in modifier ? modifier.heartContributionId : undefined}`;
    } else {
      const sourceId =
        ('sourceHextechInstanceId' in modifier ? modifier.sourceHextechInstanceId : undefined) ??
        modifier.sourceCardId ??
        memberCardId;
      const key = `continuous:${sourceId}:${modifier.abilityId}:${modifier.target}:${memberCardId}:${getMemberHeartContributionLifecycleId(game, modifier.sourceCardId ?? memberCardId)}`;
      const ordinal = continuousOrdinals.get(key) ?? 0;
      continuousOrdinals.set(key, ordinal + 1);
      contributionKey = `${key}:${ordinal}`;
    }
    contributions.push({ contributionKey, amounts: modifier.hearts });
  }
  let result: readonly MemberHeartColorSnapshotContribution[] = contributions;
  if (!isOwnTopLevelStageMember(game, playerId, memberCardId)) return result;
  const lifecycle = getMemberHeartContributionLifecycleId(game, memberCardId);
  for (const snapshot of liveModifiers) {
    if (
      snapshot.kind !== 'MEMBER_HEART_COLOR_SNAPSHOT' ||
      snapshot.playerId !== playerId ||
      snapshot.memberCardId !== memberCardId ||
      snapshot.targetLifecycleId !== lifecycle
    )
      continue;
    result = result.map((contribution) => {
      const captured = snapshot.contributions.find(
        (item) => item.contributionKey === contribution.contributionKey
      );
      return captured
        ? {
            ...contribution,
            amounts: applyCapturedHeartColorAmounts(
              contribution.amounts,
              captured.amounts,
              snapshot.toColor
            ),
          }
        : contribution;
    });
  }
  return result;
}

function applyCapturedHeartColorAmounts(
  hearts: readonly HeartIcon[],
  captured: readonly HeartIcon[],
  toColor: HeartColor
): readonly HeartIcon[] {
  const remaining = new Map<HeartColor, number>();
  for (const heart of captured)
    remaining.set(heart.color, (remaining.get(heart.color) ?? 0) + heart.count);
  return hearts.flatMap((heart) => {
    const changed = Math.min(Math.max(0, heart.count), remaining.get(heart.color) ?? 0);
    if (changed === 0) return [heart];
    remaining.set(heart.color, (remaining.get(heart.color) ?? 0) - changed);
    return [
      ...(heart.count > changed ? [{ color: heart.color, count: heart.count - changed }] : []),
      { color: toColor, count: changed },
    ];
  });
}

/** Resolve one fixed conversion; later contributions and later original replacements stay untouched. */
export function addMemberHeartColorSnapshot(
  game: GameState,
  options: {
    readonly playerId: string;
    readonly memberCardId: string;
    readonly targetLifecycleId: string;
    readonly fromColors: readonly HeartColor[];
    readonly toColor: HeartColor;
    readonly sourceCardId: string;
    readonly abilityId: string;
    readonly snapshotId: string;
  }
): { readonly gameState: GameState; readonly convertedHeartCount: number } | null {
  if (
    !isOwnTopLevelStageMember(game, options.playerId, options.memberCardId) ||
    getMemberHeartContributionLifecycleId(game, options.memberCardId) !== options.targetLifecycleId
  )
    return null;
  const originalReplacement = getLatestMemberOriginalHeartReplacementModifier(
    options.playerId,
    options.memberCardId,
    game.liveResolution.liveModifiers
  );
  const tagged = game.liveResolution.liveModifiers.map((modifier, index): LiveModifierState => {
    if (
      modifier !== originalReplacement &&
      !isMemberHeartRecipient(modifier, options.playerId, options.memberCardId)
    )
      return modifier;
    if (modifier.kind === 'HEART' && modifier.target === 'PLAYER') return modifier;
    if ('heartContributionId' in modifier && modifier.heartContributionId) return modifier;
    return {
      ...modifier,
      heartContributionId: `heart-contribution:${options.snapshotId}:${index}`,
    } as LiveModifierState;
  });
  const taggedState = setLiveModifiers(game, tagged);
  const fromColors = new Set(options.fromColors.filter((color) => color !== options.toColor));
  const contributions = collectMemberHeartContributions(
    taggedState,
    options.playerId,
    options.memberCardId,
    collectLiveModifiers(taggedState)
  )
    .map((contribution) => ({
      ...contribution,
      amounts: contribution.amounts.filter(
        (heart) => heart.count > 0 && fromColors.has(heart.color)
      ),
    }))
    .filter((contribution) => contribution.amounts.length > 0);
  const convertedHeartCount = contributions.reduce(
    (total, item) => total + item.amounts.reduce((count, heart) => count + heart.count, 0),
    0
  );
  if (convertedHeartCount === 0) return { gameState: game, convertedHeartCount: 0 };
  const snapshot: MemberHeartSnapshotModifier = {
    kind: 'MEMBER_HEART_COLOR_SNAPSHOT',
    ...options,
    contributions,
  };
  return { gameState: addLiveModifier(taggedState, snapshot), convertedHeartCount };
}

/**
 * Returns the member's current original Heart vector after applying the latest
 * original-Heart replacement. Ordinary Heart modifiers are intentionally excluded.
 */
export function getMemberOriginalHeartIcons(
  game: GameState,
  playerId: string,
  memberCardId: string,
  liveModifiers: readonly LiveModifierState[] = game.liveResolution.liveModifiers
): readonly HeartIcon[] {
  const memberCard = getCardById(game, memberCardId);
  if (!memberCard || !isMemberCardData(memberCard.data)) {
    return [];
  }

  const replacement = getLatestMemberOriginalHeartReplacementModifier(
    playerId,
    memberCardId,
    liveModifiers
  );
  if (replacement?.hearts !== undefined) {
    return replacement.hearts.map((heart) => ({ ...heart }));
  }
  if (replacement?.color !== undefined) {
    return replaceOriginalHeartColor(memberCard.data.hearts, replacement.color);
  }
  return memberCard.data.hearts.map((heart) => ({ ...heart }));
}

/** Returns the total count of the member's current original Heart icons. */
export function getMemberOriginalHeartCount(
  game: GameState,
  playerId: string,
  memberCardId: string,
  liveModifiers: readonly LiveModifierState[] = game.liveResolution.liveModifiers
): number {
  return countHeartIcons(getMemberOriginalHeartIcons(game, playerId, memberCardId, liveModifiers));
}

export function memberHasMoreEffectiveHeartsThanOriginal(
  game: GameState,
  playerId: string,
  memberCardId: string,
  liveModifiers: readonly LiveModifierState[] = collectLiveModifiers(game)
): boolean {
  const player = getPlayerById(game, playerId);
  const card = getCardById(game, memberCardId);
  if (
    !player ||
    !card ||
    card.ownerId !== playerId ||
    !isMemberCardData(card.data) ||
    findMemberSlot(player, memberCardId) === null
  ) {
    return false;
  }

  return (
    countHeartIcons(getMemberEffectiveHeartIcons(game, playerId, memberCardId, liveModifiers)) >
    getMemberOriginalHeartCount(game, playerId, memberCardId, liveModifiers)
  );
}

/** @deprecated Use memberHasMoreEffectiveHeartsThanOriginal. */
export function memberHasMoreEffectiveHeartsThanPrinted(
  game: GameState,
  playerId: string,
  memberCardId: string,
  liveModifiers: readonly LiveModifierState[] = collectLiveModifiers(game)
): boolean {
  return memberHasMoreEffectiveHeartsThanOriginal(game, playerId, memberCardId, liveModifiers);
}

/** Preserve the existing rule query; presentation attribution shares exactly the same evaluation. */
export function getCheerCardEffectiveBladeHearts(
  game: GameState,
  playerId: string,
  cardId: string,
  liveModifiers: readonly LiveModifierState[] = collectLiveModifiers(game)
): readonly BladeHeartItem[] {
  return getCheerCardBladeHeartResolution(game, playerId, cardId, liveModifiers).bladeHearts;
}

/** Attribution describes an actual grant, including grants subsequently recolored. */
export function getCheerCardBladeHeartResolution(
  game: GameState,
  playerId: string,
  cardId: string,
  liveModifiers: readonly LiveModifierState[] = collectLiveModifiers(game)
): { readonly bladeHearts: readonly BladeHeartItem[]; readonly grantedByAbilityId?: string } {
  const card = getCardById(game, cardId);
  if (!card || card.ownerId !== playerId) {
    return { bladeHearts: [] };
  }

  const printedBladeHearts = (card.data as { readonly bladeHearts?: readonly BladeHeartItem[] })
    .bladeHearts;
  // Absent and empty lists both mean no markers. Malformed lists are not cards
  // without markers and must not receive a grant.
  if (printedBladeHearts !== undefined && !Array.isArray(printedBladeHearts)) {
    return { bladeHearts: [] };
  }
  let grantedByAbilityId: string | undefined;
  let bladeHearts: readonly BladeHeartItem[] = getHextechBladeHearts(game, playerId, card.data);
  if (bladeHearts.length === 0) {
    const effectiveCost = isMemberCardData(card.data)
      ? getMemberEffectiveCost(game, playerId, cardId, liveModifiers)
      : null;
    const grant = [...liveModifiers]
      .reverse()
      .find(
        (modifier) =>
          modifier.kind === 'CHEER_CARD_BLADE_HEART_GRANT' &&
          modifier.playerId === playerId &&
          ('cheerCardId' in modifier
            ? modifier.cheerCardId === cardId
            : effectiveCost !== null && effectiveCost <= modifier.maxMemberCost)
      );
    // The card has the granted marker; additional copies do not add markers.
    if (grant?.kind === 'CHEER_CARD_BLADE_HEART_GRANT') {
      bladeHearts = [{ effect: BladeHeartEffect.HEART, heartColor: grant.heartColor }];
      grantedByAbilityId = grant.abilityId;
    }
  }

  const replacement = getLatestCheerCardHeartColorReplacementModifier(playerId, liveModifiers);
  if (!replacement) {
    return { bladeHearts, grantedByAbilityId };
  }

  const fromColorSet = new Set(replacement.fromColors);
  bladeHearts = bladeHearts.map((item) =>
    item.effect === BladeHeartEffect.HEART &&
    item.heartColor !== undefined &&
    fromColorSet.has(item.heartColor)
      ? { ...item, heartColor: replacement.toColor }
      : item
  );
  return { bladeHearts, grantedByAbilityId };
}

export function getLatestMemberOriginalHeartReplacementModifier(
  playerId: string,
  memberCardId: string,
  liveModifiers: readonly LiveModifierState[]
): MemberOriginalHeartReplacementModifierState | null {
  let latest: MemberOriginalHeartReplacementModifierState | null = null;
  for (const modifier of liveModifiers) {
    if (
      modifier.kind === 'MEMBER_ORIGINAL_HEART_REPLACEMENT' &&
      modifier.playerId === playerId &&
      modifier.memberCardId === memberCardId
    ) {
      latest = modifier;
    }
  }
  return latest;
}

function getLatestMemberOriginalBladeReplacementModifier(
  playerId: string,
  memberCardId: string,
  liveModifiers: readonly LiveModifierState[]
): MemberOriginalBladeReplacementModifierState | null {
  let latest: MemberOriginalBladeReplacementModifierState | null = null;
  for (const modifier of liveModifiers) {
    if (
      modifier.kind === 'MEMBER_ORIGINAL_BLADE_REPLACEMENT' &&
      modifier.playerId === playerId &&
      modifier.memberCardId === memberCardId
    ) {
      latest = modifier;
    }
  }
  return latest;
}

function getLatestCheerCardHeartColorReplacementModifier(
  playerId: string,
  liveModifiers: readonly LiveModifierState[]
): CheerCardHeartColorReplacementModifierState | null {
  let latest: CheerCardHeartColorReplacementModifierState | null = null;
  for (const modifier of liveModifiers) {
    if (modifier.kind === 'CHEER_CARD_HEART_COLOR_REPLACEMENT' && modifier.playerId === playerId) {
      latest = modifier;
    }
  }
  return latest;
}

function replaceOriginalHeartColor(
  printedHearts: readonly HeartIcon[],
  color: HeartColor
): readonly HeartIcon[] {
  const total = countHeartIcons(printedHearts);
  return total > 0 ? [{ color, count: total }] : [];
}

function countHeartIcons(hearts: readonly HeartIcon[]): number {
  return hearts.reduce((total, heart) => total + heart.count, 0);
}

/** Resolve the same per-song requirement for conditions and LIVE judgment. */
export function getEffectiveLiveRequirement(
  game: GameState,
  liveCardId: string,
  printed: HeartRequirement,
  liveModifiers: readonly LiveModifierState[] = collectLiveModifiers(game)
): HeartRequirement {
  return applyHeartRequirementModifiers(
    baseLiveRequirement(game, printed),
    getLiveCardRequirementModifiers(game.liveResolution, liveCardId, liveModifiers)
  );
}

export function getLiveCardRequirementModifiers(
  liveResolution: LiveResolutionState,
  liveCardId: string,
  liveModifiers: readonly LiveModifierState[] = liveResolution.liveModifiers
): readonly LiveRequirementModifierState[] {
  const modifiers = getRequirementModifiers(liveCardId, liveModifiers);
  if (modifiers.length > 0) {
    return modifiers.flatMap((modifier) => modifier.modifiers);
  }

  const legacyModifiers = liveResolution.liveRequirementModifiers.get(liveCardId) ?? [];
  if (legacyModifiers.length > 0) {
    return legacyModifiers;
  }

  const legacyReduction = liveResolution.liveRequirementReductions.get(liveCardId) ?? 0;
  return legacyReduction > 0 ? [{ color: HeartColor.RAINBOW, countDelta: -legacyReduction }] : [];
}
