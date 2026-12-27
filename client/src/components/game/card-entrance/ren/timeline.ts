import { entranceTimeline } from '@/lib/cardEntranceTimeline';

// Ren holds still earlier and begins the print reveal sooner than the common portrait.
// The flight and its impact still use the same landing clock as every other entrance.
export const renPortrait = {
  enter: 494,
  fadeAt: entranceTimeline.landingAt - 505,
} as const;

// This clock only starts after the public return. It never extends the ACK deadline.
export const tuck = 554;
export const relayDuration = (grant: boolean) => tuck + (grant ? 330 : 105);
