import { describe, expect, it } from 'vitest';
import type { LiveCardData, MemberCardData } from '../../src/domain/entities/card';
import {
  createCardInstance,
  createHeartIcon,
  createHeartRequirement,
} from '../../src/domain/entities/card';
import { registerCards, updatePlayer, type GameState } from '../../src/domain/entities/game';
import { placeCardInSlot } from '../../src/domain/entities/zone';
import {
  createActivateAbilityCommand,
  createConfirmEffectStepCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { activateCardAbility } from '../../src/application/card-effect-runner';
import { confirmPublicSelectionIfNeeded } from '../helpers/public-card-selection-confirmation';
import { getCardAbilityDefinitionsForCardCode as getCardAbilityDefinitions } from '../../src/application/card-effects/definitions/lookup';
import { getActivatedAbilityUiConfig } from '../../src/application/card-effects/runtime/activated-ability-ui';
import {
  BP4_003_ACTIVATED_ABILITY_ID,
  ELI_ACTIVATED_ABILITY_ID,
  PB1_019_ACTIVATED_ABILITY_ID,
  RIN_ACTIVATED_ABILITY_ID,
} from '../../src/application/card-effects/ability-ids';
import {
  CardType,
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  TurnType,
} from '../../src/shared/types/enums';

const PLAYER1 = 'player1';
const PLAYER2 = 'player2';

function createMemberCard(cardCode: string, name = cardCode, cost = 2): MemberCardData {
  return {
    cardCode,
    name,
    groupNames: cardCode.startsWith('PL!-') ? ['μ’s'] : ['虹ヶ咲'],
    cardType: CardType.MEMBER,
    cost,
    blade: 1,
    hearts: [createHeartIcon(HeartColor.PINK, 1)],
  };
}

function createLiveCard(cardCode: string, name = cardCode): LiveCardData {
  return {
    cardCode,
    name,
    groupNames: ['虹ヶ咲'],
    cardType: CardType.LIVE,
    score: 3,
    requirements: createHeartRequirement({ [HeartColor.PINK]: 1 }),
  };
}

function setAuthorityState(session: ReturnType<typeof createGameSession>, state: GameState): void {
  (session as unknown as { authorityState: GameState }).authorityState = state;
}

function setupScenario(options: {
  readonly sourceCardCode: string;
  readonly sourceName: string;
  readonly sourceOwnerId?: string;
  readonly sourceInStage?: boolean;
  readonly phase?: GamePhase;
  readonly activePlayerIndex?: number;
  readonly includeWaitingMember?: boolean;
  readonly includeWaitingLive?: boolean;
}): {
  readonly session: ReturnType<typeof createGameSession>;
  readonly sourceId: string;
  readonly waitingMemberId: string | null;
  readonly waitingLiveId: string | null;
} {
  const session = createGameSession();
  session.createGame('n-self-sacrifice-waiting-room-to-hand', PLAYER1, 'P1', PLAYER2, 'P2');

  const sourceOwnerId = options.sourceOwnerId ?? PLAYER1;
  const source = createCardInstance(
    createMemberCard(options.sourceCardCode, options.sourceName),
    sourceOwnerId,
    `${sourceOwnerId}-source`
  );
  const waitingMember =
    options.includeWaitingMember === true
      ? createCardInstance(createMemberCard('PL!N-test-waiting-member'), PLAYER1, 'p1-member')
      : null;
  const waitingLive =
    options.includeWaitingLive === true
      ? createCardInstance(createLiveCard('PL!N-test-waiting-live'), PLAYER1, 'p1-live')
      : null;

  let game = registerCards(session.state!, [
    source,
    ...(waitingMember ? [waitingMember] : []),
    ...(waitingLive ? [waitingLive] : []),
  ]);

  for (const playerId of [PLAYER1, PLAYER2]) {
    game = updatePlayer(game, playerId, (player) => {
      const ownsSource = sourceOwnerId === playerId;
      const sourceInStage = options.sourceInStage !== false && ownsSource;
      const sourceWaitingRoomId = ownsSource && !sourceInStage ? [source.instanceId] : [];
      const p1WaitingRoomIds =
        playerId === PLAYER1
          ? [
              ...(waitingMember ? [waitingMember.instanceId] : []),
              ...(waitingLive ? [waitingLive.instanceId] : []),
            ]
          : [];
      return {
        ...player,
        hand: { ...player.hand, cardIds: [] },
        mainDeck: { ...player.mainDeck, cardIds: [] },
        waitingRoom: {
          ...player.waitingRoom,
          cardIds: [...sourceWaitingRoomId, ...p1WaitingRoomIds],
        },
        memberSlots: sourceInStage
          ? placeCardInSlot(player.memberSlots, SlotPosition.CENTER, source.instanceId, {
              orientation: OrientationState.ACTIVE,
              face: FaceState.FACE_UP,
            })
          : player.memberSlots,
      };
    });
  }

  game = {
    ...game,
    currentPhase: options.phase ?? GamePhase.MAIN_PHASE,
    currentSubPhase: SubPhase.NONE,
    currentTurnType:
      options.phase === GamePhase.LIVE_SET_PHASE ? TurnType.LIVE_PHASE : TurnType.FIRST_PLAYER_TURN,
    activePlayerIndex: options.activePlayerIndex ?? 0,
    waitingPlayerId: null,
  };
  setAuthorityState(session, game);

  return {
    session,
    sourceId: source.instanceId,
    waitingMemberId: waitingMember?.instanceId ?? null,
    waitingLiveId: waitingLive?.instanceId ?? null,
  };
}

describe('Nijigasaki self-sacrifice waiting-room recovery abilities', () => {
  it.each([
    [
      'PL!N-sd2-016-SD2',
      RIN_ACTIVATED_ABILITY_ID,
      'PL!N-sd2-016',
      '【起动】将此成员从舞台放置入休息室：从自己的休息室将1张LIVE卡加入手牌。',
    ],
    [
      'PL!N-sd2-024-SD2',
      PB1_019_ACTIVATED_ABILITY_ID,
      'PL!N-sd2-024',
      '【起动】将此成员从舞台放置入休息室：从自己的休息室将1张成员卡加入手牌。',
    ],
  ] as const)(
    'registers %s by base code with exact player text',
    (cardCode, abilityId, baseCardCode, effectText) => {
      const definition = getCardAbilityDefinitions(cardCode).find(
        (candidate) => candidate.abilityId === abilityId
      );
      expect(definition).toMatchObject({
        abilityId,
        effectText,
      });
      expect(definition?.baseCardCodes).toContain(baseCardCode);
      expect(getCardAbilityDefinitions(`${baseCardCode}-SEC`)).toEqual(
        expect.arrayContaining([expect.objectContaining({ abilityId })])
      );
      expect(getActivatedAbilityUiConfig(cardCode)?.text).toBe(effectText);
    }
  );

  it.each([
    { cardCode: 'PL!-pb2-027-N', name: '矢泽日香（矢泽妮可）' },
    { cardCode: 'PL!N-bp4-017-N', name: '宮下 愛' },
    { cardCode: 'PL!N-bp4-020-N', name: 'エマ・ヴェルデ' },
    { cardCode: 'PL!N-sd2-024-SD2', name: '鐘嵐珠' },
  ] as const)(
    'lets $cardCode recover the source member after paying the cost',
    ({ cardCode, name }) => {
      const { session, sourceId, waitingLiveId } = setupScenario({
        sourceCardCode: cardCode,
        sourceName: name,
        includeWaitingLive: true,
      });

      const beforeSeq = session.getCurrentPublicEventSeq();
      const activateResult = session.executeCommand(
        createActivateAbilityCommand(PLAYER1, sourceId, PB1_019_ACTIVATED_ABILITY_ID)
      );

      expect(activateResult.success, activateResult.error).toBe(true);
      expect(session.state?.players[0].memberSlots.slots[SlotPosition.CENTER]).toBeNull();
      expect(session.state?.players[0].waitingRoom.cardIds).toContain(sourceId);
      expect(session.state?.activeEffect?.abilityId).toBe(PB1_019_ACTIVATED_ABILITY_ID);
      expect(session.state?.activeEffect?.selectableCardIds).toEqual([sourceId]);
      expect(session.state?.activeEffect?.selectableCardIds).not.toContain(waitingLiveId);
      expect(session.state?.activeEffect?.canSkipSelection).toBe(false);
      expect(session.state?.activeEffect?.metadata?.zoneSelection).toMatchObject({
        minCount: 1,
        maxCount: 1,
        optional: false,
      });
      expect(
        session.state?.eventLog.some(
          (entry) =>
            entry.event.eventType === TriggerCondition.ON_LEAVE_STAGE &&
            entry.event.cardInstanceId === sourceId
        )
      ).toBe(true);

      const confirmResult = session.executeCommand(
        createConfirmEffectStepCommand(PLAYER1, session.state!.activeEffect!.id, sourceId)
      );

      expect(confirmResult.success, confirmResult.error).toBe(true);
      confirmPublicSelectionIfNeeded(session);
      expect(session.state?.activeEffect).toBeNull();
      expect(session.state?.players[0].hand.cardIds).toEqual([sourceId]);
      expect(session.state?.players[0].waitingRoom.cardIds).not.toContain(sourceId);

      const summary = session
        .getPublicEventsSince(beforeSeq)
        .find((event) => event.type === 'CardEffectSummary' && event.summaryStatus === 'COMPLETED');
      expect(summary?.type).toBe('CardEffectSummary');
      if (summary?.type === 'CardEffectSummary') {
        expect(summary.abilityId).toBe(PB1_019_ACTIVATED_ABILITY_ID);
        expect(summary.effectKind).toBe('SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM');
        expect(summary.sourceCard?.publicObjectId).toBe(`obj_${sourceId}`);
        expect(summary.recoveredCards.map((card) => card.publicObjectId)).toEqual([
          `obj_${sourceId}`,
        ]);
        expect(summary.hiddenRecoveredCardCount).toBe(0);
        expect(summary.noRecoveredCards).toBe(false);
      }
    }
  );

  it.each([
    { cardCode: 'PL!-pb2-035-N', name: '小泉花阳' },
    { cardCode: 'PL!N-PR-019-PR', name: '中須かすみ' },
    { cardCode: 'PL!N-sd1-011-SD', name: 'ミア・テイラー' },
    { cardCode: 'PL!N-sd2-016-SD2', name: '朝香果林' },
  ] as const)('limits $cardCode recovery targets to LIVE cards', ({ cardCode, name }) => {
    const { session, sourceId, waitingMemberId, waitingLiveId } = setupScenario({
      sourceCardCode: cardCode,
      sourceName: name,
      includeWaitingMember: true,
      includeWaitingLive: true,
    });

    const beforeSeq = session.getCurrentPublicEventSeq();
    const activateResult = session.executeCommand(
      createActivateAbilityCommand(PLAYER1, sourceId, RIN_ACTIVATED_ABILITY_ID)
    );

    expect(activateResult.success, activateResult.error).toBe(true);
    expect(session.state?.players[0].waitingRoom.cardIds).toContain(sourceId);
    expect(session.state?.activeEffect?.abilityId).toBe(RIN_ACTIVATED_ABILITY_ID);
    expect(session.state?.activeEffect?.selectableCardIds).toEqual([waitingLiveId]);
    expect(session.state?.activeEffect?.selectableCardIds).not.toContain(sourceId);
    expect(session.state?.activeEffect?.selectableCardIds).not.toContain(waitingMemberId);
    expect(session.state?.activeEffect?.canSkipSelection).toBe(false);
    expect(session.state?.activeEffect?.metadata?.zoneSelection).toMatchObject({
      minCount: 1,
      maxCount: 1,
      optional: false,
    });

    const confirmResult = session.executeCommand(
      createConfirmEffectStepCommand(PLAYER1, session.state!.activeEffect!.id, waitingLiveId)
    );

    expect(confirmResult.success, confirmResult.error).toBe(true);
    confirmPublicSelectionIfNeeded(session);
    expect(session.state?.activeEffect).toBeNull();
    expect(session.state?.players[0].hand.cardIds).toEqual([waitingLiveId]);
    expect(session.state?.players[0].waitingRoom.cardIds).toContain(sourceId);

    const summary = session
      .getPublicEventsSince(beforeSeq)
      .find((event) => event.type === 'CardEffectSummary' && event.summaryStatus === 'COMPLETED');
    expect(summary?.type).toBe('CardEffectSummary');
    if (summary?.type === 'CardEffectSummary') {
      expect(summary.abilityId).toBe(RIN_ACTIVATED_ABILITY_ID);
      expect(summary.effectKind).toBe('SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM');
      expect(summary.sourceCard?.publicObjectId).toBe(`obj_${sourceId}`);
      expect(summary.recoveredCards.map((card) => card.publicObjectId)).toEqual([
        `obj_${waitingLiveId}`,
      ]);
      expect(summary.hiddenRecoveredCardCount).toBe(0);
      expect(summary.noRecoveredCards).toBe(false);
    }
  });

  it.each(['PL!N-PR-019-PR', 'PL!-pb2-035-N'])('keeps the self-sacrifice cost paid when %s has no legal target', (cardCode) => {
    const { session, sourceId, waitingMemberId } = setupScenario({
      sourceCardCode: cardCode,
      sourceName: cardCode === 'PL!-pb2-035-N' ? '小泉花阳' : '中須かすみ',
      includeWaitingMember: true,
    });

    const beforeSeq = session.getCurrentPublicEventSeq();
    const activateResult = session.executeCommand(
      createActivateAbilityCommand(PLAYER1, sourceId, RIN_ACTIVATED_ABILITY_ID)
    );

    expect(activateResult.success, activateResult.error).toBe(true);
    expect(session.state?.activeEffect?.selectableCardIds).toEqual([]);
    expect(session.state?.activeEffect?.canSkipSelection).toBe(true);
    expect(session.state?.activeEffect?.metadata?.zoneSelection).toMatchObject({
      minCount: 0,
      maxCount: 1,
      optional: true,
    });
    expect(session.state?.players[0].waitingRoom.cardIds).toEqual(
      expect.arrayContaining([waitingMemberId!, sourceId])
    );

    const confirmResult = session.executeCommand(
      createConfirmEffectStepCommand(PLAYER1, session.state!.activeEffect!.id, null)
    );

    expect(confirmResult.success, confirmResult.error).toBe(true);
    expect(session.state?.activeEffect).toBeNull();
    expect(session.state?.players[0].hand.cardIds).toEqual([]);
    expect(session.state?.players[0].waitingRoom.cardIds).toEqual(
      expect.arrayContaining([waitingMemberId!, sourceId])
    );

    const summary = session
      .getPublicEventsSince(beforeSeq)
      .find((event) => event.type === 'CardEffectSummary' && event.summaryStatus === 'COMPLETED');
    expect(summary?.type).toBe('CardEffectSummary');
    if (summary?.type === 'CardEffectSummary') {
      expect(summary.abilityId).toBe(RIN_ACTIVATED_ABILITY_ID);
      expect(summary.effectKind).toBe('SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM');
      expect(summary.sourceCard?.publicObjectId).toBe(`obj_${sourceId}`);
      expect(summary.recoveredCards).toEqual([]);
      expect(summary.hiddenRecoveredCardCount).toBe(0);
      expect(summary.noRecoveredCards).toBe(true);
    }
  });

  it.each([
    {
      label: 'ELI member recovery',
      sourceCardCode: 'PL!-sd1-002-SD',
      sourceName: '绚濑绘里',
      legacyAbilityId: ELI_ACTIVATED_ABILITY_ID,
      includeWaitingMember: true,
      includeWaitingLive: false,
      effectText: '【起动】将此成员从舞台放置入休息室：从自己的休息室将1张成员卡加入手牌。',
    },
    {
      label: 'BP4 Kotori LIVE recovery',
      sourceCardCode: 'PL!-bp4-003-P',
      sourceName: '南琴梨',
      legacyAbilityId: BP4_003_ACTIVATED_ABILITY_ID,
      includeWaitingMember: false,
      includeWaitingLive: true,
      effectText: '【起动】将此成员从舞台放置入休息室：从自己的休息室将1张LIVE卡加入手牌。',
    },
  ] as const)(
    'keeps the $label legacy resolver and step payload compatible without exposing a legacy definition',
    ({
      sourceCardCode,
      sourceName,
      legacyAbilityId,
      includeWaitingMember,
      includeWaitingLive,
      effectText,
    }) => {
      const { session, sourceId, waitingMemberId, waitingLiveId } = setupScenario({
        sourceCardCode,
        sourceName,
        includeWaitingMember,
        includeWaitingLive,
      });
      const targetId = includeWaitingMember ? waitingMemberId : waitingLiveId;
      expect(targetId).not.toBeNull();

      const legacyState = activateCardAbility(session.state!, PLAYER1, sourceId, legacyAbilityId);
      setAuthorityState(session, legacyState);

      expect(session.state?.players[0].memberSlots.slots[SlotPosition.CENTER]).toBeNull();
      expect(session.state?.players[0].waitingRoom.cardIds).toContain(sourceId);
      expect(session.state?.activeEffect).toMatchObject({
        abilityId: legacyAbilityId,
        effectText,
        canSkipSelection: false,
        metadata: {
          zoneSelection: {
            minCount: 1,
            maxCount: 1,
            optional: false,
          },
        },
      });
      expect(session.state?.activeEffect?.selectableCardIds).toContain(targetId);
      const effectId = session.state!.activeEffect!.id;

      const skipResult = session.executeCommand(
        createConfirmEffectStepCommand(PLAYER1, effectId, null)
      );
      expect(skipResult.success).toBe(false);
      expect(session.state?.activeEffect?.id).toBe(effectId);
      expect(session.state?.players[0].waitingRoom.cardIds).toContain(sourceId);

      const confirmResult = session.executeCommand(
        createConfirmEffectStepCommand(PLAYER1, effectId, targetId)
      );
      expect(confirmResult.success, confirmResult.error).toBe(true);
      confirmPublicSelectionIfNeeded(session);

      expect(session.state?.activeEffect).toBeNull();
      expect(session.state?.pendingAbilities).toEqual([]);
      expect(session.state?.players[0].hand.cardIds).toContain(targetId);
      expect(
        session.state?.actionHistory.some(
          (action) =>
            action.type === 'RESOLVE_ABILITY' &&
            action.payload.abilityId === legacyAbilityId &&
            action.payload.step === 'FINISH'
        )
      ).toBe(true);
    }
  );

  it('rejects activation outside the main phase without paying the source cost', () => {
    const { session, sourceId } = setupScenario({
      sourceCardCode: 'PL!N-bp4-017-N',
      sourceName: '宮下 愛',
      phase: GamePhase.LIVE_SET_PHASE,
    });

    const activateResult = session.executeCommand(
      createActivateAbilityCommand(PLAYER1, sourceId, PB1_019_ACTIVATED_ABILITY_ID)
    );

    expect(activateResult.success).toBe(false);
    expect(session.state?.activeEffect).toBeNull();
    expect(session.state?.players[0].memberSlots.slots[SlotPosition.CENTER]).toBe(sourceId);
    expect(session.state?.players[0].waitingRoom.cardIds).toEqual([]);
  });

  it('rejects activation by a non-active player without paying the source cost', () => {
    const { session, sourceId } = setupScenario({
      sourceCardCode: 'PL!N-bp4-020-N',
      sourceName: 'エマ・ヴェルデ',
      sourceOwnerId: PLAYER2,
      activePlayerIndex: 0,
    });

    const activateResult = session.executeCommand(
      createActivateAbilityCommand(PLAYER2, sourceId, PB1_019_ACTIVATED_ABILITY_ID)
    );

    expect(activateResult.success).toBe(false);
    expect(session.state?.activeEffect).toBeNull();
    expect(session.state?.players[1].memberSlots.slots[SlotPosition.CENTER]).toBe(sourceId);
    expect(session.state?.players[1].waitingRoom.cardIds).toEqual([]);
  });

  it('rejects activation when the source member is not on stage', () => {
    const { session, sourceId } = setupScenario({
      sourceCardCode: 'PL!N-bp4-017-N',
      sourceName: '宮下 愛',
      sourceInStage: false,
    });

    const activateResult = session.executeCommand(
      createActivateAbilityCommand(PLAYER1, sourceId, PB1_019_ACTIVATED_ABILITY_ID)
    );

    expect(activateResult.success).toBe(false);
    expect(session.state?.activeEffect).toBeNull();
    expect(session.state?.players[0].memberSlots.slots[SlotPosition.CENTER]).toBeNull();
    expect(session.state?.players[0].waitingRoom.cardIds).toEqual([sourceId]);
  });
});
