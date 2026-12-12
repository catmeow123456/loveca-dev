import { expect, it } from 'vitest';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { getActivatedAbilityUiConfigs } from '../../src/application/card-effects/runtime/activated-ability-ui';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createEndPhaseCommand,
  createPlayMemberToSlotCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { createCardInstance, isMemberCardData } from '../../src/domain/entities/card';
import { updatePlayer } from '../../src/domain/entities/game';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import {
  getLiveCardScoreModifier,
  getLiveCardRequirementModifiers,
  getMemberEffectiveBladeCount,
} from '../../src/domain/rules/live-modifiers';
import {
  CardType,
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SlotPosition,
  SubPhase,
  TriggerCondition,
} from '../../src/shared/types/enums';
import { getBaseCardCode, VALID_RARITIES } from '../../src/shared/utils/card-code';
import { december5Prints, getPb2CardDefinition } from '../fixtures/s-pb2-dec05';
import { gameWith, hand, stage, P1, P2 } from '../helpers/modifier-workflow-fixtures';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const timingFor = new Map([
  ['【自動】', ['AUTO', 'ON_CHEER']],
  ['【登場】', ['ON_ENTER', 'ON_ENTER_STAGE']],
  ['【ライブ開始時】', ['LIVE_START', 'ON_LIVE_START']],
  ['【ライブ成功時】', ['LIVE_SUCCESS', 'ON_LIVE_SUCCESS']],
]);

it.each(december5Prints)(
  'registers precisely the exported paragraphs for $cardCode across rarities',
  (card) => {
    const base = getBaseCardCode(card.cardCode);
    const chinese = card.cardTextCn?.split('\n\n') ?? [];
    const japanese = card.cardTextJp?.split('\n\n') ?? [];
    expect(japanese).toHaveLength(chinese.length);
    const defs = getCardAbilityDefinitionsForCardCode(card.cardCode);
    expect(defs).toHaveLength(chinese.length);
    expect(new Set(defs.map((d) => d.abilityId)).size).toBe(defs.length);
    for (const [i, text] of chinese.entries()) {
      const timing = timingFor.get(japanese[i].match(/^【[^】]+】/)![0]);
      expect(timing).toBeDefined();
      const [category, triggerCondition] = timing!;
      const sourceZone =
        category === 'ON_ENTER'
          ? 'PLAYED_MEMBER'
          : card.cardType === CardType.LIVE
            ? 'LIVE_CARD'
            : 'STAGE_MEMBER';
      expect(defs.find((d) => d.effectText === text)).toMatchObject({
        category,
        triggerCondition,
        sourceZone,
        baseCardCodes: expect.arrayContaining([base]),
        implemented: true,
        queued: true,
      });
    }
    for (const code of [base, ...VALID_RARITIES.map((r) => `${base}-${r}`), `${base}-P＋`]) {
      expect(getCardAbilityDefinitionsForCardCode(code)).toEqual(defs);
      expect(getActivatedAbilityUiConfigs(code)).toEqual([]);
    }
  }
);

it.each(december5Prints.filter(isMemberCardData))(
  'charges the printed cost of $cardCode in RULES mode',
  (member) => {
    expectMemberPlayAtPrintedCost(member);
  }
);

it('resolves both You members and Braveheart Coaster together from paid play through LIVE success', () => {
  const card = (suffix: string, id: string, owner = P1) =>
    createCardInstance(getPb2CardDefinition(`PL!S-pb2-${suffix}`), owner, id);
  const cheerYou = card('005-R', 'cheer-you');
  const bladeYou = card('023-N', 'blade-you');
  const song = card('040-L', 'song');
  const filler = ['031-N', '009-PP', '018-R', '020-N', '023-N', '005-R'];
  const ownHand = filler.slice(0, 5).map((s, i) => card(s, `own-hand-${i}`));
  const otherHand = filler.map((s, i) => card(s, `other-hand-${i}`, P2));
  const deck = [
    '009-PP',
    '040-L',
    '005-R',
    '031-N',
    '009-PP',
    '020-N',
    '018-R',
    '031-N',
    '023-N',
    '020-N',
    '005-R',
    '018-R',
    '023-N',
    '009-PP',
  ].map((s, i) => card(s, `deck-${i}`));
  const ownEnergy = Array.from({ length: 9 }, (_, i) => card('E14-LLE', `own-energy-${i}`));
  const otherEnergy = Array.from({ length: 6 }, (_, i) => card('E14-LLE', `other-energy-${i}`, P2));
  const otherDeck = [card('020-N', 'other-draw', P2), card('009-PP', 'other-deck', P2)];
  let game = gameWith([
    cheerYou,
    bladeYou,
    song,
    ...ownHand,
    ...otherHand,
    ...deck,
    ...otherDeck,
    ...ownEnergy,
    ...otherEnergy,
  ]);
  game = stage(hand(hand(game, [bladeYou, song, ...ownHand]), otherHand, P2), [cheerYou]);
  for (const [owner, cards, energy] of [
    [P1, deck, ownEnergy],
    [P2, otherDeck, otherEnergy],
  ] as const) {
    game = updatePlayer(game, owner, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: cards.map((c) => c.instanceId) },
      energyZone: energy.reduce(
        (zone, c) => addCardToStatefulZone(zone, c.instanceId),
        p.energyZone
      ),
    }));
  }
  const session = createGameSession();
  session.restoreRuntimeState({
    authorityState: {
      ...game,
      isStarted: true,
      turnCount: 2,
      currentPhase: GamePhase.MAIN_PHASE,
      currentSubPhase: SubPhase.NONE,
    },
    currentPublicSeq: 0,
  });
  const execute = (command: GameCommand) => {
    const res = session.executeCommand(command);
    expect(res.success, res.error).toBe(true);
  };
  expect(session.manualOperationMode).toBe('RULES');
  execute(createPlayMemberToSlotCommand(P1, bladeYou.instanceId, SlotPosition.CENTER));
  expect(
    [...session.state!.players[0].energyZone.cardStates.values()].filter(
      (s) => s.orientation === OrientationState.WAITING
    )
  ).toHaveLength(9);
  execute(createEndPhaseCommand(P1));
  execute(createEndPhaseCommand(P2));
  execute(createSetLiveCardCommand(P1, song.instanceId, true));
  expect(session.state!.players[0].liveZone.cardStates.get(song.instanceId)?.face).toBe(
    FaceState.FACE_DOWN
  );
  execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  expect(session.state!.activeEffect?.canResolveInOrder).toBe(true);
  execute(
    createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, undefined, undefined, true)
  );
  expect(getMemberEffectiveBladeCount(session.state!, P1, bladeYou.instanceId)).toBe(4);
  expect(getLiveCardScoreModifier(session.state!.liveResolution, song.instanceId)).toBe(2);
  expect(getLiveCardRequirementModifiers(session.state!.liveResolution, song.instanceId)).toEqual([
    { color: HeartColor.RED, countDelta: 2 },
  ]);
  execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
  expect(session.state!.liveResolution.firstPlayerCheerCardIds).toEqual(
    deck.slice(1, 10).map((c) => c.instanceId)
  );
  expect(session.state!.activeEffect?.sourceCardId).toBe(cheerYou.instanceId);
  execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id));
  expect(session.state!.liveResolution.firstPlayerCheerCardIds).toEqual(
    deck.slice(1, 12).map((c) => c.instanceId)
  );
  execute(createSubmitJudgmentCommand(P1, new Map()));
  execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
  expect(session.state!.liveResolution.liveResults.get(song.instanceId)).toBe(true);
  expect(session.state!.liveResolution.playerScores.get(P1)).toBe(4);
  expect(session.state!.activeEffect?.sourceCardId).toBe(cheerYou.instanceId);
  execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id));
  expect(session.state!.players[0].hand.cardIds).toContain(deck[12].instanceId);
  expect(
    session.state!.eventLog.filter((e) => e.event.eventType === TriggerCondition.ON_CHEER)
  ).toHaveLength(2);
});
