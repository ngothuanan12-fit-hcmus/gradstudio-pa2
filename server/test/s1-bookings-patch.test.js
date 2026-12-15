// S1 (Wave 3 — Patch): malformed bodies, wrong root types, and SQL injection on PATCH /api/bookings/:id.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

let server;
let thao;

before(async () => {
  server = await startServer();
  thao = await login(server, 'thao');
});

after(async () => {
  await server.close();
});

async function countBookings() {
  const { rows } = await server.pool.query('SELECT count(*)::int AS n FROM bookings');
  return rows[0].n;
}

test('S1-03 PATCH /api/bookings/:id refuses malformed bodies, wrong root types, and SQLi in :id, and stores SQLi text safely', async () => {
  const id = 'GS-9320';
  try {
    await server.pool.query(
      `INSERT INTO bookings (
         id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
         shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status, remainder_status
       )
       VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
               '2026-10-28', '14:00', '16:00', 'u-tuan', 'r-b', 'u-tuan', 'Chờ cọc 30%', 'unpaid', 'unpaid')`,
      [id],
    );
    const beforeCount = await countBookings();

    // 1. Broken JSON and null body -> 400 VALIDATION_ERROR with empty fields {}.
    const brokenJson = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      raw: '{',
      headers: { 'content-type': 'application/json' },
    });
    assertError(brokenJson, 400, 'VALIDATION_ERROR');
    assert.deepEqual(brokenJson.body.error.fields, {});

    const nullBody = await api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body: null });
    assertError(nullBody, 400, 'VALIDATION_ERROR');
    assert.deepEqual(nullBody.body.error.fields, {});

    // 2. Empty object or array body -> 400 VALIDATION_ERROR with empty fields {}.
    for (const body of [{}, []]) {
      const res = await api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body });
      assertError(res, 400, 'VALIDATION_ERROR');
      assert.deepEqual(res.body.error.fields, {});
    }

    // 3. SQLi in :id -> 404 NOT_FOUND, never 500, DB unchanged.
    for (const badId of ["GS-1023' OR '1'='1", "'; DROP TABLE bookings; --"]) {
      const res = await api(server, 'PATCH', `/api/bookings/${encodeURIComponent(badId)}`, {
        token: thao,
        body: { sessionType: 'Test' },
      });
      assertError(res, 404, 'NOT_FOUND');
    }

    // 4. SQLi payload in sessionType -> 200, stored verbatim as plain text, bookings table intact.
    const payload = "'; DROP TABLE bookings; --";
    const stored = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: { sessionType: payload },
    });
    assert.equal(stored.status, 200, stored.text);
    assert.equal(stored.body.sessionType, payload);

    const dbRow = await server.pool.query('SELECT session_type FROM bookings WHERE id = $1', [id]);
    assert.equal(dbRow.rows[0].session_type, payload);
    assert.equal(await countBookings(), beforeCount);
  } finally {
    await server.pool.query('DELETE FROM bookings WHERE id = $1', [id]);
  }
});
