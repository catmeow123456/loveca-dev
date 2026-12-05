import { describe, expect, it } from 'vitest';
import { resolvePendingCardEffects } from '../../src/application/card-effect-runner';
import {
  S_BP6_011_ON_ENTER_FROM_WAITING_DRAW_TWO_DISCARD_ONE_ABILITY_ID as OLD_RIKO,
  S_PB2_026_ON_ENTER_BOTTOM_THREE_GUILTY_KISS_WAIT_OPPONENT_ABILITY_ID as MARI,
  S_PB2_042_LIVE_START_WAIT_TWO_GUILTY_KISS_GAIN_SCORE_DELEGATE_ON_ENTER_ABILITY_ID as ABILITY,
} from '../../src/application/card-effects/ability-ids';
import { getStageMemberLifecycleId } from '../../src/application/card-effects/runtime/ability-source-lifecycle';
import { PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID } from '../../src/application/card-effects/runtime/public-card-selection-confirmation';
import { addTemporaryOnEnterAbilityGrant } from '../../src/application/card-effects/runtime/temporary-on-enter-ability-grants';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createSetLiveCardCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createCardInstance } from '../../src/domain/entities/card';
import { emitGameEvent, updatePlayer, type GameState } from '../../src/domain/entities/game';
import { createEnterStageEvent } from '../../src/domain/events/game-events';
import { getLiveCardScoreModifier } from '../../src/domain/rules/live-modifiers';
import { getLiveZoneCardEffectiveScores } from '../../src/domain/rules/live-zone-score';
import {
  GamePhase,
  OrientationState,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import {
  confirm,
  gameWith,
  hand,
  live,
  liveZone,
  member,
  P1,
  P2,
  sessionFor,
  setState,
  stage,
  start,
} from '../helpers/modifier-workflow-fixtures';
import {
  getDecember02LiveData,
  getDecember02MemberData,
} from '../helpers/december-02-draft-effects';
import { getNovember27MemberData } from '../helpers/november-27-draft-effects';
import { confirmPublicSelectionIfNeeded } from '../helpers/public-card-selection-confirmation';

const song = createCardInstance(getDecember02LiveData('PL!S-pb2-042'), P1, 'song');
const otherLive = live('other-live');
const mari = createCardInstance(getNovember27MemberData('PL!S-pb2-026'), P1, 'mari');
const extraMari = createCardInstance(getDecember02MemberData('PL!S-pb2-008'), P1, 'cost-mari');
const extraRiko = createCardInstance(getDecember02MemberData('PL!S-pb2-011'), P1, 'cost-riko');
const extraYoshiko = createCardInstance(
  getNovember27MemberData('PL!S-pb2-006'),
  P1,
  'cost-yoshiko'
);
const guilty = { unitName: '「GuiltyKiss」', groupNames: ['Aqours'] };
const yoshiko = member('stage-yoshiko', 'yoshiko', P1, { ...guilty, name: '津島善子' });
const riko = member('stage-riko', 'riko', P1, { ...guilty, name: '桜内梨子' });
const duplicateRiko = member('stage-riko-2', 'riko-two', P1, { ...guilty, name: '樱内梨子' });

function execute(session: ReturnType<typeof sessionFor>, command: GameCommand) {
  const result = session.executeCommand(command);
  expect(result.success, result.error).toBe(true);
}

function select(session: ReturnType<typeof sessionFor>, id?: string) {
  execute(session, createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, id));
}

function selectCards(session: ReturnType<typeof sessionFor>, ...ids: string[]) {
  const result = confirm(session, P1, ids);
  expect(result.success, result.error).toBe(true);
}

function payments(game: GameState, abilityId: string) {
  return game.actionHistory.filter(
    (action) => action.type === 'PAY_COST' && action.payload.abilityId === abilityId
  );
}

function waitEvents(game: GameState) {
  return game.eventLog.filter(
    (entry) => entry.event.eventType === TriggerCondition.ON_MEMBER_STATE_CHANGED
  );
}

describe('PL!S-pb2-042 分数8「New Romantic Sailors」', () => {
  it('合法设置，支付两个待机成员后只提高此曲分数，并重发第三名成员有真实费用的登场能力', () => {
    const waiting = [extraRiko, extraMari, extraYoshiko].map((card) => card.instanceId);
    const deckTop = member('deck-top');
    const deckTail = member('deck-tail');
    const deck = [deckTop, deckTail].map((card) => card.instanceId);
    const game = stage(
      hand(
        gameWith([
          song,
          otherLive,
          mari,
          riko,
          yoshiko,
          extraMari,
          extraRiko,
          extraYoshiko,
          deckTop,
          deckTail,
        ]),
        [song]
      ),
      [riko, yoshiko, mari]
    );
    const session = sessionFor({
      ...updatePlayer(liveZone(game, otherLive), P1, (player) => ({
        ...player,
        waitingRoom: { ...player.waitingRoom, cardIds: waiting },
        mainDeck: { ...player.mainDeck, cardIds: deck },
      })),
      isStarted: true,
      turnCount: 2,
      currentPhase: GamePhase.LIVE_SET_PHASE,
      currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
    });
    expect(session.manualOperationMode).toBe('RULES');
    execute(session, createSetLiveCardCommand(P1, song.instanceId, true));
    execute(session, createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
    execute(session, createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
    expect(session.state!.activeEffect).toMatchObject({
      abilityId: ABILITY,
      selectableCardIds: [riko.instanceId, yoshiko.instanceId, mari.instanceId],
      confirmSelectionLabel: '变为待机状态',
    });

    selectCards(session, riko.instanceId, yoshiko.instanceId);
    const afterWait = session.state!;
    expect(afterWait.players[0].memberSlots.cardStates.get(riko.instanceId)?.orientation).toBe(
      OrientationState.WAITING
    );
    expect(afterWait.players[0].memberSlots.cardStates.get(yoshiko.instanceId)?.orientation).toBe(
      OrientationState.WAITING
    );
    expect(afterWait.players[0].memberSlots.cardStates.get(mari.instanceId)?.orientation).toBe(
      OrientationState.ACTIVE
    );
    expect(waitEvents(afterWait)).toHaveLength(2);
    expect(payments(afterWait, ABILITY)).toHaveLength(1);
    expect(getLiveZoneCardEffectiveScores(afterWait, P1)).toEqual(
      expect.arrayContaining([
        { cardId: song.instanceId, printedScore: 8, scoreModifier: 1, effectiveScore: 9 },
        {
          cardId: otherLive.instanceId,
          printedScore: otherLive.data.score,
          scoreModifier: 0,
          effectiveScore: otherLive.data.score,
        },
      ])
    );
    expect(afterWait.activeEffect?.selectableCardIds).toEqual([mari.instanceId]);
    select(session, mari.instanceId);
    expect(session.state!.delegatedAbilitySequence).toMatchObject({
      parentAbilityId: ABILITY,
      resolvedAbilityIds: [MARI],
    });
    expect(session.state!.activeEffect).toMatchObject({
      sourceCardId: mari.instanceId,
      abilityId: MARI,
      selectableCardIds: waiting,
      confirmSelectionLabel: '支付费用',
    });
    const selected = [extraYoshiko.instanceId, extraMari.instanceId, extraRiko.instanceId];
    selectCards(session, ...selected);
    expect(session.state!.activeEffect?.stepId).toBe(PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(waiting);
    expect(payments(session.state!, MARI)).toHaveLength(0);

    confirmPublicSelectionIfNeeded(session);
    const finished = session.state!;
    expect(finished.players[0].mainDeck.cardIds.slice(-3)).toEqual(selected);
    expect(finished.players[0].waitingRoom.cardIds).toEqual([]);
    expect(payments(finished, MARI)).toHaveLength(1);
    expect(payments(finished, ABILITY)).toHaveLength(1);
    expect(waitEvents(finished)).toHaveLength(2);
    expect(
      finished.eventLog.some((entry) => entry.event.eventType === TriggerCondition.ON_ENTER_STAGE)
    ).toBe(false);
    expect(finished.activeEffect).toBeNull();
    expect(finished.delegatedAbilitySequence).toBeNull();
  });

  it('拒绝不同语言写法的同名成本，合法支付后的无目标不撤销待机或分数', () => {
    const game = stage(liveZone(gameWith([song, riko, duplicateRiko, yoshiko]), song), [
      riko,
      duplicateRiko,
      yoshiko,
    ]);
    const session = sessionFor(start(game, song, ABILITY));
    expect(confirm(session, P1, [riko.instanceId, duplicateRiko.instanceId]).success).toBe(false);
    expect(payments(session.state!, ABILITY)).toEqual([]);
    expect(waitEvents(session.state!)).toEqual([]);

    selectCards(session, riko.instanceId, yoshiko.instanceId);
    expect(payments(session.state!, ABILITY)).toHaveLength(1);
    expect(waitEvents(session.state!)).toHaveLength(2);
    expect(getLiveCardScoreModifier(session.state!.liveResolution, song.instanceId)).toBe(1);
    expect(session.state!.activeEffect).toBeNull();
  });

  it('允许分别放弃本曲待机费用和已支付后的登场能力', () => {
    const game = stage(liveZone(gameWith([song, mari, riko]), song), [mari, riko]);
    const declineCost = sessionFor(start(game, song, ABILITY));
    select(declineCost);
    expect(payments(declineCost.state!, ABILITY)).toEqual([]);
    expect(waitEvents(declineCost.state!)).toEqual([]);
    expect(getLiveCardScoreModifier(declineCost.state!.liveResolution, song.instanceId)).toBe(0);

    const declineChild = sessionFor(start(game, song, ABILITY));
    selectCards(declineChild, mari.instanceId, riko.instanceId);
    expect(declineChild.state!.activeEffect?.selectableCardIds).toEqual([mari.instanceId]);
    select(declineChild);
    expect(payments(declineChild.state!, ABILITY)).toHaveLength(1);
    expect(getLiveCardScoreModifier(declineChild.state!.liveResolution, song.instanceId)).toBe(1);
    expect(declineChild.state!.activeEffect).toBeNull();
  });

  it('LIVE离开后继续重发舞台成员的登场能力，但不借用历史休息室登场事实', () => {
    const oldRiko = member('PL!S-bp6-011-N', 'old-riko', P1, { ...guilty, name: '桜内梨子' });
    const base = stage(liveZone(gameWith([song, oldRiko, yoshiko]), song), [oldRiko, yoshiko]);
    const game = emitGameEvent(
      base,
      createEnterStageEvent(oldRiko.instanceId, ZoneType.WAITING_ROOM, SlotPosition.LEFT, P1, P1)
    );
    const session = sessionFor(start(game, song, ABILITY));
    selectCards(session, oldRiko.instanceId, yoshiko.instanceId);
    setState(
      session,
      updatePlayer(session.state!, P1, (player) => ({
        ...player,
        liveZone: { ...player.liveZone, cardIds: [] },
      }))
    );
    select(session, oldRiko.instanceId);
    const finished = session.state!;
    expect(finished.actionHistory).toContainEqual(
      expect.objectContaining({
        type: 'RESOLVE_ABILITY',
        payload: expect.objectContaining({
          abilityId: ABILITY,
          step: 'START_DELEGATED_ON_ENTER_SEQUENCE',
          delegatedAbilityIds: [OLD_RIKO],
        }),
      })
    );
    expect(
      finished.eventLog.filter((entry) => entry.event.eventType === TriggerCondition.ON_ENTER_STAGE)
    ).toHaveLength(1);
    expect(finished.players[0].hand.cardIds).toEqual([]);
    expect(finished.activeEffect).toBeNull();
    expect(finished.delegatedAbilitySequence).toBeNull();
  });

  it('仅发动所选的一个登场能力，并在其结算后保留原来的顺序发动', () => {
    const secondSong = createCardInstance(song.data, P1, 'song-two');
    const base = stage(
      liveZone(liveZone(gameWith([song, secondSong, mari, riko]), song), secondSong),
      [mari, riko]
    );
    const withGrant = addTemporaryOnEnterAbilityGrant(base, {
      kind: 'ON_ENTER_ABILITY_GRANT',
      grantId: 'test-extra-on-enter',
      abilityId: OLD_RIKO,
      controllerId: P1,
      definitionSourceCardCode: 'PL!S-bp6-011-N',
      hostCardId: mari.instanceId,
      hostLifecycleId: getStageMemberLifecycleId(base, mari.instanceId),
    });
    const session = sessionFor(
      resolvePendingCardEffects({
        ...withGrant,
        pendingAbilities: [song, secondSong].map(({ instanceId }) => ({
          id: `pending:${instanceId}`,
          abilityId: ABILITY,
          sourceCardId: instanceId,
          controllerId: P1,
          mandatory: true,
          timingId: TriggerCondition.ON_LIVE_START,
          eventIds: [],
        })),
      }).gameState
    );
    execute(
      session,
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        true
      )
    );
    selectCards(session, mari.instanceId, riko.instanceId);
    select(session, mari.instanceId);
    expect(session.state!.activeEffect?.selectableOptions?.map(({ id }) => id)).toEqual([
      MARI,
      OLD_RIKO,
    ]);
    execute(
      session,
      createConfirmEffectStepCommand(
        P1,
        session.state!.activeEffect!.id,
        undefined,
        undefined,
        undefined,
        OLD_RIKO
      )
    );

    const finished = session.state!;
    const completion = finished.actionHistory.find(
      (action) => action.payload.step === 'DELEGATED_ABILITY_SEQUENCE_COMPLETE'
    );
    expect(completion?.payload.resolvedAbilityIds).toEqual([OLD_RIKO]);
    expect(payments(finished, MARI)).toHaveLength(0);
    expect(finished.pendingAbilities).toEqual([]);
    expect(finished.activeEffect).toBeNull();
  });
});
