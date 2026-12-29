import { describe, expect, it } from 'vitest';
import {
  getCardEntranceProfile,
  cardEntranceProfiles,
} from '../../client/src/lib/cardEntranceProfiles';
import {
  getRepriseRole,
  usesPrintedArt,
  fold,
  handoff,
} from '../../client/src/components/game/card-entrance/reprise/roles';
import { lensCentre } from '../../client/src/components/game/card-entrance/reprise/masque';
import { armLandmark } from '../../client/src/components/game/card-entrance/reprise/rigidArm';
import { fingertip } from '../../client/src/components/game/card-entrance/reprise/cabaret';
import { nozzle } from '../../client/src/components/game/card-entrance/reprise/jet';
import { entranceTimeline } from '../../client/src/lib/cardEntranceTimeline';

const prints = [
  ['PL!HS-pb1-009', 'kaho', 'P+', ['R'], 'kaho-lake.webp'],
  ['PL!-bp6-006', 'maki', 'SEC', ['R+', 'P', 'P+'], 'maki-harbor.webp'],
  ['PL!-pb2-004', 'umi', 'PP', ['R'], 'umi-clouds.webp'],
  ['PL!S-pb2-000', 'duo', 'DUO', ['R'], 'kanan-mari-winter.webp'],
  ['PL!SP-pb2-008', 'shiki', 'PP', ['R'], 'shiki-glasshouse.webp'],
  ['PL!SP-pb2-001', 'kanon', 'PP', ['R'], 'kanon-rooftop.webp'],
  ['PL!SP-pb2-022', 'tomari', 'P+', ['R'], 'tomari-station.webp'],
  ['PL!SP-bp7-013', 'keke', 'N', [], 'keke-meadow.webp'],
  ['PL!-pb2-016', 'nozomi', 'P+', ['R'], 'bay-stage.webp'],
  ['PL!-pb2-017', 'hanayo', 'P+', ['R'], 'bay-stage.webp'],
  ['PL!-bp9-009', 'nico-bp9', 'P', [], 'twilight-deck.webp'],
  ['PL!-pb2-018', 'nico', 'P+', ['R'], 'bay-stage.webp'],
  ['PL!N-bp8-002', 'kasumi', 'P', ['R'], 'kasumi-gallery.webp'],
  ['PL!SP-pb2-026', 'sumire-pb2', 'N', [], 'sumire-veranda.webp'],
  ['PL!S-bp7-005', 'you', 'SEC', ['P', 'P+', 'R+'], 'tropic-reef.webp'],
  ['PL!SP-bp7-006', 'kinako', 'SEC', ['P', 'P+', 'R+'], 'tropic-reef.webp'],
  ['PL!SP-bp7-007', 'mei', 'SEC', ['P', 'P+', 'R+'], 'palm-cove.webp'],
  ['PL!N-bp7-008', 'emma', 'P', ['R'], 'bay-stage.webp'],
  ['PL!HS-pb1-003', 'rurino', 'P+', ['R'], 'petal-well.webp'],
  ['PL!-bp6-003', 'kotori', 'SEC', ['P+', 'R+', 'P'], 'orchard-hill.webp'],
  ['PL!S-bp6-002', 'riko', 'SEC', ['P+', 'R+', 'P'], 'dawn-sheets.webp'],
  ['PL!HS-sd1-006', 'hime', 'SD', [], 'keke-meadow.webp'],
  ['PL!HS-bp6-006', 'hime-bp6', 'SEC', ['P+', 'R+', 'P'], 'parfait-room.webp'],
  ['PL!-bp8-006', 'maki-bp8', 'P', ['R'], 'scarlet-surprise.webp'],
  ['PL!N-bp1-012', 'lanzhu', 'SEC', ['P', 'P+', 'R+'], 'crimson-hall.webp'],
  ['PL!-pb2-020', 'eli', 'N', [], 'school-gates.webp'],
  ['PL!S-cl1-004', 'dia-cl1', 'CL', [], 'umi-clouds.webp'],
  ['PL!S-bp7-012', 'kanan', 'N', [], 'lagoon-course.webp'],
  ['PL!S-bp7-016', 'hanamaru', 'N', [], 'lagoon-course.webp'],
  ['LL-bp2-001', 'next-step-trio', 'R+', [], 'lily-terrace.webp'],
  ['LL-bp7-001', 'festival-trio', 'R+', [], 'night-tide.webp'],
  ['LL-bp8-001', 'nico-ai-seras', 'R+', [], 'carnival-parlor.webp'],
  ['PL!SP-bp4-004', 'sumire-double', 'SEC', ['P', 'P+', 'R+'], 'galaxy-pier.webp'],
  ['PL!SP-pb2-000', 'chisato-natsumi', 'DUO', [], 'summer-scoop.webp'],
  ['PL!S-bp6-008', 'mari', 'P', ['R'], 'velvet-circuit.webp'],
  ['PL!S-bp6-006', 'yoshiko', 'P', ['R'], 'velvet-circuit.webp'],
  ['PL!HS-bp8-007', 'seras-bp8', 'SEC', ['P', 'P+', 'R+'], 'velour-roses.webp'],
  ['PL!-pb2-001', 'honoka', 'R', ['PP'], 'candy-astral.webp'],
  ['PL!N-bp7-003', 'shizuku', 'SEC', ['P', 'P+', 'R+'], 'azure-wings.webp'],
  ['PL!N-bp8-009', 'rina', 'SEC', ['P', 'P+', 'R+'], 'pastel-terminal.webp'],
] as const;

describe('scenic entrances and their physical prints', () => {
  it.each(prints)(
    'resolves the original image and a single backdrop for %s',
    async (base, role, original, other, file) => {
      const print = `${base}-${original}`;
      const profile = getCardEntranceProfile(print)!;
      expect(getRepriseRole(profile.id)).toBe(role);
      expect((await profile.loadBackdrop?.())?.default.split('?')[0]).toMatch('/' + file);
      expect(usesPrintedArt(role, print)).toBe(true);
      for (const suffix of [...other, 'FUTURE']) {
        const alternate = `${base}-${suffix}`;
        expect(getCardEntranceProfile(alternate)).toBe(profile);
        expect(usesPrintedArt(role, alternate)).toBe(false);
      }
      for (const face of profile.blink?.faces ?? []) {
        expect(1000 * (face.start + face.close + face.hold + face.open)).toBeLessThan(fold);
      }
      expect(handoff).toBe(entranceTimeline.landingAt);
    }
  );

  it('uses the same summer portrait on R and DUO but changes the winter R edge-on', () => {
    const key = 'PL!SP-pb2-000-';
    expect(getCardEntranceProfile(key + 'R')).toBe(getCardEntranceProfile(key + 'DUO'));
    expect(usesPrintedArt('chisato-natsumi', key + 'R')).toBe(true);
    expect(usesPrintedArt('duo', 'PL!S-pb2-000-R')).toBe(false);
    expect(getCardEntranceProfile('PL!S-bp6-008-P')?.loadBackdrop).toBe(
      getCardEntranceProfile('PL!S-bp6-006-P')?.loadBackdrop
    );
  });
  it('holds the light on Mari’s fingertip in both the still and articulated pose', () => {
    const arm = getCardEntranceProfile('PL!S-bp6-008-P')!.mesh;
    const pose = { x: 749 / 2, y: 525, w: 749, h: 1050, animated: true };
    const start = fingertip(arm, pose, 0);
    const cue = fingertip(arm, pose, 712);
    expect(cue.x - start.x).toBeGreaterThan(38);
    expect(cue.y).toBeLessThan(start.y);
    expect(cue).toEqual(fingertip(arm, pose, 1200));
    expect(start).toEqual(fingertip(arm, { ...pose, animated: false }, 900));
    expect(fingertip(arm, { ...pose, w: 374.5, h: 525, x: 749 / 4, y: 262.5 }, 712).x).toBeCloseTo(
      cue.x / 2
    );
  });
  it('keeps the BP8 lens glint on the mask as it settles and in a frozen frame', () => {
    const { mesh } = getCardEntranceProfile('PL!HS-bp8-007-SEC')!;
    const p = { x: 530.5, y: 741.5, w: 1061, h: 1483, animated: true };
    const rest = lensCentre(mesh, p, 0),
      held = lensCentre(mesh, p, 772);
    expect(rest.x).toBeCloseTo(771.347);
    expect(rest.y).toBeCloseTo(508.669);
    expect(lensCentre(mesh, { ...p, animated: false }, 772)).toEqual(rest);
    expect(held.x).toBeLessThan(rest.x - 16);
    expect(held.y).toBeLessThan(rest.y - 5);
    expect(lensCentre(mesh, p, 1180)).toEqual(held);
  });
  it('tracks the trident bead through both the wrist and the body lift', () => {
    const { mesh } = getCardEntranceProfile('PL!-pb2-001-R')!;
    const bead = (t: number, animated = true) =>
      armLandmark(mesh, { x: 525, y: 524.5, w: 1050, h: 1049, animated }, t, 178 / 330, 270 / 1049);
    const a = bead(0),
      b = bead(744);
    expect(bead(744, false)).toEqual(a);
    expect(b.x - a.x).toBeGreaterThan(16);
    expect(b.x).toBeCloseTo(787, -1);
    expect(b.y).toBeCloseTo(262, -1);
    expect(bead(1160)).toEqual(b);
  });

  it('changes both Seras prints edge-on because the seated art has a different pose', async () => {
    for (const suffix of ['P', 'R', 'FUTURE']) {
      const print = 'PL!HS-bp6-007-' + suffix;
      const profile = getCardEntranceProfile(print)!;
      expect(getRepriseRole(profile.id)).toBe('seras');
      expect(profile.loadBackdrop?.assetId).toBe('seras-arcade');
      expect((await profile.loadBackdrop?.())?.default.split('?')[0]).toMatch('/seras-arcade.webp');
      expect(usesPrintedArt('seras', print)).toBe(false);
      expect(profile.mesh.armLayers?.rigidBodyFollow).toBe(true);
    }
  });

  it('deduplicates the two summer water scenes and the evening waterfront', () => {
    const load = (code: string) => getCardEntranceProfile(code)?.loadBackdrop;
    expect(load('PL!S-bp7-005-SEC')).toBe(load('PL!SP-bp7-006-SEC'));
    expect(load('PL!N-bp7-008-P')).toBe(load('PL!-pb2-018-P+'));
    expect(load('PL!S-bp7-005-SEC')?.assetId).toBe('tropic-reef');
    expect(load('PL!S-bp7-012-N')).toBe(load('PL!S-bp7-016-N'));
  });
  it.each([
    ['kanan', 'PL!S-bp7-012-N', 0.994, 0.105],
    ['hanamaru', 'PL!S-bp7-016-N', 0.028, 0.403],
  ] as const)(
    'tracks the %s nozzle through the arm and torso and leaves the still pose alone',
    (id, code, x, y) => {
      const mesh = getCardEntranceProfile(code)!.mesh;
      const pose = { x: 530, y: 742, w: 1060, h: 1484, animated: true };
      const rest = nozzle(id, mesh, pose, 0);
      expect(rest.x).toBeCloseTo(x * 1060);
      expect(rest.y).toBeCloseTo(y * 1484);
      const still = nozzle(id, mesh, { ...pose, animated: false }, 675);
      expect(still.x).toBeCloseTo(rest.x, 8);
      expect(still.y).toBeCloseTo(rest.y, 8);
      expect(still.angle).toBe(rest.angle);
      const settled = nozzle(id, mesh, pose, 683);
      expect(nozzle(id, mesh, pose, 1170)).toEqual(settled);
      expect(settled.y).toBeLessThan(rest.y);
      expect(Math.sign(Math.cos(settled.angle))).toBe(id === 'kanan' ? 1 : -1);
      expect(Math.sin(settled.angle)).toBeLessThan(0);
    }
  );
  it('shares one backdrop loader across the three prints at the bay', () => {
    const trio = ['PL!-pb2-016-P+', 'PL!-pb2-017-P+', 'PL!-pb2-018-P+'].map((code) =>
      getCardEntranceProfile(code)!
    );
    expect(trio[0].loadBackdrop).toBeDefined();
    expect(new Set(trio.map((p) => p.loadBackdrop)).size).toBe(1);
  });

  it('keeps the original wink and the intact shoulder on the Nico portrait', () => {
    const nico = getCardEntranceProfile('PL!-pb2-018-P+')!;
    expect(nico.blink).toBeUndefined();
    expect(nico.mesh.portraitMotion).toBeDefined();
    expect(nico.mesh.portraitMotion?.attachedPart).toBeUndefined();
  });

  it('keeps the sleeping portrait still and the pasture pair together', () => {
    const sleep = getCardEntranceProfile('PL!S-bp6-002-SEC')!;
    expect(sleep.mesh.clothBreath).toBeDefined();
    expect(sleep.mesh.portraitMotion).toBeUndefined();
    expect(sleep.mesh.strength).toEqual([0, 0, 0]);
    const ranch = getCardEntranceProfile('PL!-bp6-003-SEC')!;
    expect(ranch.blink).toBeUndefined();
    expect(ranch.mesh.portraitMotion?.attachedPart).toBeUndefined();
  });
  it('does not treat internal scene keys or inherited properties as profile ids', () => {
    expect(getRepriseRole('duo')).toBeNull();
    expect(getRepriseRole('constructor')).toBeNull();
  });

  it('reuses the meadow and the cloud court without sharing the hand rigs', () => {
    for (const [actor, other] of [
      ['PL!HS-sd1-006-SD', 'PL!SP-bp7-013-N'],
      ['PL!S-cl1-004-CL', 'PL!-pb2-004-PP'],
    ]) {
      const shown = getCardEntranceProfile(actor)!;
      expect(shown.loadBackdrop).toBe(getCardEntranceProfile(other)!.loadBackdrop);
      expect(shown.mesh.armLayers).toBeDefined();
    }
  });
  it('keeps each registered composition attached to exactly one base code', () => {
    const selected = cardEntranceProfiles
      .filter((p) => getRepriseRole(p.id))
      .map((p) => p.baseCode);
    expect(selected.sort()).toEqual([...prints.map((row) => row[0]), 'PL!HS-bp6-007'].sort());
  });
});
