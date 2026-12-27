import { describe, expect, it } from 'vitest';
import { getCardEntranceProfile } from '../../client/src/lib/cardEntranceProfiles';
import { getLandingOrigin } from '../../client/src/lib/cardEntranceLanding';
import { entranceTimeline as clock } from '../../client/src/lib/cardEntranceTimeline';
import { waitingReturnTimeline } from '../../client/src/lib/waitingReturnEntrance';
import {
  flightPose,
  getMiaFinish,
  portraitPose,
  titleFrame,
} from '../../client/src/components/game/card-entrance/mia/motion';
import { OrientationState } from '../../src/shared/types/enums';

const bounds = { left: 28, top: 38, width: 390, height: 808 };
const origin = getLandingOrigin(
  bounds,
  { left: 44, top: 413, width: 60, height: 84 },
  OrientationState.ACTIVE
);

describe('Mia summer entrance', () => {
  it('uses the public print for the finish while retaining the original portrait', () => {
    for (const [suffix, finish] of [
      ['P', 'firework'],
      ['SEC', 'wheel'],
      ['P+', 'clear'],
      ['R+', 'clear'],
      ['P＋', 'clear'],
      ['R＋', 'clear'],
      ['FUTURE', 'clear'],
    ]) {
      const code = 'PL!N-bp7-011-' + suffix;
      expect(getCardEntranceProfile(code)?.id).toBe('mia');
      expect(getMiaFinish(code)).toBe(finish);
    }
  });

  it('holds the framing, closes the title, and switches to the print only at the edge', () => {
    const still = portraitPose(425, bounds, origin);
    expect(titleFrame(760).opacity).toBe(1);
    expect(portraitPose(1100, bounds, origin)).toEqual(still);
    expect(portraitPose(clock.landingAt, bounds, null)).toEqual(still);
    let turn = 0;
    let switches = 0;
    let front = false;
    for (let t = 1100; t <= clock.landingAt; t += 5) {
      const pose = portraitPose(t, bounds, origin);
      const angle = pose.front ? 180 - pose.yaw : -pose.yaw;
      expect(angle).toBeGreaterThanOrEqual(turn);
      expect(pose.front).toBe(angle >= 90);
      if (pose.front !== front) {
        expect(titleFrame(t).opacity).toBe(0);
        expect(pose.film).toBe(1);
        expect(Math.abs(pose.yaw)).toBeGreaterThan(87);
        switches++;
      }
      turn = angle;
      front = pose.front;
    }
    expect(switches).toBe(1);
    expect(turn).toBe(168);
  });

  it('passes the absolute pose to the flight and lands flush in active and waiting slots', () => {
    const desktop = { left: 71, top: 0, width: 1440, height: 900 };
    const rotated = getLandingOrigin(
      desktop,
      { left: 911, top: 246, width: 137, height: 98 },
      OrientationState.WAITING
    );
    for (const site of [
      { bounds, ...origin },
      { bounds: desktop, ...rotated },
    ]) {
      const atEdge = portraitPose(clock.landingAt, site.bounds, site);
      const takeoff = flightPose(site, 0);
      expect(takeoff.front).toBe(true);
      for (const key of ['x', 'y', 'height', 'yaw', 'pitch', 'roll', 'distance', 'film'] as const)
        expect(takeoff[key]).toBeCloseTo(atEdge[key], 6);
      expect(flightPose(site, clock.travel).height).toBeGreaterThan(site.end.height);
      for (const t of [clock.flight, clock.flight + 60]) {
        const contact = flightPose(site, t);
        expect(contact.x).toBeCloseTo(site.end.x);
        expect(contact.y).toBeCloseTo(site.end.y);
        expect(contact.height).toBeCloseTo(site.end.height);
        expect(contact.roll).toBe(site.end.rotation);
        expect(Math.abs(contact.yaw) + Math.abs(contact.pitch) + contact.film).toBe(0);
      }
    }
    expect(waitingReturnTimeline.end).toBe(1300);
    expect(clock.landingAt + clock.flight + clock.impactDuration).toBe(2740);
  });
});
