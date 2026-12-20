// Accounts and settings written at the same moment (01-auth.md, 10-admin.md): one account per e-mail, a new id for
// each new e-mail even when two share what comes before the @, and settings replaced whole, never mixed.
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

// How many requests go at once: enough that, before the fix, two of them pick the same id.
const AT_ONCE = 6;
const NGOC = { name: 'Phan Thị Ngọc', email: 'ngoc@gradstudio.test', password: 'ngoc-demo-2026' };
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const everyDay = (open, close) => Object.fromEntries(WEEK.map((d) => [d, { open, close }]));

const createAdmin = (body) => api(server, 'POST', '/api/admins', { token: superadmin, body });
const register = (body) => api(server, 'POST', '/api/auth/register', { body });
const signIn = (email, password) => api(server, 'POST', '/api/auth/login', { body: { email, password } });
// Different e-mails, all with the local part "an".
const sameLocalPart = (tag) =>
  Array.from({ length: AT_ONCE }, (_, i) => ({
    name: `An ${tag}${i}`,
    email: `an@${tag}${i}.test`,
    password: 'an-demo-2026',
  }));
const accountsWith = async (email) =>
  (await server.pool.query('SELECT id FROM users WHERE lower(email) = lower($1)', [email])).rows.length;

function ok(res, status = 200) {
  assert.equal(res.status, status, res.text);
  return res.body;
}

test('CONC-10-01 the same new e-mail sent twice at once to POST /api/admins: one 201, one 409', async () => {
  const answers = await Promise.all([createAdmin(NGOC), createAdmin({ ...NGOC, name: 'Ngọc hai' })]);
  assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409], answers.map((a) => a.text).join('\n'));
  assertError(
    answers.find((a) => a.status === 409),
    409,
    'CONFLICT',
  );
  assert.equal(await accountsWith(NGOC.email), 1);
});

test('CONC-10-02 sign-ups with different e-mails and the same local part, sent at once, are all created', async () => {
  const bodies = sameLocalPart('r');
  const answers = await Promise.all(bodies.map(register));
  assert.deepEqual(
    answers.map((a) => a.status),
    Array(AT_ONCE).fill(201),
    answers.map((a) => a.text).join('\n'),
  );
  const ids = answers.map((a) => a.body.user.id);
  assert.equal(new Set(ids).size, AT_ONCE, ids.join(' '));
  for (const body of bodies) {
    const session = ok(await signIn(body.email, body.password));
    assert.equal(session.user.role, 'customer');
  }
});

test('CONC-10-03 Admins with different e-mails and the same local part, created at once, are all created', async () => {
  const bodies = sameLocalPart('a');
  const answers = await Promise.all(bodies.map(createAdmin));
  assert.deepEqual(
    answers.map((a) => a.status),
    Array(AT_ONCE).fill(201),
    answers.map((a) => a.text).join('\n'),
  );
  const ids = answers.map((a) => a.body.id);
  assert.equal(new Set(ids).size, AT_ONCE, ids.join(' '));
  const listed = ok(await api(server, 'GET', '/api/admins', { token: superadmin })).map((a) => a.id);
  for (const id of ids) assert.ok(listed.includes(id), `${id} missing from ${listed.join(' ')}`);
});

test('CONC-10-04 two PUT /api/settings at once are both 200, and the settings are one of the two, never mixed', async () => {
  const first = {
    openingHours: { ...everyDay('08:00', '18:00'), sat: { open: '08:00', close: '12:00' }, sun: null },
    exceptions: [{ date: '2027-01-01', name: 'Tết Dương lịch', closed: true }],
    reminderHoursBefore: 48,
  };
  const second = {
    openingHours: everyDay('07:00', '20:00'),
    exceptions: [{ date: '2027-02-02', name: 'Nghỉ', closed: false, open: '09:00', close: '11:00' }],
    reminderHoursBefore: 72,
  };
  for (let round = 0; round < 5; round += 1) {
    const answers = await Promise.all([
      api(server, 'PUT', '/api/settings', { token: superadmin, body: first }),
      api(server, 'PUT', '/api/settings', { token: superadmin, body: second }),
    ]);
    assert.deepEqual(
      answers.map((a) => a.status),
      [200, 200],
      answers.map((a) => a.text).join('\n'),
    );
    const now = ok(await api(server, 'GET', '/api/settings', { token: superadmin }));
    delete now.holidaySuggestions;
    assert.deepEqual(now, now.reminderHoursBefore === 48 ? first : second);
  }
});
