import { describe, expect, it } from 'vitest';
import {
  miraiComposition,
  miraiPath,
  miraiTiming,
} from '../../client/src/components/game/song-animation/mirai-return/miraiDrawing';
import {
  beamGeometry,
  lightAt,
  rainCue,
  rainField,
  rainThreads,
} from '../../client/src/components/game/song-animation/solitude-rain/rainField';
import {
  SOLITUDE_RAIN_DURATION,
  SOLITUDE_RAIN_HEART_AT,
  SOLITUDE_RAIN_SCORE_AT,
} from '../../client/src/lib/solitudeRain';

describe('Mirai return · the group of nine and the anonymous stream', () => {
  const members = Array.from({ length: 9 }, (_, i) => i);
  it('briefly shows all faces and then all notes before releasing anonymous notes', () => {
    for (const i of members) {
      expect(miraiTiming(550, i)).toMatchObject({ arrive: 1, turn: 0, mix: 0, release: 0 });
      expect(miraiTiming(635, i)).toMatchObject({ arrive: 1, turn: 0 });
      expect(miraiTiming(990, i)).toMatchObject({ turn: 1, mix: 0, release: 0 });
      expect(miraiTiming(1090, i)).toMatchObject({ turn: 1, mix: 0, release: 0 });
      expect(miraiTiming(1770, i).release).toBe(1);
    }
    for (let ms = 0; ms <= 2100; ms += 5) {
      const sample = members.map((i) => miraiTiming(ms, i));
      if (sample.some((f) => f.release > 0)) {
        expect(sample.every((f) => f.turn === 1 && f.mix === 1)).toBe(true);
      }
    }
  });
  it.each([
    [320, 562],
    [390, 754],
    [844, 294],
    [1280, 736],
    [1730, 925],
  ])('fits all nine cards inside %i by %i', (width, height) => {
    const pose = miraiComposition({ x: 26, y: 33, width, height });
    // Outermost centres sit at ±292, with 31 px half width plus the corner at 8.3°.
    expect(pose.x - 330 * pose.unit).toBeGreaterThanOrEqual(26);
    expect(pose.x + 330 * pose.unit).toBeLessThanOrEqual(26 + width);
    expect(pose.y - 193 * pose.unit).toBeGreaterThanOrEqual(33);
    expect(pose.y + 197 * pose.unit).toBeLessThanOrEqual(33 + height);
  });
  it('enters and leaves at the measured pile, clear of the faces on either wing', () => {
    for (const side of [-1, 1]) {
      for (const [x, y] of [
        [238, -247],
        [280, 93],
        [580, -62],
        [550, 121],
      ]) {
        const pile = { x: x * side, y };
        for (const card of members) {
          const slot = { x: (card - 4) * 73, y: 94 };
          expect(miraiPath(pile, slot, 0)).toEqual(pile);
          expect(miraiPath(pile, slot, 1)).toEqual(slot);
          let clear = true;
          for (let sample = 0; sample <= 100; sample++) {
            const point = miraiPath(pile, slot, sample / 100);
            if (point.y < -15 && point.y >= -175 && Math.abs(point.x) < 276) clear = false;
          }
          expect(clear).toBe(true);
        }
      }
    }
  });
});

describe('Solitude Rain · light follows actual public results', () => {
  const board = { left: 0, top: 48, width: 390, height: 716 };
  const member = { left: 118, top: 365, width: 68, height: 94 };
  const song = { left: 32, top: 297, width: 72, height: 51 };
  it('projects from the open side even on a turned sleeve and mirrored phone drawer', () => {
    const top = rainField(member, song, board);
    const bottom = rainField({ ...member, width: 94, height: 68 }, { ...song, top: 480 }, board);
    expect(top.edge).toBe(365);
    expect(top.direction).toBe(-1);
    expect(bottom.edge).toBe(433);
    expect(bottom.direction).toBe(1);
    expect(rainField(member, undefined, board).direction).toBe(-1);
  });
  it('merges the same two light fields at the real sleeve and keeps rain velocity fixed', () => {
    const field = rainField(member, song, board);
    const initial = beamGeometry(field, rainCue(240, 4, 0));
    const joint = beamGeometry(field, rainCue(1160, 4, 0));
    const left = lightAt(field.x - initial.halfGap, field.edge, field, initial);
    const right = lightAt(field.x + initial.halfGap, field.edge, field, initial);
    expect(left.red).toBeGreaterThan(0.9);
    expect(right.blue).toBeGreaterThan(0.9);
    expect(left.overlap).toBe(0);
    expect(lightAt(field.x, field.edge, field, joint).overlap).toBeGreaterThan(0.94);
    const threads = rainThreads(board, field);
    expect(new Set(threads.map((row) => row.depth)).size).toBe(3);
    expect(threads.every((row) => row.speed > 0 && row.run >= board.height + row.length * 2)).toBe(
      true
    );
    expect(rainThreads(board, field)).toEqual(threads);
  });
  it('keeps zero neutral and never infers the last drop from a count', () => {
    for (const ms of [375, 950, 1170, SOLITUDE_RAIN_HEART_AT, 1380, 1560]) {
      expect(rainCue(ms, 0, 0)).toMatchObject({
        lights: 0,
        split: 0,
        violet: 0,
        impact: false,
        drop: false,
      });
      expect(rainCue(ms, 5, 0)).toMatchObject({ drop: false, impact: false });
    }
    expect(rainCue(760, 0, 0).rain).toBe(1);
    expect(rainCue(SOLITUDE_RAIN_HEART_AT, 4, 0).violet).toBe(1);
    expect(rainCue(SOLITUDE_RAIN_SCORE_AT - 1, 4, 1)).toMatchObject({ drop: true, impact: false });
    expect(rainCue(SOLITUDE_RAIN_SCORE_AT, 4, 1)).toMatchObject({ drop: false, impact: true });
    expect(rainCue(SOLITUDE_RAIN_DURATION, 5, 1)).toMatchObject({
      drop: false,
      impact: false,
      rain: 0,
      atmosphere: 0,
      lights: 0,
    });
  });
});
