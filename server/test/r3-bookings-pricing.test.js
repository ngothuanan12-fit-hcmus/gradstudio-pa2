// R3 (Wave 3 — Pricing & People): PATCH /api/bookings/:id pricing/people/sessionType/extras, Q4, CONC-05-05,
// plus Wave 2 follow-up (POST /api/bookings shootStaffId: null -> 400).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { isoVn } from '../src/moment.js';
import { api, assertError, login, startServer } from './helpers.js';

// Seed price facts (server/src/db/seed-data/services.json lines 10–13 and 28–31, mock/routes/bookings.mjs line 70):
// - ky-yeu-lop: 350,000 VND / người -> 20 people = 7,000,000 (deposit 2,100,000, remainder 4,900,000);
//   25 people = 8,750,000 (deposit 2,625,000, remainder 6,125,000), label "Gói Kỷ yếu lớp (25 người)".
// - tot-nghiep-premium: 1,800,000 VND / gói -> deposit 540,000, remainder 1,260,000 regardless of people.
const KY_YEU_UNIT_PRICE = 350_000;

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
    serviceId = 'ky-yeu',
    packageId = 'ky-yeu-lop',
    sessionType = 'Kỷ yếu lớp',
    people = 20,
    extras = [],
    date = '2026-10-28',
    makeup = null,
    shoot = { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    editStaffId = 'u-tuan',
    status = 'Chờ cọc 30%',
    depositStatus = 'unpaid',
    depositPaidAt = null,
  },
) {
  await pool.query(
    `INSERT INTO bookings (
       id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
       makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id,
       status, deposit_status, deposit_paid_at, remainder_status
     )
     VALUES ($1, NULL, $2, 'u-thao', $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 'unpaid')`,
    [
      id,
      customerId,
      serviceId,
      packageId,
      sessionType,
      people,
      JSON.stringify(extras),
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

async function countJobsAndReminders(pool) {
  const { rows } = await pool.query(
    `SELECT (SELECT count(*) FROM jobs)::int AS jobs, (SELECT count(*) FROM reminders)::int AS reminders`,
  );
  return rows[0];
}

function assertFieldError(res, key) {
  assertError(res, 400, 'VALIDATION_ERROR');
  assert.equal(typeof res.body.error.fields?.[key], 'string', `missing field error for ${key}: ${res.text}`);
  assert.ok(res.body.error.fields[key].length > 0, `empty field error for ${key}: ${res.text}`);
}

test('R2-08 POST /api/bookings refuses shootStaffId: null (string only per 05-bookings.md)', async () => {
  const convId = 'c-w3-shoot-null';
  try {
    await server.pool.query(
      `INSERT INTO conversations (id, customer_id, status, booking_id) VALUES ($1, 'u-linh', 'Đã chốt lịch', NULL)`,
      [convId],
    );
    await server.pool.query(
      `INSERT INTO proposals (id, conversation_id, date, makeup, shoot, status)
       VALUES ($1, $2, '2026-10-28', NULL, $3::jsonb, 'agreed')`,
      [`p-${convId}`, convId, JSON.stringify({ from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' })],
    );
    const beforePost = (await server.pool.query('SELECT count(*)::int AS n FROM bookings')).rows[0].n;
    const nullShoot = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convId,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        shootStaffId: null,
        editStaffId: 'u-tuan',
      },
    });
    assertFieldError(nullShoot, 'shootStaffId');
    const afterPost = (await server.pool.query('SELECT count(*)::int AS n FROM bookings')).rows[0].n;
    assert.equal(afterPost, beforePost);
  } finally {
    await server.pool.query('DELETE FROM bookings WHERE conversation_id = $1', [convId]);
    await server.pool.query('DELETE FROM conversations WHERE id = $1', [convId]);
  }
});

test('R3-01 PATCH /api/bookings/:id recomputes pricing for per-person packages and keeps per-package pricing fixed', async () => {
  const perPersonId = 'GS-9301';
  const perPackageId = 'GS-9302';
  try {
    await insertBooking(server.pool, {
      id: perPersonId,
      serviceId: 'ky-yeu',
      packageId: 'ky-yeu-lop',
      sessionType: 'Kỷ yếu lớp',
      people: 20,
    });
    await insertBooking(server.pool, {
      id: perPackageId,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      sessionType: 'Tốt nghiệp cá nhân',
      people: 1,
    });
    const beforeCounts = await countJobsAndReminders(server.pool);

    // Per-person package (ky-yeu-lop, 350,000 VND/người): 20 -> 25 people.
    const up = await api(server, 'PATCH', `/api/bookings/${perPersonId}`, {
      token: thao,
      body: { people: 25 },
    });
    assert.equal(up.status, 200, up.text);
    assert.equal(up.body.people, 25);
    assert.equal(up.body.status, 'Chờ cọc 30%');
    // 350,000 * 25 = 8,750,000; deposit = round(8,750,000 * 0.3) = 2,625,000; remainder = 6,125,000.
    assert.deepEqual(up.body.pricing, {
      items: [{ label: 'Gói Kỷ yếu lớp (25 người)', amount: 8_750_000 }],
      total: 8_750_000,
      deposit: 2_625_000,
      remainder: 6_125_000,
    });

    const dbPerPerson = await server.pool.query('SELECT people, status FROM bookings WHERE id = $1', [perPersonId]);
    assert.deepEqual(dbPerPerson.rows[0], { people: 25, status: 'Chờ cọc 30%' });

    // Per-package (tot-nghiep-premium, 1,800,000 VND/gói): 1 -> 2 people, pricing stays fixed.
    const fixed = await api(server, 'PATCH', `/api/bookings/${perPackageId}`, {
      token: thao,
      body: { people: 2 },
    });
    assert.equal(fixed.status, 200, fixed.text);
    assert.equal(fixed.body.people, 2);
    assert.deepEqual(fixed.body.pricing, {
      items: [{ label: 'Gói Tốt nghiệp Premium', amount: 1_800_000 }],
      total: 1_800_000,
      deposit: 540_000,
      remainder: 1_260_000,
    });

    const dbPerPackage = await server.pool.query('SELECT people, status FROM bookings WHERE id = $1', [perPackageId]);
    assert.deepEqual(dbPerPackage.rows[0], { people: 2, status: 'Chờ cọc 30%' });
    assert.deepEqual(await countJobsAndReminders(server.pool), beforeCounts);
  } finally {
    await cleanupBookings(server.pool, [perPersonId, perPackageId]);
  }
});

test('R3-02 PATCH /api/bookings/:id refuses people edits after deposit is paid and refuses all edits on completed/cancelled bookings', async () => {
  const paidRaceId = 'GS-9303';
  const cancelledId = 'GS-9304';
  try {
    // Post-R4 concurrent deposit race state: Chờ cọc 30% with depositStatus already paid.
    await insertBooking(server.pool, {
      id: paidRaceId,
      people: 10,
      status: 'Chờ cọc 30%',
      depositStatus: 'paid',
      depositPaidAt: '2026-10-15T09:00:00+07:00',
    });
    await insertBooking(server.pool, {
      id: cancelledId,
      people: 10,
      status: 'Đã hủy',
      depositStatus: 'unpaid',
    });

    // 1. Seeded GS-1023 (Đã đặt lịch, depositStatus paid) -> 409 CONFLICT, people stays 20.
    const held = await api(server, 'PATCH', '/api/bookings/GS-1023', {
      token: thao,
      body: { people: 22 },
    });
    assertError(held, 409, 'CONFLICT');
    const db1023 = await server.pool.query('SELECT people FROM bookings WHERE id = $1', ['GS-1023']);
    assert.equal(db1023.rows[0].people, 20);

    // 2. Chờ cọc 30% with depositStatus paid -> 409 CONFLICT, people stays 10.
    const race = await api(server, 'PATCH', `/api/bookings/${paidRaceId}`, {
      token: thao,
      body: { people: 12 },
    });
    assertError(race, 409, 'CONFLICT');
    const dbRace = await server.pool.query('SELECT people FROM bookings WHERE id = $1', [paidRaceId]);
    assert.equal(dbRace.rows[0].people, 10);

    // 3. Completed (GS-1021) and cancelled bookings -> 409 CONFLICT on any edit, DB unchanged.
    const done = await api(server, 'PATCH', '/api/bookings/GS-1021', {
      token: thao,
      body: { sessionType: 'Tốt nghiệp' },
    });
    assertError(done, 409, 'CONFLICT');
    const db1021 = await server.pool.query('SELECT session_type, people FROM bookings WHERE id = $1', ['GS-1021']);
    assert.deepEqual(db1021.rows[0], { session_type: 'Tốt nghiệp cá nhân', people: 1 });

    const cancelled = await api(server, 'PATCH', `/api/bookings/${cancelledId}`, {
      token: thao,
      body: { sessionType: 'Đổi tên' },
    });
    assertError(cancelled, 409, 'CONFLICT');
    const dbCancelled = await server.pool.query('SELECT session_type, people FROM bookings WHERE id = $1', [
      cancelledId,
    ]);
    assert.deepEqual(dbCancelled.rows[0], { session_type: 'Kỷ yếu lớp', people: 10 });
  } finally {
    await cleanupBookings(server.pool, [paidRaceId, cancelledId]);
  }
});

test('R3-03 PATCH /api/bookings/:id updates sessionType and extras on held bookings without changing pricing, reminders, or jobs', async () => {
  const heldId = 'GS-9305';
  try {
    await insertBooking(server.pool, {
      id: heldId,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      sessionType: 'Tốt nghiệp cá nhân',
      people: 1,
      extras: [{ extraId: 'makeup', modelId: null, size: null, quantity: 1 }],
      date: '2026-10-29',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
      status: 'Đã đặt lịch',
      depositStatus: 'paid',
      depositPaidAt: '2026-10-15T10:00:00+07:00',
    });
    await server.pool.query(
      `INSERT INTO reminders (id, booking_id, customer_id, due_at, hours_before, channels, email_status, message)
       VALUES ($1, $2, 'u-linh', '2026-10-28T13:00:00+07:00', 24, ARRAY['inApp','email'], 'pending', $3)`,
      [`rem-${heldId.toLowerCase()}`, heldId, `Nhắc lịch ${heldId} ngày 29/10/2026: chụp 14:00–16:00 với Tuấn.`],
    );
    await server.pool.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ($1, $2, 'u-tuan', 'shoot', '2026-10-29', '14:00', '16:00', 'Phòng B', 'Chưa bắt đầu'),
              ($3, $2, 'u-tuan', 'edit', '2026-10-29', '16:00', '18:00', NULL, 'Chưa bắt đầu')`,
      [`job-${heldId.toLowerCase()}-shoot`, heldId, `job-${heldId.toLowerCase()}-edit`],
    );

    // Snapshot full reminders and jobs rows before edit (07-reminders.md rule 3: sessionType/extras edits keep reminders intact).
    const beforeReminders = (
      await server.pool.query(
        'SELECT id, due_at, hours_before, email_status, message FROM reminders WHERE booking_id = $1 ORDER BY id',
        [heldId],
      )
    ).rows;
    const beforeJobs = (
      await server.pool.query(
        'SELECT id, staff_id, role, date, time_from, time_to, room_name, status FROM jobs WHERE booking_id = $1 ORDER BY id',
        [heldId],
      )
    ).rows;

    const updated = await api(server, 'PATCH', `/api/bookings/${heldId}`, {
      token: thao,
      body: {
        sessionType: '  Tốt nghiệp nhóm  ',
        extras: [{ extraId: 'makeup' }, { extraId: 'trang-phuc', modelId: 'ao-cu-nhan', size: 'XL', quantity: 2 }],
      },
    });
    assert.equal(updated.status, 200, updated.text);
    assert.equal(updated.body.sessionType, 'Tốt nghiệp nhóm');
    assert.deepEqual(updated.body.extras, [
      { extraId: 'makeup', name: 'Makeup', modelId: null, modelName: null, size: null, quantity: 1 },
      {
        extraId: 'trang-phuc',
        name: 'Thuê trang phục',
        modelId: 'ao-cu-nhan',
        modelName: 'Áo cử nhân',
        size: 'XL',
        quantity: 2,
      },
    ]);
    // Extras add no price (05-bookings.md rule 2).
    assert.deepEqual(updated.body.pricing, {
      items: [{ label: 'Gói Tốt nghiệp Premium', amount: 1_800_000 }],
      total: 1_800_000,
      deposit: 540_000,
      remainder: 1_260_000,
    });

    const cleared = await api(server, 'PATCH', `/api/bookings/${heldId}`, {
      token: thao,
      body: { extras: [] },
    });
    assert.equal(cleared.status, 200, cleared.text);
    assert.deepEqual(cleared.body.extras, []);

    const dbRow = await server.pool.query('SELECT session_type, extras, people, status FROM bookings WHERE id = $1', [
      heldId,
    ]);
    assert.deepEqual(dbRow.rows[0], {
      session_type: 'Tốt nghiệp nhóm',
      extras: [],
      people: 1,
      status: 'Đã đặt lịch',
    });

    const afterReminders = (
      await server.pool.query(
        'SELECT id, due_at, hours_before, email_status, message FROM reminders WHERE booking_id = $1 ORDER BY id',
        [heldId],
      )
    ).rows;
    const afterJobs = (
      await server.pool.query(
        'SELECT id, staff_id, role, date, time_from, time_to, room_name, status FROM jobs WHERE booking_id = $1 ORDER BY id',
        [heldId],
      )
    ).rows;
    assert.deepEqual(afterReminders, beforeReminders);
    assert.deepEqual(afterJobs, beforeJobs);
  } finally {
    await cleanupBookings(server.pool, [heldId]);
  }
});

test('R3-04 PATCH /api/bookings/:id ignores locked service/package/price fields and refuses empty or locked-only bodies', async () => {
  const id = 'GS-9306';
  try {
    await insertBooking(server.pool, {
      id,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      sessionType: 'Tốt nghiệp cá nhân',
      people: 1,
    });

    // 1. Locked/fake fields alongside a valid field -> 200, only sessionType changes.
    const mixed = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: {
        sessionType: 'Đổi tên',
        serviceId: 'ky-yeu',
        packageId: 'ky-yeu-lop',
        pricing: { total: 1, deposit: 0, remainder: 1 },
        total: 1,
        deposit: 0,
        remainder: 1,
        price: 1,
      },
    });
    assert.equal(mixed.status, 200, mixed.text);
    assert.equal(mixed.body.sessionType, 'Đổi tên');
    assert.equal(mixed.body.serviceId, 'tot-nghiep');
    assert.equal(mixed.body.packageId, 'tot-nghiep-premium');
    assert.equal(mixed.body.pricing.total, 1_800_000);
    assert.equal(mixed.body.pricing.deposit, 540_000);

    const dbRow = await server.pool.query('SELECT service_id, package_id, session_type FROM bookings WHERE id = $1', [
      id,
    ]);
    assert.deepEqual(dbRow.rows[0], {
      service_id: 'tot-nghiep',
      package_id: 'tot-nghiep-premium',
      session_type: 'Đổi tên',
    });

    // 2. Empty body or locked/unknown-only body -> 400 VALIDATION_ERROR with empty fields {}.
    for (const body of [{}, { serviceId: 'ky-yeu', packageId: 'ky-yeu-lop', total: 1 }]) {
      const res = await api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body });
      assertError(res, 400, 'VALIDATION_ERROR');
      assert.deepEqual(res.body.error.fields, {});
    }
  } finally {
    await cleanupBookings(server.pool, [id]);
  }
});

test('R3-05 PATCH /api/bookings/:id enforces 404 and both ends of every field limit', async () => {
  const id = 'GS-9307';
  try {
    await insertBooking(server.pool, { id, people: 5 });

    // 1. Unknown booking -> 404 NOT_FOUND.
    const missing = await api(server, 'PATCH', '/api/bookings/GS-9999', {
      token: thao,
      body: { people: 2 },
    });
    assertError(missing, 404, 'NOT_FOUND');

    // 2. people bounds: invalid -> 400 fields.people; 1 and 200 -> 200.
    for (const people of [0, 201, 1.5, '2', null]) {
      const res = await api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body: { people } });
      assertFieldError(res, 'people');
    }
    const dbAfterBadPeople = await server.pool.query('SELECT people FROM bookings WHERE id = $1', [id]);
    assert.equal(dbAfterBadPeople.rows[0].people, 5);

    for (const people of [1, 200]) {
      const ok = await api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body: { people } });
      assert.equal(ok.status, 200, ok.text);
      assert.equal(ok.body.people, people);
      const dbOk = await server.pool.query('SELECT people FROM bookings WHERE id = $1', [id]);
      assert.equal(dbOk.rows[0].people, people);
    }

    // 3. sessionType bounds: invalid -> 400 fields.sessionType; 1 and 100 chars -> 200.
    for (const sessionType of ['', '   ', 'a'.repeat(101), 123, null]) {
      const res = await api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body: { sessionType } });
      assertFieldError(res, 'sessionType');
    }
    for (const sessionType of ['A', 'b'.repeat(100)]) {
      const ok = await api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body: { sessionType } });
      assert.equal(ok.status, 200, ok.text);
      assert.equal(ok.body.sessionType, sessionType);
    }

    // 4. extras bounds: invalid -> 400 fields.extras; quantity 1 and 200 -> 200.
    const badExtras = [
      'makeup',
      null,
      [{ extraId: 'unknown' }],
      [{ extraId: 'trang-phuc' }],
      [{ extraId: 'trang-phuc', modelId: 'ao-dai-trang', size: 'XL', quantity: 1 }],
      [{ extraId: 'makeup', quantity: 0 }],
      [{ extraId: 'makeup', quantity: 201 }],
      [{ extraId: 'makeup', quantity: 1.5 }],
    ];
    for (const extras of badExtras) {
      const res = await api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body: { extras } });
      assertFieldError(res, 'extras');
    }
    for (const quantity of [1, 200]) {
      const ok = await api(server, 'PATCH', `/api/bookings/${id}`, {
        token: thao,
        body: { extras: [{ extraId: 'makeup', quantity }] },
      });
      assert.equal(ok.status, 200, ok.text);
      assert.equal(ok.body.extras[0].quantity, quantity);
    }
  } finally {
    await cleanupBookings(server.pool, [id]);
  }
});

test('R3-Q4 PATCH /api/bookings/:id blocks people during an active pending payment (stating HH:MM) and allows it once expired', async () => {
  const id = 'GS-9308';
  const payId = 'pay-w3-q4';
  try {
    await insertBooking(server.pool, {
      id,
      serviceId: 'ky-yeu',
      packageId: 'ky-yeu-lop',
      people: 20,
      status: 'Chờ cọc 30%',
      depositStatus: 'unpaid',
    });

    const createdAt = new Date(Math.floor(Date.now() / 1000) * 1000);
    const expiresAt = new Date(createdAt.getTime() + 10 * 60_000);
    const expectedHhMm = isoVn(expiresAt).slice(11, 16);

    await server.pool.query(
      `INSERT INTO payments (id, booking_id, customer_id, kind, amount, status, created_at, expires_at)
       VALUES ($1, $2, 'u-linh', 'deposit', 2100000, 'pending', $3, $4)`,
      [payId, id, createdAt, expiresAt],
    );

    // 1. Active pending payment -> changing people is refused with 409 CONFLICT stating HH:MM expiry (05-bookings.md Q4).
    const blocked = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: { people: 25 },
    });
    assertError(blocked, 409, 'CONFLICT');
    assert.ok(
      blocked.body.error.message.includes(expectedHhMm),
      `expected 409 message to state HH:MM expiry ${expectedHhMm}, got: ${blocked.body.error.message}`,
    );

    const dbBlocked = await server.pool.query('SELECT people FROM bookings WHERE id = $1', [id]);
    assert.equal(dbBlocked.rows[0].people, 20);
    const payStillPending = await server.pool.query('SELECT status FROM payments WHERE id = $1', [payId]);
    assert.equal(payStillPending.rows[0].status, 'pending');

    // 2. Non-people / non-schedule edit (sessionType) still succeeds while pending payment is active.
    const labelOk = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: { sessionType: 'Kỷ yếu lớp A1' },
    });
    assert.equal(labelOk.status, 200, labelOk.text);
    assert.equal(labelOk.body.sessionType, 'Kỷ yếu lớp A1');

    // 3. Move expires_at into the past -> expired pending payment no longer blocks people edit.
    // Based on 06-payments.md rule 6 and Issue #47 real-clock decision, PATCH calls expirePayments() so the
    // expired pending row transitions to 'failed'.
    const pastExpiry = new Date(Date.now() - 60_000);
    await server.pool.query('UPDATE payments SET expires_at = $2 WHERE id = $1', [payId, pastExpiry]);

    const unblocked = await api(server, 'PATCH', `/api/bookings/${id}`, {
      token: thao,
      body: { people: 25 },
    });
    assert.equal(unblocked.status, 200, unblocked.text);
    assert.equal(unblocked.body.people, 25);
    assert.equal(unblocked.body.pricing.total, 8_750_000);
    assert.equal(unblocked.body.pricing.deposit, 2_625_000);

    const dbUnblocked = await server.pool.query('SELECT people FROM bookings WHERE id = $1', [id]);
    assert.equal(dbUnblocked.rows[0].people, 25);
    const payAfter = await server.pool.query('SELECT status FROM payments WHERE id = $1', [payId]);
    assert.equal(payAfter.rows[0].status, 'failed');
  } finally {
    await cleanupBookings(server.pool, [id]);
  }
});

test('CONC-05-05 simultaneous PATCH people and POST /api/payments deposit never diverge or return 500 (5 rounds)', async () => {
  const ids = ['GS-9309', 'GS-9310', 'GS-9311', 'GS-9312', 'GS-9313'];
  try {
    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      await insertBooking(server.pool, {
        id,
        customerId: 'u-linh',
        serviceId: 'ky-yeu',
        packageId: 'ky-yeu-lop',
        people: 20,
        date: `2026-11-0${i + 1}`,
        makeup: null,
        shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
        status: 'Chờ cọc 30%',
        depositStatus: 'unpaid',
      });

      const [patchRes, payRes] = await Promise.all([
        api(server, 'PATCH', `/api/bookings/${id}`, { token: thao, body: { people: 25 } }),
        api(server, 'POST', '/api/payments', { token: linh, body: { bookingId: id, kind: 'deposit' } }),
      ]);

      assert.notEqual(patchRes.status, 500, `round ${i + 1} PATCH: ${patchRes.text}`);
      assert.notEqual(payRes.status, 500, `round ${i + 1} POST payment: ${payRes.text}`);
      assert.equal(payRes.status, 201, `round ${i + 1} POST payment: ${payRes.text}`);

      const dbBooking = (await server.pool.query('SELECT people FROM bookings WHERE id = $1', [id])).rows[0];
      const dbPayments = (
        await server.pool.query(`SELECT amount, status FROM payments WHERE booking_id = $1 AND kind = 'deposit'`, [id])
      ).rows;
      assert.equal(dbPayments.length, 1);
      assert.equal(dbPayments[0].status, 'pending');

      if (patchRes.status === 200) {
        // PATCH committed first -> payment must charge 30% of 25 people (2,625,000 VND).
        assert.equal(dbBooking.people, 25);
        assert.equal(payRes.body.amount, 2_625_000);
      } else {
        // Deposit payment committed first -> PATCH must be refused with 409 CONFLICT and payment charges 20 people (2,100,000 VND).
        assertError(patchRes, 409, 'CONFLICT');
        assert.equal(dbBooking.people, 20);
        assert.equal(payRes.body.amount, 2_100_000);
      }

      // Core Q4 invariant: pending deposit amount MUST always match 30% of the stored people count.
      const expectedDeposit = Math.round(KY_YEU_UNIT_PRICE * dbBooking.people * 0.3);
      assert.equal(dbPayments[0].amount, expectedDeposit);
    }
  } finally {
    await cleanupBookings(server.pool, ids);
  }
});
