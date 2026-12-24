// Uses TEST_DATABASE_URL and DROPS its fuel_prices table: never point it at real data.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const { Pool } = require('pg');
const createApp = require('../src/app');

let db, server, base;
before(async () => {
  assert.ok(process.env.TEST_DATABASE_URL, 'set TEST_DATABASE_URL');
  db = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP TABLE IF EXISTS fuel_prices');
  await db.query(fs.readFileSync('db/schema.sql', 'utf8'));
  await db.query(fs.readFileSync('db/seed.sql', 'utf8'));
  server = createApp({ db, adminKey: 'k', log: false }).listen(0);
  base = `http://localhost:${server.address().port}`;
});
after(async () => { server.close(); await db.end(); });

const send = (method, url, body, key = 'k') => fetch(base + url, {
  method,
  headers: { 'Content-Type': 'application/json', 'x-api-key': key },
  body: typeof body === 'string' ? body : body && JSON.stringify(body),
});
const price = { fuel_type: 'ulp95', region: 'inland', price_cents: 2150.5, effective_date: '2027-01-06' };

test('pages and assets are served', async () => {
  for (const url of ['/health', '/', '/admin', '/admin.js', '/dashboard.js', '/vendor/chart.js']) {
    assert.strictEqual((await send('GET', url)).status, 200, url);
  }
});

test('filters and latest', async () => {
  const rows = await (await send('GET', '/api/v1/prices?fuel=ulp95&region=coastal&from=2026-11-01')).json();
  assert.deepStrictEqual(rows.map((r) => r.effective_date), ['2026-12-02', '2026-11-04']);
  assert.strictEqual((await (await send('GET', '/api/v1/prices/latest')).json()).length, 10);
});

test('create, duplicate, update, delete', async () => {
  const res = await send('POST', '/api/v1/prices', price);
  assert.strictEqual(res.status, 201);
  const { id } = await res.json();
  assert.strictEqual((await send('POST', '/api/v1/prices', price)).status, 409);
  const updated = await (await send('PUT', `/api/v1/prices/${id}`, { ...price, price_cents: 2200 })).json();
  assert.strictEqual(updated.price_cents, 2200);
  assert.strictEqual((await send('DELETE', `/api/v1/prices/${id}`)).status, 204);
  assert.strictEqual((await send('DELETE', `/api/v1/prices/${id}`)).status, 404);
});

test('bad requests are rejected', async () => {
  const cases = [
    [401, 'POST', '/api/v1/prices', price, 'wrong'],
    [400, 'POST', '/api/v1/prices', { ...price, price_cents: -1 }],
    [400, 'POST', '/api/v1/prices', { ...price, effective_date: '2027-02-30' }],
    [400, 'POST', '/api/v1/prices', '{bad'],
    [400, 'GET', '/api/v1/prices?fuel=a&fuel=b'],
    [400, 'GET', '/api/v1/prices?from=0000-01-01'],
    [400, 'DELETE', '/api/v1/prices/abc'],
    [404, 'GET', '/nope'],
  ];
  for (const [status, method, url, body, key] of cases) {
    assert.strictEqual((await send(method, url, body, key)).status, status, `${method} ${url}`);
  }
});

test('provider sync upserts prices', async () => {
  const sync = require('../src/sync');
  const reply = { success: true, effective_date: '2027-01-06', fuel_prices: { inland: { petrol_95: '27.01' } } };
  const fake = async () => ({ ok: true, json: async () => reply });
  assert.strictEqual(await sync(db, 'x', fake), 1);
  assert.strictEqual(await sync(db, 'x', fake), 1);
  const rows = await (await send('GET', '/api/v1/prices?from=2027-01-06')).json();
  assert.deepStrictEqual(rows.map((r) => r.price_cents), [2701]);
  await assert.rejects(sync(db, 'x', async () => ({ ok: true, json: async () => ({ success: false, message: 'Invalid API key.' }) })), /Invalid/);
});
