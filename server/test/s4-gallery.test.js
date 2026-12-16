// S4 on the three routes of 09-gallery.md: a customer reaches only their own booking, a staff member only one they
// have a job on, and nothing but previewIds is read from a body.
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

const gallery = (token, id) => api(server, 'GET', `/api/bookings/${id}/previews`, { token });
const send = (token, id, body) => api(server, 'PUT', `/api/bookings/${id}/selection`, { token, body });
const receive = (token, id, body) => api(server, 'POST', `/api/bookings/${id}/receive`, { token, body });
const state = async () =>
  (
    await server.pool.query(
      `SELECT b.id, b.status, b.remainder_status, b.file_link,
              (SELECT array_agg(s.preview_id ORDER BY s.preview_id) FROM selections s WHERE s.booking_id = b.id) AS chosen
       FROM bookings b ORDER BY b.id`,
    )
  ).rows;
const CHOICE = { previewIds: ['prv-gs-1022-1'] };

test('S4 without a token the three gallery routes answer 401', async () => {
  const before = await state();
  assertError(await gallery(undefined, 'GS-1022'), 401, 'UNAUTHENTICATED');
  assertError(await send(undefined, 'GS-1022', CHOICE), 401, 'UNAUTHENTICATED');
  assertError(await receive(undefined, 'GS-1022'), 401, 'UNAUTHENTICATED');
  assert.deepEqual(await state(), before);
  assert.equal((await gallery(tokens.customer2, 'GS-1022')).status, 200);
});

test('S4 another customer gets 404, another role or an unassigned staff member 403', async () => {
  const before = await state();
  assertError(await gallery(tokens.linh, 'GS-1022'), 404, 'NOT_FOUND');
  assertError(await gallery(tokens.staff3, 'GS-1020'), 403, 'FORBIDDEN');
  assertError(await gallery(tokens.superadmin, 'GS-1022'), 403, 'FORBIDDEN');
  for (const name of ['customer2', 'mai', 'tuan', 'thao', 'staff3']) {
    const res = await gallery(tokens[name], 'GS-1022');
    assert.equal(res.status, 200, `${name}: ${res.text}`);
  }
  assertError(await send(tokens.linh, 'GS-1022', CHOICE), 404, 'NOT_FOUND');
  assertError(await receive(tokens.linh, 'GS-1019'), 404, 'NOT_FOUND');
  for (const name of ['thao', 'mai', 'superadmin']) {
    assertError(await send(tokens[name], 'GS-1022', CHOICE), 403, 'FORBIDDEN');
    assertError(await receive(tokens[name], 'GS-1019'), 403, 'FORBIDDEN');
  }
  assert.deepEqual(await state(), before);
  assert.equal((await send(tokens.customer2, 'GS-1022', CHOICE)).status, 200);
});

test('S4 fields the client has no say in are ignored', async () => {
  const locked = (await gallery(tokens.customer2, 'GS-1019')).body;
  const saved = await send(tokens.customer2, 'GS-1022', {
    previewIds: ['prv-gs-1022-2', 'prv-gs-1022-1'],
    bookingId: 'GS-1019',
    locked: true,
    savedAt: '2000-01-01T00:00:00+07:00',
    selected: ['prv-gs-1019-1'],
    limit: 1,
    status: 'Hoàn thành',
    customerId: 'u-linh',
  });
  assert.equal(saved.status, 200, saved.text);
  assert.deepEqual(
    [saved.body.bookingId, saved.body.locked, saved.body.limit, saved.body.selected],
    ['GS-1022', false, 30, ['prv-gs-1022-2', 'prv-gs-1022-1']],
  );
  assert.notEqual(saved.body.savedAt, '2000-01-01T00:00:00+07:00');
  assert.deepEqual((await gallery(tokens.customer2, 'GS-1019')).body, locked);

  const fake = { fileLink: 'https://drive.gradstudio.test/fake', status: 'Hoàn thành', bookingId: 'GS-1022' };
  assertError(await receive(tokens.customer2, 'GS-1019', fake), 409, 'CONFLICT');
  const rows = await state();
  assert.equal(rows.find((r) => r.id === 'GS-1019').file_link, null);
  assert.equal(rows.find((r) => r.id === 'GS-1022').status, 'Đã đặt lịch');

  await server.pool.query(`UPDATE bookings SET file_link = 'https://drive.gradstudio.test/x' WHERE id = 'GS-1019'`);
  const done = await receive(tokens.customer2, 'GS-1019', { bookingId: 'GS-1022', status: 'Đã hủy' });
  assert.equal(done.status, 200, done.text);
  assert.deepEqual([done.body.id, done.body.status], ['GS-1019', 'Hoàn thành']);
  assert.equal((await state()).find((r) => r.id === 'GS-1022').status, 'Đã đặt lịch');
});
