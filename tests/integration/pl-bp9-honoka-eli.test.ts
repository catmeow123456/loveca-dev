import { describe, expect, it } from 'vitest';
import {
  PL_BP9_001_CONTINUOUS_SUCCESS_CARD_GAIN_BLADE_ABILITY_ID as FIRST,
  PL_BP9_001_CONTINUOUS_SUCCESS_ORANGE_GAIN_BLADE_ABILITY_ID as ORANGE,
  PL_BP9_002_CONTINUOUS_MUSE_ORIGINAL_SCORE_FOUR_LIVE_SCORE_ABILITY_ID as SCORE,
} from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import {
  createConfirmStepCommand,
  createSetLiveCardCommand,
  createSubmitJudgmentCommand,
  createSubmitScoreCommand,
  type GameCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import {
  createHeartRequirement,
  type BladeHearts,
  type HeartIcon,
} from '../../src/domain/entities/card';
import { updatePlayer, type GameState } from '../../src/domain/entities/game';
import {
  addMemberBelowMember,
  placeCardInSlot,
  removeCardFromSlot,
} from '../../src/domain/entities/zone';
import {
  addLiveModifier,
  collectLiveModifiers,
  getMemberEffectiveBladeCount,
} from '../../src/domain/rules/live-modifiers';
import { createPublicObjectId, projectPlayerViewState } from '../../src/online/projector';
import {
  BladeHeartEffect,
  CardType,
  FaceState,
  GamePhase,
  HeartColor as H,
  OrientationState,
  SlotPosition as Slot,
  SubPhase,
  TriggerCondition,
} from '../../src/shared/types/enums';
import { getBaseCardCode, VALID_RARITIES } from '../../src/shared/utils/card-code';
import prints from '../fixtures/pl-bp9-honoka-eli.json';
import {
  gameWith,
  hand,
  live,
  liveZone,
  member,
  P1,
  P2,
  stage,
} from '../helpers/modifier-workflow-fixtures';
import { publicBattleLogViews } from '../helpers/public-battle-log-views';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

function source(base: string, id: string) {
  const row = prints.find((entry) => getBaseCardCode(entry.cardCode) === base)!;
  return member(row.cardCode, id, P1, {
    ...row,
    cardType: CardType.MEMBER,
    name: row.nameCn,
    cardText: row.cardTextCn,
    hearts: row.hearts as HeartIcon[],
    bladeHearts: (row.bladeHearts ?? []) as BladeHearts,
  });
}
const honoka = source('PL!-bp9-001', 'honoka');
const eli = source('PL!-bp9-002', 'eli');
const icon = (heartColor: H) => [{ effect: BladeHeartEffect.HEART, heartColor }];
const orange = live('ORANGE', 'orange', { bladeHearts: icon(H.ORANGE) });
const all = live('ALL', 'all', { bladeHearts: icon(H.RAINBOW) });
const orangeMember = member('ORANGE-MEMBER', 'orange-member', P1, { bladeHearts: icon(H.ORANGE) });
const orangeHeart = member('ORANGE-HEART', 'orange-heart', P1, {
  hearts: [{ color: H.ORANGE, count: 1 }],
});
const song = live('SECRET-SONG', 'song', {
  score: 4,
  groupNames: ['μ’s'],
  requirements: createHeartRequirement({ [H.RAINBOW]: 15 }),
});
const withSuccess = (game: GameState, ids: readonly string[]) =>
  updatePlayer(game, P1, (p) => ({ ...p, successZone: { ...p.successZone, cardIds: ids } }));
const scoreModifiers = (game: GameState) =>
  collectLiveModifiers(game).filter((m) => m.abilityId === SCORE);
const scoreView = (game: GameState, viewer: string) =>
  projectPlayerViewState(game, viewer).match.liveResult?.scoreModifiers.FIRST;

describe('PL!-bp9-001 费用7「高坂穗乃果」、PL!-bp9-002 费用11「绚濑绘里」', () => {
  it.each([honoka, eli])(
    'plays $data.name at printed cost and registers every paragraph for all prints',
    (card) => {
      expectMemberPlayAtPrintedCost(card.data);
      const base = getBaseCardCode(card.data.cardCode);
      const ids = card === honoka ? [FIRST, ORANGE] : [SCORE];
      const text = card.data.cardTextCn!.split('\n\n');
      for (const rare of [...VALID_RARITIES, 'P＋', 'NEW']) {
        const code = `${base}-${rare}`;
        const defs = getCardAbilityDefinitionsForCardCode(code);
        expect(defs).toMatchObject(
          ids.map((abilityId, i) => ({
            abilityId,
            baseCardCodes: [base],
            category: 'CONTINUOUS',
            sourceZone: 'STAGE_MEMBER',
            queued: false,
            implemented: true,
            effectText: text[i],
          }))
        );
        const alternate = { ...card, data: { ...card.data, cardCode: code } };
        const game = withSuccess(
          liveZone(stage(gameWith([alternate, orange, song]), [alternate]), song),
          ['orange']
        );
        expect(collectLiveModifiers(game).map((m) => m.abilityId)).toEqual(ids);
      }
    }
  );

  it.each([
    { cards: [], ids: [] },
    { cards: ['missing', 'foreign'], ids: [] },
    { cards: ['all', 'orange-heart'], ids: [FIRST] },
    { cards: ['orange-member'], ids: [FIRST, ORANGE] },
    { cards: ['orange', 'orange-member'], ids: [FIRST, ORANGE] },
  ])('applies each success-zone condition once for $cards', ({ cards, ids }) => {
    const foreign = { ...orange, instanceId: 'foreign', ownerId: P2 };
    const game = withSuccess(
      stage(gameWith([honoka, eli, orange, orangeMember, orangeHeart, all, foreign]), [
        honoka,
        eli,
      ]),
      cards
    );
    expect(collectLiveModifiers(game)).toEqual(
      ids.map((abilityId) => ({
        kind: 'BLADE',
        target: 'SOURCE_MEMBER',
        sourceCardId: 'honoka',
        playerId: P1,
        abilityId,
        countDelta: 1,
      }))
    );
    expect(getMemberEffectiveBladeCount(game, P1, 'honoka')).toBe(4 + ids.length);
    expect(getMemberEffectiveBladeCount(game, P1, 'eli')).toBe(5);
    expect(game.liveResolution.liveModifiers).toEqual([]);
  });

  it('uses printed score, group and card type, adding one per Eli regardless of matching LIVE count', () => {
    const five = live('FIVE', 'five', { groupNames: ["μ's"], score: 5 });
    const other = live('OTHER', 'other', { groupNames: ['Aqours'], score: 4 });
    const second = live('SECOND', 'second', { groupNames: ['Aqours', "μ's"], score: 4 });
    const another = { ...eli, instanceId: 'another' };
    const opponentSong = { ...song, instanceId: 'foreign', ownerId: P2 };
    let game = stage(gameWith([eli, another, song, second, five, other, honoka, opponentSong]), [
      eli,
    ]);
    for (const card of [five, other, honoka, opponentSong]) game = liveZone(game, card);
    game = addLiveModifier(game, {
      kind: 'SCORE',
      liveCardId: 'five',
      playerId: P1,
      countDelta: -1,
    });
    expect(scoreModifiers(game)).toEqual([]);
    game = addLiveModifier(liveZone(game, song), {
      kind: 'SCORE',
      liveCardId: 'song',
      playerId: P1,
      countDelta: 2,
    });
    expect(scoreModifiers(game)).toMatchObject([
      {
        playerId: P1,
        sourceCardId: 'eli',
        countDelta: 1,
        visibilityDependency: { kind: 'PLAYER_LIVE_ZONE_CONTENTS', playerId: P1 },
      },
    ]);
    expect(scoreModifiers(game)[0]).not.toHaveProperty('liveCardId');
    game = liveZone(game, second);
    expect(scoreModifiers(game)).toHaveLength(1);
    game = stage(game, [eli, another]);
    expect(scoreModifiers(game).map((m) => m.sourceCardId)).toEqual(['eli', 'another']);
  });

  it('recalculates on zone changes, leaving the stage, moving below another member and returning', () => {
    const game = withSuccess(
      liveZone(stage(gameWith([honoka, eli, orange, song]), [honoka, eli]), song),
      ['orange']
    );
    const off = updatePlayer(game, P1, (p) => ({
      ...p,
      memberSlots: addMemberBelowMember(
        removeCardFromSlot(p.memberSlots, Slot.LEFT),
        Slot.CENTER,
        'honoka'
      ),
    }));
    expect(collectLiveModifiers(off).map((m) => m.abilityId)).toEqual([SCORE]);
    const left = updatePlayer(game, P1, (p) => ({
      ...p,
      memberSlots: removeCardFromSlot(p.memberSlots, Slot.CENTER),
      waitingRoom: { ...p.waitingRoom, cardIds: ['eli'] },
    }));
    expect(scoreModifiers(left)).toEqual([]);
    const returned = updatePlayer(left, P1, (p) => ({
      ...p,
      memberSlots: placeCardInSlot(p.memberSlots, Slot.RIGHT, 'eli', {
        face: FaceState.FACE_UP,
        orientation: OrientationState.WAITING,
      }),
      waitingRoom: { ...p.waitingRoom, cardIds: [] },
    }));
    expect(scoreModifiers(returned)).toHaveLength(1);
    const removed = updatePlayer(withSuccess(returned, []), P1, (p) => ({
      ...p,
      liveZone: { ...p.liveZone, cardIds: [], cardStates: new Map() },
      waitingRoom: { ...p.waitingRoom, cardIds: ['song', 'orange'] },
    }));
    expect(collectLiveModifiers(removed)).toEqual([]);
  });

  it.each([
    { success: [], blade: 4, count: 9, score: 0 },
    { success: [all], blade: 5, count: 10, score: 0 },
    { success: [orange], blade: 6, count: 11, score: 5 },
    { success: [orange], blade: 6, count: 5, score: 0, waiting: true },
  ])(
    'reveals $count cheer cards and judges $score points in RULES',
    ({ success, blade, count, score, waiting }) => {
      const deck = Array.from({ length: 14 }, (_, n) =>
        member('CHEER', 'cheer-' + n, P1, { bladeHearts: icon(H.RAINBOW) })
      );
      const opponent = member('OPPONENT', 'opponent', P2);
      let game = stage(hand(gameWith([honoka, eli, song, ...success, ...deck, opponent]), [song]), [
        honoka,
        eli,
      ]);
      game = withSuccess(
        game,
        success.map((card) => card.instanceId)
      );
      game = updatePlayer(game, P1, (p) => ({
        ...p,
        memberSlots: waiting
          ? placeCardInSlot(p.memberSlots, Slot.LEFT, 'honoka', {
              face: FaceState.FACE_UP,
              orientation: OrientationState.WAITING,
            })
          : p.memberSlots,
        mainDeck: { ...p.mainDeck, cardIds: deck.map((card) => card.instanceId) },
      }));
      game = updatePlayer(game, P2, (p) => ({
        ...p,
        mainDeck: { ...p.mainDeck, cardIds: ['opponent'] },
      }));
      const session = createGameSession();
      session.restoreRuntimeState({
        authorityState: {
          ...game,
          isStarted: true,
          turnCount: 2,
          currentPhase: GamePhase.LIVE_SET_PHASE,
          currentSubPhase: SubPhase.LIVE_SET_FIRST_PLAYER,
        },
        currentPublicSeq: 0,
      });
      expect(session.manualOperationMode).toBe('RULES');
      const run = (cmd: GameCommand) => {
        const result = session.executeCommand(cmd);
        expect(result.success, cmd.type + ' ' + result.error).toBe(true);
      };
      run(createSetLiveCardCommand(P1, 'song', true));
      expect(scoreView(session.state!, P1)).toBe(1);
      expect(scoreView(session.state!, P2)).toBe(0);
      expect(JSON.stringify(projectPlayerViewState(session.state!, P2))).not.toContain(
        'SECRET-SONG'
      );
      expect(JSON.stringify(session.getPublicEventsSince(0))).not.toContain('SECRET-SONG');
      expect(JSON.stringify(session.getPublicEventsSince(0))).not.toContain(SCORE);
      for (const viewer of [P1, P2]) {
        expect(
          projectPlayerViewState(session.state!, viewer).objects[createPublicObjectId('honoka')]
            ?.frontInfo?.blade
        ).toBe(blade);
      }
      run(createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER));
      run(createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER));
      expect(scoreView(session.state!, P2)).toBe(1);
      if (session.state!.currentSubPhase === SubPhase.PERFORMANCE_LIVE_START_EFFECTS)
        run(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
      const cheers = session
        .state!.eventLog.map(({ event }) => event)
        .filter((event) => event.eventType === TriggerCondition.ON_CHEER);
      expect(cheers).toMatchObject([
        { revealedCardIds: deck.slice(1, count + 1).map((card) => card.instanceId) },
      ]);
      run(createSubmitJudgmentCommand(P1, new Map()));
      run(createConfirmStepCommand(P1, SubPhase.PERFORMANCE_JUDGMENT));
      expect(session.state!.liveResolution.liveResults.get('song')).toBe(score > 0);
      expect(session.state!.liveResolution.playerScores.get(P1)).toBe(score);
      expect(session.state!.liveResolution.liveModifiers).toEqual([]);
      if (score > 0) run(createConfirmStepCommand(P1, SubPhase.RESULT_FIRST_SUCCESS_EFFECTS));
      expect(session.state!.currentSubPhase).toBe(SubPhase.RESULT_SCORE_CONFIRM);
      run(createSubmitScoreCommand(P1));
      run(createSubmitScoreCommand(P2));
      const events = session.getPublicEventsSince(0);
      const final = events.filter((event) => event.type === 'PlayerDeclared' && event.liveScore);
      expect(final).toMatchObject([{ liveScore: { scores: { FIRST: score, SECOND: 0 } } }]);
      for (const rows of publicBattleLogViews(events)) {
        expect(rows.filter((row) => row.eventIds.includes(final[0]!.eventId))).toHaveLength(1);
      }
    }
  );
});
