// docs/api/08-jobs.md (Wave 1): GET /api/jobs and PATCH /api/jobs/:id (list scope, ordering, free transitions, and 4 independent locks).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

let server;
let thao;
let mai;
let tuan;
let staff3;

before(async () => {
  server = await startServer();
  thao = await login(server, 'thao');
  mai = await login(server, 'mai');
  tuan = await login(server, 'tuan');
  staff3 = await login(server, 'staff3');
});

after(async () => {
  await server.close();
});

async function insertFixtureBookingAndJob(
  pool,
  {
    bookingId,
    bookingStatus = 'Đã đặt lịch',
    remainderStatus = 'unpaid',
    remainderPaidAt = null,
    fileLink = null,
    jobId,
    staffId,
    role,
    date = '2026-11-30',
    from = '14:00',
    to = '16:00',
    roomName = null,
    jobStatus = 'Chưa bắt đầu',
  },
) {
  await pool.query(
    `INSERT INTO bookings (
       id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
       shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status, deposit_paid_at,
       remainder_status, remainder_paid_at, file_link
     )
     VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
             $2, '14:00', '16:00', 'u-tuan', 'r-b', 'u-staff3', $3, 'paid', '2026-10-15T10:00:00+07:00', $4, $5, $6)`,
    [bookingId, date, bookingStatus, remainderStatus, remainderPaidAt, fileLink],
  );
  await pool.query(
    `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [jobId, bookingId, staffId, role, date, from, to, roomName, jobStatus],
  );
}

test('J-01 GET /api/jobs scopes by role, orders date DESC then from ASC, returns full Job shape, supports filters, and retains cancelled booking jobs', async () => {
  const maiRes = await api(server, 'GET', '/api/jobs', { token: mai });
  assert.equal(maiRes.status, 200, maiRes.text);
  assert.deepEqual(
    maiRes.body.map((j) => j.id),
    ['job-gs-1023-makeup', 'job-gs-1022-makeup', 'job-gs-1020-makeup', 'job-gs-1019-makeup', 'job-gs-1021-makeup'],
  );

  // Full 17-field Job shape check against seeded GS-1023 makeup job (docs/api/08-jobs.md).
  assert.deepEqual(maiRes.body[0], {
    id: 'job-gs-1023-makeup',
    bookingId: 'GS-1023',
    staffId: 'u-mai',
    staffName: 'Mai',
    role: 'makeup',
    title: 'Makeup · Gói Kỷ yếu lớp',
    customerName: 'Võ Đăng Khoa',
    serviceName: 'Kỷ yếu lớp',
    packageName: 'Gói Kỷ yếu lớp',
    date: '2026-10-24',
    from: '08:00',
    to: '12:00',
    roomName: null,
    people: 20,
    extras: [{ extraId: 'makeup', name: 'Makeup', modelId: null, modelName: null, size: null, quantity: 1 }],
    status: 'Chưa bắt đầu',
    bookingStatus: 'Đã đặt lịch',
    canUpdate: true,
    lockReason: null,
  });

  // Locked job after 70% remainder paid carries canUpdate: false and a non-empty lockReason.
  const mai1019 = maiRes.body.find((j) => j.id === 'job-gs-1019-makeup');
  assert.equal(mai1019.canUpdate, false);
  assert.equal(typeof mai1019.lockReason, 'string');
  assert.ok(mai1019.lockReason.length > 0);

  const tuanRes = await api(server, 'GET', '/api/jobs', { token: tuan });
  assert.equal(tuanRes.status, 200, tuanRes.text);
  assert.deepEqual(
    tuanRes.body.map((j) => j.id),
    ['job-gs-1022-shoot', 'job-gs-1020-shoot', 'job-gs-1019-shoot', 'job-gs-1021-shoot'],
  );
  assert.equal(tuanRes.body[0].roomName, 'Phòng B');
  assert.equal(tuanRes.body[0].title, 'Chụp · Gói Tốt nghiệp Premium');

  const staff3Res = await api(server, 'GET', '/api/jobs', { token: staff3 });
  assert.equal(staff3Res.status, 200, staff3Res.text);
  assert.deepEqual(
    staff3Res.body.map((j) => j.id),
    ['job-gs-1022-edit', 'job-gs-1019-edit'],
  );
  assert.equal(staff3Res.body[0].canUpdate, false);
  assert.equal(typeof staff3Res.body[0].lockReason, 'string');
  assert.ok(staff3Res.body[0].lockReason.length > 0);
  assert.equal(staff3Res.body[1].canUpdate, true);
  assert.equal(staff3Res.body[1].lockReason, null);

  // Admin sees all 11 seeded jobs, ordered date DESC, from ASC (same-day GS-1022: 13:00, 14:00, 16:00).
  const adminRes = await api(server, 'GET', '/api/jobs', { token: thao });
  assert.equal(adminRes.status, 200, adminRes.text);
  assert.equal(adminRes.body.length, 11);
  assert.deepEqual(
    adminRes.body.filter((j) => j.bookingId === 'GS-1022').map((j) => j.id),
    ['job-gs-1022-makeup', 'job-gs-1022-shoot', 'job-gs-1022-edit'],
  );

  // Query filters: status, bookingId, combined, unassigned/unknown bookingId -> 200 [].
  const statusFilter = await api(server, 'GET', `/api/jobs?status=${encodeURIComponent('Chưa bắt đầu')}`, {
    token: mai,
  });
  assert.equal(statusFilter.status, 200, statusFilter.text);
  assert.deepEqual(
    statusFilter.body.map((j) => j.id),
    ['job-gs-1023-makeup'],
  );

  const bookingFilter = await api(server, 'GET', '/api/jobs?bookingId=GS-1022', { token: thao });
  assert.equal(bookingFilter.status, 200, bookingFilter.text);
  assert.deepEqual(
    bookingFilter.body.map((j) => j.id),
    ['job-gs-1022-makeup', 'job-gs-1022-shoot', 'job-gs-1022-edit'],
  );

  const combinedFilter = await api(
    server,
    'GET',
    `/api/jobs?bookingId=GS-1022&status=${encodeURIComponent('Hoàn thành')}`,
    { token: thao },
  );
  assert.equal(combinedFilter.status, 200, combinedFilter.text);
  assert.deepEqual(
    combinedFilter.body.map((j) => j.id),
    ['job-gs-1022-makeup', 'job-gs-1022-shoot'],
  );

  const unassignedBooking = await api(server, 'GET', '/api/jobs?bookingId=GS-1023', { token: tuan });
  assert.equal(unassignedBooking.status, 200, unassignedBooking.text);
  assert.deepEqual(unassignedBooking.body, []);

  const unknownBooking = await api(server, 'GET', '/api/jobs?bookingId=GS-9999', { token: thao });
  assert.equal(unknownBooking.status, 200, unknownBooking.text);
  assert.deepEqual(unknownBooking.body, []);

  // Cancelled bookings retain their existing jobs in GET /api/jobs with bookingStatus "Đã hủy" and canUpdate: false.
  const cancelledId = 'GS-9801';
  const cancelledJobId = 'job-gs-9801-shoot';
  try {
    await insertFixtureBookingAndJob(server.pool, {
      bookingId: cancelledId,
      bookingStatus: 'Đã hủy',
      jobId: cancelledJobId,
      staffId: 'u-tuan',
      role: 'shoot',
      roomName: 'Phòng B',
    });
    const res = await api(server, 'GET', `/api/jobs?bookingId=${cancelledId}`, { token: tuan });
    assert.equal(res.status, 200, res.text);
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].id, cancelledJobId);
    assert.equal(res.body[0].bookingStatus, 'Đã hủy');
    assert.equal(res.body[0].canUpdate, false);
    assert.equal(typeof res.body[0].lockReason, 'string');
    assert.ok(res.body[0].lockReason.length > 0);
  } finally {
    await server.pool.query('DELETE FROM jobs WHERE id = $1', [cancelledJobId]);
    await server.pool.query('DELETE FROM bookings WHERE id = $1', [cancelledId]);
  }
});

test('J-02 PATCH /api/jobs/:id transitions freely forward and backward for assigned staff and admin without changing booking status', async () => {
  try {
    for (const [token, nextStatus] of [
      [mai, 'Đang làm'],
      [mai, 'Hoàn thành'],
      [mai, 'Chưa bắt đầu'],
      [thao, 'Đang làm'],
    ]) {
      const res = await api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', {
        token,
        body: { status: nextStatus },
      });
      assert.equal(res.status, 200, res.text);
      assert.equal(res.body.id, 'job-gs-1023-makeup');
      assert.equal(res.body.status, nextStatus);
      assert.equal(res.body.bookingStatus, 'Đã đặt lịch');
      assert.equal(res.body.canUpdate, true);
      assert.equal(res.body.lockReason, null);

      const jobRow = (await server.pool.query('SELECT status FROM jobs WHERE id = $1', ['job-gs-1023-makeup'])).rows[0];
      const bookingRow = (await server.pool.query('SELECT status FROM bookings WHERE id = $1', ['GS-1023'])).rows[0];
      assert.equal(jobRow.status, nextStatus);
      assert.equal(bookingRow.status, 'Đã đặt lịch');
    }
  } finally {
    await server.pool.query(`UPDATE jobs SET status = 'Chưa bắt đầu' WHERE id = 'job-gs-1023-makeup'`);
  }
});

test('J-03 PATCH /api/jobs/:id enforces each of the four locks independently (409) plus positive control (200) and 404', async () => {
  const cancelledId = 'GS-9810';
  const cancelledJobId = 'job-gs-9810-shoot';
  const linkedId = 'GS-9811';
  const linkedJobId = 'job-gs-9811-edit';

  try {
    // Lock 1 only: booking is Đã hủy (remainder unpaid, shoot job, no fileLink).
    await insertFixtureBookingAndJob(server.pool, {
      bookingId: cancelledId,
      bookingStatus: 'Đã hủy',
      remainderStatus: 'unpaid',
      fileLink: null,
      jobId: cancelledJobId,
      staffId: 'u-tuan',
      role: 'shoot',
      roomName: 'Phòng B',
      jobStatus: 'Chưa bắt đầu',
    });
    const cancelledRes = await api(server, 'PATCH', `/api/jobs/${cancelledJobId}`, {
      token: tuan,
      body: { status: 'Đang làm' },
    });
    assertError(cancelledRes, 409, 'CONFLICT');
    assert.equal(
      (await server.pool.query('SELECT status FROM jobs WHERE id = $1', [cancelledJobId])).rows[0].status,
      'Chưa bắt đầu',
    );

    // Lock 2 only: makeup/shoot job on Đã đặt lịch booking where 70% remainder is paid (GS-1019).
    const shootPaidRes = await api(server, 'PATCH', '/api/jobs/job-gs-1019-shoot', {
      token: tuan,
      body: { status: 'Đang làm' },
    });
    assertError(shootPaidRes, 409, 'CONFLICT');
    assert.equal(
      (await server.pool.query('SELECT status FROM jobs WHERE id = $1', ['job-gs-1019-shoot'])).rows[0].status,
      'Hoàn thành',
    );

    const makeupPaidRes = await api(server, 'PATCH', '/api/jobs/job-gs-1019-makeup', {
      token: mai,
      body: { status: 'Đang làm' },
    });
    assertError(makeupPaidRes, 409, 'CONFLICT');
    assert.equal(
      (await server.pool.query('SELECT status FROM jobs WHERE id = $1', ['job-gs-1019-makeup'])).rows[0].status,
      'Hoàn thành',
    );

    // Lock 3 only: edit job on Đã đặt lịch booking before 70% remainder is paid (GS-1022, fileLink null).
    const editUnpaidRes = await api(server, 'PATCH', '/api/jobs/job-gs-1022-edit', {
      token: staff3,
      body: { status: 'Đang làm' },
    });
    assertError(editUnpaidRes, 409, 'CONFLICT');
    assert.equal(
      (await server.pool.query('SELECT status FROM jobs WHERE id = $1', ['job-gs-1022-edit'])).rows[0].status,
      'Chưa bắt đầu',
    );

    // Lock 4 only: edit job on Đã đặt lịch booking with 70% paid AND fileLink already set.
    await insertFixtureBookingAndJob(server.pool, {
      bookingId: linkedId,
      bookingStatus: 'Đã đặt lịch',
      remainderStatus: 'paid',
      remainderPaidAt: '2026-10-18T10:00:00+07:00',
      fileLink: 'https://drive.gradstudio.test/gs-9811-final',
      jobId: linkedJobId,
      staffId: 'u-staff3',
      role: 'edit',
      from: '16:00',
      to: '18:00',
      roomName: null,
      jobStatus: 'Hoàn thành',
    });
    const editLinkedRes = await api(server, 'PATCH', `/api/jobs/${linkedJobId}`, {
      token: staff3,
      body: { status: 'Đang làm' },
    });
    assertError(editLinkedRes, 409, 'CONFLICT');
    assert.equal(
      (await server.pool.query('SELECT status FROM jobs WHERE id = $1', [linkedJobId])).rows[0].status,
      'Hoàn thành',
    );

    // Positive control in the same test: edit job on Đã đặt lịch booking with 70% paid and no fileLink (GS-1019).
    const okEdit = await api(server, 'PATCH', '/api/jobs/job-gs-1019-edit', {
      token: staff3,
      body: { status: 'Đang làm' },
    });
    assert.equal(okEdit.status, 200, okEdit.text);
    assert.equal(okEdit.body.status, 'Đang làm');
    assert.equal(
      (await server.pool.query('SELECT status FROM jobs WHERE id = $1', ['job-gs-1019-edit'])).rows[0].status,
      'Đang làm',
    );

    // Unknown job id -> 404 NOT_FOUND.
    const missing = await api(server, 'PATCH', '/api/jobs/job-does-not-exist', {
      token: thao,
      body: { status: 'Đang làm' },
    });
    assertError(missing, 404, 'NOT_FOUND');
  } finally {
    await server.pool.query(`UPDATE jobs SET status = 'Chưa bắt đầu' WHERE id = 'job-gs-1019-edit'`);
    await server.pool.query('DELETE FROM jobs WHERE id = ANY($1::text[])', [[cancelledJobId, linkedJobId]]);
    await server.pool.query('DELETE FROM bookings WHERE id = ANY($1::text[])', [[cancelledId, linkedId]]);
  }
});
