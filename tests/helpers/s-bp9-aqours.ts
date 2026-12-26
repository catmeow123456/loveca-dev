import { expect } from 'vitest';
import { getCardAbilityDefinitionsForCardCode } from '../../src/application/card-effects/definitions/lookup';
import { createConfirmSubPhaseAction, GameActionType } from '../../src/application/actions';
import { createGameSession } from '../../src/application/game-session';
import { GameService } from '../../src/application/game-service';
import {
  createHeartRequirement,
  type BladeHearts,
  type HeartIcon,
} from '../../src/domain/entities/card';
import { emitGameEvent, type GameState } from '../../src/domain/entities/game';
import { createLiveStartEvent } from '../../src/domain/events/game-events';
import {
  CardType,
  EffectWindowType,
  GamePhase,
  SubPhase,
  TriggerCondition,
  TurnType,
} from '../../src/shared/types/enums';
import rows from '../fixtures/s-bp9-aqours.json';
import { confirm, live, liveZone, member, P1, setState } from './modifier-workflow-fixtures';

export function sessionFor(game: GameState) {
  const session = createGameSession();
  session.restoreRuntimeState({ authorityState: game, currentPublicSeq: 0 });
  return session;
}

export function yoshiko() {
  const row = rows.MEMBER;
  return member(row.cardCode, 'yoshiko', P1, {
    ...row,
    name: row.nameCn,
    cardText: row.cardTextCn,
    workNames: undefined,
    cardType: CardType.MEMBER,
    hearts: row.hearts as HeartIcon[],
    bladeHearts: row.bladeHearts as BladeHearts,
  });
}

export function daydream() {
  const row = rows.LIVE;
  return live(row.cardCode, 'daydream', {
    ...row,
    name: row.nameCn,
    cardText: row.cardTextCn,
    workNames: undefined,
    cardType: CardType.LIVE,
    unitName: undefined,
    unitNameRaw: undefined,
    requirements: createHeartRequirement(
      Object.fromEntries(row.requirements.map(({ color, count }) => [color, count]))
    ),
    bladeHearts: row.bladeHearts as BladeHearts,
  });
}

export function checkPrints(type: keyof typeof rows, ids: string[]) {
  const row = rows[type];
  const text = row.cardTextCn.split('\n\n');
  for (const code of [row.cardCode, row.cardCode.replace(/-[^-]+$/, '-R')]) {
    const defs = getCardAbilityDefinitionsForCardCode(code);
    expect(defs.map((d) => d.abilityId)).toEqual(ids);
    expect(defs.map((d) => d.effectText)).toEqual(text);
    expect(defs.every((d) => d.implemented)).toBe(true);
    if (type === 'MEMBER') expect(defs[0].activatedUi?.text).toBe(text[0]);
  }
}

export function openLive(game: GameState) {
  const service = new GameService();
  const song = daydream();
  const liveGame = liveZone(game, song);
  const started = service.executeCheckTiming(
    emitGameEvent(
      {
        ...liveGame,
        manualOperationMode: 'RULES',
        currentPhase: GamePhase.PERFORMANCE_PHASE,
        currentSubPhase: SubPhase.PERFORMANCE_LIVE_START_EFFECTS,
        currentTurnType: TurnType.FIRST_PLAYER_TURN,
        firstPlayerIndex: 0,
        activePlayerIndex: 0,
        effectWindowType: EffectWindowType.LIVE_START,
        liveResolution: { ...game.liveResolution, isInLive: true, performingPlayerId: P1 },
      },
      createLiveStartEvent(P1, [song.instanceId])
    ),
    [TriggerCondition.ON_LIVE_START]
  );
  expect(started.success).toBe(true);
  return sessionFor(started.gameState);
}

export function cheer(session: ReturnType<typeof sessionFor>) {
  expect(confirm(session, P1).success).toBe(true);
  const result = new GameService().processAction(
    session.state!,
    createConfirmSubPhaseAction(P1, SubPhase.PERFORMANCE_LIVE_START_EFFECTS)
  );
  expect(result.success).toBe(true);
  setState(session, result.gameState);
}

export function judge(session: ReturnType<typeof sessionFor>) {
  const result = new GameService().processAction(session.state!, {
    type: GameActionType.CONFIRM_JUDGMENT,
    playerId: P1,
    judgmentResults: new Map(),
    timestamp: Date.now(),
  });
  expect(result.success).toBe(true);
  setState(session, result.gameState);
  return result.gameState.liveResolution.liveResults.get('daydream');
}
