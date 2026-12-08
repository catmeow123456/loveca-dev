import express from 'express';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../src/server/db/pool.js', () => ({ pool: mocks }));
import { annualRecapRouter } from '../../src/server/routes/annual-recap.js';
import { currentYear } from '../../src/server/annual-recap/service.js';

const admin = '10000000-0000-4000-8000-000000000001',
  me = '20000000-0000-4000-8000-000000000002';
const db = new PGlite();
let server: Server, base: string;
beforeAll(async () => {
  await db.exec(
    'CREATE TABLE profiles(id uuid PRIMARY KEY,username text,display_name text,role text)'
  );
  const migration = readFileSync(
    new URL('../../drizzle/0051_annual_recaps.sql', import.meta.url),
    'utf8'
  );
  await db.exec(migration);
  await db.query(
    "INSERT INTO profiles VALUES($1,'admin','管理员','admin'),($2,'player','玩家','user')",
    [admin, me]
  );
  mocks.query.mockImplementation(async (sql: string, params: unknown[]) => {
    const result = await db.query(sql, params);
    return { ...result, rowCount: result.affectedRows || result.rows.length };
  });
  const app = express();
  app.use(
    express.json(),
    (req, _res, next) => {
      const id = req.get('X-Test-Viewer');
      if (id) req.user = { id, role: id === admin ? 'admin' : 'user' };
      next();
    },
    annualRecapRouter
  );
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
});
afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  await db.close();
});

function get(path: string, id?: string) {
  return fetch(base + path, { headers: id ? { 'X-Test-Viewer': id } : {} });
}
function visibility(enabled: boolean) {
  return fetch(base + '/admin/visibility', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Test-Viewer': admin },
    body: JSON.stringify({ enabled }),
  });
}

it('gates both reports by publication and resolves the player from the authenticated session', async () => {
  expect((await get('/availability')).status).toBe(401);
  expect((await (await get('/availability', me)).json()).data.enabled).toBe(false);
  expect((await visibility(true)).status).toBe(409);
  const year = currentYear();
  await db.query('INSERT INTO annual_recap_years(year) VALUES($1)', [year]);
  await db.query('INSERT INTO annual_recap_platforms VALUES($1,now(),$2)', [
    year,
    JSON.stringify({ human: 7 }),
  ]);
  await db.query('INSERT INTO annual_recap_players VALUES($1,$2,$3)', [
    year,
    admin,
    JSON.stringify({ logs: ['private'] }),
  ]);
  for (const path of ['/me', '/platform']) expect((await get(path, me)).status).toBe(404);
  expect((await (await get('/availability', admin)).json()).data).toEqual({
    year,
    enabled: false,
    hasPersonal: false,
  });
  expect((await get('/admin/players/' + admin, me)).status).toBe(403);
  expect((await get('/admin/players/' + admin, admin)).status).toBe(200);
  expect((await (await get('/admin/platform', admin)).json()).data.personal).toBeNull();
  expect((await visibility(true)).status).toBe(200);
  for (const viewer of [me, admin]) {
    expect((await (await get('/availability', viewer)).json()).data).toEqual({
      year,
      enabled: true,
      hasPersonal: viewer === admin,
    });
  }
  const mine = await get('/me?userId=' + admin, me);
  expect(mine.headers.get('Cache-Control')).toContain('no-store');
  const body: unknown = await mine.json();
  expect(body).toHaveProperty('data.personal', { name: '玩家', data: null });
  expect(body).toHaveProperty(
    'data.excludedCardCodes',
    expect.arrayContaining(['PL!-sd1-002', 'PL!-sd1-005'])
  );
  expect((await (await get('/platform', me)).json()).data.platform).toEqual({ human: 7 });
  expect((await visibility(false)).status).toBe(200);
  expect((await get('/me', admin)).status).toBe(404);
  expect((await get('/admin/platform', admin)).status).toBe(200);
});
