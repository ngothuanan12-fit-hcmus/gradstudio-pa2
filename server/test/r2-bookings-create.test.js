// R2 (Wave 2 — Create): POST /api/bookings rules, defaults/extras, boundary validation, and CONC-05-01.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

const BOOKING_KEYS = [
  'id',
  'conversationId',
  'customer',
  'admin',
  'serviceId',
  'serviceName',
  'packageId',
  'packageName',
  'durationMinutes',
  'editedPhotos',
  'sessionType',
  'people',
  'extras',
  'date',
  'makeup',
  'shoot',
  'edit',
  'status',
  'pricing',
  'payment',
  'fileLink',
].sort();

const DEFAULT_PROPOSAL = {
  date: '2026-10-24',
  makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
  shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
};

const bookingNum = (id) => {
  const m = /^GS-(\d+)$/.exec(id);
  assert.ok(m, `unexpected booking id format: ${id}`);
  return Number(m[1]);
};

let server;
let thao;
let linh;
let lastBookingNum = 1023;

before(async () => {
  server = await startServer();
  thao = await login(server, 'thao');
  linh = await login(server, 'linh');
});

after(async () => {
  await server.close();
});

async function sizes() {
  const { rows } = await server.pool.query(
    `SELECT (SELECT count(*) FROM bookings)::int AS bookings,
            (SELECT count(*) FROM jobs)::int AS jobs,
            (SELECT count(*) FROM reminders)::int AS reminders`,
  );
  return rows[0];
}

// Inserts an agreed conversation + proposal directly into DB (never modifies seed.js, NEVER 16).
async function insertAgreedConv(pool, convId, proposal = DEFAULT_PROPOSAL, customerId = 'u-linh') {
  const propId = `p-${convId}`;
  await pool.query(
    `INSERT INTO conversations (id, customer_id, status, booking_id) VALUES ($1, $2, 'Đã chốt lịch', NULL)`,
    [convId, customerId],
  );
  await pool.query(
    `INSERT INTO proposals (id, conversation_id, date, makeup, shoot, status)
     VALUES ($1, $2, $3, $4, $5, 'agreed')`,
    [
      propId,
      convId,
      proposal.date,
      proposal.makeup ? JSON.stringify(proposal.makeup) : null,
      JSON.stringify(proposal.shoot),
    ],
  );
}

async function cleanupConvs(pool, convIds) {
  await pool.query(`DELETE FROM bookings WHERE conversation_id = ANY($1::text[])`, [convIds]);
  await pool.query(`DELETE FROM conversations WHERE id = ANY($1::text[])`, [convIds]);
}

function assertFieldError(res, keys) {
  assertError(res, 400, 'VALIDATION_ERROR');
  for (const key of keys) {
    assert.equal(typeof res.body.error.fields?.[key], 'string', `missing field error for ${key}: ${res.text}`);
    assert.ok(res.body.error.fields[key].length > 0, `empty field error for ${key}: ${res.text}`);
  }
}

// R2-01 MUST run first in this file so booking_number starts cleanly at 1024 -> GS-1024.
test('R2-01 POST /api/bookings creates GS-1024 from agreed conversation in Chờ cọc 30% without holding slot', async () => {
  const convId = 'c-w2-01';
  const beforeSizes = await sizes();
  const schedBefore = await api(server, 'GET', '/api/schedule?date=2026-10-24', { token: thao });
  assert.equal(schedBefore.status, 200, schedBefore.text);

  try {
    await insertAgreedConv(server.pool, convId, DEFAULT_PROPOSAL);

    const res = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convId,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        sessionType: 'Tốt nghiệp cá nhân',
        people: 1,
        makeupStaffId: 'u-mai',
        shootStaffId: 'u-tuan',
        editStaffId: 'u-tuan',
        extras: [{ extraId: 'makeup' }],
      },
    });
    assert.equal(res.status, 201, res.text);
    assert.deepEqual(Object.keys(res.body).sort(), BOOKING_KEYS);
    assert.equal(res.body.id, 'GS-1024');
    lastBookingNum = bookingNum(res.body.id);

    // Pricing hand-calculated from seed-data/services.json lines 28–33: tot-nghiep-premium = 1800000, priceUnit null.
    assert.deepEqual(res.body, {
      id: 'GS-1024',
      conversationId: convId,
      customer: { id: 'u-linh', name: 'Nguyễn Thùy Linh' },
      admin: { id: 'u-thao', name: 'Thảo' },
      serviceId: 'tot-nghiep',
      serviceName: 'Tốt nghiệp',
      packageId: 'tot-nghiep-premium',
      packageName: 'Gói Tốt nghiệp Premium',
      durationMinutes: 120,
      editedPhotos: 30,
      sessionType: 'Tốt nghiệp cá nhân',
      people: 1,
      extras: [{ extraId: 'makeup', name: 'Makeup', modelId: null, modelName: null, size: null, quantity: 1 }],
      date: '2026-10-24',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai', staffName: 'Mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', staffName: 'Tuấn', roomId: 'r-b', roomName: 'Phòng B' },
      edit: { staffId: 'u-tuan', staffName: 'Tuấn' },
      status: 'Chờ cọc 30%',
      pricing: {
        items: [{ label: 'Gói Tốt nghiệp Premium', amount: 1800000 }],
        total: 1800000,
        deposit: 540000,
        remainder: 1260000,
      },
      payment: { depositStatus: 'unpaid', depositPaidAt: null, remainderStatus: 'unpaid', remainderPaidAt: null },
      fileLink: null,
    });

    // DB checks: +1 booking, conversation linked, 0 new jobs/reminders, schedule blocks unchanged.
    const afterSizes = await sizes();
    assert.equal(afterSizes.bookings, beforeSizes.bookings + 1);
    assert.equal(afterSizes.jobs, beforeSizes.jobs);
    assert.equal(afterSizes.reminders, beforeSizes.reminders);

    const { rows: convRows } = await server.pool.query('SELECT booking_id FROM conversations WHERE id = $1', [convId]);
    assert.equal(convRows[0].booking_id, 'GS-1024');

    const schedAfter = await api(server, 'GET', '/api/schedule?date=2026-10-24', { token: thao });
    assert.equal(schedAfter.status, 200, schedAfter.text);
    assert.deepEqual(schedAfter.body.blocks, schedBefore.body.blocks);

    // Positive controls: both customer and admin read GS-1024 via GET /api/bookings/:id.
    for (const token of [linh, thao]) {
      const detail = await api(server, 'GET', '/api/bookings/GS-1024', { token });
      assert.equal(detail.status, 200, detail.text);
      assert.deepEqual(detail.body, res.body);
    }
  } finally {
    await cleanupConvs(server.pool, [convId]);
  }
});

test('R2-02 POST /api/bookings refuses conversations not in Đã chốt lịch (c-anh, c-uyen)', async () => {
  const convId = 'c-w2-02';
  const beforeSizes = await sizes();
  try {
    for (const unagreed of ['c-anh', 'c-uyen']) {
      const res = await api(server, 'POST', '/api/bookings', {
        token: thao,
        body: {
          conversationId: unagreed,
          serviceId: 'ky-yeu',
          packageId: 'ky-yeu-lop',
          people: 25,
          editStaffId: 'u-tuan',
        },
      });
      assertError(res, 409, 'CONFLICT');
    }
    assert.deepEqual(await sizes(), beforeSizes);
    const { rows } = await server.pool.query(
      `SELECT id, booking_id FROM conversations WHERE id IN ('c-anh', 'c-uyen')`,
    );
    for (const row of rows) assert.equal(row.booking_id, null);

    // Positive control: agreed conversation creates a booking with a higher number.
    await insertAgreedConv(server.pool, convId, DEFAULT_PROPOSAL);
    const ok = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convId,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        editStaffId: 'u-tuan',
      },
    });
    assert.equal(ok.status, 201, ok.text);
    const num = bookingNum(ok.body.id);
    assert.ok(num > lastBookingNum, `expected id > GS-${lastBookingNum}, got ${ok.body.id}`);
    lastBookingNum = num;
  } finally {
    await cleanupConvs(server.pool, [convId]);
  }
});

test('R2-03 POST /api/bookings refuses a conversation that already has a booking (c-customer2)', async () => {
  const convId = 'c-w2-03';
  const beforeSizes = await sizes();
  try {
    const dup = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: 'c-customer2',
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        editStaffId: 'u-tuan',
      },
    });
    assertError(dup, 409, 'CONFLICT');
    assert.deepEqual(await sizes(), beforeSizes);
    const { rows } = await server.pool.query(`SELECT booking_id FROM conversations WHERE id = 'c-customer2'`);
    assert.equal(rows[0].booking_id, 'GS-1022');

    // Positive control: agreed conversation without booking succeeds.
    await insertAgreedConv(server.pool, convId, DEFAULT_PROPOSAL);
    const ok = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convId,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        editStaffId: 'u-tuan',
      },
    });
    assert.equal(ok.status, 201, ok.text);
    const num = bookingNum(ok.body.id);
    assert.ok(num > lastBookingNum);
    lastBookingNum = num;
  } finally {
    await cleanupConvs(server.pool, [convId]);
  }
});

test('R2-04 POST /api/bookings checks clashes on assigned staff/room and opening hours (Q5)', async () => {
  const convClash = 'c-w2-04-clash';
  const convHours = 'c-w2-04-hours';
  const convOverride = 'c-w2-04-override';
  const beforeSizes = await sizes();
  try {
    // 1. Proposal clashes with held GS-1023 (Mai 08:00–12:00 on 2026-10-24).
    await insertAgreedConv(server.pool, convClash, {
      date: '2026-10-24',
      makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
      shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
    });
    const clash = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convClash,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        editStaffId: 'u-tuan',
      },
    });
    assertError(clash, 409, 'CONFLICT');
    assert.ok(clash.body.error.details?.conflicts?.some((c) => c.who === 'Mai' && c.kind === 'staff'));
    assert.deepEqual(clash.body.error.details?.freeTime, {
      makeup: { from: '13:00', to: '14:00' },
      shoot: { from: '14:00', to: '16:00' },
    });

    // 2. Proposal outside opening hours on 2026-10-24 (which has held GS-1023) -> hours-only conflict, freeTime still null.
    await insertAgreedConv(server.pool, convHours, {
      date: '2026-10-24',
      makeup: null,
      shoot: { from: '17:00', to: '19:00', staffId: 'u-tuan', roomId: 'r-b' },
    });
    const hours = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convHours,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        editStaffId: 'u-tuan',
      },
    });
    assertError(hours, 409, 'CONFLICT');
    assert.ok(hours.body.error.details?.conflicts?.some((c) => c.kind === 'hours'));
    assert.ok(hours.body.error.details?.conflicts?.every((c) => c.kind === 'hours'));
    assert.equal(hours.body.error.details?.freeTime, null);

    // 3. Free proposal (Tuan/Room B 09:00–11:00 on 2026-10-24), but Admin overrides shootStaffId to busy Mai -> 409.
    await insertAgreedConv(server.pool, convOverride, {
      date: '2026-10-24',
      makeup: null,
      shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
    });
    const overrideClash = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convOverride,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        shootStaffId: 'u-mai',
        editStaffId: 'u-tuan',
      },
    });
    assertError(overrideClash, 409, 'CONFLICT');
    assert.ok(overrideClash.body.error.details?.conflicts?.some((c) => c.who === 'Mai' && c.kind === 'staff'));

    // DB unchanged after all 3 refusals.
    assert.deepEqual(await sizes(), beforeSizes);
    const { rows: convRows } = await server.pool.query(
      `SELECT id, booking_id FROM conversations WHERE id = ANY($1::text[])`,
      [[convClash, convHours, convOverride]],
    );
    for (const r of convRows) assert.equal(r.booking_id, null);

    // Positive control: sending convOverride without overriding shootStaffId succeeds (201).
    const ok = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convOverride,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        editStaffId: 'u-tuan',
      },
    });
    assert.equal(ok.status, 201, ok.text);
    const num = bookingNum(ok.body.id);
    assert.ok(num > lastBookingNum);
    lastBookingNum = num;
  } finally {
    await cleanupConvs(server.pool, [convClash, convHours, convOverride]);
  }
});

test('R2-05 POST /api/bookings applies defaults, ignores makeupStaffId when proposal has no makeup, and stores costume extras', async () => {
  const convA = 'c-w2-05a';
  const convB = 'c-w2-05b';
  try {
    // (a) Proposal with makeup; omit sessionType, makeupStaffId, shootStaffId; send costume extra `trang-phuc` (extras.json).
    await insertAgreedConv(server.pool, convA, DEFAULT_PROPOSAL);
    const resA = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convA,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        editStaffId: 'u-staff3',
        extras: [{ extraId: 'trang-phuc', modelId: 'ao-cu-nhan', size: 'M', quantity: 2 }],
      },
    });
    assert.equal(resA.status, 201, resA.text);
    assert.equal(resA.body.sessionType, 'Tốt nghiệp');
    assert.equal(resA.body.makeup?.staffId, 'u-mai');
    assert.equal(resA.body.shoot.staffId, 'u-tuan');
    assert.equal(resA.body.edit.staffId, 'u-staff3');
    // Seed values from server/src/db/seed-data/extras.json lines 10–15.
    assert.deepEqual(resA.body.extras, [
      {
        extraId: 'trang-phuc',
        name: 'Thuê trang phục',
        modelId: 'ao-cu-nhan',
        modelName: 'Áo cử nhân',
        size: 'M',
        quantity: 2,
      },
    ]);
    assert.equal(resA.body.pricing.total, 1800000);
    const numA = bookingNum(resA.body.id);
    assert.ok(numA > lastBookingNum);
    lastBookingNum = numA;

    // (b) Proposal with makeup: null; sending makeupStaffId is ignored and DB makeup_* columns stay NULL.
    await insertAgreedConv(server.pool, convB, {
      date: '2026-10-25',
      makeup: null,
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    });
    const resB = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convB,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        makeupStaffId: 'u-mai',
        editStaffId: 'u-tuan',
      },
    });
    assert.equal(resB.status, 201, resB.text);
    assert.equal(resB.body.makeup, null);
    const { rows: dbB } = await server.pool.query(
      'SELECT makeup_from, makeup_to, makeup_staff_id FROM bookings WHERE id = $1',
      [resB.body.id],
    );
    assert.deepEqual(dbB[0], { makeup_from: null, makeup_to: null, makeup_staff_id: null });
    const numB = bookingNum(resB.body.id);
    assert.ok(numB > lastBookingNum);
    lastBookingNum = numB;

    // Positive control: GET /api/bookings/:id returns stored extras and makeup.
    const detail = await api(server, 'GET', `/api/bookings/${resA.body.id}`, { token: thao });
    assert.equal(detail.status, 200, detail.text);
    assert.deepEqual(detail.body.extras, resA.body.extras);
  } finally {
    await cleanupConvs(server.pool, [convA, convB]);
  }
});

test('R2-07 POST /api/bookings returns 404 for unknown conversation and enforces both ends of every field limit', async () => {
  const convInvalid = 'c-w2-07-inv';
  const convMin = 'c-w2-07-min';
  const convMax = 'c-w2-07-max';
  const allConvs = [convInvalid, convMin, convMax];

  try {
    await insertAgreedConv(server.pool, convInvalid, DEFAULT_PROPOSAL);
    const beforeSizes = await sizes();

    // Unknown conversation -> 404.
    const unknownConv = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: 'c-khong-ton-tai',
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        editStaffId: 'u-tuan',
      },
    });
    assertError(unknownConv, 404, 'NOT_FOUND');

    const base = {
      conversationId: convInvalid,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      people: 1,
      editStaffId: 'u-tuan',
    };

    // Out-of-bounds checks (each asserts 400 VALIDATION_ERROR + exact field key).
    const invalidCases = [
      [{ ...base, serviceId: 'dam-cuoi', packageId: 'vip', people: 0 }, ['serviceId', 'packageId', 'people']],
      [{ ...base, packageId: 'ky-yeu-lop' }, ['packageId']],
      [{ ...base, people: 201 }, ['people']],
      [{ ...base, sessionType: '' }, ['sessionType']],
      [{ ...base, sessionType: 'a'.repeat(101) }, ['sessionType']],
      [{ ...base, editStaffId: undefined }, ['editStaffId']],
      [{ ...base, editStaffId: 'u-linh' }, ['editStaffId']],
      [{ ...base, makeupStaffId: 'u-thao' }, ['makeupStaffId']],
      [{ ...base, shootStaffId: 'u-linh' }, ['shootStaffId']],
      [{ ...base, extras: [{ extraId: 'khong-co' }] }, ['extras']],
      [{ ...base, extras: [{ extraId: 'trang-phuc', modelId: 'ao-cu-nhan', size: 'M', quantity: 0 }] }, ['extras']],
      [{ ...base, extras: [{ extraId: 'trang-phuc', modelId: 'ao-cu-nhan', size: 'M', quantity: 201 }] }, ['extras']],
      [{ ...base, extras: [{ extraId: 'trang-phuc', modelId: 'mau-la', size: 'M', quantity: 1 }] }, ['extras']],
      [{ ...base, extras: [{ extraId: 'trang-phuc', modelId: 'ao-dai-trang', size: 'XL', quantity: 1 }] }, ['extras']],
      [{ ...base, extras: [{ extraId: 'trang-phuc', modelId: 'ao-cu-nhan' }] }, ['extras']],
    ];
    for (const [body, expectedKeys] of invalidCases) {
      const res = await api(server, 'POST', '/api/bookings', { token: thao, body });
      assertFieldError(res, expectedKeys);
    }

    assert.deepEqual(await sizes(), beforeSizes);
    const { rows: invConvRow } = await server.pool.query('SELECT booking_id FROM conversations WHERE id = $1', [
      convInvalid,
    ]);
    assert.equal(invConvRow[0].booking_id, null);

    // Valid lower boundaries: people 1, sessionType 1 char, extras quantity 1 -> 201.
    await insertAgreedConv(server.pool, convMin, DEFAULT_PROPOSAL);
    const okMin = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convMin,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        sessionType: 'A',
        people: 1,
        editStaffId: 'u-tuan',
        extras: [{ extraId: 'trang-phuc', modelId: 'ao-dai-trang', size: 'S', quantity: 1 }],
      },
    });
    assert.equal(okMin.status, 201, okMin.text);
    const numMin = bookingNum(okMin.body.id);
    assert.ok(numMin > lastBookingNum);
    lastBookingNum = numMin;

    // Valid upper boundaries: people 200, sessionType 100 chars, extras quantity 200 -> 201.
    await insertAgreedConv(server.pool, convMax, DEFAULT_PROPOSAL);
    const okMax = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convMax,
        serviceId: 'ky-yeu',
        packageId: 'ky-yeu-lop',
        sessionType: 'x'.repeat(100),
        people: 200,
        editStaffId: 'u-tuan',
        extras: [{ extraId: 'trang-phuc', modelId: 'ao-cu-nhan', size: 'XL', quantity: 200 }],
      },
    });
    assert.equal(okMax.status, 201, okMax.text);
    assert.equal(okMax.body.people, 200);
    assert.equal(okMax.body.sessionType.length, 100);
    assert.equal(okMax.body.extras[0].quantity, 200);
    const numMax = bookingNum(okMax.body.id);
    assert.ok(numMax > lastBookingNum);
    lastBookingNum = numMax;
  } finally {
    await cleanupConvs(server.pool, allConvs);
  }
});

test('CONC-05-01 two simultaneous POST /api/bookings for the same conversation yield 1x201 and 1x409 with 1 DB row', async () => {
  const convId = 'c-w2-conc';
  const beforeSizes = await sizes();
  try {
    await insertAgreedConv(server.pool, convId, DEFAULT_PROPOSAL);
    const body = {
      conversationId: convId,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      people: 1,
      editStaffId: 'u-tuan',
    };

    const [a, b] = await Promise.all([
      api(server, 'POST', '/api/bookings', { token: thao, body }),
      api(server, 'POST', '/api/bookings', { token: thao, body }),
    ]);

    const statuses = [a.status, b.status].sort((x, y) => x - y);
    assert.deepEqual(statuses, [201, 409], `expected [201, 409], got [${a.status}, ${b.status}]`);
    const created = a.status === 201 ? a : b;
    const rejected = a.status === 409 ? a : b;
    assertError(rejected, 409, 'CONFLICT');

    // DB checks: exactly 1 booking for convId, conversation linked to created id, jobs & reminders unchanged.
    const { rows: bkRows } = await server.pool.query('SELECT id FROM bookings WHERE conversation_id = $1', [convId]);
    assert.equal(bkRows.length, 1);
    assert.equal(bkRows[0].id, created.body.id);

    const { rows: convRows } = await server.pool.query('SELECT booking_id FROM conversations WHERE id = $1', [convId]);
    assert.equal(convRows[0].booking_id, created.body.id);

    const afterSizes = await sizes();
    assert.equal(afterSizes.bookings, beforeSizes.bookings + 1);
    assert.equal(afterSizes.jobs, beforeSizes.jobs);
    assert.equal(afterSizes.reminders, beforeSizes.reminders);

    // Positive control: GET /api/bookings/:id returns the created booking.
    const detail = await api(server, 'GET', `/api/bookings/${created.body.id}`, { token: thao });
    assert.equal(detail.status, 200, detail.text);
    assert.equal(detail.body.id, created.body.id);
  } finally {
    await cleanupConvs(server.pool, [convId]);
  }
});
