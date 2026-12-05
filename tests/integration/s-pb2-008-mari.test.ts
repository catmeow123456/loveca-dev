import { describe, expect, it } from 'vitest';
import {
  enqueueTriggeredCardEffects,
  resolvePendingCardEffects,
} from '../../src/application/card-effect-runner';
import { S_PB2_008_ON_ENTER_BEHIND_GAIN_RED_HEARTS_ABILITY_ID as ABILITY } from '../../src/application/card-effects/ability-ids';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { playMemberFromZoneToEmptySlot } from '../../src/application/card-effects/runtime/play-member-to-stage';
import { returnStageMemberToHandAndEnqueueTriggers } from '../../src/application/card-effects/runtime/return-stage-member-to-hand';
import { gameService } from '../../src/application/game-service';
import { createCardInstance } from '../../src/domain/entities/card';
import { updatePlayer, type GameState } from '../../src/domain/entities/game';
import { getMemberEffectiveHeartIcons } from '../../src/domain/rules/live-modifiers';
import {
  GamePhase,
  HeartColor,
  SlotPosition,
  SubPhase,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import { getDecember02MemberData } from '../helpers/december-02-draft-effects';
import { gameWith, hand, live, member, P1, P2 } from '../helpers/modifier-workflow-fixtures';
import { expectMemberPlayAtPrintedCost } from '../helpers/rules-member-play';

const BASE = 'PL!S-pb2-008';
const SOURCE = 'mari';
const TEXT =
  '【登场】存在于自己的成功LIVE卡区的卡片的张数比对方的少，或自己的手牌的张数比对方的少的场合，LIVE结束时为止，获得[赤ハート][赤ハート]。';
const printed = getDecember02MemberData(BASE);

function setup(behindOnSuccess: boolean, behindOnHand: boolean) {
  const mari = createCardInstance(printed, P1, SOURCE);
  const ownSuccess = live('own-success', 'own-success', { score: 8 });
  const opponentSuccess = ['other-success-1', 'other-success-2'].map((id) =>
    createCardInstance(live(id, id, { score: 1 }).data, P2, id)
  );
  const opponentHand = member('opponent-hand', 'opponent-hand', P2);
  let game = hand(gameWith([mari, ownSuccess, ...opponentSuccess, opponentHand]), [mari]);
  game = updatePlayer(game, P1, (player) => ({
    ...player,
    successZone: { ...player.successZone, cardIds: [ownSuccess.instanceId] },
  }));
  game = updatePlayer(game, P2, (player) => ({
    ...player,
    successZone: {
      ...player.successZone,
      cardIds: opponentSuccess.slice(0, behindOnSuccess ? 2 : 1).map((card) => card.instanceId),
    },
    hand: { ...player.hand, cardIds: behindOnHand ? [opponentHand.instanceId] : [] },
  }));
  const entered = playMemberFromZoneToEmptySlot(game, P1, {
    cardId: SOURCE,
    sourceZone: ZoneType.HAND,
    toSlot: SlotPosition.CENTER,
  })!;
  return enqueueTriggeredCardEffects(entered.gameState, [TriggerCondition.ON_ENTER_STAGE], {
    enterStageEvents: [entered.enterStageEvent],
  });
}

function redHearts(game: GameState) {
  return (
    getMemberEffectiveHeartIcons(game, P1, SOURCE).find(({ color }) => color === HeartColor.RED)
      ?.count ?? 0
  );
}

describe('PL!S-pb2-008 费用7「小原鞠莉」', () => {
  it('按基础编号登记完整卡文并可在规则模式按原费用登场', () => {
    expect(getCardAbilityDefinitionsForCardCode(`${BASE}-UNSEEN`)).toEqual([
      expect.objectContaining({ abilityId: ABILITY, effectText: TEXT, baseCardCodes: [BASE] }),
    ]);
    expectMemberPlayAtPrintedCost(printed);
  });

  it.each([
    [true, false, 2],
    [false, true, 2],
    [false, false, 0],
    [true, true, 2],
  ])('比较实际张数，成功LIVE少=%s，手牌少=%s', (behindOnSuccess, behindOnHand, bonus) => {
    const queued = setup(behindOnSuccess, behindOnHand);
    expect(queued.pendingAbilities).toContainEqual(expect.objectContaining({ abilityId: ABILITY }));
    const done = resolvePendingCardEffects(queued).gameState;
    expect(redHearts(done)).toBe(redHearts(queued) + bonus);
    expect(done.pendingAbilities).toEqual([]);
  });

  it('重新登场的成员不获得旧登场能力的 HEART，已经获得的 HEART 随离场清除', () => {
    const queued = setup(true, false);
    const buffed = resolvePendingCardEffects(queued).gameState;
    const moveToHand = (game: GameState) =>
      returnStageMemberToHandAndEnqueueTriggers(game, P1, SOURCE, enqueueTriggeredCardEffects)!
        .gameState;
    expect(moveToHand(buffed).liveResolution.liveModifiers).toEqual([]);
    const reentered = playMemberFromZoneToEmptySlot(moveToHand(queued), P1, {
      cardId: SOURCE,
      sourceZone: ZoneType.HAND,
      toSlot: SlotPosition.LEFT,
    })!.gameState;
    const done = resolvePendingCardEffects(reentered).gameState;
    expect(done.liveResolution.liveModifiers).toEqual([]);
    expect(done.pendingAbilities).toEqual([]);
  });

  it('结算 LIVE 后清除仍在舞台的成员所获 HEART', () => {
    const queued = setup(true, false);
    const buffed = resolvePendingCardEffects(queued).gameState;
    expect(redHearts(buffed)).toBe(2);
    const ended = gameService.finalizeLiveResult({
      ...buffed,
      currentPhase: GamePhase.LIVE_RESULT_PHASE,
      currentSubPhase: SubPhase.RESULT_SETTLEMENT,
    });
    expect(ended.success, ended.error).toBe(true);
    expect(ended.gameState.players[0].memberSlots.slots[SlotPosition.CENTER]).toBe(SOURCE);
    expect(redHearts(ended.gameState)).toBe(0);
  });
});
