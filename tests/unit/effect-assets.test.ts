import { describe, expect, it } from 'vitest';
import { statSync } from 'node:fs';
import path from 'node:path';
import { effectAssetManifest } from '../../client/effectAssets';
import { cardEntranceProfiles } from '../../client/src/lib/cardEntranceProfiles';
import { bokuhikaImageUrls } from '../../client/src/components/game/song-animation/bokuhikaAssets';
import { miraiCover } from '../../client/src/lib/miraiReturn';
import bay from '../../client/src/components/game/card-entrance/setsushizu/bay.webp';
import ring from '../../client/src/components/game/card-entrance/impact-textures/Shock_wave_ring0011.png';
import font from '../../client/src/components/game/card-entrance/fonts/entrance-names-heavy.woff2';

const client = path.resolve('client');
const { entranceBytes, pattern } = effectAssetManifest(client);
const resolved = (url: string) => decodeURI(url.split('?')[0]!);
function checkMatch(url: string) {
  const { name, ext } = path.parse(resolved(url));
  expect(pattern.test('/assets/' + name + '-A7_q-u4q' + ext + '?v=2'), name).toBe(true);
}
describe('effect assets in the production cache policy', () => {
  it('covers actual registered portraits and blink imports and counts source bytes exactly once', async () => {
    for (const profile of cardEntranceProfiles) {
      const urls = [(await profile.loadArt()).default];
      if (profile.blink) urls.push((await profile.blink.loadArt()).default);
      let bytes = 0;
      for (const url of urls) {
        checkMatch(url);
        const relative = resolved(url).split('/game/card-entrance/').at(-1)!;
        bytes += statSync(path.join(client, 'src/components/game/card-entrance', relative)).size;
      }
      expect(entranceBytes[profile.id], profile.id).toEqual(bytes);
    }
  });
  it('includes nested scenery, impact, song and type assets without matching ordinary card URLs', () => {
    for (const asset of [bay, ring, font, miraiCover, ...bokuhikaImageUrls]) checkMatch(asset);
    for (const url of [
      '/assets/text-font.woff2',
      '/assets/kanata-X2rteT5h.js',
      '/images/medium/PL!-bp5-001-P.webp',
      '/images/static/back.jpg',
      '/assets/card-7R2KsT1l.png',
    ])
      expect(pattern.test(url)).toBe(false);
  });
});
