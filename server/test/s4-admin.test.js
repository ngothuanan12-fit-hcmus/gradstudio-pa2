// S4 on the four routes of 10-admin.md: only the Superadmin, the role checked before the body, and nothing read from
// a body but the fields the contract lists.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { seed } from '../src/db/seed.js';
import { api, assertError, login, startServer } from './helpers.js';

process.env.APP_NOW = '2026-10-23T14:00:00+07:00';

const server = await startServer();
const tokens = {};
for (const name of ['linh', 'customer2', 'thao', 'mai', 'tuan', 'staff3', 'superadmin']) {
  tokens[name] = await login(server, name);
}

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const SEEDED = {
  openingHours: Object.fromEntries(WEEK.map((d) => [d, { open: '08:00', close: '18:00' }])),
  exceptions: [],
  reminderHoursBefore: 24,
};
const NGOC = { name: 'Phan Thị Ngọc', email: 'ngoc@gradstudio.test', password: 'ngoc-demo-2026' };
// The contract's request of an Admin: 07:00 every day.
const EARLIER = {
  ...SEEDED,
  openingHours: Object.fromEntries(WEEK.map((d) => [d, { open: '07:00', close: '18:00' }])),
};
const routes = (admin, settings) => [
  ['GET', '/api/admins'],
  ['POST', '/api/admins', admin],
  ['GET', '/api/settings'],
  ['PUT', '/api/settings', settings],
];

const state = async () => ({
  users: (await server.pool.query('SELECT id, name, email, role, password_hash FROM users ORDER BY id')).rows,
  settings: (await server.pool.query('SELECT * FROM settings ORDER BY id')).rows,
});
function ok(res, status = 200) {
  assert.equal(res.status, status, res.text);
  return res.body;
}

test('S4 without a token, or with a token the API does not accept, the four admin routes answer 401 and change nothing', async () => {
  const before = await state();
  // Thảo's token with its payload edited to say superadmin: the signature no longer matches.
  const [header, payload, signature] = tokens.thao.split('.');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
  const edited = [
    header,
    Buffer.from(JSON.stringify({ ...claims, role: 'superadmin' })).toString('base64url'),
    signature,
  ];
  for (const token of [undefined, 'not-a-token', edited.join('.')]) {
    for (const [method, path, body] of routes(NGOC, EARLIER)) {
      assertError(await api(server, method, path, { token, body }), 401, 'UNAUTHENTICATED');
    }
  }
  assert.deepEqual(await state(), before);
  ok(await api(server, 'GET', '/api/admins', { token: tokens.superadmin }));
});

test('S4 every other role gets 403 on the four admin routes, even with a bad body, and nothing changes', async () => {
  const before = await state();
  const attempts = [
    ...routes(NGOC, EARLIER),
    ...routes({ name: '', email: 'x', password: '1' }, {}).filter((r) => r[2]),
  ];
  for (const name of ['linh', 'customer2', 'thao', 'mai', 'tuan', 'staff3']) {
    for (const [method, path, body] of attempts) {
      const res = await api(server, method, path, { token: tokens[name], body });
      assertError(res, 403, 'FORBIDDEN');
    }
  }
  assert.deepEqual(await state(), before);
  ok(await api(server, 'POST', '/api/admins', { token: tokens.superadmin, body: NGOC }), 201);
  ok(await api(server, 'PUT', '/api/settings', { token: tokens.superadmin, body: EARLIER }));
});

test('S4 a role, an id or a hash in the POST body is ignored, and so are outsideHours and holidaySuggestions in the PUT', async () => {
  const created = ok(
    await api(server, 'POST', '/api/admins', {
      token: tokens.superadmin,
      body: {
        ...NGOC,
        role: 'superadmin',
        id: 'u-hacker',
        passwordHash: 'scrypt$1$1$1$AAAA$AAAA',
        password_hash: 'scrypt$1$1$1$AAAA$AAAA',
        createdAt: '2000-01-01T00:00:00+07:00',
      },
    }),
    201,
  );
  assert.notEqual(created.id, 'u-hacker');
  assert.deepEqual(Object.keys(created).sort(), ['email', 'id', 'name']);
  const session = ok(
    await api(server, 'POST', '/api/auth/login', { body: { email: NGOC.email, password: NGOC.password } }),
  );
  assert.equal(session.user.role, 'admin');
  assert.equal(ok(await api(server, 'GET', '/api/auth/me', { token: session.token })).role, 'admin');
  assertError(await api(server, 'GET', '/api/settings', { token: session.token }), 403, 'FORBIDDEN');
  const { users } = await state();
  assert.equal(users.find((u) => u.id === created.id).role, 'admin');
  assert.equal(
    users.some((u) => u.id === 'u-hacker'),
    false,
  );

  const put = ok(
    await api(server, 'PUT', '/api/settings', {
      token: tokens.superadmin,
      body: {
        ...SEEDED,
        id: 2,
        holidaySuggestions: [],
        outsideHours: [{ bookingId: 'GS-1022', date: '2026-10-18', from: '13:00', to: '16:00', reason: 'x' }],
      },
    }),
  );
  assert.deepEqual(put.outsideHours, []);
  const read = ok(await api(server, 'GET', '/api/settings', { token: tokens.superadmin }));
  assert.equal(read.holidaySuggestions.length, 4);
  assert.deepEqual(
    (await state()).settings.map((s) => s.id),
    [1],
  );
});
