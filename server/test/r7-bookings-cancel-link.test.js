// R7 (Wave 5 — Cancel & File-link): POST /api/bookings/:id/cancel, PUT /api/bookings/:id/file-link,
// R7-06 (cancel), R7-07, R7-08, CONC-05-04 (smoke), and CONC-05-04b (deterministic FOR UPDATE lock).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { isoVn } from '../src/moment.js';
import { api, assertError, login, startServer } from './helpers.js';

let server;
let thao;
let linh;

before(async () => {
  server = await startServer();
  thao = await login(server, 'thao');
  linh = await login(server, 'linh');
});

after(async () => {
  await server.close();
});

async function insertBooking(
  pool,
  {
    id,
    conversationId = null,
    customerId = 'u-linh',
    date = '2026-11-20',
    makeup = null,
    shoot = { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    editStaffId = 'u-staff3',
    status = 'Chờ cọc 30%',
    depositStatus = 'unpaid',
    depositPaidAt = null,
    remainderStatus = 'unpaid',
    remainderPaidAt = null,
  },
) {
  await pool.query(
    `INSERT INTO bookings (
       id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
       makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id,
       status, deposit_status, deposit_paid_at, remainder_status, remainder_paid_at
     )
     VALUES ($1, $2, $3, 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb, $4,
             $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
    [
      id,
      conversationId,
      customerId,
      date,
      makeup?.from ?? null,
      makeup?.to ?? null,
      makeup?.staffId ?? null,
      shoot.from,
      shoot.to,
      shoot.staffId,
      shoot.roomId,
      editStaffId,
      status,
      depositStatus,
      depositPaidAt,
      remainderStatus,
      remainderPaidAt,
    ],
  );
}

async function cleanupBookings(pool, ids, convIds = []) {
  if (ids.length) {
    await pool.query(`DELETE FROM payments WHERE booking_id = ANY($1::text[])`, [ids]);
    await pool.query(`DELETE FROM reminders WHERE booking_id = ANY($1::text[])`, [ids]);
    await pool.query(`DELETE FROM jobs WHERE booking_id = ANY($1::text[])`, [ids]);
    await pool.query(`DELETE FROM bookings WHERE id = ANY($1::text[])`, [ids]);
  }
  if (convIds.length) {
    await pool.query(`DELETE FROM conversations WHERE id = ANY($1::text[])`, [convIds]);
  }
}

test('R7-07 POST /api/bookings/:id/cancel releases blocks, deletes reminders, keeps jobs/payments/conversation Đã chốt lịch, and guards invalid states', async () => {
  const heldId = 'GS-9501';
  const waitingId = 'GS-9502';
  const convId = 'c-w5-9501';
  const payId = 'pay-w5-9501';
  try {
    await server.pool.query(
      `INSERT INTO conversations (id, customer_id, status, booking_id) VALUES ($1, 'u-linh', 'Đã chốt lịch', $2)`,
      [convId, heldId],
    );
    await insertBooking(server.pool, {
      id: heldId,
      conversationId: convId,
      date: '2026-11-20',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
      status: 'Đã đặt lịch',
      depositStatus: 'paid',
      depositPaidAt: '2026-10-15T10:00:00+07:00',
    });
    await server.pool.query(
      `INSERT INTO payments (id, booking_id, customer_id, kind, amount, status, created_at, expires_at, completed_at)
       VALUES ($1, $2, 'u-linh', 'deposit', 540000, 'succeeded', '2026-10-15T09:50:00+07:00', '2026-10-15T10:05:00+07:00', '2026-10-15T10:00:00+07:00')`,
      [payId, heldId],
    );
    await server.pool.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ('job-gs-9501-makeup', $1, 'u-mai', 'makeup', '2026-11-20', '13:00', '14:00', NULL, 'Chưa bắt đầu'),
              ('job-gs-9501-shoot', $1, 'u-tuan', 'shoot', '2026-11-20', '14:00', '16:00', 'Phòng B', 'Chưa bắt đầu'),
              ('job-gs-9501-edit', $1, 'u-staff3', 'edit', '2026-11-20', '16:00', '18:00', NULL, 'Chưa bắt đầu')`,
      [heldId],
    );
    await server.pool.query(
      `INSERT INTO reminders (id, booking_id, customer_id, due_at, hours_before, channels, email_status, message)
       VALUES ('rem-gs-9501', $1, 'u-linh', '2026-11-19T13:00:00+07:00', 24, ARRAY['inApp','email'], 'pending', 'Nhắc lịch GS-9501')`,
      [heldId],
    );
    await insertBooking(server.pool, {
      id: waitingId,
      date: '2026-11-21',
      status: 'Chờ cọc 30%',
      depositStatus: 'unpaid',
    });

    const beforeJobs = (
      await server.pool.query(
        'SELECT id, staff_id, role, date, time_from, time_to, room_name, status FROM jobs WHERE booking_id = $1 ORDER BY id',
        [heldId],
      )
    ).rows;
    const beforePay = (await server.pool.query('SELECT id, amount, status FROM payments WHERE id = $1', [payId]))
      .rows[0];
    const schedBefore = await api(server, 'GET', '/api/schedule?date=2026-11-20', { token: thao });
    assert.equal(
      schedBefore.body.blocks.some((b) => b.bookingId === heldId),
      true,
    );

    // 1. Cancel Đã đặt lịch booking with reason -> 200 Đã hủy.
    const cancelled = await api(server, 'POST', `/api/bookings/${heldId}/cancel`, {
      token: thao,
      body: { reason: 'Khách yêu cầu hủy.' },
    });
    assert.equal(cancelled.status, 200, cancelled.text);
    assert.equal(cancelled.body.status, 'Đã hủy');
    assert.equal(cancelled.body.payment.depositStatus, 'paid');

    // DB checks: status = Đã hủy, paid deposit & payments preserved, conversation stays Đã chốt lịch, reminders deleted, jobs kept.
    const dbHeld = (
      await server.pool.query('SELECT status, deposit_status, deposit_paid_at FROM bookings WHERE id = $1', [heldId])
    ).rows[0];
    assert.equal(dbHeld.status, 'Đã hủy');
    assert.equal(dbHeld.deposit_status, 'paid');
    assert.ok(dbHeld.deposit_paid_at !== null);

    const afterPay = (await server.pool.query('SELECT id, amount, status FROM payments WHERE id = $1', [payId]))
      .rows[0];
    assert.deepEqual(afterPay, beforePay);

    const conv = (await server.pool.query('SELECT status, booking_id FROM conversations WHERE id = $1', [convId]))
      .rows[0];
    assert.deepEqual(conv, { status: 'Đã chốt lịch', booking_id: heldId });

    const rems = (await server.pool.query('SELECT id FROM reminders WHERE booking_id = $1', [heldId])).rows;
    assert.equal(rems.length, 0);

    const afterJobs = (
      await server.pool.query(
        'SELECT id, staff_id, role, date, time_from, time_to, room_name, status FROM jobs WHERE booking_id = $1 ORDER BY id',
        [heldId],
      )
    ).rows;
    assert.deepEqual(afterJobs, beforeJobs);

    const schedAfter = await api(server, 'GET', '/api/schedule?date=2026-11-20', { token: thao });
    assert.equal(
      schedAfter.body.blocks.some((b) => b.bookingId === heldId),
      false,
    );

    // 2. Cancel Chờ cọc 30% booking with empty body {} -> 200 Đã hủy.
    const cancelWaiting = await api(server, 'POST', `/api/bookings/${waitingId}/cancel`, {
      token: thao,
      body: {},
    });
    assert.equal(cancelWaiting.status, 200, cancelWaiting.text);
    assert.equal(cancelWaiting.body.status, 'Đã hủy');

    // 3. Re-cancelling Đã hủy, cancelling Hoàn thành (GS-1021) -> 409 CONFLICT; unknown -> 404 NOT_FOUND.
    const again = await api(server, 'POST', `/api/bookings/${heldId}/cancel`, { token: thao, body: {} });
    assertError(again, 409, 'CONFLICT');

    const done = await api(server, 'POST', '/api/bookings/GS-1021/cancel', {
      token: thao,
      body: { reason: 'Khách yêu cầu hủy.' },
    });
    assertError(done, 409, 'CONFLICT');
    const db1021 = (await server.pool.query('SELECT status FROM bookings WHERE id = $1', ['GS-1021'])).rows[0];
    assert.equal(db1021.status, 'Hoàn thành');

    const missing = await api(server, 'POST', '/api/bookings/GS-9999/cancel', { token: thao, body: {} });
    assertError(missing, 404, 'NOT_FOUND');
  } finally {
    await cleanupBookings(server.pool, [heldId, waitingId], [convId]);
  }
});

test('R7-06 POST /api/bookings/:id/cancel blocks while an active pending deposit payment exists (stating HH:MM) and allows once expired', async () => {
  const id = 'GS-9503';
  const payId = 'pay-w5-r7-06';
  try {
    await insertBooking(server.pool, { id, date: '2026-11-22', status: 'Chờ cọc 30%', depositStatus: 'unpaid' });
    const createdAt = new Date(Math.floor(Date.now() / 1000) * 1000);
    const expiresAt = new Date(createdAt.getTime() + 10 * 60_000);
    const expectedHhMm = isoVn(expiresAt).slice(11, 16);

    await server.pool.query(
      `INSERT INTO payments (id, booking_id, customer_id, kind, amount, status, created_at, expires_at)
       VALUES ($1, $2, 'u-linh', 'deposit', 540000, 'pending', $3, $4)`,
      [payId, id, createdAt, expiresAt],
    );

    // 1. Active pending deposit payment -> 409 CONFLICT stating HH:MM expiry, DB unchanged.
    const blocked = await api(server, 'POST', `/api/bookings/${id}/cancel`, { token: thao, body: {} });
    assertError(blocked, 409, 'CONFLICT');
    assert.ok(
      blocked.body.error.message.includes(expectedHhMm),
      `expected 409 message to state HH:MM expiry ${expectedHhMm}, got: ${blocked.body.error.message}`,
    );
    const dbBlocked = (await server.pool.query('SELECT status FROM bookings WHERE id = $1', [id])).rows[0];
    assert.equal(dbBlocked.status, 'Chờ cọc 30%');
    const payPending = (await server.pool.query('SELECT status FROM payments WHERE id = $1', [payId])).rows[0];
    assert.equal(payPending.status, 'pending');

    // 2. Expired pending payment -> transitions to 'failed' (06-payments.md rule 6 & #47) and cancel succeeds (200).
    await server.pool.query('UPDATE payments SET expires_at = $2 WHERE id = $1', [
      payId,
      new Date(Date.now() - 60_000),
    ]);
    const ok = await api(server, 'POST', `/api/bookings/${id}/cancel`, { token: thao, body: {} });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.body.status, 'Đã hủy');
    const dbOk = (await server.pool.query('SELECT status FROM bookings WHERE id = $1', [id])).rows[0];
    assert.equal(dbOk.status, 'Đã hủy');
    const payFailed = (await server.pool.query('SELECT status FROM payments WHERE id = $1', [payId])).rows[0];
    assert.equal(payFailed.status, 'failed');
  } finally {
    await cleanupBookings(server.pool, [id]);
  }
});

test('R7-08 PUT /api/bookings/:id/file-link enforces all three preconditions (Đã đặt lịch, 30%+70% paid, edit Hoàn thành) and saves verbatim URL', async () => {
  const waitingId = 'GS-9504';
  const editActiveId = 'GS-9505';
  const readyId = 'GS-9506';
  const cancelledId = 'GS-9507';
  try {
    await insertBooking(server.pool, { id: waitingId, status: 'Chờ cọc 30%', depositStatus: 'unpaid' });
    await insertBooking(server.pool, {
      id: editActiveId,
      status: 'Đã đặt lịch',
      depositStatus: 'paid',
      depositPaidAt: '2026-10-15T10:00:00+07:00',
      remainderStatus: 'paid',
      remainderPaidAt: '2026-10-18T10:00:00+07:00',
    });
    await server.pool.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ('job-gs-9505-edit', $1, 'u-staff3', 'edit', '2026-11-20', '16:00', '18:00', NULL, 'Đang làm')`,
      [editActiveId],
    );

    await insertBooking(server.pool, {
      id: readyId,
      status: 'Đã đặt lịch',
      depositStatus: 'paid',
      depositPaidAt: '2026-10-15T10:00:00+07:00',
      remainderStatus: 'paid',
      remainderPaidAt: '2026-10-18T10:00:00+07:00',
    });
    await server.pool.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ('job-gs-9506-edit', $1, 'u-staff3', 'edit', '2026-11-20', '16:00', '18:00', NULL, 'Hoàn thành')`,
      [readyId],
    );

    await insertBooking(server.pool, { id: cancelledId, status: 'Đã hủy', depositStatus: 'paid' });

    const validUrl = 'https://drive.gradstudio.test/gs-9506-final';

    // 1. Chờ cọc 30% -> 409 CONFLICT.
    const notHeld = await api(server, 'PUT', `/api/bookings/${waitingId}/file-link`, {
      token: thao,
      body: { fileLink: validUrl },
    });
    assertError(notHeld, 409, 'CONFLICT');

    // 2. Seeded GS-1022 (Đã đặt lịch, remainder unpaid) -> 409 CONFLICT, file_link unchanged.
    const unpaid70 = await api(server, 'PUT', '/api/bookings/GS-1022/file-link', {
      token: thao,
      body: { fileLink: validUrl },
    });
    assertError(unpaid70, 409, 'CONFLICT');
    assert.equal(
      (await server.pool.query('SELECT file_link FROM bookings WHERE id = $1', ['GS-1022'])).rows[0].file_link,
      null,
    );

    // 3. Edit job not Hoàn thành: seeded GS-1019 (Chưa bắt đầu) and GS-9505 (Đang làm) -> 409 CONFLICT.
    const editPending = await api(server, 'PUT', '/api/bookings/GS-1019/file-link', {
      token: thao,
      body: { fileLink: validUrl },
    });
    assertError(editPending, 409, 'CONFLICT');
    assert.equal(
      (await server.pool.query('SELECT file_link FROM bookings WHERE id = $1', ['GS-1019'])).rows[0].file_link,
      null,
    );

    const editActive = await api(server, 'PUT', `/api/bookings/${editActiveId}/file-link`, {
      token: thao,
      body: { fileLink: validUrl },
    });
    assertError(editActive, 409, 'CONFLICT');
    assert.equal(
      (await server.pool.query('SELECT file_link FROM bookings WHERE id = $1', [editActiveId])).rows[0].file_link,
      null,
    );

    // 4. All 3 conditions hold -> 200, verbatim URL saved, status stays Đã đặt lịch; supports http:// and 500-char limit.
    const ok1 = await api(server, 'PUT', `/api/bookings/${readyId}/file-link`, {
      token: thao,
      body: { fileLink: validUrl },
    });
    assert.equal(ok1.status, 200, ok1.text);
    assert.equal(ok1.body.fileLink, validUrl);
    assert.equal(ok1.body.status, 'Đã đặt lịch');
    assert.equal(
      (await server.pool.query('SELECT file_link FROM bookings WHERE id = $1', [readyId])).rows[0].file_link,
      validUrl,
    );

    const prefix = 'http://files.gradstudio.test/';
    const url500 = prefix + 'a'.repeat(500 - prefix.length);
    assert.equal(url500.length, 500);
    const ok2 = await api(server, 'PUT', `/api/bookings/${readyId}/file-link`, {
      token: thao,
      body: { fileLink: url500 },
    });
    assert.equal(ok2.status, 200, ok2.text);
    assert.equal(ok2.body.fileLink, url500);
    assert.equal(
      (await server.pool.query('SELECT file_link FROM bookings WHERE id = $1', [readyId])).rows[0].file_link,
      url500,
    );

    // 5. Completed (GS-1021), cancelled -> 409 CONFLICT; unknown -> 404 NOT_FOUND.
    assertError(
      await api(server, 'PUT', '/api/bookings/GS-1021/file-link', { token: thao, body: { fileLink: validUrl } }),
      409,
      'CONFLICT',
    );
    assertError(
      await api(server, 'PUT', `/api/bookings/${cancelledId}/file-link`, { token: thao, body: { fileLink: validUrl } }),
      409,
      'CONFLICT',
    );
    assertError(
      await api(server, 'PUT', '/api/bookings/GS-9999/file-link', { token: thao, body: { fileLink: validUrl } }),
      404,
      'NOT_FOUND',
    );
  } finally {
    await cleanupBookings(server.pool, [waitingId, editActiveId, readyId, cancelledId]);
  }
});

// Smoke test only (verifies no 500 under concurrent cancel + deposit; locking is proven deterministically in CONC-05-04b).
test('CONC-05-04 (smoke) simultaneous POST /cancel and POST /api/payments deposit never return 500 (5 rounds)', async () => {
  const ids = ['GS-9510', 'GS-9511', 'GS-9512', 'GS-9513', 'GS-9514'];
  try {
    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      await insertBooking(server.pool, {
        id,
        date: `2026-11-2${i + 3}`,
        status: 'Chờ cọc 30%',
        depositStatus: 'unpaid',
      });

      const [cancelRes, payRes] = await Promise.all([
        api(server, 'POST', `/api/bookings/${id}/cancel`, { token: thao, body: {} }),
        api(server, 'POST', '/api/payments', { token: linh, body: { bookingId: id, kind: 'deposit' } }),
      ]);

      assert.notEqual(cancelRes.status, 500, `round ${i + 1} cancel: ${cancelRes.text}`);
      assert.notEqual(payRes.status, 500, `round ${i + 1} payment: ${payRes.text}`);

      const dbStatus = (await server.pool.query('SELECT status FROM bookings WHERE id = $1', [id])).rows[0].status;
      if (cancelRes.status === 200) {
        assertError(payRes, 409, 'CONFLICT');
        assert.equal(dbStatus, 'Đã hủy');
      } else {
        assertError(cancelRes, 409, 'CONFLICT');
        assert.equal(payRes.status, 201, payRes.text);
        assert.equal(dbStatus, 'Chờ cọc 30%');
      }
    }
  } finally {
    await cleanupBookings(server.pool, ids);
  }
});

// Deterministic lock test: holds FOR UPDATE on booking, inserts an active pending payment in the same uncommitted tx,
// fires POST /cancel, polls pg_stat_activity (no sleep) until blocked on Lock (or settles early if unlocked), commits,
// and asserts cancel returns 409 CONFLICT and booking stays Chờ cọc 30%.
test('CONC-05-04b POST /api/bookings/:id/cancel waits for FOR UPDATE lock on booking before checking active pending payment', async () => {
  const id = 'GS-9515';
  const payId = 'pay-w5-conc-04b';
  let lockClient;
  let txOpen = false;
  try {
    await insertBooking(server.pool, { id, date: '2026-11-28', status: 'Chờ cọc 30%', depositStatus: 'unpaid' });

    lockClient = await server.pool.connect();
    const { rows: pidRows } = await lockClient.query('SELECT pg_backend_pid() AS pid');
    const holderPid = pidRows[0].pid;

    await lockClient.query('BEGIN');
    txOpen = true;
    await lockClient.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', [id]);

    const createdAt = new Date(Math.floor(Date.now() / 1000) * 1000);
    const expiresAt = new Date(createdAt.getTime() + 10 * 60_000);
    await lockClient.query(
      `INSERT INTO payments (id, booking_id, customer_id, kind, amount, status, created_at, expires_at)
       VALUES ($1, $2, 'u-linh', 'deposit', 540000, 'pending', $3, $4)`,
      [payId, id, createdAt, expiresAt],
    );

    let cancelSettled = false;
    const cancelPromise = api(server, 'POST', `/api/bookings/${id}/cancel`, { token: thao, body: {} });
    cancelPromise.finally(() => {
      cancelSettled = true;
    });

    const deadline = Date.now() + 5000;
    while (!cancelSettled && Date.now() < deadline) {
      const { rows } = await server.pool.query(
        `SELECT pid FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> $1`,
        [holderPid],
      );
      if (rows.length > 0) break;
    }

    await lockClient.query('COMMIT');
    txOpen = false;

    const cancelRes = await cancelPromise;
    assertError(cancelRes, 409, 'CONFLICT');
    const dbAfter = (await server.pool.query('SELECT status FROM bookings WHERE id = $1', [id])).rows[0];
    assert.equal(dbAfter.status, 'Chờ cọc 30%');
  } finally {
    if (lockClient) {
      if (txOpen) await lockClient.query('ROLLBACK').catch(() => {});
      lockClient.release();
    }
    await cleanupBookings(server.pool, [id]);
  }
});
