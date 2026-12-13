// S4 — access control on all 4 routes of 04-schedule.md: 401 without token, 403 for non-admin, 200 for admin.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

const CHECK_BODY = {
  date: '2026-10-25',
  makeup: null,
  shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
};

let server;
let tokens;

before(async () => {
  server = await startServer();
  tokens = {
    linh: await login(server, 'linh'),
    mai: await login(server, 'mai'),
    superadmin: await login(server, 'superadmin'),
    thao: await login(server, 'thao'),
  };
});

after(async () => {
  await server.close();
});

async function assertAdminOnly(method, path, body) {
  const noToken = await api(server, method, path, { body });
  assertError(noToken, 401, 'UNAUTHENTICATED');

  for (const role of ['linh', 'mai', 'superadmin']) {
    const denied = await api(server, method, path, { token: tokens[role], body });
    assertError(denied, 403, 'FORBIDDEN');
  }

  const allowed = await api(server, method, path, { token: tokens.thao, body });
  assert.equal(allowed.status, 200, allowed.text);
}

test('S4-01 GET /api/staff requires admin role', async () => {
  await assertAdminOnly('GET', '/api/staff');
});

test('S4-02 GET /api/rooms requires admin role', async () => {
  await assertAdminOnly('GET', '/api/rooms');
});

test('S4-03 GET /api/schedule requires admin role', async () => {
  await assertAdminOnly('GET', '/api/schedule?date=2026-10-25');
});

test('S4-04 POST /api/schedule/check requires admin role', async () => {
  await assertAdminOnly('POST', '/api/schedule/check', CHECK_BODY);
});
