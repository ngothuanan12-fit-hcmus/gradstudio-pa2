// S4 — authentication, role checks, and customer scoping on GET /api/reminders (07-reminders.md).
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

test('S4-01 GET /api/reminders requires a valid token (401 without or forged token)', async () => {
  for (const path of ['/api/reminders', '/api/reminders?bookingId=GS-1022']) {
    const noToken = await api(server, 'GET', path);
    assertError(noToken, 401, 'UNAUTHENTICATED');

    const forged = await api(server, 'GET', path, { token: 'not-a-valid-jwt' });
    assertError(forged, 401, 'UNAUTHENTICATED');
  }

  // Positive control: admin succeeds.
  const ok = await api(server, 'GET', '/api/reminders', { token: tokens.thao });
  assert.equal(ok.status, 200, ok.text);
});

test('S4-02 staff and superadmin receive 403 FORBIDDEN on GET /api/reminders', async () => {
  for (const role of ['mai', 'superadmin']) {
    const denied = await api(server, 'GET', '/api/reminders', { token: tokens[role] });
    assertError(denied, 403, 'FORBIDDEN');
  }

  // Positive control: admin succeeds.
  const ok = await api(server, 'GET', '/api/reminders', { token: tokens.thao });
  assert.equal(ok.status, 200, ok.text);
});

test('S4-03 customer cannot read another customer booking reminders (404) and only sees own reminders', async () => {
  const other = await api(server, 'GET', '/api/reminders?bookingId=GS-1022', { token: tokens.linh });
  assertError(other, 404, 'NOT_FOUND');

  const unknown = await api(server, 'GET', '/api/reminders?bookingId=GS-9999', { token: tokens.linh });
  assertError(unknown, 404, 'NOT_FOUND');

  const ownList = await api(server, 'GET', '/api/reminders', { token: tokens.customer2 });
  assert.equal(ownList.status, 200, ownList.text);
  assert.equal(ownList.body.length, 3);
  assert.ok(ownList.body.every((r) => r.customerId === 'u-customer2'));

  // Positive control: owner reads own booking reminders.
  const ownBooking = await api(server, 'GET', '/api/reminders?bookingId=GS-1022', { token: tokens.customer2 });
  assert.equal(ownBooking.status, 200, ownBooking.text);
  assert.deepEqual(
    ownBooking.body.map((r) => r.id),
    ['rem-gs-1022'],
  );
});
