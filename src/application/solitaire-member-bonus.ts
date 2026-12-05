import { getActivePlayer, getPlayerById, type GameState } from '../domain/entities/game.js';
import type { PlayerState } from '../domain/entities/player.js';
import type { SetSolitaireMemberBonusCommand } from './game-commands.js';
import { getStageMemberLifecycleId } from '../domain/rules/card-lifecycle.js';
import { replaceLiveModifier } from '../domain/rules/live-modifiers.js';
import { GameMode, GamePhase, HeartColor, SlotPosition, SubPhase } from '../shared/types/enums.js';
import {
  MAX_SOLITAIRE_BONUS,
  type SolitaireBonusView,
  type SolitaireMemberBonus,
} from '../shared/types/solitaire-member-bonus.js';
import { ABILITY_ORDER_SELECTION_ID } from './card-effects/runtime/pending-order-query.js';

const bonusId = 'system:solitaire-member-bonus';
const colors = Object.values(HeartColor);

function appliedBonus(game: GameState, cardId: string): SolitaireMemberBonus {
  let blade = 0;
  const hearts = [];
  for (const m of game.liveResolution.liveModifiers) {
    if (
      (m.kind !== 'BLADE' && m.kind !== 'HEART') ||
      m.target !== 'TARGET_MEMBER' ||
      m.targetMemberCardId !== cardId ||
      !(m.abilityId === bonusId || m.abilityId?.startsWith(bonusId + ':'))
    )
      continue;
    if (m.kind === 'BLADE') blade = m.countDelta;
    else hearts.push(...m.hearts);
  }
  return { blade, hearts };
}

export function getMemberBonusPlayer(
  game: GameState,
  playerId: string,
  gameMode?: GameMode,
  allowLocalDebugMemberBonuses = false
): PlayerState | null {
  if (gameMode === GameMode.SOLITAIRE) {
    return game.players[0].id === playerId ? game.players[0] : null;
  }
  return gameMode === GameMode.DEBUG && allowLocalDebugMemberBonuses
    ? getPlayerById(game, playerId)
    : null;
}

function getBonusWindow(game: GameState, player: PlayerState) {
  const phase = game.currentPhase;
  const judgment = game.currentSubPhase === SubPhase.PERFORMANCE_JUDGMENT;
  const effect = game.activeEffect;
  let blockedReason: string | null = null;
  if (game.isEnded) blockedReason = '对局已结束';
  else if (getActivePlayer(game).id !== player.id) blockedReason = '请在该玩家的行动阶段调整';
  else if (!(
    phase === GamePhase.MAIN_PHASE ||
    phase === GamePhase.ACTIVE_PHASE ||
    phase === GamePhase.ENERGY_PHASE ||
    phase === GamePhase.DRAW_PHASE ||
    phase === GamePhase.LIVE_SET_PHASE ||
    (phase === GamePhase.PERFORMANCE_PHASE &&
      (judgment || game.currentSubPhase === SubPhase.PERFORMANCE_LIVE_START_EFFECTS))
  ))
    blockedReason = '在己方通常阶段、放置 LIVE 或演出时可调整';
  else if (
    judgment &&
    player.liveZone.cardIds.some((id) => game.liveResolution.liveResults.has(id))
  )
    blockedReason = '本次 LIVE 已完成判定';
  else if (
    game.entranceRuntime?.pending ||
    game.pendingCostPayment ||
    game.pendingSpecialMemberPlay ||
    (game.inspectionContext && !effect)
  )
    blockedReason = '请先完成当前操作';
  return {
    windowId: JSON.stringify([
      game.turnCount,
      phase,
      game.currentSubPhase,
      effect?.id ?? null,
      effect?.stepId ?? null,
    ]),
    blockedReason,
    bladeLocked: judgment || phase === GamePhase.LIVE_RESULT_PHASE,
    deferred: !!effect && effect.abilityId !== ABILITY_ORDER_SELECTION_ID,
  };
}

export function projectSolitaireBonus(game: GameState, player: PlayerState): SolitaireBonusView {
  return {
    ...getBonusWindow(game, player),
    members: Object.values(SlotPosition).flatMap((slot) => {
      const cardId = player.memberSlots.slots[slot];
      if (!cardId) return [];
      const lifecycleId = getStageMemberLifecycleId(game, cardId);
      const pending = game.liveResolution.pendingSolitaireBonuses?.find(
        (edit) => edit.cardId === cardId && edit.lifecycleId === lifecycleId
      );
      return [
        {
          cardId,
          lifecycleId,
          slot,
          applied: appliedBonus(game, cardId),
          ...(pending ? { pending: { blade: pending.blade, hearts: pending.hearts } } : {}),
        },
      ];
    }),
  };
}

export function validateSolitaireBonus(
  game: GameState,
  edit: SetSolitaireMemberBonusCommand
): string | null {
  const player = getPlayerById(game, edit.playerId);
  if (!player) return '当前玩家无效';
  const window = getBonusWindow(game, player);
  if (window.blockedReason) return window.blockedReason;
  if (edit.windowId !== window.windowId) return '操作时点已变化，请重新选择';
  if (
    typeof edit.cardId !== 'string' ||
    !edit.cardId ||
    !Object.values(player.memberSlots.slots).includes(edit.cardId) ||
    edit.lifecycleId !== getStageMemberLifecycleId(game, edit.cardId)
  )
    return '目标成员已离场';
  const valid = (n: number) => Number.isInteger(n) && n >= 0 && n <= MAX_SOLITAIRE_BONUS;
  if (
    !valid(edit.blade) ||
    !Array.isArray(edit.hearts) ||
    edit.hearts.length > colors.length ||
    edit.hearts.some((h) => !h || !colors.includes(h.color) || !valid(h.count) || h.count === 0) ||
    new Set(edit.hearts.map((h) => h.color)).size !== edit.hearts.length
  )
    return '加成数量或心的颜色无效';
  if (window.bladeLocked && edit.blade !== appliedBonus(game, edit.cardId).blade)
    return '已进入应援判定，棒数已锁定';
  return null;
}

function applyBonus(
  game: GameState,
  edit: SolitaireMemberBonus,
  cardId: string,
  playerId: string
): GameState {
  const applied = appliedBonus(game, cardId);
  const target = {
    target: 'TARGET_MEMBER',
    targetMemberCardId: cardId,
    sourceCardId: cardId,
    playerId,
    abilityId: bonusId,
  } as const;
  if (applied.blade !== edit.blade) {
    game = replaceLiveModifier(
      game,
      { ...target, kind: 'BLADE' },
      edit.blade ? { ...target, kind: 'BLADE', countDelta: edit.blade } : null
    );
  }
  for (const color of colors) {
    const count = edit.hearts.find((h) => h.color === color)?.count ?? 0;
    if ((applied.hearts.find((h) => h.color === color)?.count ?? 0) === count) continue;
    const heart = { ...target, kind: 'HEART', abilityId: bonusId + ':' + color } as const;
    game = replaceLiveModifier(
      game,
      heart,
      count ? { ...heart, hearts: [{ color, count }] } : null
    );
  }
  return game;
}

export function setSolitaireBonus(
  game: GameState,
  edit: SetSolitaireMemberBonusCommand
): GameState {
  if (!getBonusWindow(game, getActivePlayer(game)).deferred) {
    return applyBonus(game, edit, edit.cardId, edit.playerId);
  }
  // Store only the authorized fields; a queued replacement for one member leaves other targets intact.
  const { cardId, lifecycleId, blade } = edit;
  const hearts = edit.hearts.map(({ color, count }) => ({ color, count }));
  const { pendingSolitaireBonuses = [], ...liveResolution } = game.liveResolution;
  const remaining = pendingSolitaireBonuses.filter((p) => p.cardId !== cardId);
  const applied = appliedBonus(game, cardId);
  // Clearing an unapplied edit cancels it. A change to an existing bonus still waits for the effect.
  const matchesApplied =
    blade === applied.blade &&
    hearts.length === applied.hearts.length &&
    hearts.every((h) => applied.hearts.some((a) => a.color === h.color && a.count === h.count));
  if (!matchesApplied)
    remaining.push({ playerId: edit.playerId, cardId, lifecycleId, blade, hearts });
  return {
    ...game,
    liveResolution: {
      ...liveResolution,
      ...(remaining.length ? { pendingSolitaireBonuses: remaining } : {}),
    },
  };
}

export function finishPendingSolitaireBonuses(game: GameState): GameState {
  const pending = game.liveResolution.pendingSolitaireBonuses;
  if (!pending?.length || game.activeEffect) return game;
  const { pendingSolitaireBonuses: _finished, ...liveResolution } = game.liveResolution;
  let state: GameState = { ...game, liveResolution };
  for (const edit of pending) {
    // Older solitaire checkpoints only contain edits for the first seat.
    const player =
      edit.playerId === undefined ? state.players[0] : getPlayerById(state, edit.playerId);
    if (
      player &&
      Object.values(player.memberSlots.slots).includes(edit.cardId) &&
      getStageMemberLifecycleId(state, edit.cardId) === edit.lifecycleId
    )
      state = applyBonus(state, edit, edit.cardId, player.id);
  }
  return state;
}
