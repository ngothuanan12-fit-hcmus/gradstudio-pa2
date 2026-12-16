// S1 on the three routes of 09-gallery.md: SQL and wrong types in the path and the body change nothing and never
// answer 500.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { seed } from '../src/db/seed.js';
import { api, assertError, login, startServer } from './helpers.js';

process.env.APP_NOW = '2026-10-23T14:00:00+07:00';

const server = await startServer();
const customer2 = await login(server, 'customer2');

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const choices = async () =>
  (await server.pool.query('SELECT booking_id, preview_id FROM selections ORDER BY booking_id, preview_id')).rows;

test('S1 SQL or junk in the booking id is 404 on the three gallery routes', async () => {
  const before = await choices();
  const junk = [
    encodeURIComponent("' OR '1'='1"),
    encodeURIComponent("GS-1022'; DROP TABLE users; --"),
    'GS-1022%00',
    'a'.repeat(10000),
  ];
  for (const id of junk) {
    const path = `/api/bookings/${id}`;
    assertError(await api(server, 'GET', `${path}/previews`, { token: customer2 }), 404, 'NOT_FOUND');
    const body = { previewIds: ['prv-gs-1022-1'] };
    assertError(await api(server, 'PUT', `${path}/selection`, { token: customer2, body }), 404, 'NOT_FOUND');
    assertError(await api(server, 'POST', `${path}/receive`, { token: customer2 }), 404, 'NOT_FOUND');
  }
  assert.deepEqual(await choices(), before);
  const fine = await api(server, 'GET', '/api/bookings/GS-1022/previews', { token: customer2 });
  assert.equal(fine.status, 200, fine.text);
});

test('S1 previewIds of the wrong type, or holding SQL or a NUL byte, is 400 and saves nothing', async () => {
  const before = await choices();
  const send = (previewIds) =>
    api(server, 'PUT', '/api/bookings/GS-1022/selection', { token: customer2, body: { previewIds } });
  const wrong = ['prv-gs-1022-1', 5, {}, null, [1], [null], [{}], [['prv-gs-1022-1']], ["' OR 1=1 --"], ['a\u0000']];
  for (const previewIds of wrong) {
    assertError(await send(previewIds), 400, 'VALIDATION_ERROR');
  }
  assert.deepEqual(await choices(), before);
  const fine = await send(['prv-gs-1022-1']);
  assert.equal(fine.status, 200, fine.text);
});
