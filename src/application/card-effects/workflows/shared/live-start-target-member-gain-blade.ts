import { getCardActiveEffect } from '../../../../domain/entities/game.js';
import { continueAfterLiveSong } from '../../runtime/live-song.js';
import {
  getOpponentDifferentNameMemberCountChoices,
  opponentStageMembersWithDifferentName,
} from '../../../effects/opponent-different-name-members.js';
import { getStageMemberLifecycleId } from '../../runtime/ability-source-lifecycle.js';
import {
  addAction,
  getCardById,
  getPlayerById,
  type GameState,
  type PendingAbilityState,
} from '../../../../domain/entities/game.js';
import { isLiveCardData, isMemberCardData } from '../../../../domain/entities/card.js';
import { CardType } from '../../../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../../../shared/utils/card-code.js';
import {
  and,
  cardNameAliasIs,
  groupAliasIs,
  typeIs,
  type CardSelector,
} from '../../../effects/card-selectors.js';
import { hasLiveWithoutLiveStartOrSuccessAbility } from '../../../effects/conditions.js';
import { getStageMemberCardIdsMatching } from '../../../effects/stage-targets.js';
import {
  PL_BP4_014_LIVE_START_LIVE_WITHOUT_TIMING_TARGET_OTHER_MEMBER_GAIN_TWO_BLADE_ABILITY_ID,
  PL_BP4_024_LIVE_START_TARGET_MUSE_MEMBER_GAIN_ONE_BLADE_ABILITY_ID,
  PL_BP8_024_LIVE_START_TARGET_MUSE_GAIN_BLADE_PER_DIFFERENT_OPPONENT_NAME_ABILITY_ID,
  N_BP7_025_LIVE_START_TARGET_NIJIGASAKI_MEMBER_GAIN_ONE_BLADE_ABILITY_ID,
  S_BP2_025_LIVE_START_SUCCESS_TWO_TARGET_MEMBER_GAIN_TWO_BLADE_ABILITY_ID,
  SP_BP7_025_LIVE_START_TARGET_CHISATO_GAIN_ONE_BLADE_ABILITY_ID,
} from '../../ability-ids.js';
import { addBladeLiveModifierForTargetMember } from '../../runtime/actions.js';
import { registerPendingAbilityStarterHandler } from '../../runtime/starter-registry.js';
import { registerActiveEffectStepHandler } from '../../runtime/step-registry.js';
import { queryCardSelection, queryOptionSelection } from '../../runtime/selection-query.js';
import {
  getAbilityEffectText,
  maybeStartConfirmablePendingAbilityConfirmation,
} from '../../runtime/workflow-helpers.js';

const SELECT_MEMBER_STEP_ID = 'LIVE_START_TARGET_MEMBER_GAIN_BLADE_SELECT_MEMBER';
const SELECT_MEMBER_NAME_STEP_ID = 'LIVE_START_TARGET_MEMBER_GAIN_BLADE_SELECT_MEMBER_NAME';

type ContinuePendingCardEffects = (game: GameState, orderedResolution: boolean) => GameState;

type SourceZone = 'STAGE_MEMBER' | 'LIVE_CARD';

type LiveStartTargetMemberGainBladeCondition =
  | { readonly type: 'NONE' }
  | { readonly type: 'SUCCESS_LIVE_COUNT_AT_LEAST'; readonly count: number }
  | { readonly type: 'LIVE_WITHOUT_LIVE_START_OR_SUCCESS' };

type TargetMemberIdentity =
  | { readonly type: 'ANY' }
  | { readonly type: 'GROUP_ALIAS'; readonly value: string; readonly displayName?: string }
  | { readonly type: 'CARD_NAME_ALIAS'; readonly value: string; readonly displayName?: string };

interface LiveStartTargetMemberGainBladeConfig {
  readonly abilityId: string;
  readonly sourceZone: SourceZone;
  readonly sourceBaseCardCode?: string;
  readonly bladeAmount: number | 'OPPONENT_DIFFERENT_NAME_MEMBER_COUNT';
  readonly independentOfSource?: boolean;
  readonly alwaysSelectTarget?: boolean;
  readonly targetIdentity: TargetMemberIdentity;
  readonly excludeSourceMember: boolean;
  readonly condition: LiveStartTargetMemberGainBladeCondition;
  readonly bladeCopy: string;
}

const CONFIGS: readonly LiveStartTargetMemberGainBladeConfig[] = [
  {
    abilityId: PL_BP8_024_LIVE_START_TARGET_MUSE_GAIN_BLADE_PER_DIFFERENT_OPPONENT_NAME_ABILITY_ID,
    sourceZone: 'LIVE_CARD',
    sourceBaseCardCode: 'PL!-bp8-024',
    bladeAmount: 'OPPONENT_DIFFERENT_NAME_MEMBER_COUNT',
    independentOfSource: true,
    alwaysSelectTarget: true,
    targetIdentity: { type: 'GROUP_ALIAS', value: "μ's" },
    excludeSourceMember: false,
    condition: { type: 'NONE' },
    bladeCopy: '[ブレード]',
  },
  {
    abilityId: S_BP2_025_LIVE_START_SUCCESS_TWO_TARGET_MEMBER_GAIN_TWO_BLADE_ABILITY_ID,
    sourceZone: 'LIVE_CARD',
    bladeAmount: 2,
    targetIdentity: { type: 'ANY' },
    excludeSourceMember: false,
    condition: { type: 'SUCCESS_LIVE_COUNT_AT_LEAST', count: 2 },
    bladeCopy: '[BLADE][BLADE]',
  },
  {
    abilityId:
      PL_BP4_014_LIVE_START_LIVE_WITHOUT_TIMING_TARGET_OTHER_MEMBER_GAIN_TWO_BLADE_ABILITY_ID,
    sourceZone: 'STAGE_MEMBER',
    bladeAmount: 2,
    targetIdentity: { type: 'ANY' },
    excludeSourceMember: true,
    condition: { type: 'LIVE_WITHOUT_LIVE_START_OR_SUCCESS' },
    bladeCopy: '[ブレード][ブレード]',
  },
  {
    abilityId: PL_BP4_024_LIVE_START_TARGET_MUSE_MEMBER_GAIN_ONE_BLADE_ABILITY_ID,
    sourceZone: 'LIVE_CARD',
    bladeAmount: 1,
    targetIdentity: { type: 'GROUP_ALIAS', value: "μ's" },
    excludeSourceMember: false,
    condition: { type: 'NONE' },
    bladeCopy: '[ブレード]',
  },
  {
    abilityId: N_BP7_025_LIVE_START_TARGET_NIJIGASAKI_MEMBER_GAIN_ONE_BLADE_ABILITY_ID,
    sourceZone: 'LIVE_CARD',
    sourceBaseCardCode: 'PL!N-bp7-025',
    bladeAmount: 1,
    targetIdentity: { type: 'GROUP_ALIAS', value: '虹ヶ咲', displayName: '虹咲' },
    excludeSourceMember: false,
    condition: { type: 'NONE' },
    bladeCopy: '[BLADE]',
  },
  {
    abilityId: SP_BP7_025_LIVE_START_TARGET_CHISATO_GAIN_ONE_BLADE_ABILITY_ID,
    sourceZone: 'LIVE_CARD',
    sourceBaseCardCode: 'PL!SP-bp7-025',
    bladeAmount: 1,
    targetIdentity: { type: 'CARD_NAME_ALIAS', value: '嵐千砂都', displayName: '岚千砂都' },
    excludeSourceMember: false,
    condition: { type: 'NONE' },
    bladeCopy: '[BLADE]',
  },
] as const;

export function registerLiveStartTargetMemberGainBladeWorkflowHandlers(): void {
  for (const config of CONFIGS) {
    registerPendingAbilityStarterHandler(config.abilityId, (game, ability, options, context) => {
      if (
        config.alwaysSelectTarget &&
        getCurrentTargetMemberCardIds(game, ability.controllerId, ability.sourceCardId, config)
          .length === 0
      ) {
        const confirmation = maybeStartConfirmablePendingAbilityConfirmation(
          game,
          ability,
          options,
          {
            effectText: `${getAbilityEffectText(ability.abilityId)}（当前自己舞台上没有可选择的μ’s成员，实际不增加BLADE。）`,
          }
        );
        if (confirmation) return confirmation;
      }
      return startLiveStartTargetMemberGainBlade(
        game,
        ability,
        config,
        options.orderedResolution === true,
        context.continuePendingCardEffects
      );
    });
    registerActiveEffectStepHandler(
      config.abilityId,
      SELECT_MEMBER_STEP_ID,
      (game, input, context) =>
        finishTargetMemberSelection(
          game,
          input.selectedCardId ?? null,
          config,
          context.continuePendingCardEffects
        ),
      queryCardSelection
    );
    if (config.bladeAmount === 'OPPONENT_DIFFERENT_NAME_MEMBER_COUNT') {
      registerActiveEffectStepHandler(
        config.abilityId,
        SELECT_MEMBER_NAME_STEP_ID,
        (game, input, context) =>
          finishTargetMemberNameSelection(
            game,
            input.selectedOptionId ?? null,
            config,
            context.continuePendingCardEffects
          ),
        queryOptionSelection
      );
    }
  }
}

function startLiveStartTargetMemberGainBlade(
  game: GameState,
  ability: PendingAbilityState,
  config: LiveStartTargetMemberGainBladeConfig,
  orderedResolution: boolean,
  continuePendingCardEffects: ContinuePendingCardEffects
): GameState {
  const player = getPlayerById(game, ability.controllerId);
  if (!player) {
    return game;
  }

  const stateWithoutPending = removePendingAbility(game, ability.id);
  if (
    !config.independentOfSource &&
    !isSourceValid(stateWithoutPending, player.id, ability.sourceCardId, config)
  ) {
    return continueNoOp(
      stateWithoutPending,
      ability,
      player.id,
      orderedResolution,
      continuePendingCardEffects,
      { step: 'SOURCE_INVALID' }
    );
  }
  if (!conditionMatches(stateWithoutPending, player.id, config.condition)) {
    return continueNoOp(
      stateWithoutPending,
      ability,
      player.id,
      orderedResolution,
      continuePendingCardEffects,
      { step: 'CONDITION_NOT_MET', conditionType: config.condition.type }
    );
  }

  const targetMemberCardIds = getCurrentTargetMemberCardIds(
    stateWithoutPending,
    player.id,
    ability.sourceCardId,
    config
  );
  if (targetMemberCardIds.length === 0) {
    return continueNoOp(
      stateWithoutPending,
      ability,
      player.id,
      orderedResolution,
      continuePendingCardEffects,
      { step: 'NO_STAGE_MEMBER_TARGET' }
    );
  }
  if (
    targetMemberCardIds.length === 1 &&
    !config.alwaysSelectTarget &&
    typeof config.bladeAmount === 'number'
  ) {
    return applyBladeAndContinue(
      stateWithoutPending,
      ability,
      player.id,
      targetMemberCardIds[0],
      config.bladeAmount,
      orderedResolution,
      continuePendingCardEffects,
      'AUTO_TARGET_MEMBER_GAIN_BLADE'
    );
  }

  const targetDescription = getTargetDescription(config);
  return addAction(
    {
      ...stateWithoutPending,
      activeEffect: {
        id: ability.id,
        abilityId: ability.abilityId,
        sourceCardId: ability.sourceCardId,
        controllerId: player.id,
        effectText: getAbilityEffectText(ability.abilityId),
        stepId: SELECT_MEMBER_STEP_ID,
        stepText: `请选择${targetDescription}获得${config.bladeCopy}。`,
        awaitingPlayerId: player.id,
        selectableCardIds: targetMemberCardIds,
        selectableCardVisibility: 'PUBLIC',
        selectableCardMode: 'SINGLE',
        selectionLabel: `选择获得${config.bladeCopy}的成员`,
        confirmSelectionLabel: `获得${config.bladeCopy}`,
        canSkipSelection: false,
        metadata: {
          orderedResolution,
          targetLifecycles: Object.fromEntries(
            targetMemberCardIds.map((id) => [id, getStageMemberLifecycleId(game, id)])
          ),
        },
      },
    },
    'RESOLVE_ABILITY',
    player.id,
    {
      pendingAbilityId: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      step: 'SELECT_MEMBER_BLADE_TARGET',
      selectableCardIds: targetMemberCardIds,
    }
  );
}

function finishTargetMemberSelection(
  game: GameState,
  selectedCardId: string | null,
  config: LiveStartTargetMemberGainBladeConfig,
  continuePendingCardEffects: ContinuePendingCardEffects
): GameState {
  const effect = getCardActiveEffect(game);
  if (!effect || effect.abilityId !== config.abilityId || effect.stepId !== SELECT_MEMBER_STEP_ID) {
    return game;
  }
  if (selectedCardId === null || effect.selectableCardIds?.includes(selectedCardId) !== true) {
    return game;
  }

  const player = getPlayerById(game, effect.controllerId);
  const currentTargetMemberCardIds = player
    ? getCurrentTargetMemberCardIds(game, player.id, effect.sourceCardId, config)
    : [];
  const validSelection =
    player !== null &&
    (config.independentOfSource || isSourceValid(game, player.id, effect.sourceCardId, config)) &&
    (effect.metadata?.targetLifecycles as Readonly<Record<string, string>> | undefined)?.[
      selectedCardId
    ] === getStageMemberLifecycleId(game, selectedCardId) &&
    conditionMatches(game, player.id, config.condition) &&
    currentTargetMemberCardIds.includes(selectedCardId);

  if (!player || !validSelection) {
    return finishSelectionWithoutBlade(
      game,
      effect,
      player?.id ?? effect.controllerId,
      continuePendingCardEffects,
      {
        step: 'STALE_OR_INVALID_MEMBER_SELECTION',
        selectedCardId,
        selectableCardIds: currentTargetMemberCardIds,
      }
    );
  }

  if (config.bladeAmount === 'OPPONENT_DIFFERENT_NAME_MEMBER_COUNT') {
    const nameChoices = getOpponentDifferentNameMemberCountChoices(game, player.id, selectedCardId);
    if (new Set(nameChoices.map((choice) => choice.count)).size > 1) {
      const preferredName = nameChoices.reduce((preferred, choice) =>
        choice.count > preferred.count ? choice : preferred
      );
      return addAction(
        {
          ...game,
          activeEffect: {
            ...effect,
            stepId: SELECT_MEMBER_NAME_STEP_ID,
            stepText:
              '请选择这名成员本次比较时使用的姓名。对方每有1名姓名不同的成员，该成员获得1个[ブレード]。',
            selectableCardIds: undefined,
            selectableCardVisibility: undefined,
            selectableCardMode: undefined,
            selectableOptions: nameChoices.map((choice) => ({
              id: choice.normalizedName,
              label: `视为「${choice.name}」：获得${choice.count}个[ブレード]`,
            })),
            defaultSelectedOptionId: preferredName.normalizedName,
            selectionLabel: '选择本次比较使用的姓名',
            confirmSelectionLabel: '获得[ブレード]',
            canSkipSelection: false,
            metadata: { ...effect.metadata, targetMemberCardId: selectedCardId },
          },
        },
        'RESOLVE_ABILITY',
        player.id,
        {
          pendingAbilityId: effect.id,
          abilityId: effect.abilityId,
          sourceCardId: effect.sourceCardId,
          step: 'SELECT_TARGET_MEMBER_NAME',
          targetMemberCardId: selectedCardId,
        }
      );
    }
    return applySelectedTargetBladeAndContinue(
      game,
      effect,
      player.id,
      selectedCardId,
      nameChoices[0]?.count ?? 0,
      continuePendingCardEffects,
      nameChoices[0]?.normalizedName
    );
  }
  return applySelectedTargetBladeAndContinue(
    game,
    effect,
    player.id,
    selectedCardId,
    config.bladeAmount,
    continuePendingCardEffects
  );
}

function finishTargetMemberNameSelection(
  game: GameState,
  selectedName: string | null,
  config: LiveStartTargetMemberGainBladeConfig,
  continuePendingCardEffects: ContinuePendingCardEffects
): GameState {
  const effect = getCardActiveEffect(game);
  if (
    !effect ||
    effect.abilityId !== config.abilityId ||
    effect.stepId !== SELECT_MEMBER_NAME_STEP_ID ||
    selectedName === null ||
    !effect.selectableOptions?.some((option) => option.id === selectedName)
  ) {
    return game;
  }
  const targetMemberCardId = effect.metadata?.targetMemberCardId;
  const player = getPlayerById(game, effect.controllerId);
  if (
    !player ||
    typeof targetMemberCardId !== 'string' ||
    (effect.metadata?.targetLifecycles as Readonly<Record<string, string>> | undefined)?.[
      targetMemberCardId
    ] !== getStageMemberLifecycleId(game, targetMemberCardId) ||
    !getCurrentTargetMemberCardIds(game, player.id, effect.sourceCardId, config).includes(
      targetMemberCardId
    )
  ) {
    return finishSelectionWithoutBlade(
      game,
      effect,
      effect.controllerId,
      continuePendingCardEffects,
      { step: 'STALE_OR_INVALID_MEMBER_SELECTION', targetMemberCardId }
    );
  }
  const choice = getOpponentDifferentNameMemberCountChoices(
    game,
    player.id,
    targetMemberCardId
  ).find((candidate) => candidate.normalizedName === selectedName);
  if (!choice) return game;
  return applySelectedTargetBladeAndContinue(
    game,
    effect,
    player.id,
    targetMemberCardId,
    choice.count,
    continuePendingCardEffects,
    choice.normalizedName
  );
}

function applySelectedTargetBladeAndContinue(
  game: GameState,
  effect: NonNullable<ReturnType<typeof getCardActiveEffect>>,
  playerId: string,
  targetMemberCardId: string,
  bladeAmount: number,
  continuePendingCardEffects: ContinuePendingCardEffects,
  selectedMemberName?: string
): GameState {
  if (bladeAmount === 0) {
    return finishSelectionWithoutBlade(game, effect, playerId, continuePendingCardEffects, {
      step: 'TARGET_MEMBER_GAIN_BLADE',
      targetMemberCardId,
      bladeBonus: 0,
      selectedMemberName,
    });
  }
  const bladeResult = addBladeLiveModifierForTargetMember(game, {
    playerId,
    sourceCardId: effect.sourceCardId,
    targetMemberCardId,
    abilityId: effect.abilityId,
    amount: bladeAmount,
  });
  if (!bladeResult) {
    return finishSelectionWithoutBlade(game, effect, playerId, continuePendingCardEffects, {
      step: 'TARGET_MEMBER_NO_LONGER_VALID',
      targetMemberCardId,
    });
  }

  const awarded = addAction(
    { ...bladeResult.gameState, activeEffect: null },
    'RESOLVE_ABILITY',
    playerId,
    {
      pendingAbilityId: effect.id,
      abilityId: effect.abilityId,
      sourceCardId: effect.sourceCardId,
      step: 'TARGET_MEMBER_GAIN_BLADE',
      targetMemberCardId,
      bladeBonus: bladeAmount,
      selectedMemberName,
    }
  );
  const ordered = effect.metadata?.orderedResolution === true;
  if (
    selectedMemberName &&
    game.entranceRuntime &&
    effect.abilityId ===
      PL_BP8_024_LIVE_START_TARGET_MUSE_GAIN_BLADE_PER_DIFFERENT_OPPONENT_NAME_ABILITY_ID
  ) {
    const chorus = opponentStageMembersWithDifferentName(
      game,
      playerId,
      targetMemberCardId,
      selectedMemberName
    );
    return continueAfterLiveSong(
      game,
      awarded,
      effect,
      {
        kind: 'sunny',
        blades: bladeAmount,
        subjects: [targetMemberCardId, ...chorus],
      },
      ordered,
      continuePendingCardEffects
    );
  }
  return continuePendingCardEffects(awarded, ordered);
}

function applyBladeAndContinue(
  game: GameState,
  ability: PendingAbilityState,
  playerId: string,
  targetMemberCardId: string,
  bladeAmount: number,
  orderedResolution: boolean,
  continuePendingCardEffects: ContinuePendingCardEffects,
  step: string
): GameState {
  if (bladeAmount === 0) {
    return continueNoOp(game, ability, playerId, orderedResolution, continuePendingCardEffects, {
      step,
      targetMemberCardId,
      bladeBonus: 0,
    });
  }
  const bladeResult = addBladeLiveModifierForTargetMember(game, {
    playerId,
    sourceCardId: ability.sourceCardId,
    targetMemberCardId,
    abilityId: ability.abilityId,
    amount: bladeAmount,
  });
  if (!bladeResult) {
    return continueNoOp(game, ability, playerId, orderedResolution, continuePendingCardEffects, {
      step: 'TARGET_MEMBER_NO_LONGER_VALID',
      targetMemberCardId,
    });
  }
  return continuePendingCardEffects(
    addAction(bladeResult.gameState, 'RESOLVE_ABILITY', playerId, {
      pendingAbilityId: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      step,
      targetMemberCardId,
      bladeBonus: bladeAmount,
    }),
    orderedResolution
  );
}

function getCurrentTargetMemberCardIds(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  config: LiveStartTargetMemberGainBladeConfig
): readonly string[] {
  const selectors: CardSelector[] = [typeIs(CardType.MEMBER)];
  if (config.targetIdentity.type === 'GROUP_ALIAS') {
    selectors.push(groupAliasIs(config.targetIdentity.value));
  } else if (config.targetIdentity.type === 'CARD_NAME_ALIAS') {
    selectors.push(cardNameAliasIs(config.targetIdentity.value));
  }
  return getStageMemberCardIdsMatching(game, playerId, and(...selectors)).filter((cardId) => {
    const card = getCardById(game, cardId);
    return card?.ownerId === playerId && (!config.excludeSourceMember || cardId !== sourceCardId);
  });
}

function isSourceValid(
  game: GameState,
  playerId: string,
  sourceCardId: string,
  config: LiveStartTargetMemberGainBladeConfig
): boolean {
  const player = getPlayerById(game, playerId);
  const sourceCard = getCardById(game, sourceCardId);
  if (!player || !sourceCard || sourceCard.ownerId !== playerId) {
    return false;
  }
  if (
    config.sourceBaseCardCode !== undefined &&
    !cardCodeMatchesBase(sourceCard.data.cardCode, config.sourceBaseCardCode)
  ) {
    return false;
  }
  if (config.sourceZone === 'LIVE_CARD') {
    return isLiveCardData(sourceCard.data) && player.liveZone.cardIds.includes(sourceCardId);
  }
  return (
    isMemberCardData(sourceCard.data) &&
    getStageMemberCardIdsMatching(game, playerId, typeIs(CardType.MEMBER)).includes(sourceCardId)
  );
}

function getTargetDescription(config: LiveStartTargetMemberGainBladeConfig): string {
  if (config.targetIdentity.type === 'GROUP_ALIAS') {
    return `自己舞台上的1名『${
      config.targetIdentity.displayName ?? config.targetIdentity.value
    }』成员`;
  }
  if (config.targetIdentity.type === 'CARD_NAME_ALIAS') {
    return `自己舞台上的1名「${
      config.targetIdentity.displayName ?? config.targetIdentity.value
    }」成员`;
  }
  return config.excludeSourceMember ? '自己舞台上的此成员以外的1名成员' : '自己舞台上的1名成员';
}

function conditionMatches(
  game: GameState,
  playerId: string,
  condition: LiveStartTargetMemberGainBladeCondition
): boolean {
  switch (condition.type) {
    case 'NONE':
      return true;
    case 'SUCCESS_LIVE_COUNT_AT_LEAST':
      return (getPlayerById(game, playerId)?.successZone.cardIds.length ?? 0) >= condition.count;
    case 'LIVE_WITHOUT_LIVE_START_OR_SUCCESS':
      return hasLiveWithoutLiveStartOrSuccessAbility(game, playerId);
  }
}

function continueNoOp(
  game: GameState,
  ability: PendingAbilityState,
  playerId: string,
  orderedResolution: boolean,
  continuePendingCardEffects: ContinuePendingCardEffects,
  payload: Readonly<Record<string, unknown>>
): GameState {
  return continuePendingCardEffects(
    addAction(game, 'RESOLVE_ABILITY', playerId, {
      pendingAbilityId: ability.id,
      abilityId: ability.abilityId,
      sourceCardId: ability.sourceCardId,
      ...payload,
    }),
    orderedResolution
  );
}

function finishSelectionWithoutBlade(
  game: GameState,
  effect: NonNullable<ReturnType<typeof getCardActiveEffect>>,
  playerId: string,
  continuePendingCardEffects: ContinuePendingCardEffects,
  payload: Readonly<Record<string, unknown>>
): GameState {
  return continuePendingCardEffects(
    addAction({ ...game, activeEffect: null }, 'RESOLVE_ABILITY', playerId, {
      pendingAbilityId: effect.id,
      abilityId: effect.abilityId,
      sourceCardId: effect.sourceCardId,
      ...payload,
    }),
    effect.metadata?.orderedResolution === true
  );
}

function removePendingAbility(game: GameState, pendingAbilityId: string): GameState {
  return {
    ...game,
    pendingAbilities: game.pendingAbilities.filter(
      (candidate) => candidate.id !== pendingAbilityId
    ),
  };
}
