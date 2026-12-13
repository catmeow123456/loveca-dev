/**
 * 费用计算器
 * 基于 detail_rules.md 第 9.6.2.3 章 - 成员卡费用支付
 */

import type { LiveCardData, MemberCardData } from '../entities/card.js';
import { OrientationState, SlotPosition } from '../../shared/types/enums.js';
import { cardCodeMatchesBase } from '../../shared/utils/card-code.js';
import { cardBelongsToGroup, cardBelongsToUnit } from '../../shared/utils/card-identity.js';
import { hasStrictNoAbilityCardText } from '../../shared/utils/card-text.js';
import { canUseDoubleRelay } from '../../shared/rules/double-relay.js';

// ============================================
// 费用相关类型
// ============================================

/**
 * 费用支付方案
 */
export interface CostPaymentPlan {
  /** 印刷基础费用 */
  readonly totalCost: number;
  /** 费用修正后的登场费用 */
  readonly modifiedCost: number;
  /** 登场费用修正明细 */
  readonly costModifiers: readonly PlayCostModifierApplication[];
  /** 登场费用修正合计 */
  readonly costModifierAmount: number;
  /** 需要支付的能量（将变为等待状态的能量卡 ID） */
  readonly energyToTap: readonly string[];
  /** 换手的成员（将移动到休息室的成员卡 ID） */
  readonly memberToRelay: string | null;
  /** 本次换手的完整成员列表；单换手长度为 1，双换手长度为 2。 */
  readonly relayReplacements: readonly RelayReplacementPlan[];
  /** 换手减免的费用 */
  readonly relayDiscount: number;
  /** 实际需要支付的能量数量 */
  readonly actualEnergyCost: number;
  /** 是否发生换手 */
  readonly isRelay: boolean;
}

export interface RelayReplacementPlan {
  readonly cardId: string;
  readonly slot: SlotPosition;
  readonly effectiveCost: number;
}

/** NONE pays the current modified cost without a relay discount. Omission selects the optimal plan. */
export type RelayMode = 'NONE' | 'SINGLE' | 'DOUBLE';

export interface PlayMemberCostOptions {
  readonly relayMode?: RelayMode;
  readonly relayReplacementSlots?: readonly SlotPosition[];
  /** Server-validated one-play base for a narrow special-member-play mode. */
  readonly specialPlayBaseCost?: number;
}

/**
 * 费用支付检查结果
 */
export interface CostCheckResult {
  /** 是否可以支付 */
  readonly canPay: boolean;
  /** 可用的支付方案（可能有多种） */
  readonly availablePlans: readonly CostPaymentPlan[];
  /** 无法支付的原因（如果不能支付） */
  readonly reason?: string;
}

/**
 * 舞台成员信息（用于换手计算）
 */
export interface StageMemberInfo {
  readonly abilitiesSuppressed?: boolean;
  /** 成员卡 ID */
  readonly cardId: string;
  /** 成员卡数据 */
  readonly data: MemberCardData;
  /** 场上有效费用；未提供时按印刷费用处理 */
  readonly effectiveCost?: number;
  /** 所在槽位 */
  readonly position: SlotPosition;
  /** 成员当前活跃/待机状态 */
  readonly orientation: OrientationState;
  /** 此成员本回合是否在成员区之间移动过。 */
  readonly positionMovedThisTurn?: boolean;
}

/**
 * 成功 LIVE 卡区中的 LIVE 信息（用于手牌登场费用修正）
 */
export interface SuccessLiveCardInfo {
  /** LIVE 卡 ID */
  readonly cardId: string;
  /** LIVE 卡数据 */
  readonly data: LiveCardData;
}

/**
 * 登场费用修正
 */
export interface PlayCostModifierApplication {
  /** 修正来源 ID */
  readonly id: string;
  /** 展示/调试用说明 */
  readonly label: string;
  /** 费用减少量；负数表示费用增加。 */
  readonly amount: number;
  /** 修正来源卡牌 ID */
  readonly sourceCardId?: string;
}

/**
 * 可用资源信息
 */
export interface AvailableResources {
  /** 可用（活跃状态）的能量卡 ID 列表 */
  readonly activeEnergyIds: readonly string[];
  /** 舞台上的成员信息（用于换手） */
  readonly stageMembers: readonly StageMemberInfo[];
  /** 正在从手牌登场的卡牌 ID */
  readonly sourceCardId?: string;
  /** 当前手牌中的卡牌 ID 列表 */
  readonly handCardIds?: readonly string[];
  /** 已结算的本回合下次手牌成员打出费用减免，不改变其在手牌中的费用。 */
  readonly nextHandMemberPlayReductions?: readonly PlayCostModifierApplication[];
  /** 自己成功 LIVE 卡区中的 LIVE 卡 */
  readonly successLiveCards?: readonly SuccessLiveCardInfo[];
  /** 自己能量卡组中的当前卡片数。 */
  readonly energyDeckCardCount?: number;
  /** 自己舞台的 AZALEA 成员当前持有的绿心合计。 */
  readonly azaleaGreenHeartTotal?: number;
}

export const S_PB2_013_DIA_BASE_CARD_CODE = 'PL!S-pb2-013';

// ============================================
// 费用计算器类
// ============================================

/** Public conditional status: this waiting member supplies +1 reduction when relaying into μ’s. */
export function hasKotoriWaitingMuseRelayBonus(
  memberData: MemberCardData,
  orientation: OrientationState | undefined,
  stageMembers: readonly Pick<StageMemberInfo, 'data' | 'abilitiesSuppressed'>[]
): boolean {
  return (
    orientation === OrientationState.WAITING &&
    isMuseMember(memberData) &&
    stageMembers.some(
      (member) =>
        !member.abilitiesSuppressed && cardCodeMatchesBase(member.data.cardCode, 'PL!-bp8-003')
    )
  );
}

/**
 * 费用计算器
 * 处理成员卡播放时的费用计算和换手逻辑
 */
export class CostCalculator {
  /**
   * 计算播放成员卡的基础费用
   * 参考规则 9.6.2.3.1
   *
   * @param memberData 成员卡数据
   * @returns 基础费用
   */
  calculateBaseCost(memberData: MemberCardData): number {
    return memberData.cost;
  }

  /**
   * 计算换手可以减免的费用
   * 参考规则 9.6.2.3.2
   *
   * @param relayMemberData 被换手的成员卡数据
   * @param effectiveCost 被换手成员当前有效费用；未提供时使用印刷费用
   * @param context 当前舞台和换手双方，供常时能力替换减免值
   * @returns 减免的费用；默认等于被换手成员的有效费用
   */
  calculateRelayDiscount(
    relayMemberData: MemberCardData,
    effectiveCost?: number,
    context?: {
      readonly incomingMemberData: MemberCardData;
      readonly relayMemberOrientation: OrientationState;
      readonly stageMembers: readonly StageMemberInfo[];
    }
  ): number {
    // Rules 1.3.2.2/1.3.2.4 permit negative values in subtraction (9.6.2.3.2).
    const memberCost = effectiveCost ?? relayMemberData.cost;
    // PL!-bp8-003 replaces the reduction value, without changing either member's cost.
    // Multiple copies grant the same replacement; they do not add successive bonuses.
    const usesMuseWaitingReplacement =
      context &&
      isMuseMember(context.incomingMemberData) &&
      hasKotoriWaitingMuseRelayBonus(
        relayMemberData,
        context.relayMemberOrientation,
        context.stageMembers
      );
    return usesMuseWaitingReplacement ? memberCost + 1 : memberCost;
  }

  /** 计算会改变手牌中成员卡自身当前费用的常时修正。 */
  private calculateCurrentHandCostModifiers(
    memberData: MemberCardData,
    resources: AvailableResources
  ): PlayCostModifierApplication[] {
    const modifiers: PlayCostModifierApplication[] = [];

    if (
      cardCodeMatchesBase(memberData.cardCode, S_PB2_013_DIA_BASE_CARD_CODE) &&
      isSourceCardInHand(resources) &&
      (resources.azaleaGreenHeartTotal ?? 0) >= 5
    ) {
      modifiers.push({
        id: 'PL!S-pb2-013:continuous-hand-cost-minus-three-if-azalea-green-five',
        label: '自己的舞台上『AZALEA』成员合计持有至少5个[緑ハート]，费用减少3',
        amount: Math.min(memberData.cost, 3),
        sourceCardId: resources.sourceCardId,
      });
    }

    if (cardCodeMatchesBase(memberData.cardCode, 'PL!N-bp8-005') && isSourceCardInHand(resources)) {
      const count = resources.energyDeckCardCount ?? 0;
      if (count > 0) {
        modifiers.push({
          id: 'PL!N-bp8-005:continuous-hand-cost-increase-by-energy-deck',
          label: '自己的能量卡组每有1张卡，此卡费用增加1',
          amount: -count,
          sourceCardId: resources.sourceCardId,
        });
      }
    }

    if (cardCodeMatchesBase(memberData.cardCode, 'LL-bp2-001')) {
      const sourceCardId = resources.sourceCardId;
      const handCardIds = resources.handCardIds ?? [];
      const otherHandCount = sourceCardId
        ? handCardIds.filter((cardId) => cardId !== sourceCardId).length
        : Math.max(0, handCardIds.length - 1);
      const amount = Math.min(memberData.cost, otherHandCount);

      if (amount > 0) {
        modifiers.push({
          id: 'LL-bp2-001-R+:hand-self-cost-minus-other-hand',
          label: '此卡以外的手牌每有1张，费用减少1',
          amount,
          sourceCardId,
        });
      }
    }

    if (cardCodeMatchesBase(memberData.cardCode, 'PL!HS-bp6-006')) {
      const miraCraStageMemberCount = resources.stageMembers.filter((stageMember) =>
        isMiraCraMember(stageMember.data)
      ).length;
      const amount = Math.min(memberData.cost, miraCraStageMemberCount * 2);

      if (amount > 0) {
        modifiers.push({
          id: 'PL!HS-bp6-006:hand-self-cost-minus-two-per-miracra-stage-member',
          label: '自己的舞台每有1名みらくらぱーく！成员，费用减少2',
          amount,
          sourceCardId: resources.sourceCardId,
        });
      }
    }

    if (cardCodeMatchesBase(memberData.cardCode, 'PL!N-pb1-008')) {
      const hasWaitingNijigasakiMember = resources.stageMembers.some(
        (stageMember) =>
          stageMember.orientation === OrientationState.WAITING &&
          isNijigasakiMember(stageMember.data)
      );

      if (hasWaitingNijigasakiMember) {
        modifiers.push({
          id: 'PL!N-pb1-008-P+:hand-self-cost-minus-if-waiting-nijigasaki-member',
          label: '自己的舞台存在待机状态的虹咲成员，费用减少2',
          amount: Math.min(memberData.cost, 2),
          sourceCardId: resources.sourceCardId,
        });
      }
    }

    if (cardCodeMatchesBase(memberData.cardCode, 'PL!SP-bp5-017')) {
      const hasMovedLiellaStageMember = resources.stageMembers.some(
        (stageMember) =>
          stageMember.positionMovedThisTurn === true &&
          cardBelongsToGroup(stageMember.data, 'Liella!')
      );

      if (hasMovedLiellaStageMember) {
        modifiers.push({
          id: 'PL!SP-bp5-017:hand-self-cost-minus-if-moved-liella-stage-member',
          label: '自己的舞台存在本回合进行过区域移动的Liella!成员，费用减少2',
          amount: Math.min(memberData.cost, 2),
          sourceCardId: resources.sourceCardId,
        });
      }
    }

    if (cardCodeMatchesBase(memberData.cardCode, 'PL!-pb1-014') && isSourceCardInHand(resources)) {
      const lilywhiteSource = resources.successLiveCards?.find((successLiveCard) =>
        cardBelongsToUnit(successLiveCard.data, 'lilywhite')
      );
      if (lilywhiteSource) {
        modifiers.push({
          id: 'PL!-pb1-014:hand-self-cost-minus-if-success-lilywhite',
          label: '自己的成功LIVE卡区存在lilywhite卡，此卡费用减少2',
          amount: Math.min(memberData.cost, 2),
          sourceCardId: lilywhiteSource.cardId,
        });
      }
    }

    if (cardCodeMatchesBase(memberData.cardCode, 'PL!N-sd2-003') && isSourceCardInHand(resources)) {
      const nijigasakiLiveSource = resources.successLiveCards?.find((successLiveCard) =>
        cardBelongsToGroup(successLiveCard.data, '虹ヶ咲')
      );
      if (nijigasakiLiveSource) {
        modifiers.push({
          id: 'PL!N-sd2-003:hand-self-cost-minus-two-if-success-nijigasaki-live',
          label: '自己的成功LIVE卡区存在虹咲卡时，此卡费用减少2',
          amount: Math.min(memberData.cost, 2),
          sourceCardId: nijigasakiLiveSource.cardId,
        });
      }
    }

    return modifiers;
  }

  /** 计算实际从手牌登场时的支付费用修正。 */
  calculatePlayCostModifiers(
    memberData: MemberCardData,
    resources: AvailableResources,
    playBaseCost: number = this.calculateBaseCost(memberData)
  ): PlayCostModifierApplication[] {
    const modifiers = this.calculateCurrentHandCostModifiers(memberData, resources);
    modifiers.push(...this.collectSuccessLiveSourcePlayCostModifiers(memberData, resources));
    modifiers.push(
      ...this.collectStageSourcePlayCostModifiers(memberData, resources, playBaseCost)
    );
    if (isSourceCardInHand(resources)) {
      modifiers.push(...(resources.nextHandMemberPlayReductions ?? []));
    }
    return modifiers;
  }

  private collectSuccessLiveSourcePlayCostModifiers(
    memberData: MemberCardData,
    resources: AvailableResources
  ): PlayCostModifierApplication[] {
    if (memberData.cost < 17 || !isMuseMember(memberData) || !isSourceCardInHand(resources)) {
      return [];
    }

    const sourceLiveCard = resources.successLiveCards?.find((successLiveCard) =>
      cardCodeMatchesBase(successLiveCard.data.cardCode, 'PL!-bp6-019')
    );
    if (!sourceLiveCard) {
      return [];
    }

    return [
      {
        id: 'PL!-bp6-019-L:success-zone-high-cost-muse-play-cost-minus-two',
        label: "成功LIVE卡区的 Music S.T.A.R.T!! 使原本费用17以上的 μ's 成员登场费用减少2",
        amount: Math.min(memberData.cost, 2),
        sourceCardId: sourceLiveCard.cardId,
      },
    ];
  }

  private collectStageSourcePlayCostModifiers(
    memberData: MemberCardData,
    resources: AvailableResources,
    playBaseCost: number
  ): PlayCostModifierApplication[] {
    const modifiers: PlayCostModifierApplication[] = [];

    for (const stageMember of resources.stageMembers) {
      if (stageMember.abilitiesSuppressed) continue;
      if (
        isBp5ChisatoCostReducer(stageMember.data) &&
        isCost10LiellaMember(memberData, playBaseCost)
      ) {
        modifiers.push({
          id: `${stageMember.data.cardCode}:stage-source-cost-minus-cost10-liella`,
          label: '舞台上的岚 千砂都使10费Liella!成员登场费用减少2',
          amount: Math.min(playBaseCost, 2),
          sourceCardId: stageMember.cardId,
        });
      }

      if (
        isSBp5001ChikaCostReducer(stageMember.data) &&
        isStrictNoAbilityMember(memberData) &&
        isSourceCardInHand(resources)
      ) {
        modifiers.push({
          id: `${stageMember.data.cardCode}:stage-source-cost-minus-no-ability-member`,
          label: '舞台上的高海千歌使不持有能力的成员卡从手牌登场费用减少1',
          amount: Math.min(memberData.cost, 1),
          sourceCardId: stageMember.cardId,
        });
      }
    }

    return modifiers;
  }

  /** 计算手牌中成员卡本身的当前费用，不包含“从手牌登场时支付费用减少”。 */
  calculateCurrentHandCardCost(
    memberData: MemberCardData,
    resources: AvailableResources
  ): {
    readonly baseCost: number;
    readonly currentCost: number;
    readonly modifiers: readonly PlayCostModifierApplication[];
    readonly modifierAmount: number;
  } {
    const baseCost = this.calculateBaseCost(memberData);
    const modifiers = this.calculateCurrentHandCostModifiers(memberData, resources);
    const modifierAmount = modifiers.reduce((sum, modifier) => sum + modifier.amount, 0);
    return {
      baseCost,
      currentCost: Math.max(0, baseCost - modifierAmount),
      modifiers,
      modifierAmount,
    };
  }

  /**
   * 应用登场费用修正，费用不会低于 0。
   */
  calculateModifiedPlayCost(
    memberData: MemberCardData,
    resources: AvailableResources,
    options: Pick<PlayMemberCostOptions, 'specialPlayBaseCost'> = {}
  ): {
    readonly baseCost: number;
    readonly modifiedCost: number;
    readonly modifiers: readonly PlayCostModifierApplication[];
    readonly modifierAmount: number;
  } {
    const baseCost = options.specialPlayBaseCost ?? this.calculateBaseCost(memberData);
    const modifiers = this.calculatePlayCostModifiers(memberData, resources, baseCost);
    const modifierAmount = modifiers.reduce((sum, modifier) => sum + modifier.amount, 0);
    const modifiedCost = Math.max(0, baseCost - modifierAmount);

    return {
      baseCost,
      modifiedCost,
      modifiers,
      modifierAmount,
    };
  }

  /**
   * 检查是否可以支付费用
   * 包括直接支付和换手两种方式
   *
   * @param memberData 要播放的成员卡数据
   * @param targetPosition 目标槽位
   * @param resources 可用资源
   * @returns 费用检查结果
   */
  checkCanPayCost(
    memberData: MemberCardData,
    targetPosition: SlotPosition,
    resources: AvailableResources,
    options: PlayMemberCostOptions = {}
  ): CostCheckResult {
    if (
      options.relayMode !== undefined &&
      !['NONE', 'SINGLE', 'DOUBLE'].includes(options.relayMode)
    ) {
      return { canPay: false, availablePlans: [], reason: '无效的登场支付方式' };
    }
    const costInfo = this.calculateModifiedPlayCost(memberData, resources, options);
    const baseCost = costInfo.baseCost;
    const modifiedCost = costInfo.modifiedCost;
    const availableEnergy = resources.activeEnergyIds.length;
    const availablePlans: CostPaymentPlan[] = [];
    const requiredEnergyCosts: number[] = [];

    // 方案1：直接支付（不换手）
    if (options.relayMode === undefined || options.relayMode === 'NONE') {
      requiredEnergyCosts.push(modifiedCost);
      if (availableEnergy >= modifiedCost) {
        availablePlans.push({
          totalCost: baseCost,
          modifiedCost,
          costModifiers: costInfo.modifiers,
          costModifierAmount: costInfo.modifierAmount,
          energyToTap: resources.activeEnergyIds.slice(0, modifiedCost),
          memberToRelay: null,
          relayReplacements: [],
          relayDiscount: 0,
          actualEnergyCost: modifiedCost,
          isRelay: false,
        });
      }
    }

    // 方案2：换手支付
    // 查找目标槽位上的成员（如果有）
    const targetMember = resources.stageMembers.find((m) => m.position === targetPosition);

    // 综合规则 9.6.2.3.2：只有尚有至少1点待支付能量时才能执行换手减费。
    // 当前登场费用为0时，覆盖已有成员仍可走普通登场，旧成员由重复成员规则处理。
    if (modifiedCost === 0 && (options.relayMode === 'SINGLE' || options.relayMode === 'DOUBLE')) {
      return {
        canPay: false,
        availablePlans: [],
        reason: '当前登场费用为0，没有待支付能量，无法进行换手',
      };
    }

    if (modifiedCost > 0 && options.relayMode === 'DOUBLE') {
      const doubleRelayPlan = this.createDoubleRelayPlan(
        memberData,
        targetPosition,
        resources,
        options
      );
      if (!doubleRelayPlan.ok) {
        return {
          canPay: false,
          availablePlans: [],
          reason: doubleRelayPlan.reason,
        };
      }

      const relayDiscount = doubleRelayPlan.replacements.reduce((sum, replacement) => {
        const stageMember = resources.stageMembers.find(
          (member) => member.cardId === replacement.cardId
        )!;
        return sum + this.calculateStageMemberRelayDiscount(stageMember, memberData, resources);
      }, 0);
      const actualCost = Math.max(0, modifiedCost - relayDiscount);
      requiredEnergyCosts.push(actualCost);

      if (availableEnergy >= actualCost) {
        availablePlans.push({
          totalCost: baseCost,
          modifiedCost,
          costModifiers: costInfo.modifiers,
          costModifierAmount: costInfo.modifierAmount,
          energyToTap: resources.activeEnergyIds.slice(0, actualCost),
          memberToRelay: doubleRelayPlan.replacements[0]?.cardId ?? null,
          relayReplacements: doubleRelayPlan.replacements,
          relayDiscount,
          actualEnergyCost: actualCost,
          isRelay: true,
        });
      }
    } else if (
      options.relayMode !== 'NONE' &&
      modifiedCost > 0 &&
      targetMember &&
      canMemberBeRelayedAway(targetMember.data, memberData)
    ) {
      const targetReplacement = this.createRelayReplacementPlan(targetMember);
      const relayDiscount = this.calculateStageMemberRelayDiscount(
        targetMember,
        memberData,
        resources
      );
      const actualCost = Math.max(0, modifiedCost - relayDiscount);
      requiredEnergyCosts.push(actualCost);

      if (availableEnergy >= actualCost) {
        availablePlans.push({
          totalCost: baseCost,
          modifiedCost,
          costModifiers: costInfo.modifiers,
          costModifierAmount: costInfo.modifierAmount,
          energyToTap: resources.activeEnergyIds.slice(0, actualCost),
          memberToRelay: targetMember.cardId,
          relayReplacements: [targetReplacement],
          relayDiscount,
          actualEnergyCost: actualCost,
          isRelay: true,
        });
      }
    }

    if (availablePlans.length === 0) {
      const minimumRequiredEnergy =
        requiredEnergyCosts.length > 0 ? Math.min(...requiredEnergyCosts) : modifiedCost;
      return {
        canPay: false,
        availablePlans: [],
        reason: `费用不足：需要 ${minimumRequiredEnergy} 能量，可用 ${availableEnergy} 能量`,
      };
    }

    return {
      canPay: true,
      availablePlans,
    };
  }

  /**
   * 选择最优支付方案
   * 优先选择消耗最少能量的方案；消耗相同时保留普通登场的自动换手行为。
   *
   * @param plans 可用的支付方案
   * @returns 最优方案，如果没有可用方案则返回 null
   */
  selectOptimalPlan(plans: readonly CostPaymentPlan[]): CostPaymentPlan | null {
    if (plans.length === 0) {
      return null;
    }

    const sorted = [...plans].sort((a, b) => {
      const energyCostDifference = a.actualEnergyCost - b.actualEnergyCost;
      if (energyCostDifference !== 0) {
        return energyCostDifference;
      }
      return Number(b.isRelay) - Number(a.isRelay);
    });
    return sorted[0];
  }

  /**
   * 生成所有可能的支付方案
   * 用于让玩家选择
   *
   * @param memberData 要播放的成员卡数据
   * @param targetPosition 目标槽位
   * @param resources 可用资源
   * @returns 所有可能的支付方案
   */
  generateAllPaymentPlans(
    memberData: MemberCardData,
    targetPosition: SlotPosition,
    resources: AvailableResources,
    options: PlayMemberCostOptions = {}
  ): CostPaymentPlan[] {
    const result = this.checkCanPayCost(memberData, targetPosition, resources, options);
    return [...result.availablePlans];
  }

  private createRelayReplacementPlan(stageMember: StageMemberInfo): RelayReplacementPlan {
    return {
      cardId: stageMember.cardId,
      slot: stageMember.position,
      effectiveCost: stageMember.effectiveCost ?? stageMember.data.cost,
    };
  }

  private calculateStageMemberRelayDiscount(
    stageMember: StageMemberInfo,
    incomingMemberData: MemberCardData,
    resources: AvailableResources
  ): number {
    return this.calculateRelayDiscount(stageMember.data, stageMember.effectiveCost, {
      incomingMemberData,
      relayMemberOrientation: stageMember.orientation,
      stageMembers: resources.stageMembers,
    });
  }

  private createDoubleRelayPlan(
    memberData: MemberCardData,
    targetPosition: SlotPosition,
    resources: AvailableResources,
    options: PlayMemberCostOptions
  ):
    | { readonly ok: true; readonly replacements: readonly RelayReplacementPlan[] }
    | { readonly ok: false; readonly reason: string } {
    if (!canUseDoubleRelay(memberData)) {
      return { ok: false, reason: '此成员不支持双换手' };
    }

    const replacementSlots = options.relayReplacementSlots ?? [];
    const uniqueSlots = new Set(replacementSlots);
    if (replacementSlots.length !== 2 || uniqueSlots.size !== 2) {
      return { ok: false, reason: '双换手必须选择正好2个不同成员槽位' };
    }
    if (!uniqueSlots.has(targetPosition)) {
      return { ok: false, reason: '双换手必须包含拖拽目标格成员' };
    }

    const targetMember = resources.stageMembers.find(
      (member) => member.position === targetPosition
    );
    if (!targetMember) {
      return { ok: false, reason: '双换手暂不支持拖拽到空成员区' };
    }

    const replacements: RelayReplacementPlan[] = [];
    const orderedReplacementSlots = [
      targetPosition,
      ...replacementSlots.filter((slot) => slot !== targetPosition),
    ];
    for (const slot of orderedReplacementSlots) {
      const stageMember = resources.stageMembers.find((member) => member.position === slot);
      if (!stageMember) {
        return { ok: false, reason: '双换手选择的槽位必须都有己方成员' };
      }
      if (!canMemberBeRelayedAway(stageMember.data, memberData)) {
        return { ok: false, reason: '选择的成员无法因换手放置入休息室' };
      }
      replacements.push(this.createRelayReplacementPlan(stageMember));
    }

    return { ok: true, replacements };
  }

  /**
   * 检查是否可以在指定槽位播放成员
   * 参考规则 9.6.2.1.2.1 - 不能在本回合已有成员移入的槽位播放
   *
   * @param targetPosition 目标槽位
   * @param movedToStageThisTurn 本回合已移动到舞台的卡牌 ID
   * @param stageMembers 当前舞台成员
   * @returns 是否可以播放
   */
  canPlayInSlot(
    targetPosition: SlotPosition,
    movedToStageThisTurn: readonly string[],
    stageMembers: readonly StageMemberInfo[]
  ): boolean {
    // 检查该槽位是否有本回合刚移入的成员
    const memberInSlot = stageMembers.find((m) => m.position === targetPosition);

    if (memberInSlot && movedToStageThisTurn.includes(memberInSlot.cardId)) {
      return false;
    }

    return true;
  }

  /**
   * 获取可以播放成员的槽位列表
   *
   * @param movedToStageThisTurn 本回合已移动到舞台的卡牌 ID
   * @param stageMembers 当前舞台成员
   * @returns 可用槽位列表
   */
  getAvailableSlots(
    movedToStageThisTurn: readonly string[],
    stageMembers: readonly StageMemberInfo[]
  ): SlotPosition[] {
    const allSlots = [SlotPosition.LEFT, SlotPosition.CENTER, SlotPosition.RIGHT];

    return allSlots.filter((slot) => this.canPlayInSlot(slot, movedToStageThisTurn, stageMembers));
  }

  /**
   * 计算完整的播放成本信息
   * 包括基础费用、可用减免、最终费用等
   *
   * @param memberData 要播放的成员卡数据
   * @param targetPosition 目标槽位
   * @param resources 可用资源
   */
  calculatePlayCostInfo(
    memberData: MemberCardData,
    targetPosition: SlotPosition,
    resources: AvailableResources
  ): {
    baseCost: number;
    modifiedCost: number;
    costModifierAmount: number;
    costModifiers: readonly PlayCostModifierApplication[];
    availableEnergy: number;
    targetSlotMember: StageMemberInfo | null;
    possibleRelayDiscount: number;
    canPayWithoutRelay: boolean;
    canPayWithRelay: boolean;
  } {
    const costInfo = this.calculateModifiedPlayCost(memberData, resources);
    const baseCost = costInfo.baseCost;
    const modifiedCost = costInfo.modifiedCost;
    const availableEnergy = resources.activeEnergyIds.length;
    const targetSlotMember =
      resources.stageMembers.find((m) => m.position === targetPosition) ?? null;
    const canRelayTargetMember =
      modifiedCost > 0 &&
      targetSlotMember !== null &&
      canMemberBeRelayedAway(targetSlotMember.data, memberData);
    const possibleRelayDiscount =
      modifiedCost > 0 && targetSlotMember
        ? this.calculateStageMemberRelayDiscount(targetSlotMember, memberData, resources)
        : 0;

    return {
      baseCost,
      modifiedCost,
      costModifierAmount: costInfo.modifierAmount,
      costModifiers: costInfo.modifiers,
      availableEnergy,
      targetSlotMember,
      possibleRelayDiscount,
      canPayWithoutRelay: availableEnergy >= modifiedCost,
      canPayWithRelay:
        canRelayTargetMember &&
        availableEnergy >= Math.max(0, modifiedCost - possibleRelayDiscount),
    };
  }
}

// ============================================
// 导出单例实例
// ============================================

/**
 * 费用计算器单例
 */
export const costCalculator = new CostCalculator();

export function canMemberBeRelayedAway(
  memberData: MemberCardData,
  incomingMemberData?: MemberCardData
): boolean {
  if (cardCodeMatchesBase(memberData.cardCode, 'LL-bp2-001')) {
    return false;
  }

  if (cardCodeMatchesBase(memberData.cardCode, 'PL!HS-bp6-006')) {
    return incomingMemberData !== undefined && isMiraCraMember(incomingMemberData);
  }

  return true;
}

function isNijigasakiMember(memberData: MemberCardData): boolean {
  return cardBelongsToGroup(memberData, '虹ヶ咲');
}

function isBp5ChisatoCostReducer(memberData: MemberCardData): boolean {
  return cardCodeMatchesBase(memberData.cardCode, 'PL!SP-bp5-003');
}

function isCost10LiellaMember(memberData: MemberCardData, playBaseCost: number): boolean {
  return playBaseCost === 10 && isLiellaMember(memberData);
}

function isLiellaMember(memberData: MemberCardData): boolean {
  return cardBelongsToGroup(memberData, 'Liella!');
}

function isMuseMember(memberData: MemberCardData): boolean {
  return cardBelongsToGroup(memberData, "μ's");
}

function isSourceCardInHand(resources: AvailableResources): boolean {
  return (
    resources.sourceCardId !== undefined &&
    (resources.handCardIds?.includes(resources.sourceCardId) ?? false)
  );
}

function isStrictNoAbilityMember(memberData: MemberCardData): boolean {
  return hasStrictNoAbilityCardText(memberData.cardText);
}

function isSBp5001ChikaCostReducer(memberData: MemberCardData): boolean {
  return cardCodeMatchesBase(memberData.cardCode, 'PL!S-bp5-001');
}

function isMiraCraMember(memberData: MemberCardData): boolean {
  return matchesMiraCraText(memberData.unitName) || matchesMiraCraText(memberData.cardText);
}

function matchesMiraCraText(value: string | undefined): boolean {
  const normalized =
    value
      ?.replace(/[『』「」'’]/g, '')
      .replace(/！/g, '!')
      .toLowerCase() ?? '';
  return (
    normalized.includes('みらくらぱーく!') ||
    normalized.includes('mira-cra park') ||
    normalized.includes('miracra park')
  );
}
