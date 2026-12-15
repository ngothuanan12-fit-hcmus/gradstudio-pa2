// CONC-08-02 (Wave 1 follow-up): deterministic lock test proving PATCH /api/jobs/:id waits on FOR UPDATE OF j, b
// when a concurrent transaction locks the booking and sets file_link, so edit job transitions cannot bypass Lock 4.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

let server;
let staff3;

before(async () => {
  server = await startServer();
  staff3 = await login(server, 'staff3');
});

after(async () => {
  await server.close();
});

test('CONC-08-02 PATCH /api/jobs/:id waits for FOR UPDATE lock on booking before checking file_link lock', async () => {
  const bookingId = 'GS-9820';
  const jobId = 'job-gs-9820-edit';
  let lockClient;
  let txOpen = false;

  try {
    await server.pool.query(
      `INSERT INTO bookings (
         id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
         shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status, deposit_paid_at,
         remainder_status, remainder_paid_at, file_link
       )
       VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
               '2026-11-30', '14:00', '16:00', 'u-tuan', 'r-b', 'u-staff3', 'Đã đặt lịch', 'paid',
               '2026-10-15T10:00:00+07:00', 'paid', '2026-10-18T10:00:00+07:00', NULL)`,
      [bookingId],
    );
    await server.pool.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ($1, $2, 'u-staff3', 'edit', '2026-11-30', '16:00', '18:00', NULL, 'Chưa bắt đầu')`,
      [jobId, bookingId],
    );

    lockClient = await server.pool.connect();
    const { rows: pidRows } = await lockClient.query('SELECT pg_backend_pid() AS pid');
    const holderPid = pidRows[0].pid;

    await lockClient.query('BEGIN');
    txOpen = true;
    await lockClient.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', [bookingId]);
    await lockClient.query('UPDATE bookings SET file_link = $1 WHERE id = $2', [
      'https://drive.gradstudio.test/gs-9820-final',
      bookingId,
    ]);

    let patchSettled = false;
    const patchPromise = api(server, 'PATCH', `/api/jobs/${jobId}`, {
      token: staff3,
      body: { status: 'Đang làm' },
    });
    patchPromise.finally(() => {
      patchSettled = true;
    });

    const deadline = Date.now() + 5000;
    while (!patchSettled && Date.now() < deadline) {
      const { rows } = await server.pool.query(
        `SELECT pid FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> $1`,
        [holderPid],
      );
      if (rows.length > 0) break;
    }

    await lockClient.query('COMMIT');
    txOpen = false;

    const patchRes = await patchPromise;
    assertError(patchRes, 409, 'CONFLICT');
    const dbAfter = (await server.pool.query('SELECT status FROM jobs WHERE id = $1', [jobId])).rows[0];
    assert.equal(dbAfter.status, 'Chưa bắt đầu');
  } finally {
    if (lockClient) {
      if (txOpen) await lockClient.query('ROLLBACK').catch(() => {});
      lockClient.release();
    }
    await server.pool.query('DELETE FROM jobs WHERE id = $1', [jobId]);
    await server.pool.query('DELETE FROM bookings WHERE id = $1', [bookingId]);
  }
});
