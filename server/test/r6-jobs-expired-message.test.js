// R6-08-02 (PR #61 review fix): when PATCH /api/jobs/:id expires an overdue pending 70% payment, it must store
// the exact contract message of docs/api/06-payments.md rule 6 ("Giao dịch đã hết hạn thanh toán (15 phút).").
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, login, startServer } from './helpers.js';

const EXPECTED_EXPIRED = 'Giao dịch đã hết hạn thanh toán (15 phút).';

let server;
let thao;
let tuan;

before(async () => {
  server = await startServer();
  thao = await login(server, 'thao');
  tuan = await login(server, 'tuan');
});

after(async () => {
  await server.close();
});

test('R6-08-02 PATCH /api/jobs/:id records the contract 15-minute expiry message on an overdue pending 70% payment', async () => {
  const bookingId = 'GS-9852';
  const shootJobId = 'job-gs-9852-shoot';
  const payId = 'pay-08-expired-msg-1';

  try {
    await server.pool.query(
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
    await server.pool.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ($1, $2, 'u-tuan', 'shoot', '2026-11-30', '14:00', '16:00', 'Phòng B', 'Hoàn thành')`,
      [shootJobId, bookingId],
    );
    const createdAt = new Date(Date.now() - 16 * 60_000);
    const expiresAt = new Date(Date.now() - 60_000);
    await server.pool.query(
      `INSERT INTO payments (id, booking_id, customer_id, kind, amount, status, created_at, expires_at)
       VALUES ($1, $2, 'u-linh', 'remainder', 1260000, 'pending', $3, $4)`,
      [payId, bookingId, createdAt, expiresAt],
    );

    // Trigger expiry via PATCH /api/jobs/:id before anything else reads the payment.
    const patchRes = await api(server, 'PATCH', `/api/jobs/${shootJobId}`, {
      token: tuan,
      body: { status: 'Đang làm' },
    });
    assert.equal(patchRes.status, 200, patchRes.text);
    assert.equal(patchRes.body.status, 'Đang làm');

    // Both GET /api/payments and DB must show the exact 06-payments.md rule 6 message.
    const listRes = await api(server, 'GET', `/api/payments?bookingId=${bookingId}`, { token: thao });
    assert.equal(listRes.status, 200, listRes.text);
    const payment = listRes.body.find((p) => p.id === payId);
    assert.ok(payment, 'expected expired payment in GET /api/payments');
    assert.equal(payment.status, 'failed');
    assert.equal(payment.message, EXPECTED_EXPIRED);

    const dbRow = (await server.pool.query('SELECT status, message FROM payments WHERE id = $1', [payId])).rows[0];
    assert.equal(dbRow.status, 'failed');
    assert.equal(dbRow.message, EXPECTED_EXPIRED);
  } finally {
    await server.pool.query('DELETE FROM payments WHERE booking_id = $1', [bookingId]);
    await server.pool.query('DELETE FROM jobs WHERE booking_id = $1', [bookingId]);
    await server.pool.query('DELETE FROM bookings WHERE id = $1', [bookingId]);
  }
});
