import { describe, expect, it } from 'vitest';
import { S_PB2_041_LIVE_START_BOTTOM_AZALEA_MEMBER_REDUCE_GREEN_REQUIREMENT_ABILITY_ID as ABILITY } from '../../src/application/card-effects/ability-ids';
import { PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID } from '../../src/application/card-effects/runtime/public-card-selection-confirmation';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createSetLiveCardCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createCardInstance } from '../../src/domain/entities/card';
import { updatePlayer } from '../../src/domain/entities/game';
import { getLiveCardRequirementModifiers } from '../../src/domain/rules/live-modifiers';
import { GamePhase, HeartColor, SubPhase, TriggerCondition } from '../../src/shared/types/enums';
import {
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
import { confirmPublicSelectionIfNeeded } from '../helpers/public-card-selection-confirmation';

const song = createCardInstance(getDecember02LiveData('PL!S-pb2-041'), P1, 'song');
const kanan = createCardInstance(getDecember02MemberData('PL!S-pb2-030'), P1, 'kanan');
const dia = createCardInstance(getDecember02MemberData('PL!S-pb2-013'), P1, 'dia');
const chika = createCardInstance(getDecember02MemberData('PL!S-pb2-010'), P1, 'chika');

function execute(session: ReturnType<typeof sessionFor>, command: GameCommand) {
  const result = session.executeCommand(command);
  expect(result.success, result.error).toBe(true);
}

describe('PL!S-pb2-041 分数2「Amazing Travel DNA」', () => {
  it('从规则模式合法设置，展示后将费用20的休息室成员置底，只使此LIVE绿色需要减少5', () => {
    const otherLive = live('another-song');
    const highCost = member('high-cost-azalea', 'high-cost', P1, { unitName: 'AZALEA', cost: 21 });
    const liveAzalea = live('waiting-azalea-live', 'waiting-azalea-live', { unitName: 'AZALEA' });
    const deckTop = member('deck-top');
    const deckTail = member('deck-tail');
    const game = stage(
      hand(
        gameWith([song, otherLive, kanan, dia, chika, highCost, liveAzalea, deckTop, deckTail]),
        [song]
      ),
      [kanan]
    );
    const session = sessionFor({
      ...updatePlayer(liveZone(game, otherLive), P1, (player) => ({
        ...player,
        waitingRoom: {
          ...player.waitingRoom,
          cardIds: [dia, chika, highCost, liveAzalea].map((card) => card.instanceId),
        },
        mainDeck: { ...player.mainDeck, cardIds: [deckTop.instanceId, deckTail.instanceId] },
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
      selectableCardIds: [dia.instanceId],
      confirmSelectionLabel: '放置于卡组底',
      skipSelectionLabel: '不放置',
    });
    execute(
      session,
      createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, dia.instanceId)
    );
    expect(session.state!.activeEffect).toMatchObject({
      stepId: PUBLIC_CARD_SELECTION_CONFIRMATION_STEP_ID,
      revealedCardIds: [dia.instanceId],
    });
    expect(session.state!.players[0].waitingRoom.cardIds).toContain(dia.instanceId);
    expect(getLiveCardRequirementModifiers(session.state!.liveResolution, song.instanceId)).toEqual(
      []
    );

    const beforePlacement = session.getCurrentPublicEventSeq();
    expect(
      session.getPublicEventsSince(0).some((e) => e.type === 'CardMovedPublic' && e.deckReturn)
    ).toBe(false);
    confirmPublicSelectionIfNeeded(session);
    const moves = session
      .getPublicEventsSince(beforePlacement)
      .filter((e) => e.type === 'CardMovedPublic' && e.deckReturn);
    expect(moves).toMatchObject([
      {
        deckReturn: {
          role: 'EFFECT',
          sourceCard: { cardCode: song.data.cardCode },
          sourceActionLabel: 'LIVE开始',
          destination: 'BOTTOM',
        },
      },
    ]);
    expect(session.state!.players[0].mainDeck.cardIds.at(-1)).toBe(dia.instanceId);
    expect(session.state!.players[0].waitingRoom.cardIds).not.toContain(dia.instanceId);
    expect(getLiveCardRequirementModifiers(session.state!.liveResolution, song.instanceId)).toEqual(
      [{ color: HeartColor.GREEN, countDelta: -5 }]
    );
    expect(
      getLiveCardRequirementModifiers(session.state!.liveResolution, otherLive.instanceId)
    ).toEqual([]);
    expect(
      session.state!.eventLog.filter(
        (entry) =>
          entry.event.eventType === TriggerCondition.ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK
      )
    ).toHaveLength(1);
  });

  it.each([
    { label: '空舞台', members: [], resting: [dia] },
    { label: '混合舞台', members: [kanan, chika], resting: [dia] },
    { label: '休息室无目标', members: [kanan], resting: [chika] },
  ])('$label 时无置底选项', ({ members, resting }) => {
    const game = stage(liveZone(gameWith([song, ...members, ...resting]), song), members);
    const initial = updatePlayer(game, P1, (player) => ({
      ...player,
      waitingRoom: { ...player.waitingRoom, cardIds: resting.map((card) => card.instanceId) },
    }));
    const session = sessionFor(start(initial, song, ABILITY));
    expect(session.state!.activeEffect?.selectableCardIds).toBeUndefined();
    if (session.state!.activeEffect) {
      execute(session, createConfirmEffectStepCommand(P1, session.state!.activeEffect.id));
    }
    expect(session.state!.pendingAbilities).toEqual([]);
    expect(session.state!.players[0].waitingRoom).toEqual(initial.players[0].waitingRoom);
    expect(getLiveCardRequirementModifiers(session.state!.liveResolution, song.instanceId)).toEqual(
      []
    );
  });

  it('允许放弃置底，公开期间成员离开休息室时取消移动和减费', () => {
    const game = updatePlayer(
      stage(liveZone(gameWith([song, kanan, dia]), song), [kanan]),
      P1,
      (player) => ({ ...player, waitingRoom: { ...player.waitingRoom, cardIds: [dia.instanceId] } })
    );
    const skip = sessionFor(start(game, song, ABILITY));
    execute(skip, createConfirmEffectStepCommand(P1, skip.state!.activeEffect!.id));
    expect(skip.state!.players[0].waitingRoom.cardIds).toEqual([dia.instanceId]);
    expect(skip.state!.activeEffect).toBeNull();

    const stale = sessionFor(start(game, song, ABILITY));
    execute(
      stale,
      createConfirmEffectStepCommand(P1, stale.state!.activeEffect!.id, dia.instanceId)
    );
    setState(
      stale,
      updatePlayer(stale.state!, P1, (player) => ({
        ...player,
        waitingRoom: { ...player.waitingRoom, cardIds: [] },
      }))
    );
    confirmPublicSelectionIfNeeded(stale);
    expect(stale.state!.activeEffect).toBeNull();
    expect(stale.state!.players[0].mainDeck.cardIds).toEqual([]);
    expect(getLiveCardRequirementModifiers(stale.state!.liveResolution, song.instanceId)).toEqual(
      []
    );
  });
});
