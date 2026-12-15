// S1 (Wave 4 — Reschedule): validation and SQL injection checks on PATCH /api/bookings/:id schedule fields.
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

function assertFieldError(res, keys) {
  assertError(res, 400, 'VALIDATION_ERROR');
  for (const key of keys) {
    assert.equal(typeof res.body.error.fields?.[key], 'string', `missing field error for ${key}: ${res.text}`);
    assert.ok(res.body.error.fields[key].length > 0, `empty field error for ${key}: ${res.text}`);
  }
}

test('S1-04 PATCH /api/bookings/:id validates date, makeup, and shoot leaf fields and refuses SQLi without DB mutation', async () => {
  const id = 'GS-9440';
  try {
    await server.pool.query(
      `INSERT INTO bookings (
         id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
         makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id,
         status, deposit_status, remainder_status
       )
       VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
               '2026-11-15', '13:00', '14:00', 'u-mai', '14:00', '16:00', 'u-tuan', 'r-b', 'u-tuan',
               'Chờ cọc 30%', 'unpaid', 'unpaid')`,
      [id],
    );
    const beforeRow = (
      await server.pool.query(
        'SELECT date, makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id FROM bookings WHERE id = $1',
        [id],
      )
    ).rows[0];

    // 1. Invalid date formats, impossible calendar date, wrong types, and SQLi -> 400 fields.date.
    for (const date of ['24-10-2026', '2026-02-30', '', 123, null, "2026-10-24' OR '1'='1"]) {
      const res = await api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body: { date } });
      assertFieldError(res, ['date']);
    }

    // 2. Wrong-type makeup container (array/string/number; null is valid to clear makeup) -> 400 leaf makeup.* keys.
    for (const makeup of [[], '13:00', 123]) {
      const res = await api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body: { makeup } });
      assertFieldError(res, ['makeup.from', 'makeup.to', 'makeup.staffId']);
    }

    // 3. Wrong-type shoot container (including null, since shoot is required) -> 400 leaf shoot.* keys.
    for (const shoot of [null, [], '14:00', 123]) {
      const res = await api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body: { shoot } });
      assertFieldError(res, ['shoot.from', 'shoot.to', 'shoot.staffId', 'shoot.roomId']);
    }

    // 4. Invalid leaf times (malformed, to <= from) and unknown staff/room (including SQLi) -> 400 exact leaf keys.
    const badMakeupTimes = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: { makeup: { from: '25:00', to: '14:00', staffId: 'u-mai' } },
    });
    assertFieldError(badMakeupTimes, ['makeup.from']);

    const reversedMakeup = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: { makeup: { from: '14:00', to: '14:00', staffId: 'u-mai' } },
    });
    assertFieldError(reversedMakeup, ['makeup.to']);

    const badShoot = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: {
        shoot: { from: '16:00', to: '14:00', staffId: "' OR '1'='1", roomId: 'r-unknown' },
      },
    });
    assertFieldError(badShoot, ['shoot.to', 'shoot.staffId', 'shoot.roomId']);

    const badMakeupStaff = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: { makeup: { from: '13:00', to: '14:00', staffId: 'u-linh' } },
    });
    assertFieldError(badMakeupStaff, ['makeup.staffId']);

    // DB row stays completely unchanged.
    const afterRow = (
      await server.pool.query(
        'SELECT date, makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id FROM bookings WHERE id = $1',
        [id],
      )
    ).rows[0];
    assert.deepEqual(afterRow, beforeRow);
  } finally {
    await server.pool.query('DELETE FROM bookings WHERE id = $1', [id]);
  }
});
