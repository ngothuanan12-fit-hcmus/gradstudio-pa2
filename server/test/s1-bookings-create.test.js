// S1 (Wave 2 — Create): SQL injection and wrong types on POST /api/bookings with exact status codes per input.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

const ATTACKS = ["' OR 1=1 --", "'; DROP TABLE bookings; --", "c-linh' UNION SELECT password_hash FROM users --"];
const PROPOSAL = {
  date: '2026-10-24',
  makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
  shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
};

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
            (SELECT count(*) FROM conversations)::int AS conversations,
            (SELECT count(*) FROM users)::int AS users,
            (SELECT count(*) FROM jobs)::int AS jobs,
            (SELECT count(*) FROM reminders)::int AS reminders`,
  );
  return rows[0];
}

function assertFieldError(res, key) {
  assertError(res, 400, 'VALIDATION_ERROR');
  assert.equal(typeof res.body.error.fields?.[key], 'string', `missing field error for ${key}: ${res.text}`);
  assert.ok(res.body.error.fields[key].length > 0);
}

test('S1-02 POST /api/bookings refuses malformed bodies, wrong types (400), and SQLi (404/400) without DB mutation', async () => {
  const convId = 'c-s1-02';
  try {
    await server.pool.query(
      `INSERT INTO conversations (id, customer_id, status, booking_id) VALUES ($1, 'u-linh', 'Đã chốt lịch', NULL)`,
      [convId],
    );
    await server.pool.query(
      `INSERT INTO proposals (id, conversation_id, date, makeup, shoot, status)
       VALUES ($1, $2, $3, $4, $5, 'agreed')`,
      [`p-${convId}`, convId, PROPOSAL.date, JSON.stringify(PROPOSAL.makeup), JSON.stringify(PROPOSAL.shoot)],
    );
    const beforeSizes = await sizes();

    // 1. Non-object bodies -> 400 VALIDATION_ERROR (null and broken JSON rejected by express.json parser).
    for (const body of [{}, []]) {
      const res = await api(server, 'POST', '/api/bookings', { token: thao, body });
      assertFieldError(res, 'conversationId');
    }
    const nullBody = await api(server, 'POST', '/api/bookings', { token: thao, body: null });
    assertError(nullBody, 400, 'VALIDATION_ERROR');
    const brokenJson = await api(server, 'POST', '/api/bookings', {
      token: thao,
      raw: '{',
      headers: { 'content-type': 'application/json' },
    });
    assertError(brokenJson, 400, 'VALIDATION_ERROR');

    const validBase = {
      conversationId: convId,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      people: 1,
      editStaffId: 'u-tuan',
    };

    // 2. Wrong types for people and extras -> 400 with exact field key.
    for (const people of ['1', 1.5, true, null]) {
      const res = await api(server, 'POST', '/api/bookings', { token: thao, body: { ...validBase, people } });
      assertFieldError(res, 'people');
    }
    for (const extras of ['makeup', 123, [null], ['makeup']]) {
      const res = await api(server, 'POST', '/api/bookings', { token: thao, body: { ...validBase, extras } });
      assertFieldError(res, 'extras');
    }

    // 3. SQLi strings: conversationId -> 404 NOT_FOUND; serviceId / packageId / editStaffId -> 400 with exact key.
    for (const attack of ATTACKS) {
      const byConv = await api(server, 'POST', '/api/bookings', {
        token: thao,
        body: { ...validBase, conversationId: attack },
      });
      assertError(byConv, 404, 'NOT_FOUND');

      const byService = await api(server, 'POST', '/api/bookings', {
        token: thao,
        body: { ...validBase, serviceId: attack },
      });
      assertFieldError(byService, 'serviceId');

      const byPkg = await api(server, 'POST', '/api/bookings', {
        token: thao,
        body: { ...validBase, packageId: attack },
      });
      assertFieldError(byPkg, 'packageId');

      const byEdit = await api(server, 'POST', '/api/bookings', {
        token: thao,
        body: { ...validBase, editStaffId: attack },
      });
      assertFieldError(byEdit, 'editStaffId');
    }

    assert.deepEqual(await sizes(), beforeSizes);

    // Positive control: valid POST /api/bookings succeeds (201).
    const ok = await api(server, 'POST', '/api/bookings', { token: thao, body: validBase });
    assert.equal(ok.status, 201, ok.text);
  } finally {
    await server.pool.query('DELETE FROM bookings WHERE conversation_id = $1', [convId]);
    await server.pool.query('DELETE FROM conversations WHERE id = $1', [convId]);
  }
});
