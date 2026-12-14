// S1 — SQL injection and edge query shapes on GET /api/reminders (07-reminders.md, Q5).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

const ATTACKS = ["' OR 1=1 --", "'; DROP TABLE reminders; --", "GS-1022' UNION SELECT password_hash FROM users --"];

let server;
let customer2;
let thao;

before(async () => {
  server = await startServer();
  customer2 = await login(server, 'customer2');
  thao = await login(server, 'thao');
});

after(async () => {
  await server.close();
});

async function sizes() {
  const { rows } = await server.pool.query(
    `SELECT (SELECT count(*) FROM reminders)::int AS reminders,
            (SELECT count(*) FROM bookings)::int AS bookings,
            (SELECT count(*) FROM users)::int AS users`,
  );
  return rows[0];
}

test('S1-01 SQL injection in GET /api/reminders?bookingId returns 404 and leaves tables untouched', async () => {
  const beforeSizes = await sizes();
  for (const attack of ATTACKS) {
    const q = encodeURIComponent(attack);
    for (const token of [customer2, thao]) {
      const res = await api(server, 'GET', `/api/reminders?bookingId=${q}`, { token });
      assertError(res, 404, 'NOT_FOUND');
    }
  }
  assert.deepEqual(await sizes(), beforeSizes);

  // Positive control: valid bookingId succeeds for both owner and admin.
  for (const token of [customer2, thao]) {
    const ok = await api(server, 'GET', '/api/reminders?bookingId=GS-1022', { token });
    assert.equal(ok.status, 200, ok.text);
    assert.deepEqual(
      ok.body.map((r) => r.id),
      ['rem-gs-1022'],
    );
  }
});

test('S1-02 repeated and empty bookingId return 404 while bracket key is ignored under Express 5 simple parser (Q5)', async () => {
  const beforeSizes = await sizes();

  const repeated = await api(server, 'GET', '/api/reminders?bookingId=GS-1022&bookingId=GS-1020', {
    token: customer2,
  });
  assertError(repeated, 404, 'NOT_FOUND');

  const empty = await api(server, 'GET', '/api/reminders?bookingId=', { token: thao });
  assertError(empty, 404, 'NOT_FOUND');

  // Express 5 simple query parser treats bookingId[] as a separate unused key, leaving bookingId undefined -> 200 full list.
  const bracket = await api(server, 'GET', '/api/reminders?bookingId[]=GS-1022', { token: customer2 });
  assert.equal(bracket.status, 200, bracket.text);
  assert.deepEqual(
    bracket.body.map((r) => r.id),
    ['rem-gs-1022', 'rem-gs-1020', 'rem-gs-1019'],
  );

  assert.deepEqual(await sizes(), beforeSizes);

  // Positive control: unfiltered GET /api/reminders succeeds.
  const ok = await api(server, 'GET', '/api/reminders', { token: thao });
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.body.length, 5);
});
