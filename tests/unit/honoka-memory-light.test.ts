import { describe, expect, it } from 'vitest';
import {
  center,
  hasMemoryPresentation,
  memoryDuration,
  type HonokaMemoryCue,
  type MemoryLayout,
} from '../../client/src/components/game/card-entrance/honoka-memory-stage/honokaMemoryTimeline';
import {
  along,
  flight,
  planHonokaMemory,
} from '../../client/src/components/game/card-entrance/honoka-memory-stage/honokaMemoryLight';

const source = {
  objectId: 'member',
  code: 'PL!-pb2-001-R',
  name: '穗乃果',
  image: 'member.webp',
  landscape: false,
};
const cue: HonokaMemoryCue = {
  id: 'rewards',
  part: 'rewards',
  source,
  memories: [
    { objectId: 'live', code: 'live', name: 'LIVE', image: 'song.webp', landscape: true },
    { ...source, objectId: 'success-member' },
  ],
  scoreGranted: true,
  heartGranted: true,
  recoveryReady: false,
};
const layout: MemoryLayout = {
  board: { x: 15, y: 45, width: 1380, height: 820 },
  member: { x: 599, y: 573, width: 115, height: 161 },
  success: { x: 97, y: 480, width: 132, height: 203 },
  memoryPositions: [{ x: 137, y: 505, width: 76, height: 54 }, undefined],
};

describe('Honoka LIVE memory lighting', () => {
  it('starts at each projected card, falling back to the zone only for a missing slot', () => {
    const { faces } = planHonokaMemory(cue, layout);
    expect(faces[0].start).toEqual(center(layout.memoryPositions![0]!));
    expect(faces[1].start).toEqual(center(layout.success));
    expect(faces[0].width / faces[0].height).toBeCloseTo(1.4);
    expect(faces[1].height / faces[1].width).toBeCloseTo(1.4);
    for (const face of faces) {
      expect(along(face, flight(face, 0))).toEqual(face.start);
      expect(along(face, flight(face, 800)).x).toBeCloseTo(face.end.x);
      expect(along(face, flight(face, 800)).y).toBeCloseTo(face.end.y);
    }
  });

  it('keeps both rows clear of the source card on either side and bounds high-DPI lighting', () => {
    for (const y of [116, 573]) {
      const member = { ...layout.member, y };
      const { sign, labelY, faces, field, density } = planHonokaMemory(
        cue,
        { ...layout, member },
        3
      );
      expect(sign).toBe(y === 116 ? 1 : -1);
      expect((labelY - center(member).y) * sign).toBeGreaterThan(member.height / 2);
      for (const f of faces) expect((f.end.y - labelY) * sign - f.height / 2).toBeGreaterThan(20);
      expect(field.width * field.height * density ** 2).toBeLessThanOrEqual(360001);
    }
  });

  it.each([0, 246])('keeps the full reward row on a 320px board at either outer seat (%i)', (x) => {
    const { labelX, scale } = planHonokaMemory(cue, {
      ...layout,
      board: { x: 0, y: 0, width: 320, height: 568 },
      member: { x, y: 149, width: 74, height: 101 },
    });
    expect(labelX - 144 * scale).toBeGreaterThanOrEqual(4);
    expect(labelX + 144 * scale).toBeLessThanOrEqual(316);
  });

  it('moves the glow to the grants when the stage is offscreen on a short phone', () => {
    const p = planHonokaMemory(
      cue,
      {
        ...layout,
        board: { x: 0, y: 0, width: 568, height: 320 },
        member: { x: 205, y: 370, width: 90, height: 126 },
      },
      3
    );
    expect(p.folded).toBe(true);
    expect(p.fromEdge).toBe(true);
    expect(p.a).toEqual({ x: p.labelX, y: p.labelY });
    expect(p.faces.every((f) => f.end.y - f.height / 2 > 0)).toBe(true);
  });

  it('keeps recovery distinct from a score or heart grant without extending the wait', () => {
    const none = { ...cue, scoreGranted: false, heartGranted: false };
    const onlyRecovery = { ...none, recoveryReady: true };
    expect(hasMemoryPresentation(none)).toBe(false);
    expect(hasMemoryPresentation(onlyRecovery)).toBe(true);
    expect(planHonokaMemory(onlyRecovery, layout).lit).toBe(false);
    expect(memoryDuration(onlyRecovery, false)).toBe(1400);
    expect(memoryDuration(onlyRecovery, true)).toBe(420);
  });
});
