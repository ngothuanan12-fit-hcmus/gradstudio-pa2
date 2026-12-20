// S1 on the routes of 10-admin.md: SQL in a name or an e-mail is kept as text, a NUL byte or a value of the wrong
// type is a 400 on its field, and nothing answers 500.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { seed } from '../src/db/seed.js';
import { api, assertError, login, startServer } from './helpers.js';

process.env.APP_NOW = '2026-10-23T14:00:00+07:00';

const server = await startServer();
const superadmin = await login(server, 'superadmin');

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const everyDay = () => Object.fromEntries(WEEK.map((d) => [d, { open: '08:00', close: '18:00' }]));
const valid = () => ({ openingHours: everyDay(), exceptions: [], reminderHoursBefore: 24 });
const CLOSED_DAY = { date: '2027-01-01', name: 'Tết Dương lịch', closed: true };
const NGOC = { name: 'Phan Thị Ngọc', email: 'ngoc@gradstudio.test', password: 'ngoc-demo-2026' };

const createAdmin = (body) => api(server, 'POST', '/api/admins', { token: superadmin, body });
const putSettings = (body) => api(server, 'PUT', '/api/settings', { token: superadmin, body });
const users = async () => (await server.pool.query('SELECT id, name, email, role FROM users ORDER BY id')).rows;
const stored = async () =>
  (await server.pool.query('SELECT id, opening_hours, exceptions, reminder_hours_before FROM settings ORDER BY id'))
    .rows;

function ok(res, status = 200) {
  assert.equal(res.status, status, res.text);
  return res.body;
}
const fieldKeys = (res) => Object.keys(res.body.error.fields ?? {}).sort();
function refused(res, keys) {
  assertError(res, 400, 'VALIDATION_ERROR');
  assert.deepEqual(fieldKeys(res), [...keys].sort(), res.text);
}

test('S1 SQL in the Admin’s name and e-mail is stored as text and the users table stays whole', async () => {
  const before = await users();
  const body = { name: "'; DROP TABLE users; --", email: "o'r'1'='1@gradstudio.test", password: 'sql-demo-2026' };
  const created = ok(await createAdmin(body), 201);
  assert.deepEqual([created.name, created.email], [body.name, body.email]);
  const now = await users();
  assert.equal(now.length, before.length + 1);
  assert.deepEqual(
    now.find((u) => u.id === created.id),
    { id: created.id, name: body.name, email: body.email, role: 'admin' },
  );
  const session = ok(
    await api(server, 'POST', '/api/auth/login', { body: { email: body.email, password: body.password } }),
  );
  assert.equal(session.user.role, 'admin');
});

test('S1 a NUL byte in the Admin’s name or e-mail is 400 on that field and creates nobody', async () => {
  const before = await users();
  refused(await createAdmin({ ...NGOC, name: 'Phan Thị\u0000Ngọc' }), ['name']);
  refused(await createAdmin({ ...NGOC, email: 'ngoc\u0000@gradstudio.test' }), ['email']);
  assert.deepEqual(await users(), before);
  ok(await createAdmin(NGOC), 201);
});

test('S1 PUT /api/settings with wrong types, SQL or a NUL byte is 400, never 500; SQL in a name is kept as text', async () => {
  const before = await stored();
  for (const raw of ['[]', '"x"', '42', 'null']) {
    const res = await api(server, 'PUT', '/api/settings', {
      token: superadmin,
      raw,
      headers: { 'content-type': 'application/json' },
    });
    assertError(res, 400, 'VALIDATION_ERROR');
  }
  const wrong = [
    [{ ...valid(), openingHours: [] }, 'openingHours.'],
    [{ ...valid(), openingHours: 'x' }, 'openingHours.'],
    [{ ...valid(), exceptions: [5] }, 'exceptions'],
    [{ ...valid(), exceptions: [null] }, 'exceptions'],
    [{ ...valid(), exceptions: ['2027-01-01'] }, 'exceptions'],
    [{ ...valid(), reminderHoursBefore: '24; DROP TABLE settings; --' }, 'reminderHoursBefore'],
    [
      { ...valid(), openingHours: { ...everyDay(), mon: { open: '08:00\u0000', close: '18:00' } } },
      'openingHours.mon.open',
    ],
  ];
  for (const [body, prefix] of wrong) {
    const res = await putSettings(body);
    assertError(res, 400, 'VALIDATION_ERROR');
    const keys = fieldKeys(res);
    assert.ok(keys.length > 0 && keys.every((k) => k.startsWith(prefix)), res.text);
  }
  refused(await putSettings({ ...valid(), exceptions: [{ ...CLOSED_DAY, name: 'Tết\u0000Dương lịch' }] }), [
    'exceptions.0.name',
  ]);
  assert.deepEqual(await stored(), before);

  const name = "'); DROP TABLE settings; --";
  ok(await putSettings({ ...valid(), exceptions: [{ ...CLOSED_DAY, name }] }));
  const read = ok(await api(server, 'GET', '/api/settings', { token: superadmin }));
  assert.equal(read.exceptions[0].name, name);
  assert.equal((await stored()).length, 1);
});
