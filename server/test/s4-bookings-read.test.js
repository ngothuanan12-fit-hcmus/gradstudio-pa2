// S4 (Wave 1 — Read): auth, role checks, and customer scoping on GET /api/bookings and GET /api/bookings/:id.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

let server;
let tokens;

before(async () => {
  server = await startServer();
  tokens = {
    linh: await login(server, 'linh'),
    customer2: await login(server, 'customer2'),
    thao: await login(server, 'thao'),
    mai: await login(server, 'mai'),
    superadmin: await login(server, 'superadmin'),
  };
});

after(async () => {
  await server.close();
});

async function sizes() {
  const { rows } = await server.pool.query(
    `SELECT (SELECT count(*) FROM bookings)::int AS bookings,
            (SELECT count(*) FROM payments)::int AS payments,
            (SELECT count(*) FROM jobs)::int AS jobs,
            (SELECT count(*) FROM reminders)::int AS reminders`,
  );
  return rows[0];
}

test('S4-01 GET /api/bookings and GET /:id require a valid token (401 without or forged token)', async () => {
  const beforeSizes = await sizes();

  for (const path of ['/api/bookings', '/api/bookings/GS-1022']) {
    const noToken = await api(server, 'GET', path);
    assertError(noToken, 401, 'UNAUTHENTICATED');

    const forged = await api(server, 'GET', path, { token: 'not-a-valid-jwt' });
    assertError(forged, 401, 'UNAUTHENTICATED');
  }

  // Positive control: admin succeeds on both read routes.
  const list = await api(server, 'GET', '/api/bookings', { token: tokens.thao });
  assert.equal(list.status, 200, list.text);
  const detail = await api(server, 'GET', '/api/bookings/GS-1022', { token: tokens.thao });
  assert.equal(detail.status, 200, detail.text);
  assert.deepEqual(await sizes(), beforeSizes);
});

test('S4-02 staff and superadmin receive 403 FORBIDDEN on GET /api/bookings and GET /:id', async () => {
  const beforeSizes = await sizes();

  for (const role of ['mai', 'superadmin']) {
    for (const path of ['/api/bookings', '/api/bookings/GS-1022']) {
      const denied = await api(server, 'GET', path, { token: tokens[role] });
      assertError(denied, 403, 'FORBIDDEN');
    }
  }

  // Positive control: admin succeeds on both read routes.
  const list = await api(server, 'GET', '/api/bookings', { token: tokens.thao });
  assert.equal(list.status, 200, list.text);
  const detail = await api(server, 'GET', '/api/bookings/GS-1022', { token: tokens.thao });
  assert.equal(detail.status, 200, detail.text);
  assert.deepEqual(await sizes(), beforeSizes);
});

test('S4-04 customers only see their own bookings (including with status filter) and receive 404 on others', async () => {
  const beforeSizes = await sizes();

  const linhList = await api(server, 'GET', '/api/bookings', { token: tokens.linh });
  assert.equal(linhList.status, 200, linhList.text);
  assert.deepEqual(linhList.body, []);

  const linhOther = await api(server, 'GET', '/api/bookings/GS-1022', { token: tokens.linh });
  assertError(linhOther, 404, 'NOT_FOUND');

  const c2List = await api(server, 'GET', '/api/bookings', { token: tokens.customer2 });
  assert.equal(c2List.status, 200, c2List.text);
  assert.deepEqual(
    c2List.body.map((b) => b.id),
    ['GS-1022', 'GS-1020', 'GS-1019'],
  );
  assert.ok(c2List.body.every((b) => b.customer.id === 'u-customer2'));

  // Status filter must remain scoped to the signed-in customer: GS-1021 (Hoàn thành) belongs to u-bao -> [].
  const c2Done = await api(server, 'GET', `/api/bookings?status=${encodeURIComponent('Hoàn thành')}`, {
    token: tokens.customer2,
  });
  assert.equal(c2Done.status, 200, c2Done.text);
  assert.deepEqual(c2Done.body, []);

  const c2Other = await api(server, 'GET', '/api/bookings/GS-1023', { token: tokens.customer2 });
  assertError(c2Other, 404, 'NOT_FOUND');

  // Positive control: owner reads own booking detail.
  const c2Own = await api(server, 'GET', '/api/bookings/GS-1022', { token: tokens.customer2 });
  assert.equal(c2Own.status, 200, c2Own.text);
  assert.equal(c2Own.body.customer.id, 'u-customer2');
  assert.deepEqual(await sizes(), beforeSizes);
});
