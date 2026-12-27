import { describe, expect, it } from 'vitest';
import { OrientationState } from '../../src/shared/types/enums';
import {
  getLandingCardGeometry,
  getLandingOrigin,
  getLandingFlightFrame,
  getLandingImpactRadius,
  getLandingSpreadProgress,
  getNeighborImpactResponse,
  getNeighborImpactHinge,
  sameEntranceTarget,
  type EntranceStageTarget,
} from '../../client/src/lib/cardEntranceLanding';

describe('card entrance landing', () => {
  it('ends at the exact active card bounds', () => {
    expect(
      getLandingCardGeometry(
        { left: 150, top: 250, width: 100, height: 140 },
        OrientationState.ACTIVE
      )
    ).toEqual({ x: 200, y: 320, width: 100, height: 140, rotation: 0 });
  });
  it('restores portrait dimensions before rotating into waiting bounds', () => {
    expect(
      getLandingCardGeometry(
        { left: 130, top: 270, width: 140, height: 100 },
        OrientationState.WAITING
      )
    ).toEqual({ x: 200, y: 320, width: 100, height: 140, rotation: 90 });
  });
  it.each([OrientationState.ACTIVE, OrientationState.WAITING])(
    'hands off at the same board-relative origin for %s cards',
    (orientation) => {
      const bounds = { left: 34, top: 71, width: 390, height: 710 };
      const rect = { left: 212, top: 535, width: 80, height: 112 };
      const { end, startX, startY, scale } = getLandingOrigin(bounds, rect, orientation);
      expect(end.x + startX).toBeCloseTo(bounds.left + bounds.width / 2);
      expect(end.y + startY).toBeCloseTo(bounds.top + bounds.height * 0.42);
      expect(end).toEqual(getLandingCardGeometry(rect, orientation));
      expect(scale).toBe(1.65);
      expect(getLandingOrigin(bounds, { ...rect, left: 34 }, orientation).scale).toBe(1);
    }
  );
  it('invalidates a landing when the member leaves, changes slot, orientation or identity', () => {
    const target: EntranceStageTarget = {
      objectId: 'obj_k',
      cardCode: 'PL!N-bp7-006-SEC',
      locationKey: 'FIRST:CENTER',
      orientation: OrientationState.ACTIVE,
    };
    expect(sameEntranceTarget(target, { ...target })).toBe(true);
    for (const next of [
      null,
      { ...target, locationKey: 'FIRST:LEFT' },
      { ...target, objectId: 'new' },
      { ...target, cardCode: 'OTHER' },
      { ...target, orientation: OrientationState.WAITING },
    ]) {
      expect(sameEntranceTarget(target, next)).toBe(false);
    }
  });
});

describe('impact-facing card edge', () => {
  it.each([0, 90, -90, 180])(
    'lifts the edge toward the impact at resting rotation %s',
    (rotation) => {
      const radians = (rotation * Math.PI) / 180;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const hinge = getNeighborImpactHinge(dx!, dy!, rotation, 100, 140)!;
        const corners = [
          [-50, -70],
          [-50, 70],
          [50, -70],
          [50, 70],
        ]
          .map(([x, y]) => {
            const screenX = x! * Math.cos(radians) - y! * Math.sin(radians);
            const screenY = x! * Math.sin(radians) + y! * Math.cos(radians);
            // Rodrigues' rotation: positive Z is toward the viewer.
            const z =
              (hinge.axisX * (y! - hinge.pivotY) - hinge.axisY * (x! - hinge.pivotX)) *
              Math.sin(Math.PI / 4);
            return { proximity: screenX * dx! + screenY * dy!, z };
          })
          .sort((a, b) => a.proximity - b.proximity);
        expect(corners[3]!.z).toBeGreaterThan(corners[0]!.z + 30);
        expect(corners.every((corner) => corner.z >= -0.001)).toBe(true);
      }
    }
  );
  it('does not invent a direction for coincident centers', () => {
    expect(getNeighborImpactHinge(0, 0, 90, 100, 140)).toBeNull();
  });
});

describe('shared contact and propagation', () => {
  it('finishes travel before descending, with an exact resting endpoint even after a delayed frame', () => {
    expect(getLandingFlightFrame(200, 400, 150)).toMatchObject({ height: 1, finished: false });
    expect(getLandingFlightFrame(400, 400, 150)).toEqual({ path: 1, height: 1, finished: false });
    expect(getLandingFlightFrame(475, 400, 150)).toEqual({
      path: 1,
      height: 0.75,
      finished: false,
    });
    expect(getLandingFlightFrame(700, 400, 150)).toEqual({ path: 1, height: 0, finished: true });
  });
  it('keeps the light compact without suppressing the wider tabletop response', () => {
    const lightRadius = getLandingImpactRadius(140);
    expect(lightRadius).toBeCloseTo(203);
    const reach = 600;
    const near = getNeighborImpactResponse(180, reach, 0.5)!;
    const far = getNeighborImpactResponse(350, reach, 0.5)!;
    expect(near.angle).toBeGreaterThan(35);
    expect(far.angle).toBeGreaterThan(30);
    expect(far.strength).toBeLessThan(near.strength);
    expect(far.arrival).toBeGreaterThan(near.arrival);
    expect(getNeighborImpactResponse(reach, reach, 0.5)).toBeNull();
    expect(getLandingSpreadProgress(0)).toBe(0);
    expect(getLandingSpreadProgress(1)).toBe(1);
  });
  it('keeps the same response at different rendered board scales', () => {
    expect(getNeighborImpactResponse(80, getLandingImpactRadius(100), 0.3)).toEqual(
      getNeighborImpactResponse(160, getLandingImpactRadius(200), 0.3)
    );
  });
});
