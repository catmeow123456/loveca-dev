import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { imageOrigin, imageStem, loadPrint } from './cardArt.mjs';

// Only the fields needed to play a card leave the local export. Never
// expose arbitrary file names, source URLs or the parent workspace to Vite.
const fields = [
  'cardCode',
  'cardType',
  'nameJp',
  'nameCn',
  'cardTextJp',
  'cardTextCn',
  'workNames',
  'groupNames',
  'unitName',
  'unitNameRaw',
  'product',
  'productCode',
  'rare',
  'cost',
  'blade',
  'hearts',
  'bladeHearts',
  'score',
  'requirements',
];

const entries = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []);

const printKey = (stem) => stem.toUpperCase().replaceAll('＋', '+').replace(/PLUS$/, '+');

function imageIndex(repo) {
  const files = new Map();
  function add(dir) {
    for (const entry of entries(dir)) {
      if (!entry.isFile() || !/\.(png|webp|jpe?g)$/i.test(entry.name)) continue;
      const stem = printKey(path.parse(entry.name).name);
      if (!files.has(stem)) files.set(stem, path.join(dir, entry.name));
    }
  }
  function children(base, suffix = '') {
    for (const entry of entries(base)) {
      if (entry.isDirectory()) add(path.join(base, entry.name, suffix));
    }
  }
  // Local, already available prints only. Do not initialize the submodule.
  add(path.join(repo, 'client/dev/cloud-stage/images'));
  children(path.join(repo, 'client/dev'), 'images');
  const prints = path.resolve(repo, '../references/llocg_db/img');
  add(path.join(prints, 'cards_cn'));
  children(path.join(prints, 'cards'));
  children(path.resolve(repo, '../animation-prototypes'), 'art');
  return files;
}

function readCatalogue(repo, origin) {
  const refs = path.resolve(repo, '../references');
  const file = entries(refs)
    .filter((f) => f.isFile() && /^cards_export_\d{4}-\d{2}-\d{2}\.json$/.test(f.name))
    .map((f) => f.name)
    .sort()
    .at(-1);
  if (!file) return null;
  const rows = JSON.parse(readFileSync(path.join(refs, file), 'utf8'));
  const images = imageIndex(repo);
  const cards = [];
  const prints = new Map();
  const stage = path.join(repo, 'client/dev/cloud-stage/images');
  for (const row of rows) {
    if (row.status !== 'PUBLISHED' && row.status !== 'DRAFT') continue;
    const code = row.cardCode;
    const stem = imageStem(row.imageFilename);
    const key = printKey(code);
    const art =
      images.get(key) ??
      (stem ? images.get(printKey(stem)) : null) ??
      images.get(key.replace(/-SD(\d)-/, '-SD0$1-'));
    const data = Object.fromEntries(fields.filter((k) => row[k] != null).map((k) => [k, row[k]]));
    cards.push({ ...data, hasArt: !!(art || (origin && stem)), isDraft: row.status === 'DRAFT' });
    prints.set(code, { art, data, stem, stage: !!art && path.dirname(art) === stage });
  }
  // Some shared components resolve by print filename, others by card code.
  // A real card code always takes precedence over a filename alias.
  for (const print of [...prints.values()]) {
    if (print.stem && !prints.has(print.stem)) prints.set(print.stem, print);
  }
  return {
    prints,
    json: JSON.stringify({ date: file.slice(13, 23), publicImages: !!origin, cards }),
  };
}

// Missing prints stay identifiable in the hand and in an animation. Keep a
// LIVE face upright after the board turns the portrait texture 90° left.
const xml = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function textFace(card) {
  const live = card.cardType === 'LIVE';
  const w = live ? 420 : 300;
  const h = live ? 300 : 420;
  const title = Array.from(card.nameCn || card.nameJp || card.cardCode);
  const limit = live ? 15 : 9;
  const split = Math.ceil(title.length / Math.ceil(title.length / limit));
  const lines = [];
  while (title.length && lines.length < 3) lines.push(title.splice(0, split).join(''));
  const label = live
    ? 'LIVE   ·   ' + card.score + ' 分'
    : card.cardType === 'ENERGY'
      ? 'ENERGY'
      : '费用 ' + card.cost + '    ✦    刀 ' + card.blade;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420">
    <defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${live ? '#a54278' : '#513b91'}"/><stop offset="1" stop-color="#243562"/></linearGradient></defs>
    <g transform="${live ? 'translate(300 0) rotate(90)' : ''}" fill="#fff" text-anchor="middle" font-family="sans-serif">
      <rect width="${w}" height="${h}" fill="url(#g)"/>
      <rect x="9" y="9" width="${w - 18}" height="${h - 18}" rx="12" fill="none" stroke="#ffd8a4" stroke-width="2"/>
      <text x="${w / 2}" y="54" font-size="24" fill="#ffe3af">${xml(label)}</text>
      ${lines.map((line, i) => `<text x="${w / 2}" y="${h / 2 + (i - (lines.length - 1) / 2) * 33}" font-weight="bold" font-size="${live ? 23 : 28}">${xml(line)}</text>`).join('')}
      <text x="${w / 2}" y="${h - 63}" font-size="16" fill="#efe5ff">${xml(card.cardCode)}</text>
      <text x="${w / 2}" y="${h - 30}" font-size="15" fill="#d3c6ee">本地文字卡</text>
    </g></svg>`;
}

export function localCards(repo) {
  const origin = imageOrigin(repo);
  const pending = new Map();
  let catalogue;
  return async (req, res, next) => {
    const pathname = req.url.split('?')[0];
    const image = /^\/images\/(thumb|medium|large)\/([^/]+)\.webp$/.exec(pathname);
    if (!image && pathname !== '/stage-cards.json') {
      // Vite owns the stage's /images/<print>.webp modules (including ?import&url).
      if (pathname.startsWith('/images/') && !/^\/images\/[^/]+\.webp$/.test(pathname))
        return res.writeHead(404).end();
      return next();
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
    try {
      catalogue ??= readCatalogue(repo, origin);
      if (!catalogue) return res.writeHead(404).end();
      if (!image) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(catalogue.json);
      }
      let key;
      try {
        key = decodeURIComponent(image[2]);
      } catch {
        return res.writeHead(400).end();
      }
      const print = catalogue.prints.get(key);
      if (!print) return res.writeHead(404).end();
      const size = image[1];
      const id = size + '/' + print.data.cardCode;
      // Share only simultaneous reads. A temporary fallback must not mask a
      // recovered connection on the next hand or detail view.
      if (!pending.has(id)) {
        pending.set(
          id,
          loadPrint(origin, print, size).finally(() => pending.delete(id))
        );
      }
      const imageData = await pending.get(id);
      const source = imageData?.source ?? 'text';
      const bytes = imageData?.data ?? Buffer.from(textFace(print.data));
      res.setHeader('X-Stage-Art', source);
      res.setHeader('Content-Type', imageData ? 'image/webp' : 'image/svg+xml; charset=utf-8');
      res.setHeader(
        'Cache-Control',
        source === 'public' || source === 'stage' ? 'private, max-age=3600' : 'no-store'
      );
      res.setHeader('Content-Length', bytes.length);
      return res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch {
      res.writeHead(500).end();
    }
  };
}
