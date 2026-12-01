import { gameService } from '../../src/application/game-service';
import { rehydrateAuthorityGameState, serializeReplayPayload } from '../../src/server/services/replay-payload-serialization';
import { GAME_STATE_SCHEMA_VERSION } from '../../src/server/services/replay-constants';
import { projectPlayerViewState } from '../../src/online/projector';
import { createGameSession } from '../../src/application/game-session';
import {
  createConfirmEffectStepCommand,
  createConfirmStepCommand,
  GameCommandType,
  createAutoAdvancePublicCardSelectionCommand,
} from '../../src/application/game-commands';
import { describe, expect, it } from 'vitest';
import {
  createCardInstance,
  createHeartRequirement,
  type CardInstance,
  type MemberCardData,
} from '../../src/domain/entities/card';
import {
  addAction,
  createGameState,
  emitGameEvent,
  registerCards,
  updatePlayer,
  type GameState,
} from '../../src/domain/entities/game';
import { addCardToStatefulZone, placeCardInSlot } from '../../src/domain/entities/zone';
import {
  createEnterLiveZoneEvent,
  createEnterStageEvent,
  createLiveStartEvent,
  createLiveSuccessEvent,
  createEnterWaitingRoomEvent,
} from '../../src/domain/events/game-events';
import {
  addLiveModifier,
  getLiveCardScoreModifier,
  getMemberEffectiveBladeCount,
  getMemberEffectiveHeartIcons,
  removeStageMemberBoundLiveModifiers,
} from '../../src/domain/rules/live-modifiers';
import {
  CardType,
  GamePhase,
  GameMode,
  SubPhase,
  FaceState,
  HeartColor,
  OrientationState,
  SlotPosition,
  TriggerCondition,
  ZoneType,
} from '../../src/shared/types/enums';
import {
  confirmActiveEffectStep,
  resolvePendingCardEffects,
  enqueueTriggeredCardEffects,
} from '../../src/application/card-effect-runner';
import * as IDs from '../../src/application/card-effects/ability-ids';
import {
  countOpponentStageMembersWithDifferentName,
  getOpponentDifferentNameMemberCountChoices,
} from '../../src/application/effects/opponent-different-name-members';
import {
  createNovember07DraftCard,
  getNovember07LiveData,
} from '../helpers/november-07-draft-effects';

const P1 = 'p1',
  P2 = 'p2';
const FRIENDSHIP = IDs.PL_BP8_019_LIVE_START_TURN_LIVE_ENTRY_AT_MOST_ONE_GAIN_SCORE_ABILITY_ID;
const DEEP = IDs.HS_AD2_004_LIVE_START_GREEN_BLUE_MEMBERS_GAIN_SCORE_ABILITY_ID;
const LIBRARY = IDs.HS_BP8_019_LIVE_START_CERISE_DECK_THIRTY_FIVE_GAIN_SCORE_ABILITY_ID;
const RECYCLE = IDs.HS_BP8_019_LIVE_START_PAY_ENERGY_RECYCLE_LOW_COST_MEMBERS_ABILITY_ID;
const SUNNY =
  IDs.PL_BP8_024_LIVE_START_TARGET_MUSE_GAIN_BLADE_PER_DIFFERENT_OPPONENT_NAME_ABILITY_ID;
const FRIEND = IDs.HS_BP8_022_LIVE_START_OPPONENT_DRAW_TARGET_MIRAKURA_GAIN_PINK_HEART_ABILITY_ID;
const RECOVER = IDs.HS_BP8_022_LIVE_SUCCESS_RECOVER_HASUNOSORA_LIVE_ABILITY_ID;
const face = { face: FaceState.FACE_UP, orientation: OrientationState.ACTIVE };
function member(id: string, owner = P1, patch: Partial<MemberCardData> = {}): CardInstance {
  return createCardInstance(
    {
      cardCode: `TEST-${id}`,
      name: id,
      cardType: CardType.MEMBER,
      cost: 10,
      blade: 1,
      hearts: [],
      ...patch,
    },
    owner,
    id
  );
}
function setup(code: string, own: CardInstance[] = [], opponents: CardInstance[] = []) {
  const live = createNovember07DraftCard(code, P1, 'live');
  let game = registerCards(createGameState('nov07-B', P1, 'P1', P2, 'P2'), [
    live,
    ...own,
    ...opponents,
  ]);
  game = updatePlayer(game, P1, (p) => ({
    ...p,
    liveZone: addCardToStatefulZone(p.liveZone, 'live', face),
  }));
  for (const [pid, members] of [
    [P1, own],
    [P2, opponents],
  ] as const) {
    game = updatePlayer(game, pid, (p) => {
      let slots = p.memberSlots;
      members.forEach((card, index) => {
        slots = placeCardInSlot(
          slots,
          [SlotPosition.LEFT, SlotPosition.CENTER, SlotPosition.RIGHT][index],
          card.instanceId,
          face
        );
      });
      return { ...p, memberSlots: slots };
    });
  }
  return game;
}
function pending(game: GameState, abilityId: string, sourceCardId = 'live', controllerId = P1) {
  const event = createLiveStartEvent(controllerId, [sourceCardId]);
  const state = emitGameEvent(game, event);
  return {
    ...state,
    pendingAbilities: [
      ...state.pendingAbilities,
      {
        id: `${abilityId}:pending`,
        abilityId,
        sourceCardId,
        controllerId,
        mandatory: true,
        timingId: TriggerCondition.ON_LIVE_START,
        eventIds: [event.eventId],
      },
    ],
  };
}
function run(game: GameState) {
  return resolvePendingCardEffects(game).gameState;
}
function confirm(
  game: GameState,
  id?: string | null,
  option?: string,
  ordered?: boolean,
  ids?: string[]
) {
  return confirmActiveEffectStep(
    game,
    P1,
    game.activeEffect!.id,
    id,
    undefined,
    ordered,
    option,
    ids
  );
}
/** Matches the UI's existing immediate-card path: no ordered draft or card-plus-option choice. */
function expectDirectCardSubmissionWindow(game: GameState, ids: readonly string[]) {
  const effect = projectPlayerViewState(game, P1).activeEffect!;
  expect(effect.selectableObjectIds).toEqual(ids.map((id) => `obj_${id}`));
  expect(effect.selectableObjectMode).not.toBe('ORDERED_MULTI');
  expect(effect.selectableOptions ?? []).toEqual([]);
  expect(effect.effectChoice).toBeUndefined();
  expect(effect.canSkipSelection).toBe(false);
}
function submitSingleCardCommand(game: GameState, cardId: string): GameState {
  const session = createGameSession();
  session.restoreRuntimeState({
    authorityState: { ...game, isStarted: true },
    currentPublicSeq: 0,
  });
  const view = session.getPlayerViewState(P1)!.activeEffect!;
  expect(view.selectableObjectMode).not.toBe('ORDERED_MULTI');
  expect(view.selectableOptions ?? []).toEqual([]);
  expect(view.canSkipSelection).toBe(false);
  const result = session.executeCommand(
    createConfirmEffectStepCommand(P1, session.state!.activeEffect!.id, cardId)
  );
  expect(result.success, result.error).toBe(true);
  return session.state!;
}
function score(game: GameState) {
  return getLiveCardScoreModifier(game.liveResolution, 'live');
}
function deck(game: GameState, count: number) {
  const cards = Array.from({ length: count }, (_, i) => member(`deck-${i}`));
  return updatePlayer(registerCards(game, cards), P1, (p) => ({
    ...p,
    mainDeck: { ...p.mainDeck, cardIds: cards.map((c) => c.instanceId) },
  }));
}
function waiting(game: GameState, cards: CardInstance[], pid = P1) {
  return updatePlayer(registerCards(game, cards), pid, (p) => ({
    ...p,
    waitingRoom: { ...p.waitingRoom, cardIds: cards.map((c) => c.instanceId) },
  }));
}
function energy(game: GameState, special = false) {
  const cards = ['energy-a', 'energy-b'].map((id) =>
    createCardInstance({ cardCode: id, name: '能量', cardType: CardType.ENERGY }, P1, id)
  );
  let state = updatePlayer(registerCards(game, cards), P1, (p) => ({
    ...p,
    energyZone: cards.reduce((z, c) => addCardToStatefulZone(z, c.instanceId, face), p.energyZone),
  }));
  if (special)
    state = {
      ...state,
      energyActivePhaseSkips: [
        {
          energyCardId: 'energy-b',
          playerId: P1,
          sourceCardId: 'test',
          abilityId: 'test',
        },
      ],
    };
  return state;
}
function sourceReenters(game: GameState) {
  return emitGameEvent(
    game,
    createEnterLiveZoneEvent('live', ZoneType.WAITING_ROOM, P1, P1, FaceState.FACE_UP)
  );
}
function targetReenters(game: GameState, id: string) {
  return emitGameEvent(
    game,
    createEnterStageEvent(id, ZoneType.WAITING_ROOM, SlotPosition.LEFT, P1, P1)
  );
}

describe('November 07 self LIVE scores', () => {
  it.each([0, 1, 2, 3])(
    'friendship counts %i actual entry occurrences at confirmation',
    (count) => {
      let game = setup('PL!-bp8-019');
      for (let i = 0; i < count; i++)
        game = emitGameEvent(
          game,
          createEnterLiveZoneEvent(`entry-${i}`, ZoneType.HAND, P1, P1, FaceState.FACE_DOWN)
        );
      const preview = run(pending(game, FRIENDSHIP));
      expect(score(preview)).toBe(0);
      expect(preview.activeEffect?.effectText).toContain(`卡片${count}张`);
      const result = confirm(preview);
      expect(score(result)).toBe(count <= 1 ? 2 : 0);
      expect(result.liveResolution.playerScores.has(P1)).toBe(false);
    }
  );
  it('friendship rechecks the count after confirm-only opens', () => {
    let game = run(pending(setup('PL!-bp8-019'), FRIENDSHIP));
    for (let i = 0; i < 2; i++)
      game = emitGameEvent(
        game,
        createEnterLiveZoneEvent(`late-${i}`, ZoneType.HAND, P1, P1, FaceState.FACE_UP)
      );
    expect(score(confirm(game))).toBe(0);
  });
  it.each(['PL!-bp8-019', 'PL!HS-ad2-004', 'PL!HS-bp8-019'])(
    'rejects re-entered source object for %s',
    (code) => {
      let game = setup(code, [
        member('both', P1, {
          unitName: 'スリーズブーケ',
          hearts: [
            { color: HeartColor.GREEN, count: 1 },
            { color: HeartColor.BLUE, count: 1 },
          ],
        }),
      ]);
      game = deck(game, 35);
      const id = code === 'PL!-bp8-019' ? FRIENDSHIP : code === 'PL!HS-ad2-004' ? DEEP : LIBRARY;
      const result = confirm(sourceReenters(run(pending(game, id))));
      expect(score(result)).toBe(0);
    }
  );
  it('DEEPNESS requires both effective colors on each top-level member', () => {
    const own = [
      member('green', P1, { hearts: [{ color: HeartColor.GREEN, count: 2 }] }),
      member('blue', P1, { hearts: [{ color: HeartColor.BLUE, count: 2 }] }),
      member('both', P1, {
        hearts: [
          { color: HeartColor.GREEN, count: 1 },
          { color: HeartColor.BLUE, count: 1 },
        ],
      }),
    ];
    expect(score(confirm(run(pending(setup('PL!HS-ad2-004', own), DEEP))))).toBe(1);
  });
  it('DEEPNESS reads original Heart replacement plus temporary bonus and rechecks at confirmation', () => {
    let game = setup('PL!HS-ad2-004', [
      member('target', P1, { hearts: [{ color: HeartColor.PINK, count: 2 }] }),
    ]);
    game = run(pending(game, DEEP));
    game = addLiveModifier(game, {
      kind: 'MEMBER_ORIGINAL_HEART_REPLACEMENT',
      playerId: P1,
      memberCardId: 'target',
      color: HeartColor.GREEN,
      sourceCardId: 'test',
      abilityId: 'replace',
    });
    game = addLiveModifier(game, {
      kind: 'HEART',
      target: 'TARGET_MEMBER',
      playerId: P1,
      targetMemberCardId: 'target',
      hearts: [{ color: HeartColor.BLUE, count: 1 }],
      sourceCardId: 'test',
      abilityId: 'gain',
    });
    expect(score(confirm(game))).toBe(1);
  });
  it('DEEPNESS ignores waiting-room and lower members while a resting top-level member still holds its Heart', () => {
    const hearts = [
      { color: HeartColor.GREEN, count: 1 },
      { color: HeartColor.BLUE, count: 1 },
    ];
    let game = setup('PL!HS-ad2-004', [member('resting', P1, { hearts })]);
    game = waiting(game, [member('waiting', P1, { hearts })]);
    game = registerCards(game, [member('below', P1, { hearts })]);
    game = updatePlayer(game, P1, (p) => ({
      ...p,
      memberSlots: {
        ...p.memberSlots,
        cardStates: new Map([
          ...p.memberSlots.cardStates,
          ['resting', { ...face, orientation: OrientationState.WAITING }],
        ]),
        memberBelow: { ...p.memberSlots.memberBelow, [SlotPosition.LEFT]: ['below'] },
      },
    }));
    expect(score(confirm(run(pending(game, DEEP))))).toBe(1);
  });
  it.each([34, 35])('library score checks %i-card boundary and structured unit', (count) => {
    const game = deck(
      setup('PL!HS-bp8-019', [member('cerise', P1, { unitName: 'Cerise Bouquet' })]),
      count
    );
    expect(score(confirm(run(pending(game, LIBRARY))))).toBe(count === 35 ? 2 : 0);
  });
  it('library score needs a current stage Cerise member', () => {
    expect(score(confirm(run(pending(deck(setup('PL!HS-bp8-019'), 35), LIBRARY))))).toBe(0);
  });
});

describe('SUNNY DAY SONG target blade', () => {
  const duo = () =>
    member('own', P1, {
      cardCode: 'PL!-pb2-000-R',
      name: '星空凛&小泉花阳',
      cost: 15,
      blade: 7,
      groupNames: ['μ’s'],
    });
  it.each(['PL!-bp8-024-L', 'PL!-bp8-024-SECL'])(
    '%s uses identical all-rarity effects and preserves printed requirements',
    (code) => {
      let game = setup(
        code,
        [member('own', P1, { name: '高坂穂乃果', groupNames: ["μ's"] })],
        [
          member('same', P2, { name: '高坂穗乃果' }),
          member('different1', P2, { name: '星空凛' }),
          member('different2', P2, { name: '星空凛' }),
        ]
      );
      game = run(pending(game, SUNNY));
      expect(getMemberEffectiveBladeCount(game, P1, 'own')).toBe(1);
      expect(game.activeEffect?.selectableCardIds).toEqual(['own']);
      expectDirectCardSubmissionWindow(game, ['own']);
      game = submitSingleCardCommand(game, 'own');
      expect(game.activeEffect).toBeNull();
      expect(getMemberEffectiveBladeCount(game, P1, 'own')).toBe(3);
      const printed = getNovember07LiveData(code).requirements;
      expect(
        printed.colorRequirements.get(code.endsWith('-L') ? HeartColor.YELLOW : HeartColor.BLUE)
      ).toBe(3);
    }
  );
  it.each(['PL!-bp8-024-L', 'PL!-bp8-024-SECL'])(
    '%s follows Q331: Rin/Hanayo DUO versus Rin and Hanayo always gains exactly one blade',
    (code) => {
      let game = run(
        pending(
          setup(
            code,
            [duo()],
            [member('rin', P2, { name: '星空 凛' }), member('hanayo', P2, { name: '小泉花陽' })]
          ),
          SUNNY
        )
      );
      expectDirectCardSubmissionWindow(game, ['own']);
      expect(getOpponentDifferentNameMemberCountChoices(game, P1, 'own')).toEqual([
        { name: '星空凛', normalizedName: '星空凛', count: 1 },
        { name: '小泉花阳', normalizedName: '小泉花陽', count: 1 },
      ]);
      game = submitSingleCardCommand(game, 'own');
      expect(game.activeEffect).toBeNull();
      expect(getMemberEffectiveBladeCount(game, P1, 'own')).toBe(8);
    }
  );
  it('counts all three differently named members even when their names repeat', () => {
    const game = setup(
      'PL!-bp8-024',
      [member('own', P1, { name: '高坂穂乃果', groupNames: ["μ's"] })],
      ['one', 'two', 'three'].map((id) => member(id, P2, { name: '南小鸟' }))
    );
    expect(countOpponentStageMembersWithDifferentName(game, P1, 'own', '高坂穗乃果')).toBe(3);
    expect(countOpponentStageMembersWithDifferentName(game, P1, 'own', '星空凛')).toBe(0);
    expect(getMemberEffectiveBladeCount(confirm(run(pending(game, SUNNY)), 'own'), P1, 'own')).toBe(
      4
    );
  });
  it('retains structured has-name comparison for opposing combinations without choosing for them', () => {
    const game = setup(
      'PL!-bp8-024',
      [duo()],
      [
        member('opposing-duo', P2, { name: '星空 凛＆小泉花陽' }),
        member('other-duo', P2, { name: '南小鸟＆园田海未' }),
      ]
    );
    expect(countOpponentStageMembersWithDifferentName(game, P1, 'own', '星空凛')).toBe(1);
    expect(countOpponentStageMembersWithDifferentName(game, P1, 'own', '小泉花阳')).toBe(1);
  });
  it.each([
    ['星空凛', 8],
    ['小泉花陽', 9],
  ])('lets the player fix DUO identity to %s for the entire count', (name, expectedBlade) => {
    let game = run(
      pending(
        setup(
          'PL!-bp8-024',
          [duo()],
          [
            member('rin1', P2, { name: '星空凛' }),
            member('rin2', P2, { name: '星空 凛' }),
            member('hanayo', P2, { name: '小泉花陽' }),
          ]
        ),
        SUNNY
      )
    );
    game = submitSingleCardCommand(game, 'own');
    const effect = projectPlayerViewState(game, P1).activeEffect!;
    expect(effect.selectableObjectIds ?? []).toEqual([]);
    expect(effect.selectableOptions).toEqual([
      { id: '星空凛', label: '视为「星空凛」：获得1个[ブレード]' },
      { id: '小泉花陽', label: '视为「小泉花阳」：获得2个[ブレード]' },
    ]);
    expect(effect.defaultSelectedOptionId).toBe('小泉花陽');
    expect(projectPlayerViewState(game, P2).activeEffect?.defaultSelectedOptionId).toBeUndefined();
    expect(getMemberEffectiveBladeCount(game, P1, 'own')).toBe(7);
    expect(effect.selectionLabel).toBe('选择本次比较使用的姓名');
    expect(effect.confirmSelectionLabel).toBe('获得[ブレード]');
    expect(effect.canSkipSelection).toBe(false);
    expect(confirm(game, null)).toBe(game);
    expect(confirm(game, null, 'forged')).toBe(game);
    const result = confirm(game, null, name);
    expect(result.activeEffect).toBeNull();
    expect(getMemberEffectiveBladeCount(result, P1, 'own')).toBe(expectedBlade);
  });
  it('recommends the identity with the greatest bonus regardless of candidate order', () => {
    let game = confirm(
      run(
        pending(
          setup(
            'PL!-bp8-024',
            [duo()],
            [
              member('hanayo1', P2, { name: '小泉花陽' }),
              member('hanayo2', P2, { name: '小泉花阳' }),
              member('rin', P2, { name: '星空凛' }),
            ]
          ),
          SUNNY
        )
      ),
      'own'
    );
    expect(game.activeEffect?.defaultSelectedOptionId).toBe('星空凛');
    expect(getMemberEffectiveBladeCount(game, P1, 'own')).toBe(7);
    expect(confirm(game, null)).toBe(game);
    game = confirm(game, null, game.activeEffect!.defaultSelectedOptionId);
    expect(game.activeEffect).toBeNull();
    expect(getMemberEffectiveBladeCount(game, P1, 'own')).toBe(9);
  });
  it('allows the player to choose an identity that grants zero additional blades', () => {
    const game = confirm(
      run(pending(setup('PL!-bp8-024', [duo()], [member('rin', P2, { name: '星空凛' })]), SUNNY)),
      'own'
    );
    expect(game.activeEffect?.defaultSelectedOptionId).toBe('小泉花陽');
    expect(game.activeEffect?.selectableOptions).toEqual([
      { id: '星空凛', label: '视为「星空凛」：获得0个[ブレード]' },
      { id: '小泉花陽', label: '视为「小泉花阳」：获得1个[ブレード]' },
    ]);
    const result = confirm(game, null, '星空凛');
    expect(result.activeEffect).toBeNull();
    expect(getMemberEffectiveBladeCount(result, P1, 'own')).toBe(7);
    expect(result.liveResolution.liveModifiers).toEqual([]);
  });
  it('snapshots at name-choice completion, permits a departed source, and locks the result', () => {
    let game = confirm(
      run(
        pending(
          setup(
            'PL!-bp8-024',
            [duo()],
            [member('rin1', P2, { name: '星空凛' }), member('rin2', P2, { name: '星空凛' })]
          ),
          SUNNY
        )
      ),
      'own'
    );
    expect(game.activeEffect?.selectableOptions?.map((option) => option.id)).toEqual([
      '星空凛',
      '小泉花陽',
    ]);
    game = updatePlayer(game, P1, (p) => ({ ...p, liveZone: { ...p.liveZone, cardIds: [] } }));
    game = registerCards(game, [member('hanayo', P2, { name: '小泉花阳' })]);
    game = updatePlayer(game, P2, (p) => ({
      ...p,
      memberSlots: placeCardInSlot(p.memberSlots, SlotPosition.RIGHT, 'hanayo', face),
    }));
    game = confirm(game, null, '星空凛');
    expect(getMemberEffectiveBladeCount(game, P1, 'own')).toBe(8);
    game = updatePlayer(game, P2, (p) => ({
      ...p,
      memberSlots: { ...p.memberSlots, slots: { LEFT: null, CENTER: null, RIGHT: null } },
    }));
    expect(getMemberEffectiveBladeCount(game, P1, 'own')).toBe(8);
  });
  it('rejects a departed or re-entered DUO target during its name choice', () => {
    const game = confirm(
      run(pending(setup('PL!-bp8-024', [duo()], [member('rin', P2, { name: '星空凛' })]), SUNNY)),
      'own'
    );
    const reentered = confirm(targetReenters(game, 'own'), null, '小泉花陽');
    expect(reentered.activeEffect).toBeNull();
    expect(getMemberEffectiveBladeCount(reentered, P1, 'own')).toBe(7);
    const departed = updatePlayer(game, P1, (p) => ({
      ...p,
      memberSlots: { ...p.memberSlots, slots: { LEFT: null, CENTER: null, RIGHT: null } },
    }));
    expect(confirm(departed, null, '小泉花陽').activeEffect).toBeNull();
    expect(getMemberEffectiveBladeCount(departed, P1, 'own')).toBe(7);
  });
  it('selects target, counts at completion once, allows departed source, and locks bonus', () => {
    let game = setup(
      'PL!-bp8-024',
      [
        member('own1', P1, { name: '高坂穂乃果', groupNames: ["μ's"] }),
        member('own2', P1, { name: '星空凛', groupNames: ["μ's"] }),
      ],
      [member('other', P2, { name: '南ことり' })]
    );
    game = run(pending(game, SUNNY));
    expect(game.activeEffect?.selectableCardIds).toEqual(['own1', 'own2']);
    expectDirectCardSubmissionWindow(game, ['own1', 'own2']);
    game = updatePlayer(game, P1, (p) => ({ ...p, liveZone: { ...p.liveZone, cardIds: [] } }));
    game = updatePlayer(game, P2, (p) => ({
      ...p,
      memberSlots: placeCardInSlot(p.memberSlots, SlotPosition.CENTER, 'other2', face),
    }));
    game = registerCards(game, [member('other2', P2, { name: '南ことり' })]);
    game = confirm(game, 'own1');
    expect(getMemberEffectiveBladeCount(game, P1, 'own1')).toBe(3);
    game = updatePlayer(game, P2, (p) => ({
      ...p,
      memberSlots: { ...p.memberSlots, slots: { LEFT: null, CENTER: null, RIGHT: null } },
    }));
    expect(getMemberEffectiveBladeCount(game, P1, 'own1')).toBe(3);
    game = removeStageMemberBoundLiveModifiers(game, ['own1']);
    expect(getMemberEffectiveBladeCount(targetReenters(game, 'own1'), P1, 'own1')).toBe(1);
  });
  it('rejects illegal and re-entered same-ID targets without rewarding the new object', () => {
    const game = run(
      pending(
        setup(
          'PL!-bp8-024',
          [
            member('own1', P1, { groupNames: ["μ's"] }),
            member('own2', P1, { groupNames: ["μ's"] }),
          ],
          [member('opponent', P2)]
        ),
        SUNNY
      )
    );
    expect(confirm(game, 'forged')).toBe(game);
    const result = confirm(targetReenters(game, 'own1'), 'own1');
    expect(getMemberEffectiveBladeCount(result, P1, 'own1')).toBe(1);
    expect(result.activeEffect).toBeNull();
  });
  it('no valid own target or no differently named opponent completes without bonus', () => {
    const empty = run(pending(setup('PL!-bp8-024'), SUNNY));
    expect(empty.activeEffect?.stepId).toBe('CONFIRM_ONLY_EFFECT');
    expect(confirm(empty).activeEffect).toBeNull();
    const game = run(
      pending(setup('PL!-bp8-024', [member('own', P1, { groupNames: ["μ's"] })]), SUNNY)
    );
    expect(getMemberEffectiveBladeCount(confirm(game, 'own'), P1, 'own')).toBe(1);
  });
});

describe('library optional energy recycle and independent pending order', () => {
  it('skips payment and consumes without moving cards', () => {
    const game = run(
      pending(energy(waiting(setup('PL!HS-bp8-019'), [member('low', P1, { cost: 9 })])), RECYCLE)
    );
    const result = confirm(game, null);
    expect(result.players[0].waitingRoom.cardIds).toEqual(['low']);
    expect(result.activeEffect).toBeNull();
    expect(result.players[0].energyZone.cardStates.get('energy-a')?.orientation).toBe(
      OrientationState.ACTIVE
    );
  });
  it('pays with zero targets and no active energy cleanly finishes', () => {
    const empty = confirm(run(pending(energy(setup('PL!HS-bp8-019')), RECYCLE)), null, 'pay');
    expect(empty.players[0].energyZone.cardStates.get('energy-a')?.orientation).toBe(
      OrientationState.WAITING
    );
    expect(
      empty.eventLog.filter(
        (x) => x.event.eventType === TriggerCondition.ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK
      )
    ).toHaveLength(0);
    const noEnergy = run(pending(setup('PL!HS-bp8-019'), RECYCLE));
    expect(noEnergy.activeEffect?.stepId).toBe('CONFIRM_ONLY_EFFECT');
    expect(confirm(noEnergy).activeEffect).toBeNull();
  });
  it('selects special energy precisely then mixes all cost <=9 MEMBER cards in one batch event', () => {
    let game = waiting(energy(setup('PL!HS-bp8-019'), true), [
      member('nine', P1, { cost: 9 }),
      member('one', P1, { cost: 1 }),
      member('ten', P1, { cost: 10 }),
      createNovember07DraftCard('PL!HS-bp8-022', P1, 'waiting-live'),
    ]);
    game = run(pending(game, RECYCLE));
    expect(game.activeEffect).toMatchObject({
      canSkipSelection: true,
      skipSelectionLabel: '不发动',
      selectableOptions: [{ id: 'pay', label: '支付[E]' }],
    });
    expect(game.actionHistory.some((action) => action.type === 'PAY_COST')).toBe(false);
    expect(confirm(game, null, 'forged')).toBe(game);
    game = confirm(game, null, 'pay');
    expect(game.activeEffect?.stepId).toBe('COMMON_ENERGY_OPERATION_SELECTION');
    expectDirectCardSubmissionWindow(game, ['energy-a', 'energy-b']);
    expect(game.activeEffect?.selectableCardMode).toBe('SINGLE');
    expect(game.players[0].waitingRoom.cardIds).toEqual(['nine', 'one', 'ten', 'waiting-live']);
    expect(game.actionHistory.some((action) => action.type === 'PAY_COST')).toBe(false);
    expect(game.players[0].energyZone.cardStates.get('energy-a')?.orientation).toBe(
      OrientationState.ACTIVE
    );
    expect(game.players[0].energyZone.cardStates.get('energy-b')?.orientation).toBe(
      OrientationState.ACTIVE
    );
    const before = game;
    expect(confirm(game, 'wrong')).toBe(before);
    game = submitSingleCardCommand(game, 'energy-b');
    expect(game.activeEffect).toBeNull();
    expect(game.actionHistory.filter((action) => action.type === 'PAY_COST')).toHaveLength(1);
    expect(
      game.actionHistory.find((action) => action.type === 'PAY_COST')?.payload.energyCardIds
    ).toEqual(['energy-b']);
    expect(game.players[0].waitingRoom.cardIds).toEqual(['ten', 'waiting-live']);
    expect(new Set(game.players[0].mainDeck.cardIds)).toEqual(new Set(['nine', 'one']));
    expect(game.players[0].energyZone.cardStates.get('energy-b')?.orientation).toBe(
      OrientationState.WAITING
    );
    expect(game.players[0].energyZone.cardStates.get('energy-a')?.orientation).toBe(
      OrientationState.ACTIVE
    );
    const events = game.eventLog.filter(
      (x) => x.event.eventType === TriggerCondition.ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK
    );
    expect(events).toHaveLength(1);
    expect(events[0].event).toMatchObject({
      movedCardIds: expect.arrayContaining(['nine', 'one']),
      cause: { sourceCardId: 'live', abilityId: RECYCLE },
    });
  });
  it.each([true, false])(
    'keeps both LIVE_START abilities independent; recycle first=%s',
    (recycleFirst) => {
      let game = waiting(
        energy(
          deck(setup('PL!HS-bp8-019', [member('cerise', P1, { unitName: 'スリーズブーケ' })]), 34)
        ),
        [member('low', P1, { cost: 9 })]
      );
      game = pending(pending(game, RECYCLE), LIBRARY);
      game = run(game);
      expect(game.activeEffect?.stepId).toBe('SELECT_NEXT_PENDING_ABILITY');
      const first = recycleFirst ? RECYCLE : LIBRARY;
      game = confirm(game, undefined, `${first}:pending`);
      if (recycleFirst) {
        game = confirm(game, null, 'pay');
        game = confirm(game);
      } else {
        expect(game.activeEffect?.stepId).toBe('CONFIRM_ONLY_EFFECT');
        game = confirm(game);
        expect(game.activeEffect?.stepId).toBe('HS_BP8_019_PAY_ENERGY_RECYCLE');
        game = confirm(game, null, 'pay');
      }
      expect(game.pendingAbilities).toHaveLength(0);
      expect(game.activeEffect).toBeNull();
      expect(game.players[0].mainDeck.cardIds).toHaveLength(35);
      expect(score(game)).toBe(recycleFirst ? 2 : 0);
    }
  );
  it('a real LIVE_START event queues both library paragraphs independently', () => {
    const game = setup('PL!HS-bp8-019');
    const started = emitGameEvent(game, createLiveStartEvent(P1, ['live']));
    const queued = enqueueTriggeredCardEffects(started, [TriggerCondition.ON_LIVE_START]);
    expect(queued.pendingAbilities.map((p) => p.abilityId)).toEqual(
      expect.arrayContaining([RECYCLE, LIBRARY])
    );
    expect(queued.pendingAbilities).toHaveLength(2);
    expect(run(queued).activeEffect?.stepId).toBe('SELECT_NEXT_PENDING_ABILITY');
  });
  it('ordered batch bypasses confirm-only while preserving the real payment interaction', () => {
    let game = waiting(
      energy(
        deck(setup('PL!HS-bp8-019', [member('cerise', P1, { unitName: 'スリーズブーケ' })]), 34)
      ),
      [member('low', P1, { cost: 9 })]
    );
    game = run(pending(pending(game, RECYCLE), LIBRARY));
    game = confirm(game, undefined, undefined, true);
    expect(game.activeEffect?.stepId).toBe('HS_BP8_019_PAY_ENERGY_RECYCLE');
    game = confirm(game, null, 'pay');
    expect(game.activeEffect).toBeNull();
    expect(score(game)).toBe(2);
  });
});

describe('Tomodachi ni nareru basho optional draw and target', () => {
  function scenario(hasTarget = true) {
    const own = hasTarget
      ? [
          member('target', P1, { unitName: 'みらくらぱーく!', cost: 10 }),
          member('too-low', P1, { unitName: 'みらくらぱーく!', cost: 9 }),
        ]
      : [];
    let game = setup('PL!HS-bp8-022', own);
    game = registerCards(game, [member('drawn', P2)]);
    return updatePlayer(game, P2, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: ['drawn'] },
    }));
  }
  it('declining does not draw or reward; forged option does not advance', () => {
    const game = run(pending(scenario(), FRIEND));
    expect(game.activeEffect).toMatchObject({
      canSkipSelection: true,
      skipSelectionLabel: '不发动',
      selectableOptions: [{ id: 'draw', label: '让对方抽1张卡' }],
    });
    expect(confirm(game, null, 'forged')).toBe(game);
    const result = confirm(game, null);
    expect(result.players[1].hand.cardIds).toHaveLength(0);
    expect(result.activeEffect).toBeNull();
  });
  it('draws as an effect before mandatory selection of effective cost>=10 and gives TARGET_MEMBER heart', () => {
    let game = confirm(run(pending(scenario(), FRIEND)), null, 'draw');
    expect(game.players[1].hand.cardIds).toEqual(['drawn']);
    expect(game.activeEffect?.selectableCardIds).toEqual(['target']);
    expectDirectCardSubmissionWindow(game, ['target']);
    expect(game.activeEffect?.canSkipSelection).toBe(false);
    expect(game.actionHistory.some((a) => a.type === 'PAY_COST')).toBe(false);
    expect(confirm(game, 'too-low')).toBe(game);
    game = updatePlayer(game, P1, (p) => ({ ...p, liveZone: { ...p.liveZone, cardIds: [] } }));
    game = submitSingleCardCommand(game, 'target');
    expect(getMemberEffectiveHeartIcons(game, P1, 'target')).toContainEqual({
      color: HeartColor.PINK,
      count: 1,
    });
    expect(game.liveResolution.liveModifiers.find((m) => m.kind === 'HEART')).toMatchObject({
      target: 'TARGET_MEMBER',
      sourceCardId: 'live',
      targetMemberCardId: 'target',
    });
    expect(game.activeEffect).toBeNull();
    game = removeStageMemberBoundLiveModifiers(game, ['target']);
    expect(getMemberEffectiveHeartIcons(targetReenters(game, 'target'), P1, 'target')).toEqual([]);
  });
  it('filters and revalidates effective costs: 9+1 is eligible, 10-1 is excluded', () => {
    let game = scenario();
    game = addLiveModifier(game, {
      kind: 'MEMBER_COST',
      playerId: P1,
      memberCardId: 'too-low',
      countDelta: 1,
    });
    game = addLiveModifier(game, {
      kind: 'MEMBER_COST',
      playerId: P1,
      memberCardId: 'target',
      countDelta: -1,
    });
    game = confirm(run(pending(game, FRIEND)), null, 'draw');
    expect(game.activeEffect?.selectableCardIds).toEqual(['too-low']);
    game = addLiveModifier(game, {
      kind: 'MEMBER_COST',
      playerId: P1,
      memberCardId: 'too-low',
      countDelta: -1,
    });
    game = confirm(game, 'too-low');
    expect(getMemberEffectiveHeartIcons(game, P1, 'too-low')).toEqual([]);
    expect(game.players[1].hand.cardIds).toEqual(['drawn']);
    expect(game.activeEffect).toBeNull();
  });
  it('can draw with no target and does not roll the opponent draw back', () => {
    const game = confirm(run(pending(scenario(false), FRIEND)), null, 'draw');
    expect(game.players[1].hand.cardIds).toEqual(['drawn']);
    expect(game.activeEffect).toBeNull();
  });
  it('refreshes before drawing and records the actual draw', () => {
    let game = waiting(scenario(), [member('waiting-draw1', P2), member('waiting-draw2', P2)], P2);
    game = updatePlayer(game, P2, (p) => ({ ...p, mainDeck: { ...p.mainDeck, cardIds: [] } }));
    game = confirm(run(pending(game, FRIEND)), null, 'draw');
    expect(game.players[1].hand.cardIds).toHaveLength(1);
    expect(game.players[1].mainDeck.cardIds).toHaveLength(1);
    expect(
      game.actionHistory.some((a) => a.type === 'RULE_ACTION' && a.payload.type === 'REFRESH')
    ).toBe(true);
    expect(game.activeEffect?.selectableCardIds).toEqual(['target']);
  });
  it('the chosen draw branch still grants its reward when the opponent has no cards to draw', () => {
    let game = updatePlayer(scenario(), P2, (p) => ({
      ...p,
      mainDeck: { ...p.mainDeck, cardIds: [] },
    }));
    game = confirm(run(pending(game, FRIEND)), null, 'draw');
    expect(game.players[1].hand.cardIds).toEqual([]);
    expect(game.activeEffect?.selectableCardIds).toEqual(['target']);
    game = confirm(game, 'target');
    expect(getMemberEffectiveHeartIcons(game, P1, 'target')).toContainEqual({
      color: HeartColor.PINK,
      count: 1,
    });
  });
  it('stale same-ID target receives nothing while the completed opponent draw remains', () => {
    let game = confirm(run(pending(scenario(), FRIEND)), null, 'draw');
    game = confirm(targetReenters(game, 'target'), 'target');
    expect(game.players[1].hand.cardIds).toEqual(['drawn']);
    expect(getMemberEffectiveHeartIcons(game, P1, 'target')).toEqual([]);
    expect(game.activeEffect).toBeNull();
  });
});

describe('Tomodachi success recovery', () => {
  it('a real successful-LIVE event queues the recovery paragraph', () => {
    const game = emitGameEvent(setup('PL!HS-bp8-022'), createLiveSuccessEvent(P1, ['live'], 3));
    const queued = enqueueTriggeredCardEffects(game, [TriggerCondition.ON_LIVE_SUCCESS]);
    expect(queued.pendingAbilities.map((p) => p.abilityId)).toEqual([RECOVER]);
  });
  it('requires one Hasunosora LIVE, supports departed source and rehydrates its public selection before moving', () => {
    const eligible = createNovember07DraftCard('PL!HS-ad2-004', P1, 'eligible');
    const other = createNovember07DraftCard('PL!-bp8-019', P1, 'other');
    let game = waiting(setup('PL!HS-bp8-022'), [eligible, other, member('member')]);
    game = updatePlayer(game, P1, (p) => ({ ...p, liveZone: { ...p.liveZone, cardIds: [] } }));
    game = run(pending(game, RECOVER));
    expect(game.activeEffect?.selectableCardIds).toEqual(['eligible']);
    expectDirectCardSubmissionWindow(game, ['eligible']);
    expect(game.activeEffect?.canSkipSelection).toBe(false);
    expect(confirm(game, 'other')).toBe(game);
    let now = 10_000;
    const session = createGameSession({ now: () => now });
    session.restoreRuntimeState({
      authorityState: { ...game, isStarted: true },
      currentPublicSeq: 0,
    });
    const selection = session.executeCommand(
      createConfirmEffectStepCommand(P1, game.activeEffect!.id, 'eligible')
    );
    expect(selection.success, selection.error).toBe(true);
    expect(session.state!.activeEffect?.stepId).toBe('COMMON_PUBLIC_CARD_SELECTION_CONFIRMATION');
    expect(session.state!.players[0].waitingRoom.cardIds).toContain('eligible');
    expect(session.state!.players[0].hand.cardIds).not.toContain('eligible');
    expect(session.state!.activeEffect?.revealedCardIds).toEqual(['eligible']);
    const deadline = session.state!.activeEffect!.publicCardSelectionAutoAdvanceAt!;
    session.restoreRuntimeState({
      authorityState: structuredClone(session.state!),
      currentPublicSeq: 0,
    });
    now = deadline;
    const auto = session.executeCommand(
      createAutoAdvancePublicCardSelectionCommand(P2, session.state!.activeEffect!.id, deadline)
    );
    expect(auto.success, auto.error).toBe(true);
    expect(session.state!.players[0].hand.cardIds).toContain('eligible');
    expect(session.state!.players[0].waitingRoom.cardIds).not.toContain('eligible');
    expect(session.state!.activeEffect).toBeNull();
  });
  it('a public selected card that leaves and re-enters the waiting room is not the old selected object', () => {
    const eligible = createNovember07DraftCard('PL!HS-ad2-004', P1, 'eligible');
    let game = run(pending(waiting(setup('PL!HS-bp8-022'), [eligible]), RECOVER));
    game = confirm(game, 'eligible');
    expect(game.activeEffect?.stepId).toBe('COMMON_PUBLIC_CARD_SELECTION_CONFIRMATION');
    game = emitGameEvent(game, createEnterWaitingRoomEvent(['eligible'], ZoneType.HAND, P1, P1));
    game = confirm(structuredClone(game));
    expect(game.players[0].waitingRoom.cardIds).toContain('eligible');
    expect(game.players[0].hand.cardIds).not.toContain('eligible');
    expect(game.activeEffect).toBeNull();
    expect(game.actionHistory.at(-1)?.payload.step).toBe('STALE_SELECTION_NO_LONGER_ELIGIBLE');
  });
  it('no target shows confirm-only and ordered resolution completes it without another confirm', () => {
    const single = run(pending(setup('PL!HS-bp8-022'), RECOVER));
    expect(single.activeEffect?.stepId).toBe('CONFIRM_ONLY_EFFECT');
    expect(confirm(single).activeEffect).toBeNull();
    let game = setup('PL!HS-bp8-022');
    game = run(pending(pending(game, RECOVER), FRIEND));
    game = confirm(game, undefined, undefined, true);
    expect(game.activeEffect?.stepId).toBe('HS_BP8_022_OPTIONAL_OPPONENT_DRAW');
    expect(confirm(game, null).activeEffect).toBeNull();
  });
});

describe('对墙模拟加成', () => {
  function soloFixture(phase = GamePhase.MAIN_PHASE) {
    const target = member('target', P1, { name: '高坂穗乃果', groupNames: ['μ’s'] });
    const game = deck(setup('PL!-bp8-024-L', [target]), 16);
    return {
      ...game,
      currentPhase: phase,
      currentSubPhase:
        phase === GamePhase.PERFORMANCE_PHASE
          ? SubPhase.PERFORMANCE_LIVE_START_EFFECTS
          : SubPhase.NONE,
      isStarted: true,
      manualOperationMode: 'RULES' as const,
    };
  }
  function restore(
    game: GameState,
    gameMode = GameMode.SOLITAIRE,
    allowLocalDebugMemberBonuses = false
  ) {
    const session = createGameSession({ gameMode, allowLocalDebugMemberBonuses });
    session.restoreRuntimeState({ authorityState: game, currentPublicSeq: 0 });
    return session;
  }
  function edit(session: ReturnType<typeof restore>, blade: number, red = 0, playerId = P1) {
    const view = session.getPlayerViewState(playerId)!.match.solitaireBonus!;
    return {
      type: GameCommandType.SET_SOLITAIRE_MEMBER_BONUS as const,
      playerId,
      timestamp: 1,
      windowId: view.windowId,
      cardId: view.members[0]!.cardId,
      lifecycleId: view.members[0]!.lifecycleId,
      blade,
      hearts: red ? [{ color: HeartColor.RED, count: red }] : [],
    };
  }
  function checkpoint(game: GameState) {
    return rehydrateAuthorityGameState(
      serializeReplayPayload(game, 'AUTHORITY_GAME_STATE', GAME_STATE_SCHEMA_VERSION)
    );
  }
  it('replaces per-member settings in the main phase, supports undo and rejects other seats, stale targets and other modes', () => {
    const game = soloFixture();
    const solo = restore(game);
    const command = edit(solo, 2, 1);
    expect(solo.executeCommand(command).success).toBe(true);
    expect(solo.executeCommand(command).success).toBe(true);
    expect(getMemberEffectiveBladeCount(solo.state!, P1, 'target')).toBe(3);
    expect(getMemberEffectiveHeartIcons(checkpoint(solo.state!), P1, 'target')).toEqual([
      { color: HeartColor.RED, count: 1 },
    ]);
    expect(solo.executeCommand(edit(solo, 1)).success).toBe(true);
    expect(getMemberEffectiveBladeCount(solo.state!, P1, 'target')).toBe(2);
    expect(solo.undoLastStep().success).toBe(true);
    expect(getMemberEffectiveBladeCount(solo.state!, P1, 'target')).toBe(3);
    for (const change of [
      { playerId: P2 },
      { cardId: 'live' },
      { lifecycleId: 'old' },
      { windowId: 'old' },
      { blade: -1 },
      { blade: Infinity },
    ])
      expect(solo.executeCommand({ ...command, ...change }).success).toBe(false);
    const debug = restore(game, GameMode.DEBUG);
    expect(debug.executeCommand(command).success).toBe(false);
    expect(debug.getPlayerViewState(P1)!.match.solitaireBonus).toBeUndefined();
    expect(solo.getPlayerViewState(P2)!.match.solitaireBonus).toBeUndefined();
  });
  it('scopes local debug edits and clears to the active seat and its own members', () => {
    const stage = setup('PL!-bp8-024-L', [member('left', P1)], [member('right', P2)]);
    const first = restore(
      { ...soloFixture(), players: stage.players, cardRegistry: stage.cardRegistry },
      GameMode.DEBUG,
      true
    );
    expect(first.executeCommand(edit(first, 3, 1)).success).toBe(true);
    const firstCommand = edit(first, 0);
    expect(first.executeCommand(edit(first, 2, 1, P2)).success).toBe(false);
    const second = restore({ ...first.state!, activePlayerIndex: 1 }, GameMode.DEBUG, true);
    const command = edit(second, 2, 1, P2);
    expect(command.cardId).toBe('right');
    expect(
      second.executeCommand({
        ...command,
        cardId: firstCommand.cardId,
        lifecycleId: firstCommand.lifecycleId,
      }).success
    ).toBe(false);
    const hearts = [
      { color: HeartColor.RED, count: 1 },
      { color: HeartColor.BLUE, count: 2 },
    ];
    expect(second.executeCommand({ ...command, hearts }).success).toBe(true);
    expect(getMemberEffectiveHeartIcons(second.state!, P2, 'right')).toEqual(hearts);
    expect(getMemberEffectiveBladeCount(second.state!, P2, 'right')).toBe(3);
    expect(second.executeCommand(edit(second, 0, 0, P2)).success).toBe(true);
    expect(getMemberEffectiveHeartIcons(second.state!, P2, 'right')).toEqual([]);
    expect(getMemberEffectiveBladeCount(second.state!, P2, 'right')).toBe(1);
    expect(getMemberEffectiveBladeCount(second.state!, P1, 'left')).toBe(4);
    second.gameMode = GameMode.SOLITAIRE;
    expect(second.getPlayerViewState(P2)!.match.solitaireBonus).toBeUndefined();
    expect(second.executeCommand(command).success).toBe(false);
  });

  it('applies a queued second-seat edit after its effect and locks its blade during judgment', () => {
    const song = createNovember07DraftCard('PL!-bp8-024-L', P2, 'second-live');
    const stage = registerCards(
      setup('PL!-bp8-024-L', [], [member('right', P2, { groupNames: ['μ’s'] })]),
      [song]
    );
    const game = updatePlayer(
      {
        ...soloFixture(GamePhase.PERFORMANCE_PHASE),
        players: stage.players,
        cardRegistry: stage.cardRegistry,
        activePlayerIndex: 1,
      },
      P2,
      (p) => ({
        ...p,
        liveZone: addCardToStatefulZone(p.liveZone, song.instanceId, face),
      })
    );
    const session = restore(run(pending(game, SUNNY, song.instanceId, P2)), GameMode.DEBUG, true);
    expect(session.executeCommand(edit(session, 3, 2, P2)).success).toBe(true);
    expect(getMemberEffectiveBladeCount(session.state!, P2, 'right')).toBe(1);
    const resumed = restore(checkpoint(session.state!), GameMode.DEBUG, true);
    const completed = resumed.executeCommand(
      createConfirmEffectStepCommand(P2, resumed.state!.activeEffect!.id, 'right')
    );
    expect(completed.success, completed.error).toBe(true);
    expect(getMemberEffectiveBladeCount(completed.gameState, P2, 'right')).toBe(4);
    expect(getMemberEffectiveHeartIcons(completed.gameState, P2, 'right')).toEqual([
      { color: HeartColor.RED, count: 2 },
    ]);
    const judgment = restore(
      { ...completed.gameState, currentSubPhase: SubPhase.PERFORMANCE_JUDGMENT },
      GameMode.DEBUG,
      true
    );
    expect(judgment.executeCommand(edit(judgment, 0, 0, P2)).success).toBe(false);
    expect(judgment.executeCommand(edit(judgment, 3, 0, P2)).success).toBe(true);
    expect(getMemberEffectiveBladeCount(judgment.state!, P2, 'right')).toBe(4);
    expect(getMemberEffectiveHeartIcons(judgment.state!, P2, 'right')).toEqual([]);
  });

  it('cancels a pending bonus and defers the removal of an already applied bonus', () => {
    const phase = soloFixture(GamePhase.PERFORMANCE_PHASE);
    const solo = restore(phase);
    const mixed = { ...edit(solo, 2), hearts: [
      { color: HeartColor.RED, count: 1 },
      { color: HeartColor.BLUE, count: 2 },
    ] };
    const deferred = restore(run(pending(phase, SUNNY)));
    expect(deferred.executeCommand({ ...mixed, windowId: edit(deferred, 2).windowId }).success).toBe(true);
    expect(deferred.executeCommand(edit(deferred, 0)).success).toBe(true);
    expect(deferred.state!.liveResolution.pendingSolitaireBonuses).toBeUndefined();

    expect(solo.executeCommand(mixed).success).toBe(true);
    const resolving = restore(run(pending(solo.state!, SUNNY)));
    expect(resolving.executeCommand(edit(resolving, 0)).success).toBe(true);
    expect(getMemberEffectiveHeartIcons(resolving.state!, P1, 'target')).toEqual(mixed.hearts);
    const completed = confirm(resolving.state!, 'target');
    expect(getMemberEffectiveHeartIcons(completed, P1, 'target')).toEqual([]);
    expect(getMemberEffectiveBladeCount(completed, P1, 'target')).toBe(1);
  });
  it('restores a queued edit, runs it after SUNNY DAY SONG and before the next ability, then locks the actual cheer batch', () => {
    const stage = soloFixture(GamePhase.PERFORMANCE_PHASE);
    const started = run(pending(stage, SUNNY));
    const solo = restore(started);
    expect(solo.executeCommand(edit(solo, 2, 4)).success).toBe(true);
    expect(solo.executeCommand(edit(solo, 3, 4)).success).toBe(true);
    expect(getMemberEffectiveBladeCount(solo.state!, P1, 'target')).toBe(1);
    expect(getMemberEffectiveHeartIcons(solo.state!, P1, 'target')).toEqual([]);
    const chase = createCardInstance(
      {
        cardCode: 'PL!N-bp5-028-L',
        name: 'CHASE!',
        cardType: CardType.LIVE,
        score: 1,
        requirements: createHeartRequirement({ [HeartColor.PINK]: 2, [HeartColor.YELLOW]: 1 }),
      },
      P1,
      'chase'
    );
    let next = registerCards(checkpoint(solo.state!), [chase]);
    next = updatePlayer(next, P1, (p) => ({
      ...p,
      liveZone: addCardToStatefulZone(p.liveZone, 'chase', face),
    }));
    const afterRestore = restore(
      pending(
        next,
        IDs.N_BP5_028_LIVE_START_RED_HEART_MEMBER_THIS_LIVE_SCORE_REQUIREMENT_ABILITY_ID,
        'chase'
      )
    );
    const selected = afterRestore.executeCommand(
      createConfirmEffectStepCommand(P1, afterRestore.state!.activeEffect!.id, 'target')
    );
    expect(selected.success, selected.error).toBe(true);
    expect(getMemberEffectiveBladeCount(selected.gameState, P1, 'target')).toBe(4);
    // The next queued ability needs four effective red hearts. Its confirmed result proves ordering.
    if (afterRestore.state!.activeEffect) {
      const resolve = afterRestore.executeCommand(
        createConfirmEffectStepCommand(P1, afterRestore.state!.activeEffect.id)
      );
      expect(resolve.success, resolve.error).toBe(true);
    }
    expect(getLiveCardScoreModifier(afterRestore.state!.liveResolution, 'chase')).toBe(2);
    const cheer = afterRestore.executeCommand(
      createConfirmStepCommand(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS)
    );
    expect(cheer.success, cheer.error).toBe(true);
    expect(cheer.gameState.liveResolution.firstPlayerCheerCardIds).toHaveLength(4);
    expect(afterRestore.executeCommand(edit(afterRestore, 4)).success).toBe(false);
    expect(afterRestore.executeCommand(edit(afterRestore, 3, 2)).success).toBe(true);
    expect(afterRestore.state!.liveResolution.firstPlayerCheerCardIds).toHaveLength(4);
  });
  it('clears the bonus at settlement and keeps the printed member for the following turn', () => {
    const solo = restore(soloFixture());
    expect(solo.executeCommand(edit(solo, 2, 1)).success).toBe(true);
    const end = gameService.finalizeLiveResult({
      ...solo.state!,
      currentPhase: GamePhase.LIVE_RESULT_PHASE,
      currentSubPhase: SubPhase.RESULT_SETTLEMENT,
    });
    expect(end.success).toBe(true);
    expect(getMemberEffectiveBladeCount(end.gameState, P1, 'target')).toBe(1);
    expect(getMemberEffectiveHeartIcons(end.gameState, P1, 'target')).toEqual([]);
  });

  it('holds a bonus through intermediate target and name steps of the same effect', () => {
    const duo = member('target', P1, {
      cardCode: 'PL!-pb2-000-R',
      name: '星空凛&小泉花阳',
      groupNames: ['μ’s'],
    });
    const game = setup('PL!-bp8-024-L', [duo], [member('rin', P2, { name: '星空凛' })]);
    const started = run(
      pending(
        {
          ...soloFixture(GamePhase.PERFORMANCE_PHASE),
          cardRegistry: game.cardRegistry,
          players: game.players,
        },
        SUNNY
      )
    );
    const solo = restore(started);
    expect(solo.executeCommand(edit(solo, 2)).success).toBe(true);
    const intermediate = solo.executeCommand(
      createConfirmEffectStepCommand(P1, solo.state!.activeEffect!.id, 'target')
    );
    expect(intermediate.gameState.activeEffect?.selectableOptions?.length).toBe(2);
    expect(getMemberEffectiveBladeCount(intermediate.gameState, P1, 'target')).toBe(1);
    expect(intermediate.gameState.liveResolution.pendingSolitaireBonuses).toHaveLength(1);
    const completed = confirm(intermediate.gameState, null, '星空凛');
    expect(getMemberEffectiveBladeCount(completed, P1, 'target')).toBe(3);
    expect(completed.liveResolution.pendingSolitaireBonuses).toBeUndefined();
  });

  it('discards queued bonuses if the member leaves and re-enters before the effect ends', () => {
    const game = run(pending(soloFixture(GamePhase.PERFORMANCE_PHASE), SUNNY));
    const solo = restore(game);
    expect(solo.executeCommand(edit(solo, 2)).success).toBe(true);
    const reentry = emitGameEvent(
      solo.state!,
      createEnterStageEvent('target', ZoneType.HAND, SlotPosition.LEFT, P1, P1)
    );
    const ended = confirm(reentry, 'target');
    expect(ended.liveResolution.pendingSolitaireBonuses).toBeUndefined();
    expect(getMemberEffectiveBladeCount(ended, P1, 'target')).toBe(1);
  });
});
