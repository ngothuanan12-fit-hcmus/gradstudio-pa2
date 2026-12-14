// S4 (Wave 3 — Patch): auth and admin-only role enforcement on PATCH /api/bookings/:id.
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

async function setupBooking(id) {
  await server.pool.query(
    `INSERT INTO bookings (
       id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
       shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status, remainder_status
     )
     VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Ban đầu', 1, '[]'::jsonb,
             '2026-10-28', '14:00', '16:00', 'u-tuan', 'r-b', 'u-tuan', 'Chờ cọc 30%', 'unpaid', 'unpaid')`,
    [id],
  );
}

async function readSessionType(id) {
  const { rows } = await server.pool.query('SELECT session_type FROM bookings WHERE id = $1', [id]);
  return rows[0]?.session_type ?? null;
}

test('S4-01 PATCH /api/bookings/:id requires a valid token (401 without or forged token)', async () => {
  const id = 'GS-9321';
  try {
    await setupBooking(id);

    const noToken = await api(server, 'PATCH', `/api/bookings/${id}`, { body: { sessionType: 'Đổi' } });
    assertError(noToken, 401, 'UNAUTHENTICATED');

    const forged = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: 'not-a-valid-jwt',
      body: { sessionType: 'Đổi' },
    });
    assertError(forged, 401, 'UNAUTHENTICATED');

    assert.equal(await readSessionType(id), 'Ban đầu');
  } finally {
    await server.pool.query('DELETE FROM bookings WHERE id = $1', [id]);
  }
});

test('S4-02 staff and superadmin receive 403 FORBIDDEN on PATCH /api/bookings/:id', async () => {
  const id = 'GS-9322';
  try {
    await setupBooking(id);

    for (const role of ['mai', 'superadmin']) {
      const denied = await api(server, 'PATCH', `/api/bookings/${id}`, {
        token: tokens[role],
        body: { sessionType: 'Đổi' },
      });
      assertError(denied, 403, 'FORBIDDEN');
    }

    assert.equal(await readSessionType(id), 'Ban đầu');
  } finally {
    await server.pool.query('DELETE FROM bookings WHERE id = $1', [id]);
  }
});

test('S4-03 customers (owner and other) receive 403 FORBIDDEN on PATCH /api/bookings/:id while admin succeeds', async () => {
  const id = 'GS-9323';
  try {
    await setupBooking(id);

    for (const customer of ['linh', 'customer2']) {
      const denied = await api(server, 'PATCH', `/api/bookings/${id}`, {
        token: tokens[customer],
        body: { sessionType: 'Đổi' },
      });
      assertError(denied, 403, 'FORBIDDEN');
    }
    assert.equal(await readSessionType(id), 'Ban đầu');

    // Positive control: admin succeeds (200).
    const ok = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: tokens.thao,
      body: { sessionType: 'Admin đổi' },
    });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(await readSessionType(id), 'Admin đổi');
  } finally {
    await server.pool.query('DELETE FROM bookings WHERE id = $1', [id]);
  }
});
