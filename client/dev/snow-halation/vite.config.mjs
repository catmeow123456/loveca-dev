import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
const root = import.meta.dirname,
  repo = path.resolve(root, '../../..');
export default defineConfig({
  root,
  cacheDir: path.join(repo, 'client/node_modules/.vite-snow-halation'),
  plugins: [
    tailwindcss(),
    {
      name: 'isolated-snow-halation',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const url = new URL(req.url, 'http://127.0.0.1');
          // Memory-only GameSession. The review page cannot contact an account or backend API.
          if (url.pathname.startsWith('/api/')) {
            res.setHeader('Content-Type', 'application/json');
            res.end('{}');
            return;
          }
          if (url.pathname === '/fonts/NotoSansSC-600-loveca.ttf') {
            res.setHeader('Content-Type', 'font/ttf');
            fs.createReadStream(path.join(repo, 'assets', url.pathname)).pipe(res);
            return;
          }
          if (!['/back.jpg', '/deck.png', '/images/static/deck.png'].includes(url.pathname))
            return next();
          res.setHeader('Content-Type', url.pathname.endsWith('.jpg') ? 'image/jpeg' : 'image/png');
          fs.createReadStream(path.join(repo, 'assets', path.basename(url.pathname))).pipe(res);
        });
      },
    },
  ],
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: { '@': path.join(repo, 'client/src'), '@game': path.join(repo, 'src') },
    dedupe: ['react', 'react-dom'],
  },
  server: { host: '127.0.0.1', port: 5191, strictPort: true, fs: { allow: [repo] } },
});
