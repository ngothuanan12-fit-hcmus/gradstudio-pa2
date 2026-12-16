// 09-gallery.md on the server: the gallery of a booking, two choices at once, and database connections.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, beforeEach, test } from 'node:test';
import { seed } from '../src/db/seed.js';
import { api, assertError, login, startServer } from './helpers.js';

process.env.APP_NOW = '2026-10-23T14:00:00+07:00';

const server = await startServer();
const tokens = {};
for (const name of ['customer2', 'thao']) tokens[name] = await login(server, name);
const { customer2, thao } = tokens;

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const PREVIEWS = JSON.parse(fs.readFileSync(new URL('../src/db/seed-data/previews.json', import.meta.url), 'utf8'));
const previewsOf = (bookingId) =>
  PREVIEWS.filter((p) => p.bookingId === bookingId).map((p) => {
    const shown = { ...p };
    delete shown.seedFile;
    return shown;
  });
const ids = (bookingId, n) =>
  previewsOf(bookingId)
    .slice(0, n)
    .map((p) => p.id);
const byId = (list) => [...list].sort((a, b) => a.id.localeCompare(b.id));

const gallery = (token, id) => api(server, 'GET', `/api/bookings/${id}/previews`, { token });
const choose = (token, id, previewIds) =>
  api(server, 'PUT', `/api/bookings/${id}/selection`, { token, body: { previewIds } });
function ok(res, status = 200) {
  assert.equal(res.status, status, res.text);
  return res.body;
}

test('Gallery of each seeded booking is the contract’s, field for field', async () => {
  const open = ok(await gallery(customer2, 'GS-1020'));
  assert.deepEqual(open, {
    bookingId: 'GS-1020',
    limit: 30,
    locked: false,
    shootDone: true,
    selected: [],
    savedAt: null,
    previews: previewsOf('GS-1020'),
  });
  assert.equal(open.previews.length, 40);
  assert.deepEqual(ok(await gallery(customer2, 'GS-1022')).previews, previewsOf('GS-1022'));

  const paid = ok(await gallery(customer2, 'GS-1019'));
  // The four previews of GS-1019 were uploaded at one time: the contract gives no order among them.
  assert.deepEqual(byId(paid.previews), byId(previewsOf('GS-1019')));
  assert.deepEqual(
    { ...paid, previews: undefined },
    {
      bookingId: 'GS-1019',
      limit: 30,
      locked: true,
      shootDone: true,
      selected: ids('GS-1019', 4),
      savedAt: '2026-10-17T20:00:00+07:00',
      previews: undefined,
    },
  );
});

test('Gallery lists previews oldest first, and is empty for a booking with none and no shoot job', async () => {
  const reversed = ids('GS-1022', 5).reverse();
  for (const [minute, id] of reversed.entries()) {
    await server.pool.query('UPDATE previews SET uploaded_at = $2 WHERE id = $1', [
      id,
      `2026-10-19T11:0${minute}:00+07:00`,
    ]);
  }
  assert.deepEqual(
    ok(await gallery(customer2, 'GS-1022')).previews.map((p) => p.id),
    reversed,
  );
  const none = ok(await gallery(thao, 'GS-1023'));
  assert.deepEqual([none.previews, none.selected, none.savedAt, none.shootDone], [[], [], null, false]);
});

test('Gallery unknown ids give back their database connections', { timeout: 20000 }, async () => {
  for (let i = 0; i < 4; i += 1) {
    assertError(await gallery(customer2, `GS-90${i}0`), 404, 'NOT_FOUND');
    assertError(await choose(customer2, `GS-90${i}1`, ids('GS-1022', 1)), 404, 'NOT_FOUND');
    const receive = await api(server, 'POST', `/api/bookings/GS-90${i}2/receive`, { token: customer2 });
    assertError(receive, 404, 'NOT_FOUND');
  }
  ok(await gallery(customer2, 'GS-1022'));
});

test('Gallery refused choices leave no database connection behind', { timeout: 30000 }, async () => {
  for (let i = 0; i < 15; i += 1) {
    assertError(await choose(customer2, 'GS-1022', []), 400, 'VALIDATION_ERROR');
    assertError(await choose(customer2, 'GS-1019', ids('GS-1019', 1)), 409, 'CONFLICT');
  }
  const answers = await Promise.all(Array.from({ length: 30 }, () => choose(customer2, 'GS-1022', ids('GS-1022', 2))));
  assert.deepEqual(
    answers.map((a) => a.status),
    Array(30).fill(200),
  );
  assert.equal(server.pool.waitingCount, 0);
  assert.equal(server.pool.idleCount, server.pool.totalCount);
});

test('Gallery two choices at once are both accepted and never mixed', { timeout: 30000 }, async () => {
  const all = ids('GS-1020', 20);
  const first = all.slice(0, 10);
  const second = all.slice(10);
  for (let round = 0; round < 5; round += 1) {
    const [a, b] = await Promise.all([choose(customer2, 'GS-1020', first), choose(customer2, 'GS-1020', second)]);
    ok(a);
    ok(b);
    const { selected } = ok(await gallery(customer2, 'GS-1020'));
    assert.deepEqual(selected, selected[0] === first[0] ? first : second);
  }
});
