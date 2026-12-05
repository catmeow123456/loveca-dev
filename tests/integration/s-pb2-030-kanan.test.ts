import { describe, expect, it } from 'vitest';
import { enqueueTriggeredCardEffects } from '../../src/application/card-effect-runner';
import { S_PB2_030_ACTIVATED_PAY_ENERGY_GAIN_GREEN_HEARTS_ABILITY_ID as ABILITY } from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { playMemberFromZoneToEmptySlot } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { returnStageMemberToHandAndEnqueueTriggers } from '../../src/application/card-effects/runtime/return-stage-member-to-hand';
import {
  createActivateAbilityCommand,
  createConfirmEffectStepCommand,
} from '../../src/application/game-commands';
import { createCardInstance } from '../../src/domain/entities/card';
import { updatePlayer, type GameState } from '../../src/domain/entities/game';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import {
  getMemberEffectiveHeartIcons,
  getMemberOriginalHeartIcons,
} from '../../src/domain/rules/live-modifiers';
import {
  CardType,
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
  ZoneType,
} from '../../src/shared/types/enums';
import { getDecember02MemberData } from '../helpers/december-02-draft-effects';
import { gameWith, P1, P2, sessionFor, stage } from '../helpers/modifier-workflow-fixtures';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const BASE = 'PL!S-pb2-030';
const SOURCE = 'kanan';
const TEXT = '【起动】【１回合１次】[E]：LIVE结束时为止，获得[緑ハート][緑ハート]。';
const printed = getDecember02MemberData(BASE);

function setup(activeEnergyCount: number, marked = false) {
  const kanan = createCardInstance(printed, P1, SOURCE);
  const energies = ['e0', 'e1'].map((id) =>
    createCardInstance({ cardCode: id, name: id, cardType: CardType.ENERGY }, P1, id)
  );
  const game = updatePlayer(stage(gameWith([kanan, ...energies]), [kanan]), P1, (player) => ({
    ...player,
    energyZone: energies.reduce(
      (zone, card, index) =>
        addCardToStatefulZone(zone, card.instanceId, {
          face: FaceState.FACE_UP,
          orientation:
            index < activeEnergyCount ? OrientationState.ACTIVE : OrientationState.WAITING,
        }),
      player.energyZone
    ),
  }));
  return {
    ...game,
    currentPhase: GamePhase.MAIN_PHASE,
    isStarted: true,
    turnCount: 2,
    energyActivePhaseSkips: marked
      ? [{ playerId: P1, energyCardId: 'e1', sourceCardId: 'other', abilityId: 'marker' }]
      : [],
  };
}

const activate = createActivateAbilityCommand(P1, SOURCE, ABILITY);
function payments(game: GameState) {
  return game.actionHistory
    .filter((action) => action.type === 'PAY_COST' && action.payload.abilityId === ABILITY)
    .map((action) => action.payload.energyCardIds);
}
function uses(game: GameState) {
  return game.actionHistory.filter(
    (action) => action.payload.abilityId === ABILITY && action.payload.step === 'ABILITY_USE'
  );
}
function greenHearts(game: GameState) {
  return getMemberEffectiveHeartIcons(game, P1, SOURCE)
    .filter(({ color }) => color === HeartColor.GREEN)
    .reduce((total, { count }) => total + count, 0);
}

describe('PL!S-pb2-030 费用17「松浦果南」', () => {
  it('完整段落同时用于定义和起动提示，并能按原费用登场', () => {
    expect(getCardAbilityDefinitionsForCardCode(`${BASE}-UNSEEN`)).toEqual([
      expect.objectContaining({
        abilityId: ABILITY,
        effectText: TEXT,
        perTurnLimit: 1,
        activatedUi: expect.objectContaining({ text: TEXT }),
      }),
    ]);
    expectMemberPlayAtPrintedCost(printed);
  });

  it('普通支付横置一张能量，增加两个有效绿心并消耗本回合次数', () => {
    const state = setup(2);
    const session = sessionFor(state);
    expect(session.executeCommand(activate).success).toBe(true);
    const done = session.state!;
    expect(done.players[0].energyZone.cardStates.get('e0')?.orientation).toBe(
      OrientationState.WAITING
    );
    expect(payments(done)).toEqual([['e0']]);
    expect(uses(done)).toHaveLength(1);
    expect(greenHearts(done)).toBe(greenHearts(state) + 2);
    expect(getMemberOriginalHeartIcons(done, P1, SOURCE)).toEqual(printed.hearts);
    expect(session.executeCommand(activate).success).toBe(false);
    const left = returnStageMemberToHandAndEnqueueTriggers(
      done,
      P1,
      SOURCE,
      enqueueTriggeredCardEffects
    )!.gameState;
    expect(left.liveResolution.liveModifiers).toEqual([]);
    const reentered = playMemberFromZoneToEmptySlot(left, P1, {
      cardId: SOURCE,
      sourceZone: ZoneType.HAND,
      toSlot: SlotPosition.RIGHT,
    })!.gameState;
    const next = sessionFor(reentered);
    expect(next.executeCommand(activate).success).toBe(true);
    expect(payments(next.state!)).toEqual([['e0'], ['e1']]);
    expect(greenHearts(next.state!)).toBe(greenHearts(state) + 2);
  });

  it('特殊能量窗口选定实际支付对象前不付款、不消耗次数，不能从对方提交', () => {
    const initial = setup(2, true);
    const session = sessionFor(initial);
    expect(session.executeCommand(activate).success).toBe(true);
    const pending = session.state!.activeEffect!;
    expect(pending).toMatchObject({
      stepId: 'COMMON_ENERGY_OPERATION_SELECTION',
      stepText: '请选择用于支付[E]的活跃能量卡。',
      selectableCardIds: ['e0', 'e1'],
      confirmSelectionLabel: '支付费用',
    });
    for (const [id, player] of [
      ['absent', P1],
      [null, P1],
      ['e1', P2],
    ] as const) {
      expect(
        session.executeCommand(createConfirmEffectStepCommand(player, pending.id, id)).success
      ).toBe(false);
    }
    expect(payments(session.state!)).toEqual([]);
    expect(uses(session.state!)).toEqual([]);
    expect(greenHearts(session.state!)).toBe(greenHearts(initial));

    expect(session.undoLastStep().success).toBe(true);
    expect(session.state!.activeEffect).toBeNull();
    expect(session.executeCommand(activate).success).toBe(true);
    const effectId = session.state!.activeEffect!.id;
    expect(session.executeCommand(createConfirmEffectStepCommand(P1, effectId, 'e1')).success).toBe(
      true
    );
    expect(payments(session.state!)).toEqual([['e1']]);
    expect(uses(session.state!)).toHaveLength(1);
    expect(greenHearts(session.state!)).toBe(greenHearts(initial) + 2);
    expect(session.state!.players[0].energyZone.cardStates.get('e0')?.orientation).toBe(
      OrientationState.ACTIVE
    );
    expect(session.state!.players[0].energyZone.cardStates.get('e1')?.orientation).toBe(
      OrientationState.WAITING
    );
  });

  it('能量不足不能发动，旧的支付窗口不会给重新登场的卡片付款或获得绿心', () => {
    const emptySession = sessionFor(setup(0));
    expect(emptySession.executeCommand(activate).success).toBe(false);
    expect(payments(emptySession.state!)).toEqual([]);

    const initial = setup(2, true);
    const session = sessionFor(initial);
    expect(session.executeCommand(activate).success).toBe(true);
    const effectId = session.state!.activeEffect!.id;
    const left = returnStageMemberToHandAndEnqueueTriggers(
      session.state!,
      P1,
      SOURCE,
      enqueueTriggeredCardEffects
    )!.gameState;
    const reentered = playMemberFromZoneToEmptySlot(left, P1, {
      cardId: SOURCE,
      sourceZone: ZoneType.HAND,
      toSlot: SlotPosition.CENTER,
    })!.gameState;
    const resumed = sessionFor(reentered);
    expect(resumed.executeCommand(createConfirmEffectStepCommand(P1, effectId, 'e1')).success).toBe(
      true
    );
    expect(resumed.state!.activeEffect).toBeNull();
    expect(payments(resumed.state!)).toEqual([]);
    expect(uses(resumed.state!)).toEqual([]);
    expect(greenHearts(resumed.state!)).toBe(greenHearts(initial));
  });
});
