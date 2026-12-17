// R6-08-01 & CONC-08-03 (08-jobs.md, Issue #47 items 4 & 6): locks makeup and shoot jobs (409 stating HH:MM expiry,
// and canUpdate: false in GET /api/jobs) while the booking has an active unexpired pending 70% remainder payment,
// unlocks once expired (marking the overdue payment failed), and serializes against concurrent remainder creation.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { isoVn } from '../src/moment.js';
import { api, assertError, login, startServer } from './helpers.js';

let server;
let mai;
let tuan;

before(async () => {
  server = await startServer();
  mai = await login(server, 'mai');
  tuan = await login(server, 'tuan');
});

after(async () => {
  await server.close();
});

async function insertHeldBookingWithCompletedJobs(pool, bookingId) {
  await pool.query(
    `INSERT INTO bookings (
       id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
       shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status, deposit_paid_at,
       remainder_status, remainder_paid_at, file_link
     )
     VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
             '2026-11-30', '14:00', '16:00', 'u-tuan', 'r-b', 'u-staff3', 'Đã đặt lịch', 'paid',
             '2026-10-15T10:00:00+07:00', 'unpaid', NULL, NULL)`,
    [bookingId],
  );
  const slug = bookingId.toLowerCase();
  await pool.query(
    `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
     VALUES ($1, $4, 'u-mai', 'makeup', '2026-11-30', '13:00', '14:00', NULL, 'Hoàn thành'),
            ($2, $4, 'u-tuan', 'shoot', '2026-11-30', '14:00', '16:00', 'Phòng B', 'Hoàn thành'),
            ($3, $4, 'u-staff3', 'edit', '2026-11-30', '16:00', '18:00', NULL, 'Chưa bắt đầu')`,
    [`job-${slug}-makeup`, `job-${slug}-shoot`, `job-${slug}-edit`, bookingId],
  );
}

async function cleanupFixture(pool, bookingId) {
  await pool.query('DELETE FROM payments WHERE booking_id = $1', [bookingId]);
  await pool.query('DELETE FROM jobs WHERE booking_id = $1', [bookingId]);
  await pool.query('DELETE FROM bookings WHERE id = $1', [bookingId]);
}

test('R6-08-01 active pending 70% remainder payment locks shoot and makeup (409 stating HH:MM + canUpdate false) and unlocks once expired', async () => {
  const bookingId = 'GS-9850';
  const shootJobId = 'job-gs-9850-shoot';
  const makeupJobId = 'job-gs-9850-makeup';
  const payId = 'pay-08-pending-rem-1';

  try {
    await insertHeldBookingWithCompletedJobs(server.pool, bookingId);
    const createdAt = new Date(Math.floor(Date.now() / 1000) * 1000);
    const expiresAt = new Date(createdAt.getTime() + 10 * 60_000);
    const expectedHhMm = isoVn(expiresAt).slice(11, 16);

    await server.pool.query(
      `INSERT INTO payments (id, booking_id, customer_id, kind, amount, status, created_at, expires_at)
       VALUES ($1, $2, 'u-linh', 'remainder', 1260000, 'pending', $3, $4)`,
      [payId, bookingId, createdAt, expiresAt],
    );

    // 1. GET /api/jobs reflects canUpdate: false and lockReason stating HH:MM for both shoot and makeup.
    for (const [token, jobId] of [
      [tuan, shootJobId],
      [mai, makeupJobId],
    ]) {
      const listRes = await api(server, 'GET', `/api/jobs?bookingId=${bookingId}`, { token });
      assert.equal(listRes.status, 200, listRes.text);
      const item = listRes.body.find((j) => j.id === jobId);
      assert.ok(item, `expected ${jobId} in GET /api/jobs`);
      assert.equal(item.canUpdate, false);
      assert.equal(typeof item.lockReason, 'string');
      assert.ok(
        item.lockReason.includes(expectedHhMm),
        `expected lockReason to state HH:MM ${expectedHhMm}, got: ${item.lockReason}`,
      );
    }

    // 2. PATCH /api/jobs/:id refuses both shoot and makeup with 409 stating HH:MM; DB stays unchanged.
    for (const [token, jobId] of [
      [tuan, shootJobId],
      [mai, makeupJobId],
    ]) {
      const res = await api(server, 'PATCH', `/api/jobs/${jobId}`, { token, body: { status: 'Đang làm' } });
      assertError(res, 409, 'CONFLICT');
      assert.ok(
        res.body.error.message.includes(expectedHhMm),
        `expected 409 message to state HH:MM ${expectedHhMm}, got: ${res.body.error.message}`,
      );
      assert.equal(
        (await server.pool.query('SELECT status FROM jobs WHERE id = $1', [jobId])).rows[0].status,
        'Hoàn thành',
      );
    }
    assert.equal(
      (await server.pool.query('SELECT status FROM payments WHERE id = $1', [payId])).rows[0].status,
      'pending',
    );

    // 3. Once expired (expires_at <= now()), GET shows canUpdate: true and PATCH succeeds (marking overdue payment failed).
    await server.pool.query('UPDATE payments SET expires_at = $2 WHERE id = $1', [
      payId,
      new Date(Date.now() - 60_000),
    ]);

    const listAfter = await api(server, 'GET', `/api/jobs?bookingId=${bookingId}`, { token: tuan });
    assert.equal(listAfter.status, 200, listAfter.text);
    assert.equal(listAfter.body[0].canUpdate, true);
    assert.equal(listAfter.body[0].lockReason, null);

    const okShoot = await api(server, 'PATCH', `/api/jobs/${shootJobId}`, {
      token: tuan,
      body: { status: 'Đang làm' },
    });
    assert.equal(okShoot.status, 200, okShoot.text);
    assert.equal(okShoot.body.status, 'Đang làm');
    assert.equal(
      (await server.pool.query('SELECT status FROM payments WHERE id = $1', [payId])).rows[0].status,
      'failed',
    );

    const okMakeup = await api(server, 'PATCH', `/api/jobs/${makeupJobId}`, {
      token: mai,
      body: { status: 'Đang làm' },
    });
    assert.equal(okMakeup.status, 200, okMakeup.text);
    assert.equal(okMakeup.body.status, 'Đang làm');
  } finally {
    await cleanupFixture(server.pool, bookingId);
  }
});

test('CONC-08-03 PATCH /api/jobs/:id waits for FOR UPDATE lock on booking before checking active pending 70% remainder payment', async () => {
  const bookingId = 'GS-9851';
  const shootJobId = 'job-gs-9851-shoot';
  const payId = 'pay-08-conc-rem-1';
  let lockClient;
  let txOpen = false;

  try {
    await insertHeldBookingWithCompletedJobs(server.pool, bookingId);

    lockClient = await server.pool.connect();
    const { rows: pidRows } = await lockClient.query('SELECT pg_backend_pid() AS pid');
    const holderPid = pidRows[0].pid;

    await lockClient.query('BEGIN');
    txOpen = true;
    await lockClient.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', [bookingId]);

    const createdAt = new Date(Math.floor(Date.now() / 1000) * 1000);
    const expiresAt = new Date(createdAt.getTime() + 10 * 60_000);
    const expectedHhMm = isoVn(expiresAt).slice(11, 16);
    await lockClient.query(
      `INSERT INTO payments (id, booking_id, customer_id, kind, amount, status, created_at, expires_at)
       VALUES ($1, $2, 'u-linh', 'remainder', 1260000, 'pending', $3, $4)`,
      [payId, bookingId, createdAt, expiresAt],
    );

    let patchSettled = false;
    const patchPromise = api(server, 'PATCH', `/api/jobs/${shootJobId}`, {
      token: tuan,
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
    assert.ok(
      patchRes.body.error.message.includes(expectedHhMm),
      `expected 409 message to state HH:MM ${expectedHhMm}, got: ${patchRes.body.error.message}`,
    );
    assert.equal(
      (await server.pool.query('SELECT status FROM jobs WHERE id = $1', [shootJobId])).rows[0].status,
      'Hoàn thành',
    );
  } finally {
    if (lockClient) {
      if (txOpen) await lockClient.query('ROLLBACK').catch(() => {});
      lockClient.release();
    }
    await cleanupFixture(server.pool, bookingId);
  }
});
