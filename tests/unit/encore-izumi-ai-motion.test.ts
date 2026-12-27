import { describe, expect, it } from 'vitest';
import type { EffectFeedbackPublicEvent } from '../../src/online/types';
import { HeartColor } from '../../src/shared/types/enums';
import {
  hasRedHeartReceipt,
  sampleInvitation,
  sampleShare,
} from '../../client/src/components/game/ai-effects/aiMotion';

const waiting = { left: 75, top: 332, width: 40, height: 56, rotation: 0 };
const fan = { left: 600, top: 670, width: 60, height: 84, rotation: 3 };
const sleeve = { left: 638, top: 66, width: 56.6, height: 79.3, rotation: 0 };

describe('Ai’s public flight and physical handoff', () => {
  it('keeps native numeric feedback only for this public batch, target and gain', () => {
    const link = { afterSeq: 10, throughSeq: 12, targetId: 'ally' };
    const event: EffectFeedbackPublicEvent = {
      type: 'EffectFeedback',
      eventId: 'update',
      matchId: 'match',
      timestamp: 1,
      source: 'SYSTEM',
      seq: 12,
      mode: 'UPDATE',
      targets: [
        {
          zoneKey: 'FIRST_MEMBER_LEFT',
          objectId: 'ally',
          changes: [
            { kind: 'HEART', color: HeartColor.RED, delta: 1 },
            { kind: 'BLADE', delta: 1 },
          ],
        },
      ],
    };
    const covered = (change: Partial<EffectFeedbackPublicEvent>) =>
      hasRedHeartReceipt([{ ...event, ...change }], 'match', link);
    expect(covered({})).toBe(true);
    expect(covered({ matchId: 'old' })).toBe(false);
    expect(covered({ mode: 'APPLIED' })).toBe(false);
    expect(covered({ seq: 10 })).toBe(false);
    expect(covered({ seq: 13 })).toBe(false);
    const target = event.targets[0]!;
    expect(covered({ targets: [{ ...target, objectId: 'other' }] })).toBe(false);
    for (const [color, delta] of [
      [HeartColor.PINK, 1],
      [HeartColor.RED, -1],
    ] as const) {
      expect(
        covered({ targets: [{ ...target, changes: [{ kind: 'HEART', color, delta }] }] })
      ).toBe(false);
    }
  });
  it.each([
    { destination: fan, back: false },
    { destination: sleeve, back: true },
  ])(
    'starts at the pile, settles before contact and lands in the measured hand ($back)',
    ({ destination, back }) => {
      const start = sampleInvitation(waiting, destination, 0, back);
      const glide = sampleInvitation(waiting, destination, 0.9, back);
      const finish = sampleInvitation(waiting, destination, 1, back);
      expect(start).toMatchObject({ ...waiting, showBack: false });
      expect(glide.width).toBeCloseTo(destination.width);
      expect(glide.height).toBeCloseTo(destination.height);
      expect(glide.rotation).toBeCloseTo(destination.rotation);
      expect(glide.left).not.toBeCloseTo(destination.left);
      expect(glide.showBack).toBe(back);
      expect(finish.left).toBeCloseTo(destination.left);
      expect(finish.top).toBeCloseTo(destination.top);
      expect(finish.width).toBeCloseTo(destination.width);
      expect(finish.height).toBeCloseTo(destination.height);
      expect(finish.tilt).toBeCloseTo(0);
      expect(finish.showBack).toBe(back);
    }
  );
  it('switches the public face to the anonymous sleeve only at the thin edge', () => {
    const faces = Array.from({ length: 101 }, (_, i) =>
      sampleInvitation(waiting, sleeve, i / 100, true)
    );
    const turn = faces.findIndex((p) => p.showBack);
    expect(turn).toBeGreaterThan(0);
    expect(faces[turn - 1].tilt).toBeLessThan(-79);
    expect(faces[turn].tilt).toBeGreaterThan(79);
    expect(faces.slice(turn).every((p) => p.showBack)).toBe(true);
    expect(faces.every((_, i) => !sampleInvitation(waiting, fan, i / 100, false).showBack)).toBe(
      true
    );
  });
  it('lights the edge facing the source before the heart reaches an upright or waiting card', () => {
    const host = { left: 140, top: 300, width: 90, height: 126 };
    const ally = { ...host, left: 20 };
    const other = { left: 155, top: 80, width: 126, height: 90 };
    const own = sampleShare(host, host, 0.4, true);
    const near = sampleShare(host, ally, 0.53, false);
    const far = sampleShare(host, other, 0.6, false);
    expect(near.u).toBeCloseTo(1);
    expect(far.v).toBeCloseTo(1);
    expect(near.strength).toBeGreaterThan(0);
    expect(near.receipt).toBe(0);
    expect(far.strength).toBeGreaterThan(0);
    expect(far.receipt).toBe(0);
    expect(own.land).toBeLessThan(near.land);
    expect(near.land).toBeLessThan(far.land);
    expect(sampleShare(host, other, 1, false)).toMatchObject({
      strength: 0,
      opacity: 0,
      receipt: 0,
    });
  });
});
