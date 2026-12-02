import { describe, expect, it } from 'vitest';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { getActivatedAbilityUiConfigs } from '../../src/application/card-effects/runtime/activated-ability-ui';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createCardInstance } from '../../src/domain/entities/card';
import { updatePlayer } from '../../src/domain/entities/game';
import {
  getLiveCardRequirementModifiers,
  getLiveCardScoreModifier,
  getMemberEffectiveBladeCount,
} from '../../src/domain/rules/live-modifiers';
import {
  CardType,
  FaceState,
  GamePhase,
  HeartColor,
  OrientationState,
  SubPhase,
  TriggerCondition,
} from '../../src/shared/types/enums';
import { getBaseCardCode, VALID_RARITIES } from '../../src/shared/utils/card-code';
import prints from '../fixtures/december-02-draft-effects.json';
import {
  getDecember02LiveData,
  getDecember02MemberData,
} from '../helpers/december-02-draft-effects';
import { gameWith, hand, P1, P2, sessionFor, stage } from '../helpers/modifier-workflow-fixtures';
import { confirmPublicSelectionIfNeeded } from '../helpers/public-card-selection-confirmation';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

describe.each(prints)('$cardCode $nameCn', (print) => {
  it('registers the complete exported paragraphs at their printed timings for every rarity', () => {
    const base = getBaseCardCode(print.cardCode);
    const paragraphs = print.cardTextCn.split('\n\n');
    const japanese = print.cardTextJp.split('\n\n');
    const timings = new Map([
      ['【常時】', ['CONTINUOUS', base === 'PL!S-pb2-013' ? 'HAND' : 'STAGE_MEMBER', undefined]],
      ['【起動】', ['ACTIVATED', 'STAGE_MEMBER', undefined]],
      ['【登場】', ['ON_ENTER', 'PLAYED_MEMBER', 'ON_ENTER_STAGE']],
      ['【ライブ開始時】', ['LIVE_START', 'LIVE_CARD', 'ON_LIVE_START']],
      ['【ライブ成功時】', ['LIVE_SUCCESS', 'STAGE_MEMBER', 'ON_LIVE_SUCCESS']],
    ]);
    expect(paragraphs).toHaveLength(japanese.length);
    for (const code of [
      base,
      ...VALID_RARITIES.map((rarity) => `${base}-${rarity}`),
      `${base}-P＋`,
    ]) {
      const definitions = getCardAbilityDefinitionsForCardCode(code);
      expect(definitions).toHaveLength(paragraphs.length);
      expect(new Set(definitions.map((d) => d.abilityId)).size).toBe(paragraphs.length);
      paragraphs.forEach((paragraph, index) => {
        const jp = japanese[index]!;
        const timing = timings.get(jp.slice(0, jp.indexOf('】') + 1));
        expect(timing).toBeDefined();
        const definition = definitions.find((d) => d.effectText === paragraph);
        expect(definition?.implemented).toBe(true);
        expect(definition?.baseCardCodes).toContain(base);
        expect([
          definition?.category,
          definition?.sourceZone,
          definition?.triggerCondition,
        ]).toEqual(timing);
        expect(definition?.queued).toBe(timing![2] !== undefined);
      });
      expect(getActivatedAbilityUiConfigs(code).map((ui) => ui.text)).toEqual(
        paragraphs.filter((paragraph) => paragraph.startsWith('【起动】'))
      );
    }
  });
});

it.each(prints.filter((print) => print.cardType === CardType.MEMBER))(
  'charges the undiscounted cost for $cardCode through the RULES play command',
  (print) => expectMemberPlayAtPrintedCost(getDecember02MemberData(print.cardCode))
);

it.each([
  ['PL!S-pb2-041', ['PL!S-pb2-030']],
  ['PL!S-pb2-042', ['PL!S-pb2-008', 'PL!S-pb2-011']],
] as const)('resolves %s after a legal face-down LIVE set and reveal', (code, stageCodes) => {
  const song = createCardInstance(getDecember02LiveData(code), P1, 'song');
  const members = stageCodes.map((base) =>
    createCardInstance(getDecember02MemberData(base), P1, base)
  );
  const dia = getDecember02MemberData('PL!S-pb2-013');
  const waiting = createCardInstance(dia, P1, 'waiting');
  const opponent = createCardInstance(dia, P2, 'opponent');
  const deck = Array.from({ length: 10 }, (_, n) => createCardInstance(dia, P1, `deck-${n}`));
  const initial = stage(
    stage(hand(gameWith([song, ...members, opponent, waiting, ...deck]), [song]), members),
    [opponent],
    P2
  );
  const session = sessionFor({
    ...updatePlayer(initial, P1, (player) => ({
      ...player,
      mainDeck: { ...player.mainDeck, cardIds: deck.map((c) => c.instanceId) },
      waitingRoom: { ...player.waitingRoom, cardIds: [waiting.instanceId] },
    })),
    isStarted: true,
    turnCount: 2,
    currentPhase: GamePhase.LIVE_SET_PHASE,
    currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
  });
  const execute = (command: GameCommand) => {
    const result = session.executeCommand(command);
    expect(result.success, result.error).toBe(true);
  };
  expect(session.manualOperationMode).toBe('RULES');
  expect(session.executeCommand(createSetLiveCardCommand(P1, song.instanceId, false)).success).toBe(
    false
  );
  execute(createSetLiveCardCommand(P1, song.instanceId, true));
  expect(session.state!.players[0].liveZone.cardStates.get(song.instanceId)?.face).toBe(
    FaceState.FACE_DOWN
  );
  execute(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
  execute(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
  expect(session.state!.players[0].liveZone.cardStates.get(song.instanceId)?.face).toBe(
    FaceState.FACE_UP
  );
  expect(
    session.state!.eventLog.filter((e) => e.event.eventType === TriggerCondition.ON_LIVE_START)
  ).toHaveLength(1);
  expect(session.state!.activeEffect).toMatchObject({
    sourceCardId: song.instanceId,
    abilityId: getCardAbilityDefinitionsForCardCode(code)[0]!.abilityId,
    awaitingPlayerId: P1,
  });
  const effectId = session.state!.activeEffect!.id;
  if (code === 'PL!S-pb2-041') {
    execute(createConfirmEffectStepCommand(P1, effectId, waiting.instanceId));
    confirmPublicSelectionIfNeeded(session);
    expect(session.state!.players[0].mainDeck.cardIds.at(-1)).toBe(waiting.instanceId);
    expect(getLiveCardRequirementModifiers(session.state!.liveResolution, song.instanceId)).toEqual(
      [{ color: HeartColor.GREEN, countDelta: -5 }]
    );
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
    execute(createSubmitJudgmentCommand(P1, new Map()));
    execute(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
    expect(session.state!.liveResolution.liveResults.get(song.instanceId)).toBe(true);
  } else {
    const [mari, riko] = members;
    expect(getMemberEffectiveBladeCount(session.state!, P1, riko.instanceId)).toBe(4);
    execute(
      createConfirmEffectStepCommand(P1, effectId, undefined, undefined, undefined, undefined, [
        mari.instanceId,
        riko.instanceId,
      ])
    );
    expect(getMemberEffectiveBladeCount(session.state!, P1, riko.instanceId)).toBe(7);
    expect(getLiveCardScoreModifier(session.state!.liveResolution, song.instanceId)).toBe(1);
    execute(createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, riko.instanceId));
    execute(
      createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, opponent.instanceId)
    );
    expect(
      session.state!.players[1].memberSlots.cardStates.get(opponent.instanceId)?.orientation
    ).toBe(OrientationState.WAITING);
    expect(
      session.state!.eventLog.some((e) => e.event.eventType === TriggerCondition.ON_ENTER_STAGE)
    ).toBe(false);
    expect(session.state!.activeEffect).toBeNull();
  }
});
