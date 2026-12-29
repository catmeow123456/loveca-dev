import { createReadStream } from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { localCards } from './localCards.mjs';

const root = import.meta.dirname;
const repo = path.resolve(root, '../../..');
const art = path.join(repo, 'client/src/components/game/cloud-stage/art');
const assets = new Map([
  ['/art/blossom-back.png', path.join(art, 'blossom-back.png')],
  ...['/images/thumb/back.webp', '/images/medium/back.webp', '/images/large/back.webp'].map(
    (url) => [url, path.join(art, 'blossom-back.png')]
  ),
  ['/back.jpg', path.join(art, 'blossom-back.png')],
  ['/images/static/deck.png', path.join(repo, 'assets/deck.png')],
  ['/fonts/NotoSansSC-600-loveca.ttf', path.join(repo, 'assets/fonts/NotoSansSC-600-loveca.ttf')],
]);

export default defineConfig({
  root,
  publicDir: false,
  optimizeDeps: { include: ['yaml', 'zod/v4'] },
  cacheDir: path.join(repo, 'client/node_modules/.vite-cloud-stage'),
  plugins: [
    tailwindcss(),
    {
      name: 'local-cloud-stage',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const url = new URL(req.url, 'http://127.0.0.1');
          if (url.pathname.startsWith('/api/')) {
            res.setHeader('Content-Type', 'application/json');
            res.end('{}');
            return;
          }
          const file = assets.get(url.pathname);
          if (!file) return next();
          res.setHeader('Content-Type', file.endsWith('ttf') ? 'font/ttf' : 'image/png');
          createReadStream(file).on('error', next).pipe(res);
        });
        server.middlewares.use(localCards(repo));
      },
    },
  ],
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: { '@': path.join(repo, 'client/src'), '@game': path.join(repo, 'src') },
    dedupe: ['react', 'react-dom'],
  },
  server: {
    host: '127.0.0.1',
    port: 5175,
    strictPort: true,
    fs: { allow: [repo] },
    headers: {
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' ws://127.0.0.1:5175; media-src 'none'",
    },
  },
});
