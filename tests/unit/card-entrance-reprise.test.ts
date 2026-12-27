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

  it('leaves the other profiles, including BP8 Maki and the other duos, on their own players', () => {
    const selected = cardEntranceProfiles
      .filter((p) => getRepriseRole(p.id))
      .map((p) => p.baseCode);
    expect(selected.sort()).toEqual(prints.map((row) => row[0]).sort());
  });
});
