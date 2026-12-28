import { hasRelayMemberWithCardsBelow } from '../../../effects/relay-replacements.js';
import type { GroupIdentityName } from '../../../../shared/utils/card-identity.js';
import { getCardActiveEffect } from '../../../../domain/entities/game.js';
import { getStageMemberLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import {
  addAction,
  getOpponent,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import {
  collectLiveModifiers,
  getMemberEffectiveHeartIcons,
} from '../../../../domain/rules/live-modifiers.js';
import { getMemberEffectiveCost } from '../../../../domain/rules/member-effective-cost.js';
import { addMemberActivePhaseSkip } from '../../../../domain/rules/member-active-skips.js';
import { sumSuccessfulLiveScoreForCardEffect } from '../../../../domain/rules/success-live-score.js';
import { CardType, OrientationState } from '../../../../shared/types/enums.js';
import {
  SP_BP9_022_ON_ENTER_RELAY_BELOW_WAIT_OPPONENT_ABILITY_ID,
  PL_PB2_029_ON_ENTER_ONLY_MUSE_WAIT_LOW_ORIGINAL_BLADE_ABILITY_ID,
  N_BP8_016_ON_ENTER_WAIT_OPPONENT_ORIGINAL_BLADE_TWO_OR_LESS_ABILITY_ID,
  PL_BP8_011_LIVE_START_SUCCESS_SCORE_SIX_WAIT_ORIGINAL_BLADE_THREE_ABILITY_ID,
  PL_PB2_029_LIVE_START_ONLY_MUSE_WAIT_LOW_ORIGINAL_BLADE_ABILITY_ID,
  PL_PB2_024_LIVE_START_ONLY_BIBI_WAIT_LOW_COST_OPPONENT_ABILITY_ID,
  HS_BP6_004_LIVE_START_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
  HS_BP6_004_ON_ENTER_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
  HS_BP6_013_LIVE_START_WAIT_LOW_BLADE_NON_DOLLCHESTRA_ABILITY_ID,
  HS_BP6_013_ON_ENTER_WAIT_LOW_BLADE_NON_DOLLCHESTRA_ABILITY_ID,
  HS_PB1_010_LIVE_START_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
  HS_PB1_010_ON_ENTER_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
  HS_PR_038_LIVE_SUCCESS_WAIT_OPPONENT_COST_FOUR_SKIP_NEXT_ACTIVE_ABILITY_ID,
  N_SD2_013_LIVE_START_ONLY_NIJIGASAKI_WAIT_LOW_PRINTED_BLADE_OPPONENT_ABILITY_ID,
  N_SD2_013_ON_ENTER_ONLY_NIJIGASAKI_WAIT_LOW_PRINTED_BLADE_OPPONENT_ABILITY_ID,
  N_SD2_019_LIVE_START_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
  N_SD2_021_ON_ENTER_WAIT_OPPONENT_COST_FOUR_MEMBER_ABILITY_ID,
  PB1_011_ON_ENTER_DIFFERENT_BIBI_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
  PL_PB2_033_LIVE_START_WAIT_OPPONENT_ORIGINAL_HEART_THREE_ABILITY_ID,
  PL_PB2_033_ON_ENTER_WAIT_OPPONENT_ORIGINAL_HEART_THREE_ABILITY_ID,
  PL_PB1_009_ON_ENTER_WAIT_OPPONENT_ORIGINAL_BLADE_ONE_ABILITY_ID,
  PL_BP5_013_ON_ENTER_WAIT_OPPONENT_COST_LTE_FOUR_MEMBER_ABILITY_ID,
  S_BP6_015_ON_ENTER_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
  SP_PR_021_LIVE_START_STAGE_HEART_FIVE_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
  SP_BP4_011_ENTER_OR_MOVE_WAIT_OPPONENT_LOW_BLADE_MEMBER_ABILITY_ID,
  SP_BP7_009_LIVE_START_WAIT_LOW_PRINTED_BLADE_OPPONENT_ABILITY_ID,
  SP_PB2_024_ON_ENTER_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
  SP_PB2_029_LIVE_START_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
  SP_PB2_029_ON_ENTER_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
} from '../../ability-ids.js';
import {
  enqueueMemberStateChangedTriggersFromOrientationResult,
  type EnqueueTriggeredCardEffectsForMemberStateChanged,
} from '../../runtime/member-state-changed-triggers.js';
import {
  registerPendingAbilityStarterHandler,
  type PendingAbilityStarterOptions,
} from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { queryCardSelection } from '../../runtime/selection-query.js';
import {
  completeCardEffect,
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
} from '../../runtime/workflow-helpers.js';
import {
  and,
  costGte,
  costLte,
  groupAliasIs,
  memberPrintedBladeLte,
  not,
  type CardSelector,
  typeIs,
  unitAliasIs,
} from '../../../effects/card-selectors.js';
import { selectDifferentNamedCards } from '../../../../shared/utils/card-identity.js';
import {
  createStageMemberOrientationTargetSelection,
  getStageMemberOrientationTargetMetadata,
  resolveStageMemberOrientationTargetSelection,
} from '../../../effects/stage-member-target-selection.js';
import {
  getStageMemberCardIdsMatching,
  memberOriginalBladeLte,
  memberOriginalHeartLte,
  type StageMemberStatePredicate,
} from '../../../effects/stage-targets.js';

const HS_BP6_004_SELECT_OPPONENT_MEMBER_STEP_ID = 'HS_BP6_004_SELECT_OPPONENT_MEMBER_TO_WAIT';
const PL_BP5_013_SELECT_OPPONENT_MEMBER_STEP_ID = 'PL_BP5_013_SELECT_OPPONENT_MEMBER_TO_WAIT';
const SP_PB2_SELECT_OPPONENT_COST_TWO_MEMBER_STEP_ID =
  'SP_PB2_SELECT_OPPONENT_COST_TWO_MEMBER_TO_WAIT';
const S_BP6_015_SELECT_OPPONENT_COST_TWO_MEMBER_STEP_ID =
  'S_BP6_015_SELECT_OPPONENT_COST_TWO_MEMBER_TO_WAIT';
const SP_BP4_011_SELECT_OPPONENT_LOW_BLADE_MEMBER_STEP_ID =
  'SP_BP4_011_SELECT_OPPONENT_LOW_BLADE_MEMBER_TO_WAIT';
const HS_BP6_013_SELECT_OPPONENT_LOW_BLADE_NON_DOLLCHESTRA_MEMBER_STEP_ID =
  'HS_BP6_013_SELECT_OPPONENT_LOW_BLADE_NON_DOLLCHESTRA_MEMBER_TO_WAIT';
const HS_PB1_010_SELECT_OPPONENT_COST_FOUR_MEMBER_STEP_ID =
  'HS_PB1_010_SELECT_OPPONENT_COST_FOUR_MEMBER_TO_WAIT';
const PL_PB1_009_SELECT_OPPONENT_ORIGINAL_BLADE_ONE_MEMBER_STEP_ID =
  'PL_PB1_009_SELECT_OPPONENT_ORIGINAL_BLADE_ONE_MEMBER_TO_WAIT';
const SP_BP7_009_SELECT_OPPONENT_PRINTED_BLADE_TWO_MEMBER_STEP_ID =
  'SP_BP7_009_SELECT_OPPONENT_PRINTED_BLADE_TWO_MEMBER_TO_WAIT';
const N_SD2_013_SELECT_OPPONENT_PRINTED_BLADE_TWO_MEMBER_STEP_ID =
  'N_SD2_013_SELECT_OPPONENT_PRINTED_BLADE_TWO_MEMBER_TO_WAIT';
const N_SD2_021_SELECT_OPPONENT_COST_FOUR_MEMBER_STEP_ID =
  'N_SD2_021_SELECT_OPPONENT_COST_FOUR_MEMBER_TO_WAIT';
const HS_PR_038_SELECT_OPPONENT_COST_FOUR_MEMBER_STEP_ID =
  'HS_PR_038_SELECT_OPPONENT_COST_FOUR_MEMBER_TO_WAIT';
const PL_PB2_033_SELECT_OPPONENT_ORIGINAL_HEART_THREE_MEMBER_STEP_ID =
  'PL_PB2_033_SELECT_OPPONENT_ORIGINAL_HEART_THREE_MEMBER_TO_WAIT';

type ContinuePendingCardEffects = (game: GameState, orderedResolution: boolean) => GameState;
type EnqueueTriggeredCardEffects = EnqueueTriggeredCardEffectsForMemberStateChanged;

export interface OpponentWaitTargetWorkflowConfig {
  readonly abilityId: string;
  readonly effectTextAbilityId: string;
  readonly stepId: string;
  readonly stepText: string;
  readonly selectionLabel: string;
  readonly selector: CardSelector;
  readonly statePredicate?: StageMemberStatePredicate;
  readonly startActionStep: string;
  readonly relayWithCardsBelowGroup?: GroupIdentityName;
  readonly minOwnStageHeartTotal?: number;
  readonly minSuccessfulLiveScore?: number;
  readonly minOwnStageDifferentBiBiMemberNameCount?: number;
  readonly minOwnStagePrintedCost?: number;
  readonly allOwnStageMembersGroupAlias?: string;
  readonly allOwnStageMembersUnitAlias?: string;
  readonly confirmNoTargetWithRealtimeText?: boolean;
  readonly skipNextActivePhase?: boolean;
  readonly consumeStaleSelectionAsNoOp?: boolean;
  readonly trackTargetLifecycle?: true | 'allow-missing-snapshot';
}

const lowCostOpponentMemberSelector = and(typeIs(CardType.MEMBER), costLte(9));
const costLteFourOpponentMemberSelector = and(typeIs(CardType.MEMBER), costLte(4));
const costLteTwoOpponentMemberSelector = and(typeIs(CardType.MEMBER), costLte(2));
const lowBladeNonDollchestraOpponentMemberSelector = and(
  typeIs(CardType.MEMBER),
  memberPrintedBladeLte(3),
  not(unitAliasIs('DOLLCHESTRA'))
);

const OPPONENT_WAIT_TARGET_WORKFLOWS: readonly OpponentWaitTargetWorkflowConfig[] = [
  {
    abilityId: SP_BP9_022_ON_ENTER_RELAY_BELOW_WAIT_OPPONENT_ABILITY_ID,
    effectTextAbilityId: SP_BP9_022_ON_ENTER_RELAY_BELOW_WAIT_OPPONENT_ABILITY_ID,
    stepId: 'SP_BP9_022_WAIT_OPPONENT',
    stepText: '请选择对方舞台上1名费用小于等于5的成员变为待机状态。',
    selectionLabel: '选择要变为待机状态的成员',
    selector: typeIs(CardType.MEMBER),
    statePredicate: (game, playerId, cardId) => getMemberEffectiveCost(game, playerId, cardId) <= 5,
    startActionStep: 'SELECT_OPPONENT_MEMBER',
    relayWithCardsBelowGroup: 'Liella!',
    trackTargetLifecycle: true,
    consumeStaleSelectionAsNoOp: true,
    confirmNoTargetWithRealtimeText: true,
  },
  {
    abilityId: N_BP8_016_ON_ENTER_WAIT_OPPONENT_ORIGINAL_BLADE_TWO_OR_LESS_ABILITY_ID,
    effectTextAbilityId: N_BP8_016_ON_ENTER_WAIT_OPPONENT_ORIGINAL_BLADE_TWO_OR_LESS_ABILITY_ID,
    stepId: 'N_BP8_016_SELECT_OPPONENT_ORIGINAL_BLADE_TWO_MEMBER',
    stepText: '请选择对方舞台上1名原本持有的[ブレード]数量小于等于2的成员变为待机状态。',
    selectionLabel: '选择要变为待机状态的成员',
    selector: typeIs(CardType.MEMBER),
    statePredicate: memberOriginalBladeLte(2),
    startActionStep: 'START_SELECT_OPPONENT_ORIGINAL_BLADE_TWO_MEMBER',
    trackTargetLifecycle: true,
    consumeStaleSelectionAsNoOp: true,
    confirmNoTargetWithRealtimeText: true,
  },
  {
    abilityId: PL_BP8_011_LIVE_START_SUCCESS_SCORE_SIX_WAIT_ORIGINAL_BLADE_THREE_ABILITY_ID,
    effectTextAbilityId:
      PL_BP8_011_LIVE_START_SUCCESS_SCORE_SIX_WAIT_ORIGINAL_BLADE_THREE_ABILITY_ID,
    stepId: 'PL_BP8_011_SELECT_OPPONENT_ORIGINAL_BLADE_THREE_MEMBER',
    stepText: '请选择对方舞台上1名原本持有的[ブレード]数量小于等于3的成员变为待机状态。',
    selectionLabel: '选择要变为待机状态的成员',
    selector: typeIs(CardType.MEMBER),
    statePredicate: memberOriginalBladeLte(3),
    minSuccessfulLiveScore: 6,
    startActionStep: 'START_SELECT_OPPONENT_ORIGINAL_BLADE_THREE_MEMBER',
    trackTargetLifecycle: true,
    consumeStaleSelectionAsNoOp: true,
    confirmNoTargetWithRealtimeText: true,
  },
  ...[
    PL_PB2_029_ON_ENTER_ONLY_MUSE_WAIT_LOW_ORIGINAL_BLADE_ABILITY_ID,
    PL_PB2_029_LIVE_START_ONLY_MUSE_WAIT_LOW_ORIGINAL_BLADE_ABILITY_ID,
  ].map((abilityId): OpponentWaitTargetWorkflowConfig => ({
    abilityId,
    effectTextAbilityId: abilityId,
    stepId: 'PL_PB2_029_SELECT_LOW_ORIGINAL_BLADE_OPPONENT',
    stepText: '请选择对方舞台上1名原本持有的[ブレード]数量小于等于2的成员变为待机状态。',
    selectionLabel: '选择要变为待机状态的成员',
    selector: typeIs(CardType.MEMBER),
    statePredicate: memberOriginalBladeLte(2),
    allOwnStageMembersGroupAlias: "μ's",
    startActionStep: 'START_SELECT_OPPONENT_LOW_ORIGINAL_BLADE_MEMBER',
    trackTargetLifecycle: true,
    consumeStaleSelectionAsNoOp: true,
    confirmNoTargetWithRealtimeText: true,
  })),
  {
    abilityId: PL_PB2_024_LIVE_START_ONLY_BIBI_WAIT_LOW_COST_OPPONENT_ABILITY_ID,
    effectTextAbilityId: PL_PB2_024_LIVE_START_ONLY_BIBI_WAIT_LOW_COST_OPPONENT_ABILITY_ID,
    stepId: 'PL_PB2_024_SELECT_OPPONENT_COST_TWO_MEMBER',
    stepText: '请选择对方舞台上1名费用小于等于2的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于2的成员',
    selector: typeIs(CardType.MEMBER),
    statePredicate: (game, playerId, cardId) => getMemberEffectiveCost(game, playerId, cardId) <= 2,
    startActionStep: 'START_SELECT_OPPONENT_COST_TWO_MEMBER',
    allOwnStageMembersUnitAlias: 'BiBi',
    trackTargetLifecycle: true,
    confirmNoTargetWithRealtimeText: true,
    consumeStaleSelectionAsNoOp: true,
  },
  ...[
    PL_PB2_033_ON_ENTER_WAIT_OPPONENT_ORIGINAL_HEART_THREE_ABILITY_ID,
    PL_PB2_033_LIVE_START_WAIT_OPPONENT_ORIGINAL_HEART_THREE_ABILITY_ID,
  ].map(
    (abilityId) =>
      ({
        abilityId,
        effectTextAbilityId: abilityId,
        stepId: PL_PB2_033_SELECT_OPPONENT_ORIGINAL_HEART_THREE_MEMBER_STEP_ID,
        stepText: '请选择对方舞台上1名原本持有的HEART数量小于等于3的成员变为待机状态。',
        selectionLabel: '选择要变为待机状态的成员',
        selector: typeIs(CardType.MEMBER),
        statePredicate: memberOriginalHeartLte(3),
        startActionStep: 'START_SELECT_OPPONENT_ORIGINAL_HEART_THREE_MEMBER',
        consumeStaleSelectionAsNoOp: true,
      }) satisfies OpponentWaitTargetWorkflowConfig
  ),
  {
    abilityId: PL_PB1_009_ON_ENTER_WAIT_OPPONENT_ORIGINAL_BLADE_ONE_ABILITY_ID,
    effectTextAbilityId: PL_PB1_009_ON_ENTER_WAIT_OPPONENT_ORIGINAL_BLADE_ONE_ABILITY_ID,
    stepId: PL_PB1_009_SELECT_OPPONENT_ORIGINAL_BLADE_ONE_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名原本持有的[BLADE]数量小于等于1的成员变为待机状态。',
    selectionLabel: '选择对方舞台上原本[BLADE]小于等于1的成员',
    selector: typeIs(CardType.MEMBER),
    statePredicate: memberOriginalBladeLte(1),
    startActionStep: 'START_SELECT_OPPONENT_ORIGINAL_BLADE_ONE_MEMBER',
    trackTargetLifecycle: 'allow-missing-snapshot',
    consumeStaleSelectionAsNoOp: true,
  },
  {
    abilityId: HS_PB1_010_ON_ENTER_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
    effectTextAbilityId: HS_PB1_010_ON_ENTER_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
    stepId: HS_PB1_010_SELECT_OPPONENT_COST_FOUR_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于4的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于4的成员',
    selector: costLteFourOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_FOUR_MEMBER',
    minOwnStagePrintedCost: 10,
  },
  {
    abilityId: HS_PB1_010_LIVE_START_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
    effectTextAbilityId: HS_PB1_010_LIVE_START_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
    stepId: HS_PB1_010_SELECT_OPPONENT_COST_FOUR_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于4的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于4的成员',
    selector: costLteFourOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_FOUR_MEMBER',
    minOwnStagePrintedCost: 10,
    confirmNoTargetWithRealtimeText: true,
  },
  {
    abilityId: S_BP6_015_ON_ENTER_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    effectTextAbilityId: S_BP6_015_ON_ENTER_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    stepId: S_BP6_015_SELECT_OPPONENT_COST_TWO_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于2的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于2的成员',
    selector: costLteTwoOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_TWO_MEMBER',
  },
  {
    abilityId: N_SD2_021_ON_ENTER_WAIT_OPPONENT_COST_FOUR_MEMBER_ABILITY_ID,
    effectTextAbilityId: N_SD2_021_ON_ENTER_WAIT_OPPONENT_COST_FOUR_MEMBER_ABILITY_ID,
    stepId: N_SD2_021_SELECT_OPPONENT_COST_FOUR_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于4的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于4的成员',
    selector: costLteFourOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_FOUR_MEMBER',
  },
  {
    abilityId: HS_PR_038_LIVE_SUCCESS_WAIT_OPPONENT_COST_FOUR_SKIP_NEXT_ACTIVE_ABILITY_ID,
    effectTextAbilityId: HS_PR_038_LIVE_SUCCESS_WAIT_OPPONENT_COST_FOUR_SKIP_NEXT_ACTIVE_ABILITY_ID,
    stepId: HS_PR_038_SELECT_OPPONENT_COST_FOUR_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于4的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于4的成员',
    selector: costLteFourOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_FOUR_MEMBER_SKIP_NEXT_ACTIVE',
    confirmNoTargetWithRealtimeText: true,
    skipNextActivePhase: true,
    consumeStaleSelectionAsNoOp: true,
  },
  {
    abilityId: N_SD2_019_LIVE_START_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    effectTextAbilityId: N_SD2_019_LIVE_START_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    stepId: SP_PB2_SELECT_OPPONENT_COST_TWO_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于2的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于2的成员',
    selector: costLteTwoOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_TWO_MEMBER',
  },
  {
    abilityId: SP_PB2_024_ON_ENTER_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    effectTextAbilityId: SP_PB2_024_ON_ENTER_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    stepId: SP_PB2_SELECT_OPPONENT_COST_TWO_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于2的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于2的成员',
    selector: costLteTwoOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_TWO_MEMBER',
  },
  {
    abilityId: SP_PB2_029_ON_ENTER_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    effectTextAbilityId: SP_PB2_029_ON_ENTER_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    stepId: SP_PB2_SELECT_OPPONENT_COST_TWO_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于2的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于2的成员',
    selector: costLteTwoOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_TWO_MEMBER',
  },
  {
    abilityId: SP_PB2_029_LIVE_START_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    effectTextAbilityId: SP_PB2_029_ON_ENTER_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    stepId: SP_PB2_SELECT_OPPONENT_COST_TWO_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于2的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于2的成员',
    selector: costLteTwoOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_TWO_MEMBER',
  },
  {
    abilityId: SP_PR_021_LIVE_START_STAGE_HEART_FIVE_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    effectTextAbilityId:
      SP_PR_021_LIVE_START_STAGE_HEART_FIVE_WAIT_OPPONENT_COST_TWO_MEMBER_ABILITY_ID,
    stepId: SP_PB2_SELECT_OPPONENT_COST_TWO_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于2的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于2的成员',
    selector: costLteTwoOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_TWO_MEMBER',
    minOwnStageHeartTotal: 5,
  },
  {
    abilityId: PL_BP5_013_ON_ENTER_WAIT_OPPONENT_COST_LTE_FOUR_MEMBER_ABILITY_ID,
    effectTextAbilityId: PL_BP5_013_ON_ENTER_WAIT_OPPONENT_COST_LTE_FOUR_MEMBER_ABILITY_ID,
    stepId: PL_BP5_013_SELECT_OPPONENT_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于4的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于4的成员',
    selector: costLteFourOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_LTE_FOUR_MEMBER',
  },
  {
    abilityId: PB1_011_ON_ENTER_DIFFERENT_BIBI_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
    effectTextAbilityId: PB1_011_ON_ENTER_DIFFERENT_BIBI_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
    stepId: PL_BP5_013_SELECT_OPPONENT_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于4的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于4的成员',
    selector: costLteFourOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_COST_LTE_FOUR_MEMBER',
    minOwnStageDifferentBiBiMemberNameCount: 2,
  },
  {
    abilityId: HS_BP6_004_ON_ENTER_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
    effectTextAbilityId: HS_BP6_004_ON_ENTER_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
    stepId: HS_BP6_004_SELECT_OPPONENT_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于9的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于9的成员',
    selector: lowCostOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_MEMBER',
  },
  {
    abilityId: HS_BP6_004_LIVE_START_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
    effectTextAbilityId: HS_BP6_004_ON_ENTER_WAIT_OPPONENT_LOW_COST_MEMBER_ABILITY_ID,
    stepId: HS_BP6_004_SELECT_OPPONENT_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名费用小于等于9的成员变为待机状态。',
    selectionLabel: '选择对方舞台上费用小于等于9的成员',
    selector: lowCostOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_MEMBER',
  },
  {
    abilityId: SP_BP4_011_ENTER_OR_MOVE_WAIT_OPPONENT_LOW_BLADE_MEMBER_ABILITY_ID,
    effectTextAbilityId: SP_BP4_011_ENTER_OR_MOVE_WAIT_OPPONENT_LOW_BLADE_MEMBER_ABILITY_ID,
    stepId: SP_BP4_011_SELECT_OPPONENT_LOW_BLADE_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名原本持有的 BLADE 数量小于等于3个的成员变为待机状态。',
    selectionLabel: '选择对方舞台上原本 BLADE 小于等于3的成员',
    selector: memberPrintedBladeLte(3),
    startActionStep: 'START_SELECT_OPPONENT_LOW_BLADE_MEMBER',
  },
  {
    abilityId: HS_BP6_013_ON_ENTER_WAIT_LOW_BLADE_NON_DOLLCHESTRA_ABILITY_ID,
    effectTextAbilityId: HS_BP6_013_ON_ENTER_WAIT_LOW_BLADE_NON_DOLLCHESTRA_ABILITY_ID,
    stepId: HS_BP6_013_SELECT_OPPONENT_LOW_BLADE_NON_DOLLCHESTRA_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名原本[BLADE]小于等于3，且不是『DOLLCHESTRA』的成员变为待机状态。',
    selectionLabel: '选择对方舞台上低原本[BLADE]且非DOLLCHESTRA的成员',
    selector: lowBladeNonDollchestraOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_LOW_BLADE_NON_DOLLCHESTRA_MEMBER',
  },
  {
    abilityId: HS_BP6_013_LIVE_START_WAIT_LOW_BLADE_NON_DOLLCHESTRA_ABILITY_ID,
    effectTextAbilityId: HS_BP6_013_ON_ENTER_WAIT_LOW_BLADE_NON_DOLLCHESTRA_ABILITY_ID,
    stepId: HS_BP6_013_SELECT_OPPONENT_LOW_BLADE_NON_DOLLCHESTRA_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名原本[BLADE]小于等于3，且不是『DOLLCHESTRA』的成员变为待机状态。',
    selectionLabel: '选择对方舞台上低原本[BLADE]且非DOLLCHESTRA的成员',
    selector: lowBladeNonDollchestraOpponentMemberSelector,
    startActionStep: 'START_SELECT_OPPONENT_LOW_BLADE_NON_DOLLCHESTRA_MEMBER',
    confirmNoTargetWithRealtimeText: true,
  },
  {
    abilityId: SP_BP7_009_LIVE_START_WAIT_LOW_PRINTED_BLADE_OPPONENT_ABILITY_ID,
    effectTextAbilityId: SP_BP7_009_LIVE_START_WAIT_LOW_PRINTED_BLADE_OPPONENT_ABILITY_ID,
    stepId: SP_BP7_009_SELECT_OPPONENT_PRINTED_BLADE_TWO_MEMBER_STEP_ID,
    stepText: '请选择对方舞台上1名原本持有的[BLADE]数量小于等于2的成员变为待机状态。',
    selectionLabel: '选择对方舞台上原本[BLADE]小于等于2的成员',
    selector: typeIs(CardType.MEMBER),
    statePredicate: memberOriginalBladeLte(2),
    startActionStep: 'START_SELECT_OPPONENT_PRINTED_BLADE_TWO_MEMBER',
    trackTargetLifecycle: 'allow-missing-snapshot',
    consumeStaleSelectionAsNoOp: true,
  },
  ...[
    N_SD2_013_ON_ENTER_ONLY_NIJIGASAKI_WAIT_LOW_PRINTED_BLADE_OPPONENT_ABILITY_ID,
    N_SD2_013_LIVE_START_ONLY_NIJIGASAKI_WAIT_LOW_PRINTED_BLADE_OPPONENT_ABILITY_ID,
  ].map(
    (abilityId) =>
      ({
        abilityId,
        effectTextAbilityId: abilityId,
        stepId: N_SD2_013_SELECT_OPPONENT_PRINTED_BLADE_TWO_MEMBER_STEP_ID,
        stepText: '请选择对方舞台上1名原本持有的[BLADE]数量小于等于2的成员变为待机状态。',
        selectionLabel: '选择对方舞台上原本[BLADE]小于等于2的成员',
        selector: typeIs(CardType.MEMBER),
        statePredicate: memberOriginalBladeLte(2),
        startActionStep: 'START_SELECT_OPPONENT_PRINTED_BLADE_TWO_MEMBER',
        allOwnStageMembersGroupAlias: '虹ヶ咲',
        trackTargetLifecycle: 'allow-missing-snapshot',
        consumeStaleSelectionAsNoOp: true,
      }) satisfies OpponentWaitTargetWorkflowConfig
  ),
];

export function registerOpponentWaitTargetWorkflowHandlers(deps: {
  readonly enqueueTriggeredCardEffects: EnqueueTriggeredCardEffects;
}): void {
  for (const config of OPPONENT_WAIT_TARGET_WORKFLOWS) {
    registerPendingAbilityStarterHandler(config.abilityId, (game, ability, options, context) =>
      startOpponentWaitTargetWorkflow(
        game,
        ability,
        config,
        options,
        context.continuePendingCardEffects
      )
    );
    registerActiveEffectStepHandler(
      config.abilityId,
      config.stepId,
      (game, input, context) =>
        finishOpponentWaitTargetWorkflow(
          game,
          input.selectedCardId ?? null,
          config,
          context.continuePendingCardEffects,
          deps.enqueueTriggeredCardEffects
        ),
      config.minSuccessfulLiveScore !== undefined || config.relayWithCardsBelowGroup
        ? queryCardSelection
        : undefined
    );
  }
}

function startOpponentWaitTargetWorkflow(
  game: GameState,
  ability: PendingAbilityState,
  config: OpponentWaitTargetWorkflowConfig,
  options: PendingAbilityStarterOptions,
  continuePendingCardEffects: ContinuePendingCardEffects
): GameState {
  const player = getPlayerById(game, ability.controllerId);
  const opponent = player ? getOpponent(game, player.id) : null;
  if (!player || !opponent) {
    return game;
  }
  const orderedResolution = options.orderedResolution === true;

  if (
    config.relayWithCardsBelowGroup &&
    (ability.onEnterInvocation ||
      !hasRelayMemberWithCardsBelow(
        ability.metadata?.relayReplacements,
        config.relayWithCardsBelowGroup
      ))
  ) {
    return (
      maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
        effectText:
          getAbilityEffectText(ability.abilityId) + '（本次登场未满足换手条件，不处理。）',
      }) ??
      continuePendingCardEffects(
        completeCardEffect(game, ability, 'SKIP_CONDITION_NOT_MET'),
        orderedResolution
      )
    );
  }

  const successfulLiveScore =
    config.minSuccessfulLiveScore === undefined
      ? 0
      : sumSuccessfulLiveScoreForCardEffect(game, player.id, ability.sourceCardId, [player.id]);
  if (
    config.minSuccessfulLiveScore !== undefined &&
    successfulLiveScore < config.minSuccessfulLiveScore
  ) {
    const confirmation = maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
      effectText: getOpponentWaitNoOpConfirmationText(
        config,
        0,
        getOpponentWaitTargetCount(game, opponent.id, config.selector, config.statePredicate),
        false,
        successfulLiveScore
      ),
      stepText: '条件未满足，确认后不处理。',
    });
    if (confirmation) return confirmation;
    return continuePendingCardEffects(
      addAction(
        {
          ...game,
          pendingAbilities: game.pendingAbilities.filter((item) => item.id !== ability.id),
        },
        'RESOLVE_ABILITY',
        player.id,
        {
          pendingAbilityId: ability.id,
          abilityId: ability.abilityId,
          sourceCardId: ability.sourceCardId,
          step: 'SKIP_CONDITION_NOT_MET',
          successfulLiveScore,
          requiredSuccessfulLiveScore: config.minSuccessfulLiveScore,
        }
      ),
      orderedResolution
    );
  }

  const ownStageMemberCardIds = getStageMemberCardIdsMatching(
    game,
    player.id,
    typeIs(CardType.MEMBER)
  );
  const allOwnStageMembersMatchUnit =
    config.allOwnStageMembersUnitAlias === undefined ||
    (ownStageMemberCardIds.length > 0 &&
      ownStageMemberCardIds.every((cardId) => {
        const card = game.cardRegistry.get(cardId);
        return card !== undefined && unitAliasIs(config.allOwnStageMembersUnitAlias!)(card);
      }));
  if (!allOwnStageMembersMatchUnit) {
    const confirmation = maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
      effectText: getOpponentWaitNoOpConfirmationText(
        config,
        0,
        getOpponentWaitTargetCount(game, opponent.id, config.selector, config.statePredicate),
        false
      ),
      stepText: '确认后不处理。',
    });
    if (confirmation) return confirmation;
    return continuePendingCardEffects(
      addAction(
        {
          ...game,
          pendingAbilities: game.pendingAbilities.filter(
            (candidate) => candidate.id !== ability.id
          ),
        },
        'RESOLVE_ABILITY',
        player.id,
        {
          pendingAbilityId: ability.id,
          abilityId: ability.abilityId,
          sourceCardId: ability.sourceCardId,
          step: 'SKIP_CONDITION_NOT_MET',
          requiredOwnStageUnitAlias: config.allOwnStageMembersUnitAlias,
        }
      ),
      orderedResolution
    );
  }
  const allOwnStageMembersMatchGroup =
    config.allOwnStageMembersGroupAlias === undefined
      ? true
      : ownStageMemberCardIds.length > 0 &&
        ownStageMemberCardIds.every((cardId) => {
          const card = game.cardRegistry.get(cardId);
          return card !== undefined && groupAliasIs(config.allOwnStageMembersGroupAlias!)(card);
        });
  if (!allOwnStageMembersMatchGroup) {
    const confirmation =
      config.confirmNoTargetWithRealtimeText === true
        ? maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
            effectText: getOpponentWaitNoOpConfirmationText(
              config,
              0,
              getOpponentWaitTargetCount(game, opponent.id, config.selector, config.statePredicate),
              false
            ),
            stepText: '条件未满足，确认后不处理。',
          })
        : null;
    if (confirmation) return confirmation;
    const state = {
      ...game,
      pendingAbilities: game.pendingAbilities.filter((candidate) => candidate.id !== ability.id),
    };
    return continuePendingCardEffects(
      addAction(state, 'RESOLVE_ABILITY', player.id, {
        pendingAbilityId: ability.id,
        abilityId: ability.abilityId,
        sourceCardId: ability.sourceCardId,
        step: 'SKIP_CONDITION_NOT_MET',
        sourceSlot: ability.sourceSlot,
        ownStageMemberCardIds,
        requiredOwnStageGroupAlias: config.allOwnStageMembersGroupAlias,
        allOwnStageMembersMatchGroup,
      }),
      orderedResolution
    );
  }

  const ownStageHighPrintedCostMemberCount =
    config.minOwnStagePrintedCost === undefined
      ? 0
      : getStageMemberCardIdsMatching(
          game,
          player.id,
          and(typeIs(CardType.MEMBER), costGte(config.minOwnStagePrintedCost))
        ).length;
  if (config.minOwnStagePrintedCost !== undefined && ownStageHighPrintedCostMemberCount === 0) {
    const selectableTargetCount = getOpponentWaitTargetCount(
      game,
      opponent.id,
      config.selector,
      config.statePredicate
    );
    const confirmation =
      config.confirmNoTargetWithRealtimeText === true
        ? maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
            effectText: getOpponentWaitNoOpConfirmationText(
              config,
              ownStageHighPrintedCostMemberCount,
              selectableTargetCount,
              false
            ),
            stepText: '确认后不处理。',
          })
        : null;
    if (confirmation) {
      return confirmation;
    }
    const state = {
      ...game,
      pendingAbilities: game.pendingAbilities.filter((candidate) => candidate.id !== ability.id),
    };
    return continuePendingCardEffects(
      addAction(state, 'RESOLVE_ABILITY', player.id, {
        pendingAbilityId: ability.id,
        abilityId: ability.abilityId,
        sourceCardId: ability.sourceCardId,
        step: 'SKIP_CONDITION_NOT_MET',
        sourceSlot: ability.sourceSlot,
        ownStageHighPrintedCostMemberCount,
        requiredOwnStagePrintedCost: config.minOwnStagePrintedCost,
        selectableTargetCount,
      }),
      orderedResolution
    );
  }

  const ownStageHeartTotal = getOwnStageEffectiveHeartTotal(game, player.id);
  if (
    config.minOwnStageHeartTotal !== undefined &&
    ownStageHeartTotal < config.minOwnStageHeartTotal
  ) {
    const state = {
      ...game,
      pendingAbilities: game.pendingAbilities.filter((candidate) => candidate.id !== ability.id),
    };
    return continuePendingCardEffects(
      addAction(state, 'RESOLVE_ABILITY', player.id, {
        pendingAbilityId: ability.id,
        abilityId: ability.abilityId,
        sourceCardId: ability.sourceCardId,
        step: 'SKIP_CONDITION_NOT_MET',
        sourceSlot: ability.sourceSlot,
        ownStageHeartTotal,
        requiredOwnStageHeartTotal: config.minOwnStageHeartTotal,
      }),
      orderedResolution
    );
  }

  const ownStageDifferentBiBiMemberNameCount = getOwnStageDifferentBiBiMemberNameCount(
    game,
    player.id
  );
  if (
    config.minOwnStageDifferentBiBiMemberNameCount !== undefined &&
    ownStageDifferentBiBiMemberNameCount < config.minOwnStageDifferentBiBiMemberNameCount
  ) {
    const state = {
      ...game,
      pendingAbilities: game.pendingAbilities.filter((candidate) => candidate.id !== ability.id),
    };
    return continuePendingCardEffects(
      addAction(state, 'RESOLVE_ABILITY', player.id, {
        pendingAbilityId: ability.id,
        abilityId: ability.abilityId,
        sourceCardId: ability.sourceCardId,
        step: 'SKIP_CONDITION_NOT_MET',
        sourceSlot: ability.sourceSlot,
        ownStageDifferentBiBiMemberNameCount,
        requiredOwnStageDifferentBiBiMemberNameCount:
          config.minOwnStageDifferentBiBiMemberNameCount,
      }),
      orderedResolution
    );
  }

  const targetSelection = createOpponentWaitTargetSelection(
    game,
    ability,
    opponent.id,
    config,
    orderedResolution
  );

  if (targetSelection.activeEffect === null) {
    if (config.confirmNoTargetWithRealtimeText === true) {
      const confirmation = maybeStartConfirmablePendingAbilityConfirmation(game, ability, options, {
        effectText: getOpponentWaitNoOpConfirmationText(
          config,
          ownStageHighPrintedCostMemberCount,
          targetSelection.selectableCardIds.length,
          true,
          successfulLiveScore
        ),
        stepText: `当前合法目标${targetSelection.selectableCardIds.length}名，确认后不处理。`,
      });
      if (confirmation) {
        return confirmation;
      }
    }

    const state = {
      ...game,
      pendingAbilities: game.pendingAbilities.filter((candidate) => candidate.id !== ability.id),
    };
    return continuePendingCardEffects(
      addAction(state, 'RESOLVE_ABILITY', player.id, {
        pendingAbilityId: ability.id,
        abilityId: ability.abilityId,
        sourceCardId: ability.sourceCardId,
        step: 'SKIP_NO_TARGET',
        sourceSlot: ability.sourceSlot,
        targetPlayerId: opponent.id,
      }),
      orderedResolution
    );
  }

  return addAction(
    {
      ...game,
      pendingAbilities: game.pendingAbilities.filter((candidate) => candidate.id !== ability.id),
      activeEffect: targetSelection.activeEffect,
    },
    'RESOLVE_ABILITY',
    player.id,
    {
      pendingAbilityId: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      step: config.startActionStep,
      sourceSlot: ability.sourceSlot,
      targetPlayerId: opponent.id,
      selectableCardIds: targetSelection.selectableCardIds,
    }
  );
}

export function createOpponentWaitTargetSelection(
  game: GameState,
  ability: Pick<
    PendingAbilityState,
    'id' | 'abilityId' | 'sourceCardId' | 'controllerId' | 'sourceSlot'
  >,
  targetPlayerId: string,
  config: OpponentWaitTargetWorkflowConfig,
  orderedResolution: boolean
) {
  const targetSelection = createStageMemberOrientationTargetSelection(game, {
    ability,
    effectText: getAbilityEffectText(config.effectTextAbilityId),
    stepId: config.stepId,
    stepText: config.stepText,
    awaitingPlayerId: ability.controllerId,
    targetPlayerId,
    selector: config.selector,
    statePredicate: config.statePredicate,
    targetOrientation: OrientationState.WAITING,
    selectionLabel: config.selectionLabel,
    confirmSelectionLabel: '变为待机状态',
    orderedResolution,
    metadata: {
      sourceSlot: ability.sourceSlot,
    },
  });
  if (!config.trackTargetLifecycle || !targetSelection.activeEffect) return targetSelection;
  return {
    ...targetSelection,
    activeEffect: {
      ...targetSelection.activeEffect,
      metadata: {
        ...targetSelection.activeEffect.metadata,
        targetLifecycles: Object.fromEntries(
          targetSelection.selectableCardIds.map((cardId) => [
            cardId,
            getStageMemberLifecycleId(game, cardId),
          ])
        ),
      },
    },
  };
}

export function finishOpponentWaitTargetWorkflow(
  game: GameState,
  selectedCardId: string | null,
  config: OpponentWaitTargetWorkflowConfig,
  continuePendingCardEffects: ContinuePendingCardEffects,
  enqueueTriggeredCardEffects: EnqueueTriggeredCardEffects
): GameState {
  const effect = getCardActiveEffect(game);
  if (!effect) {
    return game;
  }
  if (!selectedCardId || effect.selectableCardIds?.includes(selectedCardId) !== true) {
    return game;
  }

  const player = getPlayerById(game, effect.controllerId);
  const targetMetadata = getStageMemberOrientationTargetMetadata(effect);
  if (!player || !targetMetadata) {
    return game;
  }

  const currentTarget = getPlayerById(game, targetMetadata.targetPlayerId);
  const currentTargetState = currentTarget?.memberSlots.cardStates.get(selectedCardId);
  const currentMatchingTargetIds = getStageMemberCardIdsMatching(
    game,
    targetMetadata.targetPlayerId,
    config.selector,
    config.statePredicate
  );
  const ownStageIds = getStageMemberCardIdsMatching(game, player.id, typeIs(CardType.MEMBER));
  const targetLifecycles = effect.metadata?.targetLifecycles as
    | Readonly<Record<string, string>>
    | undefined;
  const targetLifecycleMatches =
    !config.trackTargetLifecycle ||
    (config.trackTargetLifecycle === 'allow-missing-snapshot' && targetLifecycles === undefined) ||
    targetLifecycles?.[selectedCardId] === getStageMemberLifecycleId(game, selectedCardId);
  const unitConditionStillMet =
    config.allOwnStageMembersUnitAlias === undefined ||
    (ownStageIds.length > 0 &&
      ownStageIds.every((cardId) => {
        const card = game.cardRegistry.get(cardId);
        return card !== undefined && unitAliasIs(config.allOwnStageMembersUnitAlias!)(card);
      }));
  const currentSelectionIsLegal =
    (config.minSuccessfulLiveScore === undefined ||
      sumSuccessfulLiveScoreForCardEffect(game, player.id, effect.sourceCardId, [player.id]) >=
        config.minSuccessfulLiveScore) &&
    unitConditionStillMet &&
    (config.allOwnStageMembersGroupAlias === undefined ||
      (ownStageIds.length > 0 &&
        ownStageIds.every((cardId) => {
          const card = game.cardRegistry.get(cardId);
          return card !== undefined && groupAliasIs(config.allOwnStageMembersGroupAlias!)(card);
        }))) &&
    targetLifecycleMatches &&
    currentTargetState !== undefined &&
    currentTargetState.orientation !== targetMetadata.targetOrientation &&
    currentMatchingTargetIds.includes(selectedCardId);
  const orientationChange = currentSelectionIsLegal
    ? resolveStageMemberOrientationTargetSelection(game, effect, selectedCardId)
    : null;
  if (orientationChange?.waitReplaced) {
    return continuePendingCardEffects(
      { ...orientationChange.gameState, activeEffect: null },
      effect.metadata?.orderedResolution === true
    );
  }
  if (!orientationChange || !orientationChange.changed) {
    if (config.consumeStaleSelectionAsNoOp === true) {
      return continuePendingCardEffects(
        addAction(
          {
            ...game,
            activeEffect: null,
          },
          'RESOLVE_ABILITY',
          player.id,
          {
            pendingAbilityId: effect.id,
            abilityId: effect.abilityId,
            sourceCardId: effect.sourceCardId,
            step: 'STALE_TARGET_NO_OP',
            sourceSlot: effect.metadata?.sourceSlot,
            targetPlayerId: targetMetadata.targetPlayerId,
            targetCardId: selectedCardId,
            currentSelectionIsLegal,
            orientationChangeBlockedByWaitingProtection:
              orientationChange?.blockedByWaitingProtection ?? false,
            skipNextActivePhase: config.skipNextActivePhase === true,
            skipMarkerApplied: false,
          }
        ),
        effect.metadata?.orderedResolution === true
      );
    }
    return game;
  }

  const stateWithActivePhaseSkip =
    config.skipNextActivePhase === true
      ? addMemberActivePhaseSkip(orientationChange.gameState, {
          playerId: targetMetadata.targetPlayerId,
          memberCardId: selectedCardId,
          sourceCardId: effect.sourceCardId,
          abilityId: effect.abilityId,
        })
      : orientationChange.gameState;

  const stateWithMemberStateTriggers = enqueueMemberStateChangedTriggersFromOrientationResult(
    game,
    {
      ...orientationChange,
      gameState: stateWithActivePhaseSkip,
    },
    enqueueTriggeredCardEffects,
    {
      prepareGameStateBeforeEnqueue: (state, result) =>
        addAction(
          {
            ...state,
            activeEffect: null,
          },
          'RESOLVE_ABILITY',
          player.id,
          {
            pendingAbilityId: effect.id,
            abilityId: effect.abilityId,
            sourceCardId: effect.sourceCardId,
            step: 'WAIT_OPPONENT_MEMBER',
            sourceSlot: effect.metadata?.sourceSlot,
            targetPlayerId: targetMetadata.targetPlayerId,
            targetCardId: selectedCardId,
            previousOrientation: result.previousOrientation,
            nextOrientation: result.nextOrientation,
            skipNextActivePhase: config.skipNextActivePhase === true,
            skipNextActivePlayerId:
              config.skipNextActivePhase === true ? targetMetadata.targetPlayerId : undefined,
            skipNextActiveMemberCardId:
              config.skipNextActivePhase === true ? selectedCardId : undefined,
          }
        ),
    }
  );
  return continuePendingCardEffects(
    stateWithMemberStateTriggers.gameState,
    effect.metadata?.orderedResolution === true
  );
}

function getOwnStageEffectiveHeartTotal(game: GameState, playerId: string): number {
  const liveModifiers = collectLiveModifiers(game);
  return getStageMemberCardIdsMatching(game, playerId, typeIs(CardType.MEMBER))
    .flatMap((cardId) => getMemberEffectiveHeartIcons(game, playerId, cardId, liveModifiers))
    .reduce((total, heart) => total + heart.count, 0);
}

function getOwnStageDifferentBiBiMemberNameCount(game: GameState, playerId: string): number {
  return selectDifferentNamedCards(
    getStageMemberCardIdsMatching(
      game,
      playerId,
      and(typeIs(CardType.MEMBER), unitAliasIs('BiBi'))
    ),
    (cardId) => game.cardRegistry.get(cardId)?.data,
    { nameComparison: 'MEMBER_IDENTITY', minCount: 1 }
  ).length;
}

function getOpponentWaitTargetCount(
  game: GameState,
  opponentId: string,
  selector: CardSelector,
  statePredicate?: StageMemberStatePredicate
): number {
  const opponent = getPlayerById(game, opponentId);
  return getStageMemberCardIdsMatching(game, opponentId, selector, statePredicate).filter(
    (cardId) =>
      opponent?.memberSlots.cardStates.get(cardId)?.orientation !== OrientationState.WAITING
  ).length;
}

function getOpponentWaitNoOpConfirmationText(
  config: OpponentWaitTargetWorkflowConfig,
  ownStageHighPrintedCostMemberCount: number,
  selectableTargetCount: number,
  conditionMet: boolean,
  successfulLiveScore?: number
): string {
  if (config.minSuccessfulLiveScore !== undefined) {
    return (
      getAbilityEffectText(config.effectTextAbilityId) +
      `（当前自己的成功LIVE卡区卡效参照分数合计为${successfulLiveScore ?? 0}，大于等于${config.minSuccessfulLiveScore}的条件${conditionMet ? '已满足' : '未满足'}，对方可选择目标${selectableTargetCount}名；不会将成员变为待机状态。）`
    );
  }
  if (config.allOwnStageMembersGroupAlias !== undefined) {
    return (
      getAbilityEffectText(config.effectTextAbilityId) +
      `（当前己方舞台仅有『${config.allOwnStageMembersGroupAlias}』成员的条件${conditionMet ? '已满足' : '未满足'}，对方可选择目标${selectableTargetCount}名；不会将成员变为待机状态。）`
    );
  }
  if (config.allOwnStageMembersUnitAlias !== undefined) {
    return (
      getAbilityEffectText(config.effectTextAbilityId) +
      `（当前己方舞台仅有『${config.allOwnStageMembersUnitAlias}』成员的条件${conditionMet ? '已满足' : '未满足'}，对方可选择目标${selectableTargetCount}名；不会将成员变为待机状态。）`
    );
  }
  if (config.minOwnStagePrintedCost !== undefined) {
    return (
      getAbilityEffectText(config.effectTextAbilityId) +
      '（当前己方舞台费用大于等于' +
      config.minOwnStagePrintedCost +
      '的成员' +
      ownStageHighPrintedCostMemberCount +
      '名，对方可选择目标' +
      selectableTargetCount +
      '名；' +
      (conditionMet
        ? '没有可选择的目标，不会将成员变为待机状态。'
        : '条件未满足，不会将成员变为待机状态。') +
      '）'
    );
  }

  return (
    getAbilityEffectText(config.effectTextAbilityId) +
    '（当前合法目标' +
    selectableTargetCount +
    '名；未满足目标条件，不会将成员变为待机状态。）'
  );
}
