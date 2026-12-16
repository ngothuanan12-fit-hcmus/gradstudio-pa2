// R5: only the booking's customer chooses, only from that booking's previews, never more than the package allows, and
// not after the 70% is paid (09-gallery.md). Each test also sends a request that must succeed.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { seed } from '../src/db/seed.js';
import { api, assertError, login, startServer } from './helpers.js';

const APP_NOW = '2026-10-23T14:00:00+07:00';
process.env.APP_NOW = APP_NOW;

const server = await startServer();
const customer2 = await login(server, 'customer2');

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const of = (booking, n, from = 1) => Array.from({ length: n }, (_, i) => `prv-${booking.toLowerCase()}-${from + i}`);
const gallery = (id) => api(server, 'GET', `/api/bookings/${id}/previews`, { token: customer2 });
const send = (id, body) => api(server, 'PUT', `/api/bookings/${id}/selection`, { token: customer2, body });
const choose = (id, previewIds) => send(id, { previewIds });
function ok(res) {
  assert.equal(res.status, 200, res.text);
  return res.body;
}
const selectedOf = async (id) => ok(await gallery(id)).selected;
function refusedChoice(res) {
  assertError(res, 400, 'VALIDATION_ERROR');
  assert.deepEqual(Object.keys(res.body.error.fields ?? {}), ['previewIds']);
}

test('R5 one photo and exactly the package’s 30 are accepted', async () => {
  assert.deepEqual(ok(await choose('GS-1020', of('GS-1020', 1))).selected, of('GS-1020', 1));
  assert.deepEqual(await selectedOf('GS-1020'), of('GS-1020', 1));
  assert.deepEqual(ok(await choose('GS-1020', of('GS-1020', 30))).selected, of('GS-1020', 30));
  assert.deepEqual(await selectedOf('GS-1020'), of('GS-1020', 30));
});

test('R5 no photo and 31 photos are refused and the choice stays', async () => {
  ok(await choose('GS-1020', of('GS-1020', 2)));
  for (const body of [{ previewIds: [] }, { previewIds: of('GS-1020', 31) }, {}]) {
    refusedChoice(await send('GS-1020', body));
  }
  assert.deepEqual(await selectedOf('GS-1020'), of('GS-1020', 2));
});

test('R5 a photo of another booking, an unknown one or one sent twice is refused, and nothing is saved', async () => {
  ok(await choose('GS-1022', of('GS-1022', 1)));
  const good = of('GS-1022', 2, 2);
  for (const extra of ['prv-gs-1020-1', 'prv-gs-9999-1', good[0]]) {
    refusedChoice(await choose('GS-1022', [...good, extra]));
  }
  assert.deepEqual(await selectedOf('GS-1022'), of('GS-1022', 1));
});

test('R5 the choice keeps the order sent, is replaced by the next one and says when it was saved', async () => {
  const [a, b, c, d] = of('GS-1022', 4);
  const first = ok(await choose('GS-1022', [c, a, b]));
  assert.deepEqual(first.selected, [c, a, b]);
  assert.match(first.savedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/);
  assert.ok(Date.parse(first.savedAt) >= Date.parse(APP_NOW), first.savedAt);
  // savedAt is written to the second.
  await sleep(1100);
  const next = ok(await choose('GS-1022', [d, c]));
  assert.ok(Date.parse(next.savedAt) > Date.parse(first.savedAt), `${next.savedAt} after ${first.savedAt}`);
  const shown = ok(await gallery('GS-1022'));
  assert.deepEqual(shown.selected, [d, c]);
  assert.equal(shown.savedAt, next.savedAt);
});

test('R5 the choice cannot change once the 70% is paid, or outside Đã đặt lịch', async () => {
  const locked = await selectedOf('GS-1019');
  assertError(await choose('GS-1019', of('GS-1019', 1)), 409, 'CONFLICT');
  assert.deepEqual(await selectedOf('GS-1019'), locked);

  ok(await choose('GS-1020', of('GS-1020', 2)));
  for (const status of ['Chờ cọc 30%', 'Hoàn thành', 'Đã hủy']) {
    await server.pool.query(`UPDATE bookings SET status = $1 WHERE id = 'GS-1020'`, [status]);
    assertError(await choose('GS-1020', of('GS-1020', 3, 3)), 409, 'CONFLICT');
  }
  await server.pool.query(`UPDATE bookings SET status = 'Đã đặt lịch' WHERE id = 'GS-1020'`);
  assert.deepEqual(await selectedOf('GS-1020'), of('GS-1020', 2));
  ok(await choose('GS-1020', of('GS-1020', 3, 3)));
});

test('R5 a package with no number of photos gives limit null and saves no choice', async () => {
  ok(await choose('GS-1022', of('GS-1022', 1)));
  await server.pool.query(`UPDATE packages SET edited_photos = NULL WHERE id = 'tot-nghiep-premium'`);
  assert.equal(ok(await gallery('GS-1022')).limit, null);
  assertError(await choose('GS-1022', of('GS-1022', 2, 2)), 409, 'CONFLICT');
  assert.deepEqual(await selectedOf('GS-1022'), of('GS-1022', 1));
});

// Holds the booking's row as a payment result does, records the 70% as paid, and lets the request run into it.
async function whileThe70IsRecorded(id, request) {
  const client = await server.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`UPDATE bookings SET remainder_status = 'paid', remainder_paid_at = now() WHERE id = $1`, [id]);
    await client.query('SELECT 1 FROM bookings WHERE id = $1 FOR UPDATE', [id]);
    let done = false;
    const answer = request().finally(() => {
      done = true;
    });
    for (let i = 0; i < 100 && !done; i += 1) {
      const waiting = await server.pool.query(
        `SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      if (waiting.rowCount > 0) break;
      await sleep(50);
    }
    await client.query('COMMIT');
    return await answer;
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

test('R5 a choice sent while the 70% is being recorded is refused', { timeout: 20000 }, async () => {
  ok(await choose('GS-1022', of('GS-1022', 1)));
  const res = await whileThe70IsRecorded('GS-1022', () => choose('GS-1022', of('GS-1022', 2, 2)));
  assertError(res, 409, 'CONFLICT');
  assert.deepEqual(await selectedOf('GS-1022'), of('GS-1022', 1));
});

test('R5 a malformed choice on a locked booking is 400, a well-formed one 409', async () => {
  const locked = await selectedOf('GS-1019');
  refusedChoice(await choose('GS-1019', of('GS-1019', 31)));
  refusedChoice(await choose('GS-1019', 'prv-gs-1019-1'));
  assertError(await choose('GS-1019', of('GS-1019', 1)), 409, 'CONFLICT');
  assert.deepEqual(await selectedOf('GS-1019'), locked);
});
