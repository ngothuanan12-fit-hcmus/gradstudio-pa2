// 10-admin.md on the server: the Superadmin lists and creates Admin accounts, reads and replaces the settings (opening
// hours, dated exceptions, reminder hours), and sees the standing bookings that new hours leave outside.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { seed } from '../src/db/seed.js';
import { api, assertError, login, startServer } from './helpers.js';
import { pendingBooking, resultFor, sendResult, startPayment, useTestVnpay } from './vnpay.js';

process.env.APP_NOW = '2026-10-23T14:00:00+07:00';
useTestVnpay();

const server = await startServer();
const tokens = {};
for (const name of ['linh', 'thao', 'superadmin']) tokens[name] = await login(server, name);
const { linh, thao, superadmin } = tokens;

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const everyDay = (open = '08:00', close = '18:00') => Object.fromEntries(WEEK.map((d) => [d, { open, close }]));
const SEEDED = { openingHours: everyDay(), exceptions: [], reminderHoursBefore: 24 };
const SAT_NOON = { ...everyDay(), sat: { open: '08:00', close: '12:00' }, sun: null };
const HOLIDAYS = [
  { monthDay: '01-01', name: 'Tết Dương lịch' },
  { monthDay: '04-30', name: 'Ngày Chiến thắng' },
  { monthDay: '05-01', name: 'Ngày Quốc tế lao động' },
  { monthDay: '09-02', name: 'Quốc khánh' },
];
const NGOC = { name: 'Phan Thị Ngọc', email: 'ngoc@gradstudio.test', password: 'ngoc-demo-2026' };
const CLOSED_DAY = { date: '2027-01-01', name: 'Tết Dương lịch', closed: true };

const valid = () => structuredClone(SEEDED);
const withHours = (day, window) => ({ ...valid(), openingHours: { ...everyDay(), [day]: window } });
const withException = (exception) => ({ ...valid(), exceptions: [exception] });
const without = (object, key) => {
  const copy = { ...object };
  delete copy[key];
  return copy;
};
// n closed days from 1 January 2027, one a day.
const closedDays = (n) =>
  Array.from({ length: n }, (_, i) => ({
    date: new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10),
    name: `Ngày ${i + 1}`,
    closed: true,
  }));

const getAdmins = () => api(server, 'GET', '/api/admins', { token: superadmin });
const createAdmin = (body, token = superadmin) => api(server, 'POST', '/api/admins', { token, body });
const getSettings = () => api(server, 'GET', '/api/settings', { token: superadmin });
const putSettings = (body, token = superadmin) => api(server, 'PUT', '/api/settings', { token, body });
const signIn = (email, password) => api(server, 'POST', '/api/auth/login', { body: { email, password } });

const users = async () =>
  (await server.pool.query('SELECT id, name, email, role, password_hash FROM users ORDER BY id')).rows;
const stored = async () =>
  (await server.pool.query('SELECT id, opening_hours, exceptions, reminder_hours_before FROM settings ORDER BY id'))
    .rows;
const bookings = async () => (await server.pool.query('SELECT * FROM bookings ORDER BY id')).rows;

function ok(res, status = 200) {
  assert.equal(res.status, status, res.text);
  return res.body;
}
const fieldKeys = (res) => Object.keys(res.body.error.fields ?? {}).sort();
function refused(res, keys, label) {
  assertError(res, 400, 'VALIDATION_ERROR');
  assert.deepEqual(fieldKeys(res), [...keys].sort(), `${label}: ${res.text}`);
}
const byMonthDay = (list) => [...list].sort((a, b) => a.monthDay.localeCompare(b.monthDay));
// The settings part of an answer, without what only GET adds.
function settingsOf(body) {
  const rest = { ...body };
  delete rest.holidaySuggestions;
  return rest;
}

test('Admin GET /api/settings answers the seeded settings and the four fixed-date holidays', async () => {
  const body = ok(await getSettings());
  assert.deepEqual(Object.keys(body).sort(), [
    'exceptions',
    'holidaySuggestions',
    'openingHours',
    'reminderHoursBefore',
  ]);
  assert.deepEqual(settingsOf(body), SEEDED);
  assert.deepEqual(byMonthDay(body.holidaySuggestions), HOLIDAYS);
});

test('Admin GET /api/admins lists only Admins, with id, name and e-mail, in the order they were created', async () => {
  const thaoAccount = { id: 'u-thao', name: 'Thảo', email: 'thao@gradstudio.test' };
  assert.deepEqual(ok(await getAdmins()), [thaoAccount]);
  const zz = ok(await createAdmin({ name: 'Zz Admin', email: 'zz@gradstudio.test', password: 'zz-demo-2026' }), 201);
  const aa = ok(await createAdmin({ name: 'Aa Admin', email: 'aa@gradstudio.test', password: 'aa-demo-2026' }), 201);
  const list = ok(await getAdmins());
  assert.deepEqual(list, [thaoAccount, zz, aa]);
  for (const admin of list) assert.deepEqual(Object.keys(admin).sort(), ['email', 'id', 'name']);
});

test('Admin POST /api/admins creates an Admin who signs in as admin, the password stored hashed', async () => {
  const created = ok(await createAdmin(NGOC), 201);
  assert.deepEqual(Object.keys(created).sort(), ['email', 'id', 'name']);
  assert.match(created.id, /^u-/);
  assert.deepEqual([created.name, created.email], [NGOC.name, NGOC.email]);
  const session = ok(await signIn(NGOC.email, NGOC.password));
  assert.deepEqual([session.user.id, session.user.role], [created.id, 'admin']);
  assert.deepEqual(ok(await getAdmins()).at(-1), created);
  const row = (await users()).find((u) => u.id === created.id);
  assert.equal(row.role, 'admin');
  assert.equal(typeof row.password_hash, 'string');
  assert.ok(!row.password_hash.includes(NGOC.password), 'the password is stored as text');
});

test('Admin an e-mail that already has an account, in any case, is 409 and adds nobody', async () => {
  const before = await users();
  for (const email of ['THAO@GradStudio.test', 'linh@gradstudio.test', 'Superadmin@gradstudio.test']) {
    assertError(await createAdmin({ ...NGOC, email }), 409, 'CONFLICT');
  }
  assert.deepEqual(await users(), before);
  ok(await createAdmin(NGOC), 201);
});

test('Admin POST /api/admins checks each field at its limits and stores nothing it refuses', async () => {
  const before = await users();
  const domain = '@gradstudio.test';
  const email254 = `${'e'.repeat(254 - domain.length)}${domain}`;
  const email255 = `${'f'.repeat(255 - domain.length)}${domain}`;
  const wrong = [
    [{ ...NGOC, name: 'a'.repeat(101) }, ['name']],
    [{ ...NGOC, name: '' }, ['name']],
    [{ ...NGOC, name: '   ' }, ['name']],
    [without(NGOC, 'name'), ['name']],
    [{ ...NGOC, name: 5 }, ['name']],
    [{ ...NGOC, email: email255 }, ['email']],
    [{ ...NGOC, email: 'ngoc' }, ['email']],
    [without(NGOC, 'email'), ['email']],
    [{ ...NGOC, email: 5 }, ['email']],
    [{ ...NGOC, password: 'p'.repeat(7) }, ['password']],
    [{ ...NGOC, password: 'p'.repeat(129) }, ['password']],
    [without(NGOC, 'password'), ['password']],
    [{ ...NGOC, password: 12345678 }, ['password']],
    [{ name: '', email: 'ngoc', password: '123' }, ['email', 'name', 'password']],
  ];
  for (const [body, keys] of wrong) refused(await createAdmin(body), keys, JSON.stringify(body).slice(0, 60));
  assert.deepEqual(await users(), before);

  ok(await createAdmin({ name: 'a'.repeat(100), email: 'n100@gradstudio.test', password: 'p'.repeat(8) }), 201);
  ok(await createAdmin({ name: 'B', email: email254, password: 'p'.repeat(128) }), 201);
  assert.equal((await users()).length, before.length + 2);
});

test('Admin PUT /api/settings replaces the settings, keeps exceptions by date and ignores holidaySuggestions', async () => {
  const may = { date: '2027-05-01', name: 'Ngày Quốc tế lao động', closed: true };
  const newYear = { date: '2027-01-01', name: 'Tết Dương lịch', closed: false, open: '09:00', close: '12:00' };
  const expected = { openingHours: SAT_NOON, exceptions: [newYear, may], reminderHoursBefore: 48 };
  const body = ok(
    await putSettings({
      openingHours: SAT_NOON,
      exceptions: [may, newYear],
      reminderHoursBefore: 48,
      holidaySuggestions: [],
    }),
  );
  assert.ok(Array.isArray(body.outsideHours), JSON.stringify(body));
  const answered = { ...body };
  delete answered.outsideHours;
  assert.deepEqual(answered, expected);

  const read = ok(await getSettings());
  assert.deepEqual(settingsOf(read), expected);
  assert.deepEqual(byMonthDay(read.holidaySuggestions), HOLIDAYS);
  const [row] = await stored();
  assert.equal(row.reminder_hours_before, 48);
  assert.deepEqual(row.opening_hours, SAT_NOON);
});

test('Admin PUT /api/settings refuses each field out of its limits, changes nothing, and takes the limits', async () => {
  const before = await stored();
  const wrong = [
    [withHours('sat', { open: '8:00', close: '12:00' }), ['openingHours.sat.open']],
    [withHours('sat', { open: '08:00', close: '24:00' }), ['openingHours.sat.close']],
    [withHours('sat', { open: '08:00', close: '08:00' }), ['openingHours.sat.close']],
    [withHours('sat', { open: '18:00', close: '08:00' }), ['openingHours.sat.close']],
    [withHours('mon', { open: 8, close: '18:00' }), ['openingHours.mon.open']],
    [without(valid(), 'exceptions'), ['exceptions']],
    [{ ...valid(), exceptions: {} }, ['exceptions']],
    [{ ...valid(), exceptions: closedDays(101) }, ['exceptions']],
    [{ ...valid(), exceptions: [CLOSED_DAY, { ...CLOSED_DAY, name: 'Nghỉ thêm' }] }, ['exceptions.1.date']],
    [withException({ ...CLOSED_DAY, date: '2027-02-30' }), ['exceptions.0.date']],
    [withException({ ...CLOSED_DAY, date: '2027-1-1' }), ['exceptions.0.date']],
    [withException(without(CLOSED_DAY, 'date')), ['exceptions.0.date']],
    [withException({ ...CLOSED_DAY, name: '' }), ['exceptions.0.name']],
    [withException({ ...CLOSED_DAY, name: 'a'.repeat(101) }), ['exceptions.0.name']],
    [withException(without(CLOSED_DAY, 'name')), ['exceptions.0.name']],
    [withException({ ...CLOSED_DAY, name: 5 }), ['exceptions.0.name']],
    [withException(without(CLOSED_DAY, 'closed')), ['exceptions.0.closed']],
    [withException({ ...CLOSED_DAY, closed: 'true' }), ['exceptions.0.closed']],
    [withException({ ...CLOSED_DAY, closed: null }), ['exceptions.0.closed']],
    [withException({ ...CLOSED_DAY, closed: false }), ['exceptions.0.close', 'exceptions.0.open']],
    [withException({ ...CLOSED_DAY, closed: false, open: '12:00', close: '09:00' }), ['exceptions.0.close']],
    [withException({ ...CLOSED_DAY, closed: false, open: '9:00', close: '12:00' }), ['exceptions.0.open']],
    [{ ...valid(), reminderHoursBefore: 0 }, ['reminderHoursBefore']],
    [{ ...valid(), reminderHoursBefore: 169 }, ['reminderHoursBefore']],
    [{ ...valid(), reminderHoursBefore: 1.5 }, ['reminderHoursBefore']],
    [{ ...valid(), reminderHoursBefore: '24' }, ['reminderHoursBefore']],
    [{ ...valid(), reminderHoursBefore: null }, ['reminderHoursBefore']],
    [without(valid(), 'reminderHoursBefore'), ['reminderHoursBefore']],
    // The contract's example: Saturday closing before opening, a date twice, no reminder time.
    [
      {
        openingHours: { ...everyDay(), sat: { open: '18:00', close: '08:00' }, sun: null },
        exceptions: [CLOSED_DAY, { ...CLOSED_DAY, name: 'Nghỉ thêm' }],
      },
      ['openingHours.sat.close', 'exceptions.1.date', 'reminderHoursBefore'],
    ],
  ];
  for (const [body, keys] of wrong) refused(await putSettings(body), keys, keys.join(' '));

  // A day missing or not an object: its own fields, whichever of open and close the server names.
  for (const sunday of [undefined, 'closed', [], 5]) {
    const openingHours = sunday === undefined ? without(everyDay(), 'sun') : { ...everyDay(), sun: sunday };
    const res = await putSettings({ ...valid(), openingHours });
    assertError(res, 400, 'VALIDATION_ERROR');
    const keys = fieldKeys(res);
    assert.ok(keys.length > 0 && keys.every((k) => k.startsWith('openingHours.sun.')), res.text);
  }
  assert.deepEqual(await stored(), before);

  const accepted = [
    { ...valid(), exceptions: closedDays(100) },
    withException({ ...CLOSED_DAY, name: 'T' }),
    withException({ ...CLOSED_DAY, name: 'a'.repeat(100) }),
    withException({ ...CLOSED_DAY, closed: false, open: '00:00', close: '23:59' }),
    { ...valid(), reminderHoursBefore: 1 },
    { ...valid(), reminderHoursBefore: 168 },
    withHours('sun', { open: '00:00', close: '23:59' }),
    withHours('sun', null),
  ];
  for (const body of accepted) {
    ok(await putSettings(body));
    assert.deepEqual(settingsOf(ok(await getSettings())), body);
  }
});

test('Admin PUT /api/settings lists the standing bookings now outside the hours, by date, with the clash check’s reason', async () => {
  await pendingBooking(server.pool, 'GS-9101', '2026-11-07'); // a Saturday, Chờ cọc 30%
  await pendingBooking(server.pool, 'GS-9102', '2026-11-08', { status: 'Đã hủy' }); // a Sunday
  await pendingBooking(server.pool, 'GS-9103', '2026-11-14', { status: 'Hoàn thành' }); // a Saturday
  const before = await bookings();
  const closedFriday = { date: '2026-10-16', name: 'Nghỉ sửa phòng', closed: true };
  const body = ok(await putSettings({ openingHours: SAT_NOON, exceptions: [closedFriday], reminderHoursBefore: 24 }));
  // GS-1019 (the closed Friday), GS-1020 (Saturday until 16:00), GS-1022 (Sunday), GS-9101 (Saturday); GS-1023
  // (Saturday 08:00–12:00) fits, GS-1021, GS-9102 and GS-9103 no longer count.
  assert.deepEqual(
    body.outsideHours.map((o) => [o.bookingId, o.date, o.from, o.to]),
    [
      ['GS-1019', '2026-10-16', '13:00', '16:00'],
      ['GS-1020', '2026-10-17', '13:00', '16:00'],
      ['GS-1022', '2026-10-18', '13:00', '16:00'],
      ['GS-9101', '2026-11-07', '13:00', '16:00'],
    ],
  );
  for (const outside of body.outsideHours) {
    assert.deepEqual(Object.keys(outside).sort(), ['bookingId', 'date', 'from', 'reason', 'to']);
    const check = ok(
      await api(server, 'POST', '/api/schedule/check', {
        token: thao,
        body: {
          date: outside.date,
          makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
          shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
          excludeBookingId: outside.bookingId,
        },
      }),
    );
    assert.equal(check.available, false, outside.bookingId);
    assert.equal(outside.reason, check.message, outside.bookingId);
  }
  assert.deepEqual(await bookings(), before);
  assert.deepEqual(ok(await putSettings(SEEDED)).outsideHours, []);
});

test('Admin new hours and exceptions reach GET /api/opening-hours and the clash check', async () => {
  const exceptions = [
    { date: '2026-11-02', name: 'Nghỉ bảo trì buổi sáng', closed: false, open: '13:00', close: '17:00' },
  ];
  ok(await putSettings({ openingHours: SAT_NOON, exceptions, reminderHoursBefore: 24 }));
  assert.deepEqual(ok(await api(server, 'GET', '/api/opening-hours')), { days: SAT_NOON, exceptions });

  const check = (date, from, to) =>
    api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: { date, makeup: null, shoot: { from, to, staffId: 'u-tuan', roomId: 'r-b' } },
    });
  for (const [date, from, to] of [
    ['2026-11-01', '14:00', '16:00'], // a Sunday, now closed
    ['2026-11-02', '09:00', '11:00'], // a Monday, open only 13:00–17:00 that day
  ]) {
    const refusal = ok(await check(date, from, to));
    assert.equal(refusal.available, false, date);
    assert.ok(
      refusal.conflicts.some((c) => c.kind === 'hours'),
      JSON.stringify(refusal),
    );
  }
  assert.equal(ok(await check('2026-11-02', '14:00', '16:00')).available, true);
});

test('R4 a deposit after PUT reminderHoursBefore 48 sets its reminder 48 hours ahead; earlier reminders keep theirs', async () => {
  const reminders = async () =>
    (await server.pool.query('SELECT id, booking_id, hours_before, due_at FROM reminders ORDER BY id')).rows;
  const before = await reminders();
  ok(await putSettings({ ...SEEDED, reminderHoursBefore: 48 }));
  await pendingBooking(server.pool, 'GS-9201', '2026-11-20');
  const payment = await startPayment(server, linh, 'GS-9201');
  ok(await sendResult(server, linh, resultFor(payment)));
  const rows = await reminders();
  const mine = rows.filter((r) => r.booking_id === 'GS-9201');
  assert.equal(mine.length, 1);
  assert.equal(mine[0].hours_before, 48);
  assert.equal(mine[0].due_at.toISOString(), new Date('2026-11-18T13:00:00+07:00').toISOString());
  assert.deepEqual(
    rows.filter((r) => r.booking_id !== 'GS-9201'),
    before,
  );
});

test('Admin refused requests give back their database connections', { timeout: 30000 }, async () => {
  for (let i = 0; i < 15; i += 1) {
    assertError(await putSettings({ ...SEEDED, reminderHoursBefore: 0 }), 400, 'VALIDATION_ERROR');
    assertError(await createAdmin({ ...NGOC, password: '1' }), 400, 'VALIDATION_ERROR');
    assertError(await createAdmin({ ...NGOC, email: 'thao@gradstudio.test' }), 409, 'CONFLICT');
    assertError(await putSettings(SEEDED, thao), 403, 'FORBIDDEN');
    assertError(await createAdmin(NGOC, thao), 403, 'FORBIDDEN');
  }
  const sends = [getAdmins, getSettings, () => putSettings(SEEDED)];
  const answers = await Promise.all(Array.from({ length: 30 }, (_, i) => sends[i % 3]()));
  assert.deepEqual(
    answers.map((a) => a.status),
    Array(30).fill(200),
  );
  assert.equal(server.pool.waitingCount, 0);
  assert.equal(server.pool.idleCount, server.pool.totalCount);
});
