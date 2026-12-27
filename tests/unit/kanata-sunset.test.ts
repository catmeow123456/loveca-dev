import { describe, expect, it } from 'vitest';
import { getCardEntranceProfile } from '../../client/src/lib/cardEntranceProfiles';
import { getLandingOrigin } from '../../client/src/lib/cardEntranceLanding';
import { entranceTimeline } from '../../client/src/lib/cardEntranceTimeline';
import {
  kanataFrame,
  sunsetEnd,
} from '../../client/src/components/game/card-entrance/kanata/kanataTimeline';
import { OrientationState } from '../../src/shared/types/enums';

describe('Kanata sunset entrance', () => {
  it('keeps the framing and upper body still through the blink, with moving hair and clothes', () => {
    const profile = getCardEntranceProfile('PL!N-bp7-006-SEC')!;
    expect(profile.mesh.strength).toEqual([0, 1, 1]);
    const blink = profile.blink!.faces[0];
    const blinkEnd = (blink.start + blink.close + blink.hold + blink.open) * 1000;
    expect(blinkEnd).toBeLessThan(1285);
    for (const ms of [505, 830, blink.start * 1000, blinkEnd, 1285]) {
      expect(kanataFrame(ms)).toMatchObject({
        approach: 1.012,
        open: 1,
        pull: 0,
        align: 0,
        turn: 0,
        opacity: 1,
      });
    }
  });

  it('clears the name before a single monotone wipe and hands off a fully visible card', () => {
    let previous = 0;
    let partial = false;
    for (let t = 0; t < entranceTimeline.landingAt; t += 17) {
      const { cut, label, line } = kanataFrame(t);
      expect(cut).toBeGreaterThanOrEqual(previous);
      if (cut > 0) {
        expect(label).toBe(0);
        expect(line).toBe(0);
        if (cut < 1) partial = true;
      }
      previous = cut;
    }
    expect(partial).toBe(true);
    expect(kanataFrame(entranceTimeline.landingAt - 50).cut).toBe(1);
    expect(kanataFrame(entranceTimeline.landingAt)).toMatchObject({
      cut: 1,
      pull: 1,
      turn: 1,
      tuck: 1,
    });
    expect(kanataFrame(sunsetEnd).focus).toBe(0);
    expect(sunsetEnd + entranceTimeline.impactDuration).toBe(entranceTimeline.total);
  });

  it('starts travel at the portrait anchor, including a rotated slot by the edge of an inset table', () => {
    const board = { left: 33, top: 52, width: 390, height: 800 };
    const left = getLandingOrigin(
      board,
      { left: 34, top: 430, width: 84, height: 60 },
      OrientationState.WAITING
    );
    const right = getLandingOrigin(
      board,
      { left: 265, top: 510, width: 60, height: 84 },
      OrientationState.ACTIVE
    );
    expect(left.end).toMatchObject({ width: 60, height: 84, rotation: 90 });
    expect(left.scale).toBe(1);
    expect(right.scale).toBe(1.65);
    for (const { startX, startY, end } of [left, right]) {
      expect(startX + end.x).toBe(228);
      expect(startY + end.y).toBe(388);
    }
  });
});
