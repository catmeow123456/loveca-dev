import { expect } from 'vitest';
import { createPlayMemberToSlotCommand } from '../../src/application/game-commands';
import { createGameSession } from '../../src/application/game-session';
import { createCardInstance, createHeartIcon } from '../../src/domain/entities/card';
import { updatePlayer } from '../../src/domain/entities/game';
import { addCardToStatefulZone } from '../../src/domain/entities/zone';
import { CardType, GamePhase, HeartColor, SlotPosition } from '../../src/shared/types/enums';
import { gameWith, hand, member, P1, P2, stage } from './modifier-workflow-fixtures';
import { getNovember20MemberData } from './november-20-draft-effects';
import { getNovember27MemberData } from './november-27-draft-effects';

export const you = getNovember27MemberData('PL!S-pb2-014');
export const hanamaru = getNovember20MemberData('PL!S-pb2-016');
export function playEnergyPlacement(
  data: typeof you,
  own: boolean,
  other: boolean,
  eligible = true
) {
  const source = createCardInstance(data, P1, 'source');
  const support = member('support', 'support', P1, {
    unitName: eligible ? (data === you ? 'CYaRon！' : 'AZALEA') : 'Guilty Kiss',
    hearts: [createHeartIcon(HeartColor.GREEN, 5)],
  });
  const energy = (id: string, owner: string) =>
    createCardInstance({ cardCode: id, name: id, cardType: CardType.ENERGY }, owner, id);
  const payment = Array.from({ length: data.cost }, (_, i) => energy(`pay-${i}`, P1));
  const decks = [
    own ? [energy('own', P1), energy('hidden-own', P1)] : [],
    other ? [energy('other', P2), energy('hidden-other', P2)] : [],
  ];
  let state = stage(hand(gameWith([source, support, ...payment, ...decks.flat()]), [source]), [
    support,
  ]);
  for (const [i, id] of [P1, P2].entries())
    state = updatePlayer(state, id, (p) => ({
      ...p,
      energyDeck: { ...p.energyDeck, cardIds: decks[i]!.map((c) => c.instanceId) },
      energyZone:
        id === P1
          ? payment.reduce((zone, c) => addCardToStatefulZone(zone, c.instanceId), p.energyZone)
          : p.energyZone,
    }));
  const session = createGameSession();
  session.restoreRuntimeState({
    authorityState: { ...state, isStarted: true, currentPhase: GamePhase.MAIN_PHASE, turnCount: 2 },
    currentPublicSeq: 0,
  });
  const result = session.executeCommand(
    createPlayMemberToSlotCommand(P1, source.instanceId, SlotPosition.CENTER)
  );
  expect(result.success, result.error).toBe(true);
  return session;
}
