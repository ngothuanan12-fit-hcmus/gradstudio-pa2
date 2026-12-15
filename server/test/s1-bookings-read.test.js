// S1 (Wave 1 — Read): SQL injection, repeated/empty status query, and bracket key on GET /api/bookings & GET /:id.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

const ATTACKS = ["' OR 1=1 --", "'; DROP TABLE bookings; --", "GS-1022' UNION SELECT password_hash FROM users --"];

let server;
let thao;

before(async () => {
  server = await startServer();
  thao = await login(server, 'thao');
});

after(async () => {
  await server.close();
});

async function sizes() {
  const { rows } = await server.pool.query(
    `SELECT (SELECT count(*) FROM bookings)::int AS bookings,
            (SELECT count(*) FROM users)::int AS users,
            (SELECT count(*) FROM conversations)::int AS conversations,
            (SELECT count(*) FROM jobs)::int AS jobs,
            (SELECT count(*) FROM reminders)::int AS reminders`,
  );
  return rows[0];
}

test('S1-01 GET /api/bookings and GET /:id refuse SQLi, repeated, and empty status without 500 or DB mutation', async () => {
  const beforeSizes = await sizes();

  for (const attack of ATTACKS) {
    const q = encodeURIComponent(attack);

    const byStatus = await api(server, 'GET', `/api/bookings?status=${q}`, { token: thao });
    assertError(byStatus, 400, 'VALIDATION_ERROR');
    assert.equal(typeof byStatus.body.error.fields?.status, 'string');
    assert.ok(byStatus.body.error.fields.status.length > 0);

    const byId = await api(server, 'GET', `/api/bookings/${q}`, { token: thao });
    assertError(byId, 404, 'NOT_FOUND');
  }

  const repeated = await api(
    server,
    'GET',
    `/api/bookings?status=${encodeURIComponent('Đã đặt lịch')}&status=${encodeURIComponent('Hoàn thành')}`,
    { token: thao },
  );
  assertError(repeated, 400, 'VALIDATION_ERROR');
  assert.equal(typeof repeated.body.error.fields?.status, 'string');
  assert.ok(repeated.body.error.fields.status.length > 0);

  const empty = await api(server, 'GET', '/api/bookings?status=', { token: thao });
  assertError(empty, 400, 'VALIDATION_ERROR');
  assert.equal(typeof empty.body.error.fields?.status, 'string');
  assert.ok(empty.body.error.fields.status.length > 0);

  // Express 5 simple query parser ignores unknown key `status[]`, returning full list (200).
  const bracket = await api(server, 'GET', `/api/bookings?status[]=${encodeURIComponent('Hoàn thành')}`, {
    token: thao,
  });
  assert.equal(bracket.status, 200, bracket.text);
  assert.equal(bracket.body.length, 5);

  assert.deepEqual(await sizes(), beforeSizes);

  // Positive controls: valid status filter and valid booking id succeed.
  const okList = await api(server, 'GET', `/api/bookings?status=${encodeURIComponent('Đã đặt lịch')}`, {
    token: thao,
  });
  assert.equal(okList.status, 200, okList.text);
  assert.equal(okList.body.length, 4);

  const okDetail = await api(server, 'GET', '/api/bookings/GS-1022', { token: thao });
  assert.equal(okDetail.status, 200, okDetail.text);
  assert.equal(okDetail.body.id, 'GS-1022');
});
