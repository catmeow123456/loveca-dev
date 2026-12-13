import { describe, expect, it } from 'vitest';
import {
  S_PB2_012_ON_ENTER_RECOVER_LOW_COST_MEMBER_ABILITY_ID as ENTER,
  S_PB2_012_LIVE_SUCCESS_THREE_DISTINCT_AZALEA_PLACE_ENERGY_ABILITY_ID as SUCCESS,
} from '../../src/application/card-effects/ability-ids';
import {
  createAutoAdvancePublicCardSelectionCommand,
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createEndPhaseCommand,
  createPlayMemberToSlotCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { createCardInstance, type CardInstance } from '../../src/domain/entities/card';
import { updatePlayer } from '../../src/domain/entities/game';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import {
  CardType,
  GamePhase,
  OrientationState,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { getPb2CardDefinition } from '../fixtures/s-pb2-dec12';
import { gameWith, hand, member, P1, P2, stage } from '../helpers/modifier-workflow-fixtures';

const kanan = createCardInstance(getPb2CardDefinition('PL!S-pb2-012-R'), P1, 'kanan');
const maru = createCardInstance(getPb2CardDefinition('PL!S-pb2-025-N'), P1, 'maru');
const dia = member('dia', 'dia', P1, { name: '黑泽黛雅', unitName: 'AZALEA', blade: 0 });
const song = createCardInstance(getPb2CardDefinition('PL!S-pb2-037-L'), P1, 'song');
const target = createCardInstance(getPb2CardDefinition('PL!S-pb2-029-N'), P1, 'target');
const expensive = member('expensive', 'expensive', P1, { cost: 3 });
const waitingLive = createCardInstance(song.data, P1, 'waiting-live');

function setup(waiting: CardInstance[] = [], partner: CardInstance = dia, hasEnergy = true) {
  const energy = Array.from({ length: 13 }, (_, index) =>
    createCardInstance(
      { cardType: CardType.ENERGY, cardCode: 'energy', name: '能量' },
      P1,
      'e' + index
    )
  );
  const deck = Array.from({ length: 10 }, (_, i) => member('deck-' + i));
  const foeDeck = [member('foe-draw', 'foe-draw', P2), member('foe-tail', 'foe-tail', P2)];
  const cards = [kanan, maru, partner, song, ...waiting, ...energy, ...deck, ...foeDeck];
  let game = stage(hand(gameWith(cards), [kanan, song]), [maru, partner]);
  game = updatePlayer(game, P1, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: deck.map((c) => c.instanceId) },
    waitingRoom: { ...p.waitingRoom, cardIds: waiting.map((c) => c.instanceId) },
    energyZone: energy
      .slice(0, 11)
      .reduce((z, c) => addCardToStatefulZone(z, c.instanceId), p.energyZone),
    energyDeck: { ...p.energyDeck, cardIds: hasEnergy ? ['e11', 'e12'] : [] },
  }));
  game = updatePlayer(game, P2, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: foeDeck.map((c) => c.instanceId) },
  }));
  let now = 5000;
  const session = createGameSession({ now: () => now });
  session.restoreRuntimeState({
    authorityState: { ...game, isStarted: true, turnCount: 2, currentPhase: GamePhase.MAIN_PHASE },
    currentPublicSeq: 0,
  });
  const execute = (command: GameCommand) => {
    const result = session.executeCommand(command);
    expect(result.success, result.error).toBe(true);
  };
  expect(session.manualOperationMode).toBe('RULES');
  execute(createPlayMemberToSlotCommand(P1, 'kanan', SlotPosition.RIGHT));
  return {
    session,
    execute,
    advanceTo: (time: number) => {
      now = time;
    },
  };
}

describe('PL!S-pb2-012 费用11「松浦果南」', () => {
  it('实际支付后强制回收一张费用2以下成员，展示结束时才进入手牌', () => {
    const { session, execute, advanceTo } = setup([target, expensive, waitingLive]);
    const effect = session.state!.activeEffect!;
    expect(effect).toMatchObject({
      abilityId: ENTER,
      selectableCardIds: ['target'],
      canSkipSelection: false,
    });
    for (const id of [null, 'expensive', 'waiting-live']) {
      expect(
        session.executeCommand(createConfirmEffectStepCommand(P1, effect.id, id)).success
      ).toBe(false);
    }
    execute(createConfirmEffectStepCommand(P1, effect.id, 'target'));
    const shown = session.state!.activeEffect!;
    expect(shown.revealedCardIds).toEqual(['target']);
    expect(session.state!.players[0].waitingRoom.cardIds).toContain('target');
    const deadline = shown.publicCardSelectionAutoAdvanceAt!;
    advanceTo(deadline);
    execute(createAutoAdvancePublicCardSelectionCommand(P2, shown.id, deadline));
    expect(session.state!.activeEffect).toBeNull();
    expect(session.state!.players[0].hand.cardIds).toEqual(['song', 'target']);
    expect(session.state!.players[0].waitingRoom.cardIds).toEqual(['expensive', 'waiting-live']);
    expect(
      session.state!.eventLog.filter(
        ({ event }) => event.eventType === TriggerCondition.ON_ENTER_HAND
      )
    ).toMatchObject([{ event: { fromZone: ZoneType.WAITING_ROOM, cardInstanceIds: ['target'] } }]);
  });

  it.each([
    [dia, true, true],
    [member('copy', 'copy', P1, { name: '国木田花丸', unitName: 'AZALEA' }), true, false],
    [
      member('fake', 'fake', P1, { name: '黑泽黛雅', unitName: 'Guilty Kiss', cardText: 'AZALEA' }),
      true,
      false,
    ],
    [dia, false, false],
    [member('duo', 'duo', P1, { name: '松浦果南&黒澤ダイヤ', unitName: '「AZALEA」' }), true, true],
  ] as const)(
    '无回收目标也能正常推进，LIVE成功后核对舞台姓名、UNIT和能量卡组 (%s, %s)',
    (partner, hasEnergy, places) => {
      const { session, execute } = setup([expensive], partner, hasEnergy);
      expect(session.state!.activeEffect).toBeNull();
      expect(session.state!.players[0].hand.cardIds).toEqual(['song']);
      execute(createEndPhaseCommand(P1));
      execute(createEndPhaseCommand(P2));
      execute(createSetLiveCardCommand(P1, 'song', true));
      execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
      execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
      execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id));
      execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
      execute(createSubmitJudgmentCommand(P1, new Map()));
      expect(session.state!.liveResolution.liveResults.get('song')).toBe(true);
      execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
      const success = session.state!.activeEffect!;
      const beforePlacement = session.getCurrentPublicEventSeq();
      expect(success.abilityId).toBe(SUCCESS);
      expect(success.effectText).toContain(places ? '放置1张待机能量' : '不放置能量');
      expect(session.state!.players[0].energyZone.cardIds).not.toContain('e11');
      execute(createConfirmEffectStepCommand(P1, success.id));
      const done = session.state!;
      expect(done.activeEffect).toBeNull();
      expect(done.pendingAbilities).toHaveLength(0);
      expect(done.players[0].energyDeck.cardIds).toEqual(
        !hasEnergy ? [] : places ? ['e12'] : ['e11', 'e12']
      );
      const events = done.eventLog.filter(
        ({ event }) => event.eventType === TriggerCondition.ON_ENERGY_PLACED_BY_CARD_EFFECT
      );
      const placements = session
        .getPublicEventsSince(beforePlacement)
        .flatMap((event) =>
          event.type === 'CardMovedPublic' && event.energyPlacement ? [event.energyPlacement] : []
        );
      expect(placements).toEqual(
        places
          ? [
              {
                sourceCard: { publicObjectId: 'obj_kanan', cardCode: kanan.data.cardCode },
                sourceActionLabel: 'LIVE成功',
                controllerSeat: 'FIRST',
                orientation: OrientationState.WAITING,
              },
            ]
          : []
      );
      if (places) {
        expect(done.players[0].energyZone.cardStates.get('e11')?.orientation).toBe(
          OrientationState.WAITING
        );
        expect(events).toMatchObject([
          {
            event: {
              targetPlayerId: P1,
              placedEnergyCardIds: ['e11'],
              orientation: OrientationState.WAITING,
              cause: { abilityId: SUCCESS, sourceCardId: 'kanan' },
            },
          },
        ]);
      } else expect(events).toEqual([]);
    }
  );
});
