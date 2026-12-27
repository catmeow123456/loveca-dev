import { describe, expect, it } from 'vitest';
import { OrientationState } from '../../src/shared/types/enums';
import {
  getCardEntranceProfile,
  cardEntranceProfiles,
} from '../../client/src/lib/cardEntranceProfiles';
import { getLandingOrigin } from '../../client/src/lib/cardEntranceLanding';
import { entranceTimeline as clock } from '../../client/src/lib/cardEntranceTimeline';
import {
  doubleRelayFrame,
  doubleRelayTimeline as relay,
} from '../../client/src/lib/doubleRelayEntrance';
import {
  isScenicPortrait,
  layout,
  phase,
  position,
  printEdge,
  printReveal,
  travelPose,
} from '../../client/src/components/game/card-entrance/scenic/motion';

const prints = [
  ['kosuzu', 'PL!HS-bp6-013-R'],
  ['rin-hanayo', 'PL!-pb2-000-DUO'],
  ['royal-trio', 'LL-bp6-001-R+'],
] as const;
const boards = [
  { left: 32, top: 47, width: 1280, height: 800 },
  { left: 16, top: 28, width: 390, height: 810 },
  { left: 0, top: 0, width: 320, height: 568 },
  { left: 0, top: 0, width: 844, height: 390 },
];

function landing(bounds: (typeof boards)[number], waiting = false) {
  const rect = {
    left: bounds.left + bounds.width * 0.21,
    top: bounds.top + bounds.height * 0.53,
    width: waiting ? 84 : 60,
    height: waiting ? 60 : 84,
  };
  const stance = waiting ? OrientationState.WAITING : OrientationState.ACTIVE;
  return { bounds, ...getLandingOrigin(bounds, rect, stance) };
}

describe('scenic member entrances', () => {
  it('selects only the three existing profiles and uses the matching public print', () => {
    expect(
      cardEntranceProfiles
        .filter((p) => isScenicPortrait(p.id))
        .map((p) => p.id)
        .sort()
    ).toEqual(prints.map(([id]) => id).sort());
    for (const [id, code] of prints) {
      expect(getCardEntranceProfile(code)?.id).toBe(id);
      expect(printReveal(code, 0.37)).toEqual({ cut: 0.37, reflection: 0 });
    }
    expect(printReveal('LL-bp6-001-R＋', 0.37)).toEqual(printReveal('LL-bp6-001-R+', 0.37));
  });

  it('never splices an unaligned illustration into a different face', () => {
    expect(getCardEntranceProfile('PL!-pb2-000-R')?.id).toBe('rin-hanayo');
    for (const code of ['PL!-pb2-000-R', 'PL!HS-bp6-013-FUTURE', 'LL-bp6-001-FUTURE']) {
      const frames = Array.from({ length: 101 }, (_, i) => printReveal(code, i / 100));
      expect(frames.at(0)).toEqual({ cut: 0, reflection: 0 });
      expect(frames.at(-1)).toEqual({ cut: 1, reflection: 0 });
      expect(frames.every(({ cut }) => cut === 0 || cut === 1)).toBe(true);
      const turns = frames.filter((frame, i) => i && frame.cut !== frames[i - 1].cut);
      expect(turns).toEqual([{ cut: 1, reflection: 1 }]);
      expect(frames[frames.indexOf(turns[0]) - 1].reflection).toBe(1);
    }
  });

  it('keeps the sleeping close-up on the mat and the wrist behind the top rim or printed header', () => {
    for (const bounds of boards) {
      const v = layout('kosuzu', bounds);
      expect(v.frameHeight * 0.715).toBeLessThan(bounds.width);
      expect(v.nameTop + v.nameSize).toBeLessThan(v.frameHeight);
      const site = landing(bounds);
      for (let ms = 550; ms <= 1550; ms += 10) {
        const f = phase('kosuzu', ms);
        const pose = position(v, f, site);
        // Mesh padding is 4.5% at each edge. Exposing the top crop would truncate the wrist.
        const cropTop = 0.5 + pose.dy / v.frameHeight - 0.455 * pose.artScale;
        const edge = printEdge(f.cut, v.view.direction);
        expect(cropTop).toBeLessThanOrEqual(Math.max(0, Math.min(edge.left, edge.right) / 100));
      }
    }
  });

  it('receives the double-relay glow without showing the formed print over the embrace', () => {
    const tail = relay.end - relay.portraitAt;
    for (let t = 0; t <= tail; t += 4) {
      const f = phase('rin-hanayo', t, true);
      const formation = doubleRelayFrame(t + relay.portraitAt);
      expect(formation.form * formation.fade * f.visible).toBe(0);
      expect(f.title).toBe(0);
    }
    expect(phase('rin-hanayo', tail, true).focus).toBe(1);
    expect(phase('rin-hanayo', tail).visible).toBe(1);
    for (const t of [800, 1150, 1490, clock.landingAt])
      expect(phase('rin-hanayo', t, true)).toEqual(phase('rin-hanayo', t));
    expect(relay.portraitAt + clock.total).toBe(3960);
  });

  for (const [id] of prints) {
    it(
      id + ' settles, retires the title before the reveal, and preserves one pose through contact',
      () => {
        expect(phase(id, 820).title).toBe(1);
        const reveal = Array.from({ length: clock.landingAt + 1 }, (_, t) => phase(id, t));
        expect(
          reveal.every(
            (f, i) => (!i || f.cut >= reveal[i - 1].cut) && (f.cut === 0 || f.title === 0)
          )
        ).toBe(true);
        expect(reveal.at(-1)?.cut).toBe(1);
        for (const bounds of boards) {
          const v = layout(id, bounds);
          expect(position(v, phase(id, 700))).toEqual(position(v, phase(id, 990)));
          expect(position(v, phase(id, clock.landingAt), null)).toEqual(
            position(v, phase(id, 990))
          );
          for (const waiting of [false, true]) {
            const site = landing(bounds, waiting);
            const last = position(v, phase(id, clock.landingAt), site).p;
            const first = travelPose(v, site, 0);
            for (const k of Object.keys(last) as (keyof typeof last)[])
              expect(first[k]).toBeCloseTo(last[k], 8);
            expect(travelPose(v, site, clock.travel).h).toBeGreaterThan(site.end.height);
            const down = travelPose(v, site, clock.flight);
            expect(down.x).toBeCloseTo(site.end.x);
            expect(down.y).toBeCloseTo(site.end.y);
            expect(down.h).toBeCloseTo(site.end.height);
            expect(down.roll).toBe(site.end.rotation);
            expect(Math.abs(down.yaw) + Math.abs(down.pitch)).toBe(0);
          }
        }
      }
    );
  }
});
