// S4 (Wave 5 — Cancel & File-link): auth and admin-only role enforcement on POST /cancel and PUT /file-link.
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

test('S4-05 POST /api/bookings/:id/cancel requires admin role (401 unauthenticated, 403 non-admin, 200 admin)', async () => {
  const id = 'GS-9530';
  try {
    await server.pool.query(
      `INSERT INTO bookings (
         id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
         shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status, remainder_status
       )
       VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
               '2026-11-30', '14:00', '16:00', 'u-tuan', 'r-b', 'u-staff3', 'Chờ cọc 30%', 'unpaid', 'unpaid')`,
      [id],
    );

    assertError(await api(server, 'POST', `/api/bookings/${id}/cancel`, { body: {} }), 401, 'UNAUTHENTICATED');
    assertError(
      await api(server, 'POST', `/api/bookings/${id}/cancel`, { token: 'bad-jwt', body: {} }),
      401,
      'UNAUTHENTICATED',
    );
    for (const role of ['linh', 'customer2', 'mai', 'superadmin']) {
      assertError(
        await api(server, 'POST', `/api/bookings/${id}/cancel`, { token: tokens[role], body: {} }),
        403,
        'FORBIDDEN',
      );
    }
    assert.equal(
      (await server.pool.query('SELECT status FROM bookings WHERE id = $1', [id])).rows[0].status,
      'Chờ cọc 30%',
    );

    const ok = await api(server, 'POST', `/api/bookings/${id}/cancel`, { token: tokens.thao, body: {} });
    assert.equal(ok.status, 200, ok.text);
    assert.equal((await server.pool.query('SELECT status FROM bookings WHERE id = $1', [id])).rows[0].status, 'Đã hủy');
  } finally {
    await server.pool.query('DELETE FROM bookings WHERE id = $1', [id]);
  }
});

test('S4-06 PUT /api/bookings/:id/file-link requires admin role (401 unauthenticated, 403 non-admin, 200 admin)', async () => {
  const id = 'GS-9531';
  const url = 'https://drive.gradstudio.test/gs-9531-final';
  try {
    await server.pool.query(
      `INSERT INTO bookings (
         id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
         shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status, deposit_paid_at,
         remainder_status, remainder_paid_at
       )
       VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
               '2026-11-30', '14:00', '16:00', 'u-tuan', 'r-b', 'u-staff3', 'Đã đặt lịch', 'paid',
               '2026-10-15T10:00:00+07:00', 'paid', '2026-10-18T10:00:00+07:00')`,
      [id],
    );
    await server.pool.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ('job-gs-9531-edit', $1, 'u-staff3', 'edit', '2026-11-30', '16:00', '18:00', NULL, 'Hoàn thành')`,
      [id],
    );

    assertError(
      await api(server, 'PUT', `/api/bookings/${id}/file-link`, { body: { fileLink: url } }),
      401,
      'UNAUTHENTICATED',
    );
    assertError(
      await api(server, 'PUT', `/api/bookings/${id}/file-link`, { token: 'bad-jwt', body: { fileLink: url } }),
      401,
      'UNAUTHENTICATED',
    );
    for (const role of ['linh', 'customer2', 'mai', 'superadmin']) {
      assertError(
        await api(server, 'PUT', `/api/bookings/${id}/file-link`, { token: tokens[role], body: { fileLink: url } }),
        403,
        'FORBIDDEN',
      );
    }
    assert.equal(
      (await server.pool.query('SELECT file_link FROM bookings WHERE id = $1', [id])).rows[0].file_link,
      null,
    );

    const ok = await api(server, 'PUT', `/api/bookings/${id}/file-link`, {
      token: tokens.thao,
      body: { fileLink: url },
    });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(
      (await server.pool.query('SELECT file_link FROM bookings WHERE id = $1', [id])).rows[0].file_link,
      url,
    );
  } finally {
    await server.pool.query('DELETE FROM jobs WHERE booking_id = $1', [id]);
    await server.pool.query('DELETE FROM bookings WHERE id = $1', [id]);
  }
});
