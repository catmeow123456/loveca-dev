import { entranceTimeline as timing } from '../../../../lib/cardEntranceTimeline';

export function smooth(start: number, end: number, elapsed: number) {
  const t = Math.min(1, Math.max(0, (elapsed - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

const flightAt = timing.landingAt;
export const sunsetEnd = flightAt + timing.flight;

/** Hold from the end of the push-in until both eyes have fully reopened. */
export function kanataFrame(t: number) {
  return {
    focus: smooth(0, 178, t) * (1 - smooth(1530, sunsetEnd - 60, t)),
    open: smooth(54, 290, t),
    approach: 0.945 + 0.067 * smooth(0, 505, t),
    opacity: smooth(98, 246, t),
    label: smooth(275, 510, t) * (1 - smooth(1220, 1450, t)),
    line: smooth(255, 660, t) * (1 - smooth(1200, 1420, t)),
    glint: smooth(295, 515, t) * (1 - smooth(560, 925, t)),
    pull: smooth(1285, flightAt - 25, t),
    align: smooth(1285, 1512, t),
    turn: smooth(1330, flightAt, t),
    tuck: smooth(1410, 1580, t),
    cut: smooth(1490, flightAt - 65, t),
  };
}
