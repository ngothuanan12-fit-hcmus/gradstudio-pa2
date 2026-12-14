// S4 (Wave 2 — Create): auth and admin-only role enforcement on POST /api/bookings.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

const PROPOSAL = {
  date: '2026-10-24',
  makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
  shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
};

let server;
let tokens;

before(async () => {
  server = await startServer();
  tokens = {
    linh: await login(server, 'linh'),
    thao: await login(server, 'thao'),
    mai: await login(server, 'mai'),
    superadmin: await login(server, 'superadmin'),
  };
});

after(async () => {
  await server.close();
});

async function setupConv(convId) {
  await server.pool.query(
    `INSERT INTO conversations (id, customer_id, status, booking_id) VALUES ($1, 'u-linh', 'Đã chốt lịch', NULL)`,
    [convId],
  );
  await server.pool.query(
    `INSERT INTO proposals (id, conversation_id, date, makeup, shoot, status)
     VALUES ($1, $2, $3, $4, $5, 'agreed')`,
    [`p-${convId}`, convId, PROPOSAL.date, JSON.stringify(PROPOSAL.makeup), JSON.stringify(PROPOSAL.shoot)],
  );
  return {
    conversationId: convId,
    serviceId: 'tot-nghiep',
    packageId: 'tot-nghiep-premium',
    people: 1,
    editStaffId: 'u-tuan',
  };
}

async function cleanupConv(convId) {
  await server.pool.query('DELETE FROM bookings WHERE conversation_id = $1', [convId]);
  await server.pool.query('DELETE FROM conversations WHERE id = $1', [convId]);
}

async function countBookings() {
  const { rows } = await server.pool.query('SELECT count(*)::int AS n FROM bookings');
  return rows[0].n;
}

test('S4-01 POST /api/bookings requires a valid token (401 without or forged token)', async () => {
  const convId = 'c-s4-01';
  try {
    const body = await setupConv(convId);
    const beforeCount = await countBookings();

    const noToken = await api(server, 'POST', '/api/bookings', { body });
    assertError(noToken, 401, 'UNAUTHENTICATED');

    const forged = await api(server, 'POST', '/api/bookings', { token: 'not-a-valid-jwt', body });
    assertError(forged, 401, 'UNAUTHENTICATED');

    assert.equal(await countBookings(), beforeCount);

    // Positive control: admin succeeds (201).
    const ok = await api(server, 'POST', '/api/bookings', { token: tokens.thao, body });
    assert.equal(ok.status, 201, ok.text);
  } finally {
    await cleanupConv(convId);
  }
});

test('S4-02 staff and superadmin receive 403 FORBIDDEN on POST /api/bookings', async () => {
  const convId = 'c-s4-02';
  try {
    const body = await setupConv(convId);
    const beforeCount = await countBookings();

    for (const role of ['mai', 'superadmin']) {
      const denied = await api(server, 'POST', '/api/bookings', { token: tokens[role], body });
      assertError(denied, 403, 'FORBIDDEN');
    }

    assert.equal(await countBookings(), beforeCount);

    // Positive control: admin succeeds (201).
    const ok = await api(server, 'POST', '/api/bookings', { token: tokens.thao, body });
    assert.equal(ok.status, 201, ok.text);
  } finally {
    await cleanupConv(convId);
  }
});

test('S4-03 customer receives 403 FORBIDDEN on POST /api/bookings while admin succeeds', async () => {
  const convId = 'c-s4-03';
  try {
    const body = await setupConv(convId);
    const beforeCount = await countBookings();

    const denied = await api(server, 'POST', '/api/bookings', { token: tokens.linh, body });
    assertError(denied, 403, 'FORBIDDEN');
    assert.equal(await countBookings(), beforeCount);
    const { rows } = await server.pool.query('SELECT booking_id FROM conversations WHERE id = $1', [convId]);
    assert.equal(rows[0].booking_id, null);

    // Positive control: admin succeeds (201).
    const ok = await api(server, 'POST', '/api/bookings', { token: tokens.thao, body });
    assert.equal(ok.status, 201, ok.text);
  } finally {
    await cleanupConv(convId);
  }
});
