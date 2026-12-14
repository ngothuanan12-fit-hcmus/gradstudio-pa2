// R7 (Wave 4 — Reschedule): PATCH /api/bookings/:id date/makeup/shoot, job & reminder sync, R7-03 deposit-paid
// recovery, clashes/opening hours, shoot-job lock, active pending payment lock, CONC-05-02, and CONC-05-03.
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
    customerId = 'u-linh',
    serviceId = 'tot-nghiep',
    packageId = 'tot-nghiep-premium',
    sessionType = 'Tốt nghiệp cá nhân',
    people = 1,
    date = '2026-10-28',
    makeup = null,
    shoot = { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    editStaffId = 'u-staff3',
    status = 'Đã đặt lịch',
    depositStatus = 'paid',
    depositPaidAt = '2026-10-15T10:00:00+07:00',
  },
) {
  await pool.query(
    `INSERT INTO bookings (
       id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
       makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id,
       status, deposit_status, deposit_paid_at, remainder_status
     )
     VALUES ($1, NULL, $2, 'u-thao', $3, $4, $5, $6, '[]'::jsonb, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, 'unpaid')`,
    [
      id,
      customerId,
      serviceId,
      packageId,
      sessionType,
      people,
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
    ],
  );
}

async function cleanupBookings(pool, ids) {
  await pool.query(`DELETE FROM payments WHERE booking_id = ANY($1::text[])`, [ids]);
  await pool.query(`DELETE FROM reminders WHERE booking_id = ANY($1::text[])`, [ids]);
  await pool.query(`DELETE FROM jobs WHERE booking_id = ANY($1::text[])`, [ids]);
  await pool.query(`DELETE FROM bookings WHERE id = ANY($1::text[])`, [ids]);
}

function assertReminderMessage(message, { bookingId, vnDate, times }) {
  assert.equal(typeof message, 'string');
  assert.ok(message.includes(bookingId), `reminder message missing booking id ${bookingId}: ${message}`);
  assert.ok(message.includes(vnDate), `reminder message missing date ${vnDate}: ${message}`);
  for (const t of times) {
    assert.ok(message.includes(t), `reminder message missing time ${t}: ${message}`);
  }
}

test('R7-01 PATCH /api/bookings/:id reschedules a held booking (excluding self), updates jobs/blocks, and updates pending reminder in place', async () => {
  const id = 'GS-9401';
  const remId = 'rem-gs-9401';
  try {
    await insertBooking(server.pool, {
      id,
      date: '2026-10-28',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
      editStaffId: 'u-staff3',
      status: 'Đã đặt lịch',
      depositStatus: 'paid',
    });
    await server.pool.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ('job-gs-9401-makeup', $1, 'u-mai', 'makeup', '2026-10-28', '13:00', '14:00', NULL, 'Chưa bắt đầu'),
              ('job-gs-9401-shoot', $1, 'u-tuan', 'shoot', '2026-10-28', '14:00', '16:00', 'Phòng B', 'Chưa bắt đầu'),
              ('job-gs-9401-edit', $1, 'u-staff3', 'edit', '2026-10-28', '16:00', '18:00', NULL, 'Chưa bắt đầu')`,
      [id],
    );
    await server.pool.query(
      `INSERT INTO reminders (id, booking_id, customer_id, due_at, hours_before, channels, email_status, message)
       VALUES ($1, $2, 'u-linh', '2026-10-27T13:00:00+07:00', 24, ARRAY['inApp','email'], 'pending',
               'Nhắc lịch GS-9401 ngày 28/10/2026: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B.')`,
      [remId, id],
    );

    // Change current setting to 12h so we prove an existing pending reminder keeps its original hours_before (24, 07-reminders.md rule 3).
    await server.pool.query('UPDATE settings SET reminder_hours_before = 12 WHERE id = 1');

    // 1. Shift partially overlapping its own previous slot (must exclude self via excludeBookingId: booking.id).
    const shifted = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: {
        date: '2026-10-28',
        makeup: { from: '13:30', to: '14:30', staffId: 'u-mai' },
        shoot: { from: '14:30', to: '16:30', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(shifted.status, 200, shifted.text);
    assert.equal(shifted.body.status, 'Đã đặt lịch');
    assert.deepEqual(shifted.body.makeup, { from: '13:30', to: '14:30', staffId: 'u-mai', staffName: 'Mai' });
    assert.deepEqual(shifted.body.shoot, {
      from: '14:30',
      to: '16:30',
      staffId: 'u-tuan',
      staffName: 'Tuấn',
      roomId: 'r-b',
      roomName: 'Phòng B',
    });

    const jobs1 = (
      await server.pool.query(
        'SELECT role, staff_id, date, time_from, time_to, room_name, status FROM jobs WHERE booking_id = $1 ORDER BY role',
        [id],
      )
    ).rows;
    assert.deepEqual(jobs1, [
      {
        role: 'edit',
        staff_id: 'u-staff3',
        date: '2026-10-28',
        time_from: '16:30',
        time_to: '18:30',
        room_name: null,
        status: 'Chưa bắt đầu',
      },
      {
        role: 'makeup',
        staff_id: 'u-mai',
        date: '2026-10-28',
        time_from: '13:30',
        time_to: '14:30',
        room_name: null,
        status: 'Chưa bắt đầu',
      },
      {
        role: 'shoot',
        staff_id: 'u-tuan',
        date: '2026-10-28',
        time_from: '14:30',
        time_to: '16:30',
        room_name: 'Phòng B',
        status: 'Chưa bắt đầu',
      },
    ]);

    // due_at = earliest milestone (makeup.from 2026-10-28T13:30+07:00) minus original hours_before (24h, 07-reminders.md rules 1 & 3).
    const rems1 = (
      await server.pool.query(
        'SELECT id, due_at, hours_before, email_status, message FROM reminders WHERE booking_id = $1',
        [id],
      )
    ).rows;
    assert.equal(rems1.length, 1);
    assert.equal(rems1[0].id, remId);
    assert.equal(rems1[0].hours_before, 24);
    assert.equal(rems1[0].email_status, 'pending');
    assert.equal(isoVn(rems1[0].due_at), '2026-10-27T13:30:00+07:00');
    assertReminderMessage(rems1[0].message, {
      bookingId: id,
      vnDate: '28/10/2026',
      times: ['13:30', '14:30', '16:30'],
    });

    // Schedule reflects updated held blocks (old 13:00–14:00 / 14:00–16:00 released, new 13:30–14:30 / 14:30–16:30 held).
    const sched1 = await api(server, 'GET', '/api/schedule?date=2026-10-28', { token: thao });
    assert.equal(sched1.status, 200, sched1.text);
    const ownBlocks1 = sched1.body.blocks.filter((b) => b.bookingId === id);
    assert.equal(
      ownBlocks1.some((b) => b.from === '13:30' && b.to === '14:30' && b.staffId === 'u-mai'),
      true,
    );
    assert.equal(
      ownBlocks1.some((b) => b.from === '14:30' && b.to === '16:30' && b.staffId === 'u-tuan' && b.roomId === 'r-b'),
      true,
    );
    assert.equal(
      ownBlocks1.some((b) => b.from === '13:00' && b.to === '14:00'),
      false,
    );

    // 2. Drop makeup (makeup: null): team reading of 05-bookings.md rule 1 ("reminders and jobs update") removes the
    // makeup job when makeup is cleared (only tested while makeup job is Chưa bắt đầu).
    const noMakeup = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: { makeup: null },
    });
    assert.equal(noMakeup.status, 200, noMakeup.text);
    assert.equal(noMakeup.body.makeup, null);

    const jobs2 = (await server.pool.query('SELECT role FROM jobs WHERE booking_id = $1 ORDER BY role', [id])).rows;
    assert.deepEqual(
      jobs2.map((r) => r.role),
      ['edit', 'shoot'],
    );
    // Earliest milestone is now shoot.from (14:30) minus original 24h -> 2026-10-27T14:30:00+07:00.
    const rems2 = (
      await server.pool.query('SELECT id, due_at, hours_before, message FROM reminders WHERE booking_id = $1', [id])
    ).rows;
    assert.equal(rems2.length, 1);
    assert.equal(rems2[0].id, remId);
    assert.equal(rems2[0].hours_before, 24);
    assert.equal(isoVn(rems2[0].due_at), '2026-10-27T14:30:00+07:00');
    assertReminderMessage(rems2[0].message, { bookingId: id, vnDate: '28/10/2026', times: ['14:30', '16:30'] });

    // 3. Move to a new date and re-add makeup -> recreates makeup job (Chưa bắt đầu) and moves schedule blocks.
    const reAdded = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: {
        date: '2026-10-29',
        makeup: { from: '09:00', to: '10:00', staffId: 'u-mai' },
        shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(reAdded.status, 200, reAdded.text);
    const jobs3 = (
      await server.pool.query(
        'SELECT role, date, time_from, time_to, status FROM jobs WHERE booking_id = $1 ORDER BY role',
        [id],
      )
    ).rows;
    assert.deepEqual(jobs3, [
      { role: 'edit', date: '2026-10-29', time_from: '12:00', time_to: '14:00', status: 'Chưa bắt đầu' },
      { role: 'makeup', date: '2026-10-29', time_from: '09:00', time_to: '10:00', status: 'Chưa bắt đầu' },
      { role: 'shoot', date: '2026-10-29', time_from: '10:00', time_to: '12:00', status: 'Chưa bắt đầu' },
    ]);
    const rems3 = (
      await server.pool.query('SELECT id, due_at, hours_before, message FROM reminders WHERE booking_id = $1', [id])
    ).rows;
    assert.equal(rems3.length, 1);
    assert.equal(isoVn(rems3[0].due_at), '2026-10-28T09:00:00+07:00');
    assertReminderMessage(rems3[0].message, {
      bookingId: id,
      vnDate: '29/10/2026',
      times: ['09:00', '10:00', '12:00'],
    });

    const oldDay = await api(server, 'GET', '/api/schedule?date=2026-10-28', { token: thao });
    assert.equal(
      oldDay.body.blocks.some((b) => b.bookingId === id),
      false,
    );
    const newDay = await api(server, 'GET', '/api/schedule?date=2026-10-29', { token: thao });
    assert.equal(
      newDay.body.blocks.some((b) => b.bookingId === id && b.from === '10:00' && b.to === '12:00'),
      true,
    );
  } finally {
    await server.pool.query('UPDATE settings SET reminder_hours_before = 24 WHERE id = 1');
    await cleanupBookings(server.pool, [id]);
  }
});

test('R7-02 PATCH /api/bookings/:id preserves sent/failed reminders untouched and creates a new pending reminder with current hoursBefore', async () => {
  const sentId = 'GS-9402';
  const failedId = 'GS-9403';
  const oldSentRemId = 'rem-gs-9402';
  const oldFailedRemId = 'rem-gs-9403';
  try {
    await insertBooking(server.pool, { id: sentId, date: '2026-10-28', status: 'Đã đặt lịch', depositStatus: 'paid' });
    await insertBooking(server.pool, {
      id: failedId,
      date: '2026-10-28',
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
      status: 'Đã đặt lịch',
      depositStatus: 'paid',
    });
    await server.pool.query(
      `INSERT INTO reminders (id, booking_id, customer_id, due_at, hours_before, channels, email_status, email_sent_at, message)
       VALUES ($1, $2, 'u-linh', '2026-10-27T14:00:00+07:00', 24, ARRAY['inApp','email'], 'sent', '2026-10-27T14:00:05+07:00', 'Old sent reminder'),
              ($3, $4, 'u-linh', '2026-10-27T10:00:00+07:00', 24, ARRAY['inApp','email'], 'failed', NULL, 'Old failed reminder')`,
      [oldSentRemId, sentId, oldFailedRemId, failedId],
    );

    // Snapshot historical sent/failed rows before rescheduling.
    const beforeSent = (await server.pool.query('SELECT * FROM reminders WHERE id = $1', [oldSentRemId])).rows[0];
    const beforeFailed = (await server.pool.query('SELECT * FROM reminders WHERE id = $1', [oldFailedRemId])).rows[0];

    await server.pool.query('UPDATE settings SET reminder_hours_before = 12 WHERE id = 1');

    const resSent = await api(server, 'PATCH', `/api/bookings/${sentId}`, {
      token: thao,
      body: {
        date: '2026-10-30',
        makeup: null,
        shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(resSent.status, 200, resSent.text);

    const resFailed = await api(server, 'PATCH', `/api/bookings/${failedId}`, {
      token: thao,
      body: {
        date: '2026-10-30',
        makeup: null,
        shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(resFailed.status, 200, resFailed.text);

    // Historical sent and failed reminders stay completely untouched.
    const afterSent = (await server.pool.query('SELECT * FROM reminders WHERE id = $1', [oldSentRemId])).rows[0];
    const afterFailed = (await server.pool.query('SELECT * FROM reminders WHERE id = $1', [oldFailedRemId])).rows[0];
    assert.deepEqual(afterSent, beforeSent);
    assert.deepEqual(afterFailed, beforeFailed);

    // Each booking now has exactly 1 new pending reminder (id starts with rem-, distinct from old id, hours_before = 12).
    // due_at = shoot.from minus current settings.reminder_hours_before (12h, 07-reminders.md rules 1 & 3).
    const newSentPending = (
      await server.pool.query(`SELECT * FROM reminders WHERE booking_id = $1 AND email_status = 'pending'`, [sentId])
    ).rows;
    assert.equal(newSentPending.length, 1);
    assert.ok(newSentPending[0].id.startsWith('rem-'), newSentPending[0].id);
    assert.notEqual(newSentPending[0].id, oldSentRemId);
    assert.equal(newSentPending[0].email_sent_at, null);
    assert.equal(newSentPending[0].hours_before, 12);
    assert.equal(isoVn(newSentPending[0].due_at), '2026-10-30T02:00:00+07:00');
    assertReminderMessage(newSentPending[0].message, {
      bookingId: sentId,
      vnDate: '30/10/2026',
      times: ['14:00', '16:00'],
    });

    const newFailedPending = (
      await server.pool.query(`SELECT * FROM reminders WHERE booking_id = $1 AND email_status = 'pending'`, [failedId])
    ).rows;
    assert.equal(newFailedPending.length, 1);
    assert.ok(newFailedPending[0].id.startsWith('rem-'), newFailedPending[0].id);
    assert.notEqual(newFailedPending[0].id, oldFailedRemId);
    assert.equal(newFailedPending[0].email_sent_at, null);
    assert.equal(newFailedPending[0].hours_before, 12);
    assert.equal(isoVn(newFailedPending[0].due_at), '2026-10-29T22:00:00+07:00');
    assertReminderMessage(newFailedPending[0].message, {
      bookingId: failedId,
      vnDate: '30/10/2026',
      times: ['10:00', '12:00'],
    });
  } finally {
    await server.pool.query('UPDATE settings SET reminder_hours_before = 24 WHERE id = 1');
    await cleanupBookings(server.pool, [sentId, failedId]);
  }
});

test('R7-03 PATCH /api/bookings/:id promotes a deposit-paid Chờ cọc 30% booking to Đã đặt lịch with jobs/reminder, while unpaid stays Chờ cọc 30%', async () => {
  const paidId = 'GS-9404';
  const unpaidId = 'GS-9405';
  try {
    await insertBooking(server.pool, {
      id: paidId,
      date: '2026-10-24',
      makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
      shoot: { from: '09:00', to: '11:00', staffId: 'u-mai', roomId: 'r-a' },
      status: 'Chờ cọc 30%',
      depositStatus: 'paid',
      depositPaidAt: '2026-10-15T10:00:00+07:00',
    });
    await insertBooking(server.pool, {
      id: unpaidId,
      date: '2026-10-28',
      status: 'Chờ cọc 30%',
      depositStatus: 'unpaid',
      depositPaidAt: null,
    });

    // 1. Deposit-paid unheld booking moved to a free slot -> transitions to Đã đặt lịch and commits jobs/reminder/blocks.
    const promoted = await api(server, 'PATCH', `/api/bookings/${paidId}`, {
      token: thao,
      body: {
        date: '2026-10-31',
        makeup: { from: '09:00', to: '10:00', staffId: 'u-mai' },
        shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(promoted.status, 200, promoted.text);
    assert.equal(promoted.body.status, 'Đã đặt lịch');

    const dbPaid = (await server.pool.query('SELECT status FROM bookings WHERE id = $1', [paidId])).rows[0];
    assert.equal(dbPaid.status, 'Đã đặt lịch');

    const paidJobs = (
      await server.pool.query(
        'SELECT role, date, time_from, time_to, status FROM jobs WHERE booking_id = $1 ORDER BY role',
        [paidId],
      )
    ).rows;
    assert.deepEqual(paidJobs, [
      { role: 'edit', date: '2026-10-31', time_from: '12:00', time_to: '14:00', status: 'Chưa bắt đầu' },
      { role: 'makeup', date: '2026-10-31', time_from: '09:00', time_to: '10:00', status: 'Chưa bắt đầu' },
      { role: 'shoot', date: '2026-10-31', time_from: '10:00', time_to: '12:00', status: 'Chưa bắt đầu' },
    ]);

    // due_at = makeup.from (2026-10-31T09:00+07:00) minus 24h -> 2026-10-30T09:00:00+07:00 (07-reminders.md rule 1).
    const paidRems = (await server.pool.query('SELECT * FROM reminders WHERE booking_id = $1', [paidId])).rows;
    assert.equal(paidRems.length, 1);
    assert.equal(paidRems[0].email_status, 'pending');
    assert.equal(paidRems[0].hours_before, 24);
    assert.equal(isoVn(paidRems[0].due_at), '2026-10-30T09:00:00+07:00');
    assertReminderMessage(paidRems[0].message, {
      bookingId: paidId,
      vnDate: '31/10/2026',
      times: ['09:00', '10:00', '12:00'],
    });

    const sched = await api(server, 'GET', '/api/schedule?date=2026-10-31', { token: thao });
    assert.equal(
      sched.body.blocks.some((b) => b.bookingId === paidId && b.from === '10:00' && b.to === '12:00'),
      true,
    );

    // 2. Control: unpaid Chờ cọc 30% booking moved to a free slot stays Chờ cọc 30% with 0 jobs and 0 reminders.
    const stayed = await api(server, 'PATCH', `/api/bookings/${unpaidId}`, {
      token: thao,
      body: {
        date: '2026-10-31',
        makeup: null,
        shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(stayed.status, 200, stayed.text);
    assert.equal(stayed.body.status, 'Chờ cọc 30%');
    const unpaidJobs = (await server.pool.query('SELECT id FROM jobs WHERE booking_id = $1', [unpaidId])).rows;
    const unpaidRems = (await server.pool.query('SELECT id FROM reminders WHERE booking_id = $1', [unpaidId])).rows;
    assert.equal(unpaidJobs.length, 0);
    assert.equal(unpaidRems.length, 0);
  } finally {
    await cleanupBookings(server.pool, [paidId, unpaidId]);
  }
});

test('R7-04 PATCH /api/bookings/:id refuses clashes/opening-hours (including deposit-paid Chờ cọc 30% control) and ignores unheld bookings', async () => {
  const heldId = 'GS-9406';
  const paidRaceId = 'GS-9407';
  const unheldPeerId = 'GS-9408';
  try {
    await insertBooking(server.pool, { id: heldId, date: '2026-11-01', status: 'Đã đặt lịch', depositStatus: 'paid' });
    await insertBooking(server.pool, {
      id: paidRaceId,
      date: '2026-11-01',
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
      status: 'Chờ cọc 30%',
      depositStatus: 'paid',
    });
    await insertBooking(server.pool, {
      id: unheldPeerId,
      date: '2026-11-02',
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
      status: 'Chờ cọc 30%',
      depositStatus: 'unpaid',
      depositPaidAt: null,
    });

    // 1. Clash with held GS-1023 on 2026-10-24 -> 409 CONFLICT with conflicts and freeTime, full schedule unchanged.
    const scheduleCols =
      'SELECT date, makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id FROM bookings WHERE id = $1';
    const beforeHeld = (await server.pool.query(scheduleCols, [heldId])).rows[0];
    const clash = await api(server, 'PATCH', `/api/bookings/${heldId}`, {
      token: thao,
      body: {
        date: '2026-10-24',
        makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
        shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assertError(clash, 409, 'CONFLICT');
    assert.ok(clash.body.error.details?.conflicts?.some((c) => c.kind === 'staff'));
    assert.deepEqual(clash.body.error.details?.freeTime, {
      makeup: { from: '13:00', to: '14:00' },
      shoot: { from: '14:00', to: '16:00' },
    });
    const afterHeld1 = (await server.pool.query(scheduleCols, [heldId])).rows[0];
    assert.deepEqual(afterHeld1, beforeHeld);

    // 2. Outside opening hours on 2026-10-24 (which has held GS-1023) -> 409 hours-only, freeTime null.
    const hours = await api(server, 'PATCH', `/api/bookings/${heldId}`, {
      token: thao,
      body: {
        date: '2026-10-24',
        makeup: null,
        shoot: { from: '17:00', to: '19:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assertError(hours, 409, 'CONFLICT');
    assert.ok(hours.body.error.details?.conflicts?.length > 0);
    assert.ok(hours.body.error.details.conflicts.every((c) => c.kind === 'hours'));
    assert.equal(hours.body.error.details.freeTime, null);
    const afterHeld2 = (await server.pool.query(scheduleCols, [heldId])).rows[0];
    assert.deepEqual(afterHeld2, beforeHeld);

    // 3. Control for R7-03: deposit-paid Chờ cọc 30% booking moved into a clashing slot -> 409, stays Chờ cọc 30%,
    //    and creates zero jobs and zero reminders.
    const paidClash = await api(server, 'PATCH', `/api/bookings/${paidRaceId}`, {
      token: thao,
      body: {
        date: '2026-10-24',
        makeup: null,
        shoot: { from: '08:00', to: '10:00', staffId: 'u-mai', roomId: 'r-a' },
      },
    });
    assertError(paidClash, 409, 'CONFLICT');
    const dbPaidClash = (await server.pool.query('SELECT status, date FROM bookings WHERE id = $1', [paidRaceId]))
      .rows[0];
    assert.deepEqual(dbPaidClash, { status: 'Chờ cọc 30%', date: '2026-11-01' });
    assert.equal((await server.pool.query('SELECT id FROM jobs WHERE booking_id = $1', [paidRaceId])).rowCount, 0);
    assert.equal((await server.pool.query('SELECT id FROM reminders WHERE booking_id = $1', [paidRaceId])).rowCount, 0);

    // 3b. Unpaid Chờ cọc 30% booking moved into a clashing slot (GS-1023) -> 409 CONFLICT, full schedule unchanged
    //     (05-bookings.md: PATCH runs the clash check before applying any time, staff, or room change).
    const beforeUnpaid = (await server.pool.query(scheduleCols, [unheldPeerId])).rows[0];
    const unpaidClash = await api(server, 'PATCH', `/api/bookings/${unheldPeerId}`, {
      token: thao,
      body: {
        date: '2026-10-24',
        makeup: null,
        shoot: { from: '08:00', to: '10:00', staffId: 'u-mai', roomId: 'r-a' },
      },
    });
    assertError(unpaidClash, 409, 'CONFLICT');
    const afterUnpaid = (await server.pool.query(scheduleCols, [unheldPeerId])).rows[0];
    assert.deepEqual(afterUnpaid, beforeUnpaid);

    // 4. Overlapping an unheld Chờ cọc 30% booking -> 200 (unheld bookings do not hold slots).
    const ok = await api(server, 'PATCH', `/api/bookings/${heldId}`, {
      token: thao,
      body: {
        date: '2026-11-02',
        makeup: null,
        shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.body.date, '2026-11-02');
  } finally {
    await cleanupBookings(server.pool, [heldId, paidRaceId, unheldPeerId]);
  }
});

test('R7-05 PATCH /api/bookings/:id refuses rescheduling once shoot job is Đang làm or Hoàn thành, while non-schedule edits still succeed', async () => {
  const inProgressId = 'GS-9409';
  try {
    await insertBooking(server.pool, {
      id: inProgressId,
      date: '2026-11-03',
      status: 'Đã đặt lịch',
      depositStatus: 'paid',
    });
    await server.pool.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ('job-gs-9409-shoot', $1, 'u-tuan', 'shoot', '2026-11-03', '14:00', '16:00', 'Phòng B', 'Đang làm')`,
      [inProgressId],
    );

    // 1. Seeded GS-1022 has shoot job Hoàn thành -> 409 CONFLICT, date stays 2026-10-18.
    const doneShoot = await api(server, 'PATCH', '/api/bookings/GS-1022', {
      token: thao,
      body: { date: '2026-10-19' },
    });
    assertError(doneShoot, 409, 'CONFLICT');
    const db1022 = (await server.pool.query('SELECT date FROM bookings WHERE id = $1', ['GS-1022'])).rows[0];
    assert.equal(db1022.date, '2026-10-18');

    // 2. Shoot job Đang làm -> 409 CONFLICT on reschedule, date unchanged.
    const activeShoot = await api(server, 'PATCH', `/api/bookings/${inProgressId}`, {
      token: thao,
      body: { date: '2026-11-04' },
    });
    assertError(activeShoot, 409, 'CONFLICT');
    const dbActive = (await server.pool.query('SELECT date FROM bookings WHERE id = $1', [inProgressId])).rows[0];
    assert.equal(dbActive.date, '2026-11-03');

    // 3. Control: non-schedule edit (sessionType) on the same booking still succeeds (200).
    const labelOk = await api(server, 'PATCH', `/api/bookings/${inProgressId}`, {
      token: thao,
      body: { sessionType: 'Đổi nhãn' },
    });
    assert.equal(labelOk.status, 200, labelOk.text);
    const dbLabel = (await server.pool.query('SELECT session_type FROM bookings WHERE id = $1', [inProgressId]))
      .rows[0];
    assert.equal(dbLabel.session_type, 'Đổi nhãn');
  } finally {
    await cleanupBookings(server.pool, [inProgressId]);
  }
});

test('R7-06 PATCH /api/bookings/:id blocks rescheduling while an active pending deposit payment exists (stating HH:MM) and allows it once expired', async () => {
  const id = 'GS-9410';
  const payId = 'pay-w4-r7-06';
  try {
    // Booking in Chờ cọc 30% (unpaid) with an active pending 'deposit' payment.
    await insertBooking(server.pool, {
      id,
      date: '2026-11-03',
      status: 'Chờ cọc 30%',
      depositStatus: 'unpaid',
      depositPaidAt: null,
    });
    const createdAt = new Date(Math.floor(Date.now() / 1000) * 1000);
    const expiresAt = new Date(createdAt.getTime() + 10 * 60_000);
    const expectedHhMm = isoVn(expiresAt).slice(11, 16);

    await server.pool.query(
      `INSERT INTO payments (id, booking_id, customer_id, kind, amount, status, created_at, expires_at)
       VALUES ($1, $2, 'u-linh', 'deposit', 540000, 'pending', $3, $4)`,
      [payId, id, createdAt, expiresAt],
    );

    // 1. Active pending deposit payment -> 409 CONFLICT stating HH:MM expiry, DB unchanged.
    const blocked = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: { date: '2026-11-04' },
    });
    assertError(blocked, 409, 'CONFLICT');
    assert.ok(
      blocked.body.error.message.includes(expectedHhMm),
      `expected 409 message to state HH:MM expiry ${expectedHhMm}, got: ${blocked.body.error.message}`,
    );
    const dbBlocked = (await server.pool.query('SELECT date FROM bookings WHERE id = $1', [id])).rows[0];
    assert.equal(dbBlocked.date, '2026-11-03');
    const payStillPending = (await server.pool.query('SELECT status FROM payments WHERE id = $1', [payId])).rows[0];
    assert.equal(payStillPending.status, 'pending');

    // 2. Expired pending payment -> allowed; expires to 'failed' per 06-payments.md rule 6 & Issue #47 real-clock decision.
    await server.pool.query('UPDATE payments SET expires_at = $2 WHERE id = $1', [
      payId,
      new Date(Date.now() - 60_000),
    ]);
    const ok = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: { date: '2026-11-04' },
    });
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.body.date, '2026-11-04');
    const dbOk = (await server.pool.query('SELECT date FROM bookings WHERE id = $1', [id])).rows[0];
    assert.equal(dbOk.date, '2026-11-04');
    const payAfter = (await server.pool.query('SELECT status FROM payments WHERE id = $1', [payId])).rows[0];
    assert.equal(payAfter.status, 'failed');
  } finally {
    await cleanupBookings(server.pool, [id]);
  }
});

test('CONC-05-02 two simultaneous PATCH reschedules into the same slot yield 1x200 and 1x409 without double-booking (5 rounds)', async () => {
  const allIds = [];
  try {
    for (let i = 0; i < 5; i += 1) {
      const aId = `GS-942${i * 2}`;
      const bId = `GS-942${i * 2 + 1}`;
      allIds.push(aId, bId);
      const targetDate = `2026-11-0${5 + i}`;
      await insertBooking(server.pool, {
        id: aId,
        date: `2026-11-1${i}`,
        shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
        status: 'Đã đặt lịch',
        depositStatus: 'paid',
      });
      await insertBooking(server.pool, {
        id: bId,
        date: `2026-11-2${i}`,
        shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
        status: 'Đã đặt lịch',
        depositStatus: 'paid',
      });

      const targetBody = {
        date: targetDate,
        makeup: null,
        shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
      };
      const [resA, resB] = await Promise.all([
        api(server, 'PATCH', `/api/bookings/${aId}`, { token: thao, body: targetBody }),
        api(server, 'PATCH', `/api/bookings/${bId}`, { token: thao, body: targetBody }),
      ]);

      assert.notEqual(resA.status, 500, `round ${i + 1} A: ${resA.text}`);
      assert.notEqual(resB.status, 500, `round ${i + 1} B: ${resB.text}`);
      const statuses = [resA.status, resB.status].sort((x, y) => x - y);
      assert.deepEqual(statuses, [200, 409], `round ${i + 1}: expected [200, 409], got ${JSON.stringify(statuses)}`);
      const loser = resA.status === 409 ? resA : resB;
      assertError(loser, 409, 'CONFLICT');

      const heldOnTarget = (
        await server.pool.query(
          `SELECT id FROM bookings WHERE id = ANY($1::text[]) AND date = $2 AND shoot_from = '14:00' AND shoot_to = '16:00'`,
          [[aId, bId], targetDate],
        )
      ).rows;
      assert.equal(heldOnTarget.length, 1, `round ${i + 1}: expected exactly 1 booking on ${targetDate}`);
    }
  } finally {
    await cleanupBookings(server.pool, allIds);
  }
});

// Smoke test only (verifies no 500 under concurrent PATCH + deposit; does not prove FOR UPDATE locking on its own,
// because an unlocked race returning PATCH 200 + payment 201 is indistinguishable from PATCH running first).
// Locking is proven deterministically in CONC-05-03b below.
test('CONC-05-03 (smoke) simultaneous PATCH reschedule and POST /api/payments deposit never return 500 (5 rounds)', async () => {
  const ids = ['GS-9430', 'GS-9431', 'GS-9432', 'GS-9433', 'GS-9434'];
  try {
    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      const oldDate = `2026-11-1${i}`;
      const newDate = `2026-11-2${i}`;
      await insertBooking(server.pool, {
        id,
        customerId: 'u-linh',
        date: oldDate,
        makeup: null,
        shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
        status: 'Chờ cọc 30%',
        depositStatus: 'unpaid',
        depositPaidAt: null,
      });

      const [patchRes, payRes] = await Promise.all([
        api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body: { date: newDate } }),
        api(server, 'POST', '/api/payments', { token: linh, body: { bookingId: id, kind: 'deposit' } }),
      ]);

      assert.notEqual(patchRes.status, 500, `round ${i + 1} PATCH: ${patchRes.text}`);
      assert.notEqual(payRes.status, 500, `round ${i + 1} POST payment: ${payRes.text}`);
      assert.equal(payRes.status, 201, `round ${i + 1} POST payment: ${payRes.text}`);

      const dbBooking = (await server.pool.query('SELECT date FROM bookings WHERE id = $1', [id])).rows[0];
      if (patchRes.status === 200) {
        assert.equal(dbBooking.date, newDate);
      } else {
        assertError(patchRes, 409, 'CONFLICT');
        assert.equal(dbBooking.date, oldDate);
      }
    }
  } finally {
    await cleanupBookings(server.pool, ids);
  }
});

// Deterministic lock test: holds FOR UPDATE on the booking, inserts an active pending payment in the same uncommitted
// transaction, fires PATCH { date }, waits via pg_stat_activity (no sleep) until PATCH blocks on Lock (or settles early
// if unlocked), then COMMITs. Code locking FOR UPDATE before checking pending sees the committed payment -> 409; code
// without FOR UPDATE reads "no pending" early and returns 200 (red).
test('CONC-05-03b PATCH reschedule waits for FOR UPDATE lock on booking before checking active pending payment', async () => {
  const id = 'GS-9435';
  const payId = 'pay-w4-conc-03b';
  const oldDate = '2026-11-16';
  const newDate = '2026-11-26';
  let lockClient;
  let txOpen = false;
  try {
    await insertBooking(server.pool, {
      id,
      customerId: 'u-linh',
      date: oldDate,
      makeup: null,
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
      status: 'Chờ cọc 30%',
      depositStatus: 'unpaid',
      depositPaidAt: null,
    });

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

    let patchSettled = false;
    const patchPromise = api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: { date: newDate },
    });
    patchPromise.finally(() => {
      patchSettled = true;
    });

    // Poll pg_stat_activity (no sleep) until PATCH is blocked on Lock or settles early (unlocked code).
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
    const dbAfter = (await server.pool.query('SELECT date FROM bookings WHERE id = $1', [id])).rows[0];
    assert.equal(dbAfter.date, oldDate);
  } finally {
    if (lockClient) {
      if (txOpen) await lockClient.query('ROLLBACK').catch(() => {});
      lockClient.release();
    }
    await cleanupBookings(server.pool, [id]);
  }
});
