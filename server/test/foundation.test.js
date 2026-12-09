// The foundation of PA#4, before any endpoint: the error shape for what no route answers, broken JSON, and the seed.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { seed } from '../src/db/seed.js';
import { verifyPassword } from '../src/auth/password.js';
import { DEMO, api, assertError, startServer } from './helpers.js';

let server;
before(async () => {
  server = await startServer();
});
after(async () => {
  await server.close();
});

test('Foundation: a path no route answers gives 404 in the one error shape', async () => {
  const res = await api(server, 'GET', '/api/khong-co-duong-nay');
  assertError(res, 404, 'NOT_FOUND');
  assert.match(res.headers.get('content-type'), /application\/json/);
});

test('Foundation: broken JSON gives 400 VALIDATION_ERROR, never 500', async () => {
  const res = await api(server, 'POST', '/api/auth/login', {
    raw: '{"email": "linh@gradstudio.test",',
    headers: { 'content-type': 'application/json' },
  });
  assertError(res, 400, 'VALIDATION_ERROR');
});

test('Foundation: the answer does not say which framework runs it', async () => {
  const res = await api(server, 'GET', '/api/khong-co-duong-nay');
  assert.equal(res.headers.get('x-powered-by'), null);
});

// Every table with its row count and a stable digest of its rows, ordered by its first column.
async function snapshot(pool) {
  const { rows: tables } = await pool.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name`,
  );
  const state = {};
  for (const { table_name: name } of tables) {
    // The name comes from the catalogue, not from a request; quoted as an identifier.
    const { rows } = await pool.query(`SELECT md5(string_agg(t::text, '|' ORDER BY t::text)) AS digest,
      count(*)::int AS n FROM "${name.replaceAll('"', '""')}" t`);
    state[name] = rows[0];
  }
  return state;
}

test('Foundation: npm run seed gives the same state on an empty and on a seeded database', async () => {
  await server.pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await seed(server.pool);
  const first = await snapshot(server.pool);
  await seed(server.pool);
  const second = await snapshot(server.pool);
  assert.deepEqual(second, first);
  assert.ok(Object.keys(first).length >= 10, `only ${Object.keys(first).length} tables`);
  for (const table of ['users', 'bookings', 'conversations', 'payments', 'jobs', 'previews', 'settings']) {
    assert.ok(first[table]?.n > 0, `table ${table} is empty after the seed`);
  }
});

test('Foundation: the seed tells the brief story with the demo accounts, passwords hashed', async () => {
  const { rows } = await server.pool.query('SELECT id, email, role, password_hash FROM users ORDER BY id');
  for (const name of DEMO) {
    const user = rows.find((u) => u.email === `${name}@gradstudio.test`);
    assert.ok(user, `no demo account ${name}`);
    assert.ok(user.password_hash && !user.password_hash.includes(`${name}-demo`), `${name}: password stored as text`);
    assert.equal(await verifyPassword(`${name}-demo`, user.password_hash), true, `${name}: hash does not verify`);
    assert.equal(await verifyPassword('wrong-password', user.password_hash), false);
  }
  const roles = Object.fromEntries(rows.map((u) => [u.email.split('@')[0], u.role]));
  assert.equal(roles.thao, 'admin');
  assert.equal(roles.superadmin, 'superadmin');
  assert.equal(roles.mai, 'staff');
  const mai = await server.pool.query(
    `SELECT b.id FROM bookings b WHERE b.date = '2026-10-24' AND b.status = 'Đã đặt lịch'
     AND (b.makeup_staff_id = 'u-mai' OR b.shoot_staff_id = 'u-mai') AND b.shoot_from = '08:00' AND b.shoot_to = '12:00'`,
  );
  assert.equal(mai.rowCount, 1, 'Mai is not busy 08:00-12:00 on 24/10/2026 in the seed');
});
