// S1 (Wave 5 — Cancel & File-link): input validation, boundaries, and SQLi on POST /cancel and PUT /file-link.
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

function assertFieldError(res, key) {
  assertError(res, 400, 'VALIDATION_ERROR');
  assert.equal(typeof res.body.error.fields?.[key], 'string', `missing field error for ${key}: ${res.text}`);
  assert.ok(res.body.error.fields[key].length > 0, `empty field error for ${key}: ${res.text}`);
}

test('S1-05 POST /cancel and PUT /file-link enforce boundaries, malformed bodies, and SQLi without DB mutation', async () => {
  const idEmptyReason = 'GS-9520';
  const idMaxReason = 'GS-9521';
  const idLink = 'GS-9522';
  const ids = [idEmptyReason, idMaxReason, idLink];
  try {
    for (const id of [idEmptyReason, idMaxReason]) {
      await server.pool.query(
        `INSERT INTO bookings (
           id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
           shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status, remainder_status
         )
         VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
                 '2026-11-29', '14:00', '16:00', 'u-tuan', 'r-b', 'u-staff3', 'Chờ cọc 30%', 'unpaid', 'unpaid')`,
        [id],
      );
    }
    await server.pool.query(
      `INSERT INTO bookings (
         id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
         shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status, deposit_paid_at,
         remainder_status, remainder_paid_at
       )
       VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
               '2026-11-29', '14:00', '16:00', 'u-tuan', 'r-b', 'u-staff3', 'Đã đặt lịch', 'paid',
               '2026-10-15T10:00:00+07:00', 'paid', '2026-10-18T10:00:00+07:00')`,
      [idLink],
    );
    await server.pool.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ('job-gs-9522-edit', $1, 'u-staff3', 'edit', '2026-11-29', '16:00', '18:00', NULL, 'Hoàn thành')`,
      [idLink],
    );

    // 1. POST /cancel: invalid reason (501 chars, non-string) -> 400 fields.reason; broken JSON & null -> 400 fields: {}; SQLi :id -> 404.
    for (const reason of ['r'.repeat(501), 123, []]) {
      const res = await api(server, 'POST', `/api/bookings/${idEmptyReason}/cancel`, { token: thao, body: { reason } });
      assertFieldError(res, 'reason');
    }
    for (const badId of ["GS-1023' OR '1'='1", "'; DROP TABLE bookings; --"]) {
      assertError(
        await api(server, 'POST', `/api/bookings/${encodeURIComponent(badId)}/cancel`, { token: thao, body: {} }),
        404,
        'NOT_FOUND',
      );
    }
    const cancelBroken = await api(server, 'POST', `/api/bookings/${idEmptyReason}/cancel`, {
      token: thao,
      raw: '{',
      headers: { 'content-type': 'application/json' },
    });
    assertError(cancelBroken, 400, 'VALIDATION_ERROR');
    assert.deepEqual(cancelBroken.body.error.fields, {});
    const cancelNull = await api(server, 'POST', `/api/bookings/${idEmptyReason}/cancel`, { token: thao, body: null });
    assertError(cancelNull, 400, 'VALIDATION_ERROR');
    assert.deepEqual(cancelNull.body.error.fields, {});

    // Valid reason bounds: 0 chars ("") and 500 chars -> 200.
    const okEmpty = await api(server, 'POST', `/api/bookings/${idEmptyReason}/cancel`, {
      token: thao,
      body: { reason: '' },
    });
    assert.equal(okEmpty.status, 200, okEmpty.text);
    const ok500 = await api(server, 'POST', `/api/bookings/${idMaxReason}/cancel`, {
      token: thao,
      body: { reason: 'r'.repeat(500) },
    });
    assert.equal(ok500.status, 200, ok500.text);

    // 2. PUT /file-link: invalid URLs, schemes, >500 chars, wrong types -> 400 fields.fileLink; SQLi :id -> 404; broken JSON / null -> 400.
    const prefix = 'https://drive.gradstudio.test/';
    const url501 = prefix + 'a'.repeat(501 - prefix.length);
    for (const body of [
      {},
      { fileLink: '' },
      { fileLink: 'khong-phai-link' },
      { fileLink: 'ftp://drive.gradstudio.test/file' },
      { fileLink: 'javascript:alert(1)' },
      { fileLink: url501 },
      { fileLink: 123 },
      { fileLink: null },
    ]) {
      const res = await api(server, 'PUT', `/api/bookings/${idLink}/file-link`, { token: thao, body });
      assertFieldError(res, 'fileLink');
    }
    for (const badId of ["GS-1023' OR '1'='1", "'; DROP TABLE bookings; --"]) {
      assertError(
        await api(server, 'PUT', `/api/bookings/${encodeURIComponent(badId)}/file-link`, {
          token: thao,
          body: { fileLink: 'https://drive.gradstudio.test/ok' },
        }),
        404,
        'NOT_FOUND',
      );
    }
    const linkBroken = await api(server, 'PUT', `/api/bookings/${idLink}/file-link`, {
      token: thao,
      raw: '{',
      headers: { 'content-type': 'application/json' },
    });
    assertError(linkBroken, 400, 'VALIDATION_ERROR');
    assert.deepEqual(linkBroken.body.error.fields, {});
    const linkNull = await api(server, 'PUT', `/api/bookings/${idLink}/file-link`, { token: thao, body: null });
    assertError(linkNull, 400, 'VALIDATION_ERROR');
    assert.deepEqual(linkNull.body.error.fields, {});

    // Invalid file-link requests left DB file_link untouched.
    assert.equal(
      (await server.pool.query('SELECT file_link FROM bookings WHERE id = $1', [idLink])).rows[0].file_link,
      null,
    );
  } finally {
    await server.pool.query(`DELETE FROM jobs WHERE booking_id = ANY($1::text[])`, [ids]);
    await server.pool.query(`DELETE FROM bookings WHERE id = ANY($1::text[])`, [ids]);
  }
});
