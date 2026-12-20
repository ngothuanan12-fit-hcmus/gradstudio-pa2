// R8 — a VNPay result and a change to the same booking never deadlock (06-payments.md rules 7 and 8, review of PR #61).
// Cancelling, rescheduling and moving a job lock the booking, then its payments; a result must take them in the same
// order, and a late result must not lock another booking's payment. Each test holds a lock on a connection of its own
// and waits, in pg_stat_activity, until the request is blocked by it (as CONC-08-02), so the order of the two sides is
// fixed and no test depends on timing. With the opposite order PostgreSQL finds a real deadlock (40P01): it aborts one
// side, and the result answers 500.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { assertError, login, startServer } from './helpers.js';
import { bookingRow, count, pendingBooking, resultFor, sendResult, startPayment, useTestVnpay } from './vnpay.js';

const EXPIRED = 'Giao dịch đã hết hạn thanh toán (15 phút).';

let server;
let linh;
before(async () => {
  useTestVnpay();
  server = await startServer();
  linh = await login(server, 'linh');
});
after(async () => {
  await server.close();
});

// A transaction on its own connection, standing in for a cancel or another result in the middle of its work.
async function holder() {
  const client = await server.pool.connect();
  const { rows } = await client.query('SELECT pg_backend_pid() AS pid');
  await client.query('BEGIN');
  return { client, pid: rows[0].pid, open: true };
}

// Sends the result and notes when it has answered.
function send(params) {
  const sent = { settled: false };
  sent.promise = sendResult(server, linh, params).finally(() => {
    sent.settled = true;
  });
  return sent;
}

// Until the request is blocked by the holder's locks (true) or has answered without waiting (false). The 10 s limit
// only ends a run that hangs; a correct or a broken server gets there in milliseconds.
async function blockedBy(hold, sent) {
  const deadline = Date.now() + 10_000;
  while (!sent.settled && Date.now() < deadline) {
    const { rows } = await server.pool.query(
      `SELECT pid FROM pg_stat_activity
       WHERE datname = current_database() AND wait_event_type = 'Lock' AND $1 = ANY (pg_blocking_pids(pid))`,
      [hold.pid],
    );
    if (rows.length > 0) return true;
  }
  return false;
}

// The holder asks for a lock; answers the error code PostgreSQL gave it, or null.
async function ask(hold, sql, params) {
  try {
    await hold.client.query(sql, params);
    return null;
  } catch (error) {
    return error.code ?? error.message;
  }
}

async function end(hold, how) {
  if (hold.open) {
    hold.open = false;
    await hold.client.query(how).catch(() => hold.client.query('ROLLBACK'));
  }
  hold.client.release();
}

const paymentRow = async (id) =>
  (
    await server.pool.query(
      'SELECT status, message, received_late_amount, received_late_at FROM payments WHERE id = $1',
      [id],
    )
  ).rows[0];

test('R8 a result that waits for a booking held by a cancel does not hold its payment: no deadlock, no 500', async () => {
  await pendingBooking(server.pool, 'GS-9601', '2026-12-01');
  const payment = await startPayment(server, linh, 'GS-9601');
  const hold = await holder();
  let sent;
  let waited;
  let helperError;
  try {
    await hold.client.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', ['GS-9601']);
    sent = send(resultFor(payment));
    waited = await blockedBy(hold, sent);
    // What cancelBooking, updateBooking and PATCH /api/jobs/:id do next: lock the booking's payments.
    if (waited) helperError = await ask(hold, 'SELECT id FROM payments WHERE booking_id = $1 FOR UPDATE', ['GS-9601']);
  } finally {
    await end(hold, 'ROLLBACK');
  }
  const res = await sent.promise;
  assert.ok(waited, `the result did not wait for the booking held by the cancel: ${res.status} ${res.text}`);
  assert.equal(helperError, null, `the cancel's lock on the payment failed with ${helperError}`);
  assert.equal(res.status, 200, `expected 200, got ${res.status} ${res.text}`);
  assert.equal(res.body.payment.status, 'succeeded');
  assert.deepEqual(await bookingRow(server.pool, 'GS-9601'), {
    status: 'Đã đặt lịch',
    deposit_status: 'paid',
    remainder_status: 'unpaid',
  });
  assert.equal(await count(server.pool, 'jobs', 'GS-9601'), 3);
  assert.equal(await count(server.pool, 'reminders', 'GS-9601'), 1);
});

test('R8 a result that waited for a cancel reads what the cancel changed: 409, money recorded as late', async () => {
  await pendingBooking(server.pool, 'GS-9602', '2026-12-02');
  const payment = await startPayment(server, linh, 'GS-9602');
  const hold = await holder();
  let sent;
  let waited;
  let helperError;
  try {
    await hold.client.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', ['GS-9602']);
    sent = send(resultFor(payment));
    waited = await blockedBy(hold, sent);
    if (waited) {
      // cancelBooking a moment after the payment expired: the payment fails, the booking is cancelled.
      helperError = await ask(
        hold,
        `UPDATE payments SET expires_at = now() - interval '1 second', completed_at = now() - interval '1 second',
           status = 'failed', message = $2
         WHERE booking_id = $1 AND status = 'pending'`,
        ['GS-9602', EXPIRED],
      );
      if (helperError === null) {
        helperError = await ask(hold, `UPDATE bookings SET status = 'Đã hủy' WHERE id = $1`, ['GS-9602']);
      }
    }
  } finally {
    await end(hold, helperError === null ? 'COMMIT' : 'ROLLBACK');
  }
  const res = await sent.promise;
  assert.ok(waited, `the result did not wait for the booking held by the cancel: ${res.status} ${res.text}`);
  assert.equal(helperError, null, `the cancel's update failed with ${helperError}`);
  assertError(res, 409, 'CONFLICT');
  const row = await paymentRow(payment.id);
  assert.equal(row.status, 'failed');
  assert.equal(row.received_late_amount, 540000);
  assert.ok(row.received_late_at, 'the late money has no time');
  assert.deepEqual(await bookingRow(server.pool, 'GS-9602'), {
    status: 'Đã hủy',
    deposit_status: 'unpaid',
    remainder_status: 'unpaid',
  });
  assert.equal(await count(server.pool, 'jobs', 'GS-9602'), 0);
  assert.equal(await count(server.pool, 'reminders', 'GS-9602'), 0);
});

test('R8 a late result never waits for another booking’s payment, so two late results cannot deadlock', async () => {
  await pendingBooking(server.pool, 'GS-9603', '2026-12-03');
  await pendingBooking(server.pool, 'GS-9604', '2026-12-04');
  const first = await startPayment(server, linh, 'GS-9603');
  const second = await startPayment(server, linh, 'GS-9604');
  await server.pool.query(
    `UPDATE payments SET created_at = now() - interval '20 minutes', expires_at = now() - interval '5 minutes'
     WHERE id = ANY ($1)`,
    [[first.id, second.id]],
  );
  const hold = await holder();
  let sent;
  let waited;
  let helperError = null;
  try {
    // The late result for the second payment, at its first step: it holds its own payment.
    await hold.client.query('SELECT id FROM payments WHERE id = $1 FOR UPDATE', [second.id]);
    sent = send(resultFor(first));
    waited = await blockedBy(hold, sent);
    // If the first result waits for the second payment, the second result's own sweep then asks for the first one.
    if (waited) helperError = await ask(hold, 'SELECT id FROM payments WHERE id = $1 FOR UPDATE', [first.id]);
  } finally {
    await end(hold, 'ROLLBACK');
  }
  const res = await sent.promise;
  assert.equal(helperError, null, `the second late result's lock failed with ${helperError}`);
  assertError(res, 409, 'CONFLICT');
  assert.equal(waited, false, 'the late result for the first payment waited for the lock on another booking’s payment');
  const row = await paymentRow(first.id);
  assert.equal(row.status, 'failed');
  assert.equal(row.message, EXPIRED);
  assert.equal(row.received_late_amount, 540000);
  assert.ok(row.received_late_at, 'the late money has no time');

  // The second late result, once nothing holds its payment, is recorded the same way.
  assertError(await sendResult(server, linh, resultFor(second)), 409, 'CONFLICT');
  assert.equal((await paymentRow(second.id)).received_late_amount, 540000);
  for (const id of ['GS-9603', 'GS-9604']) {
    assert.deepEqual(await bookingRow(server.pool, id), {
      status: 'Chờ cọc 30%',
      deposit_status: 'unpaid',
      remainder_status: 'unpaid',
    });
  }
});
