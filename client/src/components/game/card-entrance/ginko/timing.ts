import { entranceTimeline } from '@/lib/cardEntranceTimeline';
import { ginkoFlowerTimeline } from '@/lib/ginkoFlowerTransfer';

// The portrait clock starts at zero. Kaho's departure and petals occupy the negative time.
export const arrive = entranceTimeline.landingAt;
export const collect = arrive - 480;
const { portraitAt, charge, depart } = ginkoFlowerTimeline.relay;
export const leave = charge - portraitAt;
export const departed = leave + depart;
