import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

/** Build-time only. Keep the existing hashed asset URLs so previous matches still hit. */
export function effectAssetManifest(clientRoot: string) {
  const game = path.join(clientRoot, 'src/components/game');
  const names = new Set<string>();
  const entranceBytes: Record<string, number> = {};
  for (const folder of ['card-entrance', 'song-animation']) {
    const root = path.join(game, folder);
    for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' }).sort()) {
      if (!/\.(png|woff2|webp|jpg)$/.test(file)) continue;
      const { name, ext } = path.parse(file);
      names.add(name.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&'));
      if (
        folder !== 'card-entrance' ||
        ext !== '.png' ||
        file.startsWith('impact-textures' + path.sep)
      )
        continue;
      // Profile images use <id>[-layers|-blink].png or <id>/<art>.png.
      const id = file.includes(path.sep)
        ? file.split(path.sep)[0]!
        : name.replace(/-(blink|layers)$/, '');
      entranceBytes[id] = (entranceBytes[id] ?? 0) + statSync(path.join(root, file)).size;
    }
  }
  const pattern = new RegExp(
    '/assets/(?:' + [...names].join('|') + ')-[\\w-]+\\.(?:png|woff2|webp|jpg)(?:\\?.*)?$'
  );
  return { entranceBytes, pattern };
}
