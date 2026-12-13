// R4 — the deposit holds the slot, and only then (PA#4 rubric): on a signed successful result the people and the room
// are checked again; free: Đã đặt lịch, the jobs and a reminder; taken: stays Chờ cọc 30% and says why.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';
import { bookingRow, count, pendingBooking, resultFor, sendResult, startPayment, useTestVnpay } from './vnpay.js';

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

const jobsOf = async (id) =>
  (
    await server.pool.query(
      `SELECT role, staff_id, to_char(time_from, 'HH24:MI') AS "from", to_char(time_to, 'HH24:MI') AS "to", status
       FROM jobs WHERE booking_id = $1 ORDER BY time_from`,
      [id],
    )
  ).rows;

async function pay(bookingId) {
  const payment = await startPayment(server, linh, bookingId);
  const res = await sendResult(server, linh, resultFor(payment));
  assert.equal(res.status, 200, res.text);
  return res.body;
}

test('R4 a deposit on a free slot makes Đã đặt lịch, with the three jobs and a reminder 24 hours before', async () => {
  await pendingBooking(server.pool, 'GS-9101', '2026-11-03');
  const { booking, payment } = await pay('GS-9101');
  assert.equal(booking.status, 'Đã đặt lịch');
  assert.equal(payment.message, 'Thanh toán cọc 30% thành công. Lịch chụp đã được giữ.');
  assert.deepEqual(await jobsOf('GS-9101'), [
    { role: 'makeup', staff_id: 'u-mai', from: '13:00', to: '14:00', status: 'Chưa bắt đầu' },
    { role: 'shoot', staff_id: 'u-tuan', from: '14:00', to: '16:00', status: 'Chưa bắt đầu' },
    { role: 'edit', staff_id: 'u-tuan', from: '16:00', to: '18:00', status: 'Chưa bắt đầu' },
  ]);
  const { rows } = await server.pool.query(
    'SELECT due_at, hours_before, email_status, channels FROM reminders WHERE booking_id = $1',
    ['GS-9101'],
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].due_at.toISOString(), new Date('2026-11-02T13:00:00+07:00').toISOString());
  assert.equal(rows[0].hours_before, 24);
  assert.equal(rows[0].email_status, 'pending');
  assert.deepEqual(rows[0].channels, ['inApp', 'email']);
});

test('R4 the reminder follows the Superadmin’s hours before', async () => {
  await server.pool.query('UPDATE settings SET reminder_hours_before = 48');
  await pendingBooking(server.pool, 'GS-9102', '2026-11-10');
  await pay('GS-9102');
  const { rows } = await server.pool.query('SELECT due_at FROM reminders WHERE booking_id = $1', ['GS-9102']);
  assert.equal(rows[0].due_at.toISOString(), new Date('2026-11-08T13:00:00+07:00').toISOString());
  await server.pool.query('UPDATE settings SET reminder_hours_before = 24');
});

test('R4 a slot taken meanwhile keeps Chờ cọc 30%, records the deposit, and says why', async () => {
  await pendingBooking(server.pool, 'GS-9103', '2026-11-17');
  await pendingBooking(server.pool, 'GS-9104', '2026-11-17');
  const first = await startPayment(server, linh, 'GS-9103');
  const second = await startPayment(server, linh, 'GS-9104');
  assert.equal((await sendResult(server, linh, resultFor(first))).status, 200);
  const res = await sendResult(server, linh, resultFor(second));
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.payment.status, 'succeeded');
  assert.equal(res.body.booking.status, 'Chờ cọc 30%');
  assert.equal(res.body.booking.payment.depositStatus, 'paid');
  assert.match(res.body.payment.message, /^Đã nhận tiền cọc 30%, nhưng .*Mai.*Booking vẫn ở trạng thái Chờ cọc 30%/);
  assert.equal(await count(server.pool, 'jobs', 'GS-9104'), 0);
  assert.equal(await count(server.pool, 'reminders', 'GS-9104'), 0);
  const again = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: 'GS-9104', kind: 'deposit' },
  });
  assertError(again, 409, 'CONFLICT');
});

test('R4 a slot already held refuses the deposit before VNPay, naming who is busy', async () => {
  await pendingBooking(server.pool, 'GS-9105', '2026-11-24', { status: 'Đã đặt lịch' });
  await pendingBooking(server.pool, 'GS-9106', '2026-11-24');
  await pendingBooking(server.pool, 'GS-9107', '2026-11-25');
  const res = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: 'GS-9106', kind: 'deposit' },
  });
  assertError(res, 409, 'CONFLICT');
  const who = res.body.error.details.conflicts.map((c) => c.who).sort();
  assert.deepEqual(who, ['Mai', 'Phòng B', 'Tuấn']);
  assert.equal(await count(server.pool, 'payments', 'GS-9106'), 0);
  await startPayment(server, linh, 'GS-9107');
  assert.equal((await bookingRow(server.pool, 'GS-9106')).deposit_status, 'unpaid');
});
