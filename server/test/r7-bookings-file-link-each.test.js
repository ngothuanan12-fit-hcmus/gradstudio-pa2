// R7-08b (Wave 5 follow-up): isolates each PUT /api/bookings/:id/file-link precondition one at a time
// so every single guard (70% paid, Đã đặt lịch vs Hoàn thành/Đã hủy) is proven independently.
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

async function insertWithCompletedEdit(
  pool,
  { id, status, depositStatus = 'paid', remainderStatus = 'paid', remainderPaidAt = '2026-10-18T10:00:00+07:00' },
) {
  await pool.query(
    `INSERT INTO bookings (
       id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
       shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status, deposit_paid_at,
       remainder_status, remainder_paid_at
     )
     VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
             '2026-11-30', '14:00', '16:00', 'u-tuan', 'r-b', 'u-staff3', $2, $3, '2026-10-15T10:00:00+07:00', $4, $5)`,
    [id, status, depositStatus, remainderStatus, remainderPaidAt],
  );
  await pool.query(
    `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
     VALUES ($1, $2, 'u-staff3', 'edit', '2026-11-30', '16:00', '18:00', NULL, 'Hoàn thành')`,
    [`job-${id.toLowerCase()}-edit`, id],
  );
}

test('R7-08b PUT /api/bookings/:id/file-link refuses when only one precondition fails (unpaid 70%, Hoàn thành, or Đã hủy)', async () => {
  const unpaid70Id = 'GS-9540';
  const completedId = 'GS-9541';
  const cancelledId = 'GS-9542';
  const readyId = 'GS-9543';
  const ids = [unpaid70Id, completedId, cancelledId, readyId];
  const url = 'https://drive.gradstudio.test/gs-9543-final';

  try {
    // 1. Only fails 70% remainder (Đã đặt lịch + 30% paid + edit Hoàn thành, remainder unpaid).
    await insertWithCompletedEdit(server.pool, {
      id: unpaid70Id,
      status: 'Đã đặt lịch',
      remainderStatus: 'unpaid',
      remainderPaidAt: null,
    });
    // 2. Only fails status (Hoàn thành + 30%+70% paid + edit Hoàn thành).
    await insertWithCompletedEdit(server.pool, { id: completedId, status: 'Hoàn thành' });
    // 3. Only fails status (Đã hủy + 30%+70% paid + edit Hoàn thành).
    await insertWithCompletedEdit(server.pool, { id: cancelledId, status: 'Đã hủy' });
    // 4. Positive control: all 3 preconditions hold.
    await insertWithCompletedEdit(server.pool, { id: readyId, status: 'Đã đặt lịch' });

    for (const id of [unpaid70Id, completedId, cancelledId]) {
      const res = await api(server, 'PUT', `/api/bookings/${id}/file-link`, {
        token: thao,
        body: { fileLink: url },
      });
      assertError(res, 409, 'CONFLICT');
      const dbRow = (await server.pool.query('SELECT file_link FROM bookings WHERE id = $1', [id])).rows[0];
      assert.equal(dbRow.file_link, null);
    }

    const ok = await api(server, 'PUT', `/api/bookings/${readyId}/file-link`, {
      token: thao,
      body: { fileLink: url },
    });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.body.fileLink, url);
    assert.equal(
      (await server.pool.query('SELECT file_link FROM bookings WHERE id = $1', [readyId])).rows[0].file_link,
      url,
    );
  } finally {
    await server.pool.query(`DELETE FROM jobs WHERE booking_id = ANY($1::text[])`, [ids]);
    await server.pool.query(`DELETE FROM bookings WHERE id = ANY($1::text[])`, [ids]);
  }
});
