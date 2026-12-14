// R2 (Wave 1 — Read): GET /api/bookings (newest first by created_at DESC, status filter) and GET /api/bookings/:id.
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

// Expected full Booking object for GS-1022, derived by hand from server/src/db/seed-data/:
// - bookings.json lines 72–93 (GS-1022, c-customer2, u-customer2, u-thao, tot-nghiep / tot-nghiep-premium, people 1)
// - services.json lines 28–33 (tot-nghiep-premium: price 1800000, priceUnit null, durationMinutes 120, editedPhotos 30)
//   -> total = 1800000, deposit = Math.round(1800000 * 0.3) = 540000, remainder = 1800000 - 540000 = 1260000
// - users.json lines 10–11 (Trần Minh Anh), 38–39 (Thảo), 45–46 (Mai), 52–53 (Tuấn), 59–60 (Hoàng Gia Huy)
// - rooms.json (r-b: Phòng B), extras.json (makeup: Makeup)
const EXPECTED_GS_1022 = {
  id: 'GS-1022',
  conversationId: 'c-customer2',
  customer: { id: 'u-customer2', name: 'Trần Minh Anh' },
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
  date: '2026-10-18',
  makeup: { from: '13:00', to: '14:00', staffId: 'u-mai', staffName: 'Mai' },
  shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', staffName: 'Tuấn', roomId: 'r-b', roomName: 'Phòng B' },
  edit: { staffId: 'u-staff3', staffName: 'Hoàng Gia Huy' },
  status: 'Đã đặt lịch',
  pricing: {
    items: [{ label: 'Gói Tốt nghiệp Premium', amount: 1800000 }],
    total: 1800000,
    deposit: 540000,
    remainder: 1260000,
  },
  payment: {
    depositStatus: 'paid',
    depositPaidAt: '2026-10-12T16:00:00+07:00',
    remainderStatus: 'unpaid',
    remainderPaidAt: null,
  },
  fileLink: null,
};

let server;
let thao;
let customer2;

before(async () => {
  server = await startServer();
  thao = await login(server, 'thao');
  customer2 = await login(server, 'customer2');
});

after(async () => {
  await server.close();
});

async function sizes() {
  const { rows } = await server.pool.query(
    `SELECT (SELECT count(*) FROM bookings)::int AS bookings,
            (SELECT count(*) FROM payments)::int AS payments,
            (SELECT count(*) FROM jobs)::int AS jobs,
            (SELECT count(*) FROM reminders)::int AS reminders,
            (SELECT count(*) FROM conversations)::int AS conversations`,
  );
  return rows[0];
}

test('R2-06 GET /api/bookings lists newest first by created_at DESC, filters by status, and GET /:id returns full Booking object', async () => {
  const beforeSizes = await sizes();

  // 1. Seeded list ordered by created_at DESC, id DESC; GS-1022 matches full hand-calculated object.
  const all = await api(server, 'GET', '/api/bookings', { token: thao });
  assert.equal(all.status, 200, all.text);
  assert.deepEqual(
    all.body.map((b) => b.id),
    ['GS-1023', 'GS-1022', 'GS-1021', 'GS-1020', 'GS-1019'],
  );
  for (const item of all.body) {
    assert.deepEqual(Object.keys(item).sort(), BOOKING_KEYS);
  }
  assert.deepEqual(
    all.body.find((b) => b.id === 'GS-1022'),
    EXPECTED_GS_1022,
  );

  // 2. Fixture with higher id (GS-9001) but older created_at must appear LAST (proves created_at DESC, not id DESC).
  try {
    await server.pool.query(
      `INSERT INTO bookings (id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people,
         extras, date, makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id,
         edit_staff_id, status, deposit_status, deposit_paid_at, remainder_status, remainder_paid_at, file_link, created_at)
       VALUES ('GS-9001', NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1,
         '[]'::jsonb, '2026-10-05', NULL, NULL, NULL, '10:00', '12:00', 'u-tuan', 'r-b',
         'u-staff3', 'Chờ cọc 30%', 'unpaid', NULL, 'unpaid', NULL, NULL, '2026-09-01T08:00:00+07:00')`,
    );
    const withOlder = await api(server, 'GET', '/api/bookings', { token: thao });
    assert.equal(withOlder.status, 200, withOlder.text);
    assert.deepEqual(
      withOlder.body.map((b) => b.id),
      ['GS-1023', 'GS-1022', 'GS-1021', 'GS-1020', 'GS-1019', 'GS-9001'],
    );
  } finally {
    await server.pool.query(`DELETE FROM bookings WHERE id = 'GS-9001'`);
  }

  // 3. Status filtering for all 4 valid statuses + 400 on invalid status (error type + field key, not exact sentence).
  const done = await api(server, 'GET', `/api/bookings?status=${encodeURIComponent('Hoàn thành')}`, { token: thao });
  assert.equal(done.status, 200, done.text);
  assert.deepEqual(
    done.body.map((b) => b.id),
    ['GS-1021'],
  );

  const held = await api(server, 'GET', `/api/bookings?status=${encodeURIComponent('Đã đặt lịch')}`, { token: thao });
  assert.equal(held.status, 200, held.text);
  assert.deepEqual(
    held.body.map((b) => b.id),
    ['GS-1023', 'GS-1022', 'GS-1020', 'GS-1019'],
  );

  for (const emptyStatus of ['Chờ cọc 30%', 'Đã hủy']) {
    const empty = await api(server, 'GET', `/api/bookings?status=${encodeURIComponent(emptyStatus)}`, { token: thao });
    assert.equal(empty.status, 200, empty.text);
    assert.deepEqual(empty.body, []);
  }

  const badStatus = await api(server, 'GET', '/api/bookings?status=Moi', { token: thao });
  assertError(badStatus, 400, 'VALIDATION_ERROR');
  assert.equal(typeof badStatus.body.error.fields?.status, 'string');
  assert.ok(badStatus.body.error.fields.status.length > 0);

  // 4. Unknown id returns 404.
  const unknown = await api(server, 'GET', '/api/bookings/GS-9999', { token: thao });
  assertError(unknown, 404, 'NOT_FOUND');

  // 5. Positive controls: admin and booking owner read GS-1022 with exact Booking object; DB row counts unchanged.
  for (const token of [thao, customer2]) {
    const detail = await api(server, 'GET', '/api/bookings/GS-1022', { token });
    assert.equal(detail.status, 200, detail.text);
    assert.deepEqual(detail.body, EXPECTED_GS_1022);
  }
  assert.deepEqual(await sizes(), beforeSizes);
});
