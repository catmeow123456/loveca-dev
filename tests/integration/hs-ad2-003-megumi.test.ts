import { describe, expect, it } from 'vitest';
import { HS_AD2_003_CONTINUOUS_TWO_HIGH_COST_MEMBERS_GAIN_THREE_BLADE_ABILITY_ID as MEGUMI } from '../../src/application/card-effects/ability-ids';
import {
  createConfirmStepCommand,
  createSetLiveCardCommand,
} from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { createCardInstance } from '../../src/domain/entities/card';
import { updatePlayer, type GameState } from '../../src/domain/entities/game';
import {
  addMemberBelowMember,
  placeCardInSlot,
  removeCardFromSlot,
  toggleMemberOrientation,
} from '../../src/domain/entities/zone';
import {
  addLiveModifier,
  collectLiveModifiers,
  getMemberEffectiveBladeCount,
  getMemberOriginalBladeCount,
} from '../../src/domain/rules/live-modifiers';
import { GamePhase, SlotPosition, SubPhase, TriggerCondition } from '../../src/shared/types/enums';
import { getDecember13MemberData } from '../helpers/december-13-draft-effects';
import { gameWith, hand, live, member, P1, P2, stage } from '../helpers/modifier-workflow-fixtures';

const data = getDecember13MemberData('PL!HS-ad2-003');
const megumi = createCardInstance(data, P1, 'megumi');
const ally = (id: string, cost: number, owner = P1) => member(id, id, owner, { cost, blade: 0 });
const { LEFT, CENTER, RIGHT } = SlotPosition;
const blades = (game: GameState) => getMemberEffectiveBladeCount(game, P1, 'megumi');

describe('PL!HS-ad2-003 费用4「藤岛慈」', () => {
  it('仅计己方舞台顶层成员，待机成员与有效费用变化参与重算', () => {
    const nine = ally('nine', 9);
    const eight = ally('eight', 8);
    const below = ally('below', 10);
    const opponent = ally('opponent', 15, P2);
    const first = stage(
      stage(gameWith([megumi, nine, eight, below, opponent]), [megumi, nine, eight]),
      [opponent],
      P2
    );
    const game = updatePlayer(first, P1, (p) => ({
      ...p,
      memberSlots: addMemberBelowMember(
        toggleMemberOrientation(p.memberSlots, 'nine'),
        CENTER,
        'below'
      ),
    }));
    expect(blades(game)).toBe(0);
    const qualified = addLiveModifier(game, {
      kind: 'MEMBER_COST',
      playerId: P1,
      memberCardId: 'eight',
      countDelta: 1,
    });
    const modifiers = collectLiveModifiers(qualified);
    expect(getMemberEffectiveBladeCount(qualified, P1, 'megumi', modifiers)).toBe(3);
    expect(blades(qualified)).toBe(3);
    expect(getMemberOriginalBladeCount(qualified, P1, 'megumi')).toBe(0);
    expect(getMemberEffectiveBladeCount(qualified, P1, 'eight')).toBe(0);
    expect(collectLiveModifiers(qualified)).toEqual(modifiers);
    expect(modifiers.filter((m) => m.abilityId === MEGUMI)).toMatchObject([
      { kind: 'BLADE', target: 'SOURCE_MEMBER', sourceCardId: 'megumi', countDelta: 3 },
    ]);
    expect(qualified.liveResolution.liveModifiers).toHaveLength(1);
    const lowered = addLiveModifier(qualified, {
      kind: 'MEMBER_COST_SET',
      playerId: P1,
      memberCardId: 'nine',
      setTo: 8,
    });
    expect(blades(lowered)).toBe(0);
    // “己方舞台”也包含费用被提高的慈本人。
    const self = addLiveModifier(lowered, {
      kind: 'MEMBER_COST_SET',
      playerId: P1,
      memberCardId: 'megumi',
      setTo: 9,
    });
    expect(blades(self)).toBe(3);
    expect(
      blades(
        addLiveModifier(qualified, {
          kind: 'MEMBER_COST_SET',
          playerId: P1,
          memberCardId: 'megumi',
          setTo: 9,
        })
      )
    ).toBe(3);
  });

  it('其他印刷同样随第二名高费成员进出而生效或失效，慈离场后无残留', () => {
    const alt = createCardInstance({ ...data, cardCode: 'PL!HS-ad2-003-P＋' }, P1, 'megumi');
    const high = ally('high', 10);
    const nine = ally('nine', 9);
    const game = stage(gameWith([alt, high, nine]), [alt, high]);
    expect(blades(game)).toBe(0);
    const full = updatePlayer(game, P1, (p) => ({
      ...p,
      memberSlots: placeCardInSlot(p.memberSlots, RIGHT, 'nine'),
    }));
    expect(blades(full)).toBe(3);
    const leave = (slot: SlotPosition) =>
      updatePlayer(full, P1, (p) => ({
        ...p,
        memberSlots: removeCardFromSlot(p.memberSlots, slot),
      }));
    expect(blades(leave(RIGHT))).toBe(0);
    expect(collectLiveModifiers(leave(LEFT)).some((m) => m.abilityId === MEGUMI)).toBe(false);
  });

  it.each([
    [8, 0],
    [9, 3],
  ])('RULES 舞台有费用9与费用%i成员时，实际声援%i张', (cost, count) => {
    const members = [megumi, ally('high', 9), ally('other', cost)];
    const song = live('song');
    const deck = Array.from({ length: 6 }, (_, i) => ally('deck-' + i, 1));
    const initial = hand(stage(gameWith([...members, song, ...deck]), members), [song]);
    const game = updatePlayer(initial, P1, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: deck.map((card) => card.instanceId) },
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
    for (const command of [
      createSetLiveCardCommand(P1, 'song', true),
      createConfirmStepCommand(P1, SubPhase.LIVE_SET_FIRST_PLAYER),
      createConfirmStepCommand(P2, SubPhase.LIVE_SET_SECOND_PLAYER),
      createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS),
    ]) {
      const result = session.executeCommand(command);
      expect(result.success, result.error).toBe(true);
    }
    const done = session.state!;
    const revealed = deck.slice(1, 1 + count).map((card) => card.instanceId);
    expect(done.resolutionZone.revealedCardIds).toEqual(revealed);
    expect(done.players[0].mainDeck.cardIds).toHaveLength(5 - count);
    const cheers = done.eventLog.filter(
      ({ event }) => event.eventType === TriggerCondition.ON_CHEER
    );
    expect(cheers).toMatchObject(
      count === 0 ? [] : [{ event: { playerId: P1, totalBlade: count, revealedCardIds: revealed } }]
    );
    expect(done.pendingAbilities).toEqual([]);
    expect(done.activeEffect).toBeNull();
  });
});
