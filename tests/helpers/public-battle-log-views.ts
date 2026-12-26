import { formatPublicBattleLogEvents } from '../../client/src/lib/publicBattleLogFormatter';
import type { PublicEvent } from '../../src/online/types';

/** Use the actual formatter for both seats and both filters, without loading a card database. */
export function publicBattleLogViews(events: readonly PublicEvent[]) {
  return (['FIRST', 'SECOND'] as const).flatMap((viewerSeat) =>
    (['KEY', 'ALL'] as const).map((filter) =>
      formatPublicBattleLogEvents(events, {
        filter,
        viewerSeat,
        getSeatLabel: (seat) => seat,
        getCardData: () => undefined,
      })
    )
  );
}
